// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import {
  CloudflareEnvelope,
  cloudflareFailure,
  envelopeFailure,
  parseJson,
  type RestOptions,
  send,
  validate,
} from "../rest/http";
import { type QueryColumn, type QueryMetrics, QueryResultBody } from "./result";

/** The Basin SQL endpoint. */
export const SQL_ENDPOINT = "https://api.sql.cloudflarestorage.com";

/** The byte guard's default: a response larger than this is cut off. Basin itself has no cap. */
export const DEFAULT_MAX_RESPONSE_BYTES = 16 * 1024 * 1024;

/** How many queries run at once by default. */
export const DEFAULT_CONCURRENCY = 8;

/** How an edge failure is retried. */
export interface RetryPolicy {
  /** Attempts in all, the first included. Default 4. */
  readonly attempts?: number;
  /** The wait before the first retry, doubled for each one after. Default 250 ms. */
  readonly baseDelayMs?: number;
  /** The longest wait between attempts. Default 4 s. */
  readonly maxDelayMs?: number;
}

/** What one query returned and what it cost. */
export interface SqlResult {
  readonly requestId: string;
  readonly columns: readonly QueryColumn[];
  readonly rows: readonly Record<string, unknown>[];
  readonly metrics: QueryMetrics;
  /** Bytes Basin read to answer, which is what it bills on. */
  readonly bytesScanned: number;
  /** Wall time for the call, retries and the wait for a concurrency slot included. */
  readonly durationMs: number;
  /** Whether the result came from the cache hook rather than from Basin. */
  readonly cached: boolean;
}

/**
 * A cache the client consults before it sends a query.
 *
 * It is keyed on the compiled SQL, values already inlined, so two queries share an entry only when they
 * are the same query. The hook decides what to keep: a dashboard keeps a result whose time window lies
 * wholly in the past, since nothing will land in it again.
 */
export interface QueryCache {
  get(sql: string): SqlResult | undefined | Promise<SqlResult | undefined>;
  set(sql: string, result: SqlResult): void | Promise<void>;
}

/** How a {@link createSqlClient} is configured. */
export interface SqlClientOptions extends RestOptions {
  readonly accountId: string;
  readonly bucket: string;
  /** The byte guard: the largest response read before the query is cut off. Must be finite. */
  readonly maxResponseBytes?: number;
  /** The most queries in flight at once. A dashboard firing dozens waits its turn. */
  readonly concurrency?: number;
  readonly retry?: RetryPolicy;
  readonly cache?: QueryCache;
  /** Another origin speaking the Basin SQL contract, such as a local emulator. */
  readonly endpoint?: string;
  /** Waits between retries. Tests pass one that does not. */
  readonly sleep?: (ms: number) => Promise<void>;
  /** The clock durations are measured on. */
  readonly now?: () => number;
}

/** A Basin SQL client. */
export interface SqlClient {
  /** Run one SQL string. The string is sent as it is: Basin takes no bind parameters. */
  query(sql: string, options?: { readonly signal?: AbortSignal }): Promise<SqlResult>;
}

/** A counting semaphore: at most `size` holders at once, the rest queued in arrival order. */
export class Semaphore {
  readonly #size: number;
  #held = 0;
  readonly #waiting: (() => void)[] = [];

  constructor(size: number) {
    this.#size = size;
  }

  async acquire(): Promise<() => void> {
    if (this.#held < this.#size) {
      this.#held += 1;
      return () => this.#release();
    }
    await new Promise<void>((resolve) => this.#waiting.push(resolve));
    return () => this.#release();
  }

  #release(): void {
    const next = this.#waiting.shift();
    if (next === undefined) this.#held -= 1;
    else next();
  }
}

/**
 * Read a response body, cutting it off past `maxBytes`.
 *
 * Basin has no response cap and no cursor: one 200 carried 661 MB. The guard is what bounds a query that
 * carries no `LIMIT`.
 */
