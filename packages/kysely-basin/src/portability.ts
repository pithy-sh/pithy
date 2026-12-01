// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Expression, type RawBuilder, sql } from "kysely";
import { BasinSqlError } from "./error";

/**
 * A JS array bound as a list, for `IN (...)`: `where("kind", "in", inList(kinds))`.
 *
 * An empty array is refused, since `IN ()` does not parse. Decide what an empty filter means before
 * building the query.
 */
export function inList<T extends string | number | bigint | boolean | Date>(values: readonly T[]): RawBuilder<T> {
  if (values.length === 0) {
    throw new BasinSqlError("inList() needs at least one value. IN () does not parse.");
  }
  return sql<T>`(${sql.join(values)})`;
}

/** The units `date_trunc` buckets by. */
export const DATE_TRUNC_UNITS = ["second", "minute", "hour", "day", "week", "month", "quarter", "year"] as const;

/** One unit `date_trunc` buckets by. */
export type DateTruncUnit = (typeof DATE_TRUNC_UNITS)[number];

/** A timestamp truncated to the start of its bucket: `date_trunc('day', occurred_at)`. */
export function dateTrunc(unit: DateTruncUnit, timestamp: Expression<Date>): RawBuilder<Date> {
  if (!(DATE_TRUNC_UNITS as readonly string[]).includes(unit)) {
    throw new BasinSqlError(
      `dateTrunc() does not know the unit "${unit}". Use one of: ${DATE_TRUNC_UNITS.join(", ")}.`,
    );
  }
  return sql<Date>`date_trunc(${sql.lit(unit)}, ${timestamp})`;
}

/** A real SQL boolean, `TRUE` or `FALSE`, never `1` or `0`. */
export function bool(value: boolean): RawBuilder<boolean> {
  return sql<boolean>`${sql.lit(value)}`;
}
