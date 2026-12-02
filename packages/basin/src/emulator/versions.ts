// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import type { Table } from "../table/define";
import { type TableVersion, type VersionManifest, versionHash, versionTableName } from "../versions/manifest";

/** How {@link localVersions} is called. */
export interface LocalVersionOptions {
  /** The bucket the emulator stands in for. Stream ids are derived from it, so two buckets never share one. */
  readonly bucket: string;
  /** The emulator's origin, which every live stream ingests at. */
  readonly origin: string;
  /** Whether a version's table exists, which it does once rows have landed in it. */
  readonly exists: (namespace: string, table: string) => Promise<boolean>;
  readonly now: () => Date;
}

/** Where a live stream's rows land. */
export interface LocalStream {
  /** The logical table's camelCase name. */
  readonly table: string;
  readonly namespace: string;
  readonly tableName: string;
  readonly fields: readonly StreamField[];
}

async function localId(kind: string, bucket: string, namespace: string, table: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${kind}:${bucket}:${namespace}.${table}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

/** A live stream's ingest endpoint at an emulator's origin. */
export function ingestEndpoint(origin: string, streamId: string): string {
  return `${origin}/ingest/${streamId}`;
}

function retired(version: TableVersion): TableVersion {
  return { ...version, streamName: null, streamId: null, endpoint: null, sinkId: null, pipelineId: null };
}

/**
 * The version manifest `sync()` would return, for the emulator.
 *
 * Versions follow `sync()`'s rules: a schema's hash names its table, a change mints a new version and
 * retires the one it supersedes, keeping that table for reads, a superseded version whose table never
 * received a row is dropped, and a reverted schema moves its version to newest. A live version's stream,
 * sink and pipeline ids are derived from the bucket and the table, so the same tables give the same
 * manifest every time. A derived table's version has no stream, sink or pipeline, as on Basin.
 */
export async function localVersions(
  tables: readonly Table[],
  previous: VersionManifest,
  options: LocalVersionOptions,
): Promise<VersionManifest> {
  const manifest: VersionManifest = structuredClone(previous);
  const names = new Set<string>();
  for (const table of tables) {
    if (names.has(table.name)) throw new BasinError("invalid_table", `Two tables are both named ${table.name}.`);
    names.add(table.name);
  }

  for (const table of tables) {
    const entry = manifest.tables[table.name];
    if (entry !== undefined && entry.namespace !== table.namespace) {
      throw new BasinError(
        "refused",
        `${table.name} moved from namespace ${entry.namespace} to ${table.namespace}. A table cannot move.`,
      );
    }
    const hash = await versionHash(table);
    const tableName = versionTableName(table.tableName, hash);
    const id = (kind: string) => localId(kind, options.bucket, table.namespace, tableName);
    const streamId = await id("stream");
    const earlier = entry?.versions.find((version) => version.schemaHash === hash);
    const base = `${table.namespace}_${tableName}`;
    const createdAt = earlier?.createdAt ?? options.now().toISOString();
    const live: TableVersion = table.derived
      ? {
          schemaHash: hash,
          tableName,
          fields: [...table.fields],
          streamName: null,
          streamId: null,
          endpoint: null,
          sinkId: null,
          pipelineId: null,
          createdAt,
        }
      : {
          schemaHash: hash,
          tableName,
          fields: [...table.fields],
          streamName: `${base}_stream`,
          streamId,
          endpoint: ingestEndpoint(options.origin, streamId),
          sinkId: await id("sink"),
          pipelineId: await id("pipeline"),
          createdAt,
        };
    const older = (entry?.versions ?? []).filter((version) => version.schemaHash !== hash);
    const kept: TableVersion[] = [];
    for (const version of older) {
      if (version.streamId !== null && !(await options.exists(table.namespace, version.tableName))) continue;
      kept.push(retired(version));
    }
    manifest.tables[table.name] = { namespace: table.namespace, versions: [...kept, live] };
  }
  return manifest;
}

/** The manifest with every live stream pointed at `origin`. A retired version has no stream to point. */
export function withEndpoints(manifest: VersionManifest, origin: string): VersionManifest {
  return {
    ...manifest,
    tables: Object.fromEntries(
      Object.entries(manifest.tables).map(([name, entry]) => [
        name,
        {
          ...entry,
          versions: entry.versions.map((version) =>
            version.streamId === null ? version : { ...version, endpoint: ingestEndpoint(origin, version.streamId) },
          ),
        },
      ]),
    ),
  };
}

/** Every live stream in a manifest, by id. */
export function liveStreams(manifest: VersionManifest): Map<string, LocalStream> {
  const streams = new Map<string, LocalStream>();
  for (const [table, entry] of Object.entries(manifest.tables)) {
    for (const version of entry.versions) {
      if (version.streamId === null) continue;
      streams.set(version.streamId, {
        table,
        namespace: entry.namespace,
        tableName: version.tableName,
        fields: version.fields,
      });
    }
  }
  return streams;
}

/** Every column some version of some table requires, the columns `createBasin` declares non-nullable. */
export function requiredColumns(manifest: VersionManifest): string[] {
  const names = new Set<string>();
  for (const entry of Object.values(manifest.tables)) {
    for (const version of entry.versions) {
      for (const field of version.fields) if (field.required) names.add(field.name);
    }
  }
  return [...names];
}
