// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { normalizeDayPartition } from "icebird/src/write/partition.js";
import { currentSnapshot } from "icebird/src/write/snapshot.js";
import { BasinError } from "../error";
import { dayInRange, partitionDay, type RowFilter, rowMatches } from "./filter";
import { type IcebergTableMetadata, ingestDayField } from "./metadata";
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
  checkFormat(metadata, "Row deletes");
  const columns = Object.keys(filter.equals);
  if (columns.length === 0 && filter.ingestBefore === undefined) {
    throw new BasinError("refused", "A row delete names a column or an ingest bound. Neither would drop the table.");
  }
  if (currentSnapshot(metadata) === undefined) return undefined;
  const schema = currentSchema(metadata);
  if (columns.some((column) => !schema.fields.some((field) => field.name === column))) return undefined;

  const scan = await scanTable(metadata, storage);
  const victims = new Set<ManifestEntry>();
  const writes: FileWrite[] = [];
  let deletedRows = 0;
  for (const { entry, specId } of liveEntries(scan)) {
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
    const rows = await readRows(scan, entry);
    const survivors = rows.filter((row) => !rowMatches(row, filter));
    if (survivors.length === rows.length) continue;
    deletedRows += rows.length - survivors.length;
    victims.add(entry);
    if (survivors.length > 0) writes.push(rewriteOf(metadata, entry, specId, survivors));
  }
  if (victims.size === 0) return undefined;

  const staged = await stageSnapshot(scan, {
    removed: victims,
    writes,
    operation: writes.length > 0 ? "overwrite" : "delete",
    timestampMs: (options.now?.() ?? new Date()).getTime(),
  });
  return {
    staged,
    counts: { deletedRows, deletedFiles: victims.size - writes.length, rewrittenFiles: writes.length },
  };
}

/** A data file written again with the rows it keeps, in the partition and sort order it had. */
export function rewriteOf(
  metadata: IcebergTableMetadata,
  entry: ManifestEntry,
  specId: number,
  survivors: readonly Record<string, unknown>[],
): FileWrite {
  return {
    specId,
    partition: normalizeDayPartition(entry.data_file.partition, specOf(metadata, specId)),
    records: survivors,
    sortOrderId: entry.data_file.sort_order_id ?? 0,
  };
}
