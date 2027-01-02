// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { AuthContext, BetterAuthPlugin, OAuthProvider } from "better-auth";
import { APIError, getOAuthState } from "better-auth/api";
import { correlation, emitDenied } from "../audit/emit";
import type { GuestFlow, ProviderIdentity } from "../guest/flow";
import { sealIdentity } from "../guest/held";
import type { ProvenIdentity } from "../guest/identity";
import { NEUTRAL_PROVIDER_REFUSAL } from "../http/providerRefusal";
import { HANDOFF_CHALLENGE_PARAM, HANDOFF_CODE_PARAM, isHandoffChallenge } from "../token/handoff";
import { PROVIDER_SIGN_IN_GATE_ID } from "./pluginPolicy";

/**
 * One answer for both provider sign-in refusals, decided before Better Auth branches.
 *
 * ## What it protects
 *
 * Signing in with a provider while not signed in has four outcomes:
 *
 * | # | Situation | Outcome |
 * | --- | --- | --- |
 * | 1 | The provider identity is already attached to an account | Signs in |
 * | 2 | Not attached, and the provider's **verified** address matches an account | Links and signs in |
 * | 3 | Not attached, address unverified at the provider, an account exists there | Refused |
 * | 4 | Not attached, no account at that address, and none may be created | Refused |
 *
 * Rows 3 and 4 differ only in whether a row exists at an address **the caller chose**. Better Auth answers them with
 * two codes, `account_not_linked` and `signup_disabled`, so anybody with one provider account could ask which addresses
 * have an account here.
 *
 * ## Reach
 *
 * `getUserInfo` is wrapped on every provider object in the live `ctx.socialProviders`. **On the OAuth redirect
 * callback, for every provider this instance serves, rows 3 and 4 are refused with one answer, and neither code is
 * produced.**
 *
 * With guests on, the gate decides two more sign-ins:
 *
 * - **A guest's**, on the redirect callback and on `POST /sign-in/social` with an `idToken`. `gateGuest` rules on it.
 *   An unverified address gets one answer whether or not it has an account. When the sign-in opens somebody's account,
 *   the app's `mergeGuest` hook runs here, before Better Auth links the provider, so its refusal writes nothing.
 * - **A native app's**, when its `callbackURL` carries a handoff challenge and the sign-in would succeed. `holdForApp`
 *   seals the identity and redirects with a one-time code. Nothing is opened or linked until the app trades it,
 *   because only that request can say a guest is making it.
 *
 * It does not reach:
 *
 * - **`POST /sign-in/social` with an `idToken` when the caller is not a guest.** That request has no OAuth state, so
 *   the gate cannot tell it from `/link-social`'s id-token branch, which must pass. Better Auth's answer still tells
 *   rows 3 and 4 apart. The request needs a provider-signed assertion of the address for this app, so the caller cannot
 *   pick any address they like.
 * - **A plugin that calls `handleOAuthUserInfo` outside the redirect callback**, as `one-tap` and `oauth-proxy` do. The
 *   kit composes neither. `./refusalTransport` is where a composed plugin is ruled on.
 * - **An adopter plugin that replaces `ctx.socialProviders` in its own `init`.** Kit plugins run first, so such a
 *   plugin drops the wrap, and nothing here can detect it.
 *
 * ## Why `getUserInfo`
 *
 * It is the last seam before Better Auth reads a user row. By the time a response exists, the fact that separated rows
 * 3 and 4 is gone, and part of what is left is the caller's own `callbackURL`.
 *
 * It is wrapped rather than supplied as `options.getUserInfo`, which would replace each provider's own profile fetch
 * and the checks inside it: Google's id-token decode, Facebook's access-token-owner check.
 *
 * The wrap also reads the **effective** `emailVerified`, because each provider applies `mapProfileToUser` inside its
 * own `getUserInfo`. Facebook depends on this: `./auth.ts` asserts its address as verified and its raw payload carries
 * no such claim, so a check on the raw payload would refuse a sign-in that is allowed.
 */

/**
 * What the trail records, which is the half the browser does not get. These are the kit's own words, not Better Auth's
 * two codes, because the gate refuses before either is produced.
 */
