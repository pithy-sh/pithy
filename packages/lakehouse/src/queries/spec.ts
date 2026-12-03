// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/** A table, column or alias name a query spells: one camelCase word. */
const NAME = /^[a-z][a-zA-Z0-9]*$/;

/** The most rows a query returns. */
export const MAX_LIMIT = 10_000;

const Name = (what: string) => z.string().regex(NAME).max(64).describe(what);

/** A reference to a declared parameter. Every value a query compares against is one: nothing is written into it. */
export const ParameterRef = z
  .object({ param: Name("The declared parameter whose value is compared against.") })
  .strict()
  .describe("A declared parameter, inlined at run time as an escaped literal.");
export type ParameterRef = z.infer<typeof ParameterRef>;

/** One column, selected as it is or under another name. */
export const ColumnSelection = z
  .object({
    kind: z.literal("column").describe("Select a column."),
    column: Name("The column, by its camelCase name."),
    as: Name("The name it is returned under. Defaults to the column's own.").optional(),
  })
  .strict()
  .describe("One column of the table.");

/** The aggregates a query may select. */
export const AggregateFunction = z
  .enum(["count", "countDistinct", "sum", "avg", "min", "max"])
  .describe(
    "The aggregate: `count` (rows, or non-null values of a column), `countDistinct`, `sum`, `avg`, `min` or `max`.",
  );
export type AggregateFunction = z.infer<typeof AggregateFunction>;

/** One aggregate over the rows a query reads. */
export const AggregateSelection = z
  .object({
    kind: z.literal("aggregate").describe("Select an aggregate."),
    fn: AggregateFunction.describe("The aggregate."),
    column: Name("The column it aggregates. Only `count` may leave it out, to count rows.").optional(),
    as: Name("The name the aggregate is returned under."),
  })
  .strict()
  .describe("One aggregate.");

/**
 * A declared parameter's value, returned as a column: the start of a scheduled run's window as the day a rollup row
 * is for. A constant, so it needs no grouping beside an aggregate.
 */
export const ParameterSelection = z
  .object({
    kind: z.literal("parameter").describe("Return a parameter's value."),
    param: Name("The declared parameter whose value is returned."),
    as: Name("The name the value is returned under."),
  })
  .strict()
  .describe("A declared parameter's value, returned on every row.");

/** One thing a query returns. */
export const Selection = z
  .discriminatedUnion("kind", [ColumnSelection, AggregateSelection, ParameterSelection])
  .describe("One column, aggregate or parameter value a query returns.");
export type Selection = z.infer<typeof Selection>;

/** The comparisons a filter may make. */
export const ComparisonOperator = z
  .enum(["=", "<>", "<", "<=", ">", ">="])
  .describe("How the column compares with the parameter's value.");
export type ComparisonOperator = z.infer<typeof ComparisonOperator>;

/** One filter: a column against a parameter. */
export const Condition = z
  .object({
    column: Name("The column compared."),
    op: ComparisonOperator.describe("The comparison."),
    value: ParameterRef.describe("The parameter compared against."),
  })
  .strict()
  .describe("One filter. Filters are joined with AND.");
export type Condition = z.infer<typeof Condition>;

/** One ordering key. */
export const Ordering = z
  .object({
    by: Name("A selected name: a column or an aggregate's `as`."),
    direction: z.enum(["asc", "desc"]).default("asc").describe("Ascending or descending. Ascending by default."),
  })
  .strict()
  .describe("One ordering key.");

/**
 * A query as data: what a saved query holds and what the ad-hoc path runs. One table, the columns and aggregates it
 * returns, filters that compare columns with declared parameters, and its grouping, order and limit. It compiles to a
 * Kysely query on the lakehouse, so every guard runs on it and every value goes through the literal encoder.
 */
export const QuerySpec = z
  .object({
    from: Name("The table read, by its name in the lakehouse."),
    select: z.array(Selection).min(1).max(64).describe("What the query returns, in order."),
    where: z.array(Condition).max(64).default([]).describe("Filters, joined with AND."),
    groupBy: z.array(Name("A column grouped on.")).max(16).default([]).describe("The columns rows are grouped on."),
    orderBy: z.array(Ordering).max(16).default([]).describe("How the rows are ordered."),
    limit: z.int().min(1).max(MAX_LIMIT).optional().describe(`The most rows returned, up to ${MAX_LIMIT}.`),
  })
  .strict()
  .describe("A lakehouse query as data: one table, what it returns, and filters bound to declared parameters.");
export type QuerySpec = z.output<typeof QuerySpec>;

/** The name a selection is returned under. */
export function selectedName(selection: Selection): string {
  return selection.kind === "column" ? (selection.as ?? selection.column) : selection.as;
}
