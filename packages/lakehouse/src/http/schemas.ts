// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { freeText } from "@pithy-sh/core/src/http/freeText";
import { z } from "zod";
import { QueryName } from "../data/identity";
import { ParameterDeclarations } from "../queries/declarations";
import { QuerySpec } from "../queries/spec";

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
