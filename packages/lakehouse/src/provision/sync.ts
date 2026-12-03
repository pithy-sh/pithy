// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Catalog, CatalogClient } from "@pithy-sh/basin/src/catalog/client";
import type { PipelinesClient, Sink } from "@pithy-sh/basin/src/pipelines/client";
import type { CutoverProbe } from "@pithy-sh/basin/src/sync/cutover";
import { sync as basinSync, type SyncAction, type SyncOptions, type SyncResult } from "@pithy-sh/basin/src/sync/sync";
import { type PermissionKey, resolvePermissionKeys } from "@pithy-sh/cloudflare/src/tokens/permissions";
import { resourceNames } from "@pithy-sh/core/src/naming/resourceNames";
import {
  type AppliedSnapshotExpiration,
  DEFAULT_SNAPSHOT_EXPIRATION,
  snapshotExpirationOf,
  withSnapshotExpiration,
} from "../define/expiration";
import { kebabName, type LakehouseDefinition, streamBindingName } from "../define/lakehouse";
import { isBasinError, translated } from "../error/wrap";
import { type LakehouseLock, type Lockfile, lockEntry, withLockEntry, withoutLockEntry } from "../lock/lockfile";
import { LAKEHOUSE_WRITER_PERMISSIONS } from "../secret/registry";

/** What a sync reaches Cloudflare through. The CLI wires the live clients; a test wires fakes. */
export interface LakehouseSyncSeams {
  /** Create the R2 bucket when it is missing. Answers whether it was created. */
  ensureBucket(name: string): Promise<boolean>;
  /** Basin Catalog on one bucket, with the operator's credential. */
  catalog(bucket: string): CatalogClient;
  /** Basin Pipelines on the account, with the operator's credential. */
  readonly pipelines: PipelinesClient;
  /** The id of the account's token of this name, or `null` when it holds none. */
  tokenId(name: string): Promise<string | null>;
  /**
   * Mint the named account token with these permissions, or roll its value when it exists, and return its id and value.
   * A roll keeps the token's id and its permissions.
   */
  mintToken(name: string, permissions: readonly PermissionKey[]): Promise<{ id: string; value: string }>;
  /** Delete the named account token. A token already gone counts as deleted. */
  deleteToken(name: string): Promise<void>;
  /** `@pithy-sh/basin`'s `sync()`, replaceable in tests. */
  readonly sync?: (options: SyncOptions) => Promise<SyncResult>;
  /** Wait this many milliseconds before a retry. A timer by default; a test passes one that returns at once. */
  readonly wait?: (ms: number) => Promise<void>;
  /**
   * What sends a stable-stream table's cutover marker and sees it land in each version's table, on one bucket. By
   * default, HTTP ingest and Basin SQL with the operator's credential.
   */
  cutover?(bucket: string): CutoverProbe;
}

/** How one lakehouse is synced in one environment. */
export interface SyncLakehouseOptions {
  readonly project: string;
  readonly env: string;
  readonly accountId: string;
  /** The operator's credential: the session or the account token. */
  readonly token: string;
  readonly definition: LakehouseDefinition;
  readonly lock: Lockfile;
  /** Whether a superseded version's stream, sink and pipeline are deleted once the new one is live. Default true. */
  readonly retire?: boolean;
  /** The names to provision under. Default: the environment's, {@link environmentLakehouseNames}. */
  readonly names?: LakehouseNames;
  readonly seams: LakehouseSyncSeams;
}

/** One table's write path after a sync: the binding a Worker writes it through, and the stream that binding names. */
export interface SyncedTable {
  readonly table: string;
  readonly binding: string;
  readonly stream: string;
  /** The newest version's physical table, `<table>__<hash>`. */
  readonly tableName: string;
}

/** What syncing one lakehouse did. */
export interface LakehouseSyncReport {
  readonly lakehouse: string;
  readonly bucket: string;
  readonly bucketCreated: boolean;
  readonly catalogEnabled: boolean;
  /**
   * Whether this run set the catalog's snapshot expiration: turned it on, or brought its age and count to seven days
   * and one kept. False when it already was.
   */
  readonly snapshotExpirationEnabled: boolean;
  /** Every action `sync()` took. An unchanged run takes none. */
  readonly actions: readonly SyncAction[];
  readonly tables: readonly SyncedTable[];
}

