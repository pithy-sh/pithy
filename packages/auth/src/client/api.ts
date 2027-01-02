// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * The browser half of `@pithy-sh/auth`: the one place that knows how a browser program makes a
 * same-origin, cookie-bearing request to this Worker, and the calls made through it: the ones a
 * scaffolded screen makes, and the ones an adopter's own screen does, such as {@link updateUser} and the
 * guest account's {@link signInAsGuest}, {@link requestGuestEmail} and {@link confirmGuestEmail}.
 *
 * **It lives in the package because the screens do not.** `pithy ui add` copies the auth screens into the
 * adopter's repository once, and a request written out in one of them could never be fixed by a release. The
 * screens call this, and this upgrades with a minor release.
 *
 * **Two transports, chosen by one option.** With no `origin`, every request is a rooted path on the
 * page's own origin carrying `credentials: "include"` and nothing else: no token in `localStorage` or
 * `sessionStorage`, no `Authorization` header, no refresh rotation. The SPA and its Worker share an
 * origin, so the session rides an httpOnly cookie JavaScript cannot read. With an `origin` — a native
 * app, which no Worker serves — the request goes to that origin with `credentials: "omit"`, and the
 * credential is the `Authorization` header the handed-in `fetch` adds. `./bearer` builds that fetch.
 *
 * **CSRF travels with the cookie mode, and half of it is on this side of the wire.** The server's
 * `requireSameOrigin()` refuses a cookie-authenticated mutating request whose `Origin` does not match;
 * the browser only attaches that header to a request it considers this page's own. So the client half
 * of the rule is that the request never leaves the origin — {@link callAuth} builds its URL from a base
 * path and a relative path and **refuses anything that is not a rooted same-origin path**, rather than
 * handing an ambient session to whatever a mis-set `basePath` names. A caller cannot forget the check,
 * because a caller no longer writes the request.
 *
 * **Nothing here throws.** Not a stylistic choice: this module imports nothing, so `PithyError` is not
 * in reach, and a bare `throw new Error` is exactly what this kit forbids. An unreachable Worker, a
 * proxy's HTML error page, a 500 — each becomes a renderable {@link AuthFailure} on an
 * {@link AuthResult}, and every caller answers one. The Worker is still the security boundary; nothing
 * on this side of the wire protects anything, it only decides what a screen shows.
 *
 * **No absolute URL literals, and no schema library.** Paths are relative, so the calls follow whatever
 * origin the bundle is served from, or the one `origin` names. Answers are narrowed by hand-written `is…(value: unknown): value is
 * T` guards rather than Zod: this file compiles into an adopter's browser bundle, and it must not drag
 * the Worker's schema graph in behind it. `sameOrigin.test.ts` holds the import list to empty, so the
 * property is structural rather than a habit.
 */

/** Where the auth handler mounts by default — the same default `AuthConfig.basePath` carries. */
export const AUTH_BASE_PATH = "/auth";

/**
 * The slice of `fetch` this module uses, declared structurally.
 *
 * Not `typeof fetch`: the package compiles against `@cloudflare/workers-types`, whose `RequestInit` has
 * no `credentials` — and `credentials: "include"` is the entire cookie story. Declaring the shape keeps
 * one signature true in a Worker-typed program, in a browser, and in a test that injects a stub.
 */
export interface AuthRequestInit {
  /** The HTTP method. Absent means GET. */
  method?: string;
  /** Request headers. */
  headers?: Record<string, string>;
  /** The JSON body, already serialized. */
  body?: string;
  /**
   * Cookie policy. `include` on the page's own origin, where the session is an httpOnly cookie; `omit`
   * once an {@link AuthClientOptions.origin} is set, where the credential is a bearer the fetch adds.
   */
  credentials?: "include" | "same-origin" | "omit";
}

/** The slice of `Response` this module reads. */
export interface AuthResponse {
  /** Whether the status was 2xx. */
  ok: boolean;
  /** The HTTP status. */
  status: number;
  /** The parsed body, or a rejection when it was not JSON. */
  json(): Promise<unknown>;
}

