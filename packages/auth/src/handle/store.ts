// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import { SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import type { ModerationVerdict } from "@pithy-sh/core/src/moderation/moderator";
import { type CompiledQuery, sql } from "kysely";
import { HandleHold, UserHandle } from "../data/handle";
import type { HandleDatabase } from "../data/tables";
import type { HandleSettings } from "./config";
import { HandleCooldownError, HandleInReviewError, HandleRejectedError, HandleTakenError } from "./errors";
import { assertHandleRule, foldHandle } from "./rule";

/**
 * Reading and writing public handles: the rule, the moderator, the cooldown and the hold, over `pithy_auth_handles`
 * and `pithy_auth_handle_holds`.
 *
 * A write is one `d1.batch()`, so it is one transaction: the stale holds go, the caller's own hold on the handle
 * they are taking back goes, the handle is written only while nobody else holds it, and the handle it replaces is
 * held for them only once it is. The unique index on the folded form refuses a second account the same handle,
 * whatever two requests race.
 */

const HOUR = 3_600_000;

/** How many ids one lookup statement binds. D1 allows 100 bound parameters a statement. */
const IDS_PER_STATEMENT = 90;

/** An account's handle, and when it may change next: null when it may change now. */
export interface OwnHandle {
  handle: string | null;
  changeableAt: Date | null;
}

/** What setting a handle takes. */
export interface SetHandleInput {
  userId: string;
  handle: string;
  settings: HandleSettings;
  now: Date;
  /** Check the handle through the text moderator, as a `handle`. */
  moderate: (text: string) => Promise<ModerationVerdict>;
}

function cooldown(settings: HandleSettings): number {
  return settings.cooldownHours * HOUR;
}

/** When a handle last changed at `changedAt` may change again, or null when it may now. */
function changeableAt(changedAt: Date | null, settings: HandleSettings, now: Date): Date | null {
  if (changedAt === null) return null;
  const next = new Date(changedAt.getTime() + cooldown(settings));
  return next.getTime() > now.getTime() ? next : null;
}

function prepared(d1: D1Database, compiled: CompiledQuery): D1PreparedStatement {
  return d1.prepare(compiled.sql).bind(...(compiled.parameters as unknown[]));
}

async function currentHandle(db: HandleDatabase, userId: string): Promise<UserHandle | null> {
  const row = await db.selectFrom("pithyAuthHandles").selectAll().where("userId", "=", userId).executeTakeFirst();
  return row ? UserHandle.parse(row) : null;
}

/** The hold on a folded handle that has not ended at `now`, or null. */
async function liveHold(db: HandleDatabase, folded: string, now: Date): Promise<HandleHold | null> {
  const row = await db
    .selectFrom("pithyAuthHandleHolds")
    .selectAll()
    .where("folded", "=", folded)
    .where("expiresAt", ">", SQLiteDate.encode(now))
    .executeTakeFirst();
  return row ? HandleHold.parse(row) : null;
}

/** An account's handle and when it may next change. */
export async function readOwnHandle(
  db: HandleDatabase,
  userId: string,
  settings: HandleSettings,
  now: Date,
): Promise<OwnHandle> {
  const current = await currentHandle(db, userId);
  if (!current) return { handle: null, changeableAt: null };
  return { handle: current.handle, changeableAt: changeableAt(current.changedAt, settings, now) };
}

/**
 * Set an account's handle.
 *
 * The rule first, then whether it may change, whether it is free, and the moderator last, so a refusal costs no
 * moderator call it did not need. The first set is free and starts no cooldown; every change after it waits out
 * the cooldown from the one before. Taking back a handle given up inside its hold is never refused for the
 * cooldown and does not restart it. The handle a change gives up is held for the cooldown, for its previous owner.
 *
 * A take-back undoes the change, and nothing more. The handle it gives up is held for nobody, and only until the hold
 * it took back would have ended, so it cannot be taken back in turn: switching back and forth is refused, no take-back
 * renews a hold, and an account never keeps more than the one handle its last change gave up.
 */
