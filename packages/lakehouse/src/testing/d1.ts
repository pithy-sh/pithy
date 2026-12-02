// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Binding } from "../data/tables";

/** The part of a SQLite connection the stand-in uses, such as `node:sqlite`'s `DatabaseSync`. */
export interface SqliteConnection {
  exec(sql: string): void;
  prepare(sql: string): {
    all(...values: unknown[]): unknown[];
    run(...values: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    columns(): readonly unknown[];
  };
}

function bindable(value: unknown): unknown {
  if (value === undefined) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  return value;
}

/**
 * A D1 binding over a SQLite connection, for unit tests that run in Node: `prepare`, `bind`, `all`, `run`, `first`,
 * `batch` and `exec`, as Kysely's D1 dialect and the kit's own stores call them. SQLite is the engine D1 runs, so
 * constraints, types and errors read as they would there.
 */
export function sqliteD1(connection: SqliteConnection): D1Binding {
  const statement = (sql: string, values: readonly unknown[] = []) => {
    const run = () => {
      const prepared = connection.prepare(sql);
      const args = values.map(bindable);
      if (prepared.columns().length > 0) {
        return { results: prepared.all(...args) as Record<string, unknown>[], changes: 0, lastRowId: null };
      }
      const outcome = prepared.run(...args);
      return { results: [], changes: Number(outcome.changes), lastRowId: Number(outcome.lastInsertRowid) };
    };
    const answer = () => {
      const { results, changes, lastRowId } = run();
      return { results, success: true, meta: { changes, last_row_id: lastRowId, duration: 0 } };
    };
    const bound = {
      bind: (...more: unknown[]) => statement(sql, more),
      all: async () => answer(),
      run: async () => answer(),
      first: async (column?: string) => {
        const row = run().results[0];
        if (row === undefined) return null;
        return column === undefined ? row : (row[column] ?? null);
      },
      raw: async () => run().results.map((row) => Object.values(row)),
    };
    return bound;
  };
  const binding = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: readonly { all(): Promise<unknown> }[]) => {
      const answers: unknown[] = [];
      for (const each of statements) answers.push(await each.all());
      return answers;
    },
    exec: async (sql: string) => {
      connection.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
  return binding as unknown as D1Binding;
}
