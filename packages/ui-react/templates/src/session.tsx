import type { AuthSession, AuthUser } from "@pithy-sh/auth/src/client/api";
import { signOut as endSession, getSession as readSession } from "@pithy-sh/auth/src/client/api";
import { accountRefusal, type HeldAccount, heldAccount } from "@pithy-sh/auth/src/client/lifecycle";
import type { KitErrorCode } from "@pithy-sh/core/src/error/payload";
import { useAction } from "@pithy-sh/ui-core/src/action";
import { useRead } from "@pithy-sh/ui-core/src/read";
import { type ScreenRole, screenPath } from "@pithy-sh/ui-core/src/routes";
import { useRef, useState } from "react";
import { authConfig } from "./pithy-config";
import { routeTable } from "./router";

/**
 * Session state, read from the server.
 *
 * COOKIE/SESSION, NOT BEARER. The SPA is same-origin with its worker, so the session rides an
 * httpOnly cookie: no access token, no refresh token, no credential in localStorage or sessionStorage, and
 * no rotation logic here. JavaScript cannot read the cookie, so XSS has nothing to steal.
 *
 * **The requests themselves are not in this file, and that is deliberate.** Pithy wrote this file once
 * and may never rewrite it — it is yours now — so a `fetch` written here would freeze the base-path
 * join, the cookie mode and the failure handling into your repository on the day you scaffolded. They
 * live in `@pithy-sh/auth/src/client/api`, which is the one place that knows how a browser program
 * asks this worker an auth question, and which upgrades with a minor release. Same-origin and CSRF are
 * its problem, not this screen's.
 */

/** The signed-in user, as the session route returns them. */
export type SessionUser = AuthUser;

/** A live session, or `null` when nobody is signed in. */
export type Session = AuthSession;

/** Where the auth routes are, for every call this file makes. */
const client = { basePath: authConfig.basePath };

/**
 * The current session, or `null`.
 *
 * Never throws. A worker that could not be reached, or answered with something unreadable, reads as
 * signed out here — which is a decision this file makes rather than one the package makes for it. If
 * you would rather show "we couldn't check" than a sign-in form, read `result.failure` instead.
 */
export async function getSession(): Promise<Session> {
  if (!authConfig.enabled) return null;
  const result = await readSession(client);
  return result.ok ? result.value : null;
}

/**
 * The screen for an account that may not act, from the code its refusal carried — or `null` for any other
 * code, which a screen leaves alone.
 *
 * A magic link and a social sign-in come back with the code as `?error=`, and a JSON call carries it as the
 * refusal's `code`. Either way the question is the same, so it is asked here once: the callback and the
 * sign-in screen both route through it, by role, so renaming either destination moves every way there.
 */
export function refusedAccountScreen(code: string | null | undefined): ScreenRole | null {
  const refused = accountRefusal(code);
  if (refused === "suspended") return "account-suspended";
  if (refused === "deleted") return "account-deleted";
  return null;
}

/** The code the worker refuses a request with when it carries no live session: one already ended is ended. */
const NO_SESSION = "auth/invalid_token" satisfies KitErrorCode;

/**
 * End the session server-side, and answer whether it ended.
 *
 * The cookie is httpOnly, so only the worker can clear it: the session has ended only when the worker took the
 * sign-out, or refused it for want of a session, and a read then answers nobody. A read that fails is no answer.
 */
export async function signOut(): Promise<boolean> {
  const ended = await endSession(client);
  if (!ended.ok && ended.failure.code !== NO_SESSION) return false;
  const read = await readSession(client);
  return read.ok && read.value === null;
}

/** What {@link useSignOut} gives a screen. */
export interface SignOut {
  /** Sign out. Resolves once the page is leaving, or once the failure is set. Never rejects. */
  readonly run: () => Promise<void>;
  /** Whether a sign-out is in flight. */
  readonly pending: boolean;
  /** Why the last sign-out did not finish, or `null`. Render it: the person is still signed in. */
  readonly failure: Error | null;
}

/**
 * {@link signOut}, then the sign-in screen by a document load, so nothing the old session's screens held survives.
 * A sign-out that did not end the session leaves the person where they are, with `failure` set.
 */
export function useSignOut(): SignOut {
  const action = useAction(async () => {
    if (!(await signOut())) throw new Error("The session did not end.");
    // Where "the sign-in screen" is comes from the screen itself, never a literal here.
    window.location.assign(screenPath(await routeTable(), "sign-in"));
  });
  return { run: action.run, pending: action.pending, failure: action.failure };
}

