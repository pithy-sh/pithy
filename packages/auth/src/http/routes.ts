// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { NotFoundError, UnauthorizedError } from "@pithy-sh/core/src/error/pithyError";
import { describeRoute, type RouteResponse } from "@pithy-sh/core/src/http/routeSpec";
import { requireSameOrigin } from "@pithy-sh/core/src/http/sameOrigin";
import { validate } from "@pithy-sh/core/src/http/validation";
import { STORED_IMAGE_HEADERS, storedImageBytes } from "@pithy-sh/core/src/image/storedImage";
import { announceSessionRotated } from "@pithy-sh/core/src/session/rotated";
import { workerIdentity } from "@pithy-sh/core/src/worker/identity";
import { TURNSTILE_LOGIN_ACTION } from "@pithy-sh/turnstile/src/config/config";
import { turnstile } from "@pithy-sh/turnstile/src/http/middleware";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { userSessionTokens } from "../admin/users";
import { APPLE_APP_ATTESTATION_ROOT } from "../attestation/appAttest/root";
import { registerAppAttestKey } from "../attestation/appAttest/verifier";
import { issueChallenge } from "../attestation/challenge";
import { attestationIsConfigured } from "../attestation/config";
import { AttestationFailedError } from "../attestation/errors";
import { assertAttestationBlock, sendGate } from "../attestation/gate";
import { pathGate } from "../attestation/routes";
import { PLATFORM_VERIFIERS } from "../attestation/verifier";
import { correlation, emitDenied, emitDeviceRevoked, emitTokenRefresh, emitTokenReuseDetected } from "../audit/emit";
import type { AuthWiring } from "../capability";
import { resolveDb } from "../data/binding";
import { authDatabase } from "../data/tables";
import { deleteDevice, deviceSessionTokens, listDevices } from "../device/registry";
import { GUEST_SIGN_IN_PATH, guestEmailComposed } from "../guest/paths";
import { guestSeam } from "../guest/seam";
import { handleSettings } from "../handle/config";
import type { SignInMethods } from "../instance/signInMethods";
import { noticedRefusal } from "../lifecycle/enforce";
import { lifecycleDeps } from "../lifecycle/request";
import { isLifecycleRefusal } from "../lifecycle/state";
import { deleteUser } from "../lifecycle/transitions";
import { PROFILE_IMAGE_PATH } from "../profile/profile";
import {
  consumeSession,
  findConsumedToken,
  pruneConsumedTokens,
  recordConsumedToken,
  revokeFamily,
} from "../token/rotation";
import { registerAuthAdminRoutes } from "./adminRoutes";
import { bearerToken } from "./bearerToken";
import { guardErrorCallbackURL } from "./errorCallbackUrl";
import { apiErrorToPithy } from "./errors";
import { redirected, registerGuestRoutes } from "./guestRoutes";
import { registerHandleAdminRoutes } from "./handleAdminRoutes";
import { registerHandleRoutes } from "./handleRoutes";
import { exchangeHandoff, handOffToApp, startNativeSignIn } from "./handoff";
import { admitsRefusedAccount, lifecycleRedirect } from "./lifecycleGate";
import { accountHolder, requireAccountHolder, requireAuthUnnarrowed } from "./middleware";
import { requireFreshAuthentication } from "./providerFreshness";
import { collapseProviderRefusal } from "./providerRefusal";
import { getAuthInstance } from "./resolve";
import {
  AccountDeleteResponse,
  AppAttestKeyResponse,
  AttestationChallengeResponse,
  HandoffExchangeResponse,
  MyDeviceRevokeResponse,
  MyDevicesResponse,
  TokenRotateResponse,
} from "./responses";
import {
  AppAttestKeyBody,
  DeleteAccountBody,
  HandoffExchangeBody,
  RevokeDeviceBody,
  SocialSignInStartQuery,
} from "./schemas";
import { accountDeletionView } from "./views";

type Ctx = Context<PithyHonoEnv>;

/**
 * What a route answers when the answer is Better Auth's: the catch-all, and the two endpoints of its that
 * are mounted ahead of it for a gate. Its wire is its own contract (`handleBetterAuth` says why), so the
 * kit's contract points at it rather than restating it.
 */
const BETTER_AUTH_ANSWER: RouteResponse = {
  description: "Better Auth's own answer. See its endpoint reference.",
  contentType: "application/json",
};

/** One of Better Auth's sign-in endpoints, mounted ahead of the catch-all so the contract names it. */
interface SignInRoute {
  method: "get" | "post";
  path: string;
  summary: string;
  description: string;
  responses: Record<number, RouteResponse>;
}

