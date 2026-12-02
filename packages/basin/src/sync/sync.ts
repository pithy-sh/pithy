// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  type CatalogClient,
  createCatalogClient,
  type MaintenanceConfig,
  partitioningProblem,
} from "../catalog/client";
import { BasinError } from "../error";
import { derivedTableSpec } from "../iceberg/schema";
import {
  createPipelinesClient,
  type Pipeline,
  type PipelinesClient,
  type RollingPolicy,
  type Sink,
  type Stream,
} from "../pipelines/client";
import type { Fetch } from "../rest/http";
import type { Table, TableMaintenance } from "../table/define";
import {
  EMPTY_MANIFEST,
  HASH_LENGTH,
  type TableVersion,
  type VersionManifest,
  versionHash,
  versionTableName,
} from "../versions/manifest";

/** One thing `sync()` did, or would have to do. */
export interface SyncAction {
  readonly table: string;
  readonly action:
    | "create-stream"
    | "create-sink"
    | "create-pipeline"
    | "create-table"
    | "mint-version"
    | "restore-version"
    | "retire-pipeline"
    | "retire-sink"
    | "retire-stream"
    | "drop-empty-version"
    | "set-maintenance"
    | "maintenance-waits-for-table";
  /** The resource or table it acted on. */
  readonly name: string;
}

/** What `sync()` returns: the new manifest, and every action it took. An unchanged run takes none. */
export interface SyncResult {
  readonly versions: VersionManifest;
  readonly actions: readonly SyncAction[];
}

/** How `sync()` is called. */
export interface SyncOptions {
  readonly tables: readonly Table[];
  /** The manifest the last sync returned. Omit it on the first. */
  readonly versions?: VersionManifest;
  readonly accountId: string;
  /** The bucket holding the catalog. Basin Catalog must be enabled on it. */
  readonly bucket: string;
  /** A token with Basin Pipelines Edit and Basin Catalog Edit. */
  readonly token: string;
  /** The token each sink writes the catalog with. Defaults to `token`. */
  readonly catalogToken?: string;
  /**
   * Starts the name of every stream, sink and pipeline, which share one account-wide namespace. Use one
   * per app and environment, such as `shop_prod`. Lowercase letters, digits and underscores.
   */
  readonly prefix: string;
  /**
   * Whether a superseded version's stream, pipeline and sink are deleted once the new one is live.
   * Default true. An account holds 20 of each. Pass false while writers still send to the old stream,
   * then sync again once they have moved: rows sent to a deleted stream are lost.
   */
  readonly retire?: boolean;
  readonly rollingPolicy?: RollingPolicy;
  readonly fetch?: Fetch;
  /** Injected clients, for tests and for another endpoint. */
  readonly pipelines?: PipelinesClient;
  readonly catalog?: CatalogClient;
  readonly now?: () => Date;
}

const PREFIX = /^[a-z][a-z0-9_]*$/;

/** The stream, sink and pipeline names of one version. */
export function resourceNames(
  prefix: string,
  table: Table,
  hash: string,
): { stream: string; sink: string; pipeline: string } {
  if (!PREFIX.test(prefix))
    throw new BasinError("refused", `The prefix "${prefix}" must be lowercase letters, digits and underscores.`);
  const base = `${prefix.replace(/_+$/, "")}_${table.namespace}_${table.tableName}__${hash.slice(0, HASH_LENGTH)}`;
  return { stream: `${base}_stream`, sink: `${base}_sink`, pipeline: `${base}_pipeline` };
}

/** The table maintenance the API takes, from what a table declares. */
export function maintenanceConfig(maintenance: TableMaintenance): MaintenanceConfig {
  return {
    ...(maintenance.compaction === undefined
      ? {}
      : { compaction: { state: "enabled", target_size_mb: String(maintenance.compaction.targetSizeMb) } }),
    ...(maintenance.snapshotExpiration === undefined
      ? {}
      : {
          snapshot_expiration: {
            state: "enabled",
            max_snapshot_age: maintenance.snapshotExpiration.maxSnapshotAge,
            min_snapshots_to_keep: maintenance.snapshotExpiration.minSnapshotsToKeep,
          },
        }),
  };
}

/** Whether the current settings already hold everything the desired ones set. */
export function maintenanceMatches(current: MaintenanceConfig, desired: MaintenanceConfig): boolean {
  const compaction = desired.compaction;
  if (
    compaction !== undefined &&
    (current.compaction?.state !== compaction.state || current.compaction.target_size_mb !== compaction.target_size_mb)
  )
    return false;
  const expiry = desired.snapshot_expiration;
  if (
    expiry !== undefined &&
    (current.snapshot_expiration?.state !== expiry.state ||
      current.snapshot_expiration.max_snapshot_age !== expiry.max_snapshot_age ||
      current.snapshot_expiration.min_snapshots_to_keep !== expiry.min_snapshots_to_keep)
  ) {
    return false;
  }
  return true;
}