export const PROVIDER_SIGN_IN_REFUSAL_REASONS = {
  /** Row 3: an account exists at the address the provider asserted, and nothing licensed a link to it. */
  accountExists: "unlinked_identity_account_exists",
  /** Row 4: no account at that address, and this attempt may not create one. */
  noAccount: "unlinked_identity_no_account",
  /** The guest that started the sign-in was suspended before it came back. */
  guestSuspended: "auth/account_suspended",
} as const;

/** What the gate needs from the instance: the audit seam, and enough of the request to attribute a row. */
export interface ProviderSignInGateDeps {
  /** Audit seam: where the true reason for a refusal goes, since the browser does not get it. */
  emit: AuditEmit;
  /**
   * This request's headers, for the `ip` and `user-agent` every other denial row carries. `getUserInfo` is handed the
   * OAuth tokens and nothing else, so they come from where the instance is built, per request (`../http/resolve.ts`).
   * Without them a refused sign-in could not be counted per caller.
   *
   * `undefined` where no request built the instance: a seed, a test harness.
   */
  headers: Headers | undefined;
  /** What this request does for a guest who signs in with a provider. Absent where no request built the instance. */
  flow: GuestFlow | undefined;
  /** Keep a native sign-in's identity until the app trades its code. Present only with guests on. */
  holdIdentity: HoldIdentity | undefined;
}

/** The token bag Better Auth hands `getUserInfo`, named off the dependency so it cannot drift. */
type UserInfoToken = Parameters<OAuthProvider["getUserInfo"]>[0];

/** What `getUserInfo` answers: the mapped user and the raw profile, or `null`. */
type UserInfoResult = Awaited<ReturnType<OAuthProvider["getUserInfo"]>>;

/** The state a provider's callback came back with, or null outside one. */
type OAuthState = Awaited<ReturnType<typeof getOAuthState>>;

/** Store a sealed identity against an app's challenge, and answer the one-time code for it. */
export type HoldIdentity = (held: { sealed: string; challenge: string }) => Promise<string>;

/**
 * Build the redirect a refusal leaves by.
 *
 * **This mirrors `oauth2/errors.mjs`'s `redirectOnError` deliberately, and the mirror is measured rather
 * than asserted:** `providerSignInGate.workers.test.ts` drives a refusal the dependency still emits
 * (`email_not_found`) beside one this gate emits and requires the two `Location` headers to differ in
 * nothing but the code. `ctx.redirect(url)` is itself only `new APIError("FOUND", undefined, headers)`
 * with `location` set (`better-call/dist/context.mjs:62`), and better-auth's router passes a `FOUND`
 * straight through its `onError` to `toResponse` (`api/index.mjs:196`), so this is the same object the
 * dependency would have thrown — built without the endpoint context `getUserInfo` is not handed.
 *
 * The value being appended to is the OAuth state's own `errorURL`, which is where `redirectOnError`
 * reads it from too, and which `../http/errorCallbackUrl` has already normalized on the way in.
 */
function refusalRedirect(errorURL: string, code: string, description?: string): APIError {
  const separator = errorURL.includes("?") ? "&" : "?";
  const query = new URLSearchParams({
    error: code,
    ...(description ? { error_description: description } : {}),
  }).toString();
  return new APIError("FOUND", undefined, new Headers({ location: `${errorURL}${separator}${query}` }));
}

/**
 * The refusal when there is no `errorURL` to redirect to. That is a guest's id-token sign-in, which has no OAuth state.
 * On the callback `parseState` always fills `errorURL`, and a state without one is still refused: passing the attempt
 * through is the one direction this module must never fail in.
 */
function refusalWithoutRedirect(): APIError {
  return new APIError("FORBIDDEN", {
    code: NEUTRAL_PROVIDER_REFUSAL,
    message: "That provider did not sign you in.",
  });
}

/**
 * Who this provider identity is already attached to, or null when nobody. Row 1.
 *
 * **Keyed on `(providerId, accountId)`, the key Better Auth's callback looks an account up by.** The two must match. A
 * false match only passes the attempt through for Better Auth to decide. A false miss would refuse somebody whose
 * provider is attached.
 *
 * It reads no address and no verified flag, which is what keeps an `allowDifferentEmails` link signing in.
 *
 * `ctx.adapter` rather than a Kysely query: the adapter already maps `account` to `pithyAuthAccounts` and camelCase to
 * snake_case, and a query written here would be a second spelling of that mapping.
 */