/** A fetch this module can call. */
export type AuthFetch = (input: string, init?: AuthRequestInit) => Promise<AuthResponse>;

/**
 * The browser globals this module reaches for, as an injectable seam.
 *
 * Reached through an object rather than `window` because the package compiles in a program with no DOM
 * lib, alongside the Worker code. Injecting it is also what lets a test prove the no-browser path
 * without a DOM.
 */
export interface AuthGlobal {
  /** The browser's fetch. */
  fetch?: AuthFetch;
}

/**
 * What a humanity check contributes to a gated request: the body it wants sent, and any headers.
 *
 * Exactly the shape `@pithy-sh/turnstile`'s scaffolded helper already returns, so a screen hands its
 * check straight in. Absent means no check is composed, which is the common case.
 */
export type AuthGate = (body: Record<string, unknown>) => {
  /** The body to send, with whatever field the check wanted added. */
  body: Record<string, unknown>;
  /** The headers to send, with whatever header the check wanted added. */
  headers: Record<string, string>;
};

/**
 * A native app's attestation, for a gated route: the headers that carry one over exactly `body`.
 *
 * `./attestation` builds it from a challenge and the platform's assertion. When a call carries one, the request is
 * judged by it alone and the humanity check is not applied.
 */
export interface AuthAttestation {
  /** The headers to send with `body`, or the failure that stopped the attestation. */
  attest(body: string): Promise<AuthResult<Record<string, string>>>;
  /**
   * The Worker refused the attestation in `headers`, the very object {@link AuthAttestation.attest} answered for the
   * refused request, with `auth/attestation_failed`, so a key it named is not used again.
   */
  refused?(failure: AuthFailure, headers: Readonly<Record<string, string>>): void | Promise<void>;
}

/** What every call takes: where the routes are, and the seams a test replaces. */
export interface AuthClientOptions {
  /**
   * The Worker's absolute origin, for a program it does not serve: a native app. `scheme://host[:port]`
   * over http or https and nothing else — no path, no trailing slash. Absent, every request is a rooted
   * path on the page's own origin carrying its cookie. Present, the request goes to this origin with no
   * cookie, and the credential is whatever the `fetch` handed in adds.
   */
  origin?: string;
  /** Where the auth routes mount. Defaults to {@link AUTH_BASE_PATH}. */
  basePath?: string;
  /** The fetch to use. Defaults to the one on {@link AuthClientOptions.global}. */
  fetch?: AuthFetch;
  /** The global object the default fetch comes off. Defaults to `globalThis`. */
  global?: AuthGlobal;
  /** The humanity check to satisfy, on a gated route. See {@link gatedPost}. */
  gate?: AuthGate;
  /** A native app's attestation, sent on a gated route in place of the humanity check. */
  attestation?: AuthAttestation;
}

/** A refusal a screen can render: the namespaced code, the public message, and what to do next. */
export interface AuthFailure {
  /** The namespaced code — `auth/invalid_token`, or a `client/*` sentinel this module minted. */
  code: string;
  /** The public message. The server's `detail` never crosses the HTTP codec, so this is all there is. */
  message: string;
  /** What to do next, when the server offered one. */
  action: string | null;
  /** The values the server sent with the code, such as when a suspension ends. Absent when it sent none. */
  params?: Readonly<Record<string, string | number | boolean>>;
}

/** Either the value, or a failure to render. Never a throw. */
export type AuthResult<T> = { ok: true; value: T } | { ok: false; failure: AuthFailure };

/** The worker could not be reached at all. Offline, or a DNS failure, or no fetch in this program. */
export const AUTH_UNREACHABLE: AuthFailure = {
  code: "client/unreachable",
  message: "We couldn't reach the server.",
  action: "Check your connection, then try again.",
};

/** The worker answered with something this client cannot read. A proxy's HTML page, or a shape change. */
export const AUTH_UNREADABLE: AuthFailure = {
  code: "client/unreadable",
  message: "The server answered with something we couldn't read.",
  action: "Try again. If it keeps happening, the app and the backend are out of step.",
};