/** Better Auth's sign-in endpoints for the methods composed. A method left out has none, and its paths answer 404. */
export function signInRoutes(methods: SignInMethods): SignInRoute[] {
  const routes: SignInRoute[] = [];
  if (methods.magicLink) {
    routes.push(
      {
        method: "post",
        path: "/sign-in/magic-link",
        summary: "Mail a link that signs this address in.",
        description:
          "Better Auth's endpoint. It answers the same whether or not the address has an account, so the answer never says which. Gated by Turnstile when it is composed, and by native app attestation in an environment with an attestation block.",
        responses: { 200: BETTER_AUTH_ANSWER },
      },
      {
        method: "get",
        path: "/magic-link/verify",
        summary: "Open a mailed link and sign its address in.",
        description:
          "Better Auth's endpoint, reached from the mail. It redirects to the link's `callbackURL` with the session, or to its `errorCallbackURL` with the refusal.",
        responses: { 302: { description: "A redirect to the screen the link named." } },
      },
    );
  }
  if (methods.emailOtp) {
    routes.push(
      {
        method: "post",
        path: "/email-otp/send-verification-otp",
        summary: "Mail a one-time code that signs this address in.",
        description:
          'Better Auth\'s endpoint. Only `type: "sign-in"` sends a mail. It answers the same whether or not the address has an account, so the answer never says which. Gated by Turnstile when it is composed, and by native app attestation in an environment with an attestation block.',
        responses: { 200: BETTER_AUTH_ANSWER },
      },
      {
        method: "post",
        path: "/sign-in/email-otp",
        summary: "Trade a mailed one-time code for a session.",
        description:
          "Better Auth's endpoint. A wrong or expired code is refused with its own `INVALID_OTP` or `OTP_EXPIRED`. Called with a guest's credential, it puts the email on the guest, or moves the device to the account that has it.",
        responses: { 200: BETTER_AUTH_ANSWER },
      },
    );
  }
  if (methods.guest) {
    routes.push({
      method: "post",
      path: GUEST_SIGN_IN_PATH,
      summary: "Open a guest account, with no email, and sign this device in.",
      description:
        "Better Auth's endpoint. Takes an empty JSON object and answers the session token and the new user, whose email is a placeholder no mail is ever sent to. Gated like the routes that send a sign-in email: by native app attestation in an environment with an attestation block, and by Turnstile when it is composed. A caller already signed in as a guest is refused.",
      responses: { 200: BETTER_AUTH_ANSWER },
    });
  }
  return routes;
}

function db(c: Ctx, wiring: AuthWiring) {
  return authDatabase(resolveDb(c.env, wiring.config.database));
}

/**
 * Register the auth routes onto the backend's Hono app.
 *
 * Order matters: the path gate comes first (`../attestation/routes.ts`), Pithy's own
 * routes are registered before the catch-all so they win, and Better Auth owns everything else under
 * `basePath`. A handler that returns a Response ends the chain, so the specific routes never fall
 * through to the catch-all. (The tier-1 edge rate limiter is contributed as capability *middleware*, so
 * it runs before session resolution — see `capability.ts`.)
 *
 * What each Pithy-owned route accepts, declared on its route line (schemas in `./schemas`):
 *
 * | Route                      | Verification    | Input                       |
 * | -------------------------- | --------------- | --------------------------- |
 * | `POST /token/rotate`       | bearer/session  | none — the credential only  |
 * | `POST /attestation/challenge` | public       | none                        |
 * | `POST /attestation/ios/keys` | public         | json `AppAttestKeyBody`     |
 * | `GET  /sign-in/social/start` | public        | query `SocialSignInStartQuery` |
 * | `POST /handoff`            | public          | json `HandoffExchangeBody`  |
 * | `POST /guest/email/*`      | bearer/session, a guest | see `./guestRoutes` |
 * | `GET  /devices`            | bearer/session  | none                        |
 * | `POST /devices/revoke`     | bearer/session  | json `RevokeDeviceBody`     |
 * | `DELETE /account`          | bearer/session  | json `DeleteAccountBody`    |
 * | `* /handle`, `/handles/*`  | see `./handleRoutes` | under `handles` only   |
 * | `*    /admin/*`            | control-plane   | see `./adminRoutes`         |
 *
 * The catch-all takes NO validator, deliberately: `handleBetterAuth` hands Better Auth `c.req.raw`,
 * and reading the body first would consume the stream. Better Auth validates its own endpoints and
 * answers its own refusals; what it rejects reaches a caller in its shape, not ours.
 *
 * **The admin routes must be registered before the catch-all, and it is not a style preference.**
 * `handleBetterAuth` returns a Response, which ends the chain — so a route registered after
 * `app.all(`${base}/*`)` is mounted, is visible in `app.routes`, and never runs. A management call to
 * `/auth/admin/users` would instead reach Better Auth, which knows no such endpoint, and the failure
 * would look like a 404 from the wrong layer. `routeContract.test.ts` proves the ordering with a real
 * request rather than by inspecting the route table, because the route table cannot see this.
 */
