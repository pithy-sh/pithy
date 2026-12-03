// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Basin } from "@pithy-sh/basin/src/basin";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type {
  CompiledQuery,
  DatabaseConnection,
  DatabaseIntrospector,
  Dialect,
  DialectAdapter,
  Driver,
  QueryCompiler,
  QueryResult,
} from "kysely";
import { BasinQueryCompiler } from "kysely-basin/src/compiler";
import { BasinAdapter, BasinIntrospector } from "kysely-basin/src/dialect";
import { LakehouseQueryRefusedError } from "../error/errors";

function noTransactions(): never {
  throw new LakehouseQueryRefusedError({ message: "Basin SQL has no transactions." });
}

/**
 * A query built against one Kysely instance, compiled again through a Basin's own plugins: the union of every
 * version, the guards and the case mapping. The query id is kept, since those plugins record what a query returns
 * against it.
 */
export function recompiled<T extends readonly Table[]>(basin: Basin<T>, compiled: CompiledQuery): CompiledQuery {
  const executor = basin.db.getExecutor();
  return executor.compileQuery(executor.transformQuery(compiled.query, compiled.queryId), compiled.queryId);
}

class DeferredConnection<T extends readonly Table[]> implements DatabaseConnection {
  readonly #resolve: () => Promise<Basin<T>>;

  constructor(resolve: () => Promise<Basin<T>>) {
    this.#resolve = resolve;
  }

  async executeQuery<R>(compiled: CompiledQuery): Promise<QueryResult<R>> {
    const basin = await this.#resolve();
    const { rows } = await basin.execute<R>({ compile: () => recompiled(basin, compiled) as CompiledQuery<R> });
    return { rows };
  }

  // biome-ignore lint/correctness/useYield: a stream is refused before it starts.
  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new LakehouseQueryRefusedError({
      message: "Basin SQL has no cursor. Run the query with a LIMIT instead of streaming it.",
    });
  }
}

class DeferredDriver<T extends readonly Table[]> implements Driver {
  readonly #connection: DeferredConnection<T>;

  constructor(resolve: () => Promise<Basin<T>>) {
    this.#connection = new DeferredConnection(resolve);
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

/**
 * A dialect whose Basin is not known until the first query runs. A local lakehouse reads its version manifest from
 * `pithy dev`'s service, which takes a request, and a Kysely instance compiles a query before it can wait for one.
 * So the instance built on this dialect compiles with no plugins, and its driver resolves the Basin, compiles the
 * query again through that Basin's plugins and runs it there. What a query does is exactly what it does on the Basin.
 */
export class DeferredBasinDialect<T extends readonly Table[]> implements Dialect {
  readonly #resolve: () => Promise<Basin<T>>;

  constructor(resolve: () => Promise<Basin<T>>) {
    this.#resolve = resolve;
  }

  createDriver(): Driver {
    return new DeferredDriver(this.#resolve);
  }
  createQueryCompiler(): QueryCompiler {
    return new BasinQueryCompiler();
  }
  createAdapter(): DialectAdapter {
    return new BasinAdapter();
  }
  createIntrospector(): DatabaseIntrospector {
    return new BasinIntrospector();
  }
}