/**
 * The request would have left this origin, so it was never sent.
 *
 * Reached through a `basePath` that is not a rooted path — an absolute URL, a protocol-relative
 * `//host`, a backslash form a URL parser reads as one — or an `origin` that is not a bare http(s)
 * origin. Sending it would attach a session to a request this program is not entitled to make.
 */
export const AUTH_CROSS_ORIGIN: AuthFailure = {
  code: "client/cross_origin",
  message: "That request would have left this site, so it wasn't sent.",
  action:
    "Check the auth `basePath` in pithy.config.ts, which is a path on the worker and not a URL, and the client's `origin`, which is a scheme and host with no path.",
};

/**
 * Whether a refusal is the gate's: Turnstile's `turnstile/*` or attestation's `auth/attestation_*`.
 *
 * The gate refuses before the request is looked at, so a screen may name it without telling a registered address
 * from another. Every other refusal of a send is answered the same way whatever the address.
 */
export function isGateRefusal(failure: AuthFailure): boolean {
  return failure.code.startsWith("turnstile/") || failure.code.startsWith("auth/attestation_");
}

/** Whether a value is a plain record — the first step of every guard below. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Whether a composed path stays on this origin.
 *
 * A rooted path and nothing that resolves elsewhere. `//host` and `/\host` are the two forms a URL
 * parser reads as an authority rather than as a path, and a browser follows both — which is why the
 * check is on the second character rather than on a scheme it would never find after a leading `/`.
 */
export function isSameOriginPath(path: string): boolean {
  if (!path.startsWith("/")) return false;
  const second = path.charAt(1);
  return second !== "/" && second !== "\\";
}

/**
 * Whether a configured origin is a bare http(s) origin: a scheme, a host, an optional port, nothing else.
 *
 * A regular expression rather than `new URL`, because React Native's `URL` does not implement the
 * getters a parsed check would read. Userinfo, a path, a query, a fragment, a backslash and whitespace
 * are all refused, so the composed URL can only ever name this host.
 */
export function isBareOrigin(origin: string): boolean {
  return /^https?:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?$|^https?:\/\/\[[0-9A-Fa-f:.]+\](?::[0-9]{1,5})?$/.test(origin);
}

/**
 * The fetch a call goes through: the one passed, else the one on the injected global, else none.
 *
 * Exported so `./bearer` reaches the global the same way every call here does, rather than keeping a
 * second copy of where a fetch comes from.
 */
export function resolveFetch(options: Pick<AuthClientOptions, "fetch" | "global"> | undefined): AuthFetch | undefined {
  return options?.fetch ?? (options?.global ?? (globalThis as AuthGlobal)).fetch;
}

/**
 * The same request with no cookie on it — the bearer transport's policy.
 *
 * Written here because this module is the one place a cookie mode is written. `./bearer` puts it on
 * every request its session sends, which is what keeps a cookie a native `fetch` stored from a sign-in
 * answer from riding alongside the bearer: Better Auth refuses a cookie-carrying request with no
 * `Origin`.
 */
export function withoutCookies(init: AuthRequestInit | undefined): AuthRequestInit {
  return { ...init, credentials: "omit" };
}

/** The scalar values under an envelope's `params`, or nothing when it carries none. */
function readParams(value: unknown): Pick<AuthFailure, "params"> {
  if (!isRecord(value)) return {};
  const params: Record<string, string | number | boolean> = {};
  for (const [name, each] of Object.entries(value)) {
    if (typeof each === "string" || typeof each === "number" || typeof each === "boolean") params[name] = each;
  }
  return Object.keys(params).length > 0 ? { params } : {};
}

