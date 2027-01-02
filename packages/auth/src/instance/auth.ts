// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { type AuthContext, type BetterAuthPlugin, betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import {
  correlation,
  emitAfterRequest,
  emitHandoffIssued,
  emitProviderAccountChanged,
  emitProviderUnavailable,
} from "../audit/emit";
import {
  type AuthEmailDelivery,
  claimedDelete,
  markSessionEnded,
  messageDeliveryDuring,
  sessionEndedDuring,
} from "../audit/evidence";
import { KIT_SESSION_FIELDS, KIT_USER_FIELDS } from "../data/kitFields";
import type { AuthDatabase } from "../data/tables";
import { parseDeviceMeta, registerDevice } from "../device/registry";
import { guestFlow } from "../guest/flow";
import type { GuestSeam } from "../guest/seam";
import { PROVIDER_CHANGE_FRESH_AGE_SECONDS } from "../http/providerFreshness";
import { verificationLedger } from "../ledger/record";
import { signInAdmission } from "../lifecycle/enforce";
import { holdSuspendedGuest } from "../lifecycle/heldSessions";
import { recordActivity } from "../lifecycle/inactivity";
import { refuseUnsafeProfile, sanitizeProfile } from "../profile/profile";
import { issueHandoff } from "../token/handoff";
import { defaultGithubUserInfo, type GithubUserInfoResolver } from "./githubUserInfo";
import { microsoftProfileToUser } from "./microsoftEmail";
import { kitPlugins } from "./plugins";
import type { HoldIdentity } from "./providerSignInGate";
import {
  providerUnavailable,
  type ResolvedProviders,
  type SocialProviderId,
  unavailableProviderFor,
} from "./providers";
import { betterAuthSecrets, type SessionSecretVersions } from "./sessionSecrets";
import { ALL_SIGN_IN_METHODS, emailSignInComposed, type SignInMethods } from "./signInMethods";

/**
 * One provider's sign-up policy, in Better Auth's spelling. Every provider block applies it, because `allowSignUp` is
 * declared on the toggle all of them share. Permitted is the absence of the key, so Better Auth's own default stands.
 */
function signUpOption(allowed: boolean): { disableSignUp?: true } {
  return allowed ? {} : { disableSignUp: true };
}

/**
 * Build the `socialProviders` block from whichever provider credentials were resolved. It reads only the resolved
 * credentials on `deps`, never the database.
 *
 * Only a `ready` provider is registered. An `unresolvable` one is left out, so one unreadable credential does not
 * take magic link, OTP or the other providers down with it.
 */
export function socialProviders(deps: AuthInstanceDeps): Record<string, unknown> | undefined {
  const providers: Record<string, unknown> = {};
  if (deps.google.state === "ready") {
    providers.google = {
      clientId: deps.google.credentials.clientId,
      clientSecret: deps.google.credentials.clientSecret,
      accessType: "offline",
      prompt: "select_account consent",
      ...signUpOption(deps.providerSignUp.google),
    };
  }
  if (deps.apple.state === "ready") {
    const apple = deps.apple.credentials;
    providers.apple = {
      clientId: apple.clientId,
      clientSecret: apple.clientSecret,
      ...(apple.appBundleIdentifier ? { appBundleIdentifier: apple.appBundleIdentifier } : {}),
      ...signUpOption(deps.providerSignUp.apple),
    };
  }
  if (deps.facebook.state === "ready") {
    // Assert Facebook's email as verified. Facebook confirms a user's email before it will return it,
    // and Better Auth validates the access token against this app before trusting the `/me` profile —
    // so the email is genuinely the authenticated user's, verified by Facebook (the same trust Google
    // and Apple get). Better Auth otherwise defaults Facebook's `emailVerified` to `false` (its OAuth
    // response carries no `email_verified` claim, and the Graph API exposes no such field), which would
    // wrongly route every Facebook sign-in through verify-to-link. `mapProfileToUser` overrides only
    // Facebook's own email; Facebook stays out of `trustedProviders`.
    providers.facebook = {
      clientId: deps.facebook.credentials.clientId,
      clientSecret: deps.facebook.credentials.clientSecret,
      scope: ["email"],
      mapProfileToUser: () => ({ emailVerified: true }),
      ...signUpOption(deps.providerSignUp.facebook),
    };
  }
  if (deps.github.state === "ready") {
    // `user:email` (Better Auth's default GitHub scope, requested explicitly here) lets the provider
    // read the primary email's verified flag from the GitHub emails API — the signal account-linking
    // gates on. GitHub is not a trusted provider, so an unverified GitHub email never auto-links.
    providers.github = {
      clientId: deps.github.credentials.clientId,
      clientSecret: deps.github.credentials.clientSecret,
      scope: ["user:email"],
      // The kit's own resolution rule, or the adopter's. Better Auth's stock resolver falls back to `emails[0]` when it
      // finds no primary, which could open a second, empty account at an address the person did not sign up with.
      getUserInfo: deps.resolveGithubUserInfo ?? defaultGithubUserInfo(),
      ...signUpOption(deps.providerSignUp.github),
    };
  }
  if (deps.microsoft.state === "ready") {
    // Entra ID cannot vouch for an email it did not verify: work and school tokens carry no
    // `email_verified`, and `email` is a directory attribute a tenant admin sets to anything. So
    // Microsoft stays out of `trustedProviders`, and `mapProfileToUser` decides the flag from the two
    // claims Microsoft computes and a tenant cannot write — `./microsoftEmail.ts` has the rule. It is
    // spread over Better Auth's own default, which reads claims a tenant can influence.
    const microsoft = deps.microsoft.credentials;
    providers.microsoft = {
      clientId: microsoft.clientId,
      clientSecret: microsoft.clientSecret,
      tenantId: microsoft.tenantId,
      // The stock resolver fetches a Graph photo and stores it as `data:image/jpeg;base64, …` — a space
      // after the comma, which `../profile/profile.ts` refuses, so the create hook would drop every one.
      // A third-party fetch per sign-in for a value that is always discarded is not worth making.
      disableProfilePhoto: true,
      mapProfileToUser: microsoftProfileToUser,
      ...signUpOption(deps.providerSignUp.microsoft),
    };
  }
  return Object.keys(providers).length > 0 ? providers : undefined;
}

