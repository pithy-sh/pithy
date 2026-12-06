// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { PermissionKey } from "@pithy-sh/cloudflare/src/tokens/permissions";
import { RUNTIME_TOKEN_SECRET } from "@pithy-sh/cloudflare/src/tokens/runtime";
import type { SecretsStoreEnv } from "@pithy-sh/secrets/src/env/bindings";
import { sharedSecretsStore } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { runtimeTokenRegistry } from "@pithy-sh/secrets/src/tokens/runtimeTokenRegistry";

/**
 * What a Worker composing lakehouse calls Cloudflare with, unioned into the application's one `runtime` token.
 *
 * Basin SQL Read runs queries, and Pipelines Send posts rows where no stream binding reaches. The R2 level is Read,
 * the narrowest a query token can hold: a table's S3 credentials carry the token's id and inherit its R2 level, so a
 * query token holding R2 Write would hand R2 Write to anything that loads a table with it. Nothing here writes R2.
 */
export const LAKEHOUSE_RUNTIME_PERMISSIONS: readonly PermissionKey[] = ["basin-sql:read", "r2:read", "pipelines:send"];

/**
 * What a Worker composing a lakehouse that declares `schedules: true` adds to the runtime token: the commits a
 * scheduled run writes a derived table with (Basin Catalog Write), and the Parquet it stages on R2 (R2 Write). The
 * vended credentials then carry R2 Write for every table loaded with the application's one runtime token, in any
 * lakehouse and any Worker holding it, which is why it is opt-in.
 */
export const LAKEHOUSE_SCHEDULE_PERMISSIONS: readonly PermissionKey[] = ["basin-catalog:write", "r2:write"];

/**
 * What a Worker's lakehouses add to the runtime token: Basin SQL Read, R2 Read and Pipelines Send, widened with Basin Catalog Write and R2 Write
 * when one of them declares `schedules: true`. The application holds one runtime token, so that widening reaches
 * every table any Worker loads with it, not only the scheduling lakehouse's.
 */
export function lakehouseRuntimePermissions(definitions: readonly { readonly schedules?: boolean }[]): PermissionKey[] {
  const writes = definitions.some((definition) => definition.schedules === true);
  return [...LAKEHOUSE_RUNTIME_PERMISSIONS, ...(writes ? LAKEHOUSE_SCHEDULE_PERMISSIONS : [])];
}

/**
 * What `pithy lakehouse sync`, `materialize`, `delete`, `backfill` and `pithy seed` call Cloudflare with, unioned into
 * `ci-system`: the bucket and the files a materialization, a delete or a backfill writes (R2 Write), its catalog and
 * the commits (Basin Catalog Write), the streams, sinks and pipelines (Pipelines Write), seeded rows and the marker
 * row a sync sends (Pipelines Send), and the query a materialization runs, a dry-run delete counts with and a cutover
 * looks for its marker with (Basin SQL Read).
 */
export const LAKEHOUSE_CI_PERMISSIONS: readonly PermissionKey[] = [
  "basin-sql:read",
  "r2:write",
  "basin-catalog:write",
  "pipelines:write",
  "pipelines:send",
];

/**
 * What a sink and the catalog's maintenance write with. Cloudflare holds these tokens, never a Worker: a sink stores
 * the one it was made with, and the catalog stores the one compaction runs with.
 */
export const LAKEHOUSE_WRITER_PERMISSIONS: readonly PermissionKey[] = ["basin-catalog:write", "r2:write"];

/** Everything lakehouse declares: the application's runtime token, which queries and HTTP writes use. */
export const lakehouseSecretsRegistry = runtimeTokenRegistry(LAKEHOUSE_RUNTIME_PERMISSIONS);

/** The runtime token, read through the one secrets reader on the first call that needs it. */
export async function readRuntimeToken(env: Record<string, unknown>): Promise<string> {
  const secrets = await sharedSecretsStore(env as unknown as SecretsStoreEnv, lakehouseSecretsRegistry);
  return secrets.get(RUNTIME_TOKEN_SECRET);
}
