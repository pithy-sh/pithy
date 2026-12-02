// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { AnyTables, SpecQuery } from "./compile";
import { QUERY_RUNS_TABLE } from "./names";

/** What a saved query has cost, read from the run log. */
export interface RunStats {
  /** Runs in the window, failures included. */
  readonly runs: number;
  /** Runs that failed after they were sent. */
  readonly failures: number;
  /** Bytes every run scanned, summed. */
  readonly bytesScanned: number;
  /** Wall time every run took, summed, in milliseconds. */
  readonly durationMs: number;
  /** When the latest run started, or null when it never ran in the window. */
  readonly lastRanAt: Date | null;
}

/** An optional half-open window on when a run started. */
export interface RunWindow {
  readonly from?: Date;
  readonly to?: Date;
}

/** The run log's rows for one saved query, grouped by outcome: one Basin query, over every version of the log. */
export function statsQuery(db: Kysely<AnyTables>, name: string, window: RunWindow = {}): SpecQuery {
  let query = db
    .selectFrom(QUERY_RUNS_TABLE)
    .select((eb) => [
      eb.ref("outcome").as("outcome"),
      eb.fn.countAll().as("runs"),
      eb.fn.sum(eb.ref("bytesScanned")).as("bytesScanned"),
      eb.fn.sum(eb.ref("durationMs")).as("durationMs"),
      eb.fn.max(eb.ref("ranAt")).as("lastRanAt"),
    ])
    .where("kind", "=", "named")
    .where("queryName", "=", name) as SpecQuery;
  if (window.from !== undefined) query = query.where("ranAt", ">=", window.from);
  if (window.to !== undefined) query = query.where("ranAt", "<", window.to);
  return query.groupBy("outcome");
}

function count(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint" || typeof value === "string") return Number(value);
  return 0;
}

function instant(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/** Fold the per-outcome rows {@link statsQuery} returns into one record's statistics. */
export function foldStats(rows: readonly Record<string, unknown>[]): RunStats {
  let runs = 0;
  let failures = 0;
  let bytesScanned = 0;
  let durationMs = 0;
  let lastRanAt: Date | null = null;
  for (const row of rows) {
    const n = count(row.runs);
    runs += n;
    if (row.outcome === "failure") failures += n;
    bytesScanned += count(row.bytesScanned);
    durationMs += count(row.durationMs);
    const last = instant(row.lastRanAt);
    if (last !== null && (lastRanAt === null || last > lastRanAt)) lastRanAt = last;
  }
  return { runs, failures, bytesScanned, durationMs, lastRanAt };
}
