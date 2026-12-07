// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { currentSnapshot } from "icebird/src/write/snapshot.js";
import { BasinError } from "../error";
import { BACKFILL_COLUMN, INGEST_COLUMN, MARKER_COLUMN } from "../table/naming";
import { type BackfillScope, dayLabel, partitionDay, scopeDays } from "./filter";
import { type IcebergTableMetadata, ingestDayField } from "./metadata";
import { additions } from "./overwrite";
import { rewriteOf } from "./rowDelete";
import { BACKFILL_SUMMARY } from "./snapshot";
import {
  checkFormat,
  currentSchema,
  type FileWrite,
  liveEntries,
  type ManifestEntry,
  readRows,
  type ScannedTable,
  type StagedSnapshot,
  scanTable,
  specOf,
  stageSnapshot,
} from "./stage";
import type { IcebergStorage } from "./storage";
import { icebergRecord, icebergValue } from "./values";

/** What a backfill replaced and wrote, in all its days. */
export interface BackfillCounts {
  /** Rows of its days whose key a written row carries, now gone. Always 0 for an append. */
  readonly replacedRows: number;
  /** Rows written. */
  readonly writtenRows: number;
  /** Data files dropped whole: every row in them carried a written key. */
  readonly deletedFiles: number;
  /** Data files written again without the rows a written key replaced. */
  readonly rewrittenFiles: number;
}

/** One UTC day's share of a backfill that spans several, by the day of each written row. */
export interface BackfillDayCounts {
  /** The day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Rows the day's written keys replaced, on any day of the scope. */
  readonly replacedRows: number;
  /** Rows written into the day. */
  readonly writtenRows: number;
}

/** A staged backfill and what it changes. */
export interface StagedBackfill {
  readonly staged: StagedSnapshot;
  readonly counts: BackfillCounts;
  /** Each day with a written row, oldest first. Absent for a scope of one day, whose counts are that day's. */
  readonly days?: readonly BackfillDayCounts[];
}

/** How {@link stageBackfill} is called. */
export interface BackfillStageOptions {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  readonly scope: BackfillScope;
  /** The rows to write, keyed by column, as a stream takes them. Each one's time must be inside the scope. */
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

/** One live data file of the scope's days, and its rows. */
interface DayFile {
  readonly entry: ManifestEntry;
  readonly specId: number;
  readonly rows: readonly Record<string, unknown>[];
}

/** Every live data file in the scope's ingest days, with its rows. Files of other days are never read. */
async function dayFiles(metadata: IcebergTableMetadata, scan: ScannedTable, scope: BackfillScope): Promise<DayFile[]> {
  const { first, last } = scopeDays(scope);
  const files: DayFile[] = [];
  for (const { entry, specId } of liveEntries(scan)) {
    const field = ingestDayField(metadata, specId);
    if (field === undefined) {
      throw new BasinError("refused", `Partition spec ${specId} is not day(${INGEST_COLUMN}).`);
    }
    const partition = partitionDay(entry.data_file.partition[field]);
    if (partition !== undefined && (partition < first || partition > last)) continue;
    files.push({ entry, specId, rows: await readRows(scan, entry) });
  }
  return files;
}

/**
 * Stage one or more consecutive days of a backfill into a table a sink writes, partitioned `day(__ingest_ts)`: one
 * snapshot that adds the given rows with each one's `__ingest_ts` set to its own time, so it lands in that day's
 * partition, where a read bounded on the time column finds it.
 *
 * With a key, every row already in the scope's data files whose key a given row carries is replaced, copy-on-write:
 * a file whose every row goes is dropped whole, and one holding some is written again without them. With an order, a
 * latest-wins table's, a given row is written only when a read would keep it over every copy of its key already in
 * the scope; otherwise those copies stay and it is not written. Files of other days are never read. The scope's own
 * files are read whatever wrote them, so on today's ingest day a copy the live sink landed is replaced like any other.
 * Without a key the rows are appended and nothing is read. Returns `undefined` when there is nothing to write. A
 * scope of more than one day reports each day's share, by the day of each written row.
 *
 * On a stable-stream version, one carrying {@link MARKER_COLUMN}, every written row carries {@link BACKFILL_COLUMN}
 * `true`, so a read takes it whatever its ingest time, and the cutover's marker row is never replaced.
 */
export async function stageBackfill(options: BackfillStageOptions): Promise<StagedBackfill | undefined> {
  const { metadata, storage, scope } = options;
  checkFormat(metadata, "Backfills");
  const { first, last } = scopeDays(scope);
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
        `Row ${index} is outside the ${first === last ? "day" : "days"} ${first === last ? dayLabel(scope.from) : `${dayLabel(scope.from)} through ${dayLabel(new Date(scope.to.getTime() - 1))}`} it is backfilled into. Nothing was written.`,
      );
    }
    return icebergRecord(schema, stable ? { ...record, [BACKFILL_COLUMN]: true } : record, at);
  });
  if (given.length === 0) return undefined;

  const scan = await scanTable(metadata, storage);
  const victims = new Set<ManifestEntry>();
  const rewrites: FileWrite[] = [];
  let replacedRows = 0;
  const replacedByKey = new Map<string, number>();
  let records = given;
  const key = scope.key;
  if (key !== undefined) {
    const files = await dayFiles(metadata, scan, scope);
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
      if (first !== last) {
        for (const row of rows) {
          if (isMarker(row)) continue;
          const id = keyOf(row, key);
          if (keys.has(id)) replacedByKey.set(id, (replacedByKey.get(id) ?? 0) + 1);
        }
      }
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
    summary: { [BACKFILL_SUMMARY]: "true" },
  });
  const counts = {
    replacedRows,
    writtenRows: records.length,
    deletedFiles: victims.size - rewrites.length,
    rewrittenFiles: rewrites.length,
  };
  if (first === last) return { staged, counts };
  const days = new Map<string, { replacedRows: number; writtenRows: number }>();
  for (const record of records) {
    const day = dayLabel(record[INGEST_COLUMN] as Date);
    const id = key === undefined ? undefined : keyOf(record, key);
    const replaced = id === undefined ? 0 : (replacedByKey.get(id) ?? 0);
    if (id !== undefined) replacedByKey.delete(id);
    const share = days.get(day) ?? { replacedRows: 0, writtenRows: 0 };
    days.set(day, { replacedRows: share.replacedRows + replaced, writtenRows: share.writtenRows + 1 });
  }
  return { staged, counts, days: byDay(days) };
}

