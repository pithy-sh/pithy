// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  CamelCasePlugin,
  type Compilable,
  Kysely,
  type KyselyPlugin,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryId,
  type QueryResult,
  type RootOperationNode,
  type UnknownRow,
} from "kysely";
import { UnsupportedSyntaxPlugin } from "kysely-basin/src/guard/unsupportedSyntax";
import type { z } from "zod";
import { type BackfillOptions, type BackfillResult, runBackfill } from "./backfill/backfill";
import { BasinError } from "./error";
import { type SnapshotReader, type TableHealth, tableHealth } from "./health/health";
import {
  type Materialization,
  type MaterializeOptions,
  type MaterializeResult,
  runMaterialization,
  type TableWriter,
} from "./materialize/materialize";
import type { StreamType } from "./pipelines/client";
import { BasinRuntimeDialect, type QueryEvent } from "./read/driver";
import { MissingTables } from "./read/missing";
import { type ResultTypes, ResultTypesPlugin } from "./read/resultTypes";
import { parseSystemJobs, SystemJobs, type SystemJobsOptions } from "./read/systemJob";
import { readTargets } from "./read/targets";
import { VersionUnionPlugin } from "./read/union";
import { createSqlClient, type SqlClient, type SqlClientOptions, type SqlResult } from "./sql/client";
import type { DedupedTables, RowOf, Table, TableSchema, VariantTables } from "./table/define";
import { sameType } from "./table/fields";
import { INGEST_COLUMN, INGEST_FIELD, toSnakeCase } from "./table/naming";
import type { VersionManifest } from "./versions/manifest";
import { type IngestOptions, type InsertResult, insertRows } from "./write/insert";

type UnionToIntersection<U> = (U extends unknown ? (value: U) => void : never) extends (value: infer I) => void
  ? I
  : never;
type Entry<T> =
  T extends Table<infer Name, infer S extends TableSchema, infer Deduped>
    ? Record<Name, RowOf<S>> & VariantTables<Name, S> & DedupedTables<Name, S, Deduped>
    : never;
type Simplify<T> = { [K in keyof T]: T[K] };

/** The Kysely database type of a set of tables: each table, each variant of a union table, and each deduped twin. */
export type BasinDatabase<T extends readonly Table[]> = Simplify<UnionToIntersection<Entry<T[number]>>>;

type NameOf<T> = T extends Table<infer Name> ? Name : never;
type InputOf<T extends readonly Table[], N> =
  Extract<T[number], Table<N & string>> extends Table<string, infer S> ? S["_input"] : never;

/** How {@link createBasin} is configured. */
export interface BasinOptions<T extends readonly Table[]> {
  readonly tables: T;
  /** The version manifest `sync()` returned. */
  readonly versions: VersionManifest;
  /**
   * A SQL client, or what to build one from: account, bucket and an API token with Workers R2 SQL Read and Workers R2
   * Storage Read. Wrangler's OAuth login carries no Basin SQL scope, so a query run on it is refused.
   */
  readonly sql: SqlClient | SqlClientOptions;
  /** Where `insert()` sends rows. */
  readonly ingest?: IngestOptions;
  /** More Kysely plugins, run after the case mapping and before the version union. */
  readonly plugins?: readonly KyselyPlugin[];
  /** Called with what each query cost, and the system job it ran under. */
  readonly onQuery?: (event: QueryEvent) => void;
  /**
   * The background jobs that may read several tenants in one query, by kebab-case name. A query opts in
   * with `.$systemJob(name)`. `tenants: "all"` takes no tenant filter; `tenants: "listed"` takes a
   * `tenantField IN (…)` list of at most `maxTenants` (default 1000). Time bounds hold under both. A Basin
   * that declares none refuses every cross-tenant read.
   */
  readonly systemJobs?: SystemJobsOptions;
  /**
   * The clock `insert()` judges lateness by, `backfill()` refuses a recent row by, `materialize()` times a run on, and
   * `health()` measures each table's age on.
   */
  readonly now?: () => Date;
  /**
   * Where `materialize()` writes a derived table and `backfill()` writes history: `createCatalogWriter()`
   * from `src/materialize/catalog` on Basin, or `emulator.writer` locally. A Basin given none still queries
   * and inserts, and loads no Iceberg writer.
   */
  readonly writer?: TableWriter;
  /**
   * Where `health()` reads each table's snapshots: `createSnapshotReader()` from `src/health/catalog` on Basin, or
   * `emulator.snapshots` locally.
   */
  readonly snapshots?: SnapshotReader;
}

/** A query's rows, with what it cost. */
export interface ExecuteResult<Row> {
  readonly rows: Row[];
  readonly bytesScanned: number;
  readonly durationMs: number;
  /** Basin's request id. Empty when no request was sent: every table the query reads has no rows yet. */
  readonly requestId: string;
  readonly cached: boolean;
}

