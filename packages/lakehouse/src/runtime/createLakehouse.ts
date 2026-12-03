// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Basin, type BasinDatabase, createBasin, type ExecuteResult } from "@pithy-sh/basin/src/basin";
import type { QueryEvent } from "@pithy-sh/basin/src/read/driver";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { createSqlClient, type SqlClient } from "@pithy-sh/basin/src/sql/client";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { type InsertResult, insertRows, type StreamBinding } from "@pithy-sh/basin/src/write/insert";
import type { Compilable, CompiledQuery, Kysely, SelectQueryBuilder } from "kysely";
import { type LakehouseDefinition, streamBindingName } from "../define/lakehouse";
import { basinSystemJobs } from "../define/systemJobs";
import { LakehouseNotSyncedError, syncAction } from "../error/errors";
import { shielded, translated } from "../error/wrap";
import { type LakehouseLock, type Lockfile, lockEntry, streamTakes } from "../lock/lockfile";
import { devOriginFor } from "./devOrigin";
import { createLocalLakehouse } from "./local";

type NameOf<T> = T extends Table<infer Name> ? Name : never;
type InputOf<T extends readonly Table[], N> =
  Extract<T[number], Table<N & string>> extends Table<string, infer S> ? S["_input"] : never;

/** One table on a lakehouse surface: typed writes into its newest version, and typed reads across every version. */
export interface LakehouseTable<DB, N extends keyof DB & string, Input> {
  /**
   * Validate rows against the table's Zod object, then send them to its newest version: through the Worker's stream
   * binding when it has one, over HTTP with the runtime token otherwise. One refused row refuses the batch.
   *
   * Over HTTP, a batch larger than one request carries goes as several, and can partly land. When one of them fails,
   * `partialInsertOf(error)` from `@pithy-sh/lakehouse/src/error/wrap` names the rows committed, the rows whose
   * outcome is unknown and the rows never sent: insert the rows not sent again.
   */
  insert(rows: readonly Input[]): Promise<InsertResult<Input>>;
  /** `selectFrom` this table: every version unioned, every guard installed. Run it with `.execute()`. */
  query(): SelectQueryBuilder<DB, N, object>;
}

/** What a lakehouse serves on `c.var.lakehouse.<name>`: one surface per table, and the Kysely instance over them all. */
export type Lakehouse<T extends readonly Table[]> = {
  /** Every table and variant, for a query that reads more than one. No Basin error escapes it. */
  readonly db: Kysely<BasinDatabase<T>>;
  /** Run a query and return its rows with the bytes it scanned and how long it took. */
  execute<Row>(query: Compilable<Row>): Promise<ExecuteResult<Row>>;
  /**
   * The statement `execute` would send for a query, compiled through every version union and guard. A query a guard
   * refuses is refused here as `lakehouse/query_refused`, and nothing is sent.
   */
  compile<Row>(query: Compilable<Row>): Promise<CompiledQuery<Row>>;
} & {
  readonly [N in NameOf<T[number]>]: LakehouseTable<
    BasinDatabase<T>,
    N & keyof BasinDatabase<T> & string,
    InputOf<T, N>
  >;
};

/** What {@link createLakehouse} reads besides the definition. */
export interface CreateLakehouseOptions {
  /** The committed lockfile: every version of every table, per environment. */
  readonly lock: Lockfile;
  /** The environment to read from the lockfile. Defaults to the Worker's `ENVIRONMENT` var. */
  readonly environment?: string;
  /** The Cloudflare API token reads and HTTP writes are sent with, read on the first call that needs it. */
  readonly token: () => Promise<string>;
  readonly fetch?: Fetch;
  /** Called with what each query cost. */
  readonly onQuery?: (event: QueryEvent) => void;
  readonly now?: () => Date;
}

function hasSend(value: unknown): value is StreamBinding {
  return typeof value === "object" && value !== null && typeof (value as StreamBinding).send === "function";
}

/** The environment's entry, refusing one sync has not reached or that lacks a table the definition declares. */
function requireEntry(
  definition: LakehouseDefinition,
  options: CreateLakehouseOptions,
  environment: string | undefined,
) {
  const entry = environment === undefined ? undefined : lockEntry(options.lock, environment, definition.name);
  if (entry === undefined) {
    throw new LakehouseNotSyncedError({
      message: `The ${definition.name} lakehouse is not synced in this environment.`,
      action: syncAction(environment),
      detail: `lakehouse.lock.json has no ${definition.name} entry for ${environment ?? "an unnamed environment"}`,
    });
  }
  const unsynced = definition.tables.filter((table) => (entry.versions.tables[table.name]?.versions.length ?? 0) === 0);
  if (unsynced.length > 0) {
    throw new LakehouseNotSyncedError({
      message: `The ${definition.name} lakehouse has tables this environment has not synced.`,
      action: syncAction(environment),
      detail: `no synced version of ${unsynced.map((table) => table.name).join(", ")} in ${environment}`,
    });
  }
  return entry;
}