export async function setHandle(db: HandleDatabase, d1: D1Database, input: SetHandleInput): Promise<OwnHandle> {
  const { userId, handle, settings, now } = input;
  assertHandleRule(handle, settings);
  const folded = foldHandle(handle);
  const current = await currentHandle(db, userId);
  if (current?.handle === handle) {
    return { handle, changeableAt: changeableAt(current.changedAt, settings, now) };
  }
  const hold = await liveHold(db, folded, now);
  /** The caller's own hold on the handle they are taking back, or null when this is no take-back. */
  const reclaimed = hold?.userId === userId ? hold : null;
  const reclaim = reclaimed !== null;
  if (hold !== null && !reclaim) {
    throw new HandleTakenError({ detail: `folded handle "${folded}" is held until ${hold.expiresAt.toISOString()}` });
  }
  if (current && !reclaim) {
    const next = changeableAt(current.changedAt, settings, now);
    if (next !== null) throw new HandleCooldownError({ changeableAt: next, detail: `user ${userId}` });
  }
  const owner = await db
    .selectFrom("pithyAuthHandles")
    .select("userId")
    .where("folded", "=", folded)
    .where("userId", "!=", userId)
    .executeTakeFirst();
  if (owner) throw new HandleTakenError({ detail: `folded handle "${folded}" belongs to another account` });

  const verdict = await input.moderate(handle);
  if (verdict.verdict === "reject") {
    throw new HandleRejectedError({ reason: verdict.reason, detail: `moderator rejected a handle for user ${userId}` });
  }
  if (verdict.verdict === "review") {
    throw new HandleInReviewError({ detail: `moderator answered review (${verdict.reason}) for user ${userId}` });
  }

  const at = SQLiteDate.encode(now);
  const changedAt = current === null ? null : reclaim ? current.changedAt : now;
  const encodedChangedAt = changedAt === null ? null : SQLiteDate.encode(changedAt);
  const unheld = db
    .selectFrom("pithyAuthHandleHolds")
    .select("folded")
    .where("folded", "=", folded)
    .where("expiresAt", ">", at);
  const write = current
    ? db
        .updateTable("pithyAuthHandles")
        .set({ handle, folded, changedAt: encodedChangedAt })
        .where("userId", "=", userId)
        .where("folded", "=", current.folded)
        .where(({ not, exists }) => not(exists(unheld)))
    : db
        .insertInto("pithyAuthHandles")
        .columns(["userId", "handle", "folded", "setAt", "changedAt"])
        .expression(
          db
            .selectNoFrom([
              sql<string>`${userId}`.as("userId"),
              sql<string>`${handle}`.as("handle"),
              sql<string>`${folded}`.as("folded"),
              sql<number>`${at}`.as("setAt"),
              sql<null>`null`.as("changedAt"),
            ])
            .where(({ not, exists }) => not(exists(unheld))),
        );
  const statements = [
    db.deleteFrom("pithyAuthHandleHolds").where("expiresAt", "<=", at),
    db.deleteFrom("pithyAuthHandleHolds").where("folded", "=", folded).where("userId", "=", userId),
    write,
  ].map((query) => prepared(d1, query.compile()));
  if (current && current.folded !== folded) {
    // A change holds what it gives up for its owner, for the cooldown. A take-back holds it for nobody, until the
    // hold it took back would have ended: renewing it, or holding it for the owner, would let them switch forever.
    const heldFor = reclaim ? null : userId;
    const expiresAt = SQLiteDate.encode(reclaimed ? reclaimed.expiresAt : new Date(now.getTime() + cooldown(settings)));
    const holdGivenUp = db
      .insertInto("pithyAuthHandleHolds")
      .columns(["folded", "userId", "expiresAt"])
      .expression(
        db
          .selectFrom("pithyAuthHandles")
          .select([
            sql<string>`${current.folded}`.as("folded"),
            sql<string | null>`${heldFor}`.as("userId"),
            sql<number>`${expiresAt}`.as("expiresAt"),
          ])
          .where("userId", "=", userId)
          .where("folded", "=", folded),
      )
      .onConflict((conflict) => conflict.column("folded").doUpdateSet({ userId: heldFor, expiresAt }));
    statements.push(prepared(d1, holdGivenUp.compile()));
  }

  let written: number;
  try {
    const results = await d1.batch(statements);
    written = results[2]?.meta.changes ?? 0;
  } catch (error) {
    if (error instanceof Error && /UNIQUE/.test(error.message)) {
      throw new HandleTakenError({ detail: `folded handle "${folded}" was taken by a concurrent write` });
    }
    throw error;
  }
  if (written === 0) {
    throw new HandleTakenError({ detail: `folded handle "${folded}" was held or changed by a concurrent write` });
  }
  return { handle, changeableAt: changeableAt(changedAt, settings, now) };
}