async function attachedOwner(
  ctx: AuthContext,
  provider: OAuthProvider,
  token: UserInfoToken,
  profile: object,
): Promise<string | null> {
  const subject = await provider.accountSubject({ tokens: token, profile });
  const accountId = String(subject);
  if (accountId.trim().length === 0) return null;
  const row = await ctx.adapter.findOne<{ userId: string }>({
    model: "account",
    where: [
      { field: "providerId", value: provider.id },
      { field: "accountId", value: accountId },
    ],
  });
  return row?.userId ?? null;
}

/**
 * Decide one provider sign-in: pass it through, refuse it identically whichever row it is, or hold it for a native app.
 *
 * **The default is pass-through**, because Better Auth then rules on the attempt itself. A refusal needs a reason; a
 * pass does not.
 */
async function gateProviderSignIn(args: {
  ctx: AuthContext;
  provider: OAuthProvider;
  token: UserInfoToken;
  result: NonNullable<UserInfoResult>;
  deps: ProviderSignInGateDeps;
}): Promise<void> {
  const { ctx, provider, token, result, deps } = args;

  // **`getOAuthState()` throws where no request state was established**, which is a caller reaching a provider object
  // by hand rather than through an endpoint. Deliberately not caught: swallowing it would turn a dependency that
  // stopped establishing one into a silent pass-through instead of a loud failure.
  const state = await getOAuthState();
  const link = nativeLink(state);
  // The browser that ends a native sign-in says nothing about the app, so a guest named by its state is not read:
  // the app's own request names the guest when it trades the code.
  const guest = link.native ? null : ((await deps.flow?.providerGuest(state)) ?? null);
  if (guest !== null && !isLinking(state)) {
    if (guest.suspended) return refuseSuspendedGuest(deps, state);
    return gateGuest({ ...args, guest: guest.id, state });
  }
  // No OAuth state: `/link-social` and `/account-info` with an id token, which must be untouched because both sides are
  // already proven, and `/sign-in/social` with one from a caller who is not a guest, which the reach section names.
  if (state === null) return;

  // The link flow, which cannot be forged: `generateState` spreads the caller's `additionalData` first and assigns
  // `link` last, so a `/sign-in/social` always overwrites an injected `link` with `undefined`.
  if (isLinking(state)) return;

  // No address at all. Better Auth answers `email_not_found` whether or not an account exists, so there is nothing to
  // hide. The kit's own GitHub resolver fails closed to this shape (`./githubUserInfo.ts`).
  const email = result.user.email;
  if (!email) return;

  // A native app's sign-in that would go through is held instead, so the app's own request can say whether a guest is
  // making it. The account it opens is asked first: a refusal it gives belongs on the app's link, as it does without
  // guests. A sign-in that may only delete the account takes no guest, so it need not wait.
  const pass = async (ownerId: string | null): Promise<void> => {
    if (link.challenge === null || !deps.holdIdentity || !deps.flow) return;
    const admitted = ownerId === null ? "open" : await deps.flow.admission(ownerId);
    if (admitted instanceof PithyError) return refuseWith(admitted, state);
    if (admitted === "deletion-only") return;
    throw await holdForApp({
      ctx,
      provider,
      token,
      result,
      hold: deps.holdIdentity,
      link: link.url,
      challenge: link.challenge,
    });
  };

  // Row 1.
  const attached = await attachedOwner(ctx, provider, token, result.data);
  if (attached !== null) return pass(attached);

  const local = await ctx.internalAdapter.findUserByEmail(email);

  // Row 2, as `handleOAuthUserInfo` decides it, read from the dependency's own resolved values. `emailVerified` is the
  // effective flag, so Facebook's forced `true` is already in it.
  //
  // The local row's own flag is part of that decision. Without it, a local row with `emailVerified: false` would be
  // passed through as row 2 and refused by Better Auth as `account_not_linked`, which reveals the account. The kit's
  // own doors write no such row, but an adopter's plugin may.
  const providerVouches = ctx.trustedProviders.includes(provider.id) || result.user.emailVerified === true;
  const requireLocalEmailVerified = ctx.options.account?.accountLinking?.requireLocalEmailVerified ?? true;
  const localVouches = !requireLocalEmailVerified || local?.user.emailVerified === true;
  if (local && providerVouches && localVouches) return pass(local.user.id);

  // A verified address nobody holds. This comes before the refusal because the trade applies the provider's sign-up
  // policy itself.
  if (local === null && result.user.emailVerified === true) await pass(null);

  // Rows 3 and 4. **Refuse only where Better Auth certainly would**, or an ordinary first sign-up is refused too. Three
  // ways it is certain:
  //
  // - **A local row exists.** Better Auth never creates a user when one matched, and row 2 has just failed.
  // - **Sign-up is disabled for this provider**, read back off the object `signUpOption()` wrote to (`./auth.ts`).
  //   Better Auth also honors `disableImplicitSignUp`, which the kit never sets; ignoring it only passes through.
  // - **The address is not verified**, which the kit's own `user.create.before` hook refuses anyway.
  const certain = local !== null || provider.options?.disableSignUp === true || result.user.emailVerified !== true;
  if (!certain) return;

  await refuse(deps, state, local !== null);
}

