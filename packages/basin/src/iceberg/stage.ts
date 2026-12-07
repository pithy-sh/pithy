// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { fetchDeleteMaps } from "icebird/src/fetch.js";
import { icebergManifests, splitManifestEntries } from "icebird/src/manifest.js";
import { readDataFile } from "icebird/src/read.js";
import { uuid4 } from "icebird/src/utils.js";
import { writeCarriedManifest, writeDataManifest } from "icebird/src/write/manifest.js";
import { writeParquet } from "icebird/src/write/parquet.js";
import {
  buildPartitionSummaries,
  buildSnapshotUpdate,
  currentSnapshot,
  loadPriorManifests,
} from "icebird/src/write/snapshot.js";
import { checkWriteFormat, newSnapshotId, resolveParquetCodec } from "icebird/src/write/stage.js";
import { computeColumnStats } from "icebird/src/write/stats.js";
import { BasinError } from "../error";
import type { IcebergTableMetadata } from "./metadata";
import type { IcebergStorage } from "./storage";

/** A snapshot staged to commit: its files are written, and its updates and requirements are ready. */
export type StagedSnapshot = Awaited<ReturnType<typeof buildSnapshotUpdate>>;
type Manifest = Awaited<ReturnType<typeof loadPriorManifests>>[number];
/** One entry of a data manifest: a data file, and whether it is live in the snapshot. */
export type ManifestEntry = Awaited<ReturnType<typeof icebergManifests>>[number]["entries"][number];
type DataFile = ManifestEntry["data_file"];
type DeleteMaps = Awaited<ReturnType<typeof fetchDeleteMaps>>;
/** One partition spec of a table. */
export type Spec = IcebergTableMetadata["partition-specs"][number];
/** One schema of a table. */
export type Schema = IcebergTableMetadata["schemas"][number];

/** A table's current snapshot, read to be rewritten: its manifests, its data entries and its deletes. */
export interface ScannedTable {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  /** The schema rows are read and written with. */
  readonly schema: Schema;
  readonly priorManifests: Manifest[];
  readonly entriesByPath: Map<string, ManifestEntry[]>;
  readonly deletes: DeleteMaps;
}

/** A data file to write: rows of one partition, under one spec. */
export interface FileWrite {
  readonly specId: number;
  readonly partition: Record<string, unknown>;
  readonly records: readonly Record<string, unknown>[];
  readonly sortOrderId: number;
}

/** What a staged snapshot changes: the data files it removes, the files it writes, and the operation it commits as. */
export interface SnapshotChange {
  readonly removed: ReadonlySet<ManifestEntry>;
  readonly writes: readonly FileWrite[];
  readonly operation: "append" | "delete" | "overwrite";
  readonly timestampMs: number;
  /** More summary properties for the snapshot, beside the operation and its counts. */
  readonly summary?: Readonly<Record<string, string>>;
}

/** The table's current schema, or `invalid_response` when its metadata names one it does not hold. */
export function currentSchema(metadata: IcebergTableMetadata): Schema {
  const schema = metadata.schemas.find((candidate) => candidate["schema-id"] === metadata["current-schema-id"]);
  if (schema === undefined) throw new BasinError("invalid_response", "The table's current schema is missing.");
  return schema;
}

/** Refuse a table this writer cannot commit to: anything but Iceberg format 2. */
export function checkFormat(metadata: IcebergTableMetadata, what: string): void {
  if (metadata["format-version"] !== 2) {
    throw new BasinError(
      "refused",
      `${what} write Iceberg format 2, and this table is format ${metadata["format-version"]}.`,
    );
  }
}

/**
 * Read every manifest of the table's current snapshot, with the delete files that apply to its rows. A
 * table with no snapshot yet scans as empty.
 */
export async function scanTable(metadata: IcebergTableMetadata, storage: IcebergStorage): Promise<ScannedTable> {
  const schema = currentSchema(metadata);
  if (currentSnapshot(metadata) === undefined) {
    const deletes: DeleteMaps = { positionDeletesMap: new Map(), equalityDeleteGroups: [] };
    return { metadata, storage, schema, priorManifests: [], entriesByPath: new Map(), deletes };
  }
  const priorManifests = await loadPriorManifests(metadata, storage);
  const listed = await icebergManifests({ metadata, resolver: storage });
  const entriesByPath = new Map(listed.map((manifest) => [manifest.url, manifest.entries]));
  const deletes = await fetchDeleteMaps(splitManifestEntries(listed).deleteEntries, storage);
  return { metadata, storage, schema, priorManifests, entriesByPath, deletes };
}

