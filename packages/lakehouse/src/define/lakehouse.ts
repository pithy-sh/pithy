// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Materialization } from "@pithy-sh/basin/src/materialize/materialize";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { LakehouseInvalidConfigError } from "../error/errors";

/** What a lakehouse name may be: one camelCase word, the key it is served under on `c.var.lakehouse`. */
export const LAKEHOUSE_NAME = /^[a-z][a-zA-Z0-9]*$/;

/** The members of a lakehouse surface beside its tables, which no table may be named. */
export const RESERVED_TABLE_NAMES: readonly string[] = ["db", "execute", "compile"];

/**
 * One materialization a lakehouse declares: a query from `defineMaterialization` in `@pithy-sh/basin`, which carries
 * its name, the tables it reads and its parameters' Zod object, and the derived table each run writes a window of.
 */
export interface LakehouseMaterialization {
  readonly materialization: Materialization;
  /** The derived table the query's rows go into. One of the lakehouse's tables, declared with `derived: true`. */
  readonly into: Table;
}

/** One system job a lakehouse's Basin declares: the tables it reads across tenants, and how many tenants it covers. */
export type LakehouseSystemJob =
  | { readonly tables: readonly string[]; readonly tenants: "all" }
  | { readonly tables: readonly string[]; readonly tenants: "listed"; readonly maxTenants: number };

/** One named lakehouse: a bucket of Basin tables, each declared once as a Zod object with `defineTable`. */
export interface LakehouseDefinition<Name extends string = string, T extends readonly Table[] = readonly Table[]> {
  readonly kind: "pithy-lakehouse";
  readonly name: Name;
  readonly tables: T;
  /** The materializations `pithy lakehouse materialize <name>` runs. Empty when it declares none. */
  readonly materializations: readonly LakehouseMaterialization[];
  /**
   * Whether saved queries run on a schedule into this lakehouse's derived tables. True widens the application's one
   * runtime token with Basin Catalog Write and R2 Write, which a scheduled run writes with, for every Worker holding it.
   */
  readonly schedules: boolean;
  /**
   * The system jobs that read this lakehouse's tables, by name, as `lakehouse({ systemJobs })` declared them. Set by
   * `lakehouse()` on the definitions it serves, and passed to every Basin built over them. Absent, or empty, every
   * cross-tenant read is refused.
   */
  readonly systemJobs?: Readonly<Record<string, LakehouseSystemJob>>;
}

function checkMaterializations(
  name: string,
  tables: readonly Table[],
  materializations: readonly LakehouseMaterialization[],
): void {
  const seen = new Set<string>();
  for (const { materialization, into } of materializations) {
    const label = `Materialization ${materialization.name} of lakehouse ${name}`;
    if (seen.has(materialization.name)) {
      throw new LakehouseInvalidConfigError({
        message: `Lakehouse ${name} has two materializations named ${materialization.name}.`,
      });
    }
    seen.add(materialization.name);
    if (!tables.includes(into)) {
      throw new LakehouseInvalidConfigError({
        message: `${label} writes ${into.name}, which is not one of the lakehouse's tables. Add it to tables.`,
      });
    }
    if (!into.derived) {
      throw new LakehouseInvalidConfigError({
        message: `${label} writes ${into.name}, which is not derived. Declare it with derived: true.`,
      });
    }
    const missing = materialization.tables.find((table) => !tables.includes(table));
    if (missing !== undefined) {
      throw new LakehouseInvalidConfigError({
        message: `${label} reads ${missing.name}, which is not one of the lakehouse's tables. Add it to tables.`,
      });
    }
  }
}

/**
 * Declare a lakehouse: its name and its tables. The name is the key on `c.var.lakehouse` and the last segment of the
 * bucket `pithy lakehouse sync` makes for it, so it is refused unless it is one camelCase word. Two tables with one
 * name, a table named for a member of the surface, and a materialization whose tables the lakehouse does not hold are
 * refused here rather than at the first request.
 */
export function defineLakehouse<const Name extends string, const T extends readonly Table[]>(definition: {
  readonly name: Name;
  readonly tables: T;
  /**
   * The materializations the lakehouse runs by name. Each one's target is one of `tables`, declared derived, so
   * sync creates it, and every table its query reads is one of `tables` too.
   */
  readonly materializations?: readonly LakehouseMaterialization[];
  /**
   * Run saved queries on a schedule into this lakehouse's derived tables, as a Workflow in the Worker, and let the
   * account purge erase the saved-query run log this lakehouse holds. Widens the application's one runtime token with
   * Basin Catalog Write and R2 Write, so every Worker holding that token, and every table it loads in any lakehouse,
   * can write R2. Off by default; a project keeps R2 Read only while none of its lakehouses sets it.
   */
  readonly schedules?: boolean;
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
  const materializations = definition.materializations ?? [];
  checkMaterializations(definition.name, definition.tables, materializations);
  return {
    kind: "pithy-lakehouse",
    name: definition.name,
    tables: definition.tables,
    materializations,
    schedules: definition.schedules === true,
  };
}

/** One materialization a lakehouse declares, by name, or `undefined` when it declares none of that name. */
export function materializationOf(definition: LakehouseDefinition, name: string): LakehouseMaterialization | undefined {
  return (definition.materializations ?? []).find((one) => one.materialization.name === name);
}

/** `productTelemetry` → `product-telemetry`: a lakehouse name as it reads in a resource name. */
export function kebabName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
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