/**
 * Refuse, with one answer for the browser and the true reason on the trail. Recorded before the throw, so the trail
 * holds the attempt whether or not anything logs it; `emitDenied` swallows its own failure by contract.
 */
async function refuse(deps: ProviderSignInGateDeps, state: OAuthState, accountExists: boolean): Promise<never> {
  await emitDenied(deps.emit, {
    ...correlation(deps.headers),
    detail: accountExists ? PROVIDER_SIGN_IN_REFUSAL_REASONS.accountExists : PROVIDER_SIGN_IN_REFUSAL_REASONS.noAccount,
  });
  const errorURL = typeof state?.errorURL === "string" ? state.errorURL : undefined;
  throw errorURL ? refusalRedirect(errorURL, NEUTRAL_PROVIDER_REFUSAL) : refusalWithoutRedirect();
}

/**
 * Refuse a guest suspended while it was at the provider. Merging it would move what it holds out of reach of the
 * suspension. This is the browser's redirect only: a native app names its guest when it trades the code, by a session
 * the suspension has ended, so that trade is one with no guest.
 */
async function refuseSuspendedGuest(deps: ProviderSignInGateDeps, state: OAuthState): Promise<never> {
  const reason = PROVIDER_SIGN_IN_REFUSAL_REASONS.guestSuspended;
  await emitDenied(deps.emit, { ...correlation(deps.headers), detail: reason });
  if (typeof state?.errorURL === "string") throw refusalRedirect(state.errorURL, reason);
  throw new APIError("FORBIDDEN", { code: "auth/account_suspended", message: "This account is suspended." });
}

/**
 * Refuse with a code the person signing in may read: the standing of the account they proved they hold, or a merge that
 * failed. On the callback it goes back as Better Auth's own redirect carries one, with the message as the description.
 */
function refuseWith(refusal: PithyError, state: OAuthState): never {
  if (typeof state?.errorURL !== "string") throw refusal;
  throw refusalRedirect(state.errorURL, refusal.payload.code, refusal.payload.message);
}

/** Whether this flow links a provider to an account from inside it. */
function isLinking(state: OAuthState): boolean {
  return state?.link !== undefined && state.link !== null;
}

/**
 * What the sign-in's `callbackURL` says about where it ends: whether that is a native app, and the handoff challenge
 * it carried when that is well formed.
 */
function nativeLink(
  state: OAuthState,
): { native: boolean; url: URL; challenge: string } | { native: boolean; url: URL | null; challenge: null } {
  let url: URL;
  try {
    url = new URL(String(state?.callbackURL));
  } catch {
    return { native: false, url: null, challenge: null };
  }
  const challenge = url.searchParams.get(HANDOFF_CHALLENGE_PARAM);
  const native = challenge !== null || !/^https?:$/.test(url.protocol);
  return challenge !== null && isHandoffChallenge(challenge)
    ? { native, url, challenge }
    : { native, url, challenge: null };
}

/**
 * Decide a provider sign-in a guest made. The provider proves the email or it proves nothing: a provider trusted by
 * name to link by address is still held to its own verified flag here, because the guest's account would take the
 * address as its own.
 */
