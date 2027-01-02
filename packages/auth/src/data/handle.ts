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
      "When the handle last changed after its first set, or null while it has only been set, or since an operator reset it. The cooldown counts from it. Ms-epoch in SQLite.",
    ),
  })
  .describe("An account's public handle.");
export type UserHandle = z.output<typeof UserHandle>;

/**
 * `pithy_auth_handle_holds`: a folded handle given up and not yet free. A change holds the old one for its previous
 * owner. Three are held for nobody: an erased account's, the one a take-back gives up, and the one from before a reset
 * once the free change is spent on another. A hold past `expiresAt` is free, and is read as absent.
 */
export const HandleHold = z
  .object({
    folded: z.string().describe("Primary key: the folded handle that is held."),
    userId: z
      .string()
      .nullable()
      .describe(
        "The previous owner, who alone may take it back inside the hold, or null when nobody may: the account that held it was erased, gave it up by taking back the handle it had before, or, after an operator's reset, chose another handle with its free change.",
      ),
    expiresAt: SQLiteDate.describe("When the hold ends and the handle is free. Ms-epoch in SQLite."),
  })
  .describe("A handle held after a change or an erasure, until it is free.");
export type HandleHold = z.output<typeof HandleHold>;

/**
 * `pithy_auth_handle_blocks`: a handle an operator took away from its player. Nobody can take it, or one that folds
 * to the same form, until an operator unblocks it. It names no account, so it outlives the purge of the player's.
 */
export const HandleBlock = z
  .object({
    id: z.number().describe("Primary key, rising in the order the blocks were made."),
    folded: z.string().describe("The blocked handle in the form uniqueness is judged by. Unique."),
    handle: z.string().describe("The handle as its player showed it when it was blocked."),
    reason: z
      .string()
      .describe("Why it was blocked, in the operator's words. Kept when the player's account is purged."),
    blockedAt: SQLiteDate.describe("When it was blocked. Ms-epoch in SQLite."),
  })
  .describe("A handle an operator blocked. It names no account.");
export type HandleBlock = z.output<typeof HandleBlock>;
