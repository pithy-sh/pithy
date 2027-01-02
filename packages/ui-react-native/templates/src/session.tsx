import type { AuthFailure, AuthGate, AuthSession, AuthUser, GuestEmailConfirmed } from "@pithy-sh/auth/src/client/api";
import {
  AUTH_UNREACHABLE,
  AUTH_UNREADABLE,
  callAuth,
  confirmGuestEmail as confirmEmail,
  signOut as endSession,
  signInAsGuest as openGuest,
  getSession as readSession,
} from "@pithy-sh/auth/src/client/api";
import { createHandoffVerifier, exchangeHandoff, handoffCallbackURL } from "@pithy-sh/auth/src/client/handoff";
import { accountRefusal, type HeldAccount, heldAccount, suspensionOf } from "@pithy-sh/auth/src/client/lifecycle";
import type { KitErrorCode } from "@pithy-sh/core/src/error/payload";
import { useAction } from "@pithy-sh/ui-core/src/action";
import { useRead } from "@pithy-sh/ui-core/src/read";
import { matchPath, type ScreenRole, screenPath } from "@pithy-sh/ui-core/src/routes";
import { CryptoDigestAlgorithm, digest, getRandomBytes } from "expo-crypto";
import { useRef, useState } from "react";
import { Linking } from "react-native";
import { attestation } from "./attestation";
import { authConfig, origin, universalLinkOrigin } from "./pithy-config";
import { appLink, onDevice, openExternal, parseQuery, queryString } from "./platform";
import { routeTable, useGo } from "./router";
import { secureStore, transport } from "./transport";

/**
 * Session state, read from the Worker.
 *
 * The transport is `./transport`'s: a bearer credential in the secure store on a phone, the page's httpOnly cookie
 * on the web. The requests themselves live in `@pithy-sh/auth/src/client/api` and `.../bearer`, which upgrade with
 * a minor release; this file decides what the app does with their answers.
 */

/** The signed-in user, as the session route returns them. */
export type SessionUser = AuthUser;

/** A live session, or `null` when nobody is signed in. */
export type Session = AuthSession;

/**
 * The current session, or `null`. On a phone the stored credential is restored first, and reading the session is
 * what tells the bearer session when its credential expires, so it rotates in time.
 *
 * Never throws. A Worker that could not be reached reads as signed out here.
 */
export async function getSession(): Promise<Session> {
  if (!authConfig.enabled) return null;
  await transport.session();
  const result = await readSession(transport.auth);
  return result.ok ? result.value : null;
}

/**
 * Hold the session a sign-in just answered with. On a phone that is the raw `token` in the answer's body, kept in
 * the secure store before this resolves; on the web the Worker already set the cookie. `false` when a phone got an
 * answer with no token in it, which is a sign-in that did not take.
 */
export async function adoptSignIn(answer: unknown): Promise<boolean> {
  if (!transport.bearer) return true;
  const token = typeof answer === "object" && answer !== null ? (answer as { token?: unknown }).token : undefined;
  if (typeof token !== "string" || token === "") return false;
  await transport.adopt(token);
  await readSession(transport.auth);
  return true;
}

/**
 * How a sign-in on a phone ended: the session is held, or the code the Worker refused it with. A suspended account's
 * refusal carries the operator's `reason` and, when the suspension has an end, `suspendedUntil` as ISO-8601.
 */
export type SignInOutcome = { ok: true } | { ok: false; code: string; reason?: string; suspendedUntil?: string };

/** A failure as the outcome a sign-in answers with. */
function refused(failure: AuthFailure): SignInOutcome {
  const suspension = suspensionOf(failure);
  return {
    ok: false,
    code: failure.code,
    ...(suspension?.reason ? { reason: suspension.reason } : {}),
    ...(suspension?.suspendedUntil ? { suspendedUntil: suspension.suspendedUntil } : {}),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Who the provider says signed in, beside the token. Apple puts no name in its identity token and hands the name
 * and address to the app on the first sign-in only, so the Worker learns them from this or never.
 */
export interface IdTokenUser {
  readonly name?: { readonly firstName?: string; readonly lastName?: string };
  readonly email?: string;
}

/**
 * Sign in with an id token a provider's own SDK handed the app: Apple's identity token, or Google's id token
 * for the web client id. The Worker checks the token's audience and answers with the raw session token, which
 * is adopted before this resolves. A phone only: the web signs in through the redirect.
 */
export async function signInWithIdToken(
  provider: "apple" | "google",
  idToken: { token: string; nonce?: string; user?: IdTokenUser },
): Promise<SignInOutcome> {
  const result = await callAuth(
    "/sign-in/social",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider, idToken }) },
    transport.auth,
    isRecord,
  );
  if (!result.ok) return refused(result.failure);
  return (await adoptSignIn(result.value)) ? { ok: true } : { ok: false, code: AUTH_UNREADABLE.code };
}

