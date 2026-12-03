// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CatalogClientOptions, createCatalogClient } from "../catalog/client";
import { basinIcebergCatalog, commitWithRetry } from "../iceberg/commit";
import { stageRowDelete } from "../iceberg/rowDelete";
import type { RowDeleter } from "./deletes";

/** How {@link createCatalogDeleter} is configured. */
export interface CatalogDeleterOptions extends CatalogClientOptions {
  /** How many commits to try against a table that keeps moving. Default 5. */
  readonly attempts?: number;
  /** The wait before the second commit, doubled before each after. Default 250 ms. */
  readonly backoffMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
}

/**
 * Deletes rows on Basin: copy-on-write through Basin Catalog's Iceberg REST endpoint, with the table's
 * files read and written on R2 through the credentials the catalog vends. The token needs Workers R2 Data
 * Catalog Write and Workers R2 Storage Write, since the vended credentials carry the token's own R2 permissions.
 */
export function createCatalogDeleter(options: CatalogDeleterOptions): RowDeleter {
  const catalog = basinIcebergCatalog(createCatalogClient(options), options.fetch);
  return {
    async deleteRows(namespace, table, filter) {
      const committed = await commitWithRetry({
        catalog,
        namespace,
        table,
        ...(options.attempts === undefined ? {} : { attempts: options.attempts }),
        ...(options.backoffMs === undefined ? {} : { backoffMs: options.backoffMs }),
        ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
        stage: async ({ metadata, storage }) => {
          const staged = await stageRowDelete({ metadata, storage, filter });
          return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
        },
      });
      const counts = committed.result ?? { deletedRows: 0, deletedFiles: 0, rewrittenFiles: 0 };
      return { ...counts, attempts: committed.result === undefined ? 0 : committed.attempts };
    },
  };
}
