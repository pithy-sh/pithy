// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  type DuckDBConnection,
  DuckDBInstance,
  type DuckDBPreparedStatement,
  DuckDBTimestampValue,
  type DuckDBType,
  type DuckDBValue,
  StatementType,
} from "@duckdb/node-api";
import { tokenize } from "kysely-basin/src/guard/tokens";
import { BasinError } from "../error";
import {
  type BackfillScope,
  dayLabel,
  epochDay,
  type ReplaceScope,
  type RowFilter,
  scopeDays,
} from "../iceberg/filter";
import { BACKFILL_SUMMARY, type IcebergSnapshot } from "../iceberg/snapshot";
import type { StreamField } from "../pipelines/client";
import type { StableVariants } from "../pipelines/stableSql";
import { DAY } from "../table/define";
import { BACKFILL_COLUMN, MARKER_COLUMN } from "../table/naming";
import { createTableSql, INGEST_COLUMN, quoteIdentifier, rowLiterals, sqlLiteral, timestampLiteral } from "./columns";
import { explainedQuery, explainJson } from "./explain";
import { engineFailure, QueryRefused } from "./failure";
import { stableLiterals } from "./stable";

/**
 * Where each table's snapshots are logged. A namespace starts with a lowercase letter, so this schema never meets one.
 */
const SNAPSHOT_LOG = `${quoteIdentifier("_basin")}.${quoteIdentifier("snapshots")}`;

/** One commit to a table, as its snapshot's summary would name it. */
export interface StoredSnapshot {
  readonly operation: "append" | "overwrite" | "delete" | "replace";
  /** Whether a basin backfill made it. */
  readonly backfill: boolean;
}

async function logSnapshot(
  connection: DuckDBConnection,
  namespace: string,
  table: string,
  at: Date,
  snapshot: StoredSnapshot,
): Promise<void> {
  await connection.run(`CREATE SCHEMA IF NOT EXISTS ${quoteIdentifier("_basin")}`);
  await connection.run(
    `CREATE TABLE IF NOT EXISTS ${SNAPSHOT_LOG} (namespace VARCHAR NOT NULL, table_name VARCHAR NOT NULL, timestamp_ms BIGINT NOT NULL, operation VARCHAR NOT NULL, backfill BOOLEAN NOT NULL)`,
  );
  const statement = await connection.prepare(`INSERT INTO ${SNAPSHOT_LOG} VALUES ($1, $2, $3, $4, $5)`);
  bindAll(statement, [namespace, table, at.getTime(), snapshot.operation, snapshot.backfill]);
  await statement.run();
}

/** How many records one statement of a backfill names. */
const CHUNK = 500;

/** `column = value` for one key column of a version, or `undefined` when it lacks the column or the value cannot fit. */
function keyCondition(target: StoredTable, column: string, value: unknown): string | undefined {
  const field = target.fields.find((candidate) => candidate.name === column);
  const literal = field === undefined ? undefined : sqlLiteral(field, value);
  return literal === undefined ? undefined : `${quoteIdentifier(column)} = ${literal}`;
}

/** The condition that holds a row to the scope's ingest days. */
function ingestDay(scope: BackfillScope): string {
  const ingest = quoteIdentifier(INGEST_COLUMN);
  return `${ingest} >= ${timestampLiteral(scope.from.getTime())} AND ${ingest} < ${timestampLiteral(scope.to.getTime())}`;
}

/**
 * A query answering `index` when the day holds a copy of the record's key that a read keeps over it: a higher order,
 * or an equal one ingested after `ingestAt`.
 */
function outrankingCopy(
  into: string,
  inDay: string,
  index: number,
  match: string,
  order: StreamField,
  record: Readonly<Record<string, unknown>> | undefined,
  ingestAt: number,
): string {
  const column = quoteIdentifier(order.name);
  const literal = sqlLiteral(order, record?.[order.name]) ?? "NULL";
  const sameOrder = literal === "NULL" ? `${column} IS NULL` : `${column} = ${literal}`;
  const higher = literal === "NULL" ? `${column} IS NOT NULL` : `${column} > ${literal}`;
  const later = `${quoteIdentifier(INGEST_COLUMN)} > ${timestampLiteral(ingestAt)}`;
  return `SELECT ${index} AS i WHERE EXISTS (SELECT 1 FROM ${into} WHERE ${inDay} AND ${match} AND (${higher} OR (${sameOrder} AND ${later})))`;
}