export async function readGuarded(response: Response, maxBytes: number, sql: string): Promise<string> {
  const tooLarge = () =>
    new BasinError(
      "too_large",
      `The result passed the ${maxBytes}-byte guard and was cut off. Add a LIMIT, or narrow the query.`,
      { status: response.status, sql },
    );
  if (response.body === null) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > maxBytes) throw tooLarge();
    return text;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let read = 0;
  let text = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    read += chunk.value.byteLength;
    if (read > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return text + decoder.decode();
}

function positiveInteger(value: number, name: string): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new BasinError("refused", `${name} must be a positive whole number, not ${value}.`);
  }
  return value;
}

/**
 * A Basin SQL client over plain `fetch`.
 *
 * Every query is bounded: the byte guard cuts off any response past `maxResponseBytes`, so a query with
 * no `LIMIT` cannot run away with memory. Every response is validated before it is returned. An edge
 * failure (`80001`, a 5xx, or no answer at all) is retried with doubling backoff, and every other
 * failure is thrown at once. At most `concurrency` queries are in flight. The request body is
 * `{ warehouse, query }` and nothing else: Basin refuses bind parameters, so values are inlined into the
 * SQL by the compiler that built it.
 */
export function createSqlClient(options: SqlClientOptions): SqlClient {
  const maxBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  if (!Number.isFinite(maxBytes) || maxBytes < 1) {
    throw new BasinError("refused", "maxResponseBytes must be a finite number of bytes. Basin has no cap of its own.");
  }
  const gate = new Semaphore(positiveInteger(options.concurrency ?? DEFAULT_CONCURRENCY, "concurrency"));
  const attempts = positiveInteger(options.retry?.attempts ?? 4, "retry.attempts");
  const baseDelay = options.retry?.baseDelayMs ?? 250;
  const maxDelay = options.retry?.maxDelayMs ?? 4000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const now = options.now ?? (() => Date.now());
  const url = `${options.endpoint ?? SQL_ENDPOINT}/api/v1/accounts/${encodeURIComponent(options.accountId)}/basin-sql/query/${encodeURIComponent(options.bucket)}`;
  const warehouse = `${options.accountId}_${options.bucket}`;

  async function once(sql: string, signal: AbortSignal | undefined): Promise<Omit<SqlResult, "durationMs" | "cached">> {
    const response = await send(options, {
      method: "POST",
      url,
      body: { warehouse, query: sql },
      ...(signal === undefined ? {} : { signal }),
    });
    const text = await readGuarded(response, maxBytes, sql);
    if (!response.ok) throw cloudflareFailure(response, text, "Basin SQL", { sql });
    const body = parseJson(text, response.status, "Basin SQL");
    const envelope = CloudflareEnvelope.safeParse(body);
    if (!envelope.success) {
      throw new BasinError(
        "invalid_response",
        `Basin SQL answered ${response.status} with a body that is not an envelope.`,
        {
          status: response.status,
          sql,
        },
      );
    }
    if (!envelope.data.success) throw envelopeFailure(response.status, envelope.data.errors, "Basin SQL", { sql });
    const result = validate(QueryResultBody, envelope.data.result, response.status, "Basin SQL");
    return {
      requestId: result.request_id,
      columns: result.schema,
      rows: result.rows,
      metrics: result.metrics,
      bytesScanned: result.metrics.bytes_scanned,
    };
  }

  return {
    async query(sql, { signal } = {}) {
      const started = now();
      const hit = await options.cache?.get(sql);
      if (hit !== undefined) return { ...hit, cached: true, durationMs: now() - started };

      const release = await gate.acquire();
      try {
        for (let attempt = 1; ; attempt += 1) {
          try {
            const result: SqlResult = { ...(await once(sql, signal)), cached: false, durationMs: now() - started };
            await options.cache?.set(sql, result);
            return result;
          } catch (error) {
            // An edge failure and no answer are retried here. A rate limit is thrown with Basin's `Retry-After`, for the caller to wait out.
            const retryable =
              error instanceof BasinError && ((error.kind === "edge" && error.retryable) || error.kind === "network");
            if (!retryable || attempt >= attempts || signal?.aborted === true) throw error;
            await sleep(Math.min(maxDelay, baseDelay * 2 ** (attempt - 1)));
          }
        }
      } finally {
        release();
      }
    },
  };
}
