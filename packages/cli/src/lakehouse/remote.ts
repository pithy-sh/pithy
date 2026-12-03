// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PermissionKey } from "@pithy-sh/cloudflare/src/tokens/permissions";
import { cloudflareClients } from "../cloudflare/clients";
import { readOptionalFile } from "../project/readOptionalFile";
import type { LakehouseModule } from "./project";

type LakehouseSyncSeams = import("@pithy-sh/lakehouse/src/provision/sync").LakehouseSyncSeams;
type FeatureBucketSeams = import("@pithy-sh/lakehouse/src/provision/feature").FeatureBucketSeams;

const DAY_SECONDS = 24 * 60 * 60;

/**
 * The lifecycle rule a feature lakehouse bucket carries, by id: a rerun finds and keeps its own, and a teardown that
 * finds a bucket by name deletes it only when it carries this rule.
 */
export const ABORT_UPLOADS_RULE = "pithy-abort-incomplete-uploads";

/** The project's lockfile, or an empty one when it has none. A lockfile that does not parse is refused. */
export async function readLock(module: LakehouseModule, projectDir: string) {
  const text = await readOptionalFile(join(projectDir, module.LOCKFILE_NAME));
  if (text === null) return module.EMPTY_LOCKFILE;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = undefined;
  }
  return module.parseLockfile(raw);
}

/** Write the lockfile, keys sorted, so a rerun writes the same bytes. */
export async function writeLock(
  module: LakehouseModule,
  projectDir: string,
  lock: Parameters<LakehouseModule["renderLockfile"]>[0],
) {
  await writeFile(join(projectDir, module.LOCKFILE_NAME), module.renderLockfile(lock));
}

/** What deleting a feature's bucket by name reaches, through `@pithy-sh/cloudflare` alone. */
export interface FeatureBucketSweep {
  /** Every bucket in the account, by name. */
  listBuckets(): Promise<string[]>;
  /** Whether the bucket carries {@link ABORT_UPLOADS_RULE}, which only a feature lakehouse's provisioning sets. */
  marked(name: string): Promise<boolean>;
  /** Disable the bucket's data catalog. One already gone is not an error. */
  disableCatalog(name: string): Promise<void>;
  emptyBucket(name: string): Promise<number>;
  deleteBucket(name: string): Promise<"deleted" | "missing" | "not_empty">;
  expireIncompleteUploads(name: string): Promise<void>;
}

/** A feature bucket's lifecycle rule, emptying and deletion over the operator's credential. Loads no lakehouse. */
export async function featureBucketSweep(credentials: {
  readonly accountId: string;
  readonly apiToken: string;
}): Promise<FeatureBucketSweep> {
  const r2 = (await cloudflareClients(credentials)).r2Provisioner();
  return {
    listBuckets: async () => (await r2.listBuckets()).map((bucket) => bucket.name),
    marked: async (name) => (await r2.lifecycleRuleIds(name)).includes(ABORT_UPLOADS_RULE),
    disableCatalog: (name) => r2.disableDataCatalog(name),
    emptyBucket: (name) => r2.emptyBucket(name),
    deleteBucket: (name) => r2.deleteBucketIfEmpty(name),
    expireIncompleteUploads: async (name) => {
      await r2.abortIncompleteUploadsAfter(name, DAY_SECONDS, ABORT_UPLOADS_RULE);
    },
  };
}

/**
 * The seams a sync, a teardown and a feature's lakehouse run on, over the operator's credential: R2 and the account's
 * tokens through `@pithy-sh/cloudflare`, Basin through `@pithy-sh/lakehouse`'s own clients, and a feature bucket's
 * lifecycle rule, emptying and deletion.
 */
export async function syncSeams(
  module: LakehouseModule,
  credentials: { readonly accountId: string; readonly apiToken: string },
): Promise<LakehouseSyncSeams & FeatureBucketSeams> {
  const { accountId, apiToken } = credentials;
  const clients = await cloudflareClients({ accountId, apiToken });
  const { runtimeTokenPermissions } = await import("../capabilities/secretsProvisioner");
  const basin = module.basinClients({ accountId, token: apiToken });
  const { emptyBucket, deleteBucket, expireIncompleteUploads } = await featureBucketSweep(credentials);
  return {
    ensureBucket: async (name: string) => {
      if ((await clients.r2Provisioner().findBucketByName(name)) !== null) return false;
      await clients.r2Provisioner().createBucket(name);
      return true;
    },
    catalog: basin.catalog,
    pipelines: basin.pipelines,
    cutover: basin.cutover,
    tokenId: async (name: string) => (await clients.accountTokens().findTokenByName(name))?.id ?? null,
    mintToken: async (name: string, permissions: readonly PermissionKey[]) => {
      const minted = await clients
        .accountTokens()
        .rollToken(name, await runtimeTokenPermissions(accountId, permissions));
      return { id: minted.id, value: minted.value };
    },
    deleteToken: async (name: string) => {
      await clients.accountTokens().deleteTokensByName(name);
    },
    emptyBucket,
    deleteBucket,
    expireIncompleteUploads,
  };
}