/** Per-day counts as a list, oldest first. */
function byDay<T>(days: ReadonlyMap<string, T>): ({ readonly day: string } & T)[] {
  return [...days.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([day, counts]) => ({ day, ...counts }));
}

/** What clearing an older version's days removed, or would remove on a dry run. */
export interface DayClearCounts {
  /** Rows of those days carrying a given row's key, now gone. */
  readonly clearedRows: number;
  /** The given rows, by index, whose key the day holds a copy of that a read keeps over them. That key's rows stay. */
  readonly outranked: readonly number[];
  /** Data files dropped whole: every row in them carried a given key. */
  readonly deletedFiles: number;
  /** Data files written again without the rows a given key named. */
  readonly rewrittenFiles: number;
}

/** One UTC day's share of a clear that spans several, by the day of each given row. */
export interface DayClearDayCounts {
  /** The day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Rows the day's given keys removed, on any day of the scope. */
  readonly clearedRows: number;
}

/** A staged clear, `undefined` on a dry run or when nothing goes, and what it removes. */
export interface StagedDayClear {
  readonly staged: StagedSnapshot | undefined;
  readonly counts: DayClearCounts;
  /** Each day whose given keys removed a row, oldest first. Absent for a scope of one day, whose counts are that day's. */
  readonly days?: readonly DayClearDayCounts[];
}

/** How {@link stageDayClear} is called. */
export interface DayClearOptions {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  /** The days and their key. Days are cleared by key, so a scope with none is refused. */
  readonly scope: BackfillScope;
  /** The rows a backfill wrote into a newer version, keyed by column, as a stream takes them. */
  readonly records: readonly Readonly<Record<string, unknown>>[];
  /** Count what would go, and stage nothing. */
  readonly dryRun?: boolean;
  /** The clock the snapshot's timestamp is read from. */
  readonly now?: () => Date;
}

