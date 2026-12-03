// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import { BACKFILL_COLUMN, INGEST_COLUMN, MARKER_COLUMN } from "../table/naming";
import { type BackfillScope, epochDay, partitionDay } from "./filter";
import { type IcebergTableMetadata, ingestDayField } from "./metadata";
import { additions } from "./overwrite";
import { rewriteOf } from "./rowDelete";
import {
  checkFormat,
  currentSchema,
  type FileWrite,
  liveEntries,
  type ManifestEntry,
  readRows,
  type StagedSnapshot,
  scanTable,
  specOf,
  stageSnapshot,
} from "./stage";
import type { IcebergStorage } from "./storage";
import { icebergRecord, icebergValue } from "./values";

/** What one day of a backfill replaced and wrote. */
export interface BackfillCounts {
  /** Rows of that day whose key a written row carries, now gone. Always 0 for an append. */
  readonly replacedRows: number;
  /** Rows written. */
  readonly writtenRows: number;
  /** Data files dropped whole: every row in them carried a written key. */
  readonly deletedFiles: number;
  /** Data files written again without the rows a written key replaced. */
  readonly rewrittenFiles: number;
}

/** A staged day of a backfill and what it changes. */
export interface StagedBackfill {
  readonly staged: StagedSnapshot;
  readonly counts: BackfillCounts;
}

/** How {@link stageBackfill} is called. */
export interface BackfillStageOptions {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  readonly scope: BackfillScope;
  /** The rows to write, keyed by column, as a stream takes them. Each one's time must be inside the scope's day. */
  readonly records: readonly Readonly<Record<string, unknown>>[];
  /** The clock the snapshot's timestamp is read from. */
  readonly now?: () => Date;
}

/** A value as a key compares it: a whole number and a bigint alike, a moment by its milliseconds. */
function keyPart(value: unknown): unknown {
  if (typeof value === "bigint") return `${value}`;
  if (typeof value === "number" && Number.isSafeInteger(value)) return `${value}`;
  if (value instanceof Date) return { at: value.getTime() };
  return value;
}

/** A row's key, as one string: the key columns' values in order. */
export function keyOf(row: Readonly<Record<string, unknown>>, key: readonly string[]): string {
  return JSON.stringify(key.map((column) => keyPart(row[column])));
}

/** A value as an order compares it: a moment by its milliseconds. `undefined` for none, which ranks lowest. */
function rank(value: unknown): number | bigint | string | undefined {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "string") return value;
  return undefined;
}

function compare(a: unknown, b: unknown): number {
  const left = rank(a);
  const right = rank(b);
  if (left === undefined || right === undefined) return left === right ? 0 : left === undefined ? -1 : 1;
  return left < right ? -1 : left > right ? 1 : 0;
}

/** Whether a read of a latest-wins table keeps `held` over `given`: a higher order, then a later `__ingest_ts`. */
function readKeeps(held: Readonly<Record<string, unknown>>, given: Readonly<Record<string, unknown>>, order: string) {
  const byOrder = compare(held[order], given[order]);
  return byOrder > 0 || (byOrder === 0 && compare(held[INGEST_COLUMN], given[INGEST_COLUMN]) > 0);
}

/** Whether a row is a stable-stream cutover's marker row, which no backfill ever replaces. */
function isMarker(row: Readonly<Record<string, unknown>>): boolean {
  return row[MARKER_COLUMN] !== null && row[MARKER_COLUMN] !== undefined;
}

/**
 * Stage one day of a backfill into a table a sink writes, partitioned `day(__ingest_ts)`: one snapshot that
 * adds the given rows with each one's `__ingest_ts` set to its own time, so it lands in that day's
 * partition, where a read bounded on the time column finds it.
 *
 * With a key, every row already in that day's data files whose key a given row carries is replaced, copy-on-write:
 * a file whose every row goes is dropped whole, and one holding some is written again without them. With an order, a
 * latest-wins table's, a given row is written only when a read would keep it over every copy of its key already in
 * the day; otherwise those copies stay and it is not written. Files of other days, the live sink's among them, are
 * never read. Without a key the rows are appended and nothing is read. Returns `undefined` when there is nothing to
 * write.
 *
 * On a stable-stream version, one carrying {@link MARKER_COLUMN}, every written row carries {@link BACKFILL_COLUMN}
 * `true`, so a read takes it whatever its ingest time, and the cutover's marker row is never replaced.
 */