export function createAuthRoutes(wiring: AuthWiring): (app: Hono<PithyHonoEnv>) => void {
  return (app) => {
    const base = wiring.config.basePath;
    // The CSRF origin guard for our own mutating routes (Better Auth guards its own endpoints). The
    // same gate an adopter's routes wear: this capability publishes it bound to the origins it
    // resolved, and reads it back here rather than binding a second copy of the same decision.
    const csrf = requireSameOrigin();

    // The magic-link and OTP send routes, guest sign-in and `attestation.routes` are gated by Turnstile when it is composed, and by native app
    // attestation once any environment has a block (`../attestation/gate.ts` holds the rule between the two).
    // The Turnstile action is `@pithy-sh/turnstile`'s constant, never a literal: the widget is solved for the
    // same string through the client projection, and two copies disagreeing refuses every sign-in.
    const humanity = wiring.turnstile
      ? turnstile({
          mode: wiring.turnstile.mode,
          field: wiring.turnstile.token.field,
          header: wiring.turnstile.token.header,
          action: TURNSTILE_LOGIN_ACTION,
        })
      : undefined;
    const { attestation } = wiring.config;
    const guard = attestationIsConfigured(attestation)
      ? sendGate({
          attestation,
          database: wiring.config.database,
          verifiers: wiring.attestationVerifiers ?? PLATFORM_VERIFIERS,
          turnstile: humanity,
        })
      : humanity;
    // Ahead of every route, so nothing under `basePath` is reached by a spelling the gate did not read.
    app.use(`${base}/*`, pathGate(wiring.config, guard));
    if (attestationIsConfigured(attestation)) {
      app.post(
        `${base}/attestation/challenge`,
        describeRoute({
          summary: "Issue a single-use challenge for a native app attestation.",
          description:
            "A native app asks for one before each send. It attests over SHA-256 of the challenge followed by the send's exact body, and sends the result in the `x-pithy-attestation` header: unpadded base64url over the JSON `{ platform, challenge, assertion, keyId? }`. The challenge is good once, pass or fail, until `expiresAt`. An environment with no attestation block answers `auth/attestation_config`.",
          verification: ["public"],
          responses: { 200: AttestationChallengeResponse },
        }),
        (c) => issueAttestationChallenge(c, wiring),
      );
      app.post(
        `${base}/attestation/ios/keys`,
        describeRoute({
          summary: "Register an iOS app's App Attest key, with Apple's attestation of it.",
          description:
            "Once per key, before its first assertion. The app asks for a challenge, passes SHA-256 of its characters to `attestKey` as the client data hash, and sends the key id and the attestation object here. The certificate chain must lead to Apple App Attestation Root CA, the `rpIdHash` must be an allowed app's, and the key must be from Apple's production environment, or from either in dev, staging and a feature deployment. Then each send carries an assertion by this key in `x-pithy-attestation`. Any check that fails, a key already registered included, answers `auth/attestation_failed`; an environment with no attestation block answers `auth/attestation_config`.",
          verification: ["public"],
          responses: { 200: AppAttestKeyResponse },
        }),
        validate("json", AppAttestKeyBody),
        (c) => registerIosKey(c, wiring, c.req.valid("json")),
      );
    }

    // Rotate the refresh credential: mint a new session, revoke the presented one, return a fresh JWT.
    app.post(
      `${base}/token/rotate`,
      describeRoute({
        summary: "Trade the current session token for its successor, and a JWT for services outside this Worker.",
        description:
          "The presented session is spent. Presenting it again after a short grace window is read as theft, and revokes every session descended from the same sign-in.",
        verification: ["bearer", "session"],
        responses: { 200: TokenRotateResponse },
      }),
      csrf,
      (c) => rotateToken(c, wiring),
    );
    // The address a native app opens in the system browser's sign-in sheet to start a redirect sign-in, so the
    // provider's state cookie lands in the sheet's jar. Public, like `POST /sign-in/social`; the edge limiter covers it.
    app.get(
      `${base}/sign-in/social/start`,
      describeRoute({
        summary: "Start a native app's redirect sign-in inside the system browser.",
        description:
          "A native app opens this address in the system browser's sign-in sheet (ASWebAuthenticationSession, a Custom Tab) instead of posting `/sign-in/social` itself, so the signed `state` cookie Better Auth checks at the provider's callback lands in the browser that completes it. The answer is a redirect to the provider carrying that cookie. Only for the handoff: `callbackURL` must be in `trustedOrigins` and carry a well-formed `handoff_challenge`, or it is refused, and so is an `errorCallbackURL` outside `trustedOrigins`, and a navigation another page started (`Sec-Fetch-Site` other than `none`). A provider this Worker does not enable answers `core/not_found`. A web page keeps the JSON `POST /sign-in/social`.",
        verification: ["public"],
        responses: {
          302: { description: "A redirect to the provider's authorization page, setting the sign-in's state cookie." },
        },
      }),
      validate("query", SocialSignInStartQuery),
      (c) => startNativeSignIn(c, wiring, c.req.valid("query")),
    );
    // A native app trades the one-time code a redirect sign-in left on its app link for the session. Public: the
    // code and its verifier are the credential, single use and a minute long, and the edge limiter covers this path.
    app.post(
      `${base}/handoff`,
      describeRoute({
        summary: "Trade the one-time code a redirect sign-in left on an app's link for the session token.",
        description:
          "A social sign-in whose `callbackURL` is in `trustedOrigins` and carries a `handoff_challenge` (the S256 digest of a verifier the app holds) returns to that link with a `code` parameter instead of a cookie, whether the link is an https universal link or app link or a custom scheme. The code is good once, for sixty seconds, and only with the verifier. A spent, expired or unknown code, or a wrong or malformed verifier, is refused with `auth/handoff_invalid`, and any attempt spends the code. A custom-scheme link with no challenge gets `error=handoff_challenge_required` and no code; an https link with no challenge is a web page and gets its cookie. A magic link is handed off only to an https link: one to a custom scheme gets `error=handoff_scheme_refused`, and no session is kept. Device headers sent here register the device against the session.",
        verification: ["public"],
        responses: { 200: HandoffExchangeResponse },
      }),
      validate("json", HandoffExchangeBody),
      (c) => exchangeHandoff(c, wiring, c.req.valid("json")),
    );
    // Device management (bearer/session gated; the revoke is CSRF-guarded as a mutating route).
    app.get(
      `${base}/devices`,
      describeRoute({
        summary: "List the caller's own registered devices.",
        verification: ["bearer", "session"],
        responses: { 200: MyDevicesResponse },
      }),
      requireAuthUnnarrowed(),
      (c) => listMyDevices(c, wiring),
    );
    app.post(
      `${base}/devices/revoke`,
      describeRoute({
        summary: "Sign out one of the caller's own devices and forget it.",
        verification: ["bearer", "session"],
        responses: { 200: MyDeviceRevokeResponse },
      }),
      requireAuthUnnarrowed(),
      csrf,
      validate("json", RevokeDeviceBody),
      (c) => revokeMyDevice(c, wiring, c.req.valid("json")),
    );

    // The signed-in person deletes their own account — always soft, on the configured window. The one
    // route a suspended account still reaches: the app stores require that somebody can always leave, and a
    // suspension is no reason to keep them. CSRF-guarded as a mutating route; the subject is the session's own,
    // and nothing in the body can name another.
    app.delete(
      `${base}/account`,
      describeRoute({
        summary: "Delete the caller's own account. Always soft: restorable until the purge window closes.",
        description:
          "What the App Store and Google Play require of an app with accounts. A suspended account may still delete itself, with the session a sign-in carrying `x-pithy-intent: delete-account` gets it; a deleted one is refused with `auth/account_deleted`. Every session ends, this one included. The body must carry `confirm: true`.",
        verification: ["bearer", "session"],
        responses: { 200: AccountDeleteResponse },
      }),
      requireAccountHolder(),
      csrf,
      validate("json", DeleteAccountBody),
      (c) => deleteMyAccount(c, wiring),
    );

    // **Changing which providers can sign you in requires a recent authentication — both directions.**
    // Mounted explicitly ahead of the catch-all, or neither gate runs. `http/providerFreshness.ts`
    // carries the argument: Better Auth guards the two unevenly, and its guard on the unlink side reads
    // `session.createdAt`, which `/token/rotate` resets. Neither takes a kit validator — the body is
    // Better Auth's, and `handleBetterAuth` hands it `c.req.raw`, which is the catch-all's own reason.
    app.post(
      `${base}/link-social`,
      describeRoute({
        summary: "Connect another sign-in provider to the caller's account.",
        description:
          "Better Auth's endpoint, behind a kit gate: the caller must have signed in within the last fifteen minutes, or it is refused with `auth/session_not_fresh`. A guest is never refused for that. Its call is answered as `/sign-in/social`, because a guest linking a provider is adding the provider's email to its account, or joining the account that has it.",
        verification: ["bearer", "session"],
        responses: { 200: BETTER_AUTH_ANSWER },
      }),
      guestLinksBySigningIn(wiring),
      requireFreshAuthentication("link"),
      (c) => handleBetterAuth(c, wiring),
    );
    app.post(
      `${base}/unlink-account`,
      describeRoute({
        summary: "Disconnect a sign-in provider from the caller's account.",
        description:
          "Better Auth's endpoint, behind a kit gate: the caller must have signed in within the last fifteen minutes, or it is refused with `auth/session_not_fresh`.",
        verification: ["bearer", "session"],
        responses: { 200: BETTER_AUTH_ANSWER },
      }),
      requireFreshAuthentication("unlink"),
      (c) => handleBetterAuth(c, wiring),
    );

    // The caller's own stored picture, as bytes a browser can cache. No id in the path — see
    // `serveMyImage`, which is where the reason lives.
    app.get(
      `${base}${PROFILE_IMAGE_PATH}`,
      describeRoute({
        summary: "Read the caller's own stored picture.",
        description:
          "A picture linked from a provider, or stored as a vector, is not served here and answers 404. The response is private and immutable: the URL a client is handed carries the picture's version.",
        verification: ["bearer", "session"],
        responses: {
          200: { description: "The caller's stored picture, as PNG, JPEG or WebP bytes.", contentType: "image/*" },
        },
      }),
      requireAuthUnnarrowed(),
      (c) => serveMyImage(c, wiring),
    );

    // The handle routes, under `handles` only. Ahead of the catch-all, or they are dead.
    const handles = handleSettings(wiring.config.handles);
    if (handles) registerHandleRoutes(wiring, handles)(app);

    if (guestEmailComposed(wiring.config.methods)) {
      registerGuestRoutes(wiring, (c, request) => handleBetterAuth(c, wiring, request))(app);
    }

    // The sign-in endpoints this composition offers, so the contract names each one. Better Auth answers them.
    for (const route of signInRoutes(wiring.config.methods)) {
      app[route.method](
        `${base}${route.path}`,
        describeRoute({
          summary: route.summary,
          description: route.description,
          verification: ["public"],
          responses: route.responses,
        }),
        (c) => handleBetterAuth(c, wiring),
      );
    }

    // The control-plane management surface. Registered here, before the catch-all below, or it is dead.
    registerAuthAdminRoutes(wiring)(app);
    if (handles) registerHandleAdminRoutes(wiring, handles)(app);

    // Better Auth owns the rest (sign-in, verify, callback, sign-out, /token, /jwks, revoke-sessions…).
    app.all(
      `${base}/*`,
      describeRoute({
        summary: "Everything else under the auth path, answered by Better Auth.",
        description:
          "Sign-in, sign-up, verification, OAuth callbacks, sign-out, `/token`, `/jwks` and the rest of Better Auth's endpoints. Which credential an endpoint takes, if any, is its own decision.",
        verification: ["public", "session", "bearer"],
        methods: ["get", "post"],
        responses: { 200: BETTER_AUTH_ANSWER },
      }),
      (c) => handleBetterAuth(c, wiring),
    );
  };
}