/** The live data entries of a manifest: neither deleted nor a delete file. */
export function live(entries: readonly ManifestEntry[] | undefined): ManifestEntry[] {
  return (entries ?? []).filter((entry) => entry.status !== 2 && entry.data_file.content === 0);
}

/** Every live data entry of the scanned snapshot, with the spec its partition values follow. */
export function liveEntries(scan: ScannedTable): { entry: ManifestEntry; specId: number }[] {
  return scan.priorManifests
    .filter((manifest) => manifest.content === 0)
    .flatMap((manifest) =>
      live(scan.entriesByPath.get(manifest.manifest_path)).map((entry) => ({
        entry,
        specId: entry.partition_spec_id ?? manifest.partition_spec_id,
      })),
    );
}

/** Every live row of one data file, its delete files applied, keyed by column. */
export async function readRows(scan: ScannedTable, entry: ManifestEntry): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for await (const batch of readDataFile({
    dataEntry: entry,
    fileRowStart: 0,
    fileRowEnd: Number(entry.data_file.record_count),
    schema: scan.schema,
    metadata: scan.metadata,
    resolver: scan.storage,
    rowLineage: false,
    positionDeletesMap: scan.deletes.positionDeletesMap,
    equalityDeleteGroups: scan.deletes.equalityDeleteGroups,
  })) {
    rows.push(...batch);
  }
  return rows;
}

/** A spec of the table by id, or `invalid_response` when the metadata lacks it. */
export function specOf(metadata: IcebergTableMetadata, specId: number): Spec {
  const spec = metadata["partition-specs"].find((candidate) => candidate["spec-id"] === specId);
  if (spec === undefined) throw new BasinError("invalid_response", `Partition spec ${specId} is missing.`);
  return spec;
}

/**
 * The codec a file is written with: the table's own when icebird can write it, Snappy when it cannot,
 * such as zstd. Each Parquet file names its own codec, so a table may hold both.
 */
export function writeCodec(property: string | undefined): ReturnType<typeof resolveParquetCodec> {
  try {
    return resolveParquetCodec(property);
  } catch {
    return "SNAPPY";
  }
}

/** A partition tuple's key: a bigint as its digits, and a day decoded as a date as its day number, as a writer gives it. */
function partitionKey(partition: Record<string, unknown>): string {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(partition).map(([name, value]) => [
        name,
        typeof value === "bigint"
          ? value.toString()
          : value instanceof Date
            ? Math.floor(value.getTime() / 86_400_000)
            : value,
      ]),
    ),
  );
}

/**
 * Stage one copy-on-write snapshot against the scanned one: write each new data file, carry every
 * manifest that held a removed file forward with that file marked DELETED, so snapshot expiration finds
 * it, and add one data manifest per spec for the new files. The snapshot asserts the one it was built on.
 */
