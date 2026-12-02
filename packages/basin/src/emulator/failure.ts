// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { BasinSqlError } from "kysely-basin/src/error";

/** A failure as Basin SQL reports it: an HTTP status, a numeric code and a message. */
export interface BasinFailure {
  readonly status: number;
  readonly code: number;
  readonly message: string;
}

/** A query the emulator refused, carrying the failure Basin would have answered with. */
export class QueryRefused extends Error {
  override readonly name = "QueryRefused";
  readonly failure: BasinFailure;

  constructor(failure: BasinFailure) {
    super(failure.message);
    this.failure = failure;
  }
}

/** Constructs Basin's parser refuses rather than its feature guard. */
const PARSER_REFUSALS = new Set([
  "placeholder",
  "FETCH",
  "TOP",
  "PERCENTILE_DISC",
  "FOR SYSTEM_TIME AS OF",
  "IN list with a leading subquery",
  "MATERIALIZED CTE",
]);

/** Constructs Basin reads as a table that is not there. */
const TABLE_REFUSALS = new Set(["table function", "information_schema", "three-part name"]);

/** The failure Basin answers a query `kysely-basin`'s syntax guard refuses with. */
export function guardFailure(error: BasinSqlError): BasinFailure {
  const construct = error.construct ?? "";
  if (PARSER_REFUSALS.has(construct)) return { status: 400, code: 40004, message: `invalid query: ${error.message}` };
  if (TABLE_REFUSALS.has(construct)) return { status: 404, code: 40010, message: error.message };
  if (construct === "SHOW TABLES without IN") return { status: 404, code: 40014, message: error.message };
  return { status: 400, code: 40003, message: `invalid SQL: ${error.message}` };
}

/** The namespace a query wrote before a table name, or `undefined` when it wrote none. */
function namespaceOf(sql: string, table: string): string | undefined {
  const escaped = table.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(
    `(?:"([^"]+)"|([A-Za-z_][A-Za-z0-9_]*))\\s*\\.\\s*(?:"${escaped}"|${escaped}(?![A-Za-z0-9_]))`,
  ).exec(sql);
  return match?.[1] ?? match?.[2];
}

/**
 * The failure Basin answers a query the engine refused with.
 *
 * A missing table is 404 `40010` and a missing namespace 404 `40014`, worded as Basin words them, so a
 * client that leaves out a version table not yet created reads the emulator as it reads Basin. Anything
 * else is the parser or planner, 400 `40004`.
 */
export function engineFailure(error: unknown, sql: string): BasinFailure {
  if (error instanceof QueryRefused) return error.failure;
  const text = error instanceof Error ? error.message : String(error);
  const line = text.split("\n")[0]?.trim() ?? "";
  const schema = /does not exist because schema "([^"]+)" does not exist/.exec(line);
  if (schema !== null) return { status: 404, code: 40014, message: `iceberg namespace not found "${schema[1]}"` };
  const table = /^Catalog Error: Table with name "?([^"\s!]+)"? does not exist/.exec(line);
  if (table !== null) {
    const name = table[1] as string;
    const namespace = name.includes(".") ? undefined : namespaceOf(sql, name);
    return {
      status: 404,
      code: 40010,
      message: `iceberg table not found "${namespace === undefined ? name : `${namespace}.${name}`}"`,
    };
  }
  return { status: 400, code: 40004, message: `invalid query: ${line}` };
}

/** The envelope Basin answers a failure with. */
export function failureBody(failure: BasinFailure): Record<string, unknown> {
  return {
    result: null,
    success: false,
    errors: [{ code: failure.code, message: failure.message }],
    messages: [`[${failure.code}] ${failure.message}`],
  };
}
