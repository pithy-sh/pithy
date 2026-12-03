// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { SqlClient, SqlResult } from "../sql/client";
import { BACKFILL_COLUMN, INGEST_COLUMN, MARKER_COLUMN } from "../table/naming";
import type { VersionManifest } from "../versions/manifest";

/** The part of a SQLite connection the stand-in uses, such as `node:sqlite`'s `DatabaseSync`. */
export interface SqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...values: unknown[]): unknown[];
    run(...values: unknown[]): unknown;
  };
}

/** A SQL engine standing in for Basin SQL in tests, over every version table a manifest names. */
export interface SqliteBasin {
  /** A {@link SqlClient} that runs each compiled query against the stand-in. */
  readonly client: SqlClient;
  /** Every query it ran, as Basin would have received it. */
  readonly queries: string[];
  /** Land rows in one version table, `__ingest_ts` included. A `Date` is stored as its ISO string. */
  land(tableName: string, rows: readonly Record<string, unknown>[]): void;
}

function quote(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/** Where each character of `sql` sits: its paren depth, or -1 inside a string literal or a quoted name. */
function depths(sql: string): number[] {
  const found: number[] = [];
  let depth = 0;
  let quoted: string | undefined;
  for (const char of sql) {
    if (quoted !== undefined) {
      found.push(-1);
      if (char === quoted) quoted = undefined;
      continue;
    }
    if (char === "'" || char === '"') {
      quoted = char;
      found.push(-1);
      continue;
    }
    if (char === "(") depth += 1;
    found.push(depth);
    if (char === ")") depth -= 1;
  }
  return found;
}

const QUALIFY = " qualify row_number() over (";
const NEWEST = " = 1";

/**
 * One `select … qualify row_number() over (…) = 1` rewritten as SQLite runs it: the row number selected
 * under `__row` in a subquery, and the rows whose number is 1 kept outside it. Any other `QUALIFY` is refused.
 */
function withoutQualify(sql: string): string {
  const at = sql.indexOf(QUALIFY);
  if (at === -1) return sql;
  const level = depths(sql);
  const depth = level[at] as number;
  let start = at;
  while (start > 0 && !(sql[start - 1] === "(" && level[start - 1] === depth)) start -= 1;
  let end = at;
  while (end < sql.length && !(sql[end] === ")" && level[end] === depth)) end += 1;
  const condition = sql.slice(at + " qualify ".length, end);
  if (!condition.endsWith(NEWEST)) throw new Error(`The stand-in runs only QUALIFY … = 1, not: ${condition}`);
  const body = sql.slice(start, at);
  const from = [...body.matchAll(/ from /g)].find((match) => level[start + match.index] === depth)?.index;
  if (from === undefined) throw new Error(`No FROM before QUALIFY in: ${body}`);
  const window = condition.slice(0, -NEWEST.length);
  const rewritten = `select * from (${body.slice(0, from)}, ${window} as "__row"${body.slice(from)}) where "__row" = 1`;
  return withoutQualify(sql.slice(0, start) + rewritten + sql.slice(end));
}

/** Basin SQL as SQLite runs it: timestamp literals as ISO strings, `QUALIFY` as a filtered subquery. */
export function toSqlite(sql: string): string {
  return withoutQualify(sql.replace(/\bTIMESTAMP '([^']*)'/g, "'$1'"));
}

function stored(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

/**
 * A Basin SQL stand-in on SQLite: each namespace an attached database, each version a table holding its
 * fields and `__ingest_ts`, and the marker and backfill columns on a stable-stream version. It answers a missing table as Basin does, with a `not_found` naming it.
 */
export function sqliteBasin(manifest: VersionManifest, open: () => SqliteDatabase): SqliteBasin {
  const db = open();
  const namespaces = new Set(Object.values(manifest.tables).map((entry) => entry.namespace));
  for (const namespace of namespaces) db.exec(`attach database ':memory:' as ${quote(namespace)}`);
  const tables = new Map<string, { namespace: string; columns: string[] }>();
  for (const entry of Object.values(manifest.tables)) {
    for (const version of entry.versions) {
      const columns = [
        ...version.fields.map((field) => field.name),
        INGEST_COLUMN,
        ...(version.stream === "stable" ? [MARKER_COLUMN, BACKFILL_COLUMN] : []),
      ];
      db.exec(`create table ${quote(entry.namespace)}.${quote(version.tableName)} (${columns.map(quote).join(", ")})`);
      tables.set(version.tableName, { namespace: entry.namespace, columns });
    }
  }
  const queries: string[] = [];
  const client: SqlClient = {
    async query(sql): Promise<SqlResult> {
      queries.push(sql);
      let rows: Record<string, unknown>[];
      try {
        rows = db.prepare(toSqlite(sql)).all() as Record<string, unknown>[];
      } catch (error) {
        const missing = /no such table: ([^\s]+)/.exec(String(error))?.[1];
        if (missing !== undefined) throw new BasinError("not_found", `iceberg table not found "${missing}"`);
        throw error;
      }
      return {
        requestId: `sqlite-${queries.length}`,
        columns: [],
        rows,
        metrics: { bytes_scanned: 0 },
        bytesScanned: 0,
        durationMs: 0,
        cached: false,
      };
    },
  };
  return {
    client,
    queries,
    land(tableName, rows) {
      const table = tables.get(tableName);
      if (table === undefined) throw new Error(`${tableName} is not a version table.`);
      const insert = db.prepare(
        `insert into ${quote(table.namespace)}.${quote(tableName)} (${table.columns.map(quote).join(", ")}) values (${table.columns.map(() => "?").join(", ")})`,
      );
      for (const row of rows) insert.run(...table.columns.map((column) => stored(row[column]) ?? null));
    },
  };
}
