// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { AnyTables, SpecQuery } from "./compile";
import { QUERY_RUNS_TABLE } from "./names";

/** The run log read one row per run, so an append retried after Basin took it counts once. */
const QUERY_RUNS_DEDUPED = `${QUERY_RUNS_TABLE}Deduped`;

/** What a saved query or a schedule has cost, read from the run log. */
export interface RunStats {
  /** Runs in the window that were sent, failures included. */
  readonly runs: number;
  /** Runs that failed after they were sent. */
  readonly failures: number;
  /** Scheduled runs refused before anything was sent: over the ceiling, or an owner without the power. */
  readonly refused: number;
  /** Rows recording periods a schedule skipped as too old to catch up. */
  readonly skipped: number;
  /** Bytes every run scanned, summed. */
  readonly bytesScanned: number;
  /** Rows every scheduled run wrote into its derived table, summed. */
  readonly rowsWritten: number;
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

/** Whose runs a stats query reads: one saved query's, by name or on a schedule, or one schedule's. */
export type RunSubject = { readonly query: string } | { readonly schedule: string };

/**
 * The run log's rows for one saved query or one schedule, grouped by outcome: one Basin query over the deduped read,
 * one row per run, across every version of the log. A version older than the scheduling columns reads `scheduleId` and `rowsWritten` as `NULL`, so it counts
 * toward a saved query's runs and toward no schedule's, and adds nothing to the rows written.
 */
export function statsQuery(db: Kysely<AnyTables>, subject: RunSubject | string, window: RunWindow = {}): SpecQuery {
  const of: RunSubject = typeof subject === "string" ? { query: subject } : subject;
  let query = db
    .selectFrom(QUERY_RUNS_DEDUPED)
    .select((eb) => [
      eb.ref("outcome").as("outcome"),
      eb.fn.countAll().as("runs"),
      eb.fn.sum(eb.ref("bytesScanned")).as("bytesScanned"),
      eb.fn.sum(eb.ref("rowsWritten")).as("rowsWritten"),
      eb.fn.sum(eb.ref("durationMs")).as("durationMs"),
      eb.fn.max(eb.ref("ranAt")).as("lastRanAt"),
    ]) as SpecQuery;
  query = "query" in of ? query.where("queryName", "=", of.query) : query.where("scheduleId", "=", of.schedule);
  if (window.from !== undefined) query = query.where("ranAt", ">=", window.from);
  if (window.to !== undefined) query = query.where("ranAt", "<", window.to);
  return query.groupBy("outcome");
}

function count(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint" || typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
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

/** Fold the per-outcome rows {@link statsQuery} returns into one subject's statistics. */
export function foldStats(rows: readonly Record<string, unknown>[]): RunStats {
  let runs = 0;
  let failures = 0;
  let refused = 0;
  let skipped = 0;
  let bytesScanned = 0;
  let rowsWritten = 0;
  let durationMs = 0;
  let lastRanAt: Date | null = null;
  for (const row of rows) {
    const n = count(row.runs);
    if (row.outcome === "refused") refused += n;
    else if (row.outcome === "skipped") skipped += n;
    else {
      runs += n;
      if (row.outcome === "failure") failures += n;
      const last = instant(row.lastRanAt);
      if (last !== null && (lastRanAt === null || last > lastRanAt)) lastRanAt = last;
    }
    bytesScanned += count(row.bytesScanned);
    rowsWritten += count(row.rowsWritten);
    durationMs += count(row.durationMs);
  }
  return { runs, failures, refused, skipped, bytesScanned, rowsWritten, durationMs, lastRanAt };
}
