// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * One answer for every social sign-in refusal the user table decided.
 *
 * ## What it protects
 *
 * A refused social sign-in redirects to the adopter's `errorCallbackURL` with `?error=<code>`. Some of those codes
 * can only be produced when a row exists at the address the provider handed over, and some only when none does. A
 * caller who can tell the two apart has an account-enumeration oracle that needs one provider account and no account
 * on the target. So the question a code has to answer is not "is this sentence sensitive" but "could the Worker
 * have produced it without looking in its own user table". Every code that fails it leaves as
 * {@link NEUTRAL_PROVIDER_REFUSAL}, and {@link CollapsedRefusal}'s `reason` keeps the real one for the audit trail.
 *
 * ## Reach
 *
 * This module reads one thing: the `Location` header of the Response `instance.handler()` returned. A refusal that
 * leaves through that header is collapsed, from the kit's own routes and from any composed plugin.
 *
 * It cannot reach a code that a plugin moved into a response body. `../instance/refusalTransport` refuses the known
 * plugins that do so, `oauthPopup()` among them, at composition. **An adopter's own plugin doing the same is not
 * detectable at `auth()` and is not covered.**
 *
 * ## The two guards upstream, and why this one stays
 *
 * `../instance/providerSignInGate` decides a refused provider sign-in before Better Auth branches, so the kit does
 * not produce `account_not_linked` or `signup_disabled` on the redirect callback. It passes through whenever Better
 * Auth might succeed, and codes raised after that, `unable_to_create_user` and `INVALID_PROFILE_FIELD` among them,
 * are collapsed only here.
 *
 * `./errorCallbackUrl` guards the URL the redirect is built on, because every input shape the dependency's URL
 * building and this parsing read differently is a bypass. This module still checks what the dependency answered, so
 * neither guard depends on predicting its string handling alone.
 */

/**
 * The one code a refused social sign-in redirects with, whatever the Worker actually found.
 *
 * Named for the outcome the reader may know — the provider did not sign them in — rather than the
 * reason they may not. **Do not make this more helpful.** Every sentence that distinguishes "you have
 * no account here" from "you have one and this provider is not attached to it" is the oracle back, and
 * the adopter screen reading this code is where the (identical, deliberately unspecific) copy lives.
 */
export const NEUTRAL_PROVIDER_REFUSAL = "provider_sign_in_refused";

/** Whether a code may travel to the browser, and the reason that verdict was reached. */
interface RefusalVerdict {
  /**
   * `true` when the code is reachable on only one side of "did a row match", and must therefore
   * collapse. `false` when nothing about it depends on this Worker's user table.
   */
  readonly collapse: boolean;
  /** Why. Written for the next person to be asked to make an error message more useful. */
  readonly why: string;
}

/**
 * Every `error` code reachable on the social callback's redirect, with its verdict.
 *
 * **Completeness is gated.** `providerRefusal.test.ts` reads Better Auth's own `OAUTH_CALLBACK_ERROR_CODES`, scans
 * the `result.error` literals out of `link-account.mjs`, and scans the `new APIError(…, { code })` sites in both
 * codebases, because `callback.mjs` re-emits anything thrown inside `handleOAuthUserInfo` as `?error=`. Every code
 * any of them can produce must appear here, whether or not the kit can currently reach it, so a dependency bump
 * that adds one fails until somebody writes its verdict.
 *
 * **Off-roster codes travel, on purpose.** `callback.mjs` forwards the provider's own `error` parameter verbatim,
 * and RFC 6749 §4.1.2.1 leaves that an open set. Collapsing the unknown would tell a reader who pressed Cancel at
 * the provider that sign-in failed, and would hide `access_denied` from every adopter screen that reads it. None of
 * those codes can be decided by our user table, because they are decided before this Worker looks at anything.
 */