/** The statuses that mean somebody was turned away, rather than that something is broken. */
const DENIED_STATUSES = new Set([400, 401, 403]);

/**
 * Whether a refused request on this path was an attempt to authenticate.
 *
 * **The audit action is `auth/signin`, so the path has to earn it.** `emitDenied` records
 * `auth/signin outcome=denied actorType=anonymous`, which is the row a brute-force alert counts — and
 * the catch-all under `basePath` carries far more than sign-in. Recording every 4xx there would write
 * a *failed sign-in* for a logged-out tab polling `/update-user` with a stale cookie, and would let an
 * unauthenticated loop against `/list-sessions` bury real credential-stuffing under noise wearing the
 * same anonymous shape.
 *
 * So: the routes where presenting something and being refused *is* the failed attempt — starting a
 * sign-in, completing one at an OAuth callback, and asking for the credential that starts one.
 */
function isSignInAttempt(path: string): boolean {
  return (
    path.includes("/sign-in/") ||
    path.includes("/callback/") ||
    path.includes("/magic-link/") ||
    path.includes("/email-otp/")
  );
}

/**
 * Record a Better Auth refusal on the audit trail.
 *
 * **Read off the Response, because a refusal never arrives as a throw.** `onAPIError: { throw: true }`
 * reads as though an endpoint's `APIError` reaches this module, and it does not: better-auth's
 * `onError` re-raises it (`better-auth/dist/api/index.mjs:193`) directly into better-call's own catch
 * (`better-call@1.4.0`, `dist/router.mjs:83-89`), which renders an `APIError` as a Response and returns
 * it. The throw is swallowed one frame later by the library that asked for it.
 *
 * A refusal recorded by catching an `APIError` would therefore never be recorded: no failed one-time code,
 * no bad magic link, no refused OAuth callback, which is the largest class of security event this
 * capability has.
 *
 * **The body is cloned, never consumed.** The Response is handed back to the caller untouched: Better
 * Auth's own flat shape is a contract adopters read through `createAuthClient`, and the browser client
 * reads it too, so nothing here rewrites it.
 */