/**
 * A failure read off either shape this Worker answers with, or the generic one when the body is neither.
 *
 * **Two shapes, because two packages own routes here and only one of them is ours.** Everything this
 * capability writes answers `{ error: { code, message, params } }` through `pithyErrorHandler`. Every
 * route Better Auth owns — the one-time code, the magic link, sign-out, `get-session`, the social
 * handoff, `update-user` — answers its own flat `{ message, code }`, because better-call renders an
 * endpoint's `APIError` into a Response inside `instance.handler` and nothing on our side of that ever
 * sees it. Both are read, so a mistyped one-time code reads as a wrong code rather than as a broken app.
 *
 * **The flat shape is read rather than rewritten on the server.** `packages/auth/README.md` documents
 * `createAuthClient` from `better-auth/client` as a first-class client surface, and
 * `@better-fetch/fetch` builds its error as `{ ...parsedBody, status }` — so an adopter on that path
 * reads `error.code === "INVALID_OTP"` today. Re-homing the body into our envelope would make that
 * `undefined` for every one of them. The wire is Better Auth's contract; this side learns to read it.
 *
 * So `code` arrives in whichever vocabulary produced it, and the two are told apart by their shape:
 * `auth/invalid_token` is ours, `INVALID_OTP` is Better Auth's. A screen matching on a code should
 * expect the one belonging to the route it called.
 */
function readFailure(body: unknown): AuthFailure {
  if (!isRecord(body)) return AUTH_UNREADABLE;

  // The kit's envelope, which every route this capability writes answers with.
  if (isRecord(body.error)) {
    const { code, message, action, params } = body.error;
    if (typeof code !== "string" || typeof message !== "string") return AUTH_UNREADABLE;
    return { code, message, action: typeof action === "string" ? action : null, ...readParams(params) };
  }

  // Better Auth's own, which every route it owns answers with.
  const { code, message } = body;
  if (typeof code !== "string" || typeof message !== "string") return AUTH_UNREADABLE;
  return { code, message, action: null };
}

/**
 * One call: same-origin and cookie-carrying, or to an absolute origin with no cookie; never throwing.
 * **The only producer of either request.**
 *
 * The body is read before the status is judged, because a refusal's body is the failure a screen
 * renders. A body that will not parse is the generic failure rather than a crash — a corporate proxy's
 * HTML page reaches a browser far more often than anyone expects.
 *
 * **Exported, so no screen writes a transport of its own.** Every browser program that asks this Worker an
 * auth question calls this, and `sameOrigin.test.ts` fails the build on any module that grows its own.
 *
 * **Zod-free, like everything on this side of the wire.** The answer is narrowed by the hand-written
 * `guard` a caller passes, never by a schema: this compiles into an adopter's browser bundle, and
 * dragging the Worker's schema graph in behind it would break their build rather than ours.
 */
export async function callAuth<T>(
  path: string,
  init: AuthRequestInit,
  options: AuthClientOptions | undefined,
  guard: (value: unknown) => value is T,
): Promise<AuthResult<T>> {
  const base = options?.basePath ?? AUTH_BASE_PATH;
  const rooted = `${base}${path}`;
  // Before anything else, and before any fetch: the cookie mode below is only safe because this is a
  // request to this Worker. `base` and `origin` are adopter config; `path` is ours.
  if (!isSameOriginPath(rooted)) return { ok: false, failure: AUTH_CROSS_ORIGIN };
  const origin = options?.origin;
  if (origin !== undefined && !isBareOrigin(origin)) return { ok: false, failure: AUTH_CROSS_ORIGIN };

  const fetcher = resolveFetch(options);
  if (!fetcher) return { ok: false, failure: AUTH_UNREACHABLE };

  let response: AuthResponse;
  try {
    response =
      origin === undefined
        ? await fetcher(rooted, { ...init, credentials: "include" })
        : await fetcher(`${origin}${rooted}`, withoutCookies(init));
  } catch {
    return { ok: false, failure: AUTH_UNREACHABLE };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    // Success or refusal, an unparseable body says the same thing: whatever answered was not this Worker.
    return { ok: false, failure: AUTH_UNREADABLE };
  }

  if (!response.ok) return { ok: false, failure: readFailure(body) };
  return guard(body) ? { ok: true, value: body } : { ok: false, failure: AUTH_UNREADABLE };
}

