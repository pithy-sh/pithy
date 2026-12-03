// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createBasin } from "@pithy-sh/basin/src/basin";
import { createCatalogDeleter } from "@pithy-sh/basin/src/delete/catalog";
import { createCatalogWriter } from "@pithy-sh/basin/src/materialize/catalog";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { createSqlClient } from "@pithy-sh/basin/src/sql/client";
import type { LakehouseDefinition } from "../define/lakehouse";
import { basinSystemJobs } from "../define/systemJobs";
import type { LakehouseLock } from "../lock/lockfile";
import type { LakehouseTarget } from "./run";

/**
 * A lakehouse's target on Basin, from its lockfile entry: queries through Basin SQL, materializations written and
 * deletes committed through Basin Catalog, all with `token`. The CLI passes the `ci-system` credential, which holds
 * Basin SQL Read, Basin Catalog Write and R2 Write; the runtime token, R2 Read alone, could not commit either. The
 * Basin declares the lakehouse's system jobs, so a materialization naming one reads across tenants.
 */
export function basinTarget(options: {
  readonly definition: LakehouseDefinition;
  readonly entry: LakehouseLock;
  readonly token: string;
  readonly fetch?: Fetch;
}): LakehouseTarget {
  const connection = {
    accountId: options.entry.accountId,
    bucket: options.entry.bucket,
    token: options.token,
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  };
  const sql = createSqlClient(connection);
  const writer = createCatalogWriter(connection);
  return {
    basin: createBasin({
      tables: options.definition.tables,
      versions: options.entry.versions,
      sql,
      writer,
      systemJobs: basinSystemJobs(options.definition),
    }),
    bucket: options.entry.bucket,
    versions: options.entry.versions,
    writer,
    deleter: createCatalogDeleter(connection),
    sql,
    ...(options.entry.snapshotExpiration === undefined ? {} : { snapshotExpiration: options.entry.snapshotExpiration }),
  };
}
