// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteBoolean, SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import { sql } from "kysely";
import { User } from "../data/betterAuth";
import type { AuthDatabase } from "../data/tables";
import { accountStanding, LifecycleColumns } from "../lifecycle/state";
import { sanitizeProfile } from "../profile/profile";

/** Where a guest stands, or null for an account that is no guest, is deleted or does not exist. */
export async function guestStanding(
  db: AuthDatabase,
  userId: string,
  now: Date = new Date(),
): Promise<"live" | "suspended" | null> {
  const row = await db
    .selectFrom("pithyAuthUsers")
    .select(["suspendedAt", "suspendedUntil", "deletedAt", "purgeAfter"])
    .where("id", "=", userId)
    .where("isGuest", "=", SQLiteBoolean.encode(true))
    .executeTakeFirst();
  if (!row) return null;
  const { state } = accountStanding(LifecycleColumns.parse(row), now);
  if (state === "deleted") return null;
  return state === "suspended" ? "suspended" : "live";
}

/** Whether this account is a guest that may still act. */
export async function isLiveGuest(db: AuthDatabase, userId: string, now?: Date): Promise<boolean> {
  return (await guestStanding(db, userId, now)) === "live";
}

/** A proven email, and the profile a provider sent with it. */
export interface ProvenEmail {
  readonly email: string;
  /** The provider's display name. Kept only where the guest has none. */
  readonly name?: string | null | undefined;
  /** The provider's picture. Kept only where the guest has none. */
  readonly image?: string | null | undefined;
  /** The locale sent with the sign-in, already checked by Better Auth. Kept only where the guest has none. */
  readonly locale?: string | null | undefined;
}

/**
 * Give a guest the email it proved, and say whether it took: the account keeps its id and is no longer a guest.
 *
 * One conditional statement decides it. False means the email belongs to somebody, or the account is no longer a
 * guest that may act, and nothing was written. Two guests proving one email at once cannot both take it: SQLite runs one
 * statement at a time, and the second finds the email held.
 */
export async function giveGuestEmail(
  db: AuthDatabase,
  guestId: string,
  proven: ProvenEmail,
  now: Date,
): Promise<boolean> {
  const email = proven.email.toLowerCase();
  const profile = { name: proven.name || undefined, image: proven.image || undefined };
  const safe = { ...profile, ...sanitizeProfile(profile) };
  const taken = await db
    .updateTable("pithyAuthUsers")
    .set({
      email,
      emailVerified: SQLiteBoolean.encode(true),
      isGuest: SQLiteBoolean.encode(false),
      updatedAt: User.shape.updatedAt.encode(now),
      ...(safe.name ? { name: sql<string>`case when name = '' then ${safe.name} else name end` } : {}),
      ...(proven.locale ? { locale: sql<string>`coalesce(locale, ${proven.locale})` } : {}),
      ...(safe.image ? { image: sql<string>`coalesce(image, ${safe.image})` } : {}),
    })
    .where("id", "=", guestId)
    .where("isGuest", "=", SQLiteBoolean.encode(true))
    .where("deletedAt", "is", null)
    // `accountStanding`'s rule: a suspension is over at the instant it names.
    .where((eb) => eb.or([eb("suspendedAt", "is", null), eb("suspendedUntil", "<=", SQLiteDate.encode(now))]))
    .where(({ not, exists, selectFrom }) =>
      not(exists(selectFrom("pithyAuthUsers as holder").select("holder.id").where("holder.email", "=", email))),
    )
    .executeTakeFirst();
  return Number(taken.numUpdatedRows) > 0;
}