/** The bucket a lakehouse lives in: `<project>-<env>-lakehouse-<name>`. */
export function lakehouseBucket(project: string, env: string, lakehouse: string): string {
  return resourceNames(project)
    .env(env)
    .r2(`lakehouse-${kebabName(lakehouse)}`);
}

/** What starts every stream, sink and pipeline name of a lakehouse in an environment: `<project>_<env>_<name>`. */
export function lakehousePrefix(project: string, env: string, lakehouse: string): string {
  return `${project}_${env}_${kebabName(lakehouse)}`.toLowerCase().replace(/[^a-z0-9]+/g, "_");
}

/** The token a sink writes its table with, named for the sink so a retired version takes its token with it. */
export function sinkTokenName(project: string, env: string, sink: string): string {
  return resourceNames(project).env(env).apiToken(`lakehouse-${sink}`);
}

/** The token a lakehouse catalog's maintenance runs with. */
export function maintenanceTokenName(project: string, env: string, lakehouse: string): string {
  return resourceNames(project)
    .env(env)
    .apiToken(`lakehouse-${kebabName(lakehouse)}-maintenance`);
}

/** The names one lakehouse provisions under: in an environment, or in a feature. */
export interface LakehouseNames {
  /** The R2 bucket holding its Basin Catalog. */
  readonly bucket: string;
  /** What starts every stream, sink and pipeline name. */
  readonly prefix: string;
  /** The token one sink writes its table with, named for the sink. */
  sinkToken(sink: string): string;
  /** The token its catalog's maintenance runs with. */
  readonly maintenanceToken: string;
}

/** A lakehouse's names in an environment: `<project>-<env>-lakehouse-<name>` and the rest. */
export function environmentLakehouseNames(project: string, env: string, lakehouse: string): LakehouseNames {
  return {
    bucket: lakehouseBucket(project, env, lakehouse),
    prefix: lakehousePrefix(project, env, lakehouse),
    sinkToken: (sink) => sinkTokenName(project, env, sink),
    maintenanceToken: maintenanceTokenName(project, env, lakehouse),
  };
}

/**
 * A lakehouse's names in a feature environment, through the feature facade: the bucket is
 * `<project>-f<issue>-<slug>--lakehouse-<name>-r2`, every stream, sink and pipeline starts with the bucket's name in
 * snake case, and each token is `<project>-f<issue>-<slug>--lakehouse-<name>-…`. A sink's token carries the sink's
 * name without that prefix, since the token's own name already spells the feature. Nothing a feature makes shares a
 * name with an environment's or another feature's.
 */
export function featureLakehouseNames(
  project: string,
  feature: { readonly issue: string; readonly slug: string },
  lakehouse: string,
): LakehouseNames {
  const names = resourceNames(project).feature(feature);
  const bucket = names.resource(`lakehouse-${kebabName(lakehouse)}`, "r2");
  const prefix = bucket.replace(/[^a-z0-9]+/g, "_");
  const ours = `${prefix}_`;
  return {
    bucket,
    prefix,
    sinkToken: (sink) =>
      names.apiToken(`lakehouse-${kebabName(lakehouse)}-${sink.startsWith(ours) ? sink.slice(ours.length) : sink}`),
    maintenanceToken: names.apiToken(`lakehouse-${kebabName(lakehouse)}-maintenance`),
  };
}

/**
 * How long a call carrying a freshly minted token is retried while the token propagates: for some seconds after the
 * mint, Basin refuses a token Cloudflare already verifies. A sink's catalog check answers 403, and storing the
 * catalog's maintenance credential answers 30004.
 */
export const TOKEN_PROPAGATION_RETRY = { attempts: 13, intervalMs: 5_000 } as const;

/** Basin refusing a sink because the catalog check behind it got a 403 for the sink's token. */
function catalogRefusedSinkToken(error: unknown): boolean {
  return (
    isBasinError(error) &&
    error.message.includes("failed to validate Basin Catalog table") &&
    /\b403\b/.test(error.message)
  );
}

/** Basin refusing a maintenance credential it cannot validate yet: `400`, code `30004`. */
function catalogRefusedCredential(error: unknown): boolean {
  return isBasinError(error) && error.status === 400 && error.code === 30004;
}

