// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * Basin SQL's error codes, named by what each means live.
 *
 * Cloudflare's docs give `40003` and `40004` the other way round. These names follow what Basin sends.
 * `80001` is the one worth retrying. The others are the query's fault, and resending it changes nothing.
 */
export const BASIN_SQL_ERROR_CODES = {
  /** Basin's feature guard refused the query. Its message starts `invalid SQL:`. HTTP 400. */
  featureGuard: "40003",
  /** The parser or planner refused it: a syntax error, an unknown column or function, a placeholder, an unsupported plan. Its message starts `invalid query:`. HTTP 400. */
  parserOrPlanner: "40004",
  /** The table does not exist: `iceberg table not found`. HTTP 404. */
  tableNotFound: "40010",
  /** The namespace does not exist: `iceberg namespace not found`. HTTP 404. */
  namespaceNotFound: "40014",
  /** Something failed at the edge. Retry. */
  edge: "80001",
} as const;

/** What a {@link BasinSqlError} can carry beyond its message. */
export interface BasinSqlErrorOptions {
  /** Basin's error code, as a string, when the failure carried one. */
  readonly code?: string;
  /** The SQL that failed, when a query was compiled. */
  readonly sql?: string;
  /** The construct the syntax guard refused, such as `UNNEST`. */
  readonly construct?: string;
  /** The guarded table the required-predicate guard refused a query on. */
  readonly table?: string;
  /** What that table's reference was missing: `tenant`, `lower time bound`, `upper time bound`. */
  readonly missing?: readonly string[];
  /** What went wrong underneath, kept for logs. */
  readonly cause?: unknown;
}

/**
 * Every failure `kysely-basin` raises: a refusal before a query is sent, or a failure Basin reported.
 *
 * Its own class, not a framework's, so the package carries no dependency beyond `kysely`. A framework
 * that has its own error family wraps this one at its seam.
 */
export class BasinSqlError extends Error {
  override readonly name = "BasinSqlError";
  readonly code: string | undefined;
  readonly sql: string | undefined;
  readonly construct: string | undefined;
  readonly table: string | undefined;
  readonly missing: readonly string[] | undefined;

  constructor(message: string, options: BasinSqlErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = options.code;
    this.sql = options.sql;
    this.construct = options.construct;
    this.table = options.table;
    this.missing = options.missing;
  }
}

/** A Cloudflare-style error code: digits only. Anything else (`ECONNRESET`) is not Basin's. */
const CODE = /^\d{4,6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function asCode(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isInteger(value)) value = String(value);
  return typeof value === "string" && CODE.test(value) ? value : undefined;
}

/** The first `{ code, message }` Basin reported, looked for where a client is likely to have put it. */
function findReported(value: unknown, depth = 0): { code: string; message?: string } | undefined {
  if (!isRecord(value) || depth > 4) return undefined;

  const own = asCode(value.code);
  if (own !== undefined) {
    return { code: own, ...(typeof value.message === "string" ? { message: value.message } : {}) };
  }
  if (Array.isArray(value.errors)) {
    for (const entry of value.errors) {
      const found = findReported(entry, depth + 1);
      if (found !== undefined) return found;
    }
  }
  return findReported(value.body, depth + 1) ?? findReported(value.cause, depth + 1);
}

function describe(value: unknown): string {
  if (value instanceof Error) return value.message;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Turn whatever an execute function threw into a {@link BasinSqlError}, keeping Basin's code.
 *
 * Basin's failure body is `{ success: false, result: null, errors: [{ code, message }], messages }`, and
 * the code is read from its first error. The body may be what was thrown, or sit under `body` or down
 * the `cause` chain; a `code` property on what was thrown counts too. When none is there, `code` stays
 * unset rather than guessed.
 */
export function toBasinSqlError(thrown: unknown, sql: string): BasinSqlError {
  if (thrown instanceof BasinSqlError) return thrown;

  const reported = findReported(thrown);
  const detail = reported?.message ?? describe(thrown);
  const message =
    reported === undefined ? `Basin SQL failed: ${detail}` : `Basin SQL failed with ${reported.code}: ${detail}`;

  return new BasinSqlError(message, {
    ...(reported === undefined ? {} : { code: reported.code }),
    sql,
    cause: thrown,
  });
}
