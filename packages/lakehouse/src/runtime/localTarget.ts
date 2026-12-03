// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createBasin } from "@pithy-sh/basin/src/basin";
import type { RowDeleter } from "@pithy-sh/basin/src/delete/deletes";
import type { RowFilter } from "@pithy-sh/basin/src/iceberg/filter";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { createSqlClient } from "@pithy-sh/basin/src/sql/client";
import type { LakehouseDefinition } from "../define/lakehouse";
import { basinSystemJobs } from "../define/systemJobs";
import type { LakehouseTarget } from "../ops/run";
import { type DevOrigin, fetchLocalVersions, LOCAL_ACCOUNT_ID, localLakehouseBucket } from "./devOrigin";
import { bucketPath, callLocal, localTableWriter } from "./localWriter";

/**
 * Where a materialization, a backfill or a delete on one lakehouse runs under `pithy dev`: the local lakehouse
 * service, reached over its loopback origin, with the session's token. Safe in a Worker, so a scheduled run and the
 * account purge reach the local store as a CLI run does.
 */
export async function localTarget(
  dev: DevOrigin,
  definition: LakehouseDefinition,
  fetch?: Fetch,
): Promise<LakehouseTarget> {
  const bucket = localLakehouseBucket(definition.name);
  const versions = await fetchLocalVersions(dev, bucket, fetch);
  const sql = createSqlClient({
    accountId: LOCAL_ACCOUNT_ID,
    bucket,
    token: dev.token,
    endpoint: dev.origin,
    ...(fetch === undefined ? {} : { fetch }),
  });
  const writer = localTableWriter(dev, bucket, fetch);
  const deleter: RowDeleter = {
    deleteRows: (namespace, table, filter: RowFilter) =>
      callLocal(dev, fetch, bucketPath(bucket, "delete-rows"), { namespace, table, filter }),
  };
  return {
    basin: createBasin({
      tables: definition.tables,
      versions,
      sql,
      writer,
      ingest: { token: dev.token, ...(fetch === undefined ? {} : { fetch }) },
      systemJobs: basinSystemJobs(definition),
    }),
    bucket,
    versions,
    writer,
    deleter,
    sql,
    local: true,
  };
}
