// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { WorkflowSpecMap } from "@pithy-sh/core/src/workflow/spec";
import { z } from "zod";
import { tickInstanceId } from "./cadence";

/** The binding the tick runs on: the Workflow the cron starts every 15 minutes. */
export const LAKEHOUSE_SCHEDULE_TICK_BINDING = "LAKEHOUSE_SCHEDULE_TICK";

/** The binding each scheduled run is started on, one instance per claim on a schedule's window. */
export const LAKEHOUSE_SCHEDULE_RUN_BINDING = "LAKEHOUSE_SCHEDULE_RUN";

/** The tick's cron: every 15 minutes, the finest offset a cadence can name and still start on time. */
export const LAKEHOUSE_SCHEDULE_CRON = "*/15 * * * *";

/** The tick's parameters: none. The cron passes none, and a tick covers every running schedule. */
export const ScheduleTickParams = z
  .object({})
  .describe("One tick over every running schedule. No parameters: the cron passes none.");
export type ScheduleTickParams = z.infer<typeof ScheduleTickParams>;

/** One scheduled run: which schedule, and the window it covers. */
export const ScheduleRunParams = z
  .object({
    scheduleId: z.uuid().describe("The schedule that runs."),
    windowStart: z.iso.datetime().describe("The window's first instant, ISO 8601 in UTC."),
    windowEnd: z.iso.datetime().describe("The instant after the window, ISO 8601 in UTC."),
    attempt: z
      .int()
      .min(1)
      .describe(
        "The claim on the window this run holds, from the window ledger. A run whose window holds another claim, or is settled, does nothing.",
      ),
  })
  .describe(
    "One scheduled run of a saved query, for one claim on one window. The tick starts it; the id names all three.",
  );
export type ScheduleRunParams = z.infer<typeof ScheduleRunParams>;

/**
 * The two Workflows a scheduling lakehouse runs, **both hosted by the adopter's own Worker**: a run reads the Worker's
 * composed lakehouse, saved queries and member check, which exist nowhere else. So each class is five lines in the
 * adopter's entry calling `runLakehouseScheduleTick` and `runLakehouseSchedule` from `./workflow`, and no
 * `className` is declared here: the class, its `workflows` entry and the cron are the adopter's, as auth's purge is.
 *
 * The tick fires every 15 minutes and names each instance for the cron's scheduled time, so a firing delivered twice
 * starts one tick. `optional: true` for both, so a Worker composing saved queries boots before they are bound; until
 * then nothing runs and every schedule waits, its periods caught up, up to seven, once bound.
 */
export const lakehouseScheduleWorkflows = {
  "schedule-tick": {
    binding: LAKEHOUSE_SCHEDULE_TICK_BINDING,
    params: ScheduleTickParams,
    schedule: LAKEHOUSE_SCHEDULE_CRON,
    instanceId: ({ firedAt }) => tickInstanceId(firedAt),
    optional: true,
  },
  "schedule-run": {
    binding: LAKEHOUSE_SCHEDULE_RUN_BINDING,
    params: ScheduleRunParams,
    optional: true,
  },
} as const satisfies WorkflowSpecMap;