/**
 * The code {@link signInAsGuest} answers when the secure store could not be read, such as while the phone is still
 * locked. An earlier launch's credential may be in there, so nothing was opened. Call again once the app is in front.
 */
export const STORE_UNREADABLE = "client/store_unreadable";

/** Read the secure store again when nothing is held, in case it could not be read when the app launched. */
async function restoreStored(): Promise<"held" | "empty" | "unreadable"> {
  const bearer = await transport.session();
  if (bearer === null) return "empty";
  return bearer.signedIn() ? "held" : bearer.load();
}

async function guest(gate: AuthGate | undefined): Promise<SignInOutcome> {
  if ((await restoreStored()) === "unreadable") return { ok: false, code: STORE_UNREADABLE };
  // On a phone this read drops a credential the Worker says has ended, and no other answer does. On the web it is
  // the only way to know whether the page's cookie is a session.
  const bearer = await transport.session();
  if (bearer === null || bearer.signedIn()) {
    const read = await readSession(transport.auth);
    // The Worker knows whose session this is and refuses the account. The credential is kept: it opens the same
    // account when a suspension ends, and a new account over it would lose that one.
    if (!read.ok && accountRefusal(read.failure.code) !== null) return refused(read.failure);
    if (bearer?.signedIn() || (read.ok && read.value !== null)) return { ok: true };
    if (!read.ok) return refused(read.failure);
  }
  const opened = await openGuest({
    ...transport.auth,
    ...(gate ? { gate } : {}),
    ...(attestation ? { attestation } : {}),
  });
  // Somebody signed in while the guest was being opened. Theirs is the account to keep.
  if (bearer?.signedIn()) return { ok: true };
  if (!opened.ok) return refused(opened.failure);
  return (await adoptSignIn(opened.value)) ? { ok: true } : { ok: false, code: AUTH_UNREADABLE.code };
}

let openingGuest: Promise<SignInOutcome> | null = null;

/**
 * Make sure somebody is signed in, opening a guest account when nobody is. Call it on launch, where
 * `methods.guest` is on. A session this device already holds is kept, and calls made together share one answer.
 *
 * A suspended guest answers `auth/account_suspended`, with the reason and the end when there is one, and no account is
 * opened. Show {@link refusedAccountScreen}'s screen for it, and call again on the next launch: the same account opens
 * when the suspension ends.
 *
 * A phone attests, as `./attestation` is configured. Pass `gate`, a solved Turnstile check, for the web build and
 * for a phone that does not attest. A guest's email is a placeholder: check `user.isAnonymous` before showing it.
 */
export function signInAsGuest(options: { gate?: AuthGate } = {}): Promise<SignInOutcome> {
  openingGuest ??= guest(options.gate).finally(() => {
    openingGuest = null;
  });
  return openingGuest;
}

/** How confirming a guest's email ended: what it came to, or the code the Worker refused it with. */
export type GuestEmailOutcome = { ok: true; outcome: GuestEmailConfirmed["outcome"] } | { ok: false; code: string };

/**
 * Prove a guest's email with the code `requestGuestEmail` in `@pithy-sh/auth/src/client/api` had mailed, and hold
 * the session it answers with. `added` kept this account; `joined` signed in to the one that already had the email.
 */
export async function confirmGuestEmail(input: { email: string; code: string }): Promise<GuestEmailOutcome> {
  const result = await confirmEmail(input, transport.auth);
  if (!result.ok) return { ok: false, code: result.failure.code };
  return (await adoptSignIn(result.value))
    ? { ok: true, outcome: result.value.outcome }
    : { ok: false, code: AUTH_UNREADABLE.code };
}

/**
 * Where the verifier of a redirect sign-in waits while the system browser has it. The secure store rather than
 * memory, because a magic link is opened from the mail app, and the app may be gone by the time it returns.
 */
export const HANDOFF_VERIFIER_KEY = "pithy.auth.handoff";

/** The code {@link completeHandoff} answers when no sign-in from this device is waiting for a code. */
export const NO_HANDOFF = "client/no_handoff";

/**
 * The link a sign-in in the system browser returns to `path` on: the universal link when `universalLinkOrigin` is
 * set, which only this app can claim, and the app's own scheme otherwise. The Worker's `trustedOrigins` names it.
 */
export function returnLink(path: string): string {
  return universalLinkOrigin === null ? appLink(path) : `${universalLinkOrigin}${path}`;
}

/**
 * Start a redirect sign-in on a phone: make a verifier, keep it, and answer the `callbackURL` that returns to
 * `path` in this app carrying the verifier's challenge. The Worker sends the browser back there with a one-time
 * code instead of a cookie the app could never read. One sign-in waits at a time; starting another replaces it.
 */
