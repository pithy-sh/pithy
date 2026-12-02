// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/** What a parameter may be named: one camelCase word, the key a caller sends its value under. */
export const PARAMETER_NAME = /^[a-z][a-zA-Z0-9]*$/;

/** The most parameters one query declares. */
export const MAX_PARAMETERS = 32;

/** The longest string argument a run takes. */
export const MAX_STRING_ARGUMENT = 1024;

/** The kind of value a parameter takes. */
export const ParameterType = z
  .enum(["string", "integer", "number", "boolean", "timestamp"])
  .describe(
    "The kind of value a parameter takes: `string`, `integer`, `number`, `boolean`, or `timestamp` (ISO-8601 with an offset).",
  );
export type ParameterType = z.infer<typeof ParameterType>;

/** Where a caller-bound parameter takes its value from. */
export const ParameterBinding = z
  .enum(["organization", "caller"])
  .describe(
    "Where a caller-bound parameter takes its value: `organization`, the organization the request acts for, or `caller`, the id of whoever runs the query. A request body that sets it is refused.",
  );
export type ParameterBinding = z.infer<typeof ParameterBinding>;

/** One declared parameter. */
export const ParameterDeclaration = z
  .object({
    type: ParameterType.describe("The kind of value the parameter takes."),
    description: z
      .string()
      .min(1)
      .max(500)
      .describe("What the value means, in a sentence. An agent reads it to choose one."),
    bind: ParameterBinding.optional().describe(
      "Bind the value from the caller rather than the request body. Absent, the caller supplies it.",
    ),
  })
  .strict()
  .describe("One parameter a saved query takes.");
export type ParameterDeclaration = z.infer<typeof ParameterDeclaration>;

/** Every parameter a query takes, by name. */
export const ParameterDeclarations = z
  .record(
    z.string().regex(PARAMETER_NAME).max(64).describe("The parameter's name: one camelCase word."),
    ParameterDeclaration,
  )
  .refine((declarations) => Object.keys(declarations).length <= MAX_PARAMETERS, {
    message: `A query declares at most ${MAX_PARAMETERS} parameters.`,
  })
  .describe(
    "Every parameter a query takes, by name. Each is validated on every run and inlined as an escaped literal.",
  );
export type ParameterDeclarations = z.infer<typeof ParameterDeclarations>;
