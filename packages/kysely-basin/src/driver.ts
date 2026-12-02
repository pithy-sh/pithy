// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { CompiledQuery, DatabaseConnection, Driver, QueryResult } from "kysely";
import { BasinSqlError, toBasinSqlError } from "./error";

/** What an execute function returns: the rows Basin sent back, already parsed. */
export interface BasinExecuteResult {
  readonly rows: readonly Record<string, unknown>[];
}

/**
 * Runs one Basin SQL string and returns its rows.
 *
 * The dialect owns no HTTP. Whatever calls Basin's REST API, with whatever token, supplies this, and a
 * test supplies a stub. It throws on failure; the driver turns what it throws into a
 * {@link BasinSqlError}.
 */
export type BasinExecute = (sql: string, options?: { readonly signal?: AbortSignal }) => Promise<BasinExecuteResult>;

class BasinConnection implements DatabaseConnection {
  readonly #execute: BasinExecute;

  constructor(execute: BasinExecute) {
    this.#execute = execute;
  }

  async executeQuery<R>(
    compiledQuery: CompiledQuery,
    options?: { readonly signal?: AbortSignal },
  ): Promise<QueryResult<R>> {
    const { sql } = compiledQuery;
    try {
      const result = await this.#execute(sql, options?.signal === undefined ? undefined : { signal: options.signal });
      return { rows: [...result.rows] as R[] };
    } catch (error) {
      throw toBasinSqlError(error, sql);
    }
  }

  async *streamQuery<R>(
    compiledQuery: CompiledQuery,
    _chunkSize?: number,
    options?: { readonly signal?: AbortSignal },
  ): AsyncIterableIterator<QueryResult<R>> {
    const result = await this.executeQuery<R>(compiledQuery, options);
    for (const row of result.rows) yield { rows: [row] };
  }
}

function noTransactions(): never {
  throw new BasinSqlError("Basin SQL is read-only and has no transactions.");
}

/**
 * A driver over one execute function.
 *
 * Every query is one stateless call, so there is no pool and no connection to hold: each acquire hands
 * out the same connection, and Kysely runs queries on it concurrently.
 */
export class BasinDriver implements Driver {
  readonly #connection: BasinConnection;

  constructor(execute: BasinExecute) {
    this.#connection = new BasinConnection(execute);
  }

  async init(): Promise<void> {}

  async acquireConnection(): Promise<DatabaseConnection> {
    return this.#connection;
  }

  async beginTransaction(): Promise<void> {
    noTransactions();
  }

  async commitTransaction(): Promise<void> {
    noTransactions();
  }

  async rollbackTransaction(): Promise<void> {
    noTransactions();
  }

  async releaseConnection(): Promise<void> {}

  async destroy(): Promise<void> {}
}