/**
 * The providers whose email links into an existing account on the strength of their name alone.
 *
 * Google and Apple, and nobody else, permanently. Facebook's verified flag is asserted in its block with
 * a reason; GitHub's comes from its emails API; Microsoft's is decided per sign-in by
 * `./microsoftEmail.ts`, because Entra ID cannot vouch for an email it did not verify. Adding a provider
 * here would skip the verified half of the linking gate for it — `./providerSignInGate.ts` reads the same
 * list off the context.
 */
export const TRUSTED_PROVIDERS: readonly string[] = ["google", "apple"];

/**
 * The seeding guard: a new account may be created only for an email a provider has **verified**.
 *
 * Passwordless sign-up (magic link / OTP) always creates `emailVerified: true`; a social sign-up
 * carries the provider's own flag. Refusing an unverified-email create closes the rival-account
 * seeding vector — otherwise an untrusted provider (e.g. a GitHub account holding an *unverified*
 * email at someone else's address) could mint a row that a later magic-link login by the true owner
 * would inherit. Returns `true` when the create must be refused. Account *linking* into an existing
 * user is handled separately by Better Auth's `trustedProviders` gate; this only guards creation.
 */
export function isUnverifiedSignup(user: { emailVerified?: boolean | null }): boolean {
  return user.emailVerified !== true;
}

/**
 * Refuse a write whose `name` or `image` is not a shape this kit will render, with a 400 naming the
 * field.
 *
 * The decision is `../profile/profile.ts`'s and is pure; this is the half that needs `APIError`, which
 * is what turns a refusal into a 400 instead of a row that throws on every later read. That failure
 * mode is the one `../data/kitFields.ts` already documents for `locale`: a bad value written once makes
 * the *listing* fail for every operator rather than only for its author.
 */
function refuseUnsafeProfileFields(user: { name?: unknown; image?: unknown }): void {
  const refusal = refuseUnsafeProfile(user);
  if (!refusal) return;
  throw new APIError("BAD_REQUEST", { code: "INVALID_PROFILE_FIELD", message: refusal.message });
}

/** The endpoint context a database hook is handed, narrowed to what attribution and refusal need. */
interface HookContext {
  headers?: Headers;
  context?: { session?: { user?: { id?: string } } | null };
  /** The endpoint path this write was reached from, e.g. `/callback/google`. Absent outside an endpoint. */
  path?: string;
}