async function auditRefusal(c: Ctx, pathname: string, response: Response): Promise<void> {
  if (!DENIED_STATUSES.has(response.status)) return;
  if (!isSignInAttempt(pathname)) return;

  let body: unknown;
  try {
    body = await response.clone().json();
  } catch {
    // A body that will not parse still refused somebody, but names no reason worth a row.
    return;
  }
  const code = (body as { code?: unknown } | null)?.code;

  // Record only the Better-Auth error *code* (e.g. INVALID_OTP) — never the message, which can
  // carry the submitted email or other request context (no PII in the audit trail).
  await emitDenied(c.var.emit, {
    ...correlation(c.req.raw.headers),
    detail: typeof code === "string" ? code : undefined,
  });
}

/**
 * Delegate to Better Auth's fetch handler, and record what it refused.
 *
 * **The answer is returned exactly as Better Auth wrote it, never re-homed in the kit envelope.**
 * `packages/auth/README.md` documents `createAuthClient` from `better-auth/client` as a first-class client
 * surface, and `@better-fetch/fetch` builds its error as `{ ...parsedBody, status }`, so rewriting the body
 * would make `error.code` `undefined` for every adopter on the documented path. The wire is Better Auth's
 * contract, and `readFailure` in `../client/api` reads it.
 *
 * The `catch` covers what better-call genuinely hands on: a non-`APIError` throw from an endpoint
 * (`router.mjs:88`), and a throw from a plugin's `onRequest` hook, which runs outside the router's own
 * try. A failure building the instance does **not** come this way — `getAuthInstance` is called before
 * it, and what that throws is already a `PithyError` for `pithyErrorHandler` to render.
 */
