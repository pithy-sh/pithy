// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type BackfillDayResult, rowFromJson, runBackfill } from "@pithy-sh/basin/src/backfill/backfill";
import type { TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import type { LakehouseDefinition } from "../define/lakehouse";
import { LakehouseInvalidConfigError, LakehouseNotSyncedError, syncAction } from "../error/errors";
import { translated } from "../error/wrap";
import { type Lockfile, lockEntry } from "../lock/lockfile";
import type { LakehouseTarget } from "../ops/run";

/** How {@link backfillLakehouseTable} is called. */
export interface BackfillLakehouseOptions {
  readonly env: string;
  /**
   * The operator's account and credential on Basin: Basin Catalog Write and R2 Write, which `ci-system` carries in CI.
   * Not read with `target`.
   */
  readonly credentials?: { readonly accountId: string; readonly apiToken: string };
  readonly definition: LakehouseDefinition;
  /** The lockfile the environment's versions and bucket are read from on Basin. Not read with `target`. */
  readonly lock?: Lockfile;
  /** Where the rows go instead of Basin, such as the local lakehouse in `dev`: its bucket, versions and writer. */
  readonly target?: Pick<LakehouseTarget, "bucket" | "versions" | "writer">;
  /** The table, as `defineTable` names it. */
  readonly table: string;
  /** The rows as read from JSON: timestamps as ISO strings. */
  readonly rows: readonly unknown[];
  readonly append?: boolean;
  readonly dryRun?: boolean;
  readonly fetch?: Fetch;
  readonly now?: () => Date;
  /** The writer, for tests. Default: the target's, or Basin Catalog with the credential. */
  readonly writer?: TableWriter;
}

/** What a backfill did to one lakehouse table, or would do on a dry run. */
export interface LakehouseBackfillReport {
  readonly lakehouse: string;
  readonly bucket: string;
  readonly table: string;
  readonly version: string;
  readonly dryRun: boolean;
  readonly rowsWritten: number;
  readonly rowsReplaced: number;
  readonly rowsSuperseded: number;
  readonly olderRowsReplaced: number;
  readonly duplicates: number;
  readonly days: readonly BackfillDayResult[];
}

/**
 * Backfill history into one table of a synced lakehouse: each JSON row revived and validated against the table's
 * Zod object, then committed one UTC day at a time into the environment's newest version, each day's keys then cleared
 * from every older version, as `@pithy-sh/basin`'s `backfill()` does: through `target`'s writer when given, through
 * Basin Catalog with the credential otherwise. A dry run reads each older version's days through the same writer and
 * commits nothing. A table the lakehouse does not declare is refused, and so is an environment sync has not reached.
 */
export async function backfillLakehouseTable(options: BackfillLakehouseOptions): Promise<LakehouseBackfillReport> {
  const { definition } = options;
  const table = definition.tables.find((candidate) => candidate.name === options.table);
  if (table === undefined) {
    throw new LakehouseInvalidConfigError({
      message: `The ${definition.name} lakehouse declares no table ${options.table}.`,
      action: `Name one of its tables: ${definition.tables.map((candidate) => candidate.name).join(", ")}.`,
    });
  }
  const resolved = options.target ?? basinEntry(options);
  return translated(async () => {
    const writer =
      options.writer ??
      resolved.writer ??
      (await import("@pithy-sh/basin/src/materialize/catalog")).createCatalogWriter({
        accountId: options.credentials?.accountId ?? "",
        bucket: resolved.bucket,
        token: options.credentials?.apiToken ?? "",
        ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
      });
    const result = await runBackfill(
      { versions: resolved.versions, writer, now: options.now ?? (() => new Date()) },
      table,
      options.rows.map((row) => rowFromJson(table, row)),
      {
        ...(options.append === undefined ? {} : { append: options.append }),
        ...(options.dryRun === undefined ? {} : { dryRun: options.dryRun }),
      },
    );
    return {
      lakehouse: definition.name,
      bucket: resolved.bucket,
      table: table.name,
      version: result.version,
      dryRun: result.dryRun,
      rowsWritten: result.rowsWritten,
      rowsReplaced: result.rowsReplaced,
      rowsSuperseded: result.rowsSuperseded,
      olderRowsReplaced: result.olderRowsReplaced,
      duplicates: result.duplicates,
      days: result.days,
    };
  }, "sync");
}

/** The environment's bucket and versions on Basin, from the lockfile. An environment sync has not reached is refused. */
function basinEntry(
  options: BackfillLakehouseOptions,
): Pick<LakehouseTarget, "bucket" | "versions"> & { readonly writer?: TableWriter } {
  const entry = options.lock === undefined ? undefined : lockEntry(options.lock, options.env, options.definition.name);
  if (entry === undefined) {
    throw new LakehouseNotSyncedError({
      message: `The ${options.definition.name} lakehouse is not synced in ${options.env}.`,
      action: syncAction(options.env),
    });
  }
  return { bucket: entry.bucket, versions: entry.versions };
}
