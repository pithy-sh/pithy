// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/** What a purged person's id becomes on a record that stays: a saved query others call, a schedule kept paused. */
export const ERASED_PRINCIPAL = "erased-user";

/** What a saved query's name may be: lowercase words joined by hyphens, the address it is run by. */
export const QUERY_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** The longest name a saved query takes. */
export const MAX_QUERY_NAME = 64;

/** A saved query's name: its address, unique in the registry. */
export const QueryName = z
  .string()
  .max(MAX_QUERY_NAME)
  .regex(QUERY_NAME, "Use lowercase words joined by hyphens, such as top-pages.")
  .describe("A saved query's name: lowercase words joined by hyphens, unique, and the address it is run by.");

/** Who a principal is: a person, or an agent. */
export const PrincipalKind = z
  .enum(["person", "agent"])
  .describe("Whether a principal is a person (`person`) or an agent acting with an id of its own (`agent`).");
export type PrincipalKind = z.infer<typeof PrincipalKind>;

/** Who saved a query, or who runs one. */
export const QueryPrincipal = z
  .object({
    kind: PrincipalKind.describe("A person or an agent."),
    id: z.string().min(1).max(128).describe("A person's user id, or an agent's id."),
    onBehalfOf: z
      .string()
      .nullable()
      .describe(
        "For an agent, the signed-in person it acted for, or null when it acted on its own. Null for a person.",
      ),
  })
  .describe("A person, or an agent principal.");
export type QueryPrincipal = z.infer<typeof QueryPrincipal>;
