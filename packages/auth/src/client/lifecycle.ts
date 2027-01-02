// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { KitErrorCode } from "@pithy-sh/core/src/error/payload";
import { type AuthClientOptions, type AuthFailure, type AuthResult, getSession } from "./api";

/**
 * The two codes a refused account comes back with, for a screen to branch on.
 *
 * **Imported rather than spelled**, for the reason the sign-in screen imports `NEUTRAL_PROVIDER_REFUSAL`: a
 * literal in a copied screen and a literal in the Worker are a pair that can drift, and the drift shows as a
 * locked-out person landing on a sign-in form that says nothing. The type ties each to the kit's taxonomy, so
 * a rename there is a compile error here.
 *
 * Either arrives as a `PithyError` body's `code` from a JSON call, or as `?error=` on the screen a magic link
 * or a social sign-in returned to.
 */
export const ACCOUNT_SUSPENDED = "auth/account_suspended" satisfies KitErrorCode;

/** The code for an account inside its purge window. See {@link ACCOUNT_SUSPENDED}. */
export const ACCOUNT_DELETED = "auth/account_deleted" satisfies KitErrorCode;

/** Which of the two a code is, or `null` for anything else — a refusal a screen should not reroute. */
export function accountRefusal(code: string | null | undefined): "suspended" | "deleted" | null {
  if (code === ACCOUNT_SUSPENDED) return "suspended";
  if (code === ACCOUNT_DELETED) return "deleted";
  return null;
}

/** The message a suspension is refused with when nobody wrote a reason. The Worker sends it; {@link suspensionOf} drops it. */
export const UNEXPLAINED_SUSPENSION = "This account is suspended.";

/** What a refusal says about the suspension it stands for. */
export interface Suspension {
  /** Whether the account is a guest: nobody mailed it, and the session on this device is its only way back. */
  guest: boolean;
  /** The operator's reason, or `null` when none was written. */
  reason: string | null;
  /** When it ends by itself, ISO-8601, or `null` for one that lasts until it is lifted. */
  suspendedUntil: string | null;
}

/** The suspension a failure reports, or `null` when it is any other failure. */
export function suspensionOf(failure: AuthFailure): Suspension | null {
  if (failure.code !== ACCOUNT_SUSPENDED) return null;
  const until = failure.params?.suspendedUntil;
  return {
    guest: failure.params?.guest === true,
    reason: failure.message === UNEXPLAINED_SUSPENSION ? null : failure.message,
    suspendedUntil: typeof until === "string" && !Number.isNaN(Date.parse(until)) ? until : null,
  };
}

/** The account a device is signed in to, as a suspended screen needs to know it. */
export interface HeldAccount {
  /** Whether it is a guest, suspended or not. Signing a guest out loses its account, so a screen offers it no sign-out. */
  guest: boolean;
  /** Whether it may act now. */
  live: boolean;
  /** The suspension it is under, or `null`. */
  suspension: Suspension | null;
}

/**
 * Ask the Worker whose session this device holds, when that account may be the one refused.
 *
 * A failure is a Worker that could not say, and never means nobody is signed in: a screen that took it that way would
 * offer a guest the sign-out that loses its account.
 */
export async function heldAccount(options?: AuthClientOptions): Promise<AuthResult<HeldAccount>> {
  const read = await getSession(options);
  if (read.ok) {
    const user = read.value?.user;
    return { ok: true, value: { guest: user?.isAnonymous === true, live: user !== undefined, suspension: null } };
  }
  const suspension = suspensionOf(read.failure);
  if (suspension !== null) return { ok: true, value: { guest: suspension.guest, live: false, suspension } };
  if (accountRefusal(read.failure.code) !== null) return { ok: true, value: { guest: false, live: false, suspension } };
  return read;
}