/** The indexes the {@link outrankingCopy} queries answer. */
async function outranked(connection: DuckDBConnection, queries: readonly string[]): Promise<Set<number>> {
  const found = new Set<number>();
  for (let start = 0; start < queries.length; start += CHUNK) {
    const reader = await connection.runAndReadAll(queries.slice(start, start + CHUNK).join(" UNION ALL "));
    for (const row of reader.getRowObjects()) found.add(Number(row.i));
  }
  return found;
}

/**
 * Run `count` over each UTC day's key conditions apart, oldest first, so a scope of several days reports each day's
 * share by the day of the record a condition came from.
 */
async function countByDay(
  matches: readonly { readonly match: string; readonly day: string }[],
  count: (some: readonly string[]) => Promise<number>,
): Promise<Map<string, number>> {
  const byDay = new Map<string, string[]>();
  for (const { match, day } of matches) byDay.set(day, [...(byDay.get(day) ?? []), match]);
  const counted = new Map<string, number>();
  for (const day of [...byDay.keys()].sort()) counted.set(day, await count(byDay.get(day) ?? []));
  return counted;
}

/** The sum of a day-by-day count. */
function total(counted: ReadonlyMap<string, number>): number {
  return [...counted.values()].reduce((sum, rows) => sum + rows, 0);
}

/** Delete the day's rows any of the key conditions names, and return how many went. */
async function deleteMatching(
  connection: DuckDBConnection,
  into: string,
  inDay: string,
  matches: readonly string[],
): Promise<number> {
  let deleted = 0;
  for (let start = 0; start < matches.length; start += CHUNK) {
    const some = matches.slice(start, start + CHUNK).map((match) => `(${match})`);
    deleted += (await connection.run(`DELETE FROM ${into} WHERE ${inDay} AND (${some.join(" OR ")})`)).rowsChanged;
  }
  return deleted;
}

/** Count the day's rows any of the key conditions names. */
async function countMatching(
  connection: DuckDBConnection,
  into: string,
  inDay: string,
  matches: readonly string[],
): Promise<number> {
  let counted = 0;
  for (let start = 0; start < matches.length; start += CHUNK) {
    const some = matches.slice(start, start + CHUNK).map((match) => `(${match})`);
    const reader = await connection.runAndReadAll(
      `SELECT count(*) AS n FROM ${into} WHERE ${inDay} AND (${some.join(" OR ")})`,
    );
    counted += Number(reader.getRowObjects()[0]?.n ?? 0);
  }
  return counted;
}

/** A version's table: where its rows go, and the stream schema they are held to. */
export interface StoredTable {
  readonly namespace: string;
  readonly table: string;
  readonly fields: readonly StreamField[];
  /** Set when a stable stream feeds it: each record is `{ "value": row }`, read as its generated pipeline reads it. */
  readonly stable?: { readonly variants?: StableVariants | undefined };
}

/** One result column, as DuckDB typed it. */
export interface StoreColumn {
  readonly name: string;
  readonly type: DuckDBType;
}

/** What a read returned, with DuckDB's own values. */
export interface StoreRead {
  readonly columns: readonly StoreColumn[];
  readonly rows: readonly Readonly<Record<string, DuckDBValue>>[];
}

/** What an append did. */
export interface StoreAppend {
  readonly appended: number;
  /** Rows the stream schema refused. Basin accepts them at ingest and drops them later, as this does. */
  readonly dropped: number;
}

const READS = new Set<StatementType>([StatementType.SELECT, StatementType.EXPLAIN]);

/** Words a read starts with. Anything else is refused before DuckDB binds it to a table. */
const READ_STARTS = new Set(["SELECT", "WITH", "EXPLAIN", "FROM", "VALUES", "TABLE", "SHOW", "DESCRIBE", "("]);

