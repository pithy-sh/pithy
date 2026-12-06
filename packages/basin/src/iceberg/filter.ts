// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import { DAY } from "../table/define";

/** A value a row delete matches a column against. */
export type Scalar = string | number | bigint | boolean;

/**
 * Which rows a delete removes: those whose every named column equals its value, in the ingest days
 * wholly before `ingestBefore` when it is given. Columns are the table's own, snake_case.
 */
export interface RowFilter {
  readonly equals: Readonly<Record<string, Scalar>>;
  /** Only rows in an ingest day that ends at or before this moment's day starts. */
  readonly ingestBefore?: Date;
}

/** Whether a stored value equals a wanted one. An int64 reads as a bigint and compares to a whole number. */
export function sameValue(stored: unknown, wanted: Scalar): boolean {
  if (typeof stored === "bigint" || typeof wanted === "bigint") {
    const whole = (value: unknown) =>
      typeof value === "bigint" || (typeof value === "number" && Number.isSafeInteger(value));
    return whole(stored) && whole(wanted) && BigInt(stored as bigint | number) === BigInt(wanted);
  }
  return stored === wanted;
}

/** Whether a row, keyed by column, matches every column the filter names. */
export function rowMatches(row: Readonly<Record<string, unknown>>, filter: RowFilter): boolean {
  return Object.entries(filter.equals).every(([column, wanted]) => sameValue(row[column], wanted));
}

/** The UTC day a moment falls on, as days since the epoch: the value a `day` partition holds. */
export function epochDay(moment: Date): number {
  return Math.floor(moment.getTime() / DAY);
}

/** A `day` partition value as days since the epoch, decoded as a number or as a date. */
export function partitionDay(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "bigint") return Number(value);
  if (value instanceof Date) return epochDay(value);
  return undefined;
}

/** Whether a data file in this ingest day partition is inside the filter's ingest bound. */
export function dayInRange(day: number | undefined, filter: RowFilter): boolean {
  if (filter.ingestBefore === undefined) return true;
  return day !== undefined && day < epochDay(filter.ingestBefore);
}

/**
 * The rows an overwrite replaces: those whose time column falls in `[from, to)` and whose every named
 * column equals its value. Columns are the table's own, snake_case.
 */
export interface ReplaceScope {
  readonly timeColumn: string;
  readonly from: Date;
  readonly to: Date;
  readonly equals: Readonly<Record<string, Scalar>>;
}

/** Whether a row, keyed by column, is one the scope replaces. */
export function inScope(row: Readonly<Record<string, unknown>>, scope: ReplaceScope): boolean {
  const at = row[scope.timeColumn];
  if (!(at instanceof Date)) return false;
  const time = at.getTime();
  return time >= scope.from.getTime() && time < scope.to.getTime() && rowMatches(row, { equals: scope.equals });
}

/**
 * One or more consecutive UTC days of a backfill: rows go into `[from, to)` of `__ingest_ts`, each at its own time in
 * `timeColumn`. With `key`, a written row replaces every row of those days carrying its key. Without one, rows are
 * appended.
 */
export interface BackfillScope {
  readonly timeColumn: string;
  readonly from: Date;
  readonly to: Date;
  /** The columns one row is named by, the tenant leading on a table with one. Absent for an append. */
  readonly key: readonly string[] | undefined;
  /**
   * On a latest-wins table, the column a read keeps the highest of per key, `__ingest_ts` breaking a tie. A row
   * already in the scope's days that a read keeps over a given one stays, and the given one is not written.
   */
  readonly order?: string;
}

/** A moment's UTC day, `YYYY-MM-DD`. */
export function dayLabel(moment: Date): string {
  return moment.toISOString().slice(0, 10);
}

/** The first and last UTC day a backfill scope covers, as days since the epoch. A scope that holds no time is refused. */
export function scopeDays(scope: BackfillScope): { readonly first: number; readonly last: number } {
  if (!(scope.from.getTime() < scope.to.getTime())) {
    throw new BasinError("refused", "A backfill's window ends after it starts.");
  }
  return { first: epochDay(scope.from), last: epochDay(new Date(scope.to.getTime() - 1)) };
}
