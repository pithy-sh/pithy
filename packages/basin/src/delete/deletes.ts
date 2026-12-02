// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { RowFilter, Scalar } from "../iceberg/filter";
import type { RowDeleteCounts } from "../iceberg/rowDelete";
import type { StreamField } from "../pipelines/client";
import type { Table } from "../table/define";
import { toCamelCase, toSnakeCase } from "../table/naming";
import type { VersionManifest } from "../versions/manifest";

/** What one delete on one physical table did. */
export interface DeleteOutcome extends RowDeleteCounts {
  /** Commits sent until one landed. 0 when nothing matched and nothing was sent. */
  readonly attempts: number;
}

/**
 * Deletes rows from one physical table. Basin's runs through Basin Catalog ({@link createCatalogDeleter}
 * in `src/delete/catalog`); the local Basin's runs on DuckDB (`emulator.deleter`). A table that is not
 * there is a `not_found` {@link BasinError}.
 */
export interface RowDeleter {
  deleteRows(namespace: string, table: string, filter: RowFilter): Promise<DeleteOutcome>;
}

/** What a delete did to one version of a table. */
export interface VersionDelete extends DeleteOutcome {
  /** The version's physical table. */
  readonly tableName: string;
  /**
   * Why the version was passed over: it has no table yet, it lacks a column the delete matches on, so
   * every row there reads that column as `NULL`, or that column's type there cannot hold the value. In
   * each case none of its rows can match.
   */
  readonly skipped?: "no-table" | "no-column" | "column-type";
}

/** What a delete did to a logical table, across every version. */
export interface DeleteReport {
  readonly table: string;
  readonly deletedRows: number;
  readonly versions: readonly VersionDelete[];
}

type NameOf<T> = T extends Table<infer Name> ? Name : never;

/** Deletes over a set of tables, each one reaching every version of its table. */
export interface Deletes<T extends readonly Table[]> {
  /** Every row of one tenant, in every version. The table needs a `tenantField`. */
  purgeTenant(table: NameOf<T[number]>, tenant: Scalar): Promise<DeleteReport>;
  /**
   * Every row in an ingest day wholly before `before`'s UTC day, as whole data files. With `tenant`, only
   * that tenant's rows in those days.
   */
  expire(table: NameOf<T[number]>, options: { readonly before: Date; readonly tenant?: Scalar }): Promise<DeleteReport>;
  /**
   * Every row whose fields equal `where`, such as one person's id, in every version. With `tenant`, only
   * within that tenant.
   */
  erase(
    table: NameOf<T[number]>,
    options: { readonly where: Readonly<Record<string, Scalar>>; readonly tenant?: Scalar },
  ): Promise<DeleteReport>;
}

/** How {@link createDeletes} is configured. */
export interface DeletesOptions<T extends readonly Table[]> {
  readonly tables: T;
  /** The version manifest `sync()` returned. A delete reaches every version in it. */
  readonly versions: VersionManifest;
  readonly deleter: RowDeleter;
}

function checkScalar(name: string, value: unknown): Scalar {
  const ok =
    typeof value === "string" ||
    typeof value === "bigint" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value));
  if (!ok) throw new BasinError("refused", `${name} must be a string, a finite number, a bigint or a boolean.`);
  return value as Scalar;
}

/** Whether a column of this type holds the value, so an equal stored value can match it. */
function holds(field: StreamField, value: Scalar): boolean {
  switch (field.type) {
    case "string":
      return typeof value === "string";
    case "int32":
    case "int64":
      return typeof value === "bigint" || (typeof value === "number" && Number.isSafeInteger(value));
    case "float32":
    case "float64":
      return typeof value === "number";
    case "bool":
      return typeof value === "boolean";
    default:
      return false;
  }
}

/**
 * Deletes over a set of tables and their version manifest: tenant purge, retention expiry by ingest day,
 * and erasure by field values. Each reaches every version of its table, retired ones too, and reports
 * what it removed from each.
 *
 * On Basin a delete is a commit to the table: Basin SQL stops returning the rows at once, and the files
 * holding them stay in R2 until snapshot expiration removes them.
 */
