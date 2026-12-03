// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type CompiledQuery, sql } from "kysely";
import { type D1Binding, lakehouseDatabase, SCHEDULE_WINDOWS_TABLE, SCHEDULES_TABLE } from "./tables";
import { ScheduleWindowRecord, type WindowOutcome } from "./window";

/** A window a tick found due, as it opens it. */
export interface OpenWindow {
  readonly start: Date;
  readonly end: Date;
  /** How many periods it spans when it is recorded as skipped rather than run, or null for a window that runs. */
  readonly skippedPeriods: number | null;
}

/** How long a settled window stays in the ledger before a tick may prune it: longer than any step retries. */
export const SETTLED_RETENTION_MS = 24 * 60 * 60 * 1000;

/**
 * The window ledger: one row per due window of a schedule, moved only by compare-and-set. A tick discovers each window
 * it finds due and claims each open one before it starts that claim's instance; the instance settles the window with
 * its outcome, or hands it back while its schedule is paused. D1 is strongly consistent, so every reader sees the last
 * write. A window's row goes with its schedule: the foreign key cascades.
 */
export interface WindowLedger {
  get(scheduleId: string, start: Date): Promise<ScheduleWindowRecord | undefined>;
  /**
   * Open a row for each window and move the schedule's next window from `from` to `next`, in one D1 batch, only while
   * the schedule runs and its next window is still `from`. A window already in the ledger keeps its row. Whether the
   * cursor moved: a stale read, a paused schedule or a deleted one opens nothing.
   */
  discover(scheduleId: string, from: Date, next: Date, windows: readonly OpenWindow[], at: Date): Promise<boolean>;
  /** One schedule's windows not yet done, oldest first. */
  owed(scheduleId: string): Promise<ScheduleWindowRecord[]>;
  /** Every schedule with a window not yet done. */
  owing(): Promise<string[]>;
  /**
   * Claim an open window, only while its attempt is still `attempt`: the claim's attempt is the next one. A skip count
   * records it as skipped rather than run. Whether this claim won.
   */
  claim(scheduleId: string, start: Date, attempt: number, skippedPeriods: number | null, at: Date): Promise<boolean>;
  /** Hand a claimed window back, open, only from the instance holding `attempt`. Whether it was that instance's. */
  release(scheduleId: string, start: Date, attempt: number, at: Date): Promise<boolean>;
  /**
   * Settle a claimed window with its outcome, only from the instance holding `attempt`. True as well when that instance
   * settled it already, so a retried step carries on. False for any other instance: the window is not its to record.
   */
  settle(scheduleId: string, start: Date, attempt: number, outcome: WindowOutcome, at: Date): Promise<boolean>;
  /**
   * Delete a schedule's windows that start before `before` and were settled at least {@link SETTLED_RETENTION_MS}
   * before `at`. How many.
   */
  prune(scheduleId: string, before: Date, at: Date): Promise<number>;
}

function prepared(d1: D1Binding, compiled: CompiledQuery) {
  return d1.prepare(compiled.sql).bind(...(compiled.parameters as unknown[]));
}