async function gateGuest(args: {
  ctx: AuthContext;
  provider: OAuthProvider;
  token: UserInfoToken;
  result: NonNullable<UserInfoResult>;
  deps: ProviderSignInGateDeps;
  guest: string;
  state: OAuthState;
}): Promise<void> {
  const { ctx, provider, token, result, deps, guest, state } = args;
  const { flow } = deps;
  const { email, emailVerified, name, image } = result.user;
  if (!flow || !email) return;
  const identity: ProviderIdentity = {
    providerId: provider.id,
    accountId: String(await provider.accountSubject({ tokens: token, profile: result.data })),
    email,
    emailVerified: emailVerified === true,
    name,
    image,
  };
  let unproven: { readonly accountExists: boolean } | null;
  try {
    unproven = await flow.signInWithProvider(guest, identity, ctx.internalAdapter);
  } catch (failure) {
    if (failure instanceof PithyError) refuseWith(failure, state);
    throw failure;
  }
  if (unproven !== null) await refuse(deps, state, unproven.accountExists);
}

/**
 * Keep an identity for the app that asked, and answer the redirect that carries its code. Nobody is signed in yet:
 * {@link ProvenIdentity} says why.
 */
async function holdForApp(args: {
  ctx: AuthContext;
  provider: OAuthProvider;
  token: UserInfoToken;
  result: NonNullable<UserInfoResult>;
  hold: HoldIdentity;
  link: URL;
  challenge: string;
}): Promise<APIError> {
  const { ctx, provider, token, result, hold, link, challenge } = args;
  const sealed = await sealIdentity(ctx, {
    providerId: provider.id,
    accountId: String(await provider.accountSubject({ tokens: token, profile: result.data })),
    email: String(result.user.email).toLowerCase() as ProvenIdentity["email"],
    emailVerified: result.user.emailVerified === true,
    name: (result.user.name || null) as ProvenIdentity["name"],
    image: (result.user.image ?? null) as ProvenIdentity["image"],
    accessToken: (token.accessToken ?? null) as ProvenIdentity["accessToken"],
    refreshToken: (token.refreshToken ?? null) as ProvenIdentity["refreshToken"],
    idToken: (token.idToken ?? null) as ProvenIdentity["idToken"],
    accessTokenExpiresAt: token.accessTokenExpiresAt ?? null,
    refreshTokenExpiresAt: token.refreshTokenExpiresAt ?? null,
    scope: token.scopes?.join(",") ?? null,
  });
  const target = new URL(link);
  target.searchParams.delete(HANDOFF_CHALLENGE_PARAM);
  target.searchParams.set(HANDOFF_CODE_PARAM, await hold({ sealed, challenge }));
  const headers = new Headers({ location: target.href, "cache-control": "no-store", "referrer-policy": "no-referrer" });
  return new APIError("FOUND", undefined, headers);
}

/**
 * The kit's provider sign-in gate, as a Better Auth plugin.
 *
 * `init` is handed the live `AuthContext`, with every provider already built on `ctx.socialProviders`, so the loop
 * reaches all of them without naming any.
 *
 * **`ctx.internalAdapter` is read at call time and never captured**, because `runPluginInit` replaces it after the
 * plugin loop, and the one `init` sees was built before the plugins' database hooks were added. `ctx.trustedProviders`
 * is closed over, which is sound while `./auth.ts` sets a static list. Better Auth recomputes a list that is a function
 * of the request on a per-request clone, which this would not see.
 */
export function providerSignInGate(deps: ProviderSignInGateDeps): BetterAuthPlugin {
  return {
    id: PROVIDER_SIGN_IN_GATE_ID,
    init: (ctx) => {
      for (const provider of ctx.socialProviders) {
        const resolve = provider.getUserInfo.bind(provider);
        provider.getUserInfo = async (token) => {
          const result = await resolve(token);
          // Nothing resolved is nothing to rule on: Better Auth answers `unable_to_get_user_info`, which
          // is the same string whatever is in the user table, and the kit's GitHub resolver fails closed
          // to it on purpose so an outage does not read as "your account does not exist".
          if (!result?.user) return result;
          await gateProviderSignIn({ ctx, provider, token, result, deps });
          return result;
        };
      }
    },
  };
}
