// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { AuthContext } from "better-auth";
import { addOAuthServerContext } from "better-auth/api";
import type { AuthDatabase } from "../data/tables";
import { giveGuestEmail, guestStanding, isLiveGuest, type ProvenEmail } from "./account";
import { GUEST_SIGN_IN_PATH } from "./paths";
import type { GuestMerge, GuestSeam } from "./seam";

/** The key a guest's id travels under in the OAuth state, which only the server writes. */
const STATE_KEY = "pithyGuestId";

type InternalAdapter = AuthContext["internalAdapter"];

/** The part of an endpoint's context the flow reads, and the adapter it replaces for that one request. */
interface FlowContext {
  context: { internalAdapter: InternalAdapter };
}

/** End every session an account holds, but one when it is named. Better Auth's adapter deletes each, so listeners hear. */
export async function endSessions(
  db: AuthDatabase,
  adapter: Pick<InternalAdapter, "deleteSession">,
  userId: string,
  except?: string,
): Promise<void> {
  const rows = await db.selectFrom("pithyAuthSessions").select("token").where("userId", "=", userId).execute();
  for (const { token } of rows) {
    if (token !== except) await adapter.deleteSession(token);
  }
}

/** Delete the guest and end its sessions, or undo the session that would have replaced them and refuse. */
export async function finishMerge(
  db: AuthDatabase,
  guests: GuestSeam,
  adapter: Pick<InternalAdapter, "deleteSession">,
  merge: GuestMerge,
  sessionToken: string,
): Promise<void> {
  try {
    await guests.retire(merge);
  } catch (failure) {
    await adapter.deleteSession(sessionToken);
    throw failure;
  }
  await endSessions(db, adapter, merge.guestId);
}

/**
 * What a sign-in does when a guest makes it: gives the guest the email it proved, or moves the device to the account
 * that already has it. One per request, like the instance that holds it.
 *
 * Nothing here decides whether an email was proved. Better Auth does, by creating the user or the session of its
 * owner, and the provider gate does for a provider. This only acts on that.
 */
export interface GuestFlow {
  /** Whether this composition has guests at all. Off, every other member does nothing. */
  readonly enabled: boolean;
  /** Whether Better Auth may create this user with an unverified email: a guest, made by the guest sign-in. */
  admits(user: Record<string, unknown>, path: string | undefined): boolean;
  /** Before a social sign-in: carry the caller's guest to the provider's callback. */
  startingProvider(): Promise<void>;
  /** Before a code sign-in: have the account Better Auth would create be the caller's guest instead. */
  startingCode(ctx: FlowContext): Promise<void>;
  /**
   * The guest a provider sign-in belongs to, from its OAuth state, or from this request when there is none. The state
   * outlives the session that started it, so the guest may have been suspended since.
   */
  providerGuest(
    state: { serverContext?: unknown } | null,
  ): Promise<{ readonly id: string; readonly suspended: boolean } | null>;
  /** Give a guest the email a provider verified. False when somebody has it. */
  give(guestId: string, proven: ProvenEmail): Promise<boolean>;
  /** The next session this request makes takes this guest's place. */
  join(guestId: string): void;
  /** Before a session is written. Runs the app's hook when the session takes a guest's place. */
  sessionStarting(userId: string, deletionOnly: boolean): Promise<void>;
  /** After it is written. Deletes the guest it replaced, or ends the sessions the account held as a guest. */
  sessionStarted(session: { token: string; userId: string }, adapter: InternalAdapter): Promise<void>;
}

/** Build the flow. With no seam, guests are off. */
export function guestFlow(db: AuthDatabase, guests: GuestSeam | undefined): GuestFlow {
  let candidate: string | null = null;
  let joining: string | null = null;
  let given: string | null = null;

  const give = async (guestId: string, proven: ProvenEmail): Promise<boolean> => {
    if (!guests || !(await giveGuestEmail(db, guestId, proven, new Date()))) return false;
    given = guestId;
    joining = null;
    await guests.emailAdded(guestId);
    return true;
  };

  return {
    enabled: guests !== undefined,
    admits: (user, path) => guests !== undefined && path === GUEST_SIGN_IN_PATH && user.isAnonymous === true,
    startingProvider: async () => {
      candidate = (await guests?.caller()) ?? null;
      if (candidate !== null) await addOAuthServerContext({ [STATE_KEY]: candidate });
    },
    startingCode: async (ctx) => {
      const guestId = (await guests?.caller()) ?? null;
      if (guestId === null) return;
      // Better Auth signs in the email's owner once the code is right, and that session takes the guest's place.
      joining = guestId;
      const adapter = ctx.context.internalAdapter;
      const createUser = async (...[user, ...rest]: Parameters<InternalAdapter["createUser"]>) => {
        if (user.emailVerified !== true || typeof user.email !== "string") return adapter.createUser(user, ...rest);
        const kept = await give(guestId, {
          email: user.email,
          name: user.name,
          image: user.image,
          locale: typeof user.locale === "string" ? user.locale : null,
        });
        // Not kept: somebody took the email since Better Auth looked, and their account is the one to sign in to.
        const holder = kept
          ? await adapter.findUserById(guestId)
          : (await adapter.findUserByEmail(user.email.toLowerCase()))?.user;
        return holder ?? adapter.createUser(user, ...rest);
      };
      ctx.context.internalAdapter = { ...adapter, createUser } as InternalAdapter;
    },
    providerGuest: async (state) => {
      if (!guests) return null;
      if (state === null) return candidate === null ? null : { id: candidate, suspended: false };
      const named = (state.serverContext as Record<string, unknown> | null | undefined)?.[STATE_KEY];
      const standing = typeof named === "string" ? await guestStanding(db, named) : null;
      return standing === null ? null : { id: String(named), suspended: standing === "suspended" };
    },
    give,
    join: (guestId) => {
      joining = guestId;
    },
    sessionStarting: async (userId, deletionOnly) => {
      if (!guests || joining === null) return;
      // A session that may only delete a suspended account is no place to move anybody. Neither is the guest's own.
      if (deletionOnly || userId === joining || !(await isLiveGuest(db, joining))) {
        joining = null;
        return;
      }
      await guests.move({ guestId: joining, accountId: userId });
    },
    sessionStarted: async (session, adapter) => {
      if (!guests) return;
      if (given === session.userId) await endSessions(db, adapter, given, session.token);
      if (joining === null) return;
      const merge = { guestId: joining, accountId: session.userId };
      joining = null;
      await finishMerge(db, guests, adapter, merge, session.token);
    },
  };
}