/** A JSON POST, with the humanity check's contribution folded in, so no call site can forget it. */
function jsonPost(body: Record<string, unknown>, options: AuthClientOptions | undefined): AuthRequestInit {
  const gated = options?.gate ? options.gate(body) : { body, headers: {} };
  return {
    method: "POST",
    headers: { "content-type": "application/json", ...gated.headers },
    body: JSON.stringify(gated.body),
  };
}

/**
 * A JSON POST to a gated auth route: the kit's own, and any the project names in `attestation.routes`. `path` is
 * under the base path, such as `/phone-number/send-otp`.
 *
 * Attested over the exact body when `options.attestation` is set, and otherwise sent through `options.gate`'s
 * humanity check. A refused attestation is reported back to it, so a key the Worker refused is not used again.
 * `guard` narrows the answer; without one, any JSON object is taken.
 */
export function gatedPost(
  path: string,
  body: Record<string, unknown>,
  options?: AuthClientOptions,
): Promise<AuthResult<Record<string, unknown>>>;
export function gatedPost<T>(
  path: string,
  body: Record<string, unknown>,
  options: AuthClientOptions | undefined,
  guard: (value: unknown) => value is T,
): Promise<AuthResult<T>>;
export async function gatedPost(
  path: string,
  body: Record<string, unknown>,
  options?: AuthClientOptions,
  guard: (value: unknown) => value is unknown = isObject,
): Promise<AuthResult<unknown>> {
  const attestation = options?.attestation;
  if (!attestation) return callAuth(path, jsonPost(body, options), options, guard);
  const serialized = JSON.stringify(body);
  const attested = await attestation.attest(serialized);
  if (!attested.ok) return attested;
  const result = await callAuth(
    path,
    { method: "POST", headers: { "content-type": "application/json", ...attested.value }, body: serialized },
    options,
    guard,
  );
  if (!result.ok && result.failure.code === "auth/attestation_failed")
    await attestation.refused?.(result.failure, attested.value);
  return result;
}

/** The signed-in user, as far as a browser is concerned. */
export interface AuthUser {
  /** The user's id. */
  id: string;
  /** Their email address. For a guest, a placeholder nobody can receive mail at: do not show it. */
  email: string;
  /** Their display name, when they have one. */
  name?: string;
  /** `true` for a guest: an account with no email of its own yet. */
  isAnonymous?: boolean;
}

/** A live session, or `null` when nobody is signed in. */
export type AuthSession = { user: AuthUser } | null;

/**
 * Whether a value is a session envelope, or the explicit "nobody" the route answers with.
 *
 * `null` is a valid answer and a distinct one from a failure — signed out is not the same as unread —
 * so it is narrowed here rather than collapsed into one by a caller.
 */
function isSession(value: unknown): value is AuthSession {
  if (value === null) return true;
  if (!isRecord(value)) return false;
  return isUser(value.user);
}

/** Whether a value is a user, as far as {@link AuthUser} promises one. */
function isUser(value: unknown): value is AuthUser {
  return isRecord(value) && typeof value.id === "string" && typeof value.email === "string";
}

/** Whether a value is any JSON object. The floor for a route whose success body a screen does not read. */
function isObject(value: unknown): value is Record<string, unknown> {
  return isRecord(value);
}

/**
 * Who is signed in, or `null`.
 *
 * **A failure is not a signed-out session**, and the return type is what keeps the two apart. A screen
 * that renders "signed out" from an unreachable Worker offers a sign-in form to somebody who is
 * already signed in, and the sign-in it starts replaces a live session with a new one. A caller that
 * wants to treat them alike writes `result.ok ? result.value : null` — one line, reading as the
 * decision it is.
 */
export function getSession(options?: AuthClientOptions): Promise<AuthResult<AuthSession>> {
  return callAuth("/get-session", {}, options, isSession);
}

