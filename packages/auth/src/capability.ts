// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import { composedAuditEmit } from "@pithy-sh/core/src/audit/composed";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import type { Capability, PithyHonoEnv, PithyMiddleware } from "@pithy-sh/core/src/capability/capability";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { deferredMiddleware } from "@pithy-sh/core/src/capability/deferred";
import { type PurgeStep, purgeSteps } from "@pithy-sh/core/src/capability/purge";
import { type AmbientEnv, ambientEnv } from "@pithy-sh/core/src/env/ambient";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import type { PublicIdentity } from "@pithy-sh/core/src/identity/publicIdentity";
import type { EmailCapability } from "@pithy-sh/email/src/capability";
import { isEmailCapability } from "@pithy-sh/email/src/capability";
import { isTurnstileCapability, type TurnstileCapability } from "@pithy-sh/turnstile/src/capability";
import {
  TURNSTILE_LOGIN_ACTION,
  type TurnstileMode,
  type TurnstileTokenSource,
} from "@pithy-sh/turnstile/src/config/config";
import type { Context } from "hono";
import { z } from "zod";
import { AttestationConfig, attestationFor, testAssertionAllowedIn } from "./attestation/config";
import { assertAttestationRoutes } from "./attestation/routes";
import { type AttestationVerifiers, PLATFORM_VERIFIERS } from "./attestation/verifier";
import { AuthAuditActions } from "./audit/actions";
import type { AuthClientProjection } from "./client/projection";
import { authHandleTables, authTables } from "./data/tables";
import type { GuestMergeHook } from "./guest/seam";
import { HandlesConfig, handleSettings } from "./handle/config";
import type { HookRuntime } from "./hooks/runtime";
import { baseURLResolver } from "./http/baseUrl";
import { publishSameOrigin } from "./http/csrf";
import { authAdminRoutes } from "./http/guards";
import { createRateLimitMiddleware } from "./http/rateLimit";
import { authRouteTable, devLoginMounts } from "./http/routeTable";
import type { GithubUserInfoResolver } from "./instance/githubUserInfo";
import { AuthPlugin, assertAdditivePlugins } from "./instance/pluginPolicy";
import {
  authSecretsRegistryFor,
  inapplicablePlayIntegritySecret,
  inapplicableProviderSecrets,
} from "./instance/secrets";
import { SignInMethods } from "./instance/signInMethods";
import { authErasureRecords } from "./lifecycle/erasure";
import type { UserLifecycleHooks } from "./lifecycle/hooks";
import type { McpHost, McpWiring } from "./mcp/host";
import { isMcpCapability } from "./mcp/marker";
import { AUTH_MIGRATION_ORDER } from "./migrations/0001_init";
import { authPluginPlan } from "./migrations/pluginTables";
import { authMigrations } from "./migrations/set";
import { type AuthPeer, authPeer } from "./peer";
import { AUTH_PROCESSING } from "./processing/activities";
import { authAddressOf, authPurgeContribution } from "./purge/contribution";
import { authWorkflows } from "./purge/specs";
import { authDevSessionSeed } from "./seeds/devSession";
import { authExampleSeed } from "./seeds/example";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.generated";

/**
 * A social provider toggle. Credentials live in the secrets store, never config.
 *
 * **Defaulted with `.prefault({})` rather than `.default({ enabled: false })`, and the difference is not
 * cosmetic.** Zod 4 hands a `.default` value back verbatim without parsing it, so a literal supplied the
 * object's *shape* while silently skipping every inner field default — `allowSignUp` was `undefined` on
 * all four providers until a caller wrote one out by hand, which is precisely the field whose absence
 * must not read as "false". `.prefault` runs the value through the schema, so one place states the
 * defaults and nothing has to restate them.
 */
const ProviderToggle = z
  .object({
    enabled: z
      .boolean()
      .default(false)
      .describe("Whether this social provider is enabled. Credentials are read from the secrets store, never config."),
    allowSignUp: z
      .boolean()
      .default(true)
      .describe(
        "Whether signing in with this provider may create a new account. When false, a sign-in whose email matches no existing user is refused and nothing is minted — the caller signs in by email first, then connects this provider from their profile. Separate from the top-level `disableSignUp`, which governs magic link and OTP.",
      ),
  })
  .describe("A social provider's on/off toggle and its sign-up policy.");

