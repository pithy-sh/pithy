// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { defineTable } from "@pithy-sh/basin/src/table/define";
import { z } from "zod";
import { QUERY_RUNS_NAMESPACE, QUERY_RUNS_TABLE } from "./names";

/** One run of a query: a row of the run log. */
export const QueryRun = z
  .object({
    runId: z
      .string()
      .min(1)
      .describe(
        "The run's id: its schedule, window and claim for a scheduled run, a random id for any other. An append retried after Basin took it carries the same id, and the deduped read keeps one row per id.",
      ),
    queryName: z
      .string()
      .nullable()
      .describe(
        "The saved query that ran, by name, or null for an ad-hoc run and a run of a schedule declared in code.",
      ),
    kind: z
      .enum(["named", "adhoc", "scheduled"])
      .describe(
        "Whether a saved query ran by name, an ad-hoc one ran, or a schedule ran a saved query or a declared materialization.",
      ),
    callerKind: z
      .enum(["person", "agent", "system"])
      .describe(
        "Whether a person or an agent ran it or owns the schedule, or the system ran a schedule declared in code.",
      ),
    callerId: z
      .string()
      .describe(
        "Who ran it: a person's user id, or an agent's id. A schedule's owner for its runs. For a schedule declared in code, the system job it ran under, or `system` when it names none.",
      ),
    organizationId: z
      .string()
      .nullable()
      .describe("The organization the run acted for, or null when none was in force."),
    outcome: z
      .enum(["success", "failure", "refused", "skipped"])
      .describe(
        "Whether Basin answered (`success`), the run failed after it was sent (`failure`), a schedule's run was refused before anything was sent (`refused`), or a schedule's periods were too old to catch up (`skipped`).",
      ),
    bytesScanned: z.int().describe("Bytes Basin read to answer, which is what it bills on. Zero for a failure."),
    durationMs: z.int().describe("Wall time for the query, in milliseconds."),
    requestId: z.string().nullable().describe("Basin's id for the query, or null when it never answered."),
    ranAt: z.date().describe("When the run started."),
    scheduleId: z.string().nullable().describe("The schedule that ran it, or null for a run by name or an ad-hoc one."),
    windowStart: z
      .date()
      .nullable()
      .describe("A scheduled run's window, its first instant. For skipped periods, the first one skipped."),
    windowEnd: z
      .date()
      .nullable()
      .describe("A scheduled run's window, the instant after it. For skipped periods, the end of the last one."),
    rowsWritten: z
      .int()
      .nullable()
      .describe("Rows a scheduled run wrote into its derived table, or null for a run that writes nothing."),
    detail: z
      .string()
      .nullable()
      .describe("Why a scheduled run was refused or failed, in a sentence for the operator. Null otherwise."),
  })
  .describe("One run of a lakehouse query, appended to the run log.");
export type QueryRun = z.output<typeof QueryRun>;

/** The fields a run that no schedule started leaves empty. */
export const UNSCHEDULED = {
  scheduleId: null,
  windowStart: null,
  windowEnd: null,
  rowsWritten: null,
  detail: null,
} as const satisfies Partial<QueryRun>;

/**
 * The run log: a Basin table every saved, ad-hoc and scheduled run appends one row to, through the lakehouse's own
 * insert path. `queryRunsDeduped` keeps one row per run id, start and caller, so a retried append counts once. A row of
 * a version older than the run id reads its id as `NULL`, so two of its runs count once only when one caller started
 * both in the same millisecond. A typed stream per version: a version that adds a required field
 * mints with a stream of its own, where a stable stream would refuse it.
 * A query's run count and the bytes it scanned are read from it, so a run writes nothing to D1. Add it to the
 * lakehouse `lakehouse({ queries })` names, then `pithy lakehouse sync`.
 */
export const queryRuns = defineTable({
  name: QUERY_RUNS_TABLE,
  namespace: QUERY_RUNS_NAMESPACE,
  schema: QueryRun,
  timeField: "ranAt",
  stream: "fixed",
  dedupe: { key: ["runId", "ranAt", "callerId"], fixedPerKey: "ranAt" },
});