function refuse(message: string): never {
  throw new QueryRefused({ status: 400, code: 40003, message: `invalid SQL: ${message}` });
}

function startsAsRead(sql: string): boolean {
  return READ_STARTS.has(tokenize(sql)[0]?.upper ?? "");
}

function bindAll(statement: DuckDBPreparedStatement, parameters: readonly unknown[]): void {
  parameters.forEach((value, at) => {
    const index = at + 1;
    if (value === null || value === undefined) statement.bindNull(index);
    else if (value instanceof Date)
      statement.bindTimestamp(index, new DuckDBTimestampValue(BigInt(value.getTime()) * 1000n));
    else if (typeof value === "bigint") statement.bindBigInt(index, value);
    else if (typeof value === "number" && Number.isSafeInteger(value)) statement.bindBigInt(index, BigInt(value));
    else if (typeof value === "number") statement.bindDouble(index, value);
    else if (typeof value === "string") statement.bindVarchar(index, value);
    else if (typeof value === "boolean") statement.bindBoolean(index, value);
    else if (value instanceof Uint8Array) statement.bindBlob(index, value);
    else
      throw new QueryRefused({
        status: 400,
        code: 40004,
        message: `invalid query: parameter ${index} is a ${typeof value}, which has no SQL type here.`,
      });
  });
}

/**
 * Basin's tables, held in one DuckDB file.
 *
 * Each table is `namespace.table`, created with its first rows as a sink creates it, with the hidden
 * `__ingest_ts` column every sink-created table carries. Reads are one statement and read-only, as Basin
 * SQL takes them. Writes run one at a time.
 */
export class BasinStore {
  readonly #instance: DuckDBInstance;
  #writes: Promise<unknown> = Promise.resolve();

  private constructor(instance: DuckDBInstance) {
    this.#instance = instance;
  }

  /**
   * Open the store at `file`, creating it when it is not there. Nothing is written beside it but DuckDB's
   * own WAL, and nothing is read but its tables: a path in `FROM` is refused, as Basin reads tables only.
   */
  static async open(file: string): Promise<BasinStore> {
    const instance = await DuckDBInstance.create(file, {
      autoinstall_known_extensions: "false",
      enable_external_access: "false",
    });
    return new BasinStore(instance);
  }