/** Run `work`, retrying for {@link TOKEN_PROPAGATION_RETRY} while `refused` says its fresh token has not propagated. */
async function oncePropagated<T>(
  work: () => Promise<T>,
  refused: (error: unknown) => boolean,
  wait: (ms: number) => Promise<void>,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= TOKEN_PROPAGATION_RETRY.attempts || !refused(error)) throw error;
      await wait(TOKEN_PROPAGATION_RETRY.intervalMs);
    }
  }
}

const timer = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Basin Pipelines with two changes: each sink is created with a token of its own, minted for it and held only by the
 * sink, and a deleted sink deletes that token. A sink Basin refuses while its fresh token propagates is retried for
 * {@link TOKEN_PROPAGATION_RETRY} with the same token. The operator's credential is never handed to a sink: a session
 * expires, and a sink keeps the token it was made with. A sink's token is named for the sink, so a sink this run has
 * not listed is looked up by id before it is deleted: a sync that only retires, as the one after `--keep-superseded`
 * does, lists nothing else.
 */
function sinkTokens(
  pipelines: PipelinesClient,
  mint: (sink: string) => Promise<{ value: string }>,
  drop: (sink: string) => Promise<void>,
  wait: (ms: number) => Promise<void>,
) {
  const names = new Map<string, string>();
  const remember = (sinks: readonly Sink[]) => {
    for (const sink of sinks) names.set(sink.id, sink.name);
    return sinks;
  };
  const client: PipelinesClient = {
    ...pipelines,
    listSinks: async () => [...remember(await pipelines.listSinks())],
    createSink: async (sink) => {
      const catalogToken = (await mint(sink.name)).value;
      const created = await oncePropagated(
        () => pipelines.createSink({ ...sink, catalogToken }),
        catalogRefusedSinkToken,
        wait,
      );
      remember([created]);
      return created;
    },
    deleteSink: async (id) => {
      if (!names.has(id)) remember(await pipelines.listSinks());
      await pipelines.deleteSink(id);
      const name = names.get(id);
      if (name !== undefined) await drop(name);
    },
  };
  return client;
}

/**
 * Make sure the bucket's Basin Catalog is on. Answers whether this call turned it on, whether the catalog holds a
 * maintenance credential, and the catalog as it was found, when it was on.
 */
async function ensureCatalog(
  catalog: CatalogClient,
): Promise<{ enabled: boolean; credentialStored: boolean; found: Catalog | undefined }> {
  const found = await catalog.get().catch((error: unknown) => {
    if (isBasinError(error) && error.kind === "not_found") return undefined;
    throw error;
  });
  if (found?.status === "active") {
    return { enabled: false, credentialStored: found.credential_status === "present", found };
  }
  await catalog.enable();
  return { enabled: true, credentialStored: false, found: undefined };
}

/**
 * Turn snapshot expiration on for the whole catalog, which Basin requires before any table's, at
 * {@link DEFAULT_SNAPSHOT_EXPIRATION}, which governs a table until sync gives it its own. A catalog already on at
 * another age or count is brought to it. Answers whether this call set it.
 */
async function ensureCatalogExpiration(catalog: CatalogClient, found: Catalog | undefined): Promise<boolean> {
  const current = found?.maintenance_config?.snapshot_expiration;
  if (
    current?.state === "enabled" &&
    current.max_snapshot_age === DEFAULT_SNAPSHOT_EXPIRATION.maxSnapshotAge &&
    current.min_snapshots_to_keep === DEFAULT_SNAPSHOT_EXPIRATION.minSnapshotsToKeep
  ) {
    return false;
  }
  await catalog.setCatalogMaintenance({
    snapshot_expiration: {
      state: "enabled",
      max_snapshot_age: DEFAULT_SNAPSHOT_EXPIRATION.maxSnapshotAge,
      min_snapshots_to_keep: DEFAULT_SNAPSHOT_EXPIRATION.minSnapshotsToKeep,
    },
  });
  return true;
}

/** Each table's snapshot expiration, for every table whose versions all have their table, so sync applied it to each. */
function appliedExpiration(definition: LakehouseDefinition, actions: readonly SyncAction[]): AppliedSnapshotExpiration {
  const waiting = new Set(
    actions.filter((action) => action.action === "maintenance-waits-for-table").map((action) => action.table),
  );
  return Object.fromEntries(
    definition.tables
      .filter((table) => !waiting.has(table.name))
      .map((table) => [table.name, snapshotExpirationOf(table)]),
  );
}