/** A typed Basin: queries over every version, and inserts into the newest. */
export interface Basin<T extends readonly Table[]> {
  /** The Kysely surface: camelCase tables and columns, every version unioned, every guard installed. */
  readonly db: Kysely<BasinDatabase<T>>;
  /** Run a query and return its rows with the bytes it scanned and how long it took. */
  execute<Row>(query: Compilable<Row>): Promise<ExecuteResult<Row>>;
  /** Validate rows against the table's Zod object, then send them to its newest version. */
  insert<N extends NameOf<T[number]>>(table: N, rows: readonly InputOf<T, N>[]): Promise<InsertResult<InputOf<T, N>>>;
  /**
   * Run a query for one window and write its rows into a derived table, replacing what that window held
   * in the newest version in one commit, so a rerun of the window leaves one result. After a schema
   * change, each older version's window is emptied in a commit of its own, after the newest's. Every row is validated against the
   * target's Zod object first; a failure says whether running the window again can succeed.
   */
  materialize<P extends z.ZodObject, R extends readonly Table[]>(
    definition: Materialization<P, R>,
    options: MaterializeOptions<P>,
  ): Promise<MaterializeResult>;
  /**
   * Write history into a table, each row into its own day: validated against the table's Zod object, grouped
   * by the UTC day of its time field, and committed oldest first through Basin Catalog into the newest version,
   * `daysPerCommit` consecutive days to a commit, 1 by default, with its `__ingest_ts` set to its own time, so a
   * read bounded on the time field finds it. A row newer than `now - maxLateness` is refused: it belongs to
   * `insert()`. On a table with a latest-wins or dedupe key a rerun leaves one copy, across every version, since
   * one commit to each older version clears the keys a commit wrote from its days; a table with neither needs
   * `append: true`. The result reports each day on its own, whatever commit it went in.
   */
  backfill<N extends NameOf<T[number]>>(
    table: N,
    rows: readonly InputOf<T, N>[],
    options?: BackfillOptions,
  ): Promise<BackfillResult>;
  /**
   * Report, for every table a sink writes, when its sink last committed and how long ago, from the snapshots of the
   * newest version's table. Compaction's `replace` and a backfill's commits do not count. A table older than its
   * `staleAfter` is stale; one without a `staleAfter` never is. When snapshot expiration has removed every sink append,
   * the oldest snapshot left bounds the last one, and a table past `staleAfter` by that bound is stale too. A table with
   * no table yet, or no snapshot yet, says so in place of an age. A derived table has no sink and is left out.
   */
  health(): Promise<TableHealth[]>;
}

/**
 * `CamelCasePlugin`'s result mapping alone, run last.
 *
 * Kysely 0.29.0 hands every plugin the unmapped result and keeps only the last plugin's answer, so the
 * mapping has to be the last plugin to take effect there. Mapping an already camelCase row changes nothing.
 * It maps top-level keys alone: the driver has already camelCased each struct, and a `json` value keeps
 * the keys it was written with.
 */
class CamelCaseResults extends CamelCasePlugin {
  override transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    return args.node;
  }

  /**
   * `select *` over a version branch returns the ingest column as `__ingest_ts`, which is the row's `ingestTs`. An
   * earlier case mapping may already have spelled it `_IngestTs`.
   */
  override async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    const spellings = [INGEST_COLUMN, this.camelCase(INGEST_COLUMN)];
    const rows = args.result.rows.map((row) => {
      const found = spellings.find((key) => key in row);
      if (found === undefined) return row;
      const { [found]: ingest, ...rest } = row;
      return { ...rest, [toSnakeCase(INGEST_FIELD)]: ingest };
    });
    return super.transformResult({ ...args, result: { ...args.result, rows } });
  }
}

function isClient(value: SqlClient | SqlClientOptions): value is SqlClient {
  return typeof (value as SqlClient).query === "function";
}

/**
 * A typed Basin over a set of tables and their version manifest, needing nothing but this package.
 *
 * Reads union every version of a table, projected to its current shape, and push every predicate into
 * each version's branch so each one prunes. A query bounded on a table's time column also reads the
 * ingest days that window can reach. A latest-wins or deduped read keeps the newest row per key over
 * every version at once, and pushes only a bound on its fixed-per-key column. A table with a `tenantField` refuses, before sending, any query
 * that does not filter it with `=` and bound the time column on both sides, unless the query names one
 * of `systemJobs` with `.$systemJob(name)`, and every query is checked against the SQL Basin refuses.
 */
