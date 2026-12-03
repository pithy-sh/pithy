// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { freeText } from "@pithy-sh/core/src/http/freeText";
import { z } from "zod";
import { QueryName } from "../data/identity";
import { ParameterDeclarations } from "../queries/declarations";
import { QuerySpec } from "../queries/spec";
import { CadenceInput } from "../schedules/cadence";

/**
 * What the saved-query routes accept, each declared on its route line after the guards. Arguments always travel in a
 * `POST` body, never a URL: they are what a person or an agent typed, and a URL is written to every request log.
 * Whether a query exists, and whether this caller may see it, stays in the handler and answers the one 404.
 */

export const QueryParams = z
  .object({ name: QueryName.describe("The saved query's name.") })
  .describe("The path params of a route about one saved query.");
export type QueryParams = z.output<typeof QueryParams>;

/** An agent a signed-in person says acted for them. Self-asserted: the person is recorded beside it. */
export const AgentClaim = z
  .object({
    id: z
      .string()
      .min(1)
      .max(128)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/, "An agent id is letters, digits, `.`, `_`, `:` and `-`.")
      .describe("The agent's own id."),
  })
  .describe(
    "The agent acting for the signed-in person, when one is. Recorded as the principal, with the person beside it. Self-asserted, so it names who acted and grants nothing.",
  );
export type AgentClaim = z.output<typeof AgentClaim>;

const queryFields = {
  purpose: freeText(
    z
      .string()
      .trim()
      .min(1)
      .max(500)
      .describe("What the query is for, in a sentence. An agent reads it to choose the query."),
  ),
  power: z
    .string()
    .min(1)
    .max(128)
    .describe("The power a caller's role must hold to run it. Refused unless the role catalog declares it."),
  query: QuerySpec.describe("The query as data."),
  parameters: ParameterDeclarations.default({}).describe("The parameters it takes, by name."),
  maxBytesScanned: z
    .int()
    .min(1)
    .nullable()
    .optional()
    .describe(
      "A ceiling on the bytes one run may scan, checked against an estimate before it runs. Absent or null for none.",
    ),
  agent: AgentClaim.optional().describe("The agent that authored it, when one did."),
};

export const SaveQueryBody = z
  .object({ name: QueryName.describe("The name to save it under: its address, unique."), ...queryFields })
  .strict()
  .describe("A query to save under a new name.");
export type SaveQueryBody = z.output<typeof SaveQueryBody>;

export const UpdateQueryBody = z
  .object(queryFields)
  .strict()
  .describe("A saved query's new purpose, power, query, parameters and ceiling. Its name and creator stay.");
export type UpdateQueryBody = z.output<typeof UpdateQueryBody>;

const Arguments = z
  .record(z.string().describe("A declared parameter's name."), z.unknown().describe("The value."))
  .default({})
  .describe("The arguments, by parameter name. A caller-bound parameter is left out: the caller fills it.");

export const RunQueryBody = z
  .object({
    arguments: Arguments,
    agent: AgentClaim.optional().describe("The agent running it, when one is."),
  })
  .strict()
  .describe("The arguments a saved query runs with.");
export type RunQueryBody = z.output<typeof RunQueryBody>;

export const AdHocBody = z
  .object({
    query: QuerySpec.describe("The query as data, in the shape a saved query holds."),
    parameters: ParameterDeclarations.default({}).describe("The parameters it takes, by name."),
    arguments: Arguments,
    agent: AgentClaim.optional().describe("The agent running it, when one is."),
  })
  .strict()
  .describe("An ad-hoc query, its parameters and the arguments to run it with.");
export type AdHocBody = z.output<typeof AdHocBody>;

export const StatsQuery = z
  .object({
    from: z.iso.datetime({ offset: true }).optional().describe("Count runs that started at or after this instant."),
    to: z.iso.datetime({ offset: true }).optional().describe("Count runs that started before this instant."),
  })
  .describe("An optional window on when the runs counted started. Absent, every run counts.");
export type StatsQuery = z.output<typeof StatsQuery>;

export const ScheduleParams = z
  .object({ id: z.uuid().describe("The schedule's id.") })
  .describe("The path params of a route about one schedule.");
export type ScheduleParams = z.output<typeof ScheduleParams>;

const ParameterName = z
  .string()
  .regex(/^[a-z][a-zA-Z0-9]*$/)
  .max(64)
  .describe("A declared parameter's name.");

export const CreateScheduleBody = z
  .object({
    query: QueryName.describe("The saved query each run runs. You must hold its power."),
    target: z
      .string()
      .regex(/^[a-z][a-zA-Z0-9]*$/)
      .max(64)
      .describe("The derived table each run writes its window into, by its name in the lakehouse."),
    cadence: CadenceInput.describe("When it runs."),
    window: z
      .object({
        from: ParameterName.describe("The timestamp parameter bound to the window's first instant."),
        to: ParameterName.describe("The timestamp parameter bound to the instant after the window."),
      })
      .strict()
      .optional()
      .describe("The parameters each run binds to its window. `from` and `to` by default."),
    arguments: z
      .record(ParameterName, z.unknown().describe("The value."))
      .default({})
      .describe(
        "Fixed arguments for every other parameter you supply, bound on every run. Never the window's, and never a caller-bound one: the schedule binds those.",
      ),
    maxBytesScanned: z
      .int()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "A ceiling of the schedule's own, at or below the saved query's. Absent or null for the query's alone.",
      ),
    agent: AgentClaim.optional().describe("The agent creating it, when one is. It becomes the owner."),
  })
  .strict()
  .describe("A schedule to create: a saved query run into a derived table on a cadence, as you.");
export type CreateScheduleBody = z.output<typeof CreateScheduleBody>;

export const ScheduleActionBody = z
  .object({ agent: AgentClaim.optional().describe("The agent acting, when one is.") })
  .strict()
  .describe("Who pauses or resumes a schedule. Resuming makes the resumer its owner.");
export type ScheduleActionBody = z.output<typeof ScheduleActionBody>;
