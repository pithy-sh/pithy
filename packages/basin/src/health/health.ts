// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BACKFILL_SUMMARY, type IcebergSnapshot } from "../iceberg/snapshot";
import type { Table } from "../table/define";
import type { VersionManifest } from "../versions/manifest";

/** Where {@link tableHealth} reads each table's snapshots. */
export interface SnapshotReader {
  /** Every snapshot the table still has, or `undefined` when there is no table yet. */
  snapshots(namespace: string, table: string): Promise<readonly IcebergSnapshot[] | undefined>;
}

/**
 * How a table stands. `fresh`: its sink has committed, within `staleAfter` when it declares one. `stale`: its newest
 * sink commit is older than `staleAfter`, or every snapshot left is older than `staleAfter` and none is a sink's.
 * `no-table`: its sink has made no table yet. `no-append`: the table exists and no snapshot left is a sink's: it has
 * no snapshot yet, or snapshot expiration removed the sink's appends and the oldest one left is within `staleAfter`.
 */
export type HealthState = "fresh" | "stale" | "no-table" | "no-append";

/** One table's report. */
export interface TableHealth {
  /** The table's camelCase name. */
  readonly name: string;
  readonly namespace: string;
  /** The table its sink writes: the newest version's. `undefined` when the manifest holds no version of it. */
  readonly tableName: string | undefined;
  readonly state: HealthState;
  /** When the sink last committed rows, from the snapshot's `timestamp-ms`. */
  readonly lastAppendAt: Date | undefined;
  /**
   * Set when snapshots remain and none is a sink's append, so expiration removed them: the oldest snapshot's time.
   * The sink's last append was no later than this.
   */
  readonly lastAppendBefore: Date | undefined;
  /** How long ago the last append was, in ms. With only `lastAppendBefore` known, the least it can be. */
  readonly ageMs: number | undefined;
  /** The table's declared `staleAfter`, in ms. */
  readonly staleAfterMs: number | undefined;
  /** Whether the newest sink commit is, or must be, older than `staleAfter`. Never true without one. */
  readonly stale: boolean;
}

/** How {@link tableHealth} is called. */
export interface HealthOptions {
  readonly tables: readonly Table[];
  readonly versions: VersionManifest;
  readonly snapshots: SnapshotReader;
  /** The clock each age is measured on. */
  readonly now?: () => Date;
}

/**
 * The `timestamp-ms` of the newest snapshot a sink committed: an `append` that no basin backfill marked. Compaction's
 * `replace`, an `overwrite` and a `delete` are not a sink's, so none of them counts.
 */
export function newestSinkAppend(snapshots: readonly IcebergSnapshot[]): number | undefined {
  let newest: number | undefined;
  for (const snapshot of snapshots) {
    const at = snapshot["timestamp-ms"];
    const summary = snapshot.summary;
    if (at === undefined || summary?.operation !== "append" || summary[BACKFILL_SUMMARY] === "true") continue;
    const ms = Number(at);
    if (newest === undefined || ms > newest) newest = ms;
  }
  return newest;
}

/** The `timestamp-ms` of the oldest snapshot that has one. */
function oldestSnapshot(snapshots: readonly IcebergSnapshot[]): number | undefined {
  let oldest: number | undefined;
  for (const snapshot of snapshots) {
    const at = snapshot["timestamp-ms"];
    if (at === undefined) continue;
    const ms = Number(at);
    if (oldest === undefined || ms < oldest) oldest = ms;
  }
  return oldest;
}

/**
 * Report, for every table a sink writes, when its sink last committed and whether that is longer ago than the table's
 * `staleAfter`. Each table is read once: the newest version's, the one its sink writes. A derived table has no sink
 * and is left out.
 */
export async function tableHealth(options: HealthOptions): Promise<TableHealth[]> {
  const now = (options.now ?? (() => new Date()))().getTime();
  return Promise.all(
    options.tables
      .filter((table) => !table.derived)
      .map(async (table): Promise<TableHealth> => {
        const tableName = options.versions.tables[table.name]?.versions.at(-1)?.tableName;
        const empty = { name: table.name, namespace: table.namespace, tableName, staleAfterMs: table.staleAfter };
        const none = { lastAppendAt: undefined, lastAppendBefore: undefined, ageMs: undefined, stale: false };
        const snapshots =
          tableName === undefined ? undefined : await options.snapshots.snapshots(table.namespace, tableName);
        if (snapshots === undefined) return { ...empty, state: "no-table", ...none };
        const isStale = (ageMs: number) => table.staleAfter !== undefined && ageMs > table.staleAfter;
        const last = newestSinkAppend(snapshots);
        if (last === undefined) {
          const before = oldestSnapshot(snapshots);
          if (before === undefined) return { ...empty, state: "no-append", ...none };
          const ageMs = Math.max(0, now - before);
          const stale = isStale(ageMs);
          const bound = { lastAppendAt: undefined, lastAppendBefore: new Date(before), ageMs, stale };
          return { ...empty, state: stale ? "stale" : "no-append", ...bound };
        }
        const ageMs = Math.max(0, now - last);
        const stale = isStale(ageMs);
        const state = stale ? "stale" : "fresh";
        return { ...empty, state, lastAppendAt: new Date(last), lastAppendBefore: undefined, ageMs, stale };
      }),
  );
}
