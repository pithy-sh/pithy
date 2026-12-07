// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CatalogClientOptions, createCatalogClient } from "../catalog/client";
import { BasinError } from "../error";
import type { SnapshotReader } from "./health";

/**
 * Reads each table's snapshots on Basin, from its load through Basin Catalog's Iceberg REST endpoint. The token needs
 * Workers R2 Data Catalog Read: the catalog token a sink already holds is enough.
 */
export function createSnapshotReader(options: CatalogClientOptions): SnapshotReader {
  const client = createCatalogClient(options);
  return {
    async snapshots(namespace, table) {
      try {
        return (await client.loadTable(namespace, table)).snapshots ?? [];
      } catch (error) {
        if (error instanceof BasinError && error.kind === "not_found") return undefined;
        throw error;
      }
    },
  };
}
