// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createRequire } from "node:module";
import {
  type CompiledQuery,
  type DatabaseConnection,
  type DatabaseIntrospector,
  type Dialect,
  type DialectAdapter,
  type Driver,
  Kysely,
  type KyselyPlugin,
  type QueryCompiler,
  type QueryResult,
} from "kysely";
import { BasinIntrospector } from "kysely-basin";
import type { GuardedTable } from "kysely-basin/src/guard/requiredPredicate";
import { UnsupportedSyntaxPlugin } from "kysely-basin/src/guard/unsupportedSyntax";
import type { DuckDbDialect } from "kysely-duckdb";
import { BasinError, classifyFailure } from "../error";
import { parseSystemJobs, SystemJobs, type SystemJobsOptions } from "../read/systemJob";
import { QueryRefused } from "./failure";
import type { BasinStore } from "./store";
import { localRow } from "./values";

/**
 * `kysely-duckdb`'s dialect class.
 *
 * Loaded through `require`: its ES module build imports two names from `kysely` that `kysely` 0.29 no
 * longer exports there, and fails to link, while its CommonJS build loads.
 */
export function duckDbDialectClass(): typeof DuckDbDialect {
  const required = createRequire(import.meta.url)("kysely-duckdb") as { DuckDbDialect: typeof DuckDbDialect };
  return required.DuckDbDialect;
}

function readOnly(): never {
  throw new BasinError("refused", "The local Basin is read-only and has no transactions, as Basin SQL has none.");
}

class LocalConnection implements DatabaseConnection {
  readonly #store: BasinStore;

  constructor(store: BasinStore) {
    this.#store = store;
  }

  async executeQuery<R>(compiled: CompiledQuery): Promise<QueryResult<R>> {
    try {
      const read = await this.#store.read(compiled.sql, compiled.parameters);
      return { rows: read.rows.map(localRow) as R[] };
    } catch (error) {
      if (!(error instanceof QueryRefused)) throw error;
      const { status, code, message } = error.failure;
      throw new BasinError(classifyFailure(status, message, code), message, {
        status,
        code,
        sql: compiled.sql,
        cause: error,
      });
    }
  }

  // biome-ignore lint/correctness/useYield: a stream is refused before it starts.
  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new BasinError("refused", "Basin SQL has no cursor. Run the query with a LIMIT instead of streaming it.");
  }
}

class LocalDriver implements Driver {
  readonly #connection: LocalConnection;

  constructor(store: BasinStore) {
    this.#connection = new LocalConnection(store);
  }

  async init(): Promise<void> {}
  async acquireConnection(): Promise<DatabaseConnection> {
    return this.#connection;
  }
  async beginTransaction(): Promise<void> {
    readOnly();
  }
  async commitTransaction(): Promise<void> {
    readOnly();
  }
  async rollbackTransaction(): Promise<void> {
    readOnly();
  }
  async releaseConnection(): Promise<void> {}
  async destroy(): Promise<void> {}
}

/**
 * The local leg's dialect: `kysely-duckdb`'s compiler and adapter, running on the emulator's store.
 *
 * Reads go through the store, so the local leg refuses a second statement or a write as Basin does, and
 * hands a timestamp back as a `Date` read in UTC. A query the engine refuses is thrown as a
 * {@link BasinError} of the kind the SQL route's answer would be.
 */
export class LocalBasinDialect implements Dialect {
  readonly #store: BasinStore;
  readonly #duckdb: DuckDbDialect;

  constructor(store: BasinStore) {
    this.#store = store;
    const Dialect = duckDbDialectClass();
    this.#duckdb = new Dialect({ database: () => Promise.reject(new BasinError("refused", "Not used.")) });
  }

  createDriver(): Driver {
    return new LocalDriver(this.#store);
  }
  createQueryCompiler(): QueryCompiler {
    return this.#duckdb.createQueryCompiler();
  }
  createAdapter(): DialectAdapter {
    return this.#duckdb.createAdapter();
  }
  createIntrospector(): DatabaseIntrospector {
    return new BasinIntrospector();
  }
}

/** How {@link createLocalDb} is configured. */
export interface LocalDbOptions {
  /** Tables every query must filter on a tenant and bound in time, keyed as the query spells them. */
  readonly tables?: Readonly<Record<string, GuardedTable>>;
  /** Columns known never to hold `NULL`, so `NOT IN (subquery)` against them is allowed. */
  readonly nonNullableColumns?: readonly string[];
  /** More plugins, run before the guards. */
  readonly plugins?: readonly KyselyPlugin[];
  /** The system jobs a query may name with `.$systemJob(name)`, as `createBasin({ systemJobs })` takes them. */
  readonly systemJobs?: SystemJobsOptions;
}

/**
 * A Kysely instance over the emulator's DuckDB, compiled by `kysely-duckdb`, with `kysely-basin`'s
 * guards installed: it refuses what Basin refuses, before DuckDB sees the query. A query naming one of
 * `systemJobs` is relaxed as `createBasin` relaxes it.
 */
export function createLocalDb<DB>(store: BasinStore, options: LocalDbOptions = {}): Kysely<DB> {
  const tables = options.tables ?? {};
  const jobs = new SystemJobs(parseSystemJobs(options.systemJobs));
  return new Kysely<DB>({
    dialect: new LocalBasinDialect(store),
    plugins: [
      jobs.reader,
      ...(options.plugins ?? []),
      ...(Object.keys(tables).length === 0 ? [] : [jobs.guard(tables)]),
      new UnsupportedSyntaxPlugin(
        options.nonNullableColumns === undefined ? {} : { nonNullableColumns: options.nonNullableColumns },
      ),
    ],
  });
}