export async function beginHandoff(path: string): Promise<string> {
  const { verifier, challenge } = await createHandoffVerifier({
    randomBytes: getRandomBytes,
    // A copy over a fresh `ArrayBuffer`: `BufferSource` takes no view over a `SharedArrayBuffer`.
    sha256: (data) => digest(CryptoDigestAlgorithm.SHA256, new Uint8Array(data)),
  });
  await secureStore.setItem(HANDOFF_VERIFIER_KEY, verifier);
  return handoffCallbackURL(returnLink(path), challenge);
}

/** Forget the waiting verifier: the sign-in it belonged to was abandoned. */
export async function abandonHandoff(): Promise<void> {
  try {
    await secureStore.deleteItem(HANDOFF_VERIFIER_KEY);
  } catch {
    // The next sign-in replaces it, and the Worker spends the code it stood for within a minute anyway.
  }
}

async function trade(code: string): Promise<SignInOutcome> {
  let verifier: string | null;
  try {
    verifier = await secureStore.getItem(HANDOFF_VERIFIER_KEY);
  } catch {
    verifier = null;
  }
  if (verifier === null || verifier === "") return { ok: false, code: NO_HANDOFF };
  // The trade carries whatever credential is held, which is how the Worker knows a guest is the one signing in.
  await restoreStored();
  const traded = await exchangeHandoff({ code, verifier }, transport.auth);
  // A refused code may be a stray link's, so the verifier waits on for the code its own sign-in returns with.
  if (!traded.ok) return refused(traded.failure);
  await abandonHandoff();
  return (await adoptSignIn(traded.value)) ? { ok: true } : { ok: false, code: AUTH_UNREADABLE.code };
}

const trades = new Map<string, Promise<SignInOutcome>>();

/**
 * Trade the one-time code a redirect sign-in returned with for the session, and adopt it. The sign-in screen
 * reads the code off the browser's answer and the callback screen reads it off the deep link, and on Android
 * both see the same return: they share one trade per code, because the Worker honors a code once. A trade that
 * never reached the Worker left the code unspent, so it is forgotten and the next call tries again.
 */
export function completeHandoff(code: string): Promise<SignInOutcome> {
  const running = trades.get(code);
  if (running) return running;
  const started = trade(code).then(
    (outcome) => {
      if (!outcome.ok && outcome.code === AUTH_UNREACHABLE.code) trades.delete(code);
      return outcome;
    },
    (error: unknown) => {
      trades.delete(code);
      throw error;
    },
  );
  trades.set(code, started);
  return started;
}

/**
 * The screen for an account that may not act, from the code its refusal carried, or `null` for any other code.
 * The callback and the sign-in screen both route through it, by role.
 */
export function refusedAccountScreen(code: string | null | undefined): ScreenRole | null {
  const refused = accountRefusal(code);
  if (refused === "suspended") return "account-suspended";
  if (refused === "deleted") return "account-deleted";
  return null;
}

/** The code the Worker refuses a request with when it carries no live session: one already ended is ended. */
const NO_SESSION = "auth/invalid_token" satisfies KitErrorCode;

/**
 * End the session, and answer whether it ended: the Worker's first, then the credential this device holds.
 *
 * On a phone it has ended once the credential is forgotten, which happens whatever the Worker answered. On the web
 * the session is an httpOnly cookie only the Worker can clear, so it has ended only when the Worker took the
 * sign-out, or refused it for want of a session, and a read then answers nobody. A read that fails is no answer.
 */
export async function signOut(): Promise<boolean> {
  const ended = await endSession(transport.auth);
  if (transport.bearer) {
    await transport.forget();
    return true;
  }
  if (!ended.ok && ended.failure.code !== NO_SESSION) return false;
  const read = await readSession(transport.auth);
  return read.ok && read.value === null;
}

/** What {@link useSignOut} gives a screen. */
export interface SignOut {
  /** Sign out. Resolves once the app is leaving, or once the failure is set. Never rejects. */
  readonly run: () => Promise<void>;
  /** Whether a sign-out is in flight. */
  readonly pending: boolean;
  /** Why the last sign-out did not finish, or `null`. Render it: the person is still signed in. */
  readonly failure: Error | null;
}

/**
 * {@link signOut}, then the sign-in screen, remounting every screen so nothing the old session's screens held
 * survives. A sign-out that did not end the session leaves the person where they are, with `failure` set.
 */
export function useSignOut(): SignOut {
  const go = useGo();
  const action = useAction(async () => {
    if (!(await signOut())) throw new Error("The session did not end.");
    go(screenPath(await routeTable(), "sign-in"), { load: true });
  });
  return { run: action.run, pending: action.pending, failure: action.failure };
}

