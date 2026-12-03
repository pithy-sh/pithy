// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { isAuthClassFailure, isAuthorizationError } from "@pithy-sh/cloudflare/src/client/errors";
import { FEATURE_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { resourceNames } from "@pithy-sh/core/src/naming/resourceNames";
import { commandCredentials } from "../cloudflare/commandCredentials";
import { resolveWorkersFor } from "../project/composeFor";
import { loadProject, projectCloudflareAccount, requireProjectName } from "../project/config";
import { projectCapabilities, type ResolvedWorker } from "../project/workerScope";
import { type ComposedLakehouse, composedLakehouses, type LakehouseModule, loadLakehouse } from "./project";
import { type FeatureBucketSweep, featureBucketSweep, readLock, syncSeams, writeLock } from "./remote";

type LakehouseSyncSeams = import("@pithy-sh/lakehouse/src/provision/sync").LakehouseSyncSeams;
type FeatureBucketSeams = import("@pithy-sh/lakehouse/src/provision/feature").FeatureBucketSeams;

/** What a feature's real lakehouse reaches, every one defaulted to the real one. */
export interface FeatureLakehouseDeps {
  readonly lakehouse?: (projectDir: string) => Promise<LakehouseModule>;
  readonly composed?: (projectDir: string) => Promise<Map<string, ComposedLakehouse>>;
  readonly project?: (projectDir: string) => Promise<string>;
  readonly credentials?: (projectDir: string) => Promise<{ accountId: string; apiToken: string }>;
  readonly seams?: (
    module: LakehouseModule,
    credentials: { accountId: string; apiToken: string },
  ) => Promise<LakehouseSyncSeams & FeatureBucketSeams>;
  /** A feature bucket's deletion by name, which needs no lakehouse loaded. */
  readonly buckets?: (credentials: { accountId: string; apiToken: string }) => Promise<FeatureBucketSweep>;
  /** Whether the project's token profiles carry an R2 permission, without which its buckets are not listed. */
  readonly r2Permitted?: (workers: readonly ResolvedWorker[]) => boolean | Promise<boolean>;
}

/** A lakehouse's name as its bucket spells it: one kebab segment. */
const LAKEHOUSE_SEGMENT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

async function r2PermittedDefault(workers: readonly ResolvedWorker[]): Promise<boolean> {
  const { resolveTokenProfiles } = await import("@pithy-sh/cloudflare/src/tokens/profiles");
  return Object.values(resolveTokenProfiles(projectCapabilities(workers))).some((profile) =>
    profile.permissions.some((permission) => permission === "r2:read" || permission === "r2:write"),
  );
}

/** Whether Cloudflare refused a call for want of permission, on the error or the SDK error it wraps. */
function refusedAccess(error: unknown): boolean {
  const cause = error instanceof Error ? error.cause : undefined;
  return [error, cause].some((one) => isAuthClassFailure(one) || isAuthorizationError(one));
}

/**
 * Whether `bucket` is one of this feature's lakehouse buckets, `<project>-f<issue>-<slug>--lakehouse-<name>-r2`, as
 * `@pithy-sh/lakehouse` names it through the feature facade.
 */
export function isFeatureLakehouseBucket(
  project: string,
  feature: { readonly issue: string; readonly slug: string },
  bucket: string,
): boolean {
  const marker = "lakehouse-x";
  let probe: string;
  try {
    probe = resourceNames(project).feature(feature).resource(marker, "r2");
  } catch {
    // A slug too long to compose any lakehouse bucket owns none.
    return false;
  }
  const at = probe.lastIndexOf(marker);
  const head = probe.slice(0, at + "lakehouse-".length);
  const tail = probe.slice(at + marker.length);
  if (bucket.length <= head.length + tail.length || !bucket.startsWith(head) || !bucket.endsWith(tail)) return false;
  return LAKEHOUSE_SEGMENT.test(bucket.slice(head.length, bucket.length - tail.length));
}

/** One lakehouse `--lakehouse` provisioned for a feature. */
export interface FeatureLakehouse {
  readonly lakehouse: string;
  readonly bucket: string;
  /** Each table's newest physical table. */
  readonly tables: readonly { readonly table: string; readonly tableName: string }[];
}

/** One resource a feature's lakehouse teardown deleted. */
export interface FeatureLakehouseDeletion {
  readonly kind: "lakehouse" | "r2";
  readonly name: string;
  readonly id: string;
}

/** A bucket R2 would not delete yet, because a sink left an incomplete upload in it. */
export interface FeatureLakehouseKept {
  readonly kind: "r2";
  readonly name: string;
  readonly id: string;
}

/** What a feature's lakehouse teardown deleted, and the buckets it had to keep. */
export interface FeatureLakehouseTeardown {
  readonly deleted: readonly FeatureLakehouseDeletion[];
  readonly kept: readonly FeatureLakehouseKept[];
}

const composedDefault = async (projectDir: string) =>
  composedLakehouses(await resolveWorkersFor(FEATURE_ENVIRONMENT, { projectDir }));

const projectDefault = async (projectDir: string) => requireProjectName(await loadProject(projectDir));

const credentialsDefault = async (projectDir: string) => commandCredentials(await projectCloudflareAccount(projectDir));

/** The real resources a feature's lakehouse runs on, the module, the credentials and the seams, resolved once. */
async function context(projectDir: string, deps: FeatureLakehouseDeps) {
  const composed = await (deps.composed ?? composedDefault)(projectDir);
  const definitions = [...composed.values()].map((one) => one.definition);
  const credentials = await (deps.credentials ?? credentialsDefault)(projectDir);
  const module = await (deps.lakehouse ?? loadLakehouse)(projectDir);
  const seams = await (deps.seams ?? syncSeams)(module, credentials);
  return { definitions, credentials, module, seams };
}

/**
 * Refuse `feature create --lakehouse`, before anything is created, when a lakehouse name the feature would compose
 * does not fit, or the account would pass its 20 streams. Read from the checkout the feature is cut from, which
 * declares the same lakehouses the new branch will.
 */
export async function assertFeatureLakehouseRoom(
  projectDir: string,
  feature: { readonly issue: string; readonly slug: string },
  deps: FeatureLakehouseDeps = {},
): Promise<void> {
  const { definitions, module, seams } = await context(projectDir, deps);
  if (definitions.length === 0) return;
  module.assertFeatureLakehouseNames(await (deps.project ?? projectDefault)(projectDir), feature, definitions);
  await module.assertStreamRoom({ pipelines: seams.pipelines, definitions, lock: module.EMPTY_LOCKFILE });
}

/**
 * Provision a feature's real lakehouses in its worktree: the bucket, catalog, streams, pipelines and sinks of each,
 * named through the feature facade, recorded under the worktree's `lakehouse.lock.json` as its `feature` entry.
 */
export async function provisionFeatureLakehouse(options: {
  readonly projectDir: string;
  readonly issue: string;
  readonly slug: string;
  readonly deps?: FeatureLakehouseDeps;
}): Promise<FeatureLakehouse[]> {
  const deps = options.deps ?? {};
  const { definitions, credentials, module, seams } = await context(options.projectDir, deps);
  if (definitions.length === 0) return [];
  const project = await (deps.project ?? projectDefault)(options.projectDir);
  const { reports } = await module.provisionFeatureLakehouses({
    project,
    feature: { issue: options.issue, slug: options.slug },
    accountId: credentials.accountId,
    token: credentials.apiToken,
    definitions,
    lock: await readLock(module, options.projectDir),
    seams,
    onLock: (lock) => writeLock(module, options.projectDir, lock),
  });
  return reports.map((report) => ({
    lakehouse: report.lakehouse,
    bucket: report.bucket,
    tables: report.tables.map((table) => ({ table: table.table, tableName: table.tableName })),
  }));
}

/**
 * Tear down a feature's real lakehouses: each lakehouse its Workers compose, and each its lockfile's `feature` entry
 * names. Every pipeline, sink, stream and token goes, then each bucket is emptied and deleted, and the lockfile in
 * `lockDir` loses its `feature` entries. Then, for a project whose token profiles carry an R2 permission, any bucket in
 * the account named as one of this feature's lakehouse buckets, carrying the abort rule only lakehouse provisioning
 * sets, that those did not reach has its catalog disabled and is emptied and deleted by name. So a rerun finds a
 * bucket an earlier run kept with no worktree or lockfile left, and never touches the feature's other buckets. A list
 * Cloudflare refuses for want of permission reads as none. A bucket is reported deleted only when the account held
 * it. A bucket R2 will not delete yet, because a sink left an incomplete upload in it, is reported kept, with its
 * abort rule set where it can be. A project whose Workers compose no lakehouse loads no lakehouse.
 */
export async function destroyFeatureLakehouse(options: {
  /** Where the feature's configs are read from: its worktree, or this checkout on a runner. */
  readonly projectDir: string;
  /** Where its lockfile is, or `null` when no worktree is on this machine. */
  readonly lockDir: string | null;
  /** The checkout the command runs in, whose Cloudflare account the teardown uses. Default: `projectDir`. */
  readonly accountDir?: string;
  readonly project: string;
  readonly issue: string;
  readonly slug: string;
  /** The feature's Workers, already resolved, so a project composing no lakehouse loads nothing. */
  readonly workers: readonly ResolvedWorker[];
  readonly deps?: FeatureLakehouseDeps;
}): Promise<FeatureLakehouseTeardown> {
  const deps = options.deps ?? {};
  const composed = composedLakehouses(options.workers);
  const credentials = await (deps.credentials ?? credentialsDefault)(options.accountDir ?? options.projectDir);
  const deleted: FeatureLakehouseDeletion[] = [];
  const kept: FeatureLakehouseKept[] = [];
  const reached = new Set<string>();
  if (composed.size > 0) {
    const torn = await destroyComposed(options, composed, credentials, deps);
    deleted.push(...torn.deleted);
    kept.push(...torn.kept);
    for (const bucket of torn.reached) reached.add(bucket);
  }
  if (!(await (deps.r2Permitted ?? r2PermittedDefault)(options.workers))) return { deleted, kept };
  const sweep = await (deps.buckets ?? featureBucketSweep)(credentials);
  const feature = { issue: options.issue, slug: options.slug };
  let listed: string[];
  try {
    listed = await sweep.listBuckets();
  } catch (error) {
    if (!refusedAccess(error)) throw error;
    listed = [];
  }
  for (const bucket of listed) {
    if (reached.has(bucket) || !isFeatureLakehouseBucket(options.project, feature, bucket)) continue;
    if (!(await sweep.marked(bucket))) continue;
    await sweep.disableCatalog(bucket).catch(() => undefined);
    await sweep.emptyBucket(bucket);
    const outcome = await sweep.deleteBucket(bucket);
    if (outcome === "deleted") deleted.push({ kind: "r2", name: bucket, id: bucket });
    if (outcome === "not_empty") {
      await sweep.expireIncompleteUploads(bucket).catch(() => undefined);
      kept.push({ kind: "r2", name: bucket, id: bucket });
    }
  }
  return { deleted, kept };
}

/** The lakehouses a feature's Workers compose, and its lockfile names, torn down through `@pithy-sh/lakehouse`. */
async function destroyComposed(
  options: {
    readonly projectDir: string;
    readonly lockDir: string | null;
    readonly project: string;
    readonly issue: string;
    readonly slug: string;
  },
  composed: Map<string, ComposedLakehouse>,
  credentials: { accountId: string; apiToken: string },
  deps: FeatureLakehouseDeps,
): Promise<FeatureLakehouseTeardown & { readonly reached: readonly string[] }> {
  const module = await (deps.lakehouse ?? loadLakehouse)(options.projectDir);
  const seams = await (deps.seams ?? syncSeams)(module, credentials);
  let lock = options.lockDir === null ? module.EMPTY_LOCKFILE : await readLock(module, options.lockDir);
  const names = new Set([...composed.keys(), ...Object.keys(lock.environments[FEATURE_ENVIRONMENT] ?? {})]);
  const deleted: FeatureLakehouseDeletion[] = [];
  const kept: FeatureLakehouseKept[] = [];
  const reached: string[] = [];
  for (const lakehouse of names) {
    const locked = module.lockEntry(lock, FEATURE_ENVIRONMENT, lakehouse) !== undefined;
    const torn = await module.destroyFeatureLakehouse({
      project: options.project,
      feature: { issue: options.issue, slug: options.slug },
      lakehouse,
      lock,
      seams,
    });
    lock = torn.lock;
    if (locked && options.lockDir !== null) await writeLock(module, options.lockDir, lock);
    for (const id of torn.report.deleted) deleted.push({ kind: "lakehouse", name: torn.report.bucket, id });
    if (torn.report.bucketDeleted) deleted.push({ kind: "r2", name: torn.report.bucket, id: torn.report.bucket });
    if (torn.report.bucketKept) kept.push({ kind: "r2", name: torn.report.bucket, id: torn.report.bucket });
    reached.push(torn.report.bucket);
  }
  return { deleted, kept, reached };
}