/** The auth capability's configuration — the thin surface an adopter owns in `pithy.config.ts`. */
export const AuthConfig = z
  .object({
    basePath: z
      .string()
      // Hono and Better Auth each add a missing leading slash, and everything that compares a path needs the same one.
      .overwrite((path) => (path === "" || path.startsWith("/") ? path : `/${path}`))
      .default("/auth")
      .describe(
        "The path the auth handler mounts under. Must match the OAuth redirect URIs you register. Defaults to `/auth`.",
      ),
    baseURL: z
      .string()
      .describe(
        "The public origin of this worker where it is deployed (no trailing slash). OAuth callbacks, JWKS and magic-link URLs are built from it. A `dev` composition ignores it and serves on `http://<the host the request arrived at>` instead — local dev has no TLS and its port is assigned per run, so it is the one address nobody can write down.",
      ),
    trustedOrigins: z
      .array(z.string())
      .default([])
      .describe(
        "Web origins and mobile deep-link schemes allowed as redirect targets and for cookie CSRF origin checks (e.g. `https://app.example.com`, `myapp://`).",
      ),
    database: z
      .string()
      .default("DB")
      .describe("The D1 binding the auth tables and migrations target. Defaults to `DB`, the shared app database."),
    rateLimiterBinding: z
      .string()
      .default("AUTH_RATE_LIMITER")
      .describe(
        "The Workers Rate Limiting binding for the coarse per-IP edge guard on the auth routes (tier 1). Its limit and window are set on the binding in wrangler.jsonc. Complements Better Auth's per-action limiter (tier 2).",
      ),
    google: ProviderToggle.prefault({}).describe(
      "Google OAuth. Enable it, then store credentials as the `auth-google-credentials` secret. See docs/google-oauth.md.",
    ),
    apple: ProviderToggle.prefault({}).describe(
      "Apple Sign-In. Enable it, then store credentials as the `auth-apple-credentials` secret. See docs/apple-signin.md.",
    ),
    facebook: ProviderToggle.prefault({}).describe(
      "Facebook Login. Enable it, then store credentials as the `auth-facebook-credentials` secret. See docs/facebook-oauth.md.",
    ),
    github: ProviderToggle.prefault({}).describe(
      "GitHub OAuth. Enable it, then store credentials as the `auth-github-credentials` secret. See docs/github-oauth.md.",
    ),
    microsoft: ProviderToggle.prefault({}).describe(
      "Microsoft sign-in — work, school, or personal accounts through Entra ID. Enable it, then store credentials and the tenant as the `auth-microsoft-credentials` secret. Entra ID cannot vouch for an email it did not verify, so an unverified one is verified by magic link before it links. See docs/microsoft-oauth.md.",
    ),
    sessionExpiresIn: z
      .number()
      .int()
      .default(60 * 60 * 24 * 7)
      .describe("Session (refresh credential) lifetime in seconds. Defaults to 7 days. Expiry slides forward on use."),
    sessionUpdateAge: z
      .number()
      .int()
      .default(60 * 60 * 24)
      .describe("How often (seconds) an active session's expiry slides forward. Defaults to 1 day."),
    sessionSecretRotateEveryDays: z
      .number()
      .int()
      .positive()
      .optional()
      .describe(
        "How often, in days, the secrets manager rotates `auth-session-secret` by itself. Unset by default, so nothing rotates it unattended. The previous version keeps verifying for the session lifetime, so nobody is signed out, and is retired once the JWKS keys sealed under it are re-encrypted. Must be longer than `sessionExpiresIn`.",
      ),
    methods: SignInMethods.prefault({}).describe(
      "Which sign-in methods to offer: `magicLink` and `emailOtp`, both on by default, and `guest`, off by default, an account with no email opened behind the attestation or Turnstile gate. One set to false is never composed, so its routes answer 404 and no mail is sent for it. Branch on `compositionEnvironment()` from `@pithy-sh/core/src/env/ambient` to offer email in `dev` only.",
    ),
    verificationExpiresIn: z
      .number()
      .int()
      .default(300)
      .describe("Magic-link and OTP lifetime in seconds. Defaults to 5 minutes. Single-use regardless."),
    otpLength: z.number().int().default(6).describe("The number of digits in an email OTP. Defaults to 6."),
    disableSignUp: z
      .boolean()
      .default(false)
      .describe(
        "When true, sign-in never provisions a new user — existing accounts only. Unknown emails get no email (anti-enumeration).",
      ),
    retention: z
      .object({
        purgeAfterDays: z
          .number()
          .int()
          .positive()
          .default(30)
          .describe(
            "How many days a deleted account waits before its data is erased. Inside the window it cannot sign in and can be restored; after it, the purge erases its rows from every capability that holds them. Defaults to 30.",
          ),
        restoreUrl: z
          .url({ protocol: /^https?$/ })
          .optional()
          .describe(
            "Where a person whose account is deleted asks for it back inside the window: an http(s) page of yours. Carried in the deletion-scheduled mail as its restore button, so it must be a web address — a tracked click redirects only to one. Absent, the mail still tells them to reply before the purge date.",
          ),
      })
      .prefault({})
      .describe(
        "How long a deleted account is kept before it is purged. Self-service deletion and an operator's soft deletion both use this window.",
      ),
    lifecycleEmails: z
      .object({
        accountSuspended: z
          .boolean()
          .default(true)
          .describe("Email the person when their account is suspended, with the reason and any end date."),
        accountReinstated: z.boolean().default(true).describe("Email the person when a suspension is lifted."),
        deletionScheduled: z
          .boolean()
          .default(true)
          .describe("Email the person when their account is deleted, with the date its data will be erased."),
        deletionComplete: z
          .boolean()
          .default(true)
          .describe("Email the person once their data has been erased. Sent before the address is."),
      })
      .prefault({})
      .describe(
        "Which account-lifecycle emails are sent. All four send by default, through `@pithy-sh/email`; switch one off by setting it to false.",
      ),
    attestation: AttestationConfig.prefault({}).describe(
      "Native app attestation on the routes that send email, guest sign-in and any route `routes` names, per environment. An environment with a block takes an attestation in the `x-pithy-attestation` header in place of a Turnstile token, and requires one when turnstile is not composed. Apple App Attest and Google Play Integrity are verified, and the test assertion in a test environment. See the README's attestation section.",
    ),
    handles: HandlesConfig,
    plugins: z
      .array(AuthPlugin)
      .default([])
      .describe(
        "Additional Better Auth plugins to compose — `organization()`, `passkey()`, `twoFactor()`, `apiKey()`, a generic OAuth provider. Additive: they join the set the kit composes (i18n, bearer, jwt, and the email methods `methods` leaves on) and cannot replace one, even one `methods` switched off. Tables a plugin declares are created by `pithy migrate`; add the matching client plugin to `createAuthClient` for its typed client surface.",
      ),
  })
  .describe("Configuration for the auth capability.");