function samePermissions(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && [...a].sort().every((key, index) => key === [...b].sort()[index]);
}

/**
 * Keep the catalog's maintenance credential on a live token carrying the writer set, and return what the lockfile
 * records of it. The catalog never says which token it holds, so the lockfile does: the token's id and the Cloudflare
 * permission groups the writer keys resolved to, written only once the catalog has stored it. When the catalog holds a
 * credential, the account holds a token of the name, and both match the record, nothing is minted. Otherwise the token
 * is deleted and minted afresh, so a failed store leaves a token the record does not name, and the next run replaces
 * it; a writer set that resolves to other groups since the mint, whether a key or its groups changed, gets a token with
 * the new groups, since a roll keeps the old ones. A store Basin refuses while the fresh token propagates is retried
 * for {@link TOKEN_PROPAGATION_RETRY}.
 */
async function ensureMaintenanceToken(
  seams: LakehouseSyncSeams,
  catalog: CatalogClient,
  name: string,
  credentialStored: boolean,
  recorded: LakehouseLock["maintenance"],
): Promise<NonNullable<LakehouseLock["maintenance"]>> {
  const groups = resolvePermissionKeys([...LAKEHOUSE_WRITER_PERMISSIONS]);
  const held = await seams.tokenId(name);
  if (
    credentialStored &&
    held !== null &&
    recorded?.tokenId === held &&
    samePermissions(recorded.permissions, groups)
  ) {
    return recorded;
  }
  if (held !== null) await seams.deleteToken(name);
  const minted = await seams.mintToken(name, LAKEHOUSE_WRITER_PERMISSIONS);
  await oncePropagated(() => catalog.storeCredential(minted.value), catalogRefusedCredential, seams.wait ?? timer);
  return { tokenId: minted.id, permissions: groups };
}

/**
 * Bring one lakehouse in one environment in line with its tables, and return the new lockfile and what was done.
 *
 * It makes the bucket `<project>-<env>-lakehouse-<name>` and turns its Basin Catalog on when either is missing, stores
 * the catalog's maintenance credential, and turns snapshot expiration on for the catalog. It then runs
 * `@pithy-sh/basin`'s `sync()` against the lockfile's last manifest: a table whose schema changed gets a new stream,
 * sink, pipeline and table, a superseded version's write path is retired, and an unchanged table is left as it is, so
 * a second run does nothing. Every table expires snapshots at {@link DEFAULT_SNAPSHOT_EXPIRATION} unless its
 * definition sets its own or opts out, applied once its table exists, so an erased row's bytes leave R2. Every sink
 * writes with a token of its own; the maintenance credential is one more, minted only when the catalog holds no
 * credential or the token the lockfile records is gone or carries other permission groups, so a rerun mints nothing.
 * Every Basin failure is a `PithyError`.
 */
