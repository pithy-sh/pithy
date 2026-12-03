// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { BasinError, classifyFailure } from "../error";
import { type Fetch, parseJson, send, validate } from "../rest/http";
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
  /** A token with Basin Pipelines Send, for HTTP ingest. */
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

function batches(records: readonly Record<string, unknown>[]): Record<string, unknown>[][] {
  const out: Record<string, unknown>[][] = [];
  let current: Record<string, unknown>[] = [];
  let size = 2;
  for (const record of records) {
    const bytes = new TextEncoder().encode(JSON.stringify(record)).byteLength + 1;
    if (bytes + 2 > MAX_INGEST_BYTES)
      throw new BasinError("invalid_row", `A row of ${bytes} bytes is larger than one ingest request carries.`);
    if (size + bytes > MAX_INGEST_BYTES && current.length > 0) {
      out.push(current);
      current = [];
      size = 2;
    }
    current.push(record);
    size += bytes;
  }
  if (current.length > 0) out.push(current);
  return out;
}

/**
 * Validate rows, then send them to the newest version of the table.
 *
 * A row the stream schema refuses is accepted at ingest and dropped later, silently, so validating here is
 * the only place it can be caught: one refused row refuses the batch, before anything is sent.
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
  let committed = 0;
  for (const batch of batches(records)) {
    const response = await send(
      { token: ingest.token, ...(ingest.fetch === undefined ? {} : { fetch: ingest.fetch }) },
      { method: "POST", url: newest.endpoint, body: batch },
    );
    const text = await response.text();
    if (!response.ok) {
      throw new BasinError(
        classifyFailure(response.status, ""),
        `Ingest to ${table.name} failed with HTTP ${response.status}. ${committed} rows were committed before it.`,
        {
          status: response.status,
        },
      );
    }
    committed += validate(IngestReply, parseJson(text, response.status, "Ingest"), response.status, "Ingest").result
      .committed;
  }
  return { committed, late, early };
}