export function createDeletes<const T extends readonly Table[]>(options: DeletesOptions<T>): Deletes<T> {
  const byName = new Map(options.tables.map((table) => [table.name, table]));

  function tableOf(name: string): Table {
    const table = byName.get(name);
    if (table === undefined || options.versions.tables[name] === undefined) {
      throw new BasinError("refused", `${name} is not a table these deletes were given.`);
    }
    return table;
  }

  function tenantColumn(table: Table): string {
    if (table.tenantColumn === undefined) {
      throw new BasinError("refused", `${table.name} has no tenantField, so it has no tenant to delete by.`);
    }
    return table.tenantColumn;
  }

  function versionsOf(table: Table) {
    return (options.versions.tables[table.name] as NonNullable<(typeof options.versions.tables)[string]>).versions;
  }

  async function run(table: Table, filter: RowFilter): Promise<DeleteReport> {
    const entry = options.versions.tables[table.name] as NonNullable<(typeof options.versions.tables)[string]>;
    for (const [column, value] of Object.entries(filter.equals)) {
      const typed = entry.versions.flatMap((version) => {
        const field = version.fields.find((candidate) => candidate.name === column);
        return field === undefined ? [] : [{ version, field }];
      });
      const first = typed[0];
      if (first !== undefined && !typed.some(({ field }) => holds(field, value))) {
        throw new BasinError(
          "refused",
          `${table.name}.${toCamelCase(column)} is ${first.field.type} in ${first.version.tableName}, which cannot hold a ${typeof value}.`,
        );
      }
    }
    const versions: VersionDelete[] = [];
    for (const version of entry.versions) {
      const none = { tableName: version.tableName, deletedRows: 0, deletedFiles: 0, rewrittenFiles: 0, attempts: 0 };
      const columns = new Set(version.fields.map((field) => field.name));
      if (Object.keys(filter.equals).some((column) => !columns.has(column))) {
        versions.push({ ...none, skipped: "no-column" });
        continue;
      }
      if (
        Object.entries(filter.equals).some(
          ([column, value]) => !holds(version.fields.find((field) => field.name === column) as StreamField, value),
        )
      ) {
        versions.push({ ...none, skipped: "column-type" });
        continue;
      }
      try {
        const outcome = await options.deleter.deleteRows(entry.namespace, version.tableName, filter);
        versions.push({ tableName: version.tableName, ...outcome });
      } catch (error) {
        if (!(error instanceof BasinError && error.kind === "not_found")) throw error;
        versions.push({ ...none, skipped: "no-table" });
      }
    }
    return {
      table: table.name,
      deletedRows: versions.reduce((sum, version) => sum + version.deletedRows, 0),
      versions,
    };
  }

  function columnOf(table: Table, field: string): string {
    const current = table.columns.find((candidate) => candidate.field === field)?.column;
    if (current !== undefined) return current;
    const column = toSnakeCase(field);
    const held = versionsOf(table).some((version) => version.fields.some((candidate) => candidate.name === column));
    if (toCamelCase(column) !== field || !held) {
      throw new BasinError("refused", `${table.name} has no field ${field} in any version.`);
    }
    return column;
  }

  return {
    async purgeTenant(name, tenant) {
      const table = tableOf(name);
      return run(table, { equals: { [tenantColumn(table)]: checkScalar("tenant", tenant) } });
    },
    async expire(name, { before, tenant }) {
      const table = tableOf(name);
      if (table.derived) {
        throw new BasinError(
          "refused",
          `${table.name} is derived, partitioned by its time field, not by ingest day. Clear a window by materializing it empty, or erase by field.`,
        );
      }
      if (!(before instanceof Date) || Number.isNaN(before.getTime())) {
        throw new BasinError("refused", "before must be a valid Date.");
      }
      const equals = tenant === undefined ? {} : { [tenantColumn(table)]: checkScalar("tenant", tenant) };
      return run(table, { equals, ingestBefore: before });
    },
    async erase(name, { where, tenant }) {
      const table = tableOf(name);
      const fields = Object.entries(where);
      if (fields.length === 0) throw new BasinError("refused", "erase needs at least one field in where.");
      const equals: Record<string, Scalar> = {};
      for (const [field, value] of fields) {
        equals[columnOf(table, field)] = checkScalar(field, value);
      }
      if (tenant !== undefined) {
        const column = tenantColumn(table);
        if (column in equals) {
          throw new BasinError(
            "refused",
            `erase names ${table.name}'s tenant both in where and as tenant. Name it once, as tenant.`,
          );
        }
        equals[column] = checkScalar("tenant", tenant);
      }
      return run(table, { equals });
    },
  };
}