export async function syncLakehouse(
  options: SyncLakehouseOptions,
): Promise<{ lock: Lockfile; report: LakehouseSyncReport }> {
  const { project, env, definition, seams } = options;
  return translated(async () => {
    const names = options.names ?? environmentLakehouseNames(project, env, definition.name);
    const { bucket, prefix } = names;
    const previous = lockEntry(options.lock, env, definition.name);

    const bucketCreated = await seams.ensureBucket(bucket);
    const catalog = seams.catalog(bucket);
    const { enabled: catalogEnabled, credentialStored, found } = await ensureCatalog(catalog);
    const maintenance = await ensureMaintenanceToken(
      seams,
      catalog,
      names.maintenanceToken,
      credentialStored,
      previous?.maintenance,
    );
    const snapshotExpirationEnabled = await ensureCatalogExpiration(catalog, found);

    const pipelines = sinkTokens(
      seams.pipelines,
      (sink) => seams.mintToken(names.sinkToken(sink), LAKEHOUSE_WRITER_PERMISSIONS),
      (sink) => seams.deleteToken(names.sinkToken(sink)),
      seams.wait ?? timer,
    );
    const result = await (seams.sync ?? basinSync)({
      tables: definition.tables.map(withSnapshotExpiration),
      ...(previous === undefined ? {} : { versions: previous.versions }),
      accountId: options.accountId,
      bucket,
      token: options.token,
      prefix,
      ...(options.retire === undefined ? {} : { retire: options.retire }),
      ...(seams.cutover === undefined ? {} : { cutover: seams.cutover(bucket) }),
      pipelines,
      catalog,
    });

    const entry: LakehouseLock = {
      accountId: options.accountId,
      bucket,
      prefix,
      versions: result.versions,
      maintenance,
      snapshotExpiration: appliedExpiration(definition, result.actions),
    };
    const tables = definition.tables.flatMap((table): SyncedTable[] => {
      const newest = result.versions.tables[table.name]?.versions.at(-1);
      if (newest?.streamId === undefined || newest.streamId === null) return [];
      return [
        {
          table: table.name,
          binding: streamBindingName(definition.name, table.name),
          stream: newest.streamId,
          tableName: newest.tableName,
        },
      ];
    });
    return {
      lock: withLockEntry(options.lock, env, definition.name, entry),
      report: {
        lakehouse: definition.name,
        bucket,
        bucketCreated,
        catalogEnabled,
        snapshotExpirationEnabled,
        actions: result.actions,
        tables,
      },
    };
  }, "sync");
}

/** A version's sink name, `<prefix>_<namespace>_<table>__<hash>_sink`, as `@pithy-sh/basin`'s `sync()` names it. */
function sinkName(prefix: string, namespace: string, version: { readonly tableName: string }): string {
  return `${prefix.replace(/_+$/, "")}_${namespace}_${version.tableName}_sink`;
}

/** What tearing one lakehouse down in one environment removed. */
export interface LakehouseTeardownReport {
  readonly lakehouse: string;
  readonly bucket: string | null;
  /** The streams, sinks and pipelines deleted, by id. */
  readonly deleted: readonly string[];
}

/**
 * Remove one lakehouse's write path from one environment: every live version's pipeline, sink and stream, each sink's
 * token, the maintenance token, and its lockfile entry. The bucket and its tables stay: R2 refuses to delete a bucket
 * that holds objects, and the rows are the adopter's to delete. Safe to rerun: a resource already gone counts as
 * deleted.
 */
export async function teardownLakehouse(options: {
  readonly project: string;
  readonly env: string;
  readonly lakehouse: string;
  readonly lock: Lockfile;
  /** The names it was provisioned under. Default: the environment's. */
  readonly names?: LakehouseNames;
  readonly seams: Pick<LakehouseSyncSeams, "pipelines" | "deleteToken">;
}): Promise<{ lock: Lockfile; report: LakehouseTeardownReport }> {
  const { project, env, lakehouse, seams } = options;
  const names = options.names ?? environmentLakehouseNames(project, env, lakehouse);
  return translated(async () => {
    const entry = lockEntry(options.lock, env, lakehouse);
    const deleted: string[] = [];
    const gone = async (work: () => Promise<void>) =>
      work().catch((error: unknown) => {
        if (!(isBasinError(error) && error.kind === "not_found")) throw error;
      });
    for (const table of Object.values(entry?.versions.tables ?? {})) {
      for (const version of table.versions) {
        if (version.pipelineId !== null) {
          await gone(() => seams.pipelines.deletePipeline(version.pipelineId as string));
          deleted.push(version.pipelineId);
        }
        if (version.sinkId !== null) {
          await gone(() => seams.pipelines.deleteSink(version.sinkId as string));
          deleted.push(version.sinkId);
          if (entry !== undefined)
            await seams.deleteToken(names.sinkToken(sinkName(entry.prefix, table.namespace, version)));
        }
      }
      // A stable-stream table's versions share one stream, deleted once, after every pipeline reading it.
      for (const streamId of new Set(table.versions.map((version) => version.streamId))) {
        if (streamId === null) continue;
        await gone(() => seams.pipelines.deleteStream(streamId));
        deleted.push(streamId);
      }
    }
    await seams.deleteToken(names.maintenanceToken);
    return {
      lock: withoutLockEntry(options.lock, env, lakehouse),
      report: { lakehouse, bucket: entry?.bucket ?? null, deleted },
    };
  }, "sync");
}