const PROVIDER_REFUSAL_VERDICTS: Readonly<Record<string, RefusalVerdict>> = {
  // ── Decided by the user table. ─────────────────────────────────────────────────────────────────
  account_not_linked: {
    collapse: true,
    why: "link-account.mjs:142 — returned only inside `if (dbUser)`, so it is literally the statement that a row matched.",
  },
  signup_disabled: {
    collapse: true,
    why: "link-account.mjs:257 — the `else` of that same branch, so it is literally the statement that none did.",
  },
  EMAIL_NOT_VERIFIED: {
    collapse: true,
    why: "The kit's own `user.create.before` hook (instance/auth.ts). A user is only ever created when no row matched, so this code cannot be observed against an address that has an account — which makes it the other half of `account_not_linked` whenever sign-up is permitted. The sentence is about the provider; the fact that you are reading it is about us.",
  },
  unable_to_create_user: {
    collapse: true,
    why: "link-account.mjs:301/308 — the create path only, so it sits on the no-row side exactly as `signup_disabled` does. A fault rather than a refusal, and still an answer to the question being asked.",
  },
  INVALID_PROFILE_FIELD: {
    collapse: true,
    why: "The kit's `user.update.before` hook, and **the branch it sits on was read wrong the first time.** `if (dbUser) {` opens at link-account.mjs:133 and the `if (!linkedAccount) {…} else {…}` pair sits *inside* it, so the ownership argument that carries `unable_to_update_account` does not reach here: the `updateUser` writes that can carry a provider's `name`/`image` are the `overrideUserInfo` write at :238, which runs after **either** sub-branch, and since 1.7.3 the `updateUserInfoOnLink` write at :189 on the branch that has just linked an account that did not exist a line earlier. What every path to it does share is `if (dbUser)`: a matched row. The other side of that branch calls `createUser`, where the kit's `user.create.before` **sanitizes** the same two fields instead of refusing them. So a hostile provider display name answers `?error=INVALID_PROFILE_FIELD` against an address that has a row and a completed sign-in against one that does not, which is the oracle with a different name on it.",
  },
  validation_context_missing: {
    collapse: true,
    why: "internal-adapter.mjs:160 — raised when `getCurrentAuthContext()` fails inside `createUser`, and `createUser` is the no-row side. `updateUser` runs no such check (internal-adapter.mjs:616), so this code cannot be observed against an address that has a row: it is `signup_disabled`'s shape reached through the adopter's `validateUserInfo` option rather than through the sign-up policy.",
  },

  unable_to_link_account: {
    collapse: true,
    why: "Two producers, and the verdict follows the one that reads our rows. `linkOAuthAccount` (link-account.mjs:45/68) answers it on `/link-social`, where the caller is signed in as the user being changed. But `handleOAuthUserInfo` answers it too, inside `if (dbUser)` when the account write fails (:171/:184), so on the social callback it says a row matched, and `unable_to_create_user` is its other half. Collapsing costs the signed-in linker a specific code for a fault. Letting it travel would cost the oracle. Corrected in #787; the earlier verdict read only the link flow.",
  },

  // ── The account's own standing, told to the person who just proved they hold it. ──────────────
  "auth/account_suspended": {
    collapse: false,
    why: "The kit's own `session.create.before` hook (instance/auth.ts), and the provider gate ahead of it for a guest or a native app. Each asks only about the account the callback resolved — the caller has just proved control of a provider identity that opens it — so the code is told to its holder, never to somebody probing an address. Collapsing it would leave a suspended person with a screen that says nothing happened.",
  },
  "auth/account_deleted": {
    collapse: false,
    why: "The same two places, for an account inside its purge window, and the same reasoning: it is reached only after the caller authenticated as the account, so it names the state of their own account to them.",
  },

  "auth/guest_merge_failed": {
    collapse: false,
    why: "The provider gate, when the app's `mergeGuest` fails, and the kit's own `session.create.after` hook, when the guest's deletion does. The session belongs to an account the caller has just proved they hold, so nothing is told to somebody probing an address, and the person has to hear that signing in again is the remedy.",
  },

  // ── The caller's own request, or the provider's. Nothing to do with our rows. ──────────────────
  no_code: {
    collapse: false,
    why: "The provider came back without a code. The shape of the request itself, settled before any lookup.",
  },
  invalid_code: {
    collapse: false,
    why: "The code would not exchange at the provider's token endpoint. Settled before any lookup.",
  },
  invalid_callback_request: {
    collapse: false,
    why: "callback.mjs:54 — the callback's own query or body would not parse. Raised before `parseState`, so nothing had been read from anywhere yet.",
  },
  oauth_provider_not_found: {
    collapse: false,
    why: "This deployment does not serve that provider. A fact about the configuration, and `providers.ts` already draws the one distinction that matters here.",
  },
  issuer_missing: {
    collapse: false,
    why: "The provider's own response did not name an issuer. Nothing was looked up.",
  },
  issuer_mismatch: {
    collapse: false,
    why: "The provider's response named the wrong issuer. Nothing was looked up.",
  },
  nonce_binding_missing: {
    collapse: false,
    why: "The request's own nonce binding. Checked against the state, never against a user row.",
  },
  unable_to_get_user_info: {
    collapse: false,
    why: "The provider would not say who this is. Decided before any lookup — and the kit's resolver fails closed to exactly here, so collapsing it would render a GitHub outage as a refusal (githubUserInfo.ts).",
  },
  no_callback_url: {
    collapse: false,
    why: "No `callbackURL` was carried in the state. The adopter's own configuration, and the same answer for everybody.",
  },
  email_not_found: {
    collapse: false,
    why: "The provider returned no address at all. Its state, and reached before this Worker looks anything up.",
  },
  email_not_verified: {
    collapse: false,
    why: "Better Auth's lower-case code, from `requireEmailVerification` (link-account.mjs:317) — which the kit does not set. Reachable for a registering and a returning user alike, so it names no row either way. Not to be confused with the kit's upper-case `EMAIL_NOT_VERIFIED` above; the two are different strings from different places and only one of them is the oracle.",
  },
  unable_to_create_session: {
    collapse: false,
    why: "link-account.mjs:324 — after the user is resolved, so it is reached from both sides of the branch equally.",
  },
  state_not_found: {
    collapse: false,
    why: "The request carried no state to parse. Raised at state.mjs:93, before any lookup.",
  },
  state_mismatch: {
    collapse: false,
    why: "The request's own state did not match what was stored. Nothing about a user was read to decide it.",
  },
  state_security_mismatch: {
    collapse: false,
    why: "The same fact as `state_mismatch`, which is what `oauth2/state.mjs` remaps it to before it reaches a browser. Rostered under its own name because the remap is the dependency's internal detail, not a promise.",
  },
  state_invalid: {
    collapse: false,
    why: "The state would not decrypt or parse. The request's own credential, and nothing else.",
  },
  state_generation_error: {
    collapse: false,
    why: "Minting the state failed on the way out. A fault on this Worker's own side, raised before there is a callback to answer, let alone a row to read.",
  },
  internal_server_error: {
    collapse: false,
    why: "A fault, raised in place of the lookup it would otherwise have reported on — so it says a lookup did not finish, never what one found.",
  },
  account_hook_binding_conflict: {
    collapse: false,
    why: "link-account.mjs:175/231/291 — a hook moved the account binding out from under the write that had just been made. Raised on the link path, the sign-in path *and* the create path, so it is reached from both sides of `if (dbUser)` equally and names neither.",
  },
  validation_source_missing: {
    collapse: false,
    why: "validate-user-info.mjs:5/9/13 — the `source` handed to the adopter's `validateUserInfo` gate did not name a method or a provider. A fact about the call Better Auth just built, identical on both sides of the branch, and settled before the gate is even asked.",
  },
  validation_failed: {
    collapse: false,
    why: "validate-user-info.mjs:34 — the adopter's own `validateUserInfo` callback threw, and Better Auth fails closed. Called on the link path (link-account.mjs:24 and :148), the sign-in path (:192) and the create path (internal-adapter.mjs:164), so it is reachable whether or not a row matched. What that callback *returns* is the adopter's own code and travels off-roster, which is the same decision as for the provider's own `error` values.",
  },

  // ── The link flow. The caller already holds a session for the account in question. ─────────────
  email_does_not_match: {
    collapse: false,
    why: "The link flow, and the address compared against is the signed-in caller's own. The caller's account, as above.",
  },
  account_already_linked_to_different_user: {
    collapse: false,
    why: "The link flow. The caller's own account, as above — and the other user is named by nothing here.",
  },
  unable_to_update_account: {
    collapse: false,
    why: "link-account.mjs:227, inside `if (linkedAccount)` — reaching it requires an account row already binding this provider identity to this user, and the caller proved control of that identity at the provider to get here. Ownership, not a matched row. (This is the argument `INVALID_PROFILE_FIELD` was wrongly given: that code's write sits outside this branch.)",
  },

  // ── The account-selection flow, which the social callback never enters. ────────────────────────
  // Every code below is guarded by `opts.selectedUser` or by `opts.requireExactAccountBinding`, and
  // `callback.mjs` passes neither to `handleOAuthUserInfo`. They are rostered because the completeness
  // gate scans the file rather than the reachable subset of it — and "cannot be reached from here" is a
  // verdict a reader can check, where silence is not.
  account_ownership_conflict: {
    collapse: false,
    why: "link-account.mjs:97, inside `if (opts.selectedUser && …)`. The lookup it reports on is keyed by the *provider* identity the caller has just proved control of, not by an address handed over — and the social callback passes no `selectedUser`, so this never reaches that redirect at all.",
  },
  user_not_found: {
    collapse: false,
    why: "link-account.mjs:109 — `findUserById(opts.selectedUser.userId)`, so it answers about a user id the caller was already handed, on a flow the social callback does not enter. It reads a row by id, never by a provider-resolved address.",
  },
  user_hook_selection_conflict: {
    collapse: false,
    why: "link-account.mjs:249, inside `if (opts.selectedUser …)`. A hook returned a different user than the one the caller picked from a list they had already been shown, and the social callback never picks one.",
  },
  session_hook_user_conflict: {
    collapse: false,
    why: "link-account.mjs:328 — after the user is resolved and the session minted, under the same `requireExactAccountBinding` gate. Reached from both sides of `if (dbUser)` when it is reached at all, which on the social callback is never.",
  },
};