/**
 * Refuse a session for an account that may not act, in the shape the endpoint creating it can answer.
 *
 * **On the social callback, an `APIError` carrying the kit's code**, because that endpoint answers a refusal
 * by redirecting to the caller's `errorCallbackURL` with `?error=<code>` — but only for an `APIError`
 * (`callback.mjs:192`). A `PithyError` would escape it and leave a browser mid-OAuth on a bare 403 body
 * instead of back on the adopter's screen. The code is the same string either way, and the reason travels as
 * `error_description`, which is where Better Auth puts a refusal's message.
 *
 * **Everywhere else, the `PithyError` itself**, which `handleBetterAuth` renders through the one error
 * envelope — or, on the magic-link verify redirect, turns into the same `?error=` redirect.
 */
function refuseSession(refusal: PithyError, ctx: HookContext | null | undefined): never {
  if (ctx?.path?.startsWith("/callback/")) {
    // Spelled out per code rather than copied off the payload, so `providerRefusal.test.ts` — which reads
    // every `APIError` code in this package off the source — sees both and holds each to a verdict.
    const message = refusal.payload.message;
    if (refusal.payload.code === "auth/account_deleted") {
      throw new APIError("FORBIDDEN", { code: "auth/account_deleted", message });
    }
    if (refusal.payload.code === "auth/guest_merge_failed") {
      throw new APIError("INTERNAL_SERVER_ERROR", { code: "auth/guest_merge_failed", message });
    }
    throw new APIError("FORBIDDEN", { code: "auth/account_suspended", message });
  }
  throw refusal;
}

/** Run a step of a session's creation, refusing the session the way {@link refuseSession} does when it refuses. */
async function refusingSession(ctx: HookContext | null | undefined, step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch (failure) {
    if (failure instanceof PithyError) refuseSession(failure, ctx);
    throw failure;
  }
}

/**
 * Who caused a row change, read from the endpoint context Better Auth hands a database hook.
 *
 * **An absent context is information.** A hook reached from `/unlink-account` gets the endpoint context with the
 * caller's session on it; one reached from a script, a queue consumer or a migration gets `null`. So `fromRequest`
 * tells nobody was calling (`system`) from a caller with no session (`anonymous`), and a cascade is not recorded as the
 * account owner's own action.
 *
 * A cascade is not `system` by itself. One driven through an endpoint arrives with that endpoint's session and headers,
 * and the operator who drove it is the actor of every row it writes.
 */
function callerOf(ctx: HookContext | null | undefined): {
  callerId: string | null;
  fromRequest: boolean;
  headers: Headers | undefined;
} {
  return {
    callerId: ctx?.context?.session?.user?.id ?? null,
    fromRequest: Boolean(ctx),
    headers: ctx?.headers,
  };
}

/**
 * What the instance hands to Pithy's email seam to deliver. The route never sends inline — the hook
 * enqueues an `@pithy-sh/email` job (`magicLink`/`otp` template) which a Workflow delivers.
 */
export type AuthEmailMessage =
  | { to: string; template: "magicLink"; token: string; url: string }
  | { to: string; template: "otp"; code: string };

/**
 * The email-delivery seam: enqueue, never send inline. Injected so the instance stays I/O-agnostic.
 *
 * Its answer is the evidence behind `auth/magic_link_sent` and `auth/otp_sent`: queued, withheld with a reason, or
 * failed. The endpoint answers 200 in every case, so nothing else can tell those events whether a message exists.
 *
 * Internal. `../email/send.ts`'s `makeSendAuthEmail` produces it and `../http/resolve.ts` wires it. An adopter never
 * supplies one.
 */
export type SendAuthEmail = (message: AuthEmailMessage) => Promise<AuthEmailDelivery>;

/**
 * Everything the Better-Auth instance needs, resolved per invocation from config + request env.
 *
 * Generic in the adopter's plugin tuple so the composed instance's type — and therefore its `$Infer`
 * surface — reflects what was actually composed rather than only the kit's own.
 */
