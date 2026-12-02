// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CatalogClientOptions, createCatalogClient } from "../catalog/client";
import { basinIcebergCatalog, commitWithRetry } from "../iceberg/commit";
import { stageOverwrite } from "../iceberg/overwrite";
import type { TableWriter } from "./materialize";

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
 * Writes derived tables on Basin: Parquet on R2 through the credentials Basin Catalog vends, then one
 * `overwrite` snapshot through its Iceberg REST endpoint that replaces the window's rows. It never
 * writes through a pipeline. The token needs Basin Catalog Edit and R2 Storage Edit, since the vended
 * credentials carry the token's own R2 permissions.
 */
export function createCatalogWriter(options: CatalogWriterOptions): TableWriter {
  const catalog = basinIcebergCatalog(createCatalogClient(options), options.fetch);
  return {
    async replaceWindow(namespace, table, scope, records) {
      const committed = await commitWithRetry({
        catalog,
        namespace,
        table,
        ...(options.attempts === undefined ? {} : { attempts: options.attempts }),
        ...(options.backoffMs === undefined ? {} : { backoffMs: options.backoffMs }),
        ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
        stage: async ({ metadata, storage }) => {
          const staged = await stageOverwrite({
            metadata,
            storage,
            scope,
            records,
            ...(options.now === undefined ? {} : { now: options.now }),
          });
          return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
        },
      });
      const counts = committed.result;
      return {
        replacedRows: counts?.replacedRows ?? 0,
        writtenRows: counts?.writtenRows ?? 0,
        attempts: counts === undefined ? 0 : committed.attempts,
      };
    },
  };
}