/**
 * End the session server-side.
 *
 * **The content type is required.** The route refuses a POST without `application/json` with a 415, and a
 * screen that ignores the answer and navigates on would look signed out while the session lives.
 * `clientRoundTrip.test.ts` holds this call against the real route.
 *
 * The body is an empty object rather than nothing, because a declared JSON content type with no body is
 * the other half of the same 415.
 */
export function signOut(options?: AuthClientOptions): Promise<AuthResult<Record<string, unknown>>> {
  // Not `jsonPost`: that folds in the humanity check, and sign-out is not a gated route.
  return callAuth(
    "/sign-out",
    { method: "POST", headers: { "content-type": "application/json" }, body: "{}" },
    options,
    isObject,
  );
}

/**
 * Store something on the signed-in reader's own account. Today that is their language, and only that.
 *
 * **The rule it exists to serve is `docs/I18N.md`'s: `pithy_auth_users.locale` is the one home for a
 * person's language — do not put language in your own preferences table.** A preferences table is the
 * right home for time zone, date format, a 24-hour clock; none of those is language. Two homes for one
 * fact is not a duplicate row, it is a magic-link email in the wrong language with nothing anywhere
 * failing to say so, because the send Workflow reads the auth column and the settings pane reads the
 * other one. This is the write that keeps the home single, and `useNegotiatedLocale`'s `persist` seam
 * (`@pithy-sh/i18n`) is the caller it was written for: `persist: (next) => { void updateUser({ locale: next }); }`.
 * The discard is deliberate: `persist` returns `void | Promise<void>` and this resolves to an
 * `AuthResult`, so returning the call straight does not typecheck — and nothing is lost by dropping
 * it, because nothing here throws.
 *
 * **`locale` is the only field it takes, because it is the only kit user field declared `input: true`**
 * (`../data/kitFields`). Every other column Pithy adds is server-set — a client that could name its own
 * device or token family could name somebody else's — while a language is the reader's own preference
 * and no admin route is a thing a reader has. What makes taking it from a client safe is the `Locale`
 * validator on the field rather than this signature: Better Auth runs it before the write, so the same
 * schema that guards every read guards the write one hop earlier, and a megabyte of junk is a 400 here
 * instead of a row that throws for every operator who later lists users.
 *
 * **`null` is accepted deliberately, and it is not the empty string.** Null means *this reader has not
 * chosen*, which is what makes the server fall back to `Accept-Language`; taking a language choice back
 * is an ordinary thing a reader does, and a call that refused it would answer 400 for the one state the
 * schema calls ordinary.
 *
 * **Not `jsonPost`, for the reason {@link signOut} is not.** That folds in the humanity check, and this
 * is not a gated route, so a token folded in here would be an unexpected field on a request Better Auth
 * validates itself. The content type and the `{}` body are
 * the same 415 story as sign-out — a declared JSON type with no body is refused just as an undeclared
 * one is.
 *
 * **And it is kit code rather than an adopter's, because both alternatives are worse than this
 * function.** Standing up a second Better Auth client with `inferAdditionalFields` duplicates
 * configuration `@pithy-sh/auth` already owns. Reaching for {@link callAuth} instead means an adopter
 * spelling out the path, the content type and the guard themselves, one deep import below the surface
 * every other auth call in their app goes through, in a file a release can never fix.
 *
 * **The answer carries no user, whatever the route's own OpenAPI block advertises.** Better Auth's
 * `/update-user` ends `ctx.json({ status: true })`, so `value` is `{ status: true }` and
 * `value.locale` is `undefined`. Nothing is lost by that — a screen already has the value it just
 * wrote — but do not reach into it for the row.
 *
 * **A refusal is a failure to render and never a throw, and it is `client/unreadable` more often than
 * it looks.** This is Better Auth's own route, and Better Auth turns its own `APIError`s into
 * Responses inside `instance.handler`, so they never reach the `apiErrorToPithy` re-homing in
 * `../http/routes`. The body stays Better Auth's flat `{ message, code }` rather than the kit's error
 * envelope, and {@link AUTH_UNREADABLE} is what `readFailure` makes of anything that is not that
 * envelope: a signed-out reader's 401 reads as `client/unreadable`, and so does a tag the `Locale`
 * validator rejected. Which is enough for the caller this exists for — `useNegotiatedLocale` drops a
 * failed preference write either way, because the reader already has the language they picked.
 */