/**
 * One lakehouse's surface for one Worker request, built from its `env` — the kit's counterpart of `createDatabase`.
 *
 * Reads go through Basin SQL with the token `options.token` resolves, on the first query and never before. A write
 * goes through the table's stream binding, `LAKEHOUSE_<LAKEHOUSE>_<TABLE>`, when the Worker has one, and over HTTP
 * with the same token otherwise. The lockfile's entry for this environment names every version each table has, so a
 * read unions them with no lookup. Every failure is a `PithyError`: a lakehouse this environment has not synced is
 * `lakehouse/not_synced`, and so is a write to a table whose Zod object changed after the last sync, since its newest
 * stream takes the old schema. No `BasinError` or `BasinSqlError` leaves this surface.
 *
 * Under `dev`, when `pithy dev` has published the local lakehouse's origin as `PITHY_LAKEHOUSE_ORIGIN`, the surface is
 * served by that local service instead ({@link createLocalLakehouse}): no lockfile entry, no runtime token and no
 * stream binding is read. Every other environment ignores the var.
 */
export function createLakehouse<const T extends readonly Table[]>(
  env: Record<string, unknown>,
  definition: LakehouseDefinition<string, T>,
  options: CreateLakehouseOptions,
): Lakehouse<T> {
  const dev = devOriginFor(env, options.environment);
  if (dev !== undefined) {
    return createLocalLakehouse(definition, dev, {
      ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      ...(options.onQuery === undefined ? {} : { onQuery: options.onQuery }),
      ...(options.now === undefined ? {} : { now: options.now }),
    });
  }
  const environment =
    options.environment ??
    (typeof env.ENVIRONMENT === "string" && env.ENVIRONMENT !== "" ? env.ENVIRONMENT : undefined);
  const bindings: Record<string, StreamBinding> = {};
  for (const table of definition.tables) {
    const binding = env[streamBindingName(definition.name, table.name)];
    if (hasSend(binding)) bindings[table.name] = binding;
  }

  let token: Promise<string> | undefined;
  const readToken = () => {
    token ??= options.token();
    return token;
  };

  let built: { entry: LakehouseLock; basin: Basin<T>; db: Kysely<BasinDatabase<T>> } | undefined;
  const build = () => {
    if (built !== undefined) return built;
    const entry = requireEntry(definition, options, environment);
    let client: SqlClient | undefined;
    const lazyClient: SqlClient = {
      query: async (sql, queryOptions) => {
        client ??= createSqlClient({
          accountId: entry.accountId,
          bucket: entry.bucket,
          token: await readToken(),
          ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
        });
        return client.query(sql, queryOptions);
      },
    };
    const basin = createBasin({
      tables: definition.tables,
      versions: entry.versions,
      sql: lazyClient,
      ingest: { bindings },
      systemJobs: basinSystemJobs(definition),
      ...(options.onQuery === undefined ? {} : { onQuery: options.onQuery }),
      ...(options.now === undefined ? {} : { now: options.now }),
    });
    built = { entry, basin, db: shielded(basin.db) };
    return built;
  };

  const surface: Record<string, unknown> = {};
  Object.defineProperty(surface, "db", { enumerable: true, get: () => build().db });
  surface.execute = (query: Compilable<unknown>) => translated(async () => build().basin.execute(query));
  surface.compile = (query: Compilable<unknown>) => translated(async () => query.compile());
  for (const table of definition.tables) {
    surface[table.name] = Object.freeze({
      insert: (rows: readonly unknown[]) =>
        translated(async () => {
          const { basin, entry } = build();
          const newest = entry.versions.tables[table.name]?.versions.at(-1);
          if (newest === undefined || !streamTakes(newest, table.fields)) {
            throw new LakehouseNotSyncedError({
              message: `${definition.name}.${table.name} has changed since this environment was last synced. Nothing was sent.`,
              action: syncAction(environment),
              detail: `the newest locked version of ${table.name}, ${newest?.tableName ?? "none"}, has a different schema from its Zod object`,
            });
          }
          if (bindings[table.name] !== undefined) return basin.insert(table.name as never, rows as never);
          return insertRows(
            table,
            newest,
            rows,
            { token: await readToken(), ...(options.fetch === undefined ? {} : { fetch: options.fetch }) },
            options.now?.() ?? new Date(),
          );
        }),
      query: () => {
        const db = build().db as unknown as { selectFrom(name: string): unknown };
        return db.selectFrom(table.name);
      },
    });
  }
  return Object.freeze(surface) as Lakehouse<T>;
}