  async #with<T>(work: (connection: DuckDBConnection) => Promise<T>): Promise<T> {
    const connection = await this.#instance.connect();
    try {
      return await work(connection);
    } finally {
      connection.closeSync();
    }
  }

  #write<T>(work: (connection: DuckDBConnection) => Promise<T>): Promise<T> {
    const next = this.#writes.then(() => this.#with(work));
    this.#writes = next.catch(() => undefined);
    return next;
  }

  /**
   * Run one read-only statement, refusing anything else as Basin does: a second statement, or a statement
   * that is not a query. A table or namespace that is not there is refused as Basin's 404. Basin's
   * `EXPLAIN FORMAT JSON` is answered with a Basin-shaped plan whose estimates come from DuckDB.
   */
  async read(sql: string, parameters: readonly unknown[] = []): Promise<StoreRead> {
    return this.#with(async (connection) => {
      try {
        const explained = explainedQuery(sql);
        if (explained !== undefined) {
          if (parameters.length > 0) refuse("EXPLAIN FORMAT JSON takes no parameters");
          const extracted = await connection.extractStatements(explained);
          if (extracted.count !== 1) refuse(`expected a single SQL statement, got ${extracted.count} instead`);
          if (!startsAsRead(explained)) refuse("only read-only queries are allowed");
          const statement = await extracted.prepare(0);
          if (statement.statementType !== StatementType.SELECT) refuse("only read-only queries are allowed");
          return await explainJson(connection, explained);
        }
        const extracted = await connection.extractStatements(sql);
        if (extracted.count !== 1) refuse(`expected a single SQL statement, got ${extracted.count} instead`);
        if (!startsAsRead(sql)) refuse("only read-only queries are allowed");
        const statement = await extracted.prepare(0);
        if (!READS.has(statement.statementType)) refuse("only read-only queries are allowed");
        bindAll(statement, parameters);
        const reader = await statement.runAndReadAll();
        const types = reader.columnTypes();
        return {
          columns: reader.columnNames().map((name, index) => ({ name, type: types[index] as DuckDBType })),
          rows: reader.getRowObjects(),
        };
      } catch (error) {
        throw new QueryRefused(engineFailure(error, sql));
      }
    });
  }

  /**
   * Append records to a version's table, creating it with the first rows that fit. A record the stream
   * schema refuses is dropped, as Basin drops it after ingest.
   */
  async append(target: StoredTable, records: readonly unknown[], ingestedAt: Date): Promise<StoreAppend> {
    const ingest = timestampLiteral(ingestedAt.getTime()) as string;
    const rows: string[] = [];
    const stable = target.stable;
    for (const record of records) {
      const literals =
        stable === undefined
          ? rowLiterals(target.fields, record)
          : stableLiterals(target.fields, stable.variants, record);
      if (literals !== undefined) rows.push(`(${[ingest, ...literals].join(", ")})`);
    }
    const dropped = records.length - rows.length;
    if (rows.length === 0) return { appended: 0, dropped };
    const names = [INGEST_COLUMN, ...target.fields.map((field) => field.name), ...(stable ? [MARKER_COLUMN] : [])];
    const columns = names.map(quoteIdentifier).join(", ");
    const into = `${quoteIdentifier(target.namespace)}.${quoteIdentifier(target.table)}`;
    await this.#write(async (connection) => {
      for (const statement of createTableSql(target.namespace, target.table, target.fields, stable !== undefined))
        await connection.run(statement);
      await connection.run("BEGIN TRANSACTION");
      try {
        await connection.run(`INSERT INTO ${into} (${columns}) VALUES ${rows.join(", ")}`);
        await logSnapshot(connection, target.namespace, target.table, ingestedAt, {
          operation: "append",
          backfill: false,
        });
        await connection.run("COMMIT");
      } catch (error) {
        await connection.run("ROLLBACK");
        throw error;
      }
    });
    return { appended: rows.length, dropped };
  }

  /** Log a commit another writer made to a table: a backfill, a window's replacement, a delete, or compaction. */
  async recordSnapshot(namespace: string, table: string, at: Date, snapshot: StoredSnapshot): Promise<void> {
    await this.#write((connection) => logSnapshot(connection, namespace, table, at, snapshot));
  }

  /**
   * A table's snapshots, oldest first, as its Iceberg metadata would list them: an id, the commit's time and its
   * summary. `undefined` when the table is not there.
   */
  async snapshots(namespace: string, table: string): Promise<IcebergSnapshot[] | undefined> {
    if (!(await this.hasTable(namespace, table))) return undefined;
    return this.#with(async (connection) => {
      const logged = await connection.runAndReadAll(
        "SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = '_basin' AND table_name = 'snapshots'",
      );
      if (Number(logged.getRowObjects()[0]?.n ?? 0) === 0) return [];
      const reader = await connection.runAndReadAll(
        `SELECT timestamp_ms, operation, backfill FROM ${SNAPSHOT_LOG} WHERE namespace = $1 AND table_name = $2 ORDER BY rowid`,
        [namespace, table],
      );
      return reader.getRowObjects().map((row, index) => ({
        "snapshot-id": index + 1,
        "timestamp-ms": Number(row.timestamp_ms),
        summary: { operation: String(row.operation), ...(row.backfill === true ? { [BACKFILL_SUMMARY]: "true" } : {}) },
      }));
    });
  }

  /**
   * Delete the rows a filter matches, as a delete commit does on Basin: every named column equal, in the
   * ingest days wholly before `ingestBefore`'s day. Returns how many went. A table that is not there is
   * Basin's 404, as a `not_found` {@link BasinError}.
   */
  async deleteRows(namespace: string, table: string, filter: RowFilter): Promise<number> {
    const columns = Object.entries(filter.equals);
    if (columns.length === 0 && filter.ingestBefore === undefined) {
      throw new BasinError("refused", "A row delete names a column or an ingest bound. Neither would drop the table.");
    }
    if (!(await this.hasTable(namespace, table))) {
      throw new BasinError("not_found", `iceberg table not found "${namespace}.${table}"`, { status: 404 });
    }
    const parameters: unknown[] = columns.map(([, value]) => value);
    const conditions = columns.map(([column], at) => `${quoteIdentifier(column)} = $${at + 1}`);
    if (filter.ingestBefore !== undefined) {
      parameters.push(new Date(epochDay(filter.ingestBefore) * DAY));
      conditions.push(`${quoteIdentifier(INGEST_COLUMN)} < $${parameters.length}`);
    }
    const from = `${quoteIdentifier(namespace)}.${quoteIdentifier(table)}`;
    return this.#write(async (connection) => {
      const statement = await connection.prepare(`DELETE FROM ${from} WHERE ${conditions.join(" AND ")}`);
      bindAll(statement, parameters);
      return (await statement.run()).rowsChanged;
    });
  }

  /**
   * Create a version's table with no rows, as `sync()` creates a derived table through Basin Catalog, or as a sink
   * that had landed rows would have made a live version's.
   */
  async createTable(target: StoredTable): Promise<void> {
    await this.#write(async (connection) => {
      for (const statement of createTableSql(
        target.namespace,
        target.table,
        target.fields,
        target.stable !== undefined,
      ))
        await connection.run(statement);
    });
  }

  /**
   * Replace one window of a table in one transaction, as an overwrite commit does on Basin: every row the
   * scope names goes, and the records arrive with `ingestedAt` as their `__ingest_ts`. A record the
   * table's schema refuses fails the whole write, and nothing changes. A table that is not there is
   * Basin's 404.
   */
  async replaceWindow(
    target: StoredTable,
    scope: ReplaceScope,
    records: readonly unknown[],
    ingestedAt: Date,
  ): Promise<{ replaced: number; written: number }> {
    if (!(await this.hasTable(target.namespace, target.table))) {
      throw new BasinError("not_found", `iceberg table not found "${target.namespace}.${target.table}"`, {
        status: 404,
      });
    }
    const ingest = timestampLiteral(ingestedAt.getTime()) as string;
    const rows = records.map((record, index) => {
      const literals = rowLiterals(target.fields, record);
      if (literals === undefined) {
        throw new BasinError("invalid_row", `Row ${index} does not fit ${target.namespace}.${target.table}.`);
      }
      return `(${[ingest, ...literals].join(", ")})`;
    });
    const equals = Object.entries(scope.equals);
    const parameters: unknown[] = [scope.from, scope.to, ...equals.map(([, value]) => value)];
    const conditions = [
      `${quoteIdentifier(scope.timeColumn)} >= $1`,
      `${quoteIdentifier(scope.timeColumn)} < $2`,
      ...equals.map(([column], at) => `${quoteIdentifier(column)} = $${at + 3}`),
    ];
    const into = `${quoteIdentifier(target.namespace)}.${quoteIdentifier(target.table)}`;
    const columns = [INGEST_COLUMN, ...target.fields.map((field) => field.name)].map(quoteIdentifier).join(", ");
    return this.#write(async (connection) => {
      await connection.run("BEGIN TRANSACTION");
      try {
        const statement = await connection.prepare(`DELETE FROM ${into} WHERE ${conditions.join(" AND ")}`);
        bindAll(statement, parameters);
        const replaced = (await statement.run()).rowsChanged;
        if (rows.length > 0) await connection.run(`INSERT INTO ${into} (${columns}) VALUES ${rows.join(", ")}`);
        await connection.run("COMMIT");
        return { replaced, written: rows.length };
      } catch (error) {
        await connection.run("ROLLBACK");
        throw error;
      }
    });
  }

  /**
   * Write one or more consecutive UTC days of history in one transaction, as a backfill commit does on Basin: each
   * record's `__ingest_ts` is its own time, and with a key, the rows of those days carrying a written key go first.
   * With an order, a record a read would not keep over a copy of its key already in those days is not written, and
   * that copy stays. A record outside the scope, or one the schema refuses, fails the whole write. A table its sink
   * has not made yet is Basin's 404. On a stable-stream version each written row carries the backfill column `true`,
   * and the marker row, whose key columns are `NULL`, never matches a written key. A scope of more than one day
   * reports each day's share in `days`, by the day of each written record.
   */
  async backfillDay(
    target: StoredTable,
    scope: BackfillScope,
    records: readonly Readonly<Record<string, unknown>>[],
  ): Promise<{
    replaced: number;
    written: number;
    days?: { day: string; replaced: number; written: number }[];
  }> {
    const { first, last } = scopeDays(scope);
    if (!(await this.hasTable(target.namespace, target.table))) {
      throw new BasinError("not_found", `iceberg table not found "${target.namespace}.${target.table}"`, {
        status: 404,
      });
    }
    const orderField =
      scope.order === undefined ? undefined : target.fields.find((field) => field.name === scope.order);
    if (scope.order !== undefined && orderField === undefined) {
      throw new BasinError("refused", `${target.namespace}.${target.table} has no column ${scope.order} to order by.`);
    }
    const stable = target.stable !== undefined;
    const ingestAt: number[] = [];
    const rows = records.map((record, index) => {
      const at = Date.parse(String(record[scope.timeColumn]));
      const literals = rowLiterals(target.fields, record);
      if (Number.isNaN(at) || at < scope.from.getTime() || at >= scope.to.getTime() || literals === undefined) {
        throw new BasinError(
          "invalid_row",
          `Row ${index} does not fit ${target.namespace}.${target.table} on ${scope.from.toISOString().slice(0, 10)}.`,
        );
      }
      ingestAt.push(at);
      return `(${[timestampLiteral(at) as string, ...literals, ...(stable ? ["TRUE"] : [])].join(", ")})`;
    });
    const key = scope.key;
    const matches =
      key === undefined
        ? []
        : records.map((record) =>
            key
              .map((column) => {
                const condition = keyCondition(target, column, record[column]);
                if (condition === undefined) {
                  throw new BasinError(
                    "invalid_row",
                    `A row has no ${column} for ${target.namespace}.${target.table}.`,
                  );
                }
                return condition;
              })
              .join(" AND "),
          );
    const into = `${quoteIdentifier(target.namespace)}.${quoteIdentifier(target.table)}`;
    const columns = [INGEST_COLUMN, ...target.fields.map((field) => field.name), ...(stable ? [BACKFILL_COLUMN] : [])]
      .map(quoteIdentifier)
      .join(", ");
    const inDay = ingestDay(scope);
    return this.#write(async (connection) => {
      await connection.run("BEGIN TRANSACTION");
      try {
        const superseded =
          orderField === undefined
            ? new Set<number>()
            : await outranked(
                connection,
                matches.map((match, index) =>
                  outrankingCopy(into, inDay, index, match, orderField, records[index], ingestAt[index] as number),
                ),
              );
        const kept = rows.flatMap((_, index) => (superseded.has(index) ? [] : [index]));
        const written = kept.map((index) => rows[index] as string);
        const dayOf = (index: number) => dayLabel(new Date(ingestAt[index] as number));
        const replacedByDay = await countByDay(
          kept.flatMap((index) => (key === undefined ? [] : [{ match: matches[index] as string, day: dayOf(index) }])),
          (some) => deleteMatching(connection, into, inDay, some),
        );
        if (written.length > 0) await connection.run(`INSERT INTO ${into} (${columns}) VALUES ${written.join(", ")}`);
        await connection.run("COMMIT");
        const replaced = total(replacedByDay);
        if (first === last) return { replaced, written: written.length };
        const writtenByDay = new Map<string, number>();
        for (const index of kept) writtenByDay.set(dayOf(index), (writtenByDay.get(dayOf(index)) ?? 0) + 1);
        const days = [...writtenByDay.keys()]
          .sort()
          .map((day) => ({ day, replaced: replacedByDay.get(day) ?? 0, written: writtenByDay.get(day) ?? 0 }));
        return { replaced, written: written.length, days };
      } catch (error) {
        await connection.run("ROLLBACK");
        throw error;
      }
    });
  }

  /**
   * Clear one or more consecutive UTC days of an older version in one transaction, as a backfill's clear commit does
   * on Basin: the rows of those days carrying a record's key go, and no record is written. With an order, a key whose
   * copy a read keeps over the record stays, and the record's index is returned in `outranked`. A version lacking a
   * key column, or a record whose key value its column cannot hold, matches no row. With `dryRun` the rows are counted
   * and none goes. A table its sink has not made yet is Basin's 404. A scope of more than one day reports each day's
   * share in `days`, by the day of each record whose key removed a row.
   */
  async clearDay(
    target: StoredTable,
    scope: BackfillScope,
    records: readonly Readonly<Record<string, unknown>>[],
    options: { readonly dryRun?: boolean } = {},
  ): Promise<{ cleared: number; outranked: number[]; days?: { day: string; cleared: number }[] }> {
    const { first, last } = scopeDays(scope);
    const key = scope.key;
    if (key === undefined)
      throw new BasinError("refused", "An older version's day is cleared by key, and none was given.");
    if (!(await this.hasTable(target.namespace, target.table))) {
      throw new BasinError("not_found", `iceberg table not found "${target.namespace}.${target.table}"`, {
        status: 404,
      });
    }
    const matches = records.map((record) => {
      const conditions = key.map((column) => keyCondition(target, column, record[column]));
      return conditions.some((condition) => condition === undefined) ? undefined : conditions.join(" AND ");
    });
    const orderField =
      scope.order === undefined ? undefined : target.fields.find((field) => field.name === scope.order);
    const into = `${quoteIdentifier(target.namespace)}.${quoteIdentifier(target.table)}`;
    const inDay = ingestDay(scope);
    const run = async (connection: DuckDBConnection) => {
      const beaten =
        orderField === undefined
          ? new Set<number>()
          : await outranked(
              connection,
              matches.flatMap((match, index) => {
                const at = Date.parse(String(records[index]?.[scope.timeColumn]));
                return match === undefined || Number.isNaN(at)
                  ? []
                  : [outrankingCopy(into, inDay, index, match, orderField, records[index], at)];
              }),
            );
      const clearing = matches.flatMap((match, index) => {
        const at = Date.parse(String(records[index]?.[scope.timeColumn]));
        return match === undefined || beaten.has(index)
          ? []
          : [{ match, day: Number.isNaN(at) ? dayLabel(scope.from) : dayLabel(new Date(at)) }];
      });
      const clearedByDay = await countByDay(clearing, (some) =>
        options.dryRun === true
          ? countMatching(connection, into, inDay, some)
          : deleteMatching(connection, into, inDay, some),
      );
      const result = { cleared: total(clearedByDay), outranked: [...beaten].sort((a, b) => a - b) };
      if (first === last) return result;
      const days = [...clearedByDay.entries()].flatMap(([day, cleared]) => (cleared > 0 ? [{ day, cleared }] : []));
      return { ...result, days };
    };
    if (options.dryRun === true) return this.#with(run);
    return this.#write(async (connection) => {
      await connection.run("BEGIN TRANSACTION");
      try {
        const result = await run(connection);
        await connection.run("COMMIT");
        return result;
      } catch (error) {
        await connection.run("ROLLBACK");
        throw error;
      }
    });
  }

  /** Create a namespace with no table in it yet, as `sync()` leaves one on Basin before the first rows land. */
  async createNamespace(namespace: string): Promise<void> {
    await this.#write((connection) => connection.run(`CREATE SCHEMA IF NOT EXISTS ${quoteIdentifier(namespace)}`));
  }

  /** Whether a version's table exists, which it does once rows have landed in it. */
  async hasTable(namespace: string, table: string): Promise<boolean> {
    return this.#with(async (connection) => {
      const reader = await connection.runAndReadAll(
        "SELECT count(*) AS n FROM information_schema.tables WHERE table_schema = $1 AND table_name = $2",
        [namespace, table],
      );
      return Number(reader.getRowObjects()[0]?.n ?? 0) > 0;
    });
  }

  /** Close the file. The store answers nothing after. */
  close(): void {
    this.#instance.closeSync();
  }
}
