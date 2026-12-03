// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CatalogClientOptions, createCatalogClient } from "../catalog/client";
import { stageBackfill } from "../iceberg/backfill";
import { basinIcebergCatalog, type CommitOptions, commitWithRetry } from "../iceberg/commit";
import { stageOverwrite } from "../iceberg/overwrite";
import type { TableWriter, WindowWrite } from "./materialize";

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
 * replaces rows by key. It never writes through a pipeline. The token needs Basin Catalog Edit and R2 Storage Edit, since the vended
 * credentials carry the token's own R2 permissions.
 */
export function createCatalogWriter(options: CatalogWriterOptions): TableWriter {
  const catalog = basinIcebergCatalog(createCatalogClient(options), options.fetch);
  const now = options.now === undefined ? {} : { now: options.now };

  async function commit(
    namespace: string,
    table: string,
    stage: CommitOptions<{ replacedRows: number; writtenRows: number }>["stage"],
  ): Promise<WindowWrite> {
    const committed = await commitWithRetry({
      catalog,
      namespace,
      table,
      ...(options.attempts === undefined ? {} : { attempts: options.attempts }),
      ...(options.backoffMs === undefined ? {} : { backoffMs: options.backoffMs }),
      ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
      stage,
    });
    const counts = committed.result;
    return {
      replacedRows: counts?.replacedRows ?? 0,
      writtenRows: counts?.writtenRows ?? 0,
      attempts: counts === undefined ? 0 : committed.attempts,
    };
  }

  return {
    replaceWindow: (namespace, table, scope, records) =>
      commit(namespace, table, async ({ metadata, storage }) => {
        const staged = await stageOverwrite({ metadata, storage, scope, records, ...now });
        return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
      }),
    backfillDay: (namespace, table, scope, records) =>
      commit(namespace, table, async ({ metadata, storage }) => {
        const staged = await stageBackfill({ metadata, storage, scope, records, ...now });
        return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
      }),
  };
}
