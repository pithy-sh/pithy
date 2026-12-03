// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import { LAKEHOUSE_SYNC } from "../error/errors";

/** How long a table keeps snapshots, and how many it always keeps, as Basin Catalog's maintenance takes them. */
export interface SnapshotExpiration {
  readonly maxSnapshotAge: string;
  readonly minSnapshotsToKeep: number;
}

/**
 * The snapshot expiration `pithy lakehouse sync` gives every lakehouse table whose definition sets none: snapshots
 * older than seven days go, keeping the newest one. A table sets its own with
 * `maintenance: { snapshotExpiration: { maxSnapshotAge, minSnapshotsToKeep } }` on `defineTable`, or keeps every
 * snapshot with `maintenance: { snapshotExpiration: false }`.
 */
export const DEFAULT_SNAPSHOT_EXPIRATION: SnapshotExpiration = { maxSnapshotAge: "7d", minSnapshotsToKeep: 1 };

/** A table's snapshot expiration as sync applies it, or `null` when the table keeps every snapshot. */
export function snapshotExpirationOf(table: Pick<Table, "maintenance">): SnapshotExpiration | null {
  const declared = table.maintenance?.snapshotExpiration;
  if (declared === false) return null;
  return declared ?? DEFAULT_SNAPSHOT_EXPIRATION;
}

/** The table as sync applies it: its own maintenance, with {@link DEFAULT_SNAPSHOT_EXPIRATION} where it sets none. */
export function withSnapshotExpiration<T extends Table>(table: T): T {
  if (table.maintenance?.snapshotExpiration !== undefined) return table;
  return { ...table, maintenance: { ...table.maintenance, snapshotExpiration: DEFAULT_SNAPSHOT_EXPIRATION } };
}

/**
 * Each table's snapshot expiration as sync applied it to every version of the table, by table name, with `null` for a
 * table that keeps every snapshot. A table it does not name has none recorded.
 */
export type AppliedSnapshotExpiration = Readonly<Record<string, SnapshotExpiration | null>>;

/**
 * A table's snapshot expiration as sync recorded it applied: `null` when the table keeps every snapshot, `undefined`
 * when nothing is recorded for it.
 */
export function appliedSnapshotExpiration(
  applied: AppliedSnapshotExpiration | undefined,
  table: string,
): SnapshotExpiration | null | undefined {
  if (applied === undefined || !Object.hasOwn(applied, table)) return undefined;
  return applied[table] ?? null;
}

/** The tables that keep every snapshot, so their deleted rows' bytes stay in R2. */
export function tablesKeepingSnapshots<T extends Pick<Table, "maintenance">>(tables: readonly T[]): T[] {
  return tables.filter((table) => snapshotExpirationOf(table) === null);
}

/**
 * How often Basin Catalog schedules a table's maintenance, as the table's maintenance config reports it in `interval`.
 * Basin sets it; the API takes no value for it. A run can start well after the table becomes eligible.
 */
export const BASIN_MAINTENANCE_INTERVAL = "1h";

const UNITS = { s: "second", m: "minute", h: "hour", d: "day" } as const;

/** An age such as `7d`, in words: `7 days`. */
function ageInWords(age: string): string {
  const match = /^(\d+)([smhd])$/.exec(age);
  if (match === null) return age;
  const count = Number(match[1]);
  const unit = UNITS[match[2] as keyof typeof UNITS];
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}

/** What happens to a deleted row's bytes in R2 when no snapshot expiration is recorded as applied to the table. */
export const UNRECORDED_BYTES = `The bytes may stay in R2: the lockfile records no snapshot expiration applied to every version of the table, which \`${LAKEHOUSE_SYNC}\` applies.`;

/** What happens to a deleted row's bytes in `dev`, where the local emulator holds the lakehouse and no R2 does. */
export const LOCAL_BYTES =
  "No R2 holds the bytes: `dev` keeps the lakehouse in the local emulator, and the rows leave it at once.";

/**
 * What happens to a deleted row's bytes in R2, as one sentence, for a table's {@link appliedSnapshotExpiration}:
 * `undefined`, nothing recorded, claims no age.
 */
export function deletedBytesSentence(expiration: SnapshotExpiration | null | undefined): string {
  if (expiration === undefined) return UNRECORDED_BYTES;
  if (expiration === null) {
    return "The bytes stay in R2: the table keeps every snapshot, and the older ones still hold them.";
  }
  const leave = `The bytes leave R2 after about ${ageInWords(expiration.maxSnapshotAge)}, the table's snapshot age, once Basin's catalog maintenance expires the snapshots that still hold them`;
  const schedule = `That maintenance runs each table on a ${ageInWords(BASIN_MAINTENANCE_INTERVAL)} schedule and can start later.`;
  if (expiration.minSnapshotsToKeep <= 1) return `${leave}. ${schedule}`;
  return `${leave}, except that the newest ${expiration.minSnapshotsToKeep} snapshots are kept whatever their age, so a table that commits rarely keeps the bytes longer. ${schedule}`;
}
