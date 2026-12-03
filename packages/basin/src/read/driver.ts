// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type {
  CompiledQuery,
  DatabaseConnection,
  DatabaseIntrospector,
  Dialect,
  DialectAdapter,
  Driver,
  OperationNode,
  QueryCompiler,
  QueryId,
  QueryResult,
} from "kysely";
import { BasinAdapter, BasinIntrospector } from "kysely-basin";
import { BasinQueryCompiler } from "kysely-basin/src/compiler";
import { BasinError } from "../error";
import type { StreamType } from "../pipelines/client";
import type { SqlClient, SqlResult } from "../sql/client";
import type { QueryColumn } from "../sql/result";
import { decodeValue } from "../table/fields";
import { toCamelCase } from "../table/naming";
import { emptyAnswer, readsOnlyEmptyTables } from "./empty";
import type { MissingTables } from "./missing";
import { missingTableOf } from "./missing";
import type { ResultTypes } from "./resultTypes";

/** What one execute cost, recorded for every query. */
export interface QueryEvent {
  readonly sql: string;
  readonly requestId: string;
  readonly bytesScanned: number;
  readonly durationMs: number;
  readonly cached: boolean;
  /** The system job the query ran under, when it named one. */
  readonly systemJob?: string;
  /**
   * `true` when every table the query reads has no rows, so it was answered here with no request: its
   * `requestId` is empty and nothing was scanned. Absent on a query Basin ran.
   */
  readonly answeredLocally?: true;
}

/** How a {@link BasinRuntimeDialect} is configured. */
export interface RuntimeDialectOptions {
  readonly client: SqlClient;
  readonly missing: MissingTables;
  /** Every version table a read can name. */
  readonly versionTables: ReadonlySet<string>;
  /** The query compiled under a query id, rewritten again once a version is known to be missing. */
  readonly rewriteAgain: (queryId: QueryId) => OperationNode | undefined;
  /** The stream type of each column name the tables hold, for the names that mean one type in every table. */
  readonly columnTypes?: ReadonlyMap<string, StreamType>;
  /** The stream type of each result column of a query, by the column it was selected from, by its query id. */
  readonly resultTypes?: WeakMap<QueryId, ResultTypes>;
  /** Called with what each query cost. */
  readonly onQuery?: (event: QueryEvent) => void;
  /** The system job a compiled query ran under, from the node it was compiled from. */
  readonly systemJobOf?: (node: OperationNode) => string | undefined;
  /** Where each result's cost is kept for the query that asked, by its query id. */
  readonly results: WeakMap<QueryId, SqlResult>;
}

/** How one result column is decoded, or `undefined` when it is left as Basin sent it. */
type Decoder = (value: unknown) => unknown;

/** A struct or list whose type is not known, with every object key inside it camelCase. */
function camelKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camelKeys);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [toCamelCase(key), camelKeys(item)]));
}

/**
 * Each result column's decoder. A column Basin describes as a timestamp becomes a `Date`, whatever
 * computed it. A column read from a table's list, struct or `json` column is decoded by that column's
 * type, so a date inside it is a `Date`, a struct's keys are camelCase and a `json` string is parsed.
 * The column is found by what the query selected, then by the result column's name when it means one
 * type in every table. A struct or list found by neither keeps its values and gets camelCase keys.
 */
function decoders(
  columns: readonly QueryColumn[],
  selected: ResultTypes | undefined,
  types: ReadonlyMap<string, StreamType> | undefined,
): [string, Decoder][] {
  const found: [string, Decoder][] = [];
  for (const column of columns) {
    const described = typeof column.descriptor === "object" ? column.descriptor.type.name : column.descriptor;
    const type = selected?.has(column.name) === true ? selected.get(column.name) : types?.get(column.name);
    if (described === "timestamp") found.push([column.name, (value) => decodeValue({ type: "timestamp" }, value)]);
    else if (
      type !== undefined &&
      type !== null &&
      (type.type === "list" || type.type === "struct" || type.type === "json")
    )
      found.push([column.name, (value) => decodeValue(type, value)]);
    else if ((type === undefined || type === null) && (described === "struct" || described === "list"))
      found.push([column.name, camelKeys]);
  }
  return found;
}