export function createBasin<const T extends readonly Table[]>(options: BasinOptions<T>): Basin<T> {
  const targets = readTargets(options.tables, options.versions);
  const jobsDeclared = parseSystemJobs(options.systemJobs);
  const jobs = new SystemJobs(jobsDeclared);
  const client = isClient(options.sql) ? options.sql : createSqlClient(options.sql);
  const missing = new MissingTables();
  const results = new WeakMap<QueryId, SqlResult>();
  const resultTypes = new WeakMap<QueryId, ResultTypes>();
  const versionTables = new Set(
    [...targets.values()].flatMap((target) => target.versions.map((version) => version.tableName)),
  );

  const held = new Set(options.tables.map((table) => table.name));
  for (const [name, job] of Object.entries(jobsDeclared)) {
    const missingTable = job.tables?.find((table) => !held.has(table));
    if (missingTable !== undefined) {
      throw new BasinError(
        "refused",
        `systemJobs is refused at ${name}: ${name} names ${missingTable}, which this Basin does not hold. Name one of ${[...held].join(", ")}.`,
      );
    }
  }
  const owners = Object.fromEntries([...targets.values()].map((target) => [target.key, target.table.name]));
  const guarded = Object.fromEntries(
    [...targets.values()]
      .filter((target) => target.table.tenantColumn !== undefined)
      .map((target) => [
        target.key,
        { tenantColumn: target.table.tenantColumn as string, timeColumn: target.table.timeColumn },
      ]),
  );
  const columnTypes = new Map<string, StreamType>();
  const ambiguous = new Set<string>();
  for (const column of options.tables.flatMap((table) => table.columns)) {
    const seen = columnTypes.get(column.column);
    if (seen === undefined && !ambiguous.has(column.column)) columnTypes.set(column.column, column.stream);
    else if (seen !== undefined && !sameType(seen, column.stream)) {
      columnTypes.delete(column.column);
      ambiguous.add(column.column);
    }
  }
  const nonNullable = [
    ...new Set(
      options.tables.flatMap((table) => table.fields.filter((field) => field.required).map((field) => field.name)),
    ),
  ];

  const union = new VersionUnionPlugin({ targets, isMissing: (table) => missing.has(table) });
  const db = new Kysely<BasinDatabase<T>>({
    dialect: new BasinRuntimeDialect({
      client,
      missing,
      versionTables,
      rewriteAgain: (queryId) => union.rewriteAgain(queryId),
      columnTypes,
      resultTypes,
      results,
      systemJobOf: (node) => jobs.jobOf(node),
      ...(options.onQuery === undefined ? {} : { onQuery: options.onQuery }),
    }),
    plugins: [
      jobs.reader,
      new CamelCasePlugin({ maintainNestedObjectKeys: true }),
      ...(Object.keys(guarded).length === 0 ? [] : [jobs.guard(guarded, owners)]),
      ...(options.plugins ?? []),
      new ResultTypesPlugin({ targets, results: resultTypes }),
      union,
      new UnsupportedSyntaxPlugin({ nonNullableColumns: nonNullable }),
      jobs.recorder,
      new CamelCaseResults({ maintainNestedObjectKeys: true }),
    ],
  });

  const byName = new Map(options.tables.map((table) => [table.name, table]));

  async function execute<Row>(query: Compilable<Row>): Promise<ExecuteResult<Row>> {
    const compiled = query.compile();
    const { rows } = await db.executeQuery(compiled);
    const result = results.get(compiled.queryId);
    if (result === undefined) throw new BasinError("invalid_response", "The query ran but its cost was not recorded.");
    return {
      rows,
      bytesScanned: result.bytesScanned,
      durationMs: result.durationMs,
      requestId: result.requestId,
      cached: result.cached,
    };
  }

  return {
    db,
    execute,
    async insert(name, rows) {
      const table = byName.get(name);
      const newest = options.versions.tables[name]?.versions.at(-1);
      if (table === undefined || newest === undefined)
        throw new BasinError("refused", `${name} is not a table this Basin was given.`);
      if (table.derived)
        throw new BasinError("refused", `${name} is derived. Only materialize() writes it; insert() never does.`);
      return insertRows(table, newest, rows, options.ingest ?? {}, options.now?.() ?? new Date());
    },
    async backfill(name, rows, backfillOptions) {
      const table = byName.get(name);
      if (table === undefined) throw new BasinError("refused", `${name} is not a table this Basin was given.`);
      return runBackfill(
        { versions: options.versions, writer: options.writer, now: options.now ?? (() => new Date()) },
        table,
        rows,
        backfillOptions,
      );
    },
    async health() {
      if (options.snapshots === undefined) {
        throw new BasinError(
          "refused",
          "health() reads each table's snapshots, and no snapshot reader was given. Pass createBasin({ snapshots: createSnapshotReader(…) }), or emulator.snapshots locally.",
        );
      }
      return tableHealth({
        tables: options.tables,
        versions: options.versions,
        snapshots: options.snapshots,
        ...(options.now === undefined ? {} : { now: options.now }),
      });
    },
    async materialize(definition, materializeOptions) {
      const missing = [...definition.tables, materializeOptions.into].find((table) => byName.get(table.name) !== table);
      if (missing !== undefined) {
        throw new BasinError(
          "refused",
          `materialize ${definition.name}: ${missing.name} is not a table this Basin was given. Nothing was written, final.`,
          { retryable: false },
        );
      }
      if (definition.systemJob !== undefined && !jobs.has(definition.systemJob)) {
        throw new BasinError(
          "refused",
          `materialize ${definition.name}: "${definition.systemJob}" is not a system job this Basin declares. Declare it on createBasin({ systemJobs }). Nothing was written, final.`,
          { retryable: false },
        );
      }
      return runMaterialization(
        {
          db: db as unknown as Kysely<never>,
          execute,
          versions: options.versions,
          writer: options.writer,
          now: options.now ?? (() => new Date()),
        },
        definition as unknown as Materialization<z.ZodObject, readonly Table[]>,
        materializeOptions,
      );
    },
  };
}
