// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { PrincipalKind } from "../data/identity";
import { ParameterDeclarations } from "../queries/declarations";
import { QuerySpec } from "../queries/spec";
import { Cadence, Weekday } from "../schedules/cadence";

/**
 * What the saved-query routes return. JSON on the wire, so nothing here carries a codec. **A field added here later
 * is `.optional()` as well as `.nullable()`**, because a client generated from the contract reads older Workers too.
 */

export const PrincipalView = z
  .object({
    kind: PrincipalKind.describe("A person or an agent."),
    id: z.string().describe("A person's user id, or an agent's id."),
    onBehalfOf: z.string().nullable().describe("For an agent, the person it acted for, or null."),
  })
  .describe("A person, or an agent principal.");
export type PrincipalView = z.infer<typeof PrincipalView>;

export const SavedQueryView = z
  .object({
    name: z.string().describe("The query's name: the address it is run by."),
    purpose: z.string().describe("What the query is for."),
    power: z.string().describe("The power a caller's role must hold to run it."),
    query: QuerySpec.describe("The query as data."),
    parameters: ParameterDeclarations.describe("The parameters it takes. A caller-bound one is filled by the caller."),
    maxBytesScanned: z.number().int().nullable().describe("The ceiling on bytes one run may scan, or null for none."),
    createdBy: PrincipalView.describe("Who saved it."),
    createdAt: z.string().describe("When it was first saved, ISO 8601."),
    updatedAt: z.string().describe("When it last changed, ISO 8601."),
  })
  .describe("One saved query.");
export type SavedQueryView = z.infer<typeof SavedQueryView>;

export const SavedQueryList = z
  .object({
    queries: z
      .array(SavedQueryView)
      .describe("Every saved query the caller may run or author, by name. An agent reads it as its tool list."),
  })
  .describe("The saved queries a caller may see.");
export type SavedQueryList = z.infer<typeof SavedQueryList>;

export const DeletedQuery = z
  .object({
    name: z.string().describe("The query deleted."),
    deleted: z.literal(true).describe("Always true."),
  })
  .describe("A deleted saved query.");
export type DeletedQuery = z.infer<typeof DeletedQuery>;

export const CostEstimateView = z
  .object({
    bytes: z.number().describe("Bytes the plan would scan, from EXPLAIN FORMAT JSON. Basin bills on bytes scanned."),
    rowsEstimate: z.number().describe("Rows the plan estimates it would read."),
    cap: z.number().describe("The most bytes an ad-hoc query may scan in this Worker."),
  })
  .describe("What an ad-hoc query would scan, estimated before anything runs.");
export type CostEstimateView = z.infer<typeof CostEstimateView>;

const resultFields = {
  rows: z
    .array(z.record(z.string().describe("A returned name."), z.unknown().describe("Its value.")).describe("One row."))
    .describe("The rows, keyed by the names the query returns."),
  bytesScanned: z.number().describe("Bytes Basin read to answer, which is what it bills on."),
  durationMs: z.number().describe("Wall time for the query, in milliseconds."),
  requestId: z.string().describe("Basin's id for the query."),
};

export const QueryResultView = z.object(resultFields).describe("A query's rows, with what the run cost.");
export type QueryResultView = z.infer<typeof QueryResultView>;

export const AdHocResultView = z
  .object({
    ...resultFields,
    estimate: CostEstimateView.describe("The estimate the query was let through on."),
  })
  .describe("An ad-hoc query's rows, what the run cost, and the estimate it ran on.");
export type AdHocResultView = z.infer<typeof AdHocResultView>;

export const QueryStatsView = z
  .object({
    name: z.string().describe("The saved query."),
    runs: z.number().describe("Runs in the window, failures included."),
    failures: z.number().describe("Runs that failed after they were sent."),
    bytesScanned: z.number().describe("Bytes every run scanned, summed."),
    durationMs: z.number().describe("Wall time every run took, summed, in milliseconds."),
    lastRanAt: z.string().nullable().describe("When the latest run started, ISO 8601, or null when it never ran."),
    refused: z
      .number()
      .optional()
      .describe("Scheduled runs refused before anything was sent. Absent from a Worker before schedules."),
    skipped: z
      .number()
      .optional()
      .describe("Rows recording periods a schedule skipped. Absent from a Worker before schedules."),
    rowsWritten: z
      .number()
      .optional()
      .describe("Rows its scheduled runs wrote, summed. Absent from a Worker before schedules."),
  })
  .describe("What a saved query has cost, read from the run log: its runs by name and on a schedule.");
export type QueryStatsView = z.infer<typeof QueryStatsView>;

export const ScheduleView = z
  .object({
    id: z.string().describe("The schedule's id."),
    query: z.string().describe("The saved query each run runs."),
    target: z.string().describe("The derived table each run writes."),
    cadence: z
      .object({
        every: Cadence.describe("How often it runs."),
        at: z.string().describe("When in its period it runs, HH:MM in UTC."),
        on: Weekday.optional().describe("The day a weekly schedule runs on."),
      })
      .describe("When it runs."),
    window: z
      .object({
        from: z.string().describe("The parameter bound to the window's first instant."),
        to: z.string().describe("The parameter bound to the instant after the window."),
      })
      .describe("The parameters each run binds to its window."),
    arguments: z
      .record(z.string().describe("A parameter's name."), z.unknown().describe("Its value."))
      .describe("The fixed arguments each run binds."),
    organizationId: z.string().describe("The organization it runs for."),
    owner: PrincipalView.describe("Who it runs as."),
    maxBytesScanned: z.number().int().nullable().describe("Its own ceiling, or null for the saved query's alone."),
    status: z.enum(["active", "paused"]).describe("Whether it runs."),
    pausedReason: z.string().nullable().describe("Why it was paused, or null while it runs."),
    pausedAt: z.string().nullable().describe("When it was paused, ISO 8601, or null while it runs."),
    nextWindowStart: z
      .string()
      .describe(
        "The start of the next window to fall due, ISO 8601. An earlier window handed back while it was paused runs before it.",
      ),
    createdAt: z.string().describe("When it was created, ISO 8601."),
    updatedAt: z.string().describe("When it last changed, ISO 8601."),
  })
  .describe("One schedule.");
export type ScheduleView = z.infer<typeof ScheduleView>;

export const ScheduleList = z
  .object({ schedules: z.array(ScheduleView).describe("Every schedule of the organization you may see.") })
  .describe("The schedules a caller may see.");
export type ScheduleList = z.infer<typeof ScheduleList>;

export const DeletedSchedule = z
  .object({
    id: z.string().describe("The schedule deleted."),
    deleted: z.literal(true).describe("Always true."),
  })
  .describe("A deleted schedule.");
export type DeletedSchedule = z.infer<typeof DeletedSchedule>;

export const ScheduleStatsView = z
  .object({
    id: z.string().describe("The schedule."),
    runs: z.number().describe("Runs in the window that were sent, failures included."),
    failures: z.number().describe("Runs that failed after they were sent."),
    refused: z.number().describe("Runs refused before anything was sent."),
    skipped: z.number().describe("Rows recording periods it skipped as too old to catch up."),
    bytesScanned: z.number().describe("Bytes every run scanned, summed."),
    rowsWritten: z.number().describe("Rows every run wrote, summed."),
    durationMs: z.number().describe("Wall time every run took, summed, in milliseconds."),
    lastRanAt: z.string().nullable().describe("When the latest run started, ISO 8601, or null when it never ran."),
  })
  .describe("What a schedule has cost, read from the run log.");
export type ScheduleStatsView = z.infer<typeof ScheduleStatsView>;
