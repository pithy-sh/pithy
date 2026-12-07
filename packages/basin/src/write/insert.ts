// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { BasinError, classifyFailure } from "../error";
import { type Fetch, parseJson, type RestOptions, retryAfterOf, send, validate } from "../rest/http";
import type { Table } from "../table/define";
import { encodeValue } from "../table/fields";
import type { TableVersion } from "../versions/manifest";

/**
 * A Worker's stream binding, `{ "binding": "STREAM", "stream": "<STREAM_ID>" }` in wrangler. On a stable-stream table
 * it names the table's one stream, which every version keeps.
 */
export interface StreamBinding {
  send(records: readonly Record<string, unknown>[]): Promise<void>;
}

/** Where `insert()` sends rows: a Worker's stream bindings by table name, or HTTP ingest with a token. */
export interface IngestOptions {
  /** A stream binding per table name, each pointing at the newest version's stream: a stable table's one stream. */
  readonly bindings?: Readonly<Record<string, StreamBinding>>;
  /** A token with Pipelines Send, for HTTP ingest. */
  readonly token?: string;
  readonly fetch?: Fetch;
}

/** What `insert()` did. */
export interface InsertResult<Row> {
  /**
   * Rows the stream accepted. Accepted is not queryable: at the 60-second minimum roll, a row is visible
   * to SQL about 95 to 130 seconds later.
   */
  readonly committed: number;
  /**
   * Rows whose time trails now by more than `maxLateness`. Sent and stored, but a query bounded on the
   * time column prunes the ingest day they landed in, so only a query on `ingestTs` or one with no time
   * bound reaches them.
   */
  readonly late: Row[];
  /** Rows whose time leads now by more than `clockSkew`. Sent and stored, and reached the same way. */
  readonly early: Row[];
}

/** The largest body one HTTP ingest request carries. Basin's limit is 5 MB. */
export const MAX_INGEST_BYTES = 4 * 1024 * 1024;

const IngestReply = z.looseObject({
  success: z.literal(true),
  result: z.looseObject({ committed: z.number().int().nonnegative() }),
});

/** Validate every row against its table's Zod object, refusing the batch on the first that fails. */
export function validateRows(table: Table, rows: readonly unknown[]): Record<string, unknown>[] {
  return rows.map((row, index) => {
    const parsed = table.schema.safeParse(row);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const path = issue?.path.join(".") ?? "";
      throw new BasinError(
        "invalid_row",
        `Row ${index} of ${table.name} is refused${path === "" ? "" : ` at ${path}`}: ${issue?.message ?? "invalid"}. Nothing was sent.`,
      );
    }
    return parsed.data as Record<string, unknown>;
  });
}

/** One row as the stream takes it: every column present, snake_case, a `Date` as an ISO string. */
export function encodeRow(table: Table, row: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    table.columns.map((column) => [column.column, encodeValue(column.stream, row[column.field])]),
  );
}

/**
 * One encoded row as the newest version's stream takes it: wrapped as `{ value: row }` on a stable stream, whose one
 * column is `value`, and as it is on a version's own typed stream. A stable stream accepts a bare row and drops it.
 */
export function wireRecord(newest: TableVersion, record: Record<string, unknown>): Record<string, unknown> {
  return newest.stream === "stable" ? { value: record } : record;
}

/** One HTTP ingest request: the records from `start` up to, not including, `end`. */
interface RequestSpan {
  readonly start: number;
  readonly end: number;
}

function requests(records: readonly Record<string, unknown>[]): RequestSpan[] {
  const out: RequestSpan[] = [];
  let start = 0;
  let size = 2;
  records.forEach((record, index) => {
    const bytes = new TextEncoder().encode(JSON.stringify(record)).byteLength + 1;
    if (bytes + 2 > MAX_INGEST_BYTES)
      throw new BasinError("invalid_row", `A row of ${bytes} bytes is larger than one ingest request carries.`);
    if (size + bytes > MAX_INGEST_BYTES && index > start) {
      out.push({ start, end: index });
      start = index;
      size = 2;
    }
    size += bytes;
  });
  if (records.length > start) out.push({ start, end: records.length });
  return out;
}

/**
 * How one ingest request ended. `refused` is a 4xx answer: nothing of the request was stored. `unknown` is no answer,
 * any 5xx or edge page, or a reply that could not be read: a gateway can answer for a request that landed behind it.
 */
type Sent = { readonly committed: number } | { readonly failure: BasinError; readonly outcome: "refused" | "unknown" };