export interface AuthInstanceDeps<Plugins extends readonly BetterAuthPlugin[] = readonly BetterAuthPlugin[]>
  extends ResolvedProviders {
  /** The shared Kysely over the `pithy_auth_*` tables (carries `CamelCasePlugin`). */
  db: AuthDatabase;
  /** The Better-Auth signing/encryption secret, sourced from `@pithy-sh/secrets` — the current version. */
  secret: string;
  /**
   * Every retained version of the session secret, when the caller resolved them. Better Auth then gets the whole set,
   * newest first, so a value sealed under the previous version still opens during a rotation's overlap; see
   * `./sessionSecrets.ts`. Absent, as in a seed or a test, it gets `secret` alone.
   */
  sessionSecrets?: SessionSecretVersions;
  /** The public base URL of this environment's auth worker (no trailing slash). */
  baseURL: string;
  /** The mount path; must equal the Hono route the handler is mounted under. */
  basePath: string;
  /** Web origins and mobile deep-link schemes allowed as OAuth/redirect targets and for CSRF origin checks. */
  trustedOrigins: string[];
  // The social providers arrive from `ResolvedProviders`, each `disabled`, `ready` with its credentials, or
  // `unresolvable`. Unlike `db` and `secret`, one that will not resolve does not fail the instance.
  /** Deliver a magic link or OTP. Enqueues an email job; never sends inline. */
  sendEmail: SendAuthEmail;
  /**
   * The catalog locale this request negotiated, or `null` when nothing did. The translator plugin answers Better Auth's
   * own refusals in it.
   */
  locale?: string | null;
  /** Session lifetime in seconds. */
  sessionExpiresIn: number;
  /** How often (seconds) an active session's expiry slides forward. */
  sessionUpdateAge: number;
  /** Magic-link / OTP token lifetime in seconds. */
  verificationExpiresIn: number;
  /** OTP length (digits). */
  otpLength: number;
  /** When true, sign-in never provisions a new user (existing accounts only). Magic link and OTP. */
  disableSignUp: boolean;
  /** Which email sign-in methods to compose. Absent means both, as an instance built outside a config gets. */
  methods?: SignInMethods;
  /**
   * Whether each social provider may create an account, from that provider's `allowSignUp` toggle.
   *
   * Separate from {@link disableSignUp}, which covers magic link and OTP, so a project can allow email sign-up and
   * refuse it for one provider. A provider whose address differs from the person's account would otherwise open a
   * second, empty one.
   */
  providerSignUp: Readonly<Record<SocialProviderId, boolean>>;
  /**
   * How a GitHub identity is resolved, or `undefined` for the kit's own rule.
   *
   * The one seam an adopter overrides to build a richer ladder — `getUserInfo` is the only hook running
   * before both fetches and before `mapProfileToUser`, and the only one holding the OAuth token. See
   * `githubUserInfo.ts` for the default and why it is primary-only.
   */
  resolveGithubUserInfo?: GithubUserInfoResolver;
  /** Audit seam — emits `auth/*` events. A no-op when the audit capability is absent. */
  emit: AuditEmit;
  /**
   * This request's headers, threaded for the one seam that cannot reach them itself.
   *
   * `./providerSignInGate` decides a refused provider sign-in from inside `getUserInfo`, which Better
   * Auth hands the OAuth tokens and nothing else — so the `ip` and `user-agent` every other denial row
   * carries have to arrive from here. Optional, because `makeAuth` is also called where there is no
   * request: the seeds, `../test-utils/liveApp.ts`, an adopter building an instance by hand.
   */
  requestHeaders?: Headers;
  /** What a sign-in by a guest asks of this request. Present only where `methods.guest` is on. */
  guests?: GuestSeam;
  /**
   * Called when a session row is deleted: a sign-out, a revoke, an admin ending somebody's devices.
   *
   * Other capabilities key state by session id, and nothing else tells them the session has gone.
   * `@pithy-sh/organization` keys its acting selection this way, in a table with no TTL and no sweep. The project that
   * composes both wires it, because tenancy depends on auth and not the reverse.
   *
   * **Non-fatal by contract.** The session is already gone when this runs, so a failure must not turn a completed
   * sign-out into an error the caller retries. Implementations swallow their own.
   */
  onSessionRevoked?: (session: { id: string; userId: string }) => Promise<void>;
  /**
   * The adopter's additional Better Auth plugins, from `auth({ plugins: [...] })`. Composed **after**
   * the kit's own, never in place of one — `assertAdditivePlugins` has already refused a list that
   * names one of them.
   */
  plugins: Plugins;
}

/**
 * The concrete return type of `makeAuth` — the Better-Auth instance with Pithy's plugin set, and the
 * adopter's on top of it.
 *
 * Parameterized in the plugin tuple so an adopter can name the instance their own composition produces:
 * `AuthInstance<[ReturnType<typeof organization>]>`. That is the type
 * `inferAdditionalFields<…>()` needs on the client, and the reason the plugin tuple is threaded through
 * `makeAuth` rather than widened to `BetterAuthPlugin[]` at the door.
 */
export type AuthInstance<Plugins extends readonly BetterAuthPlugin[] = readonly BetterAuthPlugin[]> = ReturnType<
  typeof makeAuth<Plugins>
>;

