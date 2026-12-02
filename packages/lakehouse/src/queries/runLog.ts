// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { defineTable } from "@pithy-sh/basin/src/table/define";
import { z } from "zod";
import { QUERY_RUNS_NAMESPACE, QUERY_RUNS_TABLE } from "./names";

/** One run of a query: a row of the run log. */
export const QueryRun = z
  .object({
    queryName: z.string().nullable().describe("The saved query that ran, by name, or null for an ad-hoc run."),
    kind: z.enum(["named", "adhoc"]).describe("Whether a saved query ran by name, or an ad-hoc one."),
    callerKind: z.enum(["person", "agent"]).describe("Whether a person or an agent ran it."),
    callerId: z.string().describe("Who ran it: a person's user id, or an agent's id."),
    organizationId: z
      .string()
      .nullable()
      .describe("The organization the run acted for, or null when none was in force."),
    outcome: z.enum(["success", "failure"]).describe("Whether Basin answered, or the run failed after it was sent."),
    bytesScanned: z.int().describe("Bytes Basin read to answer, which is what it bills on. Zero for a failure."),
    durationMs: z.int().describe("Wall time for the query, in milliseconds."),
    requestId: z.string().nullable().describe("Basin's id for the query, or null when it never answered."),
    ranAt: z.date().describe("When the run started."),
  })
  .describe("One run of a lakehouse query, appended to the run log.");
export type QueryRun = z.output<typeof QueryRun>;

/**
 * The run log: a Basin table every saved and ad-hoc run appends one row to, through the lakehouse's own insert path.
 * A query's run count and the bytes it scanned are read from it, so a run writes nothing to D1. Add it to the
 * lakehouse `lakehouse({ queries })` names, then `pithy lakehouse sync`.
 */
export const queryRuns = defineTable({
  name: QUERY_RUNS_TABLE,
  namespace: QUERY_RUNS_NAMESPACE,
  schema: QueryRun,
  timeField: "ranAt",
});