export async function stageSnapshot(scan: ScannedTable, change: SnapshotChange): Promise<StagedSnapshot> {
  const { metadata, storage, schema } = scan;
  const { removed } = change;
  const writerFor = (path: string) => {
    const writer = storage.writer?.(path);
    if (writer === undefined) throw new BasinError("refused", "The table's storage cannot write.");
    return writer;
  };
  checkWriteFormat(metadata.properties?.["write.format.default"]);
  const codec = writeCodec(metadata.properties?.["write.parquet.compression-codec"]);
  const snapshotId = newSnapshotId(metadata);
  const sequenceNumber = BigInt(metadata["last-sequence-number"] ?? 0) + 1n;
  const manifestUuid = uuid4();
  const writtenFiles: string[] = [];

  const added = new Map<number, DataFile[]>();
  for (const write of change.writes) {
    if (write.records.length === 0) continue;
    const path = `${metadata.location}/data/${uuid4()}.parquet`;
    const writer = writerFor(path);
    const records = [...write.records];
    await writeParquet({ writer, schema, records, codec });
    writtenFiles.push(path);
    const stats = computeColumnStats(records, schema);
    const file: DataFile = {
      content: 0,
      file_path: path,
      file_format: "parquet",
      partition: write.partition,
      record_count: BigInt(records.length),
      file_size_in_bytes: BigInt(writer.offset),
      value_counts: stats.value_counts,
      null_value_counts: stats.null_value_counts,
      nan_value_counts: stats.nan_value_counts,
      lower_bounds: stats.lower_bounds,
      upper_bounds: stats.upper_bounds,
      sort_order_id: write.sortOrderId,
    };
    added.set(write.specId, [...(added.get(write.specId) ?? []), file]);
  }

  const newManifests: Manifest[] = [];
  const skipPriorManifestPaths = new Set<string>();
  let index = 0;
  for (const manifest of scan.priorManifests.filter((candidate) => candidate.content === 0)) {
    const entries = live(scan.entriesByPath.get(manifest.manifest_path));
    if (!entries.some((entry) => removed.has(entry))) continue;
    skipPriorManifestPaths.add(manifest.manifest_path);
    const spec = specOf(metadata, manifest.partition_spec_id);
    const carried = entries.map((entry) =>
      removed.has(entry) ? { ...entry, status: 2 as const, snapshot_id: snapshotId } : { ...entry, status: 0 as const },
    );
    const path = `${metadata.location}/metadata/${manifestUuid}-d${index}.avro`;
    index += 1;
    const writer = writerFor(path);
    await writeCarriedManifest({ writer, schema, partitionSpec: spec, snapshotId, entries: carried, content: 0 });
    writtenFiles.push(path);
    const existing = carried.filter((entry) => entry.status === 0);
    const gone = carried.filter((entry) => entry.status === 2);
    const rows = (list: readonly ManifestEntry[]) =>
      list.reduce((sum, entry) => sum + BigInt(entry.data_file.record_count), 0n);
    newManifests.push({
      manifest_path: path,
      manifest_length: BigInt(writer.offset),
      partition_spec_id: spec["spec-id"],
      content: 0,
      sequence_number: sequenceNumber,
      min_sequence_number: carried.reduce(
        (min, entry) =>
          entry.sequence_number !== undefined && entry.sequence_number < min ? entry.sequence_number : min,
        sequenceNumber,
      ),
      added_snapshot_id: snapshotId,
      added_files_count: 0,
      existing_files_count: existing.length,
      deleted_files_count: gone.length,
      added_rows_count: 0n,
      existing_rows_count: rows(existing),
      deleted_rows_count: rows(gone),
      partitions: manifest.partitions ?? [],
    });
  }

  for (const [specId, files] of added) {
    const spec = specOf(metadata, specId);
    const path = `${metadata.location}/metadata/${manifestUuid}-a${specId}.avro`;
    const writer = writerFor(path);
    await writeDataManifest({ writer, schema, partitionSpec: spec, snapshotId, dataFiles: files });
    writtenFiles.push(path);
    newManifests.push({
      manifest_path: path,
      manifest_length: BigInt(writer.offset),
      partition_spec_id: specId,
      content: 0,
      sequence_number: sequenceNumber,
      min_sequence_number: sequenceNumber,
      added_snapshot_id: snapshotId,
      added_files_count: files.length,
      existing_files_count: 0,
      deleted_files_count: 0,
      added_rows_count: files.reduce((sum, file) => sum + file.record_count, 0n),
      existing_rows_count: 0n,
      deleted_rows_count: 0n,
      partitions: buildPartitionSummaries(
        files.map((file) => file.partition),
        schema,
        spec,
      ),
    });
  }

  const addedFiles = [...added.values()].flat();
  const removedRecords = [...removed].reduce((sum, entry) => sum + BigInt(entry.data_file.record_count), 0n);
  const addedRecords = addedFiles.reduce((sum, file) => sum + file.record_count, 0n);
  const partitions = new Set(
    [...[...removed].map((entry) => entry.data_file.partition), ...addedFiles.map((file) => file.partition)].map(
      partitionKey,
    ),
  );
  return buildSnapshotUpdate({
    tableUrl: metadata.location,
    metadata,
    resolver: storage,
    snapshotId,
    sequenceNumber,
    manifestUuid,
    timestampMs: change.timestampMs,
    formatVersion: 2,
    newManifests,
    summary: {
      operation: change.operation,
      "added-data-files": String(addedFiles.length),
      "deleted-data-files": String(removed.size),
      "added-records": String(addedRecords),
      "deleted-records": String(removedRecords),
      "changed-partition-count": String(partitions.size),
      ...change.summary,
    },
    writtenFiles,
    priorManifests: scan.priorManifests,
    skipPriorManifestPaths,
    mergeManifests: false,
  });
}
