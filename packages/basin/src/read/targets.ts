// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { Table } from "../table/define";
import type { VersionManifest } from "../versions/manifest";
import type { ReadTarget, ReadVersion } from "./union";

/**
 * Every name a query may read, from the tables and the version manifest: each table by its snake_case
 * name, and each variant of a union table by its own.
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
    const versions: ReadVersion[] = entry.versions.map((version) => ({
      tableName: version.tableName,
      fields: version.fields,
    }));
    add({
      key: table.tableName,
      namespace: table.namespace,
      table,
      variant: undefined,
      columns: table.columns,
      versions,
    });
    for (const variant of table.discriminator?.variants ?? []) {
      const columns = table.columns.filter((column) => variant.columns.includes(column.column));
      add({ key: variant.tableName, namespace: table.namespace, table, variant, columns, versions });
    }
  }
  return targets;
}