/** Whether a handle is taken: its owner's handle as shown, or the asked handle marked held, or null when free. */
export async function lookupHandle(
  db: HandleDatabase,
  handle: string,
  now: Date,
): Promise<{ handle: string; held: boolean } | null> {
  const folded = foldHandle(handle);
  const row = await db.selectFrom("pithyAuthHandles").select("handle").where("folded", "=", folded).executeTakeFirst();
  if (row) return { handle: row.handle, held: false };
  return (await liveHold(db, folded, now)) ? { handle, held: true } : null;
}

/** Each id's handle, for every id that has one. */
export async function handlesOf(db: HandleDatabase, userIds: readonly string[]): Promise<Map<string, string>> {
  const unique = [...new Set(userIds)];
  const chunks: string[][] = [];
  for (let start = 0; start < unique.length; start += IDS_PER_STATEMENT) {
    chunks.push(unique.slice(start, start + IDS_PER_STATEMENT));
  }
  const pages = await Promise.all(
    chunks.map((chunk) =>
      db.selectFrom("pithyAuthHandles").select(["userId", "handle"]).where("userId", "in", chunk).execute(),
    ),
  );
  return new Map(pages.flat().map((row) => [row.userId, row.handle]));
}

/** What an account's export holds about its handle. */
export interface HandleExport {
  handle: string;
  setAt: string;
  changedAt: string | null;
  held: { folded: string; expiresAt: string }[];
}

/** An account's handle, when it was set and changed, and every hold kept for it; null when it has none. */
export async function exportHandle(db: HandleDatabase, userId: string): Promise<HandleExport | null> {
  const current = await currentHandle(db, userId);
  if (!current) return null;
  const holds = await db
    .selectFrom("pithyAuthHandleHolds")
    .selectAll()
    .where("userId", "=", userId)
    .orderBy("folded", "asc")
    .execute();
  return {
    handle: current.handle,
    setAt: current.setAt.toISOString(),
    changedAt: current.changedAt?.toISOString() ?? null,
    held: holds.map((row) => {
      const hold = HandleHold.parse(row);
      return { folded: hold.folded, expiresAt: hold.expiresAt.toISOString() };
    }),
  };
}

/**
 * The statements that erase an account's handle, for the purge's one batch: every hold kept for it loses its owner,
 * its handle is held for nobody for the cooldown, and its handle row goes. No row names the account after them.
 */
export function eraseHandleStatements(
  db: HandleDatabase,
  d1: D1Database,
  userId: string,
  now: Date,
  settings: HandleSettings,
): D1PreparedStatement[] {
  const expiresAt = SQLiteDate.encode(new Date(now.getTime() + cooldown(settings)));
  return [
    db.updateTable("pithyAuthHandleHolds").set({ userId: null }).where("userId", "=", userId),
    db
      .insertInto("pithyAuthHandleHolds")
      .columns(["folded", "userId", "expiresAt"])
      .expression(
        db
          .selectFrom("pithyAuthHandles")
          .select(["folded", sql<null>`null`.as("userId"), sql<number>`${expiresAt}`.as("expiresAt")])
          .where("userId", "=", userId),
      )
      .onConflict((conflict) => conflict.column("folded").doUpdateSet({ userId: null, expiresAt })),
    db.deleteFrom("pithyAuthHandles").where("userId", "=", userId),
  ].map((query) => prepared(d1, query.compile()));
}
