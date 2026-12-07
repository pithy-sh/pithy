// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  type Catalog,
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
import { stablePipelineSql } from "../pipelines/stableSql";
import type { Fetch } from "../rest/http";
import type { Table, TableMaintenance } from "../table/define";
import { MARKER_COLUMN } from "../table/naming";
import {
  EMPTY_MANIFEST,
  HASH_LENGTH,
  manifestHash,
  type TableVersion,
  type VersionManifest,
  versionHash,
  versionTableName,
} from "../versions/manifest";
import {
  awaitMarker,
  type CutoverProbe,
  createCutoverProbe,
  DEFAULT_CUTOVER_INTERVAL,
  DEFAULT_CUTOVER_TIMEOUT,
} from "./cutover";
import { assertShape } from "./shape";
import { verifySinkToken } from "./sinkToken";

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
    | "maintenance-waits-for-table"
    | "send-marker"
    | "cutover"
    | "delete-pipeline"
    | "delete-sink"
    | "repair-version";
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
  /**
   * A token with Pipelines Write and Workers R2 Data Catalog Write. A stable-stream table's new version also sends a
   * marker row with it, and its cutover reads the marker back, so it needs Pipelines Send, Workers R2 SQL Read and
   * Workers R2 Storage Read too, and Workers R2 Storage Write while the sinks write with it.
   */
  readonly token: string;
  /**
   * The token each sink writes the catalog with. Defaults to `token`. A sink keeps it for life, so it must be an API
   * token that never expires. While `verifySinkToken` is on, an OAuth login is refused.
   */
  readonly catalogToken?: string;
  /**
   * Whether the sink token is verified active, with no expiry, before the first sink is created. Default true, unless
   * `pipelines` is injected: an injected client may give each sink a token of its own. A repair verifies it whatever
   * the client, unless this is false, since it deletes a write path before it creates the next.
   */
  readonly verifySinkToken?: boolean;
  /**
   * Tables, by name, whose newest version gets a new pipeline and sink, made with the current sink token. Each is
   * refused, before anything is deleted for any of them, when it names no table in `tables`, a derived table, a table
   * with no version, a schema that changed since its newest version, or a version whose table exists, since a sink
   * cannot write to an existing table. A version whose table exists while neither recorded id is live, and a sink and
   * pipeline stand under its names, is a repair cut short: their ids are recorded, and nothing is deleted or made. The
   * manifest entry keeps its name, hash, stream and `createdAt`.
   */
  readonly repair?: readonly string[];
  /**
   * Starts the name of every stream, sink and pipeline, which share one account-wide namespace. Use one
   * per app and environment, such as `shop_prod`. Lowercase letters, digits and underscores.
   */
  readonly prefix: string;
  /**
   * Whether a superseded version's stream, pipeline and sink are deleted once the new one is live.
   * Default true. An account holds 20 of each. Pass false while writers still send to the old stream,
   * then sync again once they have moved: rows sent to a deleted stream are lost. A stable stream is never
   * deleted: false keeps the superseded pipeline and sink, after the cutover.
   */
  readonly retire?: boolean;
  readonly rollingPolicy?: RollingPolicy;
  readonly fetch?: Fetch;
  /** Injected clients, for tests and for another endpoint. */
  readonly pipelines?: PipelinesClient;
  readonly catalog?: CatalogClient;
  readonly now?: () => Date;
  /**
   * Sends a stable-stream version's marker row, and sees a cutover's land. Default: HTTP ingest and Basin SQL, with
   * `token`.
   */
  readonly cutover?: CutoverProbe;
  /** How long a cutover waits for its marker row before the sync fails, in ms. Default ten minutes. */
  readonly cutoverTimeoutMs?: number;
  /** How often a cutover looks for its marker row, in ms. Default fifteen seconds. */
  readonly cutoverIntervalMs?: number;
  /** Waits between looks. Tests pass one that advances their clock. */
  readonly sleep?: (ms: number) => Promise<void>;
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

/**
 * The one stream a stable-stream table keeps for life: `<prefix>_<namespace>_<table>_stream`, with no version hash, so
 * every version finds the same stream and a Worker's binding to it never changes.
 */
export function stableStreamName(prefix: string, table: Table): string {
  if (!PREFIX.test(prefix))
    throw new BasinError("refused", `The prefix "${prefix}" must be lowercase letters, digits and underscores.`);
  return `${prefix.replace(/_+$/, "")}_${table.namespace}_${table.tableName}_stream`;
}

