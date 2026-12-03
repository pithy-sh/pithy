// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { Table } from "../table/define";
import { INGEST_COLUMN } from "../table/naming";
import type { VersionManifest } from "../versions/manifest";
import type { ReadTarget, ReadVersion, ReadWindow } from "./union";

/**
 * The columns a window keeps one row per distinct tuple of: the tenant column first, on a table with one,
 * then the key. One tenant's row never competes with another's for a key, so it is never hidden by one.
 */
function partitionOf(table: Table, key: readonly string[]): readonly string[] {
  const tenant = table.tenantColumn;
  return tenant === undefined || key.includes(tenant) ? key : [tenant, ...key];
}

/**
 * The columns that name one row of a table, as its reads keep one per: its latest-wins or dedupe key, the
 * tenant leading on a table with one. `undefined` for a table with neither.
 */
export function rowKeyColumns(table: Table): readonly string[] | undefined {
  const key = table.latestWins?.key ?? table.dedupe?.key;
  return key === undefined ? undefined : partitionOf(table, key);
}

/** The window every read of a latest-wins table keeps one row per key by. */
function latestWindow(table: Table): ReadWindow | undefined {
  const latest = table.latestWins;
  if (latest === undefined) return undefined;
  return {
    partition: partitionOf(table, latest.key),
    order: [latest.orderColumn, INGEST_COLUMN],
    fixedColumn: latest.fixedColumn,
  };
}

/**
 * Every name a query may read, from the tables and the version manifest: each table by its snake_case
 * name, and each variant of a union table by its own. A table with a dedupe key adds `<name>_deduped`
 * beside each, read through a window that keeps one row per key.
 */
export function readTargets(tables: readonly Table[], manifest: VersionManifest): Map<string, ReadTarget> {
  const targets = new Map<string, ReadTarget>();
  const add = (target: ReadTarget) => {
    if (targets.has(target.key)) throw new BasinError("invalid_table", `Two tables are both named ${target.key}.`);
    targets.set(target.key, target);
  };
  for (const table of tables) {
    const entry = manifest.tables[table.name];
    if (entry === undefined) {
      throw new BasinError("invalid_table", `${table.name} is not in the version manifest. Run sync() first.`);
    }
    if (entry.namespace !== table.namespace) {
      throw new BasinError(
        "invalid_table",
        `${table.name} is in namespace ${table.namespace}, but the manifest has ${entry.namespace}. Run sync().`,
      );
    }
    const versions: ReadVersion[] = entry.versions.map((version, index) => {
      const next = entry.versions[index + 1];
      return {
        tableName: version.tableName,
        fields: version.fields,
        marker: version.stream === "stable",
        ...(typeof version.cutoverAt === "string" ? { from: new Date(version.cutoverAt) } : {}),
        ...(typeof next?.cutoverAt === "string" ? { until: new Date(next.cutoverAt) } : {}),
      };
    });
    const window = latestWindow(table);
    const dedupe = table.dedupe;
    const addWithTwin = (target: ReadTarget) => {
      add(target);
      if (dedupe === undefined) return;
      add({
        ...target,
        key: `${target.key}_deduped`,
        window: { partition: partitionOf(table, dedupe.key), order: [INGEST_COLUMN], fixedColumn: dedupe.fixedColumn },
      });
    };
    addWithTwin({
      key: table.tableName,
      namespace: table.namespace,
      table,
      variant: undefined,
      columns: table.columns,
      versions,
      window,
    });
    for (const variant of table.discriminator?.variants ?? []) {
      const columns = table.columns.filter((column) => variant.columns.includes(column.column));
      addWithTwin({ key: variant.tableName, namespace: table.namespace, table, variant, columns, versions, window });
    }
  }
  return targets;
}
