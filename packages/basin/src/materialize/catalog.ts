// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CatalogClientOptions, createCatalogClient } from "../catalog/client";
import { stageBackfill, stageDayClear } from "../iceberg/backfill";
import { basinIcebergCatalog, type CommitOptions, commitWithRetry } from "../iceberg/commit";
import { dayLabel } from "../iceberg/filter";
import { stageOverwrite } from "../iceberg/overwrite";
import type { BackfillWrite, DayClear, TableWriter, WindowWrite } from "./materialize";

/** How {@link createCatalogWriter} is configured. */
export interface CatalogWriterOptions extends CatalogClientOptions {
  /** How many commits to try against a table that keeps moving. Default 5. */
  readonly attempts?: number;
  /** The wait before the second commit, doubled before each after. Default 250 ms. */
  readonly backoffMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  /** The clock each written row's `__ingest_ts` and the snapshot's timestamp are read from. */
  readonly now?: () => Date;
}

/**
 * Writes on Basin: Parquet on R2 through the credentials Basin Catalog vends, then one snapshot through its
 * Iceberg REST endpoint, asserting the snapshot it was built on. A derived table's window is replaced by
 * an `overwrite`; a day of history goes into a sink-fed table by an `append`, or an `overwrite` when it
 * replaces rows by key; an older version's day is cleared by key with a `delete`, or an `overwrite` when a
 * file keeps some rows. It never writes through a pipeline. The token needs Workers R2 Data Catalog Write and
 * Workers R2 Storage Write, since the vended credentials carry the token's own R2 permissions.
 */
export function createCatalogWriter(options: CatalogWriterOptions): TableWriter {
  const client = createCatalogClient(options);
  const catalog = basinIcebergCatalog(client, options.fetch);
  const now = options.now === undefined ? {} : { now: options.now };

  const retry = (namespace: string, table: string) => ({
    catalog,
    namespace,
    table,
    ...(options.attempts === undefined ? {} : { attempts: options.attempts }),
    ...(options.backoffMs === undefined ? {} : { backoffMs: options.backoffMs }),
    ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
  });

  async function commit(
    namespace: string,
    table: string,
    stage: CommitOptions<{ replacedRows: number; writtenRows: number }>["stage"],
  ): Promise<WindowWrite> {
    const committed = await commitWithRetry({ ...retry(namespace, table), stage });
    const counts = committed.result;
    return {
      replacedRows: counts?.replacedRows ?? 0,
      writtenRows: counts?.writtenRows ?? 0,
      attempts: counts === undefined ? 0 : committed.attempts,
    };
  }

  return {
    tableExists: (namespace, table) => client.tableExists(namespace, table),
    replaceWindow: (namespace, table, scope, records) =>
      commit(namespace, table, async ({ metadata, storage }) => {
        const staged = await stageOverwrite({ metadata, storage, scope, records, ...now });
        return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
      }),
    async backfillDay(namespace, table, scope, records): Promise<BackfillWrite> {
      let days: BackfillWrite["days"];
      const written = await commit(namespace, table, async ({ metadata, storage }) => {
        const staged = await stageBackfill({ metadata, storage, scope, records, ...now });
        days = staged?.days;
        return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
      });
      // A scope of several days always reports its days, even when the newest copies outranked every row.
      if (days === undefined && dayLabel(scope.from) !== dayLabel(new Date(scope.to.getTime() - 1))) days = [];
      return days === undefined ? written : { ...written, days };
    },
    async clearDay(namespace, table, scope, records, clearOptions): Promise<DayClear> {
      if (clearOptions?.dryRun === true) {
        const loaded = await catalog.load(namespace, table);
        const { counts, days } = await stageDayClear({ ...loaded, scope, records, dryRun: true });
        return {
          clearedRows: counts.clearedRows,
          outranked: counts.outranked,
          attempts: 0,
          ...(days === undefined ? {} : { days }),
        };
      }
      let outranked: readonly number[] = [];
      let days: DayClear["days"];
      const committed = await commitWithRetry({
        ...retry(namespace, table),
        stage: async ({ metadata, storage }) => {
          const cleared = await stageDayClear({ metadata, storage, scope, records, ...now });
          outranked = cleared.counts.outranked;
          days = cleared.days;
          return cleared.staged === undefined ? undefined : { staged: cleared.staged, result: cleared.counts };
        },
      });
      return {
        clearedRows: committed.result?.clearedRows ?? 0,
        outranked,
        attempts: committed.result === undefined ? 0 : committed.attempts,
        ...(days === undefined ? {} : { days }),
      };
    },
  };
}
