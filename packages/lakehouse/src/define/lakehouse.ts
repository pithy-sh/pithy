// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import { LakehouseInvalidConfigError } from "../error/errors";

/** What a lakehouse name may be: one camelCase word, the key it is served under on `c.var.lakehouse`. */
export const LAKEHOUSE_NAME = /^[a-z][a-zA-Z0-9]*$/;

/** The members of a lakehouse surface beside its tables, which no table may be named. */
export const RESERVED_TABLE_NAMES: readonly string[] = ["db", "execute"];

/** One named lakehouse: a bucket of Basin tables, each declared once as a Zod object with `defineTable`. */
export interface LakehouseDefinition<Name extends string = string, T extends readonly Table[] = readonly Table[]> {
  readonly kind: "pithy-lakehouse";
  readonly name: Name;
  readonly tables: T;
}

/**
 * Declare a lakehouse: its name and its tables. The name is the key on `c.var.lakehouse` and the last segment of the
 * bucket `pithy lakehouse sync` makes for it, so it is refused unless it is one camelCase word. Two tables with one
 * name, and a table named for a member of the surface, are refused here rather than at the first request.
 */
export function defineLakehouse<const Name extends string, const T extends readonly Table[]>(definition: {
  readonly name: Name;
  readonly tables: T;
}): LakehouseDefinition<Name, T> {
  if (!LAKEHOUSE_NAME.test(definition.name)) {
    throw new LakehouseInvalidConfigError({
      message: `"${definition.name}" is not a lakehouse name. Use one camelCase word, such as analytics.`,
    });
  }
  const seen = new Set<string>();
  for (const table of definition.tables) {
    if (seen.has(table.name)) {
      throw new LakehouseInvalidConfigError({
        message: `Lakehouse ${definition.name} has two tables named ${table.name}.`,
      });
    }
    if (RESERVED_TABLE_NAMES.includes(table.name)) {
      throw new LakehouseInvalidConfigError({
        message: `Lakehouse ${definition.name} cannot have a table named ${table.name}: c.var.lakehouse.${definition.name}.${table.name} is the lakehouse's own.`,
      });
    }
    seen.add(table.name);
  }
  return { kind: "pithy-lakehouse", name: definition.name, tables: definition.tables };
}

/** `pageViews` → `PAGE_VIEWS`. */
function screamingSnake(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .toUpperCase();
}

/**
 * The stream binding a Worker writes one table through: `LAKEHOUSE_<LAKEHOUSE>_<TABLE>`. `pithy lakehouse sync`
 * writes it into each environment's stanza, pointed at the table's newest stream. Two pairs can share a name, as
 * `fooBar` and `baz` share one with `foo` and `barBaz`, so `lakehouse()` refuses a Worker whose tables would.
 */
export function streamBindingName(lakehouse: string, table: string): string {
  return `LAKEHOUSE_${screamingSnake(lakehouse)}_${screamingSnake(table)}`;
}

/** Whether a value is a lakehouse {@link defineLakehouse} made. */
export function isLakehouseDefinition(value: unknown): value is LakehouseDefinition {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as { kind?: unknown }).kind === "pithy-lakehouse" &&
    typeof (value as { name?: unknown }).name === "string" &&
    Array.isArray((value as { tables?: unknown }).tables)
  );
}