/**
 * Stage the clear of one or more consecutive days of an older version, after a backfill wrote them into a newer one:
 * every row of those days carrying a given row's key goes, copy-on-write, and nothing is written, so a read across
 * versions holds one copy. A file whose every row goes is dropped whole, and one holding some is written again without
 * them. A scope of more than one day reports each day's share, by the day of each given row.
 *
 * Keys compare in this version's own column types. A version lacking a key column holds no copy of any key, since a
 * read gives that column `NULL` there, and a given value its column cannot hold matches no row. With an order, a
 * latest-wins table's, a key the day holds a copy of that a read keeps over the given row stays whole, and the given
 * row is named in `outranked`; a version lacking the order column ranks every copy lowest. Files of other days are
 * never read, and the cutover's marker row is never removed. The day's own files are read whatever wrote them, so on
 * today's ingest day a copy this version's sink landed before the cutover goes like any other.
 */
export async function stageDayClear(options: DayClearOptions): Promise<StagedDayClear> {
  const { metadata, storage, scope } = options;
  checkFormat(metadata, "Backfills");
  const { first, last } = scopeDays(scope);
  const key = scope.key;
  if (key === undefined)
    throw new BasinError("refused", "An older version's day is cleared by key, and none was given.");
  const none: StagedDayClear = {
    staged: undefined,
    counts: { clearedRows: 0, outranked: [], deletedFiles: 0, rewrittenFiles: 0 },
  };
  if (currentSnapshot(metadata) === undefined) return none;
  const schema = currentSchema(metadata);
  const fieldOf = (column: string) => schema.fields.find((field) => field.name === column);
  if (key.some((column) => fieldOf(column) === undefined)) return none;
  const order = scope.order === undefined ? undefined : fieldOf(scope.order);

  const given = options.records.map((record) => {
    try {
      const row: Record<string, unknown> = {
        [INGEST_COLUMN]: icebergValue("timestamp", record[scope.timeColumn], scope.timeColumn),
      };
      for (const column of key) row[column] = icebergValue(fieldOf(column)?.type, record[column], column);
      if (order !== undefined) row[order.name] = icebergValue(order.type, record[order.name], order.name);
      return row;
    } catch (error) {
      if (error instanceof BasinError && error.kind === "invalid_row") return undefined;
      throw error;
    }
  });

  const scan = await scanTable(metadata, storage);
  const files = await dayFiles(metadata, scan, scope);
  const held = new Map<string, Record<string, unknown>[]>();
  for (const { rows } of files) {
    for (const row of rows) {
      if (isMarker(row)) continue;
      const id = keyOf(row, key);
      held.set(id, [...(held.get(id) ?? []), row]);
    }
  }
  const outranked: number[] = [];
  const keys = new Map<string, string>();
  given.forEach((row, index) => {
    if (row === undefined) return;
    const id = keyOf(row, key);
    if (order !== undefined && (held.get(id) ?? []).some((copy) => readKeeps(copy, row, order.name))) {
      outranked.push(index);
    } else if (!keys.has(id)) keys.set(id, dayLabel(row[INGEST_COLUMN] as Date));
  });

  const victims = new Set<ManifestEntry>();
  const rewrites: FileWrite[] = [];
  let clearedRows = 0;
  const days = new Map<string, { clearedRows: number }>();
  for (const { entry, specId, rows } of files) {
    const survivors = rows.filter((row) => isMarker(row) || !keys.has(keyOf(row, key)));
    if (survivors.length === rows.length) continue;
    clearedRows += rows.length - survivors.length;
    for (const row of rows) {
      const day = isMarker(row) ? undefined : keys.get(keyOf(row, key));
      if (day !== undefined) days.set(day, { clearedRows: (days.get(day)?.clearedRows ?? 0) + 1 });
    }
    victims.add(entry);
    if (survivors.length > 0) rewrites.push(rewriteOf(metadata, entry, specId, survivors));
  }
  const counts = {
    clearedRows,
    outranked,
    deletedFiles: victims.size - rewrites.length,
    rewrittenFiles: rewrites.length,
  };
  const share = first === last ? {} : { days: byDay(days) };
  if (options.dryRun === true || victims.size === 0) return { staged: undefined, counts, ...share };
  const staged = await stageSnapshot(scan, {
    removed: victims,
    writes: rewrites,
    operation: rewrites.length > 0 ? "overwrite" : "delete",
    timestampMs: (options.now?.() ?? new Date()).getTime(),
    summary: { [BACKFILL_SUMMARY]: "true" },
  });
  return { staged, counts, ...share };
}