async function handleBetterAuth(c: Ctx, wiring: AuthWiring, asked: Request = c.req.raw): Promise<Response> {
  const instance = await getAuthInstance(c, wiring);

  // **A suspended or deleted account does not reach Better Auth as itself.** The session middleware
  // has already refused it an `AuthContext`, but Better Auth resolves its own session on these endpoints and
  // would happily mint a `/token` for it. So its verdict is applied here too, on every endpoint that acts as
  // the credential's holder — and not on the ones that end a session or start a new one. `./lifecycleGate`
  // says which, and why a stale cookie must not stop somebody else signing in.
  const pathname = new URL(asked.url).pathname;
  const refusal = noticedRefusal(c.req.raw);
  if (refusal && !admitsRefusedAccount(pathname.slice(wiring.config.basePath.length))) throw refusal;

  // **The first of the two guards on the refusal redirect.** `errorCallbackURL` is the caller's
  // string and `redirectOnError` builds the redirect on it, so the shape handed *in* decides
  // whether the collapse below is reading a query at all. `./errorCallbackUrl` normalizes it to something
  // the kit produced, or refuses it — and carries the argument for why guarding the input is not the same
  // job as reading the output, and why both stay.
  const request = await guardErrorCallbackURL(asked, asked.url);

  let response: Response;
  try {
    response = await instance.handler(request);
  } catch (error) {
    const pithy = apiErrorToPithy(error);
    // A sign-in refused because the account is suspended or deleted: the session hook threw it, so it
    // arrives here rather than as a Better Auth response, and is recorded here for the same reason.
    if (isLifecycleRefusal(pithy)) {
      if (isSignInAttempt(pathname)) {
        await emitDenied(c.var.emit, { ...correlation(c.req.raw.headers), detail: pithy.payload.code });
      }
      // A magic link is a browser navigation, so the refusal goes back to the screen the link named rather
      // than stranding the reader on this origin's 403. OTP and every JSON caller get the envelope.
      if (c.req.method === "GET" && pathname === `${wiring.config.basePath}/magic-link/verify`) {
        const redirect = lifecycleRedirect(
          new URL(request.url),
          wiring.config.baseURL,
          wiring.config.trustedOrigins,
          pithy,
        );
        if (redirect) return redirect;
      }
    }
    throw pithy;
  }

  // **The enumeration oracle on the social callback, closed here because here is the only place both
  // halves are in reach.** A refused social sign-in redirects with a code that says whether an
  // account exists at the address the provider handed over; `./providerRefusal` carries the full
  // argument and the roster. The collapse has to happen where the capability hands the response back,
  // rather than in an adopter's middleware, for a reason this line demonstrates: middleware could
  // rewrite the header and would then hold nothing to record, while from here the neutral code goes on
  // the wire *and* the true reason goes on the trail.
  //
  // **What this reads is the `Location` header, and that is the whole of the claim.** A composed plugin
  // that replaced the callback's response with a body carrying the code leaves nothing here to collapse,
  // so such a plugin is refused where it is composed instead — `../instance/refusalTransport`, gated in
  // `assertAdditivePlugins`. The guarantee is the kit's own routes plus any plugin that answers refusals
  // through `Location`; it is stated that way in `./providerRefusal` and it is bounded that way here.
  const collapsed = collapseProviderRefusal(asked.url, response);
  if (collapsed) {
    // **A 302 is not in `DENIED_STATUSES`, and this does not change that.** Widening it would be wrong:
    // a 302 is also what a *successful* OAuth callback answers with, so `auditRefusal` — which knows
    // only a status and a JSON body — would either read every completed social sign-in as a denial or
    // have to re-derive this decision from the Location header it is not looking at. The refusal is
    // recorded from the one place that has already established it is a refusal and knows which one.
    await emitDenied(c.var.emit, { ...correlation(c.req.raw.headers), detail: collapsed.reason });
    return collapsed.response;
  }

  const handedOff = await handOffToApp(c, wiring, instance, response);
  if (handedOff) return handedOff;

  await auditRefusal(c, pathname, response);
  return response;
}

/** Answer a guest's provider link as the sign-in it is, ahead of the recent sign-in rule that guards an account. */
function guestLinksBySigningIn(wiring: AuthWiring): MiddlewareHandler<PithyHonoEnv> {
  return async (c, next) => {
    if (!wiring.config.methods.guest || (await guestSeam(c, wiring).caller()) === null) return next();
    return handleBetterAuth(c, wiring, redirected(c, wiring, "/sign-in/social"));
  };
}

/**
 * Grace window after a token is consumed during which a replay is treated as a benign concurrent or
 * retried rotation — denied, but WITHOUT revoking the family — rather than compromise. It absorbs a
 * client that fires or retries the same rotation twice (a network race) so a legitimate double-submit
 * never signs the user out everywhere. A replay past the window is a genuine reuse and revokes.
 */
const ROTATION_REUSE_GRACE_MS = 30_000;

/**
 * Rotate the refresh credential. Validates the presented session, mints a fresh one (preserving the
 * device binding and refresh-token family), atomically revokes the old one, and returns a new access
 * token + refresh token. This is the "refresh credential rotates on use" primitive Better Auth does not
 * provide natively.
 *
 * Two hardenings over a naive rotate:
 *  - **Reuse detection.** A presented token that no longer resolves to a live session but was previously
 *    consumed is a replayed refresh token — the compromise signal for rotated refresh tokens
 *    (RFC 6819 §5.2.2.3). The whole family is revoked and the attempt denied. (Covers the bearer refresh
 *    flow — the mobile refresh credential; a cookie session presented after rotation already fails closed.)
 *  - **Race safety.** The old session is consumed by a conditional delete that exactly one concurrent
 *    rotation wins; the loser rolls back its freshly-minted successor. One presented token, one successor.
 */
