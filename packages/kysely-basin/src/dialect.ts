// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  type DatabaseIntrospector,
  type Dialect,
  type DialectAdapter,
  DialectAdapterBase,
  type Driver,
  type QueryCompiler,
  type SchemaMetadata,
  type TableMetadata,
} from "kysely";
import { BasinQueryCompiler } from "./compiler";
import { BasinDriver, type BasinExecute } from "./driver";
import { BasinSqlError } from "./error";

/** How a {@link BasinDialect} is configured. */
export interface BasinDialectConfig {
  /** Runs one SQL string against Basin and returns its rows. The dialect makes no HTTP call itself. */
  readonly execute: BasinExecute;
}

/** What Basin SQL supports, as Kysely asks it. It runs reads only, so it has no migrations and no locks. */
export class BasinAdapter extends DialectAdapterBase {
  override get supportsCreateIfNotExists(): boolean {
    return false;
  }

  async acquireMigrationLock(): Promise<void> {
    throw new BasinSqlError("Basin SQL is read-only. Kysely migrations cannot run against it.");
  }

  async releaseMigrationLock(): Promise<void> {
    throw new BasinSqlError("Basin SQL is read-only. Kysely migrations cannot run against it.");
  }
}

function noIntrospection(): never {
  throw new BasinSqlError("Basin SQL offers no introspection. Read the table's schema from Basin Catalog.");
}

/** Basin SQL has no information schema to read, so every question is refused. */
export class BasinIntrospector implements DatabaseIntrospector {
  async getSchemas(): Promise<SchemaMetadata[]> {
    noIntrospection();
  }

  async getTables(): Promise<TableMetadata[]> {
    noIntrospection();
  }
}

/**
 * The Kysely dialect for Cloudflare Basin SQL.
 *
 * ```ts
 * const db = new Kysely<Database>({
 *   dialect: new BasinDialect({ execute: (sql, { signal } = {}) => callBasin(sql, signal) }),
 * });
 * ```
 */
export class BasinDialect implements Dialect {
  readonly #config: BasinDialectConfig;

  constructor(config: BasinDialectConfig) {
    this.#config = config;
  }

  createDriver(): Driver {
    return new BasinDriver(this.#config.execute);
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