interface Remote {
  streams: Stream[];
  sinks: Sink[];
  pipelines: Pipeline[];
}

/**
 * Bring Basin in line with the tables, and return the version manifest.
 *
 * For each table it hashes the stream schema. When the newest version already has that hash, it checks
 * the version's write path exists and creates nothing. Otherwise it mints a version: a stream, a
 * `basin-catalog` sink and a pipeline, the sink creating the `<table>__<hash>` table with the first rows,
 * partitioned `day(__ingest_ts)`, which no sink lets anyone change. It then retires the superseded
 * version's write path while its table stays readable, and drops a superseded version whose table never
 * received a row. Resources are found by name before any is created, so a run cut short is finished by
 * the next. A change to maintenance alone updates settings and mints no version. A table whose partition
 * spec was changed is refused, since Basin SQL refuses every query on it.
 *
 * A schema reverted to one an older version still holds moves that version to newest, so the manifest
 * never lists one table twice. A stream table's restored version takes back its write path when it was
 * never retired, and is refused when it was retired with rows, since no sink writes an existing table.
 *
 * A derived table gets no stream, sink or pipeline. Its version's table is created at once through Basin
 * Catalog, partitioned `day(<time column>)`, and its manifest entry has no write path to name: only
 * `materialize()` writes it.
 */
