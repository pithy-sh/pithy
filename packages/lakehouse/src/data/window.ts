// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import { z } from "zod";

/** Where one window of a schedule stands. */
export const WindowState = z
  .enum(["open", "claimed", "done"])
  .describe(
    "Where a window stands: due and owed a run (`open`), held by one run instance (`claimed`), or settled with its outcome (`done`).",
  );
export type WindowState = z.infer<typeof WindowState>;

/** How a window settled. */
export const WindowOutcome = z
  .enum(["success", "failure", "refused", "skipped"])
  .describe(
    "How a window settled: materialized (`success`), failed (`failure`), refused by its owner check or its ceiling (`refused`), or older than the catch-up limit (`skipped`).",
  );
export type WindowOutcome = z.infer<typeof WindowOutcome>;

/** One window of one schedule: the row in `pithy_lakehouse_schedule_windows`. Nothing in it names a person. */
export const ScheduleWindowRecord = z
  .object({
    scheduleId: z.uuid().describe("The schedule the window belongs to. With the window's start, the primary key."),
    windowStart: SQLiteDate.describe("The window's first instant."),
    windowEnd: SQLiteDate.describe("The instant after the window. A skipped span covers several periods."),
    attempt: z
      .int()
      .min(0)
      .describe(
        "How many times the window was claimed. The claim's run instance id carries it, so a claim starts one instance, and only the instance holding the current attempt may settle the window or hand it back.",
      ),
    state: WindowState.describe("Where the window stands."),
    outcome: WindowOutcome.nullable().describe("How it settled, or null until it is done."),
    skippedPeriods: z
      .int()
      .min(1)
      .nullable()
      .describe(
        "For a window recorded as skipped rather than run, how many periods it spans. Null for a window that runs.",
      ),
    updatedAt: SQLiteDate.describe("When the row last changed."),
  })
  .describe(
    "One due window of a schedule, from the tick that found it due to the outcome its one run recorded: the ledger that makes each window run once.",
  );
export type ScheduleWindowRecord = z.output<typeof ScheduleWindowRecord>;