export function updateUser(
  fields: { locale?: string | null },
  options?: AuthClientOptions,
): Promise<AuthResult<Record<string, unknown>>> {
  return callAuth(
    "/update-user",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...fields }) },
    options,
    isObject,
  );
}

/** Sign in with a one-time code the user typed. The answer is the session it created. */
export function signInWithOtp(
  input: { email: string; otp: string },
  options?: AuthClientOptions,
): Promise<AuthResult<Record<string, unknown>>> {
  return callAuth("/sign-in/email-otp", jsonPost({ ...input }, options), options, isObject);
}

/**
 * Mail a one-time code.
 *
 * Gated: `options.attestation` attests over the request, and otherwise `options.gate` puts the humanity check's
 * token where the middleware reads it. A gate's refusal comes back with its code; see {@link isGateRefusal}.
 */
export function sendOtp(
  input: { email: string; type: "sign-in" },
  options?: AuthClientOptions,
): Promise<AuthResult<Record<string, unknown>>> {
  return gatedPost("/email-otp/send-verification-otp", { ...input }, options);
}

/**
 * Mail a magic link.
 *
 * `callbackURL` is the adopter's own screen, so it is theirs to name. Gated the same way as
 * {@link sendOtp}.
 */
export function sendMagicLink(
  input: { email: string; callbackURL: string },
  options?: AuthClientOptions,
): Promise<AuthResult<Record<string, unknown>>> {
  return gatedPost("/sign-in/magic-link", { ...input }, options);
}

/** A sign-in's answer: the raw session token a bearer session adopts, and whose it is. */
export interface SignedIn {
  /** The raw session token. A native app adopts it; on the web the cookie is already set. */
  token: string;
  /** The user now signed in. */
  user: AuthUser;
}

/** Whether a value is a sign-in with a token in it. */
function isSignedIn(value: unknown): value is SignedIn {
  return isRecord(value) && typeof value.token === "string" && value.token !== "" && isUser(value.user);
}

/**
 * Open a guest account: a user with no email, signed in on this device. The caller adopts `value.token`.
 *
 * Gated the same way as {@link sendOtp}. Each call the Worker takes is a new account, and a guest whose token is
 * lost cannot be recovered, so call it only when no session is held. A caller who is already a guest is refused
 * with `ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY`.
 */
export function signInAsGuest(options?: AuthClientOptions): Promise<AuthResult<SignedIn>> {
  return gatedPost("/sign-in/anonymous", {}, options, isSignedIn);
}

/** Whether a value is the answer to a request for a guest's email code. */
function isRequested(value: unknown): value is { requested: true } {
  return isRecord(value) && value.requested === true;
}

/**
 * Mail a guest the code that proves an email address. Needs the guest's session, and is gated the same way as
 * {@link sendOtp}. The answer is the same whether or not the address has an account.
 */
export function requestGuestEmail(
  input: { email: string },
  options?: AuthClientOptions,
): Promise<AuthResult<{ requested: true }>> {
  return gatedPost("/guest/email/request", { ...input }, options, isRequested);
}

/** What confirming a guest's email came to. */
export interface GuestEmailConfirmed extends SignedIn {
  /**
   * `added` when the guest's own account now holds the email, under the same user id. `joined` when the email
   * already had an account, and this device is now signed in to that one.
   */
  outcome: "added" | "joined";
}

/** Whether a value is a confirmed guest email. */
function isGuestEmailConfirmed(value: unknown): value is GuestEmailConfirmed {
  return isSignedIn(value) && "outcome" in value && (value.outcome === "added" || value.outcome === "joined");
}

/**
 * Prove a guest's email with the code mailed to it. Needs the guest's session.
 *
 * The caller adopts `value.token` whichever outcome it is: the token is new, and the guest's old one is dead. A
 * refusal with `auth/guest_merge_failed` changed nothing, so the guest asks for a new code and tries again.
 */
