// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteBoolean, SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import { sql } from "kysely";
import type { AuthDatabase } from "../data/tables";
import { accountStanding, LifecycleColumns } from "./state";

/**
 * A suspended guest's sessions, held open for as long as the suspension stands.
 *
 * A guest has no email and no provider, so the session on its device is the only way back to its account. Ending it,
 * or letting it expire while every request is refused, would close the account for good. So a suspension moves a
 * guest's live sessions to one ordinary lifetime past its end, and a reinstatement brings them back to one lifetime
 * from now. Nothing has to run when a timed suspension ends: the sessions already say when they expire.
 *
 * **Held is not admitted.** Enforcement refuses the account on every request, whatever its session says.
 *
 * A session that had already expired is never revived. `updated_at` is left alone, because the inactivity clock
 * reads it as use.
 */

/** What a session of a suspension with no end expires at: the last instant whose text still sorts after every other. */
export const HELD_OPEN = "9999-12-31T23:59:59.999Z";

/** One session lifetime after `from`, as the column stores it. Never past {@link HELD_OPEN}: the column is compared as text. */
function lifetimeFrom(from: Date, sessionExpiresIn: number): string {
  const at = from.getTime() + sessionExpiresIn * 1000;
  return at >= Date.parse(HELD_OPEN) ? HELD_OPEN : new Date(at).toISOString();
}

/** When the sessions of a guest suspended until `until` expire. `sessionExpiresIn` is the configured lifetime in seconds. */
export function heldExpiry(until: Date | null, sessionExpiresIn: number): string {
  return until === null ? HELD_OPEN : lifetimeFrom(until, sessionExpiresIn);
}

/** The suspension a hold is for. The write matches only while this is still the one in force. */
export interface HeldSuspension {
  readonly userId: string;
  readonly suspendedAt: Date;
  readonly suspendedUntil: Date | null;
}

/** The statement that holds a guest's live sessions through `suspension`. It matches nothing for an account with an email. */
export function holdSessions(db: AuthDatabase, suspension: HeldSuspension, sessionExpiresIn: number, now: Date) {
  const until = suspension.suspendedUntil;
  return db
    .updateTable("pithyAuthSessions")
    .set({ expiresAt: heldExpiry(until, sessionExpiresIn) })
    .where("userId", "=", suspension.userId)
    .where("expiresAt", ">", now.toISOString())
    .where(({ exists, selectFrom }) =>
      exists(
        selectFrom("pithyAuthUsers")
          .select("pithyAuthUsers.id")
          .where("pithyAuthUsers.id", "=", suspension.userId)
          .where("isGuest", "=", SQLiteBoolean.encode(true))
          .where("deletedAt", "is", null)
          .where("suspendedAt", "=", SQLiteDate.encode(suspension.suspendedAt))
          .where("suspendedUntil", "is", until === null ? null : SQLiteDate.encode(until)),
      ),
    );
}

/**
 * The statement that gives a guest's held sessions one ordinary lifetime from `now`, run in the batch that lifts the
 * suspension, straight after the history row: `changes()` is that row's, so a lifting that matched nothing moves no
 * session.
 */
export function releaseSessions(db: AuthDatabase, userId: string, sessionExpiresIn: number, now: Date) {
  return db
    .updateTable("pithyAuthSessions")
    .set({ expiresAt: lifetimeFrom(now, sessionExpiresIn) })
    .where(sql<number>`changes()`, ">", 0)
    .where("userId", "=", userId)
    .where("expiresAt", ">", now.toISOString())
    .where(({ exists, selectFrom }) =>
      exists(
        selectFrom("pithyAuthUsers")
          .select("pithyAuthUsers.id")
          .where("pithyAuthUsers.id", "=", userId)
          .where("isGuest", "=", SQLiteBoolean.encode(true)),
      ),
    );
}

/**
 * Hold the sessions of a guest that is suspended now, and do nothing for anybody else.
 *
 * For a session written while a suspension was landing: a rotation past its check, or a refresh that read the row
 * before the hold and wrote its own expiry after. Run once that session is in the table, so either the suspension's own
 * hold saw it or this one does.
 */
export async function holdSuspendedGuest(
  db: AuthDatabase,
  userId: string,
  sessionExpiresIn: number,
  now: Date,
): Promise<void> {
  const row = await db
    .selectFrom("pithyAuthUsers")
    .select(["suspendedAt", "suspendedUntil", "deletedAt", "purgeAfter"])
    .where("id", "=", userId)
    .where("isGuest", "=", SQLiteBoolean.encode(true))
    .where("suspendedAt", "is not", null)
    .executeTakeFirst();
  if (!row) return;
  const columns = LifecycleColumns.parse(row);
  const standing = accountStanding(columns, now);
  if (standing.state !== "suspended" || !columns.suspendedAt) return;
  const suspension = { userId, suspendedAt: columns.suspendedAt, suspendedUntil: standing.until };
  await holdSessions(db, suspension, sessionExpiresIn, now).execute();
}