/** The codes this module refuses to let out. Derived from the roster, so the two cannot disagree. */
export const PROVIDER_REFUSAL_CODES: readonly string[] = Object.entries(PROVIDER_REFUSAL_VERDICTS)
  .filter(([, verdict]) => verdict.collapse)
  .map(([code]) => code);

/** The roster, for the completeness gate. Not part of the package's surface. */
export const PROVIDER_REFUSAL_ROSTER: Readonly<Record<string, RefusalVerdict>> = PROVIDER_REFUSAL_VERDICTS;

/** A refusal that was collapsed: what now goes on the wire, and what really happened. */
export interface CollapsedRefusal {
  /** The redirect with the neutral code in place of the revealing one. */
  readonly response: Response;
  /**
   * The code that was taken off the wire — for the audit trail, and for nothing else.
   *
   * Space-separated when the header carried more than one collapsing `error`, which it can: Better Auth
   * *appends* its code to whatever the adopter's error URL already had. Recording only the first would
   * put a caller-supplied value in the trail's place.
   */
  readonly reason: string;
}

/**
 * Collapse a social-callback refusal that our own user table decided, or answer `undefined`.
 *
 * `undefined` for every response that is not a redirect off the callback path carrying a rostered,
 * collapsing `error` — which is nearly all of them, including every successful sign-in, since a
 * completed callback redirects to `callbackURL` with no `error` at all.
 *
 * **`undefined` also for a callback answered with no `Location` at all**, which is what a composed plugin that
 * replaced the response leaves behind. `../instance/refusalTransport` refuses that composition at `auth()` instead;
 * the module docblock's reach section is the whole claim.
 *
 * **`error_description` goes with it.** A description is a whole sentence written by whoever raises the code, so it
 * is dropped rather than carried past a header that was just made deliberately uninformative.
 *
 * **Set-Cookie is re-attached one header at a time.** A callback response expires the state cookie, and a browser
 * does not read several cookies folded into one comma-joined header.
 *
 * ## Two things the caller chooses, and neither may choose the answer
 *
 * The `Location` this reads is built from `errorCallbackURL`, which arrives in the body of `POST /sign-in/social`:
 *
 * - **It need not be absolute.** Better Auth accepts a root-relative `errorCallbackURL` and `redirectOnError` keeps
 *   it root-relative, so a relative target is resolved against the request the way a browser resolves it.
 * - **`error` need not be the only one.** `redirectOnError` keeps the query already there, so a target can answer
 *   `?error=access_denied&error=account_not_linked`. Every `error` value is put to the roster, not the first.
 *
 * `./errorCallbackUrl` refuses or normalizes both shapes before the flow starts. They are handled here as well
 * because `errorURL` can also come from `defaultErrorURL`, which no caller's request supplied.
 *
 * @param requestUrl The absolute URL of the request being answered — the callback's own, which a relative
 *   `Location` resolves against. Callers pass `c.req.raw.url`.
 */