export function confirmGuestEmail(
  input: { email: string; code: string },
  options?: AuthClientOptions,
): Promise<AuthResult<GuestEmailConfirmed>> {
  // Not a gated route, so a check held for the whole page does not ride on it.
  const ungated: AuthClientOptions | undefined = options && { ...options, gate: undefined, attestation: undefined };
  return callAuth("/guest/email/confirm", jsonPost({ ...input }, undefined), ungated, isGuestEmailConfirmed);
}

/**
 * What asking for a social authorization URL produced. Three outcomes, and a screen must tell them apart.
 *
 * `authorize` is a URL to leave for. `unconfigured` is the provider being switched on in config with a
 * blank credential behind it — the server answers, and the URL it mints names no client. `refused` is
 * our own Worker not answering. Different faults, different copy, and collapsing them would tell a user
 * to try again when the fix is a secret nobody set.
 */
export type SocialSignIn =
  | { kind: "authorize"; url: string }
  | { kind: "unconfigured" }
  | { kind: "refused"; failure: AuthFailure };

/**
 * Whether an answer is an authorization URL a browser may be sent to, and the two reasons it might not be.
 *
 * **The scheme check.** `window.location.href = url` with a `javascript:` URL executes that script in
 * this page, so a response body is not something to hand straight to a navigator however trusted its
 * origin.
 *
 * **The `client_id` check.** An OAuth 2.0 authorization request must carry one, so an authorization URL
 * naming no client is a provider with a blank credential behind it. The client projection carries
 * booleans and never credentials, so a browser cannot know that in advance — refusing the *response* is
 * what turns a blank credential into a sentence on the screen rather than a bounce to Google's own
 * error page.
 */
function isAuthorization(value: unknown): value is { url: string } {
  if (!isRecord(value) || typeof value.url !== "string") return false;
  try {
    const parsed = new URL(value.url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    return (parsed.searchParams.get("client_id") ?? "") !== "";
  } catch {
    return false;
  }
}

/**
 * Ask for a provider's authorization URL.
 *
 * **No humanity check, deliberately**: the redirect carries no token to check and the provider runs its
 * own bot defense. Gating it would only stop people signing in.
 *
 * **`errorCallbackURL` is how a refusal gets back to a screen at all.** Absent it, Better Auth sends a
 * refused callback to `${baseURL}${basePath}/error`, which in production redirects on to the adopter's
 * home route carrying a query string no template reads — so the user lands on a page that says nothing
 * about what just happened. Pass the sign-in screen's own path and the refusal returns to the control
 * that started it, as `?error=<code>`, which is how a provider's refusal copy reaches the screen.
 *
 * **The value has a shape, and the Worker refuses one that does not fit.** An absolute URL on a
 * trusted origin, or a root-relative path — with **no fragment** and no `error`/`error_description`
 * parameter already on it. Better Auth appends `?error=<code>` to this string without parsing it, so a
 * `#` anywhere in it swallows the code the refusal screen is waiting for, and an `error` already there
 * makes two. A value that cannot be normalized is answered `400 validation/invalid_input` naming the
 * field, rather than quietly rewritten into a destination nobody asked for. A hash-routed error screen
 * passes its route as a query parameter instead. See `../http/errorCallbackUrl`.
 */
export async function startSocialSignIn(
  input: { provider: string; callbackURL: string; errorCallbackURL?: string },
  options?: AuthClientOptions,
): Promise<SocialSignIn> {
  // The gate is dropped rather than passed through, so a screen holding one client options object for
  // the whole page cannot accidentally gate this route.
  const ungated: AuthClientOptions | undefined = options && { ...options, gate: undefined, attestation: undefined };
  const result = await callAuth("/sign-in/social", jsonPost({ ...input }, undefined), ungated, isObject);
  if (!result.ok) return { kind: "refused", failure: result.failure };
  return isAuthorization(result.value) ? { kind: "authorize", url: result.value.url } : { kind: "unconfigured" };
}