/** What {@link useHeldAccount} gives the suspended screen. */
export interface HeldAccountRead {
  /** The account as last answered, or `null` until the Worker has said. Nothing may be assumed of it before then. */
  readonly account: HeldAccount | null;
  /** Whether the Worker is being asked. */
  readonly loading: boolean;
  /** Why the Worker could not say, or `null`. */
  readonly failure: Error | null;
  /**
   * Whether the last {@link HeldAccountRead.check} left this screen nothing to say: the account may act, or it was a
   * guest's and this device no longer holds it. Leave for home.
   */
  readonly back: boolean;
  /** Ask again. */
  readonly check: () => void;
}

/** The account this device is signed in to, for a screen that must not sign a guest out. */
export function useHeldAccount(): HeldAccountRead {
  const [checking, setChecking] = useState(false);
  // An answer that names nobody does not say who was here, so an earlier one that named a guest is remembered.
  const wasGuest = useRef(false);
  const read = useRead("held-account", async () => {
    // A store that cannot be read may hold a guest, and the Worker would answer a request without it as nobody's.
    if ((await restoreStored()) === "unreadable") throw new Error(STORE_UNREADABLE);
    const held = await heldAccount(transport.auth);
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
 * `path` when it is a path on the Worker's own origin, or `null`. A rooted path with no second slash or backslash
 * after the first, and no control character: a URL parser drops tab, CR and LF before it reads, so `"/\t/evil.test"`
 * is a protocol-relative URL to it.
 */
function ownPath(path: string): string | null {
  if (!path.startsWith("/")) return null;
  if (path[1] === "/" || path[1] === "\\") return null;
  for (const char of path) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f || char === "\\") return null;
  }
  return path;
}

/** Where this screen's sign-in should resume, read off its query, or `null`. */
export function resumeTarget(search: string): string | null {
  const path = parseQuery(search)[RESUME_PARAM];
  return path === undefined ? null : ownPath(path);
}

/** `?resume=…` to carry a sign-in's resume target onward, or the empty string. */
export function resumeQuery(search: string): string {
  const target = resumeTarget(search);
  return target === null ? "" : queryString({ [RESUME_PARAM]: target });
}

/**
 * Leave for a page in this tab, on the web. React Native Web's own `Linking.openURL` takes the target as a second
 * argument that React Native's types leave out; `expo-linking` drops it, and a link opened without it is a new
 * tab, which a popup blocker stops once an await has passed.
 */
const pageLinking: { openURL(url: string, target?: string): Promise<unknown> } = Linking;

/** Leave the app for `url` in this tab, on the web: a provider's authorization page, which returns with a cookie. */
export async function leaveInPlace(url: string): Promise<void> {
  await pageLinking.openURL(url, "_self");
}

/** Whether `target` is one of this app's own screens, such as an invitation, rather than a page the Worker serves. */
async function isScreen(target: string): Promise<boolean> {
  const at = target.indexOf("?");
  return matchPath((await routeTable()).patterns, at === -1 ? target : target.slice(0, at)) !== null;
}

/**
 * After a sign-in: go where the query says to resume. `true` when the app is going there.
 *
 * One of this app's own screens, such as the invitation that sent somebody to sign in, is gone to in the app
 * through `go`: pass the screen's `useGo()`. Anything else is the Worker's own page, such as an authorization
 * request: on the web it loads in place, and on a phone it opens in the system browser.
 */
export async function resumeAfterSignIn(search: string, go?: (to: string) => void): Promise<boolean> {
  const target = resumeTarget(search);
  if (target === null) return false;
  if (go && (await isScreen(target))) {
    go(target);
    return true;
  }
  // The system browser holds no session of the app's: the Worker's page signs the person in there itself.
  if (onDevice()) return openExternal(`${origin}${target}`);
  await pageLinking.openURL(target, "_self");
  return true;
}

/**
 * Where a sign-in that took goes next, or `null` when the page is leaving for the Worker's own page in place.
 *
 * One of this app's own screens, such as the invitation that sent somebody to sign in, is that screen, on every
 * platform. The Worker's own page, such as an authorization request, loads in place on the web and opens in the
 * system browser on a phone, where the app goes home beneath it. With nothing to resume, home.
 */
export async function afterSignIn(search: string): Promise<string | null> {
  const target = resumeTarget(search);
  if (target !== null && (await isScreen(target))) return target;
  if ((await resumeAfterSignIn(search)) && !onDevice()) return null;
  return "/";
}

/** The key the code screen's address waits under in this tab's session storage. */
const OTP_ADDRESS_KEY = "pithy.auth.otp-address";

/** The address, held in memory too: a phone has no session storage, and a private window may refuse it. */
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
