// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { AliasedExpression, Expression, ExpressionBuilder, Kysely, SelectQueryBuilder } from "kysely";
import type { ParameterValue } from "./parameters";
import { type QuerySpec, type Selection, selectedName } from "./spec";

/** Any lakehouse's tables, as a query built from data names them: by string, with rows of unknown shape. */
export type AnyTables = Record<string, Record<string, unknown>>;

/** A query built from a {@link QuerySpec}, ready to run or explain. */
export type SpecQuery = SelectQueryBuilder<AnyTables, string, Record<string, unknown>>;

function selection(
  eb: ExpressionBuilder<AnyTables, string>,
  chosen: Selection,
  values: Readonly<Record<string, ParameterValue>>,
): AliasedExpression<unknown, string> {
  const name = selectedName(chosen);
  if (chosen.kind === "column") return eb.ref(chosen.column).as(name);
  if (chosen.kind === "parameter") return eb.val(values[chosen.param]).as(name);
  const column = chosen.column === undefined ? undefined : eb.ref(chosen.column);
  switch (chosen.fn) {
    case "count":
      return (column === undefined ? eb.fn.countAll() : eb.fn.count(column)).as(name);
    case "countDistinct":
      return eb.fn
        .count(column as Expression<unknown>)
        .distinct()
        .as(name);
    case "sum":
      return eb.fn.sum(column as Expression<unknown>).as(name);
    case "avg":
      return eb.fn.avg(column as Expression<unknown>).as(name);
    case "min":
      return eb.fn.min(column as Expression<unknown>).as(name);
    case "max":
      return eb.fn.max(column as Expression<unknown>).as(name);
  }
}

/**
 * Build a {@link QuerySpec} as a Kysely query on a lakehouse's `db`, with each parameter's value bound where its
 * filter names it. Kysely carries each value as a value node, never as SQL text, and Basin's compiler writes it with
 * kysely-basin's literal encoder: a string single-quoted with each quote doubled, a date as a `TIMESTAMP` literal. So a
 * value cannot end the literal it sits in, and the required-predicate guard sees each filter as a column compared
 * with a value. The spec must already have passed `checkSpec`, and `values` the run's `bindArguments`.
 */
export function compileSpec(
  db: Kysely<AnyTables>,
  spec: QuerySpec,
  values: Readonly<Record<string, ParameterValue>>,
): SpecQuery {
  let query = db
    .selectFrom(spec.from)
    .select((eb) => spec.select.map((chosen) => selection(eb, chosen, values))) as SpecQuery;
  for (const condition of spec.where) {
    query = query.where(condition.column, condition.op, values[condition.value.param]);
  }
  if (spec.groupBy.length > 0) query = query.groupBy(spec.groupBy);
  for (const ordering of spec.orderBy) query = query.orderBy(ordering.by, ordering.direction);
  if (spec.limit !== undefined) query = query.limit(spec.limit);
  return query;
}
