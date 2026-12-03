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
import { type BackfillScope, epochDay, type ReplaceScope, type RowFilter } from "../iceberg/filter";
import type { StreamField } from "../pipelines/client";
import type { StableVariants } from "../pipelines/stableSql";
import { DAY } from "../table/define";
import { BACKFILL_COLUMN, MARKER_COLUMN } from "../table/naming";
import { createTableSql, INGEST_COLUMN, quoteIdentifier, rowLiterals, sqlLiteral, timestampLiteral } from "./columns";
import { explainedQuery, explainJson } from "./explain";
import { engineFailure, QueryRefused } from "./failure";
import { stableLiterals } from "./stable";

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
      await connection.run(`INSERT INTO ${into} (${columns}) VALUES ${rows.join(", ")}`);
    });
    return { appended: rows.length, dropped };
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
   * Write one UTC day of history in one transaction, as a backfill commit does on Basin: each record's
   * `__ingest_ts` is its own time, and with a key, the rows of that day carrying a written key go first. With
   * an order, a record a read would not keep over a copy of its key already in the day is not written, and that
   * copy stays. A record outside the day, or one the schema refuses, fails the whole write. A table its sink has
   * not made yet is Basin's 404. On a stable-stream version each written row carries the backfill column `true`, and
   * the marker row, whose key columns are `NULL`, never matches a written key.
   */
  async backfillDay(
    target: StoredTable,
    scope: BackfillScope,
    records: readonly Readonly<Record<string, unknown>>[],
  ): Promise<{ replaced: number; written: number }> {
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
                const field = target.fields.find((candidate) => candidate.name === column);
                const literal = field === undefined ? undefined : sqlLiteral(field, record[column]);
                if (literal === undefined) {
                  throw new BasinError(
                    "invalid_row",
                    `A row has no ${column} for ${target.namespace}.${target.table}.`,
                  );
                }
                return `${quoteIdentifier(column)} = ${literal}`;
              })
              .join(" AND "),
          );
    const into = `${quoteIdentifier(target.namespace)}.${quoteIdentifier(target.table)}`;
    const columns = [INGEST_COLUMN, ...target.fields.map((field) => field.name), ...(stable ? [BACKFILL_COLUMN] : [])]
      .map(quoteIdentifier)
      .join(", ");
    const ingest = quoteIdentifier(INGEST_COLUMN);
    const inDay = `${ingest} >= ${timestampLiteral(scope.from.getTime())} AND ${ingest} < ${timestampLiteral(scope.to.getTime())}`;
    const order = orderField === undefined ? undefined : quoteIdentifier(orderField.name);
    const newerHeld = (index: number): string => {
      const literal = orderField === undefined ? "NULL" : sqlLiteral(orderField, records[index]?.[orderField.name]);
      const sameOrder = literal === "NULL" ? `${order} IS NULL` : `${order} = ${literal}`;
      const higher = literal === "NULL" ? `${order} IS NOT NULL` : `${order} > ${literal}`;
      const later = `${ingest} > ${timestampLiteral(ingestAt[index] as number)}`;
      return `SELECT ${index} AS i WHERE EXISTS (SELECT 1 FROM ${into} WHERE ${inDay} AND ${matches[index]} AND (${higher} OR (${sameOrder} AND ${later})))`;
    };
    return this.#write(async (connection) => {
      await connection.run("BEGIN TRANSACTION");
      try {
        const superseded = new Set<number>();
        if (order !== undefined) {
          for (let start = 0; start < matches.length; start += 500) {
            const indices = matches.slice(start, start + 500).map((_, offset) => newerHeld(start + offset));
            const reader = await connection.runAndReadAll(indices.join(" UNION ALL "));
            for (const row of reader.getRowObjects()) superseded.add(Number(row.i));
          }
        }
        const written = rows.filter((_, index) => !superseded.has(index));
        const replacing = matches.filter((_, index) => !superseded.has(index));
        let replaced = 0;
        for (let start = 0; start < replacing.length; start += 500) {
          const some = replacing.slice(start, start + 500).map((match) => `(${match})`);
          const deleted = await connection.run(`DELETE FROM ${into} WHERE ${inDay} AND (${some.join(" OR ")})`);
          replaced += deleted.rowsChanged;
        }
        if (written.length > 0) await connection.run(`INSERT INTO ${into} (${columns}) VALUES ${written.join(", ")}`);
        await connection.run("COMMIT");
        return { replaced, written: written.length };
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