export type AuthConfig = z.output<typeof AuthConfig>;
export type AuthConfigInput = z.input<typeof AuthConfig>;

/** The widget the sign-in routes are gated with, and where the gate reads its token. */
export interface TurnstileLoginGate {
  mode: TurnstileMode;
  /** The `token` source turnstile's config names, which its client projection hands a screen. */
  token: TurnstileTokenSource;
}

/** The sign-in gate a composed turnstile asks for, or `undefined` when none is composed or sign-in is unprotected. */
export function turnstileLoginGate(capability: TurnstileCapability | undefined): TurnstileLoginGate | undefined {
  const mode = capability?.turnstileConfig.protect[TURNSTILE_LOGIN_ACTION];
  return mode ? { mode, token: capability.turnstileConfig.token } : undefined;
}

/**
 * The runtime wiring the middleware and routes close over. `config` is known at `auth()` call time;
 * `emailConfig` and `turnstile` are filled by `compose` from the composed peer capabilities, before
 * any request runs.
 */
export interface AuthWiring {
  config: AuthConfig;
  /** The adopter's GitHub identity resolver, or `undefined` for the kit's own rule. See {@link AuthOptions}. */
  resolveGithubUserInfo: GithubUserInfoResolver | undefined;
  /** The email capability's bound enqueue seam — how magic-link/OTP are delivered. Set by `compose`. */
  enqueueEmail: EmailCapability["enqueue"] | undefined;
  /** The turnstile login gate, when the turnstile capability is composed. Set by `compose`. */
  turnstile: TurnstileLoginGate | undefined;
  /**
   * The verifier for each platform's real attestations. Absent means the ones this release ships,
   * `PLATFORM_VERIFIERS`; a harness passes its own.
   */
  attestationVerifiers?: AttestationVerifiers | undefined;
  /**
   * The root CA an App Attest key's certificate chain must lead to, DER. Absent means Apple App Attestation Root
   * CA, pinned in the package; a harness passes the root of its own test chain.
   */
  appAttestRoot?: Uint8Array | undefined;
  /**
   * The adopter's session-revoked listener, or absent. See {@link AuthOptions.onSessionRevoked}.
   *
   * Optional on the wiring rather than required-and-undefined, because a composition without a listener
   * is the ordinary case and every harness that builds this shape by hand would otherwise have to say so.
   */
  onSessionRevoked?: SessionRevokedListener | undefined;
  /**
   * The adopter's scope resolver, or absent. See {@link AuthOptions.resolveScopes}.
   *
   * Optional on the wiring for the reason `onSessionRevoked` is: no resolver is the ordinary composition.
   */
  resolveScopes?: ScopeResolver | undefined;
  /** The adopter's guest-merge hook, or absent. See {@link AuthOptions.mergeGuest}. */
  mergeGuest?: GuestMergeHook | undefined;
  /**
   * The adopter's lifecycle hooks, or absent. See {@link UserLifecycleHooks}.
   *
   * Optional on the wiring for the reason `onSessionRevoked` is: no hook is the ordinary composition.
   */
  lifecycleHooks?: UserLifecycleHooks | undefined;
  /**
   * Every composed capability's purge step for a user, auth's own among them, in composition order. Filled
   * by `compose`; the export route reads every capability's contribution from it, and the purge runs it.
   * Optional on the wiring for the reason `onSessionRevoked` is: a harness that builds this by hand composes none.
   */
  purgeSteps?: readonly PurgeStep[] | undefined;
  /**
   * The MCP capability's endpoint and consent screen, when one is composed beside this one. Set by
   * `compose`; the instance then carries the OAuth provider that mints its tokens.
   */
  mcp?: McpWiring | undefined;
  /**
   * Every capability composed beside this one, auth among them. Set by `compose`; a rotation announces itself to
   * each one's `sessionRotated` through core. Optional on the wiring for the reason `onSessionRevoked` is.
   */
  composed?: readonly Capability[] | undefined;
}

