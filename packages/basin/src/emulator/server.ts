// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomUUID, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { sql as raw } from "kysely";
import { BasinSqlError } from "kysely-basin/src/error";
import { UnsupportedSyntaxPlugin } from "kysely-basin/src/guard/unsupportedSyntax";
import { z } from "zod";
import { type BasinFailure, engineFailure, failureBody, guardFailure } from "./failure";
import type { BasinStore } from "./store";
import { basinRow, columnDescriptor } from "./values";
import type { LocalStream } from "./versions";

/** The largest request body read: Basin's own 5 MB ingest limit. */
export const MAX_BODY_BYTES = 5 * 1024 * 1024;

/** What the emulator's routes answer for. */
export interface EmulatorRoutes {
  readonly accountId: string;
  readonly bucket: string;
  /** The bearer token every request must carry. */
  readonly token: string;
  readonly store: BasinStore;
  /** The table a live stream's rows land in, by stream id. */
  readonly streams: (streamId: string) => LocalStream | undefined;
  /** The columns some table requires, which `NOT IN (subquery)` may run against, as `createBasin` declares them. */
  readonly nonNullableColumns: () => readonly string[];
  /** The clock `__ingest_ts` is read from. */
  readonly now: () => Date;
}

const QueryRequest = z
  .looseObject({
    warehouse: z.string().describe("The warehouse, <account>_<bucket>."),
    query: z.string().describe("One SQL statement, values inlined."),
  })
  .describe("A Basin SQL request body.");

const IngestRequest = z
  .array(z.record(z.string(), z.unknown()).describe("One record, keyed by column."))
  .describe("A batch of records sent to a stream.");

const QUERY_PATH = /^\/api\/v1\/accounts\/([^/]+)\/basin-sql\/query\/([^/]+)$/;
const INGEST_PATH = /^\/ingest\/([0-9a-f]{32})$/;

class TooLarge extends Error {}

function answer(response: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  response.writeHead(status, { "content-type": "application/json", "content-length": Buffer.byteLength(text) });
  response.end(text);
}

function fail(response: ServerResponse, failure: BasinFailure): void {
  answer(response, failure.status, failureBody(failure));
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).byteLength;
    if (size > MAX_BODY_BYTES) throw new TooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

function authorized(request: IncomingMessage, token: string): boolean {
  const given = Buffer.from(request.headers.authorization ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.byteLength === expected.byteLength && timingSafeEqual(given, expected);
}

/** Refused before DuckDB sees it, as `kysely-basin`'s syntax guard refuses it before Basin does. */
function guardRefusal(query: string, nonNullableColumns: readonly string[]): BasinFailure | undefined {
  const guard = new UnsupportedSyntaxPlugin({ nonNullableColumns });
  try {
    guard.transformQuery({ node: raw.raw(query).toOperationNode(), queryId: { queryId: "emulator" } });
    return undefined;
  } catch (error) {
    if (error instanceof BasinSqlError) return guardFailure(error);
    throw error;
  }
}

async function query(routes: EmulatorRoutes, response: ServerResponse, text: string): Promise<void> {
  const body = QueryRequest.safeParse(parse(text));
  if (!body.success) {
    fail(response, { status: 400, code: 40004, message: "invalid query: the body must be { warehouse, query }." });
    return;
  }
  const warehouse = `${routes.accountId}_${routes.bucket}`;
  if (body.data.warehouse !== warehouse) {
    fail(response, { status: 400, code: 40004, message: `invalid query: the warehouse is ${warehouse}.` });
    return;
  }
  const refused = guardRefusal(body.data.query, routes.nonNullableColumns());
  if (refused !== undefined) {
    fail(response, refused);
    return;
  }
  try {
    const read = await routes.store.read(body.data.query);
    answer(response, 200, {
      result: {
        request_id: `emulator-${randomUUID()}`,
        schema: read.columns.map((column) => ({ name: column.name, descriptor: columnDescriptor(column.type) })),
        rows: read.rows.map(basinRow),
        metrics: { r2_requests_count: 0, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
      },
      success: true,
      errors: [],
      messages: [],
    });
  } catch (error) {
    fail(response, engineFailure(error, body.data.query));
  }
}

async function ingest(routes: EmulatorRoutes, response: ServerResponse, stream: LocalStream, text: string) {
  const body = IngestRequest.safeParse(parse(text));
  if (!body.success) {
    fail(response, { status: 400, code: 1001, message: "The body must be a JSON array of records." });
    return;
  }
  await routes.store.append(
    {
      namespace: stream.namespace,
      table: stream.tableName,
      fields: stream.fields,
      ...(stream.stable === undefined ? {} : { stable: stream.stable }),
    },
    body.data,
    routes.now(),
  );
  answer(response, 200, { success: true, result: { committed: body.data.length } });
}

/**
 * The emulator's loopback service: Basin SQL's query route and an ingest route standing in for a
 * stream's HTTP endpoint and its Worker binding.
 *
 * `POST /api/v1/accounts/{account}/basin-sql/query/{bucket}` takes `{ warehouse, query }` and answers in
 * Basin's envelope, refusing what Basin refuses with Basin's status, code and message prefix.
 * `POST /ingest/{streamId}` takes a JSON array of records and answers `{ success, result: { committed } }`.
 * Every request carries the emulator's bearer token, so nothing else on the machine reads or writes it.
 */
export function emulatorHandler(routes: EmulatorRoutes): (request: IncomingMessage, response: ServerResponse) => void {
  return (request, response) => {
    void handle(routes, request, response).catch(() => {
      if (!response.headersSent) fail(response, { status: 500, code: 10001, message: "The emulator failed." });
      else response.end();
    });
  };
}

async function handle(routes: EmulatorRoutes, request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (!authorized(request, routes.token)) {
    request.resume();
    fail(response, { status: 401, code: 10000, message: "Authentication error" });
    return;
  }
  const path = new URL(request.url ?? "/", "http://emulator").pathname;
  const queryPath = QUERY_PATH.exec(path);
  const ingestPath = INGEST_PATH.exec(path);
  const stream = ingestPath === null ? undefined : routes.streams(ingestPath[1] as string);
  if (request.method !== "POST" || (queryPath === null && stream === undefined)) {
    request.resume();
    fail(response, { status: 404, code: 7003, message: `Could not route to ${path}.` });
    return;
  }
  if (
    queryPath !== null &&
    (decodeURIComponent(queryPath[1] as string) !== routes.accountId ||
      decodeURIComponent(queryPath[2] as string) !== routes.bucket)
  ) {
    request.resume();
    fail(response, {
      status: 404,
      code: 7003,
      message: `Could not route to ${path}. This emulator serves account ${routes.accountId}, bucket ${routes.bucket}.`,
    });
    return;
  }

  let text: string;
  try {
    text = await readBody(request);
  } catch (error) {
    if (!(error instanceof TooLarge)) throw error;
    fail(response, { status: 413, code: 1002, message: `The body is larger than ${MAX_BODY_BYTES} bytes.` });
    request.destroy();
    return;
  }
  if (stream !== undefined) await ingest(routes, response, stream, text);
  else await query(routes, response, text);
}
