// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { CatalogClient } from "@pithy-sh/basin/src/catalog/client";
import type { PipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { resourceNames } from "@pithy-sh/basin/src/sync/sync";
import { HASH_LENGTH } from "@pithy-sh/basin/src/versions/manifest";
import { PreconditionFailedError } from "@pithy-sh/core/src/error/pithyError";
import { FEATURE_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import type { LakehouseDefinition } from "../define/lakehouse";
import { translated } from "../error/wrap";
import { type Lockfile, lockEntry, withoutLockEntry } from "../lock/lockfile";
import {
  featureLakehouseNames,
  type LakehouseSyncReport,
  type LakehouseSyncSeams,
  type LakehouseTeardownReport,
  syncLakehouse,
  teardownLakehouse,
} from "./sync";

/** How many streams a Cloudflare account holds. Pipelines and sinks stop at the same number. */
export const ACCOUNT_STREAM_LIMIT = 20;

/** The feature a lakehouse is provisioned for. */
export interface FeatureIdentity {
  readonly issue: string;
  readonly slug: string;
}

/**
 * The lockfile without any `feature` entry another feature made. A worktree's lockfile is committed, so a branch cut
 * from a trunk that carries one feature's entry starts with it; an entry whose bucket is not this feature's names
 * resources this feature must neither build on nor delete.
 */
export function ownFeatureLock(lock: Lockfile, project: string, feature: FeatureIdentity): Lockfile {
  let own = lock;
  for (const [lakehouse, entry] of Object.entries(lock.environments[FEATURE_ENVIRONMENT] ?? {})) {
    if (entry.bucket !== featureLakehouseNames(project, feature, lakehouse).bucket) {
      own = withoutLockEntry(own, FEATURE_ENVIRONMENT, lakehouse);
    }
  }
  return own;
}

/**
 * Refuse, before anything is created, a feature whose lakehouse names do not fit: each bucket, its maintenance token,
 * and the token of every sink a table writes through, composed for a placeholder schema hash of the real length.
 * Feature names are never truncated, so a slug too long for one of them is refused here rather than mid-provisioning.
 */
export function assertFeatureLakehouseNames(
  project: string,
  feature: FeatureIdentity,
  definitions: readonly LakehouseDefinition[],
): void {
  for (const definition of definitions) {
    const names = featureLakehouseNames(project, feature, definition.name);
    for (const table of definition.tables) {
      if (table.derived) continue;
      names.sinkToken(resourceNames(names.prefix, table, "0".repeat(HASH_LENGTH)).sink);
    }
  }
}

/** The streams a feature still needs: one per table that writes through a stream and has no live one locked yet. */
export function streamsNeeded(definitions: readonly LakehouseDefinition[], lock: Lockfile): number {
  let needed = 0;
  for (const definition of definitions) {
    const entry = lockEntry(lock, FEATURE_ENVIRONMENT, definition.name);
    for (const table of definition.tables) {
      if (table.derived) continue;
      const newest = entry?.versions.tables[table.name]?.versions.at(-1);
      if (newest?.streamId === undefined || newest.streamId === null) needed += 1;
    }
  }
  return needed;
}

/**
 * Refuse, before anything is created, a feature that would take the account past {@link ACCOUNT_STREAM_LIMIT}
 * streams, naming how many it holds, how many the feature needs, and the limit. Answers both counts.
 */
export async function assertStreamRoom(options: {
  readonly pipelines: Pick<PipelinesClient, "listStreams">;
  readonly definitions: readonly LakehouseDefinition[];
  readonly lock: Lockfile;
}): Promise<{ readonly existing: number; readonly needed: number }> {
  const existing = (await translated(() => options.pipelines.listStreams(), "sync")).length;
  const needed = streamsNeeded(options.definitions, options.lock);
  if (existing + needed > ACCOUNT_STREAM_LIMIT) {
    throw new PreconditionFailedError({
      message: `The account holds ${existing} streams and this feature needs ${needed} more. An account holds ${ACCOUNT_STREAM_LIMIT}.`,
      action:
        "Create the feature without --lakehouse to use the local store, or destroy a feature environment that holds streams first.",
    });
  }
  return { existing, needed };
}

/**
 * Provision each lakehouse for a feature, after {@link assertFeatureLakehouseNames} and {@link assertStreamRoom} have
 * passed: a bucket, its catalog, and a
 * stream, sink and pipeline per table, all named through the feature facade, each recorded under the lockfile's
 * `feature` environment. Each bucket gets a lifecycle rule that aborts an incomplete multipart upload a day after it
 * starts, since a deleted sink can leave one, and R2 refuses to delete a bucket that holds one. The lock after every
 * lakehouse is handed to `onLock`, so a run cut short keeps what it built.
 */
export async function provisionFeatureLakehouses(options: {
  readonly project: string;
  readonly feature: FeatureIdentity;
  readonly accountId: string;
  readonly token: string;
  readonly definitions: readonly LakehouseDefinition[];
  readonly lock: Lockfile;
  readonly seams: LakehouseSyncSeams & Pick<FeatureBucketSeams, "expireIncompleteUploads">;
  readonly onLock?: (lock: Lockfile) => Promise<void>;
}): Promise<{ lock: Lockfile; reports: LakehouseSyncReport[] }> {
  assertFeatureLakehouseNames(options.project, options.feature, options.definitions);
  let lock = ownFeatureLock(options.lock, options.project, options.feature);
  await assertStreamRoom({ pipelines: options.seams.pipelines, definitions: options.definitions, lock });
  const reports: LakehouseSyncReport[] = [];
  for (const definition of options.definitions) {
    const synced = await syncLakehouse({
      project: options.project,
      env: FEATURE_ENVIRONMENT,
      accountId: options.accountId,
      token: options.token,
      definition,
      lock,
      names: featureLakehouseNames(options.project, options.feature, definition.name),
      seams: options.seams,
    });
    lock = synced.lock;
    await options.onLock?.(lock);
    await translated(() => options.seams.expireIncompleteUploads(synced.report.bucket), "sync");
    reports.push(synced.report);
  }
  return { lock, reports };
}

/** What a feature's bucket teardown reaches besides Basin Pipelines and the account's tokens. */
export interface FeatureBucketSeams {
  catalog(bucket: string): Pick<CatalogClient, "disable">;
  /** Delete every object in the bucket. Answers how many went. A bucket already gone counts as empty. */
  emptyBucket(name: string): Promise<number>;
  /**
   * Delete the bucket. Answers `missing` for one already gone, and `not_empty` when R2 refuses because the bucket still
   * holds something the object listing does not show, such as an incomplete multipart upload.
   */
  deleteBucket(name: string): Promise<"deleted" | "missing" | "not_empty">;
  /** Set the bucket's lifecycle rule that aborts an incomplete multipart upload a day after it starts. Idempotent. */
  expireIncompleteUploads(name: string): Promise<void>;
}

/** What tearing one lakehouse out of a feature removed. */
export interface FeatureTeardownReport extends LakehouseTeardownReport {
  readonly bucket: string;
  /** The objects deleted from the bucket before it was. */
  readonly objectsDeleted: number;
  /** Whether the bucket was there to delete. A feature that never had one, or lost it to an earlier run, did not. */
  readonly bucketDeleted: boolean;
  /**
   * Whether R2 refused to delete the bucket because a sink left an incomplete upload in it, which only the S3 API
   * lists. Its abort rule aborts the upload after a day, once R2 runs the rule, and the bucket can be deleted then by
   * its name, which {@link featureLakehouseNames} gives.
   */
  readonly bucketKept: boolean;
}

/**
 * Delete every pipeline, sink and stream whose name starts with `<prefix>_`, and each such sink's token: what a
 * feature made that its lockfile does not name, as on a runner that has no worktree to read the lockfile from, or
 * after a run cut short. A feature's prefix is its bucket's name, so no other feature's or environment's names
 * start with it. Answers the ids deleted.
 */
async function sweepPrefix(
  prefix: string,
  seams: Pick<LakehouseSyncSeams, "pipelines" | "deleteToken">,
  sinkToken: (sink: string) => string,
): Promise<string[]> {
  return translated(async () => {
    const ours = (name: string) => name.startsWith(`${prefix}_`);
    const deleted: string[] = [];
    for (const pipeline of (await seams.pipelines.listPipelines()).filter((one) => ours(one.name))) {
      await seams.pipelines.deletePipeline(pipeline.id);
      deleted.push(pipeline.id);
    }
    for (const sink of (await seams.pipelines.listSinks()).filter((one) => ours(one.name))) {
      await seams.pipelines.deleteSink(sink.id);
      await seams.deleteToken(sinkToken(sink.name));
      deleted.push(sink.id);
    }
    for (const stream of (await seams.pipelines.listStreams()).filter((one) => ours(one.name))) {
      await seams.pipelines.deleteStream(stream.id);
      deleted.push(stream.id);
    }
    return deleted;
  }, "sync");
}

/**
 * Remove one lakehouse from a feature: every version's pipeline, sink and stream, each sink's token and the
 * maintenance token, then its catalog, every object in its bucket and the bucket itself, and its lockfile entry. Any
 * pipeline, sink or stream named with the feature's prefix that the lockfile does not name goes too, so a runner with
 * no worktree to read the lockfile from still removes them. A feature's rows are disposable, so its bucket is emptied
 * rather than kept. A `feature` entry another feature made is dropped, never torn down. Safe to rerun: what is gone
 * is not an error.
 *
 * A bucket R2 will not delete because a sink left an incomplete upload, which only the S3 API lists, is left in place
 * and reported as `bucketKept`. Its abort rule is set again where it can be, so R2 aborts the upload after a day, and
 * everything else, the lockfile entry included, is gone.
 */
export async function destroyFeatureLakehouse(options: {
  readonly project: string;
  readonly feature: FeatureIdentity;
  readonly lakehouse: string;
  readonly lock: Lockfile;
  readonly seams: Pick<LakehouseSyncSeams, "pipelines" | "deleteToken"> & FeatureBucketSeams;
}): Promise<{ lock: Lockfile; report: FeatureTeardownReport }> {
  const names = featureLakehouseNames(options.project, options.feature, options.lakehouse);
  const own = ownFeatureLock(options.lock, options.project, options.feature);
  const torn = await teardownLakehouse({
    project: options.project,
    env: FEATURE_ENVIRONMENT,
    lakehouse: options.lakehouse,
    lock: own,
    names,
    seams: options.seams,
  });
  const swept = await sweepPrefix(names.prefix, options.seams, (sink) => names.sinkToken(sink));
  const { objectsDeleted, outcome } = await translated(async () => {
    await options.seams.catalog(names.bucket).disable();
    const emptied = await options.seams.emptyBucket(names.bucket);
    return { objectsDeleted: emptied, outcome: await options.seams.deleteBucket(names.bucket) };
  }, "sync");
  const bucketKept = outcome === "not_empty";
  // Provisioning set the rule already. A failure here must not cost the rest of the teardown.
  if (bucketKept) await options.seams.expireIncompleteUploads(names.bucket).catch(() => undefined);
  return {
    lock: torn.lock,
    report: {
      ...torn.report,
      deleted: [...torn.report.deleted, ...swept],
      bucket: names.bucket,
      objectsDeleted,
      bucketDeleted: outcome === "deleted",
      bucketKept,
    },
  };
}