async function sendRequest(
  name: string,
  endpoint: string,
  batch: readonly Record<string, unknown>[],
  rest: RestOptions,
): Promise<Sent> {
  let response: Response;
  try {
    response = await send(rest, { method: "POST", url: endpoint, body: batch });
  } catch (error) {
    return { failure: error as BasinError, outcome: "unknown" };
  }
  let text: string;
  try {
    text = await response.text();
  } catch (error) {
    const failure = new BasinError(
      "network",
      `Ingest to ${name} answered HTTP ${response.status} and the reply was lost.`,
      {
        status: response.status,
        cause: error,
      },
    );
    return { failure, outcome: "unknown" };
  }
  if (!response.ok) {
    const failure = new BasinError(
      classifyFailure(response.status, ""),
      `Ingest to ${name} failed with HTTP ${response.status}.`,
      { status: response.status, ...retryAfterOf(response) },
    );
    const refused = response.status >= 400 && response.status < 500;
    return { failure, outcome: refused ? "refused" : "unknown" };
  }
  try {
    const reply = validate(IngestReply, parseJson(text, response.status, "Ingest"), response.status, "Ingest");
    return { committed: reply.result.committed };
  } catch (error) {
    return { failure: error as BasinError, outcome: "unknown" };
  }
}

/** The error for request `at` of a split insert: the failure, carrying the rows committed, unknown and not sent. */
function partialFailure<Row>(
  failure: BasinError,
  outcome: "refused" | "unknown",
  rows: readonly Row[],
  sent: readonly RequestSpan[],
  at: number,
): BasinError {
  const request = sent[at] as RequestSpan;
  const unknownEnd = outcome === "unknown" ? request.end : request.start;
  const partial = {
    committed: rows.slice(0, request.start),
    unknown: rows.slice(request.start, unknownEnd),
    notSent: rows.slice(unknownEnd),
  };
  return new BasinError(
    failure.kind,
    `${failure.message} It was request ${at + 1} of ${sent.length}: ${partial.committed.length} rows were committed, ${partial.unknown.length} are unknown and ${partial.notSent.length} were not sent. Send only the rows not sent again.`,
    {
      ...(failure.status === undefined ? {} : { status: failure.status }),
      ...(failure.code === undefined ? {} : { code: failure.code }),
      ...(failure.requestId === undefined ? {} : { requestId: failure.requestId }),
      ...(failure.retryAfterMs === undefined ? {} : { retryAfterMs: failure.retryAfterMs }),
      cause: failure,
      retryable: false,
      partial,
    },
  );
}

/**
 * Validate rows, then send them to the newest version of the table.
 *
 * A row the stream schema refuses is accepted at ingest and dropped later, silently, so validating here is
 * the only place it can be caught: one refused row refuses the batch, before anything is sent.
 *
 * Over HTTP, a batch larger than one request carries is sent as several, in order, and Basin cannot make them
 * atomic. When one of them fails, the error's `partial` names the rows committed, the rows whose request got
 * no answer, and the rows never sent. A binding sends the batch in one call.
 */
export async function insertRows<Row>(
  table: Table,
  newest: TableVersion,
  rows: readonly Row[],
  ingest: IngestOptions,
  now: Date,
): Promise<InsertResult<Row>> {
  const parsed = validateRows(table, rows);
  const late: Row[] = [];
  const early: Row[] = [];
  parsed.forEach((row, index) => {
    const at = row[table.columns.find((column) => column.column === table.timeColumn)?.field ?? ""];
    if (!(at instanceof Date)) return;
    const lead = at.getTime() - now.getTime();
    if (-lead > table.maxLateness) late.push(rows[index] as Row);
    else if (lead > table.clockSkew) early.push(rows[index] as Row);
  });
  if (parsed.length === 0) return { committed: 0, late, early };
  const records = parsed.map((row) => wireRecord(newest, encodeRow(table, row)));

  const binding = ingest.bindings?.[table.name];
  if (binding !== undefined) {
    await binding.send(records);
    return { committed: records.length, late, early };
  }
  if (ingest.token === undefined) {
    throw new BasinError(
      "refused",
      `No stream binding for ${table.name} and no ingest token. Pass one of them to createBasin().`,
    );
  }
  if (newest.endpoint === null) {
    throw new BasinError("refused", `${table.name}'s newest version has no stream. Run sync().`);
  }
  const rest = { token: ingest.token, ...(ingest.fetch === undefined ? {} : { fetch: ingest.fetch }) };
  const sent = requests(records);
  let committed = 0;
  for (const [at, request] of sent.entries()) {
    const outcome = await sendRequest(table.name, newest.endpoint, records.slice(request.start, request.end), rest);
    if ("committed" in outcome) {
      committed += outcome.committed;
      continue;
    }
    if (sent.length === 1) throw outcome.failure;
    throw partialFailure(outcome.failure, outcome.outcome, rows, sent, at);
  }
  return { committed, late, early };
}