async function rotateToken(c: Ctx, wiring: AuthWiring): Promise<Response> {
  const instance = await getAuthInstance(c, wiring);
  const headers = c.req.raw.headers;
  const database = db(c, wiring);
  const ctx = await instance.$context;
  const current = await instance.api.getSession({ headers });

  if (!current) {
    // The presented token resolves to no live session. If it was consumed by an earlier rotation, it is
    // a replay: compromise past the grace window (revoke the family), or a benign concurrent/retried
    // rotation within it (deny only). Otherwise the token is simply invalid or expired.
    const presented = bearerToken(headers);
    const consumed = presented ? await findConsumedToken(database, presented) : null;
    if (consumed) {
      if (Date.now() - consumed.rotatedAt.getTime() >= ROTATION_REUSE_GRACE_MS) {
        await revokeFamily(database, consumed.familyId, (token) => ctx.internalAdapter.deleteSession(token));
        await emitTokenReuseDetected(c.var.emit, {
          userId: consumed.userId,
          familyId: consumed.familyId,
          ...correlation(headers),
        });
        throw new UnauthorizedError({
          message: "This credential has been revoked.",
          action: "Sign in again to obtain a new session.",
        });
      }
      // Within the grace window: a superseded token from a race/retry. Deny, but leave the family — the
      // successor the winning rotation issued must keep working.
      throw new UnauthorizedError({
        message: "Authentication required.",
        action: "Retry with your current session or bearer token.",
      });
    }
    throw new UnauthorizedError({
      message: "Authentication required.",
      action: "Present a valid session or bearer token to rotate.",
    });
  }

  // An account that may not act gets no successor. `session.create.before` would refuse the mint below
  // anyway; refusing here, from the middleware's verdict, is what keeps the presented token unspent and the
  // successor never written, so a reinstated account's device still holds a credential that works.
  const refusal = noticedRefusal(c.req.raw);
  if (refusal) throw refusal;

  const ip = headers.get("cf-connecting-ip") ?? undefined;
  const userAgent = headers.get("user-agent") ?? undefined;
  const session = current.session as {
    token: string;
    deviceId?: string | null;
    familyId?: string | null;
    authenticatedAt?: Date | null;
  };
  const deviceId = session.deviceId ?? undefined;
  // Carry the family forward across the rotation; a session that never had one starts a family now.
  const familyId = session.familyId ?? crypto.randomUUID();
  // **And carry the authentication instant, which is the whole point of the column.** A rotation is the
  // same authentication continuing, not a new one — `createSession` would otherwise stamp `createdAt`
  // afresh and leave the freshness gate measuring nothing, resettable by anyone holding a stolen refresh
  // token.
  //
  // **A session with no authentication instant carries `null` forward, never `createdAt`.**
  // `internal-adapter.mjs:275` stamps `createdAt` *after* the caller's override, so a row's `created_at` is
  // the moment of its most recent rotation, and substituting it would hand that session an instant minutes
  // old — freshest for exactly the actor rotating a stolen token. `null` keeps the gate refusing until one
  // real sign-in.
  const authenticatedAt = session.authenticatedAt ?? null;

  // Mint the successor session and its access token BEFORE consuming the old one, so a transient signing
  // failure leaves the presented refresh token still valid (the successor simply expires unused) rather
  // than stranding the caller with no working credential.
  const next = await ctx.internalAdapter.createSession(current.user.id, undefined, {
    ipAddress: ip,
    userAgent,
    familyId,
    authenticatedAt,
    ...(deviceId ? { deviceId } : {}),
  });
  const access = await instance.api.getToken({ headers: new Headers({ authorization: `Bearer ${next.token}` }) });

  // Atomically consume the presented session. Of N concurrent rotations, exactly one wins the delete;
  // the losers roll back the successor they minted, so one presented token never yields two successors.
  const consumed = await consumeSession(database, session.token);
  if (!consumed.won) {
    await ctx.internalAdapter.deleteSession(next.token);
    throw new UnauthorizedError({
      message: "Authentication required.",
      action: "Retry with your current session or bearer token.",
    });
  }

  // Record the consumed token so a later replay is caught as reuse (the family is already carried forward).
  await recordConsumedToken(database, {
    token: session.token,
    familyId,
    userId: current.user.id,
    rotatedAt: new Date(),
  });
  await emitTokenRefresh(c.var.emit, { userId: current.user.id, sessionId: next.id, ip, userAgent });

  // State another capability keyed on the spent session follows it to the successor. A listener's failure is
  // logged and never fails the rotation, which has already happened.
  const failures = await announceSessionRotated(wiring.composed ?? [], {
    previousSessionId: current.session.id,
    sessionId: next.id,
    userId: current.user.id,
    env: c.env as unknown as Record<string, unknown>,
  });
  for (const failure of failures) {
    c.var.log?.child("auth").warn("a session-rotated listener failed; its state stayed on the spent session", {
      capability: failure.capability,
      error: failure.error instanceof Error ? failure.error.message : String(failure.error),
    });
  }

  // Bound the ledger to one session lifetime, past which an entry is kept only for a family a suspension held
  // open. Best-effort — a cleanup failure must never fail the rotation it rode in on.
  try {
    const now = new Date();
    await pruneConsumedTokens(database, new Date(now.getTime() - wiring.config.sessionExpiresIn * 1000), now);
  } catch {
    // Retention pruning is non-critical maintenance.
  }

  return c.json({ accessToken: access.token, refreshToken: next.token, expiresAt: next.expiresAt });
}

/** List the authenticated user's registered devices. */
async function listMyDevices(c: Ctx, wiring: AuthWiring): Promise<Response> {
  const userId = c.var.auth?.userId;
  if (!userId) throw new UnauthorizedError({ message: "Authentication required." });
  return c.json({ devices: await listDevices(db(c, wiring), userId) });
}

/**
 * Delete the caller's own account: soft, on the configured window, audited as `auth/user_self_deleted`
 * with them as the actor, and every session they hold ended after the columns are written — through Better
 * Auth's adapter, so `onSessionRevoked` hears each. No reason: a person leaving owes nobody one.
 */