export async function sync(options: SyncOptions): Promise<SyncResult> {
  const fetch = options.fetch === undefined ? {} : { fetch: options.fetch };
  const pipelines =
    options.pipelines ?? createPipelinesClient({ accountId: options.accountId, token: options.token, ...fetch });
  const catalog =
    options.catalog ??
    createCatalogClient({ accountId: options.accountId, bucket: options.bucket, token: options.token, ...fetch });
  const now = options.now ?? (() => new Date());
  const actions: SyncAction[] = [];
  const manifest: VersionManifest = structuredClone(options.versions ?? EMPTY_MANIFEST);

  const names = new Set<string>();
  for (const table of options.tables) {
    if (names.has(table.name)) throw new BasinError("invalid_table", `Two tables are both named ${table.name}.`);
    names.add(table.name);
  }

  let remote: Remote | undefined;
  const loadRemote = async (): Promise<Remote> => {
    remote ??= {
      streams: await pipelines.listStreams(),
      sinks: await pipelines.listSinks(),
      pipelines: await pipelines.listPipelines(),
    };
    return remote;
  };

  let catalogExpiry: boolean | undefined;
  const catalogExpiryEnabled = async () => {
    catalogExpiry ??= (await catalog.get()).maintenance_config?.snapshot_expiration?.state === "enabled";
    return catalogExpiry;
  };

  for (const table of options.tables) {
    const hash = await versionHash(table);
    const tableName = versionTableName(table.tableName, hash);
    const resource = resourceNames(options.prefix, table, hash);
    const entry = manifest.tables[table.name];
    if (entry !== undefined && entry.namespace !== table.namespace) {
      throw new BasinError(
        "refused",
        `${table.name} moved from namespace ${entry.namespace} to ${table.namespace}. A table cannot move.`,
      );
    }
    const newest = entry?.versions.at(-1);
    const current = newest?.schemaHash === hash ? newest : undefined;
    const earlier = current === undefined ? entry?.versions.find((version) => version.schemaHash === hash) : undefined;
    const others = (entry?.versions ?? []).filter((version) => version.schemaHash !== hash);

    if (table.derived) {
      if (!(await catalog.tableExists(table.namespace, tableName))) {
        await catalog.createNamespace(table.namespace);
        await catalog.createTable(table.namespace, tableName, derivedTableSpec(table));
        actions.push({ table: table.name, action: "create-table", name: tableName });
      }
      if (current === undefined) {
        const minted: TableVersion = {
          schemaHash: hash,
          tableName,
          fields: [...table.fields],
          streamName: null,
          streamId: null,
          endpoint: null,
          sinkId: null,
          pipelineId: null,
          createdAt: earlier?.createdAt ?? now().toISOString(),
        };
        manifest.tables[table.name] = { namespace: table.namespace, versions: [...others, minted] };
        actions.push({
          table: table.name,
          action: earlier === undefined ? "mint-version" : "restore-version",
          name: tableName,
        });
      }
    } else if (
      current === undefined ||
      current.streamId === null ||
      current.sinkId === null ||
      current.pipelineId === null
    ) {
      const found = await loadRemote();
      let sink = found.sinks.find((candidate) => candidate.name === resource.sink);
      if (sink === undefined && (await catalog.tableExists(table.namespace, tableName))) {
        throw new BasinError(
          "refused",
          `${table.namespace}.${tableName} exists but its sink is gone, and a sink cannot write to an existing table. Change the schema to mint a new version.`,
        );
      }
      let stream = found.streams.find((candidate) => candidate.name === resource.stream);
      if (stream === undefined) {
        stream = await pipelines.createStream(resource.stream, table.fields);
        found.streams.push(stream);
        actions.push({ table: table.name, action: "create-stream", name: resource.stream });
      }
      if (sink === undefined) {
        sink = await pipelines.createSink({
          name: resource.sink,
          bucket: options.bucket,
          namespace: table.namespace,
          table: tableName,
          catalogToken: options.catalogToken ?? options.token,
          ...(options.rollingPolicy === undefined ? {} : { rollingPolicy: options.rollingPolicy }),
        });
        found.sinks.push(sink);
        actions.push({ table: table.name, action: "create-sink", name: resource.sink });
      }
      let pipeline = found.pipelines.find((candidate) => candidate.name === resource.pipeline);
      if (pipeline === undefined) {
        pipeline = await pipelines.createPipeline(resource.pipeline, resource.stream, resource.sink);
        found.pipelines.push(pipeline);
        actions.push({ table: table.name, action: "create-pipeline", name: resource.pipeline });
      }

      const live: TableVersion = {
        schemaHash: hash,
        tableName,
        fields: [...table.fields],
        streamName: stream.name,
        streamId: stream.id,
        endpoint: stream.endpoint ?? `https://${stream.id}.ingest.cloudflare.com`,
        sinkId: sink.id,
        pipelineId: pipeline.id,
        createdAt: (current ?? earlier)?.createdAt ?? now().toISOString(),
      };
      if (current === undefined) {
        manifest.tables[table.name] = { namespace: table.namespace, versions: [...others, live] };
        actions.push({
          table: table.name,
          action: earlier === undefined ? "mint-version" : "restore-version",
          name: tableName,
        });
      } else {
        manifest.tables[table.name] = {
          namespace: table.namespace,
          versions: [...(entry?.versions.slice(0, -1) ?? []), live],
        };
      }
    }

    const versions = manifest.tables[table.name]?.versions ?? [];
    if (options.retire !== false) {
      const kept: TableVersion[] = [];
      for (const version of versions) {
        if (version.schemaHash === hash) {
          kept.push(version);
          continue;
        }
        if (version.pipelineId !== null) {
          await pipelines.deletePipeline(version.pipelineId);
          actions.push({ table: table.name, action: "retire-pipeline", name: version.tableName });
        }
        if (version.sinkId !== null) {
          await pipelines.deleteSink(version.sinkId);
          actions.push({ table: table.name, action: "retire-sink", name: version.tableName });
        }
        if (version.streamId !== null) {
          await pipelines.deleteStream(version.streamId);
          actions.push({ table: table.name, action: "retire-stream", name: version.tableName });
        }
        const retired = {
          ...version,
          streamName: null,
          streamId: null,
          endpoint: null,
          sinkId: null,
          pipelineId: null,
        };
        if (version.streamId !== null && !(await catalog.tableExists(table.namespace, version.tableName))) {
          actions.push({ table: table.name, action: "drop-empty-version", name: version.tableName });
          continue;
        }
        kept.push(retired);
      }
      manifest.tables[table.name] = { namespace: table.namespace, versions: kept };
    }

    const metadata = await catalog.loadTable(table.namespace, tableName).catch((error: unknown) => {
      if (error instanceof BasinError && error.kind === "not_found") return undefined;
      throw error;
    });
    if (metadata !== undefined) {
      const problem = partitioningProblem(metadata, table.derived ? table.timeColumn : undefined);
      if (problem !== undefined) throw new BasinError("refused", `${table.namespace}.${tableName} ${problem}`);
    }

    if (table.maintenance !== undefined) {
      const desired = maintenanceConfig(table.maintenance);
      if (metadata === undefined) {
        actions.push({ table: table.name, action: "maintenance-waits-for-table", name: tableName });
      } else if (!maintenanceMatches(await catalog.getTableMaintenance(table.namespace, tableName), desired)) {
        if (desired.snapshot_expiration !== undefined && !(await catalogExpiryEnabled())) {
          throw new BasinError(
            "refused",
            `${table.name} sets snapshot expiration, which needs it on for the whole catalog first. Enable it on ${options.bucket}, then sync again.`,
          );
        }
        await catalog.setTableMaintenance(table.namespace, tableName, desired);
        actions.push({ table: table.name, action: "set-maintenance", name: tableName });
      }
    }
  }

  return { versions: manifest, actions };
}