/** A union table's variants as its pipeline guards them, recorded on the version so a later one is held to them. */
function variantsOf(table: Table): TableVersion["variants"] {
  const discriminator = table.discriminator;
  if (discriminator === undefined) return undefined;
  return {
    column: discriminator.column,
    required: Object.fromEntries(discriminator.variants.map((variant) => [variant.value, [...variant.required]])),
  };
}

const timer = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** The table maintenance the API takes, from what a table declares. */
export function maintenanceConfig(maintenance: TableMaintenance): MaintenanceConfig {
  return {
    ...(maintenance.compaction === undefined
      ? {}
      : { compaction: { state: "enabled", target_size_mb: String(maintenance.compaction.targetSizeMb) } }),
    ...(maintenance.snapshotExpiration === undefined
      ? {}
      : maintenance.snapshotExpiration === false
        ? { snapshot_expiration: { state: "disabled" } }
        : {
            snapshot_expiration: {
              state: "enabled",
              max_snapshot_age: maintenance.snapshotExpiration.maxSnapshotAge,
              min_snapshots_to_keep: maintenance.snapshotExpiration.minSnapshotsToKeep,
            },
          }),
  };
}

/** Whether the current settings already hold everything the desired ones set. Expiration turned off matches on state. */
export function maintenanceMatches(current: MaintenanceConfig, desired: MaintenanceConfig): boolean {
  const compaction = desired.compaction;
  if (
    compaction !== undefined &&
    (current.compaction?.state !== compaction.state || current.compaction.target_size_mb !== compaction.target_size_mb)
  )
    return false;
  const expiry = desired.snapshot_expiration;
  if (expiry === undefined) return true;
  if (current.snapshot_expiration?.state !== expiry.state) return false;
  return (
    expiry.state === "disabled" ||
    (current.snapshot_expiration.max_snapshot_age === expiry.max_snapshot_age &&
      current.snapshot_expiration.min_snapshots_to_keep === expiry.min_snapshots_to_keep)
  );
}

function setsExpiration(table: Table): boolean {
  const expiry = table.maintenance?.snapshotExpiration;
  return expiry !== undefined && expiry !== false;
}

/** Whether a table's maintenance runs only once the catalog is set up for it: compaction, or expiration turned on. */
function needsCatalogMaintenance(table: Table): boolean {
  return table.maintenance?.compaction !== undefined || setsExpiration(table);
}

