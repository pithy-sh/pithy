// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import { SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import { sql } from "kysely";
import type { HandleDatabase } from "../data/tables";
import { blockOn } from "./blocks";
import type { HandleSettings } from "./config";
import { HandleChangedError, HandleNoneFreeError, HandleNotSetError } from "./errors";
import { generateHandle } from "./generate";
import { foldHandle } from "./rule";
import { currentHandle, liveHoldOn, prepared } from "./store";

/** How many times a reset looks for a free handle before it says there is none. */
const ATTEMPTS = 10;
/** How many random handles one attempt checks at once. */
const DRAWS = 30;

/** What a reset takes. */
export interface ResetHandleInput {
  userId: string;
  /** The handle being reset, exactly as the player shows it. */
  handle: string;
  /** Why, in the operator's words. Kept on the block. */
  reason: string;
  settings: HandleSettings;
  now: Date;
  /** Draws one random handle. Later attempts draw from a larger space. */
  generate?: (settings: HandleSettings, attempt: number) => string;
}

/** The first of this attempt's random handles that nobody has, that is not held, and that is not blocked. */
async function freeHandle(db: HandleDatabase, input: ResetHandleInput, attempt: number): Promise<string | null> {
  const draw = input.generate ?? generateHandle;
  const drawn = new Map<string, string>();
  for (let count = 0; count < DRAWS; count++) {
    const handle = draw(input.settings, attempt);
    drawn.set(foldHandle(handle), handle);
  }
  const folded = [...drawn.keys()];
  const taken = await Promise.all([
    db.selectFrom("pithyAuthHandles").select("folded").where("folded", "in", folded).execute(),
    db
      .selectFrom("pithyAuthHandleHolds")
      .select("folded")
      .where("folded", "in", folded)
      .where("expiresAt", ">", SQLiteDate.encode(input.now))
      .execute(),
    db.selectFrom("pithyAuthHandleBlocks").select("folded").where("folded", "in", folded).execute(),
  ]);
  for (const row of taken.flat()) drawn.delete(row.folded);
  return drawn.values().next().value ?? null;
}

/**
 * Take a handle away from its player: they get a random one, the old one is blocked, and their next change is free.
 *
 * One `d1.batch()`, so one transaction. Each write carries the same condition: the account still has the handle the
 * operator named, and the random one is still free. So either every write lands or none does, whatever the player or
 * anybody else does meanwhile. A reset that lost the random handle draws another; one that lost the named handle
 * is refused.
 */
export async function resetHandle(
  db: HandleDatabase,
  d1: D1Database,
  input: ResetHandleInput,
): Promise<{ handle: string }> {
  const { userId, handle: old, reason, now } = input;
  const oldFolded = foldHandle(old);
  const at = SQLiteDate.encode(now);
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const current = await currentHandle(db, userId);
    if (!current) throw new HandleNotSetError({ detail: `user ${userId} has no handle to reset` });
    if (current.handle !== old) throw new HandleChangedError({ detail: `user ${userId} no longer has that handle` });
    const handle = await freeHandle(db, input, attempt);
    if (handle === null) continue;
    const folded = foldHandle(handle);
    const owned = db.selectFrom("pithyAuthHandles").select("folded").where("folded", "=", folded);
    const held = liveHoldOn(db, folded, now).select("folded");
    const blocked = blockOn(db, folded);

    const block = db
      .insertInto("pithyAuthHandleBlocks")
      .columns(["folded", "handle", "reason", "blockedAt"])
      .expression(
        db
          .selectFrom("pithyAuthHandles")
          .select(["folded", "handle", sql<string>`${reason}`.as("reason"), sql<number>`${at}`.as("blockedAt")])
          .where("userId", "=", userId)
          .where("handle", "=", old)
          .where(({ and, not, exists }) => and([not(exists(owned)), not(exists(held)), not(exists(blocked))])),
      )
      .onConflict((conflict) => conflict.column("folded").doUpdateSet({ handle: old, reason, blockedAt: at }));
    const replace = db
      .updateTable("pithyAuthHandles")
      .set({ handle, folded, changedAt: null })
      .where("userId", "=", userId)
      .where("handle", "=", old)
      .where(({ and, not, exists }) => and([not(exists(owned)), not(exists(held)), not(exists(blocked))]));
    // A hold on the blocked handle would come back to life when an operator unblocks it.
    const release = db
      .deleteFrom("pithyAuthHandleHolds")
      .where("folded", "=", oldFolded)
      .where(({ exists }) => exists(blockOn(db, oldFolded)));

    const results = await d1.batch([block, replace, release].map((query) => prepared(d1, query.compile())));
    if ((results[1]?.meta.changes ?? 0) > 0) return { handle };
  }
  throw new HandleNoneFreeError({ detail: `no free handle in ${ATTEMPTS * DRAWS} draws for user ${userId}` });
}
