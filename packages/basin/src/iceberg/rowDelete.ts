// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { fetchDeleteMaps } from "icebird/src/fetch.js";
import { icebergManifests, splitManifestEntries } from "icebird/src/manifest.js";
import { readDataFile } from "icebird/src/read.js";
import { uuid4 } from "icebird/src/utils.js";
import { writeCarriedManifest, writeDataManifest } from "icebird/src/write/manifest.js";
import { writeParquet } from "icebird/src/write/parquet.js";
import { normalizeDayPartition } from "icebird/src/write/partition.js";
import {
  buildPartitionSummaries,
  buildSnapshotUpdate,
  currentSnapshot,
  loadPriorManifests,
} from "icebird/src/write/snapshot.js";
import { checkWriteFormat, newSnapshotId, resolveParquetCodec } from "icebird/src/write/stage.js";
import { computeColumnStats } from "icebird/src/write/stats.js";
import { BasinError } from "../error";
import { dayInRange, partitionDay, type RowFilter, rowMatches } from "./filter";
import { type IcebergTableMetadata, ingestDayField } from "./metadata";
import type { IcebergStorage } from "./storage";

/** A snapshot staged to commit: its files are written, and its updates and requirements are ready. */
export type StagedSnapshot = Awaited<ReturnType<typeof buildSnapshotUpdate>>;
type Manifest = Awaited<ReturnType<typeof loadPriorManifests>>[number];
type ManifestEntry = Awaited<ReturnType<typeof icebergManifests>>[number]["entries"][number];
type DataFile = ManifestEntry["data_file"];
type Spec = IcebergTableMetadata["partition-specs"][number];
type Schema = IcebergTableMetadata["schemas"][number];

/** What a row delete removed. */
export interface RowDeleteCounts {
  /** Rows removed. */
  readonly deletedRows: number;
  /** Data files dropped whole: every row in them matched, or their ingest day did. */
  readonly deletedFiles: number;
  /** Data files rewritten without their matching rows, copy-on-write. */
  readonly rewrittenFiles: number;
}

/** A staged row delete and what it removes. */
export interface StagedRowDelete {
  readonly staged: StagedSnapshot;
  readonly counts: RowDeleteCounts;
}

/** How {@link stageRowDelete} is called. */
export interface RowDeleteOptions {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  readonly filter: RowFilter;
  /** The clock the snapshot's timestamp is read from. */
  readonly now?: () => Date;
}

interface Rewrite {
  readonly entry: ManifestEntry;
  readonly survivors: Record<string, unknown>[];
}

/**
 * Stage a copy-on-write row delete against a table's current snapshot.
 *
 * A data file whose every live row matches is dropped whole, and so is every file in an ingest day the
 * filter's bound takes when the filter names no column. A file holding some matching rows is rewritten
 * without them. The result commits as a `delete` snapshot, or an `overwrite` when a file was rewritten,
 * with the removed files as DELETED entries, so snapshot expiration finds them. No merge-on-read delete
 * file is written. Returns `undefined` when no row matches.
 */
export async function stageRowDelete(options: RowDeleteOptions): Promise<StagedRowDelete | undefined> {
  const { metadata, storage, filter } = options;
  if (metadata["format-version"] !== 2) {
    throw new BasinError(
      "refused",
      `Row deletes write Iceberg format 2, and this table is format ${metadata["format-version"]}.`,
    );
  }
  const columns = Object.keys(filter.equals);
  if (columns.length === 0 && filter.ingestBefore === undefined) {
    throw new BasinError("refused", "A row delete names a column or an ingest bound. Neither would drop the table.");
  }
  if (currentSnapshot(metadata) === undefined) return undefined;
  const schema = metadata.schemas.find((candidate) => candidate["schema-id"] === metadata["current-schema-id"]);
  if (schema === undefined) throw new BasinError("invalid_response", "The table's current schema is missing.");
  if (columns.some((column) => !schema.fields.some((field) => field.name === column))) return undefined;

  const priorManifests = await loadPriorManifests(metadata, storage);
  const listed = await icebergManifests({ metadata, resolver: storage });
  const entriesByPath = new Map(listed.map((manifest) => [manifest.url, manifest.entries]));
  const { positionDeletesMap, equalityDeleteGroups } = await fetchDeleteMaps(
    splitManifestEntries(listed).deleteEntries,
    storage,
  );

  const victims = new Set<ManifestEntry>();
  const rewrites: Rewrite[] = [];
  let deletedRows = 0;
  for (const manifest of priorManifests.filter((candidate) => candidate.content === 0)) {
    for (const entry of live(entriesByPath.get(manifest.manifest_path))) {
      const specId = entry.partition_spec_id ?? manifest.partition_spec_id;
      if (filter.ingestBefore !== undefined) {
        const field = ingestDayField(metadata, specId);
        if (field === undefined) {
          throw new BasinError(
            "refused",
            `Partition spec ${specId} is not day(__ingest_ts), so an ingest bound cannot drop its files.`,
          );
        }
        if (!dayInRange(partitionDay(entry.data_file.partition[field]), filter)) continue;
      }
      if (columns.length === 0) {
        victims.add(entry);
        deletedRows += Number(entry.data_file.record_count);
        continue;
      }
      const rows = await readRows(entry, schema, metadata, storage, positionDeletesMap, equalityDeleteGroups);
      const survivors = rows.filter((row) => !rowMatches(row, filter));
      if (survivors.length === rows.length) continue;
      deletedRows += rows.length - survivors.length;
      if (survivors.length === 0) victims.add(entry);
      else rewrites.push({ entry, survivors });
    }
  }
  if (victims.size === 0 && rewrites.length === 0) return undefined;

  const staged = await stageSnapshot({
    metadata,
    storage,
    schema,
    priorManifests,
    entriesByPath,
    victims,
    rewrites,
    timestampMs: (options.now?.() ?? new Date()).getTime(),
    deletedRows,
  });
  return { staged, counts: { deletedRows, deletedFiles: victims.size, rewrittenFiles: rewrites.length } };
}