/** The session a {@link ScopeResolver} is asked about — the one Better Auth just resolved for this request. */
export interface ScopeResolverSession {
  /** The signed-in user the session belongs to. */
  userId: string;
  /** The session this request presented. */
  sessionId: string;
}

/**
 * Decide what this request's caller is, and answer the scopes that attests to.
 *
 * Called by the session middleware on every authenticated request, after Better Auth has resolved the
 * session and before any route runs. What it returns becomes `AuthContext.scopes`. It reads the **request**,
 * which is where the proof is — a service binding the call arrived over, `request.cf.tlsClientAuth`, a
 * short-lived token on its own header — and never anything the request merely claims about itself.
 */
export type ScopeResolver = (
  c: Context<PithyHonoEnv>,
  session: ScopeResolverSession,
) => readonly string[] | Promise<readonly string[]>;

/**
 * Called when a session row is deleted — a sign-out, a revoke, an admin ending somebody's devices.
 *
 * **Handed this request's D1 binding**, because the auth instance is built per request and the listener
 * almost certainly wants to write to the same database under a different capability's view of it. Taking
 * the binding rather than a typed database keeps this seam out of the business of knowing whose tables
 * the listener is about to touch. **And handed the request's runtime**: its env, typed as `auth<Env>()` names
 * it, and its `waitUntil`, so the listener can reach another binding or keep work running past the response.
 * A listener that takes only `(session, d1)` is still one.
 */
export type SessionRevokedListener<Env = Record<string, unknown>> = (
  session: { id: string; userId: string },
  d1: D1Database,
  runtime: HookRuntime<Env>,
) => Promise<void>;

/**
 * What `auth()` takes: the config, plus the seams that are **behavior rather than data**.
 *
 * A function cannot live in the Zod schema — the schema is the self-documenting surface `pithy` renders
 * and the config projection serializes, and neither can carry a closure. So the split follows
 * `PaymentsOptions`: everything describable stays in {@link AuthConfig}, and a resolver is a sibling key
 * destructured off before the parse.
 */
export type AuthOptions<Env = Record<string, unknown>> = AuthConfigInput &
  UserLifecycleHooks<Env> & {
    /**
     * Resolve a GitHub identity yourself, replacing the kit's primary-only rule.
     *
     * The kit's default is deliberately conservative: it links on the **primary** address and nothing else,
     * because GitHub never re-verifies and a verified secondary can only speak to the past. An adopter who
     * wants a richer ladder — match a verified secondary, present a chooser on multiple matches — builds it
     * here. `getUserInfo` is the only hook in this flow running before both fetches and before
     * `mapProfileToUser`, and the only one holding the OAuth token.
     *
     * **Better Auth trusts what you return, verbatim.** It performs no independent check, so an
     * `emailVerified: true` you did not read from GitHub is an account takeover: an attacker adds a
     * victim's address to their own GitHub *unverified* and links to the victim's user. Return GitHub's
     * real per-address flag, always.
     */
    resolveGithubUserInfo?: GithubUserInfoResolver;
    /**
     * Told when a session is revoked, so state another capability keyed on it can go with it.
     *
     * **On the row, not on the sign-out route.** A sign-out, a revoke and an admin ending somebody's
     * devices all delete the same row, so a listener hung off one endpoint would miss the others.
     *
     * The case this exists for is `@pithy-sh/organization`: its acting selection is keyed by session id
     * and its schema says signing out must take it with it. Tenancy depends on auth and not the reverse,
     * so the composition holding both is what joins them, and this is the join.
     *
     * **Non-fatal by contract.** The session is already gone when this runs; a failure here must not turn
     * a completed sign-out into an error the caller retries, so the instance swallows what it throws.
     *
     * A function, so it is destructured off before `AuthConfig.parse` for the reason above.
     */
    onSessionRevoked?: SessionRevokedListener<Env>;
    /**
     * Decide, per request, what this request's caller is — and so which scope gates it opens.
     *
     * `leaderboard:submit`, `rating:record`, `leaderboard:admin` and `ledger:admin` are **attestations about
     * the caller, not permissions granted to the user**: each says *this write came from the adopter's own
     * trusted backend, not from a device*. This is where that is decided, and the seam does not dictate how.
     * A backend calling over a service binding, one presenting a client certificate, and one presenting a
     * short-lived token all answer the same question here. `verifyCallerToken` and `readClientCertificate`
     * are the kit's helpers for the last two; `docs/server-authoritative.md` ranks the three.
     *
     * **Resolved per request, never cached** — a cached scope is a revocation that has not taken effect.
     * **Failure is closed and never fatal**: a resolver that throws, or answers anything but a list of
     * strings, leaves the request with no scopes and logs at warn, and the request goes on to whatever gate
     * it was headed for. **No default**: without one the array is empty and nothing extra runs, so composing
     * this changes nothing until an adopter opts in.
     *
     * A function, so it is destructured off before `AuthConfig.parse` for the reason above.
     */
    resolveScopes?: ScopeResolver;
    /**
     * Move what a guest held to the account it joins, when a guest proves an email that already has an account.
     *
     * Handed both user ids, the D1 binding and the runtime, before a provider is added to the account, a session opens
     * or anything is deleted. When it returns, the guest is soft-deleted and the device is the account's. When it
     * throws, the sign-in is refused with `auth/guest_merge_failed`, the guest is kept and its session still works.
     *
     * **It can run more than once for one pair**, so make it safe to repeat. The kit moves nothing itself: a
     * balance, a purchase or a score stays under the guest's id unless this moves it. Without a hook the guest is
     * still deleted, and restorable until the purge window ends.
     */
    mergeGuest?: GuestMergeHook<Env>;
  };