function decodeRow(row: Record<string, unknown>, columns: readonly [string, Decoder][]): Record<string, unknown> {
  if (columns.length === 0) return row;
  const decoded = { ...row };
  for (const [column, decode] of columns) {
    if (column in decoded) decoded[column] = decode(decoded[column]);
  }
  return decoded;
}

class RuntimeConnection implements DatabaseConnection {
  readonly #options: RuntimeDialectOptions;
  readonly #compiler = new BasinQueryCompiler();

  constructor(options: RuntimeDialectOptions) {
    this.#options = options;
  }

  async executeQuery<R>(compiled: CompiledQuery, options?: { readonly signal?: AbortSignal }): Promise<QueryResult<R>> {
    const { client, missing, versionTables } = this.#options;
    let node: OperationNode = compiled.query;
    let sql = compiled.sql;
    for (;;) {
      if (readsOnlyEmptyTables(node)) {
        const rows = emptyAnswer(node, sql);
        this.#options.results.set(compiled.queryId, {
          requestId: "",
          columns: [],
          rows,
          metrics: { bytes_scanned: 0 },
          bytesScanned: 0,
          durationMs: 0,
          cached: false,
        });
        this.#report(
          { sql, requestId: "", bytesScanned: 0, durationMs: 0, cached: false, answeredLocally: true },
          compiled,
        );
        return { rows: rows as R[] };
      }
      try {
        const result = await client.query(sql, options?.signal === undefined ? {} : { signal: options.signal });
        this.#options.results.set(compiled.queryId, result);
        this.#report(
          {
            sql,
            requestId: result.requestId,
            bytesScanned: result.bytesScanned,
            durationMs: result.durationMs,
            cached: result.cached,
          },
          compiled,
        );
        const columns = decoders(
          result.columns,
          this.#options.resultTypes?.get(compiled.queryId),
          this.#options.columnTypes,
        );
        return { rows: result.rows.map((row) => decodeRow(row, columns)) as R[] };
      } catch (error) {
        const table = missingTableOf(error);
        if (table === undefined || !versionTables.has(table)) throw error;
        missing.add(table);
        const rewritten = this.#options.rewriteAgain(compiled.queryId);
        if (rewritten === undefined) throw error;
        const next = this.#compiler.compileQuery(rewritten as typeof compiled.query, compiled.queryId).sql;
        if (next === sql) throw error;
        node = rewritten;
        sql = next;
      }
    }
  }

  #report(event: QueryEvent, compiled: CompiledQuery): void {
    if (this.#options.onQuery === undefined) return;
    const systemJob = this.#options.systemJobOf?.(compiled.query);
    this.#options.onQuery({ ...event, ...(systemJob === undefined ? {} : { systemJob }) });
  }

  // biome-ignore lint/correctness/useYield: a stream is refused before it starts.
  async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {
    throw new BasinError("refused", "Basin SQL has no cursor. Run the query with a LIMIT instead of streaming it.");
  }
}

function readOnly(): never {
  throw new BasinError("refused", "Basin SQL is read-only and has no transactions.");
}

class RuntimeDriver implements Driver {
  readonly #connection: RuntimeConnection;

  constructor(options: RuntimeDialectOptions) {
    this.#connection = new RuntimeConnection(options);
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
 * `kysely-basin`'s compiler and adapter over this package's SQL client.
 *
 * Failures stay {@link BasinError}s. When Basin reports a version table missing, which a version
 * `sync()` just minted is until its first rows land, the query is rewritten without that version and run
 * again. A table with no version left reads as an empty table, and a query that reads nothing else is
 * answered here, with no request, since Basin refuses a query that names no table.
 */
export class BasinRuntimeDialect implements Dialect {
  readonly #options: RuntimeDialectOptions;

  constructor(options: RuntimeDialectOptions) {
    this.#options = options;
  }

  createDriver(): Driver {
    return new RuntimeDriver(this.#options);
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