async function deleteMyAccount(c: Ctx, wiring: AuthWiring): Promise<Response> {
  const holder = accountHolder(c);
  if (!holder) throw new UnauthorizedError({ message: "Authentication required." });
  const { ip, userAgent } = correlation(c.req.raw.headers);
  const deps = lifecycleDeps(c, wiring, {
    ip,
    userAgent,
    requestId: c.req.header("cf-ray"),
    metadata: { sessionId: holder.sessionId, suspended: holder.suspended },
  });
  const result = await deleteUser(deps, {
    userId: holder.userId,
    actor: { type: "user", id: holder.userId },
    reason: null,
  });
  const tokens = await userSessionTokens(db(c, wiring), holder.userId);
  const ctx = await (await getAuthInstance(c, wiring)).$context;
  for (const token of tokens) {
    await ctx.internalAdapter.deleteSession(token);
  }
  return c.json(accountDeletionView(result) satisfies AccountDeleteResponse);
}

/** Revoke one of the authenticated user's devices: sign out its sessions, then drop the device row. */
async function revokeMyDevice(c: Ctx, wiring: AuthWiring, body: RevokeDeviceBody): Promise<Response> {
  const userId = c.var.auth?.userId;
  if (!userId) throw new UnauthorizedError({ message: "Authentication required." });
  const deviceId = body.deviceId;
  const database = db(c, wiring);
  const tokens = await deviceSessionTokens(database, userId, deviceId);
  const ctx = await (await getAuthInstance(c, wiring)).$context;
  for (const token of tokens) {
    await ctx.internalAdapter.deleteSession(token);
  }
  await deleteDevice(database, userId, deviceId);
  await emitDeviceRevoked(c.var.emit, { userId, ...correlation(c.req.raw.headers) });
  return c.json({ revoked: tokens.length });
}

/**
 * Serve the signed-in caller's own stored picture.
 *
 * **There is no id in the path, and that is the security design rather than a simplification.** A
 * serving route addressed by user id has to answer *is this caller entitled to see this person*, and
 * this capability has no such notion — everyone signed in is a peer, so any answer it invented would be
 * either an enumeration oracle or a guess. The subject here is the session, so there is nothing to
 * enumerate. A roster of *other* people's faces is a tenancy question, and `@pithy-sh/organization`
 * answers it with membership, through the same core helpers.
 *
 * **A vector is refused rather than served with headers.** `storedImageBytes` answers null for one and
 * this 404s on null — so there is no arrangement of parameters that makes this origin return an SVG by
 * navigation, which would run script in it. `@pithy-sh/core/src/image/storedImage` carries the full
 * argument.
 *
 * A provider link 404s too, for the same reason it is not this origin's to serve: it is already a URL
 * somewhere else, and `userImageSource` hands the client that URL directly rather than this path.
 *
 * The response is `immutable` because `userImageSource` puts the row's `updatedAt` in the query, and
 * `private` because it was authorized against a session.
 */
async function serveMyImage(c: Ctx, wiring: AuthWiring): Promise<Response> {
  const auth = c.var.auth;
  if (!auth) throw new UnauthorizedError({ message: "Sign in to see this." });
  // Named columns, never `select *`: this table sits beside `pithy_auth_accounts`, and a habit of
  // widening a select on the auth schema is how a provider token reaches a log.
  const row = await db(c, wiring)
    .selectFrom("pithyAuthUsers")
    .select(["image"])
    .where("id", "=", auth.userId)
    .executeTakeFirst();
  const bytes = storedImageBytes(row?.image ?? null);
  if (!bytes) {
    // One answer for four different facts — no row, no picture, a linked one, a vector. The caller is
    // asking about themselves, so none of them is a secret; they are one answer because the route has
    // exactly one thing to say, which is *nothing to serve here*.
    throw new NotFoundError({
      message: "No picture to show.",
      detail: `user ${auth.userId}: ${row === undefined || row.image === null ? "no stored picture" : "picture is linked or a vector, neither served by URL"}`,
    });
  }
  return new Response(bytes.body as unknown as BodyInit, {
    headers: { "content-type": bytes.type, ...STORED_IMAGE_HEADERS },
  });
}

/**
 * Verify an App Attest attestation against the environment's iOS apps and, when it holds, store the
 * key so its later assertions verify. A failed attestation answers `auth/attestation_failed`.
 */
async function registerIosKey(c: Ctx, wiring: AuthWiring, body: AppAttestKeyBody): Promise<Response> {
  const environment = workerIdentity(c.env).environment;
  const settings = assertAttestationBlock(wiring.config.attestation, environment);
  const now = new Date();
  const verdict = await registerAppAttestKey({
    db: db(c, wiring),
    challenge: body.challenge,
    keyId: body.keyId,
    attestation: body.attestation,
    apps: settings.ios,
    environment,
    root: wiring.appAttestRoot ?? APPLE_APP_ATTESTATION_ROOT,
    now,
  });
  if (!verdict.ok) throw new AttestationFailedError({ detail: verdict.reason });
  c.header("cache-control", "no-store");
  return c.json({ keyId: body.keyId, registeredAt: now.toISOString() } satisfies AppAttestKeyResponse);
}

/** Issue an attestation challenge, where this environment has a block to judge its use by. */
async function issueAttestationChallenge(c: Ctx, wiring: AuthWiring): Promise<Response> {
  const { attestation } = wiring.config;
  assertAttestationBlock(attestation, workerIdentity(c.env).environment);
  const issued = await issueChallenge(db(c, wiring), { now: new Date(), expiresIn: attestation.challengeExpiresIn });
  c.header("cache-control", "no-store");
  return c.json({
    challenge: issued.challenge,
    expiresAt: issued.expiresAt.toISOString(),
  } satisfies AttestationChallengeResponse);
}
