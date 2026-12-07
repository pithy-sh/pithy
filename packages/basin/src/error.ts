// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * What kind of failure a {@link BasinError} is.
 *
 * - `guard`: Basin's feature guard refused the SQL. Its message starts `invalid SQL:`.
 * - `query`: Basin's parser or planner refused it. Its message starts `invalid query:`.
 * - `not_found`: a table, namespace, bucket or resource that does not exist. HTTP 404.
 * - `auth`: the token was refused. HTTP 401 or 403.
 * - `rate_limited`: Basin refused the request as over a rate it sets, HTTP 429, such as a table's commit rate. Worth
 *   retrying, after at least the wait in {@link BasinError.retryAfterMs} when Basin sent one.
 * - `rejected`: any other request Basin refused, HTTP 4xx.
 * - `edge`: Basin failed on its side, HTTP 5xx or error `80001`. Worth retrying.
 * - `invalid_response`: Basin answered with a body this package could not validate.
 * - `too_large`: a query's response passed the byte guard and was cut off.
 * - `invalid_row`: a row its table's Zod object refuses, caught before anything was sent.
 * - `invalid_table`: a table definition this package cannot map to Basin.
 * - `refused`: an operation this package will not perform, such as changing a sink table's partition spec.
 * - `conflict`: a table commit refused on every attempt because the table kept moving under it.
 * - `network`: the request never got an answer.
 */
export type BasinErrorKind =
  | "guard"
  | "query"
  | "not_found"
  | "auth"
  | "rate_limited"
  | "rejected"
  | "edge"
  | "invalid_response"
  | "too_large"
  | "invalid_row"
  | "invalid_table"
  | "refused"
  | "conflict"
  | "network";

/**
 * Where an HTTP insert sent as more than one request stood when one of them failed. Each set holds the caller's own
 * rows, in input order, and together they are the whole batch.
 */
export interface PartialInsert<Row = unknown> {
  /** Rows in the requests Basin accepted before the failure. They are stored: never send them again. */
  readonly committed: readonly Row[];
  /** Rows in the request that got no answer, such as a timeout, a lost reply or a 5xx. They may or may not be stored. */
  readonly unknown: readonly Row[];
  /** Rows in the request Basin refused with a 4xx, and in every request after it. Nothing of them was stored. */
  readonly notSent: readonly Row[];
}

/** What a {@link BasinError} can carry beyond its message. */
export interface BasinErrorOptions {
  /** The HTTP status Basin answered with. */
  readonly status?: number;
  /** Basin's own error code, kept for logs. Classification never reads it alone. */
  readonly code?: number;
  /** The SQL that failed. */
  readonly sql?: string;
  /** Basin's request id, when the failure carried one. */
  readonly requestId?: string;
  /** What went wrong underneath. */
  readonly cause?: unknown;
  /** Whether sending the same request again can succeed, when the kind alone does not say. */
  readonly retryable?: boolean;
  /** Where a split HTTP insert stood when one of its requests failed. */
  readonly partial?: PartialInsert;
  /** The wait Basin asked for in `Retry-After` before a request is sent again, in milliseconds. */
  readonly retryAfterMs?: number;
  /** Whether a write this failure answered may have been applied all the same. */
  readonly mayHaveLanded?: boolean;
}

/**
 * Every failure `@pithy-sh/basin` raises.
 *
 * Its own class, not a framework's, so the package carries nothing beyond `kysely-basin`, icebird, `kysely` and
 * `zod`. A framework with its own error family wraps this one at its seam.
 */
export class BasinError extends Error {
  override readonly name = "BasinError";
  readonly kind: BasinErrorKind;
  readonly status: number | undefined;
  readonly code: number | undefined;
  readonly sql: string | undefined;
  readonly requestId: string | undefined;
  /** The wait Basin asked for in `Retry-After` before a request is sent again, in milliseconds, when it sent one. */
  readonly retryAfterMs: number | undefined;
  /**
   * True when a table commit Basin answered with a 5xx, or did not answer at all (no answer, or a success whose body
   * could not be read), may have landed, and no load of the table after it could say whether it did. Read the table
   * before sending it again: on an append, a second send writes its rows twice. False on every other failure.
   */
  readonly mayHaveLanded: boolean;
  /**
   * Set when an HTTP insert sent as more than one request failed part-way: the rows committed, the rows whose outcome
   * is unknown, and the rows never sent. Send `notSent` again, and decide about `unknown`, which only a dedupe key makes
   * safe to send again.
   *
   * A getter over a private field, so the rows stay out of the error's own enumerable fields, which a log line copies.
   */
  get partial(): PartialInsert | undefined {
    return this.#partial;
  }
  readonly #partial: PartialInsert | undefined;
  readonly #retryable: boolean | undefined;

  constructor(kind: BasinErrorKind, message: string, options: BasinErrorOptions = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.kind = kind;
    this.status = options.status;
    this.code = options.code;
    this.sql = options.sql;
    this.requestId = options.requestId;
    this.retryAfterMs = options.retryAfterMs;
    this.mayHaveLanded = options.mayHaveLanded ?? false;
    this.#partial = options.partial;
    this.#retryable = options.retryable;
  }

  /**
   * Whether sending the same request again can succeed: an edge failure or a rate limit can, unless the error says
   * otherwise.
   */
  get retryable(): boolean {
    return this.#retryable ?? (this.kind === "edge" || this.kind === "rate_limited");
  }
}

/** Basin's documented code for an edge failure, which is worth retrying. */
export const EDGE_FAILURE_CODE = 80001;

/**
 * The kind of a failure Basin reported, from its message prefix and HTTP status.
 *
 * The prefix comes first. `invalid SQL:` is the feature guard and `invalid query:` the parser or planner,
 * whatever code came with it: live, the parser answers `40004` and the guard `40003`, the reverse of the
 * documented meanings. The status decides the rest. The code alone decides nothing, with one exception:
 * `80001` is documented as an edge failure to retry, so it is one whatever status carried it.
 */
export function classifyFailure(status: number, message: string, code?: number): BasinErrorKind {
  const text = message.trimStart();
  if (text.startsWith("invalid SQL:")) return "guard";
  if (text.startsWith("invalid query:")) return "query";
  if (code === EDGE_FAILURE_CODE) return "edge";
  if (status === 404) return "not_found";
  if (status === 401 || status === 403) return "auth";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "edge";
  return "rejected";
}