/** The auth capability, with its resolved config attached for inspection. */
export interface AuthCapability extends Capability {
  authConfig: AuthConfig;
  /**
   * The adopter's account-lifecycle hooks, as `auth()` was handed them. Read by whatever runs a transition
   * outside a request this capability serves — the purge Workflow fires `onUserPurged` through it.
   */
  lifecycleHooks: UserLifecycleHooks;
  /**
   * Every composed capability's purge step for a user, auth's own among them, in composition order. Empty
   * until `compose` has run. Read by the purge Workflow, which runs in the Worker that composed it.
   */
  purgeSteps: readonly PurgeStep[];
  /**
   * The audit recorder for code with no request, over one run's env — the composed audit capability's, or the
   * no-op. Read by the purge Workflow, which owes the trail its `auth/admin_user_purged`.
   */
  auditFor: (env: Record<string, unknown>) => AuditEmit;
  /**
   * What a capability composed beside this one reads an account through — `matchmaking`, `support`,
   * `testers`. Found in their `compose` hooks, so none of them imports this package and a project without
   * auth bundles them. See `peer.ts`.
   */
  authPeer: AuthPeer;
  /** What the MCP capability composed beside this one reads. See `mcp/host.ts`. */
  mcpHost: McpHost;
}

/**
 * Refuse a composition where a Better Auth plugin's table is one another capability already declares in
 * the same database. `capabilities` is every capability composed into this backend, so this is the first
 * moment the question can be asked at all — `auth()` sees only itself.
 */
function assertPluginTablesUnclaimed(
  capabilities: readonly Capability[],
  binding: string,
  extensions: readonly { id: string; tables: string[] }[],
): void {
  const claimed = new Map<string, string>();
  for (const capability of capabilities) {
    if (capability.name === "auth") continue;
    for (const spec of Object.values(capability.databases ?? {})) {
      if (spec.binding !== binding) continue;
      for (const table of Object.keys(spec.tables)) claimed.set(table, capability.name);
    }
  }
  for (const extension of extensions) {
    for (const table of extension.tables) {
      const owner = claimed.get(table);
      if (!owner) continue;
      throw new ValidationError({
        message: `The Better Auth "${extension.id}" plugin and the ${owner} capability both use a ${table} table.`,
        action: `Rename the plugin's through its own \`schema: { ${table}: { modelName: "…" } }\` option, or point auth at another database.`,
        detail: `plugin "${extension.id}" table "${table}" is already declared by capability "${owner}" on binding ${binding}`,
      });
    }
  }
}

/**
 * The attestation half of the client projection for one environment: its mode as the Worker will apply it, and
 * which platforms can pass by attesting, or nothing where the environment has no block. A Worker accepts the test
 * assertion only in the environments {@link testAssertionAllowedIn} names, so a `test` block anywhere else projects
 * as `enforce`. Under `enforce` a platform passes only with an allowed app and a verifier in `verifiers`: without
 * the app its assertion is refused, and without the verifier it is answered `auth/attestation_config`, so it
 * projects `false` and its phones keep Turnstile. The test assertion passes from either platform.
 */
export function attestationProjection(
  config: AttestationConfig,
  environment: string,
  verifiers: AttestationVerifiers,
): Pick<Extract<AuthClientProjection, { enabled: true }>, "attestation"> {
  const block = attestationFor(config, environment);
  if (block === undefined) return {};
  if (block.mode === "test" && testAssertionAllowedIn(environment)) {
    return { attestation: { mode: "test", platforms: { ios: true, android: true } } };
  }
  return {
    attestation: {
      mode: "enforce",
      platforms: {
        ios: block.ios.length > 0 && verifiers.ios !== undefined,
        android: block.android.length > 0 && verifiers.android !== undefined,
      },
    },
  };
}

/**
 * The auth capability. Passwordless sign-in (magic link, OTP, Google, Apple), the hybrid bearer +
 * cookie token model, the per-device session registry, and the `bearer`/`session` fills for core's
 * `AuthContext` seam. Depends on `secrets` and `email`; auto-gates its send routes with `turnstile`
 * and emits `auth/*` through `audit` when those are composed.
 */