export function windowLedger(d1: D1Binding): WindowLedger {
  const db = lakehouseDatabase(d1);
  const row = (scheduleId: string, start: Date) =>
    db
      .selectFrom(SCHEDULE_WINDOWS_TABLE)
      .selectAll()
      .where("scheduleId", "=", scheduleId)
      .where("windowStart", "=", start.getTime());
  return {
    async get(scheduleId, start) {
      const found = await row(scheduleId, start).executeTakeFirst();
      return found === undefined ? undefined : ScheduleWindowRecord.parse(found);
    },

    async discover(scheduleId, from, next, windows, at) {
      const inserts = windows.map((window) => {
        const row = ScheduleWindowRecord.encode({
          scheduleId,
          windowStart: window.start,
          windowEnd: window.end,
          attempt: 0,
          state: "open",
          outcome: null,
          skippedPeriods: window.skippedPeriods,
          updatedAt: at,
        });
        return db
          .insertInto(SCHEDULE_WINDOWS_TABLE)
          .columns([
            "scheduleId",
            "windowStart",
            "windowEnd",
            "attempt",
            "state",
            "outcome",
            "skippedPeriods",
            "updatedAt",
          ])
          .expression(
            db
              .selectFrom(SCHEDULES_TABLE)
              .select([
                sql<string>`${row.scheduleId}`.as("scheduleId"),
                sql<number>`${row.windowStart}`.as("windowStart"),
                sql<number>`${row.windowEnd}`.as("windowEnd"),
                sql<number>`${row.attempt}`.as("attempt"),
                sql<string>`${row.state}`.as("state"),
                sql<string | null>`${row.outcome}`.as("outcome"),
                sql<number | null>`${row.skippedPeriods}`.as("skippedPeriods"),
                sql<number>`${row.updatedAt}`.as("updatedAt"),
              ])
              .where("id", "=", scheduleId)
              .where("nextWindowStart", "=", from.getTime())
              .where("status", "=", "active"),
          )
          .onConflict((conflict) => conflict.columns(["scheduleId", "windowStart"]).doNothing())
          .compile();
      });
      const advance = db
        .updateTable(SCHEDULES_TABLE)
        .set({ nextWindowStart: next.getTime(), updatedAt: at.getTime() })
        .where("id", "=", scheduleId)
        .where("nextWindowStart", "=", from.getTime())
        .where("status", "=", "active")
        .compile();
      const results = await d1.batch([...inserts, advance].map((compiled) => prepared(d1, compiled)));
      const moved = results.at(-1) as { meta?: { changes?: number } } | undefined;
      return (moved?.meta?.changes ?? 0) > 0;
    },

    async owed(scheduleId) {
      const rows = await db
        .selectFrom(SCHEDULE_WINDOWS_TABLE)
        .selectAll()
        .where("scheduleId", "=", scheduleId)
        .where("state", "!=", "done")
        .orderBy("windowStart")
        .execute();
      return rows.map((each) => ScheduleWindowRecord.parse(each));
    },

    async owing() {
      const rows = await db
        .selectFrom(SCHEDULE_WINDOWS_TABLE)
        .select("scheduleId")
        .distinct()
        .where("state", "!=", "done")
        .orderBy("scheduleId")
        .execute();
      return rows.map((each) => each.scheduleId);
    },

    async claim(scheduleId, start, attempt, skippedPeriods, at) {
      const result = await db
        .updateTable(SCHEDULE_WINDOWS_TABLE)
        .set({ state: "claimed", attempt: attempt + 1, skippedPeriods, updatedAt: at.getTime() })
        .where("scheduleId", "=", scheduleId)
        .where("windowStart", "=", start.getTime())
        .where("state", "=", "open")
        .where("attempt", "=", attempt)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async release(scheduleId, start, attempt, at) {
      const result = await db
        .updateTable(SCHEDULE_WINDOWS_TABLE)
        .set({ state: "open", updatedAt: at.getTime() })
        .where("scheduleId", "=", scheduleId)
        .where("windowStart", "=", start.getTime())
        .where("state", "=", "claimed")
        .where("attempt", "=", attempt)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async settle(scheduleId, start, attempt, outcome, at) {
      const result = await db
        .updateTable(SCHEDULE_WINDOWS_TABLE)
        .set({ state: "done", outcome, updatedAt: at.getTime() })
        .where("scheduleId", "=", scheduleId)
        .where("windowStart", "=", start.getTime())
        .where("state", "=", "claimed")
        .where("attempt", "=", attempt)
        .executeTakeFirst();
      if (Number(result.numUpdatedRows) > 0) return true;
      const settled = await row(scheduleId, start)
        .where("state", "=", "done")
        .where("attempt", "=", attempt)
        .where("outcome", "=", outcome)
        .executeTakeFirst();
      return settled !== undefined;
    },

    async prune(scheduleId, before, at) {
      const result = await db
        .deleteFrom(SCHEDULE_WINDOWS_TABLE)
        .where("scheduleId", "=", scheduleId)
        .where("state", "=", "done")
        .where("windowStart", "<", before.getTime())
        .where("updatedAt", "<=", at.getTime() - SETTLED_RETENTION_MS)
        .executeTakeFirst();
      return Number(result.numDeletedRows);
    },
  };
}