function listed(names: readonly string[]): string {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * Why the catalog cannot run the maintenance the tables set, or `undefined` when it can. Compaction and snapshot
 * expiration both need the catalog's maintenance credential, and a table's expiration needs the catalog's on.
 */
export function catalogMaintenanceProblem(
  tables: readonly Table[],
  catalog: Catalog,
  where: { readonly accountId: string; readonly bucket: string },
): string | undefined {
  const maintained = tables.filter(needsCatalogMaintenance).map((table) => table.name);
  const expiring = tables.filter(setsExpiration).map((table) => table.name);
  const problems: string[] = [];
  if (maintained.length > 0 && catalog.credential_status !== "present") {
    problems.push(
      `The catalog on ${where.bucket} holds no maintenance credential, and ${listed(maintained)} ${maintained.length === 1 ? "needs" : "need"} it for compaction and snapshot expiration. Neither runs without it, whatever the table reports.`,
    );
  }
  if (expiring.length > 0 && catalog.maintenance_config?.snapshot_expiration?.state !== "enabled") {
    problems.push(
      `${listed(expiring)} ${expiring.length === 1 ? "sets" : "set"} snapshot expiration, which needs it on for the whole catalog first.`,
    );
  }
  if (problems.length === 0) return undefined;
  const api = `/accounts/${where.accountId}/r2-catalog/${where.bucket}`;
  return [
    ...problems,
    `Store the credential with storeCredential() (POST ${api}/credential), an API token that does not expire, since the catalog keeps the one it stores.`,
    `Turn catalog maintenance on with setCatalogMaintenance() (POST ${api}/maintenance-configs).`,
    "Then sync again.",
  ].join(" ");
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
 * spec was changed is refused, since Basin SQL refuses every query on it. Before it creates anything, a table that sets
 * compaction or snapshot expiration is refused while the catalog cannot run it: {@link catalogMaintenanceProblem}.
 *
 * A schema reverted to one an older version still holds moves that version to newest, so the manifest
 * never lists one table twice. A stream table's restored version takes back its write path when it was
 * never retired, and is refused when it was retired with rows, since no sink writes an existing table.
 *
 * A stable-stream table, the default, keeps one schema-less stream for life, `<prefix>_<namespace>_<table>_stream`.
 * Each version gets its own sink and a pipeline whose SQL is generated from its fields, both behind that stream. On a
 * schema change it refuses a version that adds a required field or makes one required, since writers on the earlier
 * shape keep sending through the stream. Once the new pipeline and sink exist it sends one marker row through the
 * stream. A version with no live one before it does not wait for the marker: its sink commits it, and that commit
 * creates the version's table, so a backfill into a quiet table needs no live row. Otherwise it retires the old pair
 * only once the marker has landed in both tables, recording the new pipeline's creation time as the version's cutover,
 * which reads split the two versions on. A marker that has not landed within `cutoverTimeoutMs` fails the sync, naming
 * the pipeline and its status, with both pipelines kept. A table whose newest version has a typed stream of its own
 * keeps it until its schema next changes, which moves it onto a stable stream.
 *
 * `repair` names tables whose newest version, its table not yet created, gets a new pipeline and sink. Every name is
 * checked, then the sink token, before any pipeline or sink is deleted. Each repaired table's pipeline and sink are
 * deleted in its turn among `tables`, just before they are created again. A repair cut short after its new sink
 * created the table is finished by recording the ids of the sink and pipeline it finds under the version's names.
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

  if (options.tables.some(needsCatalogMaintenance)) {
    const problem = catalogMaintenanceProblem(options.tables, await catalog.get(), options);
    if (problem !== undefined) throw new BasinError("refused", problem);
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

  let sinkTokenVerified: Promise<void> | undefined;
  const verifySink = (repairing = false) => {
    if (!(options.verifySinkToken ?? (repairing || options.pipelines === undefined))) return;
    sinkTokenVerified ??= verifySinkToken({
      accountId: options.accountId,
      token: options.catalogToken ?? options.token,
      ...fetch,
    });
    return sinkTokenVerified;
  };

  let probe: CutoverProbe | undefined;
  const cutoverProbe = () => {
    probe ??=
      options.cutover ??
      createCutoverProbe({ accountId: options.accountId, bucket: options.bucket, token: options.token, ...fetch });
    return probe;
  };

  /**
   * Give a stable-stream table's version its write path: the table's one schema-less stream, found or created, and a
   * sink and pipeline of its own behind it, the pipeline's SQL generated from the version's fields. When an earlier
   * version is still live, a marker row is sent through the stream and the version is returned only once the marker
   * has landed in both tables, so retiring the earlier one cannot lose a row. On the same stream, the version records
   * the new pipeline's creation time as its cutover. A version minted with no live one before it gets a marker row
   * too, sent and not waited for, so its sink commits and creates its table.
   */
  const mintStable = async (input: {
    readonly table: Table;
    readonly tableName: string;
    readonly resource: { sink: string; pipeline: string };
    readonly previous: TableVersion | undefined;
    readonly createdAt: string;
    /**
     * Whether a marker row is sent for a version with no live one before it: this run mints it, or repairs it, rather
     * than finishing the write path of one the manifest holds.
     */
    readonly mint: boolean;
  }): Promise<TableVersion> => {
    const { table, tableName, resource, previous } = input;
    if (previous !== undefined) assertShape(previous, table);
    const found = await loadRemote();
    let sink = found.sinks.find((candidate) => candidate.name === resource.sink);
    if (sink === undefined && (await catalog.tableExists(table.namespace, tableName))) {
      throw new BasinError(
        "refused",
        `${table.namespace}.${tableName} exists but its sink is gone, and a sink cannot write to an existing table. Change the schema to mint a new version.`,
      );
    }
    if (sink === undefined) await verifySink();
    const streamName = stableStreamName(options.prefix, table);
    let stream = found.streams.find((candidate) => candidate.name === streamName);
    if (stream === undefined) {
      stream = await pipelines.createStream(streamName);
      found.streams.push(stream);
      actions.push({ table: table.name, action: "create-stream", name: streamName });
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
    const variants = variantsOf(table);
    let pipeline = found.pipelines.find((candidate) => candidate.name === resource.pipeline);
    if (pipeline === undefined) {
      const sql = stablePipelineSql({ stream: streamName, sink: resource.sink, fields: table.fields, variants });
      pipeline = await pipelines.createPipeline(resource.pipeline, streamName, resource.sink, sql);
      found.pipelines.push(pipeline);
      actions.push({ table: table.name, action: "create-pipeline", name: resource.pipeline });
    }
    const endpoint = stream.endpoint ?? `https://${stream.id}.ingest.cloudflare.com`;
    const sharesStream =
      previous?.stream === "stable" && previous.streamId === stream.id && previous.pipelineId !== null;
    let cutoverAt: string | null = null;
    if (previous !== undefined && previous.pipelineId !== null) {
      const marker = `${tableName}:${crypto.randomUUID()}`;
      await cutoverProbe().send(endpoint, { [MARKER_COLUMN]: marker });
      const timeoutMs = options.cutoverTimeoutMs ?? DEFAULT_CUTOVER_TIMEOUT;
      const left = await awaitMarker({
        probe: cutoverProbe(),
        namespace: table.namespace,
        tables: sharesStream ? [previous.tableName, tableName] : [tableName],
        marker,
        timeoutMs,
        intervalMs: options.cutoverIntervalMs ?? DEFAULT_CUTOVER_INTERVAL,
        sleep: options.sleep ?? timer,
        now: () => now().getTime(),
      });
      if (left.length > 0) {
        const listed = await pipelines.listPipelines();
        const status = (id: string | null) => listed.find((candidate) => candidate.id === id)?.status ?? "missing";
        const named = left.map((missing) =>
          missing === tableName
            ? `${resource.pipeline} (${status(pipeline.id)})`
            : `${resourceNames(options.prefix, table, previous.schemaHash).pipeline} (${status(previous.pipelineId)})`,
        );
        throw new BasinError(
          "refused",
          `${table.name}: the cutover marker did not land in ${left.join(" or ")} within ${Math.round(timeoutMs / 1000)} seconds. Pipeline ${named.join(", pipeline ")}. Both pipelines are kept running. Fix the pipeline, then sync again.`,
        );
      }
      if (sharesStream) cutoverAt = pipeline.created_at ?? now().toISOString();
      actions.push({ table: table.name, action: "cutover", name: tableName });
    } else if (input.mint) {
      await cutoverProbe().send(endpoint, { [MARKER_COLUMN]: `${tableName}:${crypto.randomUUID()}` });
      actions.push({ table: table.name, action: "send-marker", name: tableName });
    }
    return {
      schemaHash: await versionHash(table),
      tableName,
      fields: [...table.fields],
      streamName: stream.name,
      streamId: stream.id,
      endpoint,
      sinkId: sink.id,
      pipelineId: pipeline.id,
      createdAt: input.createdAt,
      stream: "stable",
      cutoverAt,
      ...(variants === undefined ? {} : { variants }),
    };
  };

  for (const table of options.tables) {
    const entry = manifest.tables[table.name];
    if (entry !== undefined && entry.namespace !== table.namespace)
      throw new BasinError(
        "refused",
        `${table.name} moved from namespace ${entry.namespace} to ${table.namespace}. A table cannot move.`,
      );
  }

  const repairing = new Set(options.repair ?? []);
  const repairs: {
    table: Table;
    version: TableVersion;
    resource: ReturnType<typeof resourceNames>;
    /** Whether a repair cut short already built the write path, and only its ids are recorded. */
    adopt: boolean;
  }[] = [];
  for (const name of repairing) {
    const table = options.tables.find((candidate) => candidate.name === name);
    if (table === undefined) throw new BasinError("refused", `Cannot repair ${name}: ${name} matches no table.`);
    if (table.derived)
      throw new BasinError("refused", `Cannot repair ${name}: ${name} is derived, and has no sink or pipeline.`);
    const entry = manifest.tables[name];
    const version = entry?.versions.at(-1);
    if (entry === undefined || version === undefined || version.streamId === null)
      throw new BasinError(
        "refused",
        `Cannot repair ${name}: ${name} has no version with a write path. Sync it first.`,
      );
    if ((await manifestHash(table, version)) !== version.schemaHash)
      throw new BasinError(
        "refused",
        `Cannot repair ${name}: its schema changed since ${version.tableName}. Sync without repair to mint a new version.`,
      );
    const resource = resourceNames(options.prefix, table, version.schemaHash);
    let adopt = false;
    if (await catalog.tableExists(table.namespace, version.tableName)) {
      const found = await loadRemote();
      const recordedLive =
        found.sinks.some((sink) => sink.id === version.sinkId) ||
        found.pipelines.some((pipeline) => pipeline.id === version.pipelineId);
      const builtByRepair =
        found.sinks.some((sink) => sink.name === resource.sink) &&
        found.pipelines.some((pipeline) => pipeline.name === resource.pipeline);
      if (recordedLive || !builtByRepair)
        throw new BasinError(
          "refused",
          `Cannot repair ${name}: ${table.namespace}.${version.tableName} exists, and a sink cannot write to an existing table. A schema change mints a new version.`,
        );
      adopt = true;
    }
    repairs.push({ table, version, resource, adopt });
  }
  if (repairs.length > 0) await verifySink(true);

  /**
   * Delete a repaired version's pipeline and sink, found by id or by name, just before the main loop recreates them.
   * An adopted repair deletes nothing: the main loop finds its sink and pipeline by name and records their ids.
   */
  const clearRepair = async ({ table, version, resource, adopt }: (typeof repairs)[number]) => {
    const found = await loadRemote();
    for (const pipeline of found.pipelines.filter(
      (candidate) => !adopt && (candidate.id === version.pipelineId || candidate.name === resource.pipeline),
    )) {
      await pipelines.deletePipeline(pipeline.id);
      found.pipelines = found.pipelines.filter((candidate) => candidate.id !== pipeline.id);
      actions.push({ table: table.name, action: "delete-pipeline", name: pipeline.name });
    }
    for (const sink of found.sinks.filter(
      (candidate) => !adopt && (candidate.id === version.sinkId || candidate.name === resource.sink),
    )) {
      await pipelines.deleteSink(sink.id);
      found.sinks = found.sinks.filter((candidate) => candidate.id !== sink.id);
      actions.push({ table: table.name, action: "delete-sink", name: sink.name });
    }
    const entry = manifest.tables[table.name];
    if (entry !== undefined)
      manifest.tables[table.name] = {
        ...entry,
        versions: [...entry.versions.slice(0, -1), { ...version, sinkId: null, pipelineId: null }],
      };
  };

  for (const table of options.tables) {
    const repair = repairs.find((candidate) => candidate.table === table);
    if (repair !== undefined) await clearRepair(repair);
    const entry = manifest.tables[table.name];
    const hash = await manifestHash(table, entry?.versions.at(-1));
    const tableName = versionTableName(table.tableName, hash);
    const resource = resourceNames(options.prefix, table, hash);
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
    } else if ((current ?? earlier)?.stream === "stable" && current === undefined) {
      throw new BasinError(
        "refused",
        `${table.name}'s schema matches an earlier version, ${tableName}. Reads split a stable-stream table's versions on each cutover, so a version cannot take writes again. Change the schema to mint a new version.`,
      );
    } else if (
      (current === undefined ? earlier === undefined && table.stream === "stable" : current.stream === "stable") &&
      (current === undefined || current.sinkId === null || current.pipelineId === null)
    ) {
      const live = await mintStable({
        table,
        tableName,
        resource,
        previous: current === undefined ? entry?.versions.at(-1) : undefined,
        createdAt: current?.createdAt ?? now().toISOString(),
        mint: current === undefined || (repair !== undefined && !repair.adopt),
      });
      const kept = (entry?.versions ?? []).filter((version) => version.schemaHash !== hash);
      manifest.tables[table.name] = { namespace: table.namespace, versions: [...kept, live] };
      if (current === undefined) actions.push({ table: table.name, action: "mint-version", name: tableName });
      else if (repairing.has(table.name))
        actions.push({ table: table.name, action: "repair-version", name: tableName });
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
      if (sink === undefined) await verifySink();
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
        if (repairing.has(table.name)) actions.push({ table: table.name, action: "repair-version", name: tableName });
      }
    }

    const versions = manifest.tables[table.name]?.versions ?? [];
    const newestStream = versions.find((version) => version.schemaHash === hash)?.streamId ?? null;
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
        if (version.streamId !== null && version.streamId !== newestStream) {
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
      const held = (manifest.tables[table.name]?.versions ?? []).map((version) => version.tableName);
      const names = [...held.filter((name) => name !== tableName), tableName];
      for (const name of names) {
        const found =
          name === tableName
            ? metadata
            : await catalog.loadTable(table.namespace, name).catch((error: unknown) => {
                if (error instanceof BasinError && error.kind === "not_found") return undefined;
                throw error;
              });
        if (found === undefined) {
          actions.push({ table: table.name, action: "maintenance-waits-for-table", name });
        } else if (!maintenanceMatches(await catalog.getTableMaintenance(table.namespace, name), desired)) {
          await catalog.setTableMaintenance(table.namespace, name, desired);
          actions.push({ table: table.name, action: "set-maintenance", name });
        }
      }
    }
  }

  return { versions: manifest, actions };
}
