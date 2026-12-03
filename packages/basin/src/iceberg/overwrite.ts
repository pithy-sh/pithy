// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { groupByPartition } from "icebird/src/write/partition.js";
import { BasinError } from "../error";
import { epochDay, inScope, partitionDay, type ReplaceScope } from "./filter";
import { dayField, type IcebergTableMetadata } from "./metadata";
import { rewriteOf } from "./rowDelete";
import {
  checkFormat,
  currentSchema,
  type FileWrite,
  liveEntries,
  type ManifestEntry,
  readRows,
  type Schema,
  type Spec,
  type StagedSnapshot,
  scanTable,
  specOf,
  stageSnapshot,
} from "./stage";
import type { IcebergStorage } from "./storage";
import { icebergRecord } from "./values";

/** What an overwrite replaced and wrote. */
export interface OverwriteCounts {
  /** Rows in the scope before, now gone. */
  readonly replacedRows: number;
  /** Rows written in their place. */
  readonly writtenRows: number;
  /** Data files dropped whole: every row in them was in the scope. */
  readonly deletedFiles: number;
  /** Data files written again without their rows in the scope. */
  readonly rewrittenFiles: number;
}

/** A staged overwrite and what it changes. */
export interface StagedOverwrite {
  readonly staged: StagedSnapshot;
  readonly counts: OverwriteCounts;
}

/** How {@link stageOverwrite} is called. */
export interface OverwriteOptions {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
  readonly scope: ReplaceScope;
  /** The rows to write, keyed by column, as a stream takes them. Each must be inside the scope. */
  readonly records: readonly Readonly<Record<string, unknown>>[];
  /** When the rows were written: their `__ingest_ts`, and the snapshot's timestamp. */
  readonly now?: () => Date;
}

/**
 * Stage an overwrite of one window of a table partitioned `day(<time column>)`: one `overwrite` snapshot
 * that drops every row the scope names and adds the given rows, so writing the same window twice leaves
 * the second write's rows and nothing of the first's.
 *
 * Only data files in a day the window touches are read. A file whose every row is in the scope is
 * dropped whole, one holding some is written again without them, and the new rows go in one file per
 * day. A row outside the scope is refused before anything is written, since the next run could not
 * replace it. Returns `undefined` when there is nothing to remove and nothing to write.
 */
export async function stageOverwrite(options: OverwriteOptions): Promise<StagedOverwrite | undefined> {
  const { metadata, storage, scope } = options;
  checkFormat(metadata, "Overwrites");
  if (!(scope.from.getTime() < scope.to.getTime())) {
    throw new BasinError("refused", "An overwrite's window must start before it ends.");
  }
  const schema = currentSchema(metadata);
  const spec = specOf(metadata, metadata["default-spec-id"]);
  if (spec.fields.length !== 1 || dayField(metadata, spec["spec-id"], scope.timeColumn) === undefined) {
    throw new BasinError(
      "refused",
      `An overwrite replaces whole days of ${scope.timeColumn}, and this table is not partitioned day(${scope.timeColumn}).`,
    );
  }
  for (const column of [scope.timeColumn, ...Object.keys(scope.equals)]) {
    if (!schema.fields.some((field) => field.name === column))
      throw new BasinError("refused", `The table has no column ${column} to replace by.`);
  }

  const at = options.now?.() ?? new Date();
  const records = options.records.map((record) => icebergRecord(schema, record, at));
  records.forEach((record, index) => {
    if (!inScope(record, scope)) {
      throw new BasinError(
        "invalid_row",
        `Row ${index} is outside the window it replaces, so a rerun could not replace it. Nothing was written.`,
      );
    }
  });

  const scan = await scanTable(metadata, storage);
  const first = epochDay(scope.from);
  const last = epochDay(new Date(scope.to.getTime() - 1));
  const victims = new Set<ManifestEntry>();
  const rewrites: FileWrite[] = [];
  let replacedRows = 0;
  for (const { entry, specId } of liveEntries(scan)) {
    const field = dayField(metadata, specId, scope.timeColumn);
    if (field === undefined) {
      throw new BasinError("refused", `Partition spec ${specId} is not day(${scope.timeColumn}).`);
    }
    const day = partitionDay(entry.data_file.partition[field]);
    if (day !== undefined && (day < first || day > last)) continue;
    const rows = await readRows(scan, entry);
    const survivors = rows.filter((row) => !inScope(row, scope));
    if (survivors.length === rows.length) continue;
    replacedRows += rows.length - survivors.length;
    victims.add(entry);
    if (survivors.length > 0) rewrites.push(rewriteOf(metadata, entry, specId, survivors));
  }
  if (victims.size === 0 && records.length === 0) return undefined;

  const staged = await stageSnapshot(scan, {
    removed: victims,
    writes: [...rewrites, ...additions(schema, spec, records)],
    operation: "overwrite",
    timestampMs: at.getTime(),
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

/** The new rows as one file per day partition. */
export function additions(schema: Schema, spec: Spec, records: Record<string, unknown>[]): FileWrite[] {
  return groupByPartition(records, schema, spec).map((group) => ({
    specId: spec["spec-id"],
    partition: group.partition,
    records: group.records,
    sortOrderId: 0,
  }));
}
