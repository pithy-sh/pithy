// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { AuthContext } from "better-auth";
import { addOAuthServerContext } from "better-auth/api";
import type { AuthDatabase } from "../data/tables";
import { type SignInAdmission, signInAdmission } from "../lifecycle/enforce";
import { giveGuestEmail, guestStanding, isLiveGuest, type ProvenEmail } from "./account";
import { guestMergeFailed } from "./errors";
import { GUEST_SIGN_IN_PATH } from "./paths";
import type { GuestMerge, GuestSeam } from "./seam";

/** The key a guest's id travels under in the OAuth state, which only the server writes. */
const STATE_KEY = "pithyGuestId";

type InternalAdapter = AuthContext["internalAdapter"];

/** The part of an endpoint's context the flow reads, and the adapter it replaces for that one request. */
interface FlowContext {
  context: { internalAdapter: InternalAdapter };
}

/** Who a provider says a guest is. */
export interface ProviderIdentity extends ProvenEmail {
  readonly providerId: string;
  /** The person's id at that provider. */
  readonly accountId: string;
  /** Whether the provider itself verified the email. */
  readonly emailVerified: boolean;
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

/**
 * Delete the guest and end its sessions. When it cannot be deleted, undo the session that would have replaced them, run
 * `undo` for whatever else the sign-in wrote, and refuse. Once the guest is gone nothing is undone: the account is the
 * only one left to sign in to.
 */
export async function finishMerge(
  db: AuthDatabase,
  guests: GuestSeam,
  adapter: Pick<InternalAdapter, "deleteSession">,
  merge: GuestMerge,
  sessionToken: string,
  undo: () => Promise<void> = async () => undefined,
): Promise<void> {
  try {
    await guests.retire(merge);
  } catch (failure) {
    try {
      await adapter.deleteSession(sessionToken);
    } finally {
      await undo();
    }
    throw failure;
  }
  await endSessions(db, adapter, merge.guestId);
}

/**
 * What a sign-in does when a guest makes it: gives the guest the email it proved, or moves the device to the account
 * that already has it. One per request, like the instance that holds it.
 *
 * For a code, Better Auth decides that the email was proved, by creating the user or the session of its owner. For a
 * provider, {@link GuestFlow.signInWithProvider} reads the provider's own verified flag.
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
  /** How far a sign-in to this account may go, for a caller that decides it before anything is written. */
  admission(accountId: string): Promise<SignInAdmission>;
  /**
   * Settle a guest's provider sign-in before Better Auth writes anything: give the guest the email, or run the app's
   * hook for the account the sign-in opens. Throws what refuses that account, and `auth/guest_merge_failed`.
   *
   * Answers null when the sign-in may go on. Otherwise the provider proved nothing, and the answer says whether the
   * email has an account, for the audit trail only.
   */
  signInWithProvider(
    guestId: string,
    identity: ProviderIdentity,
    adapter: Pick<InternalAdapter, "findAccountOwnerByKey" | "findUserByEmail">,
  ): Promise<{ readonly accountExists: boolean } | null>;
  /** After a provider is linked to an account. Remembered when a guest's sign-in did it, for {@link undo}. */
  linked(linkId: string): void;
  /** Remove the providers this request linked for a guest that was then kept. */
  undo(adapter: Pick<InternalAdapter, "deleteAccount">): Promise<void>;
  /** Before a session is written. Runs the app's hook when the session takes a guest's place and it has not run yet. */
  sessionStarting(userId: string, admission: "open" | "deletion-only"): Promise<void>;
  /** After it is written. Deletes the guest it replaced, or ends the sessions the account held as a guest. */
  sessionStarted(session: { token: string; userId: string }, adapter: InternalAdapter): Promise<void>;
}

/** Build the flow for one request and its headers. With no seam, guests are off. */
export function guestFlow(db: AuthDatabase, guests: GuestSeam | undefined, headers?: Headers): GuestFlow {
  let candidate: string | null = null;
  /** The guest the next session replaces, and the account the hook has run for, or null while it has not. */
  let joining: { readonly guestId: string; readonly movedTo: string | null } | null = null;
  let given: string | null = null;
  const links: string[] = [];

  const admission = (accountId: string) => signInAdmission(db, accountId, headers, new Date());

  /** Run the hook for the account a provider sign-in is about to open. */
  const join = async (guestId: string, accountId: string): Promise<void> => {
    const admitted = await admission(accountId);
    if (admitted instanceof PithyError) throw admitted;
    if (!guests || admitted !== "open" || accountId === guestId || !(await isLiveGuest(db, guestId))) return;
    await guests.move({ guestId, accountId });
    joining = { guestId, movedTo: accountId };
  };

  const undo: GuestFlow["undo"] = async (adapter) => {
    for (const id of links.splice(0)) await adapter.deleteAccount(id);
  };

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
      joining = { guestId, movedTo: null };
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
    admission,
    signInWithProvider: async (guestId, identity, adapter) => {
      // The account the provider is on comes first, as it does for Better Auth, whatever email it now reports.
      const attached = identity.accountId.trim() ? await adapter.findAccountOwnerByKey(identity) : null;
      if (attached !== null) {
        if (attached.kind === "owned") await join(guestId, attached.user.id);
        return null;
      }
      const holder = async () => (await adapter.findUserByEmail(identity.email.toLowerCase()))?.user;
      let owner = await holder();
      if (!identity.emailVerified) return { accountExists: owner !== undefined };
      // Given even where this provider may open no account: the guest's is open already.
      if (owner === undefined && (await give(guestId, identity))) return null;
      // Somebody took the email between the two statements, and theirs is the account to sign in to.
      owner ??= await holder();
      if (owner?.emailVerified !== true) return { accountExists: owner !== undefined };
      await join(guestId, owner.id);
      return null;
    },
    linked: (linkId) => {
      if (joining !== null && joining.movedTo !== null) links.push(linkId);
    },
    undo,
    sessionStarting: async (userId, admitted) => {
      if (!guests || joining === null) return;
      const { guestId, movedTo } = joining;
      // A session that may only delete a suspended account is no place to move anybody. Neither is the guest's own.
      if (admitted === "deletion-only" || userId === guestId) {
        joining = null;
        return;
      }
      if (movedTo === userId) return;
      // What the guest had is under the other account by now, so this session must not open.
      if (movedTo !== null) {
        throw guestMergeFailed(`guest ${guestId} was moved to ${movedTo}, and the sign-in opened ${userId}`);
      }
      if (!(await isLiveGuest(db, guestId))) {
        joining = null;
        return;
      }
      await guests.move({ guestId, accountId: userId });
    },
    sessionStarted: async (session, adapter) => {
      if (!guests) return;
      if (given === session.userId) await endSessions(db, adapter, given, session.token);
      if (joining === null) return;
      const merge = { guestId: joining.guestId, accountId: session.userId };
      joining = null;
      await finishMerge(db, guests, adapter, merge, session.token, () => undo(adapter));
    },
  };
}
