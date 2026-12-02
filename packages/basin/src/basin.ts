// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  CamelCasePlugin,
  type Compilable,
  Kysely,
  type KyselyPlugin,
  type PluginTransformQueryArgs,
  type QueryId,
  type RootOperationNode,
} from "kysely";
import { RequiredPredicatePlugin } from "kysely-basin/src/guard/requiredPredicate";
import { UnsupportedSyntaxPlugin } from "kysely-basin/src/guard/unsupportedSyntax";
import { BasinError } from "./error";
import type { StreamType } from "./pipelines/client";
import { BasinRuntimeDialect, type QueryEvent } from "./read/driver";
import { MissingTables } from "./read/missing";
import { type ResultTypes, ResultTypesPlugin } from "./read/resultTypes";
import { readTargets } from "./read/targets";
import { VersionUnionPlugin } from "./read/union";
import { createSqlClient, type SqlClient, type SqlClientOptions, type SqlResult } from "./sql/client";
import type { DedupedTables, RowOf, Table, TableSchema, VariantTables } from "./table/define";
import { sameType } from "./table/fields";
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
  /** A SQL client, or what to build one from: account, bucket and a token with Basin SQL Read. */
  readonly sql: SqlClient | SqlClientOptions;
  /** Where `insert()` sends rows. */
  readonly ingest?: IngestOptions;
  /** More Kysely plugins, run after the case mapping and before the version union. */
  readonly plugins?: readonly KyselyPlugin[];
  /** Called with what each query cost. */
  readonly onQuery?: (event: QueryEvent) => void;
  /** The clock `insert()` judges lateness by. */
  readonly now?: () => Date;
}

/** A query's rows, with what it cost. */
export interface ExecuteResult<Row> {
  readonly rows: Row[];
  readonly bytesScanned: number;
  readonly durationMs: number;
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
 * that does not filter it with `=` and bound the time column on both sides, and every query is checked
 * against the SQL Basin refuses.
 */
export function createBasin<const T extends readonly Table[]>(options: BasinOptions<T>): Basin<T> {
  const targets = readTargets(options.tables, options.versions);
  const client = isClient(options.sql) ? options.sql : createSqlClient(options.sql);
  const missing = new MissingTables();
  const results = new WeakMap<QueryId, SqlResult>();
  const resultTypes = new WeakMap<QueryId, ResultTypes>();
  const versionTables = new Set(
    [...targets.values()].flatMap((target) => target.versions.map((version) => version.tableName)),
  );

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

  const db = new Kysely<BasinDatabase<T>>({
    dialect: new BasinRuntimeDialect({
      client,
      missing,
      versionTables,
      columnTypes,
      resultTypes,
      results,
      ...(options.onQuery === undefined ? {} : { onQuery: options.onQuery }),
    }),
    plugins: [
      new CamelCasePlugin({ maintainNestedObjectKeys: true }),
      ...(Object.keys(guarded).length === 0 ? [] : [new RequiredPredicatePlugin({ tables: guarded })]),
      ...(options.plugins ?? []),
      new ResultTypesPlugin({ targets, results: resultTypes }),
      new VersionUnionPlugin({ targets, isMissing: (table) => missing.has(table) }),
      new UnsupportedSyntaxPlugin({ nonNullableColumns: nonNullable }),
      new CamelCaseResults({ maintainNestedObjectKeys: true }),
    ],
  });

  const byName = new Map(options.tables.map((table) => [table.name, table]));

  return {
    db,
    async execute<Row>(query: Compilable<Row>) {
      const compiled = query.compile();
      const { rows } = await db.executeQuery(compiled);
      const result = results.get(compiled.queryId);
      if (result === undefined)
        throw new BasinError("invalid_response", "The query ran but its cost was not recorded.");
      return {
        rows,
        bytesScanned: result.bytesScanned,
        durationMs: result.durationMs,
        requestId: result.requestId,
        cached: result.cached,
      };
    },
    async insert(name, rows) {
      const table = byName.get(name);
      const newest = options.versions.tables[name]?.versions.at(-1);
      if (table === undefined || newest === undefined)
        throw new BasinError("refused", `${name} is not a table this Basin was given.`);
      return insertRows(table, newest, rows, options.ingest ?? {}, options.now?.() ?? new Date());
    },
  };
}