export async function stageBackfill(options: BackfillStageOptions): Promise<StagedBackfill | undefined> {
  const { metadata, storage, scope } = options;
  checkFormat(metadata, "Backfills");
  if (
    !(scope.from.getTime() < scope.to.getTime()) ||
    epochDay(scope.from) !== epochDay(new Date(scope.to.getTime() - 1))
  ) {
    throw new BasinError("refused", "A backfill commits one UTC day at a time.");
  }
  const schema = currentSchema(metadata);
  const spec = specOf(metadata, metadata["default-spec-id"]);
  if (spec.fields.length !== 1 || ingestDayField(metadata, spec["spec-id"]) === undefined) {
    throw new BasinError(
      "refused",
      `A backfill writes into ingest days, and this table is not partitioned day(${INGEST_COLUMN}) as a sink partitions it.`,
    );
  }
  const timeField = schema.fields.find((field) => field.name === scope.timeColumn);
  for (const column of [scope.timeColumn, ...(scope.key ?? []), ...(scope.order === undefined ? [] : [scope.order])]) {
    if (!schema.fields.some((field) => field.name === column))
      throw new BasinError("refused", `The table has no column ${column} to backfill by.`);
  }

  // A stable-stream version carries the marker column, and beside it the column that says a backfill wrote a row.
  const stable = schema.fields.some((field) => field.name === MARKER_COLUMN);
  if (stable && !schema.fields.some((field) => field.name === BACKFILL_COLUMN)) {
    throw new BasinError(
      "refused",
      `The table has ${MARKER_COLUMN} but no ${BACKFILL_COLUMN}, so a read past its cutover could not see backfilled rows. Sync the table to mint a version that has it.`,
    );
  }

  const given = options.records.map((record, index) => {
    const at = icebergValue(timeField?.type, record[scope.timeColumn], scope.timeColumn);
    if (!(at instanceof Date) || at.getTime() < scope.from.getTime() || at.getTime() >= scope.to.getTime()) {
      throw new BasinError(
        "invalid_row",
        `Row ${index} is outside the day ${scope.from.toISOString().slice(0, 10)} it is backfilled into. Nothing was written.`,
      );
    }
    return icebergRecord(schema, stable ? { ...record, [BACKFILL_COLUMN]: true } : record, at);
  });
  if (given.length === 0) return undefined;

  const scan = await scanTable(metadata, storage);
  const victims = new Set<ManifestEntry>();
  const rewrites: FileWrite[] = [];
  let replacedRows = 0;
  let records = given;
  const key = scope.key;
  if (key !== undefined) {
    const day = epochDay(scope.from);
    const files: { entry: ManifestEntry; specId: number; rows: Record<string, unknown>[] }[] = [];
    for (const { entry, specId } of liveEntries(scan)) {
      const field = ingestDayField(metadata, specId);
      if (field === undefined) {
        throw new BasinError("refused", `Partition spec ${specId} is not day(${INGEST_COLUMN}).`);
      }
      const partition = partitionDay(entry.data_file.partition[field]);
      if (partition !== undefined && partition !== day) continue;
      files.push({ entry, specId, rows: await readRows(scan, entry) });
    }
    const order = scope.order;
    if (order !== undefined) {
      const held = new Map<string, Record<string, unknown>[]>();
      for (const { rows } of files) {
        for (const row of rows) {
          if (isMarker(row)) continue;
          const id = keyOf(row, key);
          held.set(id, [...(held.get(id) ?? []), row]);
        }
      }
      records = given.filter(
        (record) => !(held.get(keyOf(record, key)) ?? []).some((row) => readKeeps(row, record, order)),
      );
    }
    const keys = new Set(records.map((record) => keyOf(record, key)));
    for (const { entry, specId, rows } of files) {
      const survivors = rows.filter((row) => !keys.has(keyOf(row, key)) || isMarker(row));
      if (survivors.length === rows.length) continue;
      replacedRows += rows.length - survivors.length;
      victims.add(entry);
      if (survivors.length > 0) rewrites.push(rewriteOf(metadata, entry, specId, survivors));
    }
    if (records.length === 0) return undefined;
  }

  const staged = await stageSnapshot(scan, {
    removed: victims,
    writes: [...rewrites, ...additions(schema, spec, records)],
    operation: victims.size > 0 ? "overwrite" : "append",
    timestampMs: (options.now?.() ?? new Date()).getTime(),
  });
  return {
    staged,
    counts: {
      replacedRows,
      writtenRows: records.length,
      deletedFiles: victims.size - rewrites.length,
      rewrittenFiles: rewrites.length,
    },
  };
}