export function auth<Env = Record<string, unknown>>(options: AuthOptions<Env>): AuthCapability {
  // **Destructured before the parse, and that ordering is the whole reason this is not a config field.**
  // Zod 4 objects strip unknown keys silently, so a `resolveGithubUserInfo` handed to `AuthConfig.parse`
  // would vanish with no error and the adopter's override would simply never run. `payments()` splits
  // its `resolveSubject` out for the same reason.
  const {
    resolveGithubUserInfo,
    onSessionRevoked,
    resolveScopes,
    mergeGuest,
    onUserSuspended,
    onUserReinstated,
    onUserDeleted,
    onUserRestored,
    onUserPurged,
    ...config
  } = options;
  const resolved = AuthConfig.parse(config);
  // The lifecycle hooks, kept only where one was given, so an absent hook is an absent key rather than an
  // `undefined` every reader has to tell apart from a hook.
  const typedHooks: UserLifecycleHooks<Env> = {
    ...(onUserSuspended ? { onUserSuspended } : {}),
    ...(onUserReinstated ? { onUserReinstated } : {}),
    ...(onUserDeleted ? { onUserDeleted } : {}),
    ...(onUserRestored ? { onUserRestored } : {}),
    ...(onUserPurged ? { onUserPurged } : {}),
  };
  // Every fire site hands these the Worker's own env, which is what `Env` names, so widening it here is the one
  // place the adopter's type meets the env the kit holds untyped.
  const lifecycleHooks = typedHooks as unknown as UserLifecycleHooks;
  const sessionRevoked = onSessionRevoked as SessionRevokedListener | undefined;
  // What may be composed, before anything is built from the list. The four the kit composes are the
  // sign-in this product promises and what the control-plane seam verifies against, so a list naming one
  // of them is refused here by name rather than silently redefining a route at request time — and so is a
  // plugin that answers a refused social sign-in somewhere `http/providerRefusal` cannot collapse it,
  // because composing that one would leave the guarantee stated and not held.
  assertAdditivePlugins(resolved.plugins);
  if (resolved.methods.guest && resolved.disableSignUp) {
    throw new ValidationError({
      message: "`methods.guest` opens accounts and `disableSignUp` forbids new ones. Keep one of them.",
      action: "Set `methods.guest` or `disableSignUp` to false in auth({ … }).",
      detail: "methods.guest with disableSignUp",
    });
  }
  assertAttestationRoutes(resolved);
  // And the tables those plugins imply, derived now so a collision is a config error at `auth()` rather
  // than a half-applied migration against a database with no transactional DDL.
  const pluginPlan = authPluginPlan(resolved.plugins);
  // Public handles, or null when they are off: then no table, no migration, no route and no identity is composed.
  const handles = handleSettings(resolved.handles);
  const wiring: AuthWiring = {
    config: resolved,
    resolveGithubUserInfo,
    enqueueEmail: undefined,
    turnstile: undefined,
    onSessionRevoked: sessionRevoked,
    resolveScopes,
    // Handed the Worker's own env, which is what `Env` names, as the lifecycle hooks are.
    mergeGuest: mergeGuest as GuestMergeHook | undefined,
    lifecycleHooks,
    purgeSteps: [],
  };
  // Filled by `compose`, read by the purge Workflow through the capability and by the export route through the
  // wiring. One array, so both read the same steps.
  const steps: PurgeStep[] = [];
  wiring.purgeSteps = steps;
  let composition: readonly Capability[] = [];

  // Tier-1 edge rate limiter, contributed as middleware so it runs before session resolution.
  // The session is resolved by a module holding the Better Auth instance, loaded on the first request.
  const sessionMiddleware: PithyMiddleware = (app) => {
    app.use(
      "*",
      deferredMiddleware(async () => (await import("./http/middleware")).sessionResolver(wiring)),
    );
  };

  // The public-identity seam, filled from the handle table. The lookup module loads on the first lookup.
  const publicIdentityMiddleware: PithyMiddleware = (app) => {
    app.use("*", async (c, next) => {
      const env = c.env as Record<string, unknown>;
      c.set("publicIdentity", {
        handles: true,
        handlesOf: async (userIds) => (await import("./handle/identity")).handlesFor(env, resolved.database, userIds),
      } satisfies PublicIdentity);
      await next();
    });
  };

  const rateLimitMiddleware: PithyMiddleware = (app) => {
    app.use(`${resolved.basePath}/*`, createRateLimitMiddleware(resolved.rateLimiterBinding));
  };

  // The composition's environment, read when the Worker assembles, so the declared table and the dev sign-in
  // route it gates agree: the routes mount on the first request, after whatever composed the Worker has moved on.
  let environment: AmbientEnv | undefined;
  const capability = defineCapability({
    name: "auth",
    // The package this capability ships in and the version it ships at, both stamped by
    // `scripts/stampVersions.ts` — a Worker cannot read its own package.json. Reported per capability by
    // the control-plane manifest, and reported together: a release feed is keyed by package name, so the
    // version alone leaves a client guessing the key.
    version: PACKAGE_VERSION,
    package: PACKAGE_NAME,
    config: AuthConfig,
    dependsOn: ["secrets", "email"],
    // Whether anything will ever put a string in `AuthContext.scopes` — only when the adopter supplied a
    // resolver. `pithy doctor` reads it against every composed capability's `scopeGates`.
    providesScopes: resolveScopes !== undefined,
    // Built from the config, so the session secret's overlap is this composition's session lifetime and its
    // period is the one the adopter asked for, if any.
    secretRegistry: authSecretsRegistryFor(resolved),
    // And which of those credentials this composition cannot reach: a provider that is off, and the Play
    // Integrity service account where no environment allows an Android app. Nothing reads either, so
    // `pithy doctor` does not count it as outstanding. Declared rather than inferred: the config key and the
    // secret name are spelled alike by coincidence, and this is the only place that holds both.
    inapplicableSecrets: {
      ...inapplicableProviderSecrets(resolved),
      ...inapplicablePlayIntegritySecret(resolved.attestation),
    },
    requiredBindings: [
      { type: "d1", name: resolved.database },
      { type: "ratelimit", name: resolved.rateLimiterBinding },
    ],
    // What the adopter plugged in, and what it brought with it. A composed plugin adds routes to this
    // Worker and tables to this database while having no package.json for anything to read a name off,
    // so without this line the only place it appears is the source of `pithy.config.ts`.
    extensions: pluginPlan.extensions.map((extension) => ({
      kind: "better-auth-plugin",
      id: extension.id,
      tables: extension.tables,
    })),
    databases: {
      app: {
        binding: resolved.database,
        tables: handles ? { ...authTables, ...authHandleTables } : authTables,
        migrationOrder: AUTH_MIGRATION_ORDER,
        // One namespace, one order. `AUTH_MIGRATION_ORDER` is stable forever — renumbering it would
        // rename `0300_auth_0001_init` and re-run every applied auth migration.
        //
        // Beside the kit's own set: one derived migration per adopter plugin that declares a schema
        // (`0002_plugin_<id>`). That is the whole answer to "a plugin brings tables" — the plugin list
        // is in `pithy.config.ts`, which is the file `pithy migrate` already imports to collect
        // capabilities, so the tables ride the migration model that exists rather than needing a new
        // one. A project that composes no plugins contributes exactly what it did before.
        // Every kit migration, from one definition — see `migrations/set.ts` for why it is not written
        // out here. Appended, never folded into `0001`: this capability has shipped, so that migration is
        // history and re-shaping it would re-shape a database somebody is already running.
        migrations: { ...authMigrations(handles !== null), ...pluginPlan.migrations },
      },
    },
    // What erasing a person means for the `pithy_auth_*` tables, and what exporting them hands back.
    purge: [authPurgeContribution(resolved.database, pluginPlan.userTables, handles)],
    processing: AUTH_PROCESSING,
    // How a purge's record is read back for the control plane's erasure attestation.
    erasureRecords: authErasureRecords(resolved.database),
    // The soft-delete window this config declares. A Worker's `retention` block may replace it.
    purgeWindow: { subject: "user", days: resolved.retention.purgeAfterDays },
    // The lifecycle transitions the erasure record does not name, so the retention floor keeps them too.
    lifecycleAuditActions: [
      AuthAuditActions.adminUserSuspended,
      AuthAuditActions.adminUserReinstated,
      AuthAuditActions.adminUserRestored,
    ],
    // An account's address, for a capability that keeps state by address, such as email suppressing an address when
    // its owner withdraws marketing consent. Read on demand, never carried.
    addressOf: authAddressOf(resolved.database),
    // The purge of one account, and the daily pass that starts every due one. Both hosted by the adopter's own
    // Worker, because a purge runs every composed capability's contribution — see `purge/specs.ts`.
    workflows: authWorkflows,
    compose: ({ capabilities }) => {
      const email = capabilities.find(isEmailCapability);
      if (!email) {
        throw new ValidationError({
          message: "The auth capability requires the email capability.",
          action: "Add `email(...)` to your capabilities — magic-link and OTP delivery enqueue email jobs.",
        });
      }
      wiring.enqueueEmail = email.enqueue;
      // Turnstile gates the send routes whenever it is composed, with no config on auth's side.
      wiring.turnstile = turnstileLoginGate(capabilities.find(isTurnstileCapability));
      // And the one collision `auth()` could not see. A plugin's tables carry the plugin's own names —
      // `organization`, `member`, `invitation` — with no `pithy_auth_` prefix to keep them out of an
      // adopter's way, because they are the adopter's tables now. `composeDatabases` catches two
      // capabilities claiming one table because both declared it; a plugin's tables are not in the
      // declared map (they have no Zod schema), so this asks the same question of the composed set.
      // Refused at boot, naming both sides: the alternative is a `create table` that fails halfway
      // through `pithy migrate`, or two capabilities quietly reading and writing one table.
      assertPluginTablesUnclaimed(capabilities, resolved.database, pluginPlan.extensions);
      // Every composed capability's purge step, auth's own among them, for the export route and the purge.
      steps.splice(0, steps.length, ...purgeSteps(capabilities, "user"));
      // An agent surface, when one is composed: its authorization server lives in this instance.
      wiring.mcp = capabilities.find(isMcpCapability)?.mcpWiring;
      composition = capabilities;
      wiring.composed = capabilities;
    },
    /**
     * The client-safe projection — what a sign-in screen needs and nothing more: where to call
     * (`basePath`), which buttons to render (the four provider toggles), how many OTP boxes to draw
     * (`otpLength`), whether to offer sign-up (`signUpEnabled`), and which email methods answer (`methods`).
     *
     * Deliberately absent: `baseURL`, `trustedOrigins`, `database`, `rateLimiterBinding`, and every
     * session/verification lifetime — a browser has no use for them and they describe the deployment.
     * OAuth credentials cannot leak here because they are not in this config at all: they live in the
     * secrets store (`authSecretsRegistry`), read only inside the Worker. That is what makes this
     * projection provably safe — the sensitive values are not in reach of the function.
     *
     * The return type is {@link AuthClientProjection} — **declared, not inferred**. `Capability.client`
     * types this as `{ enabled: boolean }` plus a JSON catchall, which accepts anything this literal
     * could say. The declared type is what makes a dropped field — and a grown one, `baseURL` projected
     * "just for a redirect" — a compile error here rather than a browser's problem.
     */
    client: (context): AuthClientProjection => ({
      enabled: true,
      basePath: resolved.basePath,
      // Nested, so a screen can iterate the set rather than naming four booleans — and so adding a
      // fifth provider is one key here, not a new top-level name every screen has to learn.
      providers: {
        google: resolved.google.enabled,
        apple: resolved.apple.enabled,
        facebook: resolved.facebook.enabled,
        github: resolved.github.enabled,
        microsoft: resolved.microsoft.enabled,
      },
      // Per provider, beside the global one. A project may let email create accounts while a provider
      // may not, and a screen with only `signUpEnabled` promises what that provider will refuse.
      providerSignUp: {
        google: resolved.google.allowSignUp,
        apple: resolved.apple.allowSignUp,
        facebook: resolved.facebook.allowSignUp,
        github: resolved.github.allowSignUp,
        microsoft: resolved.microsoft.allowSignUp,
      },
      otpLength: resolved.otpLength,
      signUpEnabled: !resolved.disableSignUp,
      // What the Worker composed, so a screen offers only an email method that will answer.
      methods: {
        magicLink: resolved.methods.magicLink,
        emailOtp: resolved.methods.emailOtp,
        guest: resolved.methods.guest,
      },
      ...attestationProjection(
        resolved.attestation,
        context.environment,
        wiring.attestationVerifiers ?? PLATFORM_VERIFIERS,
      ),
    }),
    // Order matters: the same-origin policy is published first, so it is on the request before any
    // route can gate on it; then the tier-1 edge rate limiter (before session resolution touches D1);
    // then the session-resolution middleware fills the AuthContext.
    middleware: [
      publishSameOrigin(wiring),
      rateLimitMiddleware,
      sessionMiddleware,
      ...(handles ? [publicIdentityMiddleware] : []),
    ],
    // The dev-login redirect goes on **first**, and the reason is `basePath`: it defaults to `/auth`,
    // but an adopter may mount auth at the root, and Better Auth's catch-all (`${basePath}/*`) returns
    // a Response, which ends the chain. Registered after it, `/__pithy/dev-login` would be a route the
    // table shows and nothing ever reaches. It registers itself only in a `dev` composition that is not
    // CI — see `http/devLoginRoute.ts` for the two gates and why they are two.
    routes: {
      get declared() {
        environment = { ...ambientEnv() };
        return authRouteTable(resolved, devLoginMounts(environment));
      },
      load: async () => {
        const [{ registerDevLoginRoute }, { createAuthRoutes }] = await Promise.all([
          import("./http/devLoginRoute"),
          import("./http/routes"),
        ]);
        return (app) => {
          registerDevLoginRoute(wiring, environment ?? ambientEnv())(app);
          createAuthRoutes(wiring)(app);
        };
      },
    },
    // Built from the RESOLVED basePath, never the default: an adopter who mounts auth at `/identity`
    // must get a manifest naming `/identity/admin/users`, or a management client composing its calls
    // from the manifest 404s against exactly the adopters who customized anything.
    adminRoutes: authAdminRoutes(resolved.basePath, handles !== null),
    // Order matters here too: the dev-session set sorts last, after every set that could create the user
    // it signs in as — this one's example cast included, and the adopter's own.
    seeds: [authExampleSeed, authDevSessionSeed],
  });

  return Object.assign(capability, {
    authConfig: resolved,
    authPeer,
    lifecycleHooks,
    purgeSteps: steps,
    auditFor: (env: Record<string, unknown>) => composedAuditEmit(composition, env),
    mcpHost: {
      instance: async (c) => (await import("./http/resolve")).getAuthInstance(c, wiring),
      baseURL: (request) => baseURLResolver(resolved.baseURL)(request),
      basePath: resolved.basePath,
      database: resolved.database,
    } satisfies McpHost,
  });
}

/** Type guard: is this capability the auth capability? */
export function isAuthCapability(capability: Capability): capability is AuthCapability {
  return capability.name === "auth" && "authConfig" in capability;
}