/** What {@link useHeldAccount} gives the suspended screen. */
export interface HeldAccountRead {
  /** The account as last answered, or `null` until the worker has said. Nothing may be assumed of it before then. */
  readonly account: HeldAccount | null;
  /** Whether the worker is being asked. */
  readonly loading: boolean;
  /** Why the worker could not say, or `null`. */
  readonly failure: Error | null;
  /**
   * Whether the last {@link HeldAccountRead.check} left this screen nothing to say: the account may act, or it was a
   * guest's and this device no longer holds it. Leave for home.
   */
  readonly back: boolean;
  /** Ask again. */
  readonly check: () => void;
}

/** The account this browser is signed in to, for a screen that must not sign a guest out. */
export function useHeldAccount(): HeldAccountRead {
  const [checking, setChecking] = useState(false);
  // An answer that names nobody does not say who was here, so an earlier one that named a guest is remembered.
  const wasGuest = useRef(false);
  const read = useRead("held-account", async () => {
    const held = await heldAccount(client);
    if (!held.ok) throw new Error(held.failure.code);
    const { guest, live, suspension } = held.value;
    wasGuest.current ||= guest;
    return { account: held.value, leave: live || (wasGuest.current && !guest && suspension === null) };
  });
  return {
    account: read.value?.account ?? null,
    loading: read.loading,
    failure: read.failure,
    back: checking && !read.loading && read.failure === null && read.value?.leave === true,
    check: () => {
      setChecking(true);
      read.refresh();
    },
  };
}

/** The session as component state, plus a `refresh` for after a sign-in completes. */
export function useSession(): { session: Session; loading: boolean; refresh: () => void } {
  const read = useRead("session", getSession);
  return { session: read.value ?? null, loading: read.loading, refresh: read.refresh };
}

/** The query parameter a sign-in carries the request it should resume in. */
export const RESUME_PARAM = "resume";

/**
 * The path the browser would load for `path`, when that load stays on `origin` — or `null`. It is resolved with the
 * URL parser the browser itself uses rather than inspected by hand: that parser drops tab, CR and LF before it reads,
 * so `"/\t/evil.test"` is a protocol-relative URL to it, and a check on the raw characters would wave it through.
 */
function ownPath(path: string, origin: string): string | null {
  if (!path.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(path, origin);
  } catch {
    return null;
  }
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : null;
}

/**
 * Where this screen's sign-in should resume, read off its own URL — or `null`. The consent screen sends somebody to
 * sign in with the authorization request it stopped at, so the sign-in picks up where it left off rather than landing
 * on home. A path on this origin and nothing else, carried in the URL rather than stored anywhere: it is the
 * authorization request the application already made, and the server signs and checks it again on arrival.
 */
export function resumeTarget(
  search: string = window.location.search,
  origin: string = window.location.origin,
): string | null {
  const path = new URLSearchParams(search).get(RESUME_PARAM);
  return path === null ? null : ownPath(path, origin);
}

/** `?resume=…` to carry a sign-in's resume target onward — onto a callback URL — or the empty string. */
export function resumeQuery(search: string = window.location.search): string {
  const target = resumeTarget(search);
  return target === null ? "" : `?${new URLSearchParams({ [RESUME_PARAM]: target })}`;
}

/** After a sign-in: go where the URL says to resume. `true` when the browser is leaving for it. */
export function resumeAfterSignIn(): boolean {
  const target = resumeTarget();
  if (target === null) return false;
  // A document load, because the authorization endpoint is the Worker's, not a screen in this app.
  window.location.assign(target);
  return true;
}

/** The key the code screen's address waits under in this tab's session storage. */
const OTP_ADDRESS_KEY = "pithy.auth.otp-address";

/** The address, held in memory too: a private window may refuse session storage. */
let otpAddress: string | null = null;

/** The slice of the Web Storage API the held address uses. */
interface TabStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** This tab's session storage, or `null` where there is none or it refuses to be read. */
function tabStorage(): TabStorage | null {
  try {
    return (globalThis as { sessionStorage?: TabStorage }).sessionStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Hand the code screen the address a code was sent to, before going there.
 *
 * **Never in the URL.** A path or a query string is written to every request log between the browser and the
 * Worker the moment a reload, a bookmark or a shared link sends it, so the address waits in memory and in this
 * tab's session storage instead. A reload of the code screen keeps it; a new tab, a bookmark or a link somebody
 * else opens does not, and the screen goes back to sign-in.
 */
export function holdOtpAddress(email: string): void {
  otpAddress = email;
  try {
    tabStorage()?.setItem(OTP_ADDRESS_KEY, email);
  } catch {
    // Storage refused: memory still holds it for this page.
  }
}

/** The address the code screen was handed, or `null`. */
export function heldOtpAddress(): string | null {
  if (otpAddress !== null) return otpAddress;
  try {
    return tabStorage()?.getItem(OTP_ADDRESS_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Forget the held address, once the code has done its work. */
export function releaseOtpAddress(): void {
  otpAddress = null;
  try {
    tabStorage()?.removeItem(OTP_ADDRESS_KEY);
  } catch {
    // Nothing to forget.
  }
}