/**
 * Build the Better-Auth instance for one request.
 *
 * Passwordless only — `emailAndPassword` is never enabled. The Kysely adapter wraps our shared
 * `CamelCasePlugin` instance, so Better Auth's camelCase model names + fields map to the snake_case
 * `pithy_auth_*` columns the migration created. Dates are ISO-8601 text on SQLite; ids are WebCrypto
 * UUIDs; rate limiting is durable (D1-backed) since memory limiting is per-isolate on Workers.
 */
export function makeAuth<const Plugins extends readonly BetterAuthPlugin[]>(deps: AuthInstanceDeps<Plugins>) {
  // One ledger per instance: the database hooks below and the plugins' send callback each see part of a request, and it
  // pairs what they saw. See `../ledger/record.ts`.
  const ledger = verificationLedger(deps.db);
  const flow = guestFlow(deps.db, deps.guests, deps.requestHeaders);
  /**
   * A session was just written with an ordinary expiry. When a suspension landed while it was being written, hold it
   * like the guest's others; see `../lifecycle/heldSessions.ts`. Swallowed, because the session already exists.
   */
  const holdForGuest = (userId: string) =>
    holdSuspendedGuest(deps.db, userId, deps.sessionExpiresIn, new Date()).catch(() => undefined);
  const holdIdentity: HoldIdentity = async ({ sealed, challenge }) => {
    const { code } = await issueHandoff(deps.db, { identity: sealed, challenge, now: new Date() });
    await emitHandoffIssued(deps.emit, {
      outcome: "success",
      userId: null,
      sessionId: null,
      ...correlation(deps.requestHeaders),
    });
    return code;
  };
  return betterAuth({
    appName: "Pithy",
    baseURL: deps.baseURL,
    basePath: deps.basePath,
    ...(deps.sessionSecrets === undefined ? { secret: deps.secret } : betterAuthSecrets(deps.sessionSecrets)),
    telemetry: { enabled: false },
    trustedOrigins: deps.trustedOrigins,
    database: { db: deps.db, type: "sqlite", transaction: false },
    advanced: {
      database: {
        // WebCrypto UUID ids for every model — anti-enumeration, Workers-safe.
        generateId: () => crypto.randomUUID(),
        // Off at runtime, and checked in CI instead. Better Auth caches the verdict per instance, and this instance is
        // built per request (`../http/resolve.ts`), so the check would add its D1 statements to every request.
        // `migrations/betterAuthSchemaDrift.workers.test.ts` runs the same check against the kit's own migrations.
        validateSchema: false,
      },
    },
    // Better Auth's errors bubble out of `handler` so the Hono boundary maps them to PithyError.
    //
    // Without this, better-call does not recognize the `PithyError` the `before` hook throws: it logs the whole
    // payload, secret name included, and answers a bodyless 500. `onAPIError.onError` cannot replace it, because its
    // return value is ignored.
    onAPIError: { throw: true },
    databaseHooks: {
      /**
       * The verification ledger's two hooks on Better Auth's own verification rows.
       *
       * `create.after` remembers the row: a sign-in link or code about to be sent, OAuth state, or a wrong code
       * re-created with one more attempt counted. `../ledger/record.ts` tells them apart by what follows.
       *
       * `delete.before` remembers the row about to be consumed. It returns nothing, so it never vetoes. It is not a
       * `claimedDelete`, which would delete the row before the consume could read it.
       */
      verification: {
        create: {
          after: async (verification, ctx) => {
            await ledger.created(verification, (ctx as { context?: unknown } | null | undefined)?.context);
          },
        },
        delete: {
          before: async (verification, ctx) => {
            ledger.consuming(verification, (ctx as { context?: unknown } | null | undefined)?.context);
          },
        },
      },
      user: {
        create: {
          // Seeding guard: refuse to create a user whose email a provider has not verified. Every
          // passwordless sign-up creates emailVerified=true and every trusted/verified social sign-up
          // carries a verified flag, so only an untrusted+unverified social sign-up is blocked — the
          // vector where a provider could seed a rival row at an address the caller doesn't own.
          before: async (user, ctx) => {
            // A guest's placeholder address is nobody's, so it seeds no rival row. The name the guest sign-in makes
            // up is dropped: an empty one is what a screen reads as "no name yet".
            if (flow.admits(user, (ctx as HookContext | null | undefined)?.path))
              return { data: { ...user, name: "" } };
            if (isUnverifiedSignup(user)) {
              throw new APIError("FORBIDDEN", {
                code: "EMAIL_NOT_VERIFIED",
                message:
                  "This email isn't verified by the provider. Sign in with a magic link to verify it, then connect the provider.",
              });
            }
            // **Sanitized, not refused.** This is a provider's profile arriving mid-sign-in, and the
            // person signing in did not choose it — see `../profile/profile.ts`. A long name is
            // truncated, an avatar this kit will not hold becomes initials, and they get in.
            const safe = sanitizeProfile(user);
            if (Object.keys(safe).length > 0) return { data: { ...user, ...safe } };
          },
        },
        update: {
          // The profile gate. **Every** write to `name` or `image` passes through here — Better Auth's
          // own `/update-user`, an adopter's route, an admin tool — because the hook is at the adapter
          // rather than at any one door. `../profile/profile.ts` records why a validator declared
          // beside the column would not have run: `parseUserInput` reaches the additional fields only,
          // and these two are Better Auth's own.
          before: async (user) => {
            refuseUnsafeProfileFields(user);
          },
        },
      },
      account: {
        /**
         * The provider-link trail, recorded where the account table changes.
         *
         * An account row is what lets a provider sign in as somebody. Better Auth writes and removes one from several
         * directions: the social callback, `linkAccount`, `/unlink-account`, and the cascade when a user is deleted.
         * All of them pass through these hooks, and an endpoint cannot stand in for them: `/link-social` only records
         * that a link was requested.
         *
         * After, not before, so a slow or failing audit seam can neither hold up nor refuse a link or an unlink.
         */
        create: {
          after: async (account, ctx) => {
            flow.linked(account.id);
            await emitProviderAccountChanged(deps.emit, {
              change: "link",
              account,
              ...callerOf(ctx),
            });
          },
        },
        /**
         * Through `claimedDelete`, because `delete.after` fires on the row that was read: two concurrent unlinks of one
         * account both reach it, and the trail would count one removal twice. The pair runs this body only for the
         * caller whose statement removed the row. Every `delete.after` here goes through it; see
         * `../audit/evidence.ts`.
         */
        delete: claimedDelete<{ id: unknown }, HookContext | null | undefined>({
          db: deps.db,
          table: "pithyAuthAccounts",
          after: async (account, ctx) => {
            await emitProviderAccountChanged(deps.emit, {
              change: "unlink",
              account,
              ...callerOf(ctx),
            });
          },
        }),
      },
      session: {
        create: {
          /**
           * Stamp when this session's holder authenticated, and bind the session to its device.
           *
           * **`authenticatedAt` is stamped here and nowhere else.** A sign-in is an authentication; `/token/rotate` is
           * not, and carries the original instant forward through `createSession`'s override. A field `defaultValue`
           * cannot do this: `getSessionDefaultFields` is spread into the row after the override, so it would replace
           * the carried value and every rotation would read as a recent sign-in.
           *
           * Every other `createSession` counts as an authentication. `better-auth/plugins/admin`'s `impersonateUser`
           * would be wrong here, because an impersonated session could attach a provider to the account. The kit does
           * not compose that plugin.
           *
           * The device is bound only when the request carried device headers. A rotation passes `deviceId` by override.
           */
          before: async (session, ctx) => {
            // **No session for an account that may not act.** Every sign-in and every token refresh creates its session
            // here, so this one check makes a suspension hold at every door. The row is read rather than trusted from
            // the caller: nothing that arrives with a sign-in may say whether its own account is suspended.
            //
            // One exception: a suspended account that signs in to delete itself. The app stores require that a person
            // can always leave, and a suspension has already revoked every session an account with an email held. Every
            // request the new session makes is refused except `DELETE /auth/account`; see `admitsDeletionSignIn`.
            const meta = ctx?.headers ? parseDeviceMeta(ctx.headers) : undefined;
            try {
              const admission = await signInAdmission(deps.db, session.userId, ctx?.headers, new Date());
              await refusingSession(ctx, async () => {
                if (admission instanceof PithyError) throw admission;
                // Before the device is registered: a merge the app's hook refuses leaves the device the guest's.
                await flow.sessionStarting(session.userId, admission);
              });
              if (meta) {
                await registerDevice(deps.db, meta, {
                  userId: session.userId,
                  lastIp: session.ipAddress ?? null,
                  now: new Date(),
                });
              }
            } catch (failure) {
              const adapter = (ctx as { context?: AuthContext } | null | undefined)?.context?.internalAdapter;
              if (adapter) await flow.undo(adapter);
              throw failure;
            }
            // **`undefined` and `null` are different answers here.** Absent is a sign-in: stamp it. Null is a rotation
            // of a session with no recorded instant, and it must stay null so the freshness gate keeps refusing it.
            // `??` would stamp both, which fails open.
            const carried = (session as { authenticatedAt?: Date | null }).authenticatedAt;
            const authenticatedAt = carried !== undefined ? carried : new Date();
            if (!meta) return { data: { ...session, authenticatedAt } };
            return { data: { ...session, deviceId: meta.id, authenticatedAt } };
          },
          /**
           * Stamp the sign-in link or code this session was made from as used, and name the account a sign-up just
           * created. Only a row consumed earlier in this same request is stamped, so a token refresh, an OAuth callback
           * and every other session stamp nothing; see `../ledger/record.ts`. After, because the session exists by now:
           * a sign-in the `before` above refused stamps nothing.
           */
          after: async (session, ctx) => {
            const endpoint = ctx as { context?: AuthContext } | null | undefined;
            const adapter = endpoint?.context?.internalAdapter;
            if (adapter) await refusingSession(ctx, () => flow.sessionStarted(session, adapter));
            await ledger.signedIn((ctx as { context?: unknown } | null | undefined)?.context, session.userId);
            // The account's activity clock, which the retention policy's class ages count from. After, so a
            // refused sign-in stamps nothing; swallowed, because the session it records already exists.
            await recordActivity(deps.db, session.userId, new Date()).catch(() => undefined);
            await holdForGuest(session.userId);
          },
        },
        update: {
          /**
           * The activity clock again, for a session that stays open. Better Auth slides a session forward in place
           * once `updateAge` has passed, and that refresh is an update, never a create, so the hook above never
           * sees it. Without this, signing out after weeks of use on one session would read as weeks idle.
           */
          after: async (session) => {
            const userId = (session as { userId?: unknown } | null)?.userId;
            if (typeof userId !== "string") return;
            await recordActivity(deps.db, userId, new Date()).catch(() => undefined);
            await holdForGuest(userId);
          },
        },
        /**
         * Tell whoever keyed state on this session that it has gone, and record that it did.
         *
         * On the row rather than on the sign-out endpoint, because a revoke and an admin ending somebody's devices land
         * here too. After, not before, so a slow or failing listener cannot hold up or refuse a sign-out.
         *
         * Through `claimedDelete`, because concurrent sign-outs on one cookie all find the row and only one removes it.
         * Without the claim, `auth/signout` would be recorded for callers that signed nobody out.
         */
        delete: claimedDelete<{ id: unknown; userId: unknown }, HookContext | null | undefined>({
          db: deps.db,
          table: "pithyAuthSessions",
          after: async (session, ctx) => {
            // `/sign-out` answers 200 whether or not it found a session to delete, so the row going away is the only
            // evidence that anybody was signed out.
            markSessionEnded(ctx?.context, session.userId);
            if (!deps.onSessionRevoked) return;
            try {
              await deps.onSessionRevoked({ id: String(session.id), userId: String(session.userId) });
            } catch {
              // Swallowed by contract. The sign-out succeeded; a listener's failure is not the caller's.
            }
          },
        }),
      },
    },
    hooks: {
      /**
       * Refuse a provider this deployment enables and could not resolve, with a 503 and its own code, and record the
       * attempt. The instance holds no such provider, so Better Auth would answer the 404 it gives one nobody
       * configured, and a fault would read as a choice.
       *
       * A `before` hook rather than a Hono route, because the provider is in the request body: a handler ahead of the
       * catch-all would consume the stream that `instance.handler(c.req.raw)` has to read.
       */
      before: createAuthMiddleware(async (ctx) => {
        const provider = unavailableProviderFor(ctx.path ?? "", ctx.body, deps);
        if (!provider) {
          if (ctx.path === "/sign-in/social") await flow.startingProvider();
          if (ctx.path === "/sign-in/email-otp") await flow.startingCode(ctx);
          return;
        }
        // Recorded before the throw, so the trail holds the attempt whether or not anything logs the
        // refusal. `emitProviderUnavailable` swallows its own failure by contract.
        await emitProviderUnavailable(deps.emit, { provider, headers: ctx.headers });
        throw providerUnavailable(provider);
      }),
      /**
       * Emit audit events for an auth request: sign-in (+device) from the new session, plus the send/sign-out/token
       * event by path. Endpoint-scoped, so a rotation never emits.
       *
       * `returned` is passed because this hook runs on refusals too: Better Auth catches an endpoint's `APIError` into
       * a result and dispatches the `after` hooks over it. It is the only thing that tells a refused `/token` from one
       * that minted a token.
       *
       * The two markers are passed because a refusal can answer 200. `/sign-out` may delete nothing, and
       * `/email-otp/send-verification-otp` declines to send and answers `{"success":true}` on purpose, so a caller
       * cannot tell a registered address from a stranger's. `../audit/evidence.ts` carries what happened from the place
       * that saw it. Reading them changes nothing about the response.
       */
      after: createAuthMiddleware(async (ctx) => {
        const newSession = ctx.context.newSession;
        await emitAfterRequest(deps.emit, {
          path: ctx.path ?? "",
          headers: ctx.headers,
          newSession: newSession
            ? {
                userId: newSession.user.id,
                sessionId: newSession.session.id,
                deviceId: (newSession.session as { deviceId?: string | null }).deviceId ?? null,
              }
            : null,
          currentUserId: ctx.context.session?.user?.id ?? null,
          returned: ctx.context.returned,
          endedSession: sessionEndedDuring(ctx.context),
          messageDelivery: messageDeliveryDuring(ctx.context),
        });
      }),
    },
    rateLimit: {
      // Memory limiting is per-isolate (useless on Workers); back it with the durable D1 table.
      enabled: true,
      storage: "database",
      modelName: "pithyAuthRateLimit",
    },
    user: {
      modelName: "pithyAuthUsers",
      // One declaration, shared with the schema baseline in `../migrations/pluginTables.ts`. See `../data/kitFields.ts`
      // for why a column missing here is invisible to Better Auth.
      additionalFields: KIT_USER_FIELDS,
    },
    session: {
      modelName: "pithyAuthSessions",
      expiresIn: deps.sessionExpiresIn,
      updateAge: deps.sessionUpdateAge,
      /**
       * Better Auth's own re-authentication window, which `freshSessionMiddleware` holds `/unlink-account` to. Set to
       * the kit's window, because the default of 24 hours would disagree with the kit's own check on that endpoint.
       *
       * **It is defense in depth, not the control.** It measures `session.createdAt`, which `/token/rotate` restamps.
       * The control is `http/providerFreshness.ts`, which reads the authentication instant a rotation carries forward.
       * That one is never the looser: `createdAt` is never older than `authenticatedAt`.
       */
      freshAge: PROVIDER_CHANGE_FRESH_AGE_SECONDS,
      // Server-set session fields clients never supply: the bound device, and the refresh-token family
      // (carried across rotations via createSession override, like deviceId — see `token/rotation.ts`).
      additionalFields: KIT_SESSION_FIELDS,
    },
    account: {
      modelName: "pithyAuthAccounts",
      accountLinking: {
        enabled: true,
        // Link a social sign-in to an existing magic-link user when the verified emails match.
        trustedProviders: [...TRUSTED_PROVIDERS],
        /**
         * **A signed-in user may attach a provider whose email differs from their account's.** Both sides are proven at
         * that moment: they authenticated as the account, and they just authenticated with the provider.
         *
         * **This flag is safe only beside two other checks.** It permits any differing address, including one the
         * provider never verified, and Better Auth does not check what a resolver hands back. `githubUserInfo.ts` must
         * report the provider's real per-address flag and never a literal. `http/providerFreshness.ts` must require a
         * recent authentication, so a stolen credential cannot attach an identity permanently. Session age cannot stand
         * in for that, because `/token/rotate` resets it.
         */
        allowDifferentEmails: true,
        /**
         * Whether somebody may unlink their last provider. While an email method is composed they may, because their
         * address still reaches the account. With none, a provider is the only way in, so Better Auth's refusal stands.
         *
         * It is also how an identity moves between accounts. A provider attached to the wrong account is unlinked by
         * signing in to that account, then linked to the right one. No account may claim an identity from another, not
         * even from an empty one: a rule like that is where account takeover starts.
         */
        allowUnlinkingAll: emailSignInComposed(deps.methods ?? ALL_SIGN_IN_METHODS),
      },
    },
    verification: { modelName: "pithyAuthVerifications" },
    ...((): { socialProviders?: Record<string, unknown> } => {
      const providers = socialProviders(deps);
      return providers ? { socialProviders: providers } : {};
    })(),
    // The kit's plugins first, the adopter's after. Better Auth merges plugin endpoints by id and a later registration
    // wins, so `assertAdditivePlugins` refuses a list that names one of the kit's own.
    plugins: [...kitPlugins({ ...deps, ledger, flow, ...(flow.enabled ? { holdIdentity } : {}) }), ...deps.plugins],
  });
}