function live(entries: readonly ManifestEntry[] | undefined): ManifestEntry[] {
  return (entries ?? []).filter((entry) => entry.status !== 2 && entry.data_file.content === 0);
}

async function readRows(
  entry: ManifestEntry,
  schema: Schema,
  metadata: IcebergTableMetadata,
  storage: IcebergStorage,
  positionDeletesMap: Awaited<ReturnType<typeof fetchDeleteMaps>>["positionDeletesMap"],
  equalityDeleteGroups: Awaited<ReturnType<typeof fetchDeleteMaps>>["equalityDeleteGroups"],
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for await (const batch of readDataFile({
    dataEntry: entry,
    fileRowStart: 0,
    fileRowEnd: Number(entry.data_file.record_count),
    schema,
    metadata,
    resolver: storage,
    rowLineage: false,
    positionDeletesMap,
    equalityDeleteGroups,
  })) {
    rows.push(...batch);
  }
  return rows;
}

function specOf(metadata: IcebergTableMetadata, specId: number): Spec {
  const spec = metadata["partition-specs"].find((candidate) => candidate["spec-id"] === specId);
  if (spec === undefined) throw new BasinError("invalid_response", `Partition spec ${specId} is missing.`);
  return spec;
}

interface SnapshotParts {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  readonly schema: Schema;
  readonly priorManifests: Manifest[];
  readonly entriesByPath: Map<string, ManifestEntry[]>;
  readonly victims: ReadonlySet<ManifestEntry>;
  readonly rewrites: readonly Rewrite[];
  readonly timestampMs: number;
  readonly deletedRows: number;
}

async function stageSnapshot(parts: SnapshotParts): Promise<StagedSnapshot> {
  const { metadata, storage, schema, victims, rewrites } = parts;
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
  const removed = new Set<ManifestEntry>([...victims, ...rewrites.map((rewrite) => rewrite.entry)]);

  const added = new Map<number, DataFile[]>();
  for (const { entry, survivors } of rewrites) {
    const specId = entry.partition_spec_id ?? metadata["default-spec-id"];
    const path = `${metadata.location}/data/${uuid4()}.parquet`;
    const writer = writerFor(path);
    await writeParquet({ writer, schema, records: survivors, codec });
    writtenFiles.push(path);
    const stats = computeColumnStats(survivors, schema);
    const file: DataFile = {
      content: 0,
      file_path: path,
      file_format: "parquet",
      partition: normalizeDayPartition(entry.data_file.partition, specOf(metadata, specId)),
      record_count: BigInt(survivors.length),
      file_size_in_bytes: BigInt(writer.offset),
      value_counts: stats.value_counts,
      null_value_counts: stats.null_value_counts,
      nan_value_counts: stats.nan_value_counts,
      lower_bounds: stats.lower_bounds,
      upper_bounds: stats.upper_bounds,
      sort_order_id: entry.data_file.sort_order_id ?? 0,
    };
    added.set(specId, [...(added.get(specId) ?? []), file]);
  }

  const newManifests: Manifest[] = [];
  const skipPriorManifestPaths = new Set<string>();
  let index = 0;
  for (const manifest of parts.priorManifests.filter((candidate) => candidate.content === 0)) {
    const entries = live(parts.entriesByPath.get(manifest.manifest_path));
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
  const partitions = new Set([...removed].map((entry) => JSON.stringify(entry.data_file.partition, jsonSafe)));
  return buildSnapshotUpdate({
    tableUrl: metadata.location,
    metadata,
    resolver: storage,
    snapshotId,
    sequenceNumber,
    manifestUuid,
    timestampMs: parts.timestampMs,
    formatVersion: 2,
    newManifests,
    summary: {
      operation: addedFiles.length > 0 ? "overwrite" : "delete",
      "added-data-files": String(addedFiles.length),
      "deleted-data-files": String(removed.size),
      "added-records": String(addedRecords),
      "deleted-records": String(removedRecords),
      "changed-partition-count": String(partitions.size),
    },
    writtenFiles,
    priorManifests: parts.priorManifests,
    skipPriorManifestPaths,
    mergeManifests: false,
  });
}

/**
 * The codec a rewritten file is written with: the table's own when icebird can write it, Snappy when it
 * cannot, such as zstd. Each Parquet file names its own codec, so a table may hold both.
 */
export function writeCodec(property: string | undefined): ReturnType<typeof resolveParquetCodec> {
  try {
    return resolveParquetCodec(property);
  } catch {
    return "SNAPPY";
  }
}

function jsonSafe(_: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}