export function collapseProviderRefusal(requestUrl: string, response: Response): CollapsedRefusal | undefined {
  let request: URL;
  try {
    request = new URL(requestUrl);
  } catch {
    return undefined;
  }
  // Only the OAuth callback issues this redirect. Scoped to it rather than applied to every `?error=`
  // this capability might ever return, so nothing else acquires a rewriting middleware by accident.
  // Matched against the path alone, so a query parameter cannot talk its way into this branch.
  if (!request.pathname.includes("/callback/")) return undefined;
  if (response.status < 300 || response.status >= 400) return undefined;
  const location = response.headers.get("location");
  if (!location) return undefined;

  let target: URL;
  try {
    target = new URL(location);
  } catch {
    try {
      target = new URL(location, request);
    } catch {
      // Not a location any resolution accepts, so it carries no query to read and no target to rewrite.
      return undefined;
    }
  }

  // The verdicts decide, and all of them do. One collapsing code anywhere in the list is the whole
  // condition — the caller controls the order, so "the first one" is the caller's answer, not the roster's.
  const collapsing = target.searchParams
    .getAll("error")
    .filter((code) => PROVIDER_REFUSAL_VERDICTS[code]?.collapse === true);
  if (collapsing.length === 0) return undefined;

  // `set` replaces the first `error` and drops the rest, which is exactly the contract: one answer. A
  // value the caller planted beside the real one is not a second answer worth forwarding.
  target.searchParams.set("error", NEUTRAL_PROVIDER_REFUSAL);
  target.searchParams.delete("error_description");

  const headers = new Headers();
  for (const [name, value] of response.headers) {
    if (name.toLowerCase() !== "set-cookie") headers.append(name, value);
  }
  for (const cookie of response.headers.getSetCookie()) headers.append("set-cookie", cookie);
  // A root-relative target goes back root-relative, because that is what the adopter configured and this
  // Worker's own origin is not necessarily theirs. Only that one shape: `//host/path` is *also* relative
  // and resolves to another origin, so answering it as `/path` would quietly retarget the redirect here.
  const rootRelative = location.startsWith("/") && !location.startsWith("//");
  headers.set("location", rootRelative ? `${target.pathname}${target.search}${target.hash}` : target.toString());

  return {
    response: new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    }),
    reason: collapsing.join(" "),
  };
}
