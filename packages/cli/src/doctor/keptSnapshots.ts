// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { TableMaintenance } from "@pithy-sh/basin/src/table/define";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { composedLakehouses } from "../lakehouse/project";
import { resolveWorkersFor } from "../project/composeFor";

/**
 * **Which lakehouse tables keep every snapshot?** `pithy lakehouse sync` gives each table snapshot expiration, so a row
 * an erase deletes leaves R2 after the table's age, once Basin's maintenance runs. A table declared with `maintenance: { snapshotExpiration: false }`
 * keeps every snapshot instead, and a deleted row's bytes stay in R2 under the older ones. That is a choice, so this
 * names each one and never fails the exit.
 */
export interface KeptSnapshotsCheck {
  /** `keeps` when a composed table opts out of snapshot expiration. */
  readonly state: "ok" | "keeps" | "not-composed" | "could-not-check";
  /** Each table that keeps every snapshot. */
  readonly tables: readonly { readonly lakehouse: string; readonly table: string }[];
}

/** What the check reads of one lakehouse: its name, and each table's name and maintenance. */
export interface LakehouseTables {
  readonly name: string;
  readonly tables: readonly { readonly name: string; readonly maintenance: TableMaintenance | undefined }[];
}

const composedDefault = async (projectDir: string): Promise<LakehouseTables[]> =>
  [...composedLakehouses(await resolveWorkersFor(LOCAL_ENVIRONMENT, { projectDir })).values()].map(
    (composed) => composed.definition,
  );

/** The doctor check, over each lakehouse the project's Workers compose. Reads each Worker's `pithy.config.ts`. */
export async function checkKeptSnapshots(
  projectDir: string,
  lakehouses: (projectDir: string) => Promise<readonly LakehouseTables[]> = composedDefault,
): Promise<KeptSnapshotsCheck> {
  const found = await lakehouses(projectDir);
  if (found.length === 0) return { state: "not-composed", tables: [] };
  const tables = found.flatMap((lakehouse) =>
    lakehouse.tables
      .filter((table) => table.maintenance?.snapshotExpiration === false)
      .map((table) => ({ lakehouse: lakehouse.name, table: table.name })),
  );
  return { state: tables.length === 0 ? "ok" : "keeps", tables };
}

/** One sentence per table that keeps its snapshots. Nothing when none does. */
export function describeKeptSnapshots(check: KeptSnapshotsCheck): string[] {
  if (check.state === "could-not-check") return ["Could not check which lakehouse tables keep their snapshots."];
  return check.tables.map(
    (entry) => `${entry.lakehouse}.${entry.table} keeps every snapshot, so a row deleted from it stays in R2.`,
  );
}

/** The line under the findings. */
export const KEPT_SNAPSHOTS_ACTION = `Drop snapshotExpiration: false from a table's maintenance, then run ${commandName("lakehouse sync")}, to let its deleted rows leave R2.`;
