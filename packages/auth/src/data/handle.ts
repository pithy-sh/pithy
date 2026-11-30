// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import { z } from "zod";

/**
 * `pithy_auth_handles`: an account's public handle, under `auth({ handles })`. One row per account that has one;
 * an account with no row has no handle. Unique by `folded`, shown as `handle`.
 */
export const UserHandle = z
  .object({
    userId: z.string().describe("Primary key: the account the handle belongs to, `pithy_auth_users.id`."),
    handle: z.string().describe("The handle as its owner typed it. What other players see."),
    folded: z
      .string()
      .describe(
        "The handle with case and the ASCII look-alikes folded. Unique, so two handles that differ only by those cannot both be held. Never shown.",
      ),
    setAt: SQLiteDate.describe("When the account first set a handle. Ms-epoch in SQLite."),
    changedAt: SQLiteDate.nullable().describe(
      "When the handle last changed after its first set, or null while it has only been set. The cooldown counts from it. Ms-epoch in SQLite.",
    ),
  })
  .describe("An account's public handle.");
export type UserHandle = z.output<typeof UserHandle>;

/**
 * `pithy_auth_handle_holds`: a folded handle given up and not yet free. A change holds the old one for its previous
 * owner; an erased account's, and the one a take-back gives up, is held for nobody. A hold past `expiresAt` is free, and is read as absent.
 */
export const HandleHold = z
  .object({
    folded: z.string().describe("Primary key: the folded handle that is held."),
    userId: z
      .string()
      .nullable()
      .describe(
        "The previous owner, who alone may take it back inside the hold, or null when nobody may: the account that held it was erased, or gave it up by taking back the handle it had before.",
      ),
    expiresAt: SQLiteDate.describe("When the hold ends and the handle is free. Ms-epoch in SQLite."),
  })
  .describe("A handle held after a change or an erasure, until it is free.");
export type HandleHold = z.output<typeof HandleHold>;
