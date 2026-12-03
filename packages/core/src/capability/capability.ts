// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { ExecutionContext, ForwardableEmailMessage } from "@cloudflare/workers-types";
import type { Hono, MiddlewareHandler } from "hono";
import type { z } from "zod";
import type { ActingOrganizationResolver, MemberStandingResolver } from "../access/acting";
import type { AuditCitationReader } from "../audit/citations";
import type { AuditEmit } from "../audit/recorder";
import { type ConsentPurpose, parseConsentPurposes } from "../consent/purpose";
import type { ConsentGrantedListener, ConsentReader, ConsentWithdrawnListener } from "../consent/reader";
import type { ControlPlaneContext } from "../controlPlane/context";
import type { AdminRouteDeclaration } from "../controlPlane/discovery/adminRoute";
import type { CapabilityManifestConfig } from "../controlPlane/discovery/configuration";
import type { CapabilityHealth } from "../controlPlane/discovery/health";
import { assertReadInBody } from "../controlPlane/discovery/readRoute";
import type { ControlPlaneVerifier } from "../controlPlane/http/guard";
import type { DatabaseSpecMap } from "../data/databases";
import type { EntitlementResolver } from "../entitlement/entitlement";
import type { AuthContext } from "../http/authContext";
import type { CapabilityRoutes } from "../http/lazyRoutes";
import type { SameOriginGate } from "../http/sameOrigin";
import type { SocketChannel } from "../http/socket";
import type { LocaleCatalogs } from "../i18n/catalog";
import type { LocaleContext } from "../i18n/locale";
import type { Translator } from "../i18n/translator";
import type { PublicIdentity } from "../identity/publicIdentity";
import type { KvNamespaceSpecMap } from "../kv/namespaces";
import type { Logger } from "../logger/logger";
import { declareRetained } from "../migrations/retainedDeclaration";
import type { TextModerator } from "../moderation/moderator";
import { presenceRoomsSocket } from "../presence/channel";
import {
  assertPresenceDeclaration,
  PRESENCE_ROOMS_BINDING_SPEC,
  type PresenceDeclaration,
} from "../presence/declaration";
import {
  type ProcessingActivity,
  type ProcessingActivityInput,
  parseProcessingActivities,
} from "../processing/activity";
import type { CapabilityQueueHandler } from "../queue/consumer";
import type { PurgeWindowDefault } from "../retention/policy";
import type { SeedSet } from "../seed/seed";
import type { SessionRotatedListener } from "../session/rotated";
import type { WorkerVarsDeclaration } from "../worker/vars";
import type { WorkflowSpecMap } from "../workflow/spec";
import { BindingSpec, type BindingSpecInput } from "./bindings";
import type { ClientProjection, ClientProjectionContext } from "./client";
import type { ErasureRecords } from "./erasure";
import type { LakehouseFactories } from "./lakehouse";
import { assertPurgeContributions, type PurgeContribution } from "./purge";
import type { CapabilitySettings } from "./settings";
import { assertVectorIndexContributions, type VectorIndexContribution } from "./vectorIndex";

/** Hono `Variables` every capability's routes are typed against. `createBackend` seeds these per request. */
export interface PithyVars {
  /** The authenticated identity, populated by `@pithy-sh/auth`; `null` until a strategy sets it. */
  auth: AuthContext | null;
  /**
   * Which organization this request acts for, and what the caller's role there allows — a resolver,
   * populated by `@pithy-sh/organization`'s middleware. With no organization capability composed it is
   * {@link import("../access/acting").noActingOrganization}, which answers `null`: nothing is in force,
   * every record a request writes carries a null organization, and every rule that admits by organization
   * admits nobody.
   *
   * **A seam beside {@link auth}, never a field on it.** `auth` says who is signed in; this says what they
   * may do *here*, and a capability that gates on it — media, storage — must not import the capability
   * that computes it. Lazy, because resolving it is a D1 read most requests never need; read it with
   * `await c.var.actingOrganization()`, or through `accessCaller` in `access/access.ts`.
   */
  actingOrganization: ActingOrganizationResolver;
  /**
   * The resolved request locale, populated by `@pithy-sh/i18n`'s middleware; `null` in a Worker that
   * does not compose it — which is what "nothing was negotiated" looks like, as distinct from "the
   * default was chosen".
   *
   * Read {@link PithyVars.t} to render a message. This is here for the surfaces that need the tags
   * themselves: `lang`/`dir` on a document, the locale stamped onto an email job's row.
   */
  locale: LocaleContext | null;
  /**
   * The translator seam (`c.var.t`) — every user-facing string a capability renders goes through it.
   *
   * **Zero-config, so nothing null-checks it**, exactly like {@link PithyVars.log}. With no i18n
   * capability composed it is a translator over the baked English every composed capability
   * contributed through {@link Capability.messages}, which is why a project that never opts in behaves
   * byte for byte as it did before.
   */
  t: Translator;
  /**
   * The text-moderation seam (`c.var.moderator`) — check text one person writes and others see before showing it.
   *
   * **Zero-config, so nothing null-checks it**, like {@link PithyVars.t}. With no `moderation` config it checks
   * the folded blocklist the kit ships; config extends the list or replaces the moderator. It answers `allow`,
   * `reject` or `review`, and a moderator that throws or runs out of time is `review`, never `allow`.
   */
  moderator: TextModerator;
  /**
   * The public-identity seam (`c.var.publicIdentity`) — each player's public handle, resolved in one batch.
   *
   * **Zero-config, so nothing null-checks it.** `@pithy-sh/auth` fills it under `auth({ handles: true })`; with
   * nothing composed it is {@link import("../identity/publicIdentity").noPublicIdentity}, which has no handles.
   */
  publicIdentity: PublicIdentity;
  /**
   * The verified control-plane caller (`c.var.controlPlane`), populated only by the `control-plane`
   * middleware; `null` on every other request. Read through `requireControlPlane(scope)`.
   *
   * Deliberately a second variable rather than a flavour of {@link auth}. A management client is not a
   * user of the adopter's app — it holds no session and owns no user row — so if a control-plane call
   * set `auth`, every `requireAuth()` in every capability would pass for it. That is a scope escalation
   * across the whole tree, and separating the two seams is what makes it impossible rather than merely
   * unlikely.
   */
  controlPlane: ControlPlaneContext | null;
  /**
   * The seam's verifier, published by the `controlplane()` capability's middleware and consumed by
   * `requireControlPlane(scope)`; `null` when that capability is not composed.
   *
   * It exists so a capability contributing admin routes — `@pithy-sh/payments` is the first — can write
   * `requireControlPlane(...)` at module scope without holding the adopter's seam config and without
   * importing from a sibling package. `null` is what makes those routes **deny** in a Worker that never
   * enabled the seam, rather than stand open because the thing meant to protect them is absent.
   */
  controlPlaneVerifier: ControlPlaneVerifier | null;
  /**
   * The same-origin CSRF gate, published **already bound** to this Worker's trusted origins by the
   * capability that resolved them (`@pithy-sh/auth`, from its `baseURL` and `trustedOrigins`); `null`
   * when none is composed. Read through `requireSameOrigin()`, which takes no argument.
   *
   * A bound gate rather than the origin list, and for the same reason {@link controlPlaneVerifier} is a
   * verifier rather than the seam's config: an adopter's routes need the decision, not the material to
   * rebuild it. Handing over the list is how a Worker ends up with two same-origin implementations,
   * free to disagree — and the weaker one is then its real policy.
   */
  sameOrigin: SameOriginGate | null;
  /**
   * The audit recorder seam. Any capability records a security-relevant action with `c.var.emit(...)`
   * (CLAUDE.md §Security). `@pithy-sh/audit` replaces the default with a D1-backed recorder; with no
   * audit capability composed it is the no-op `noopEmit`. Non-fatal by contract — never throws — so
   * an audited action is never broken by an audit write.
   */
  emit: AuditEmit;
  /**
   * The entitlement resolver seam — every entitlement the current caller holds. A paid route gates on
   * it with `requireEntitlement("pro")`; `@pithy-sh/payments` replaces the default with a D1-backed
   * resolver over its materialized read model.
   *
   * **The default denies**, which is the one place this seam deliberately differs from `emit`: a
   * missing audit write cannot grant access, but a missing entitlement check can. With no provider
   * composed it is {@link noEntitlementProvider} — holds nothing, so every gate 403s.
   */
  entitlements: EntitlementResolver;
  /**
   * The logger seam (`c.var.log`). `createBackend` binds a per-request logger carrying request
   * correlation (`request`/`method`/`path`/`env`/`version`); capabilities log through it instead of
   * `console`, and derive a namespaced sub-logger with `c.var.log.child("<capability>")`. Zero-config:
   * a real logger is always present, so nothing null-checks it. Never wire it to a client surface — it
   * carries `PithyError` `detail`, the inverse of the HTTP codec.
   */
  log: Logger;
  /**
   * Per-request D1 database registry. Loosely `unknown` on this base seam so the contract stays
   * decoupled from any schema; `createBackend`'s return types it precisely as `DbRegistry`
   * (`c.var.db.<database>`). Inside a capability, cast to `DbRegistry<YourDatabases>`.
   */
  db: unknown;
  /**
   * Per-request KV namespace registry. Loosely `unknown` here; `createBackend`'s return types it as
   * the merged `KvRegistry` (`c.var.kv.<namespace>.<store>`). Inside a capability, cast to
   * `KvRegistry<YourNamespaces>`.
   */
  kv: unknown;
  /**
   * The durable-job dispatcher — `c.var.workflows.trigger("media/image-to-text", { id })`. Loosely
   * `unknown` on this base seam for the same reason as `db`/`kv`: the precise key and parameter
   * types depend on which capabilities are composed, and `createBackend`'s return narrows it.
   * Inside a capability, cast to `WorkflowDispatcher<YourParams>`.
   */
  workflows: unknown;
  /**
   * Per-request lakehouse registry: each named lakehouse a composed capability declares, built on first read
   * (`c.var.lakehouse.analytics.pageViews`). Loosely `unknown` here; `createBackend`'s return types it from
   * the composed capabilities' {@link Capability.lakehouses}.
   */
  lakehouse: unknown;
}

/** The Hono env. `Bindings` and `Variables` are the base seam; `createBackend` returns a precisely-typed env. */
export type PithyHonoEnv = { Bindings: Record<string, unknown>; Variables: PithyVars };

export type PithyMiddleware = (app: Hono<PithyHonoEnv>) => void;

/**
 * One readiness guard: a handler that refuses because **this Worker** is in a bad state. See
 * {@link Capability.readiness} for where it runs and where it does not.
 */
export type PithyReadinessGuard = MiddlewareHandler<PithyHonoEnv>;

/**
 * The structural seam for one capability's secret-registry slice — secret name → its declaration.
 * Core carries it on the {@link Capability} contract so a capability can declare which secrets it
 * reads (CLAUDE.md §secrets: every secret is declared in a registry), without core depending on
 * `@pithy-sh/secrets`. The concrete entry shape, the `defineSecretRegistry` authoring helper, the
 * `secretsStore` reader, and the startup aggregation all live in `@pithy-sh/secrets`; core only
 * needs the common axes (read, never interpreted here) so the seam stays a precise supertype of
 * that package's `SecretRegistry`.
 */
export interface SecretRegistryEntrySeam {
  /** Storage backend (`d1` | `cf-secrets-store`). */
  readonly backend: string;
  /** Whether the value differs per environment or is identical everywhere. */
  readonly scope: string;
  /** Whether a future value-rotator may manage the secret. */
  readonly rotatable: boolean;
  /** How a decrypted value is interpreted (`text` | `json`). */
  readonly valueType: string;
  /**
   * How a dev value for this secret may be minted (`random`), or absent when it may not be — because
   * the value must match something outside the project (an OAuth app, a Stripe account). The
   * capability that owns the secret decides; `pithy add` reads the same declaration off the manifest,
   * which it can do without executing the package.
   */
  readonly devValue?: string;
  /**
   * The Worker binding this value exists to reach, or absent when it reaches none — the constant half
   * of *can this composition use this secret*.
   *
   * Read here and never interpreted, exactly like {@link devValue}: the CLI joins it against a Worker's
   * `declinedBindings` so a credential whose bucket the project declined stops being listed as
   * outstanding work. `@pithy-sh/secrets` owns the concrete field; core needs it on the seam so a
   * reporting surface can read a capability's declared slice off this contract.
   */
  readonly binding?: string;
}

/** A capability's secret-registry slice: secret name → {@link SecretRegistryEntrySeam}. */
export type SecretRegistrySeam = Record<string, SecretRegistryEntrySeam>;

/**
 * **Which branches of a `json` secret's schema this Worker's configuration actually uses** — secret
 * name → the top-level keys that apply, in the order they should be offered.
 *
 * A `json` secret is often a bundle of independent blocks: `payments-provider-credentials` is five
 * optional rail blocks, `turnstile-secret-keys` is two optional widgets. The schema says which blocks
 * are *possible*; only the composed config says which are *real*, and a credential for a rail that is
 * off is a value nothing will ever read. So `pithy secrets create` asks per field for the blocks named
 * here, and never offers — never writes — one that is not.
 *
 * **It is declared, not matched by name.** `PaymentsRailToggles.paddle` and
 * `PaymentsProviderCredentials.paddle` happen to be spelled the same today, and a CLI that keyed off
 * that would be right by coincidence: nothing makes a config flag and a schema key the same thing, and
 * two of them one line apart cannot be told apart by convention. The capability already knows
 * the answer at construction — it has both halves in hand — so it states it, and the CLI reads a fact
 * instead of inferring one.
 *
 * **It lives on the capability rather than on the entry** because a registry entry is plain data,
 * shared by every Worker that declares the name and projected into `pithy.manifest.json`. This answer
 * is per composition — the same secret, two Workers, two configs — so it belongs where the config is.
 *
 * An absent declaration is not an empty one. A capability that says nothing leaves the CLI with no way
 * to know which blocks apply, and it falls back to asking for the whole document rather than guessing;
 * an empty array says *none of them apply*, which is the same fallback for a different reason. A
 * secret whose schema has no branches at all needs no declaration — every field is asked.
 */
export type SecretBranchSeam = Record<string, readonly string[]>;

/**
 * **Which of this capability's secrets this Worker's configuration cannot reach** — secret name → the
 * reason, in an operator's words.
 *
 * The neighbor of {@link SecretBranchSeam}, one level up. That one says which *blocks* of a bundle
 * apply when the bundle itself does; this says that a whole secret does not. `@pithy-sh/auth` declares
 * one credential per OAuth provider, so a project running Google and GitHub has two secrets that no
 * code path will ever read, and `pithy doctor` does not list them as outstanding work: the configuration
 * has refused them.
 *
 * **Declared, never inferred**, for {@link SecretBranchSeam}'s reason: `auth-apple-credentials` and
 * `providers.apple` are spelled alike today and nothing makes a secret name and a config key the same
 * thing. The capability holds both halves at construction; a CLI matching them by substring would be
 * right by luck.
 *
 * **Per composition, which is why it is here and not on the registry entry.** A registry entry is plain
 * data shared by every Worker that declares the name; whether a provider is enabled is one Worker's
 * configuration. The constant half of the same question — *which binding does this credential exist to
 * reach* — is on the entry, as `binding`, because it does not change between compositions.
 *
 * **The reason reaches a terminal, so it is a sentence and not a code.** Name the configuration that
 * decided it, the way an operator would have to edit it: `providers.apple is not enabled in
 * pithy.config.ts`. It answers *what would I have to do to turn this on* as well as *why is this here*.
 *
 * Declaring nothing is the ordinary case and means every declared secret applies. It is descriptive
 * only: nothing in the runtime reads it, and no command acts on it beyond reporting.
 */
export type InapplicableSecretSeam = Record<string, string>;

/**
 * One route a capability gates on an `AuthContext` scope — see {@link Capability.scopeGates}.
 *
 * Descriptive, never behavioral: the gate itself is the capability's own middleware, and this is what a
 * diagnostic reads to name it. `route` is the method and the mounted path, as the route table writes them.
 */
export interface ScopeGate {
  /** The scope the gate requires, as the resolved config names it — `leaderboard:submit`. */
  readonly scope: string;
  /** The method and mounted path it guards, `POST /leaderboard/:board`. */
  readonly route: string;
}

/**
 * One thing an **adopter** plugged into a capability — the capability's own name for something the kit
 * did not ship and cannot enumerate. `@pithy-sh/auth` declares one per additional Better Auth plugin
 * (`{ kind: "better-auth-plugin", id: "organization", tables: ["organization", "member", "invitation"] }`).
 *
 * It exists because an extension is otherwise **invisible**. A capability composed from a package has a
 * name and a version the CLI can read off `package.json`; something an adopter passed into a
 * capability's config has neither, and it can still add routes to the Worker and tables to the database.
 * `pithy doctor` reports these the way it reports capabilities, from this one field, so a new extension
 * point in any capability is a line in the report rather than a new branch in the CLI.
 *
 * Descriptive, never behavioral: nothing in the runtime reads it, and no command acts on it. A
 * capability that lies here has told a diagnostic something untrue, which is why every field is
 * something the capability has already resolved rather than something it intends.
 */
export interface CapabilityExtension {
  /** What kind of extension point this is, in the capability's own vocabulary (e.g. `better-auth-plugin`). */
  readonly kind: string;
  /** The extension's identity within that kind — what an adopter would go and delete. */
  readonly id: string;
  /** The database tables it introduced, if any, by the name the migration creates them under. */
  readonly tables?: readonly string[];
}

/**
 * Context handed to a capability's {@link Capability.compose} hook at worker startup: every composed
 * capability (libraries + app), so a capability can perform cross-capability wiring it could not do
 * at construction time (when it sees only itself). `@pithy-sh/secrets` uses it to aggregate every
 * capability's {@link Capability.secretRegistry} slice into one combined registry for the shared
 * per-invocation secrets accessor.
 */
export interface CapabilityComposeContext {
  /** Every capability composed into this backend, in composition order (libraries first, app last). */
  capabilities: readonly Capability[];
}

/**
 * An inbound-email handler. A Worker has a single `email()` entry, so the Pithy entrypoint
 * (`createEntrypoint`) fans every incoming message out to each capability that declares one —
 * used for bounce/complaint processing (`@pithy-sh/email`) and any other inbound-mail concern.
 * `env` is the Worker's per-invocation bindings; the handler must consume, forward, or reject the
 * message (an untouched message is dropped by the runtime).
 *
 * **`ForwardableEmailMessage` and `ExecutionContext` are imported rather than assumed ambient**, and
 * that is deliberate. This module is reachable from a client: a browser program
 * that names a control-plane scope through a capability's guards lands here, and a browser program
 * has no Workers globals. Read off the global scope, the two names resolved only for a consumer that
 * had `@cloudflare/workers-types` in its `types` — so an adopter's DOM program failed on two errors
 * in *our* source, with no way to fix them short of excluding the kit from typechecking. Imported by
 * name they resolve from the package, which `@pithy-sh/core` now declares as a dependency rather than
 * a devDependency for exactly this reason: a type this file names is a type its consumers must be
 * able to get. `tooling/browser-scopes` compiles with `types: []` and keeps it that way.
 */
export type CapabilityEmailHandler = (
  message: ForwardableEmailMessage,
  env: Record<string, unknown>,
  ctx: ExecutionContext,
) => void | Promise<void>;

/**
 * The single composition contract. `core`, each capability, and the app all implement it,
 * contributing any subset of {config, migrations, routes, middleware, workflows, databases,
 * kvNamespaces, bindings}. Capabilities depend on core seams (e.g. AuthContext), never on each
 * other's internals.
 *
 * `Databases`/`Namespaces` carry this capability's database and KV-namespace slices so
 * `createBackend` can infer the project-wide merged types. A bare `Capability` annotation widens
 * them; `defineCapability` infers the precise literals.
 */
export interface Capability<
  Databases extends DatabaseSpecMap = DatabaseSpecMap,
  Namespaces extends KvNamespaceSpecMap = KvNamespaceSpecMap,
  Name extends string = string,
  Workflows extends WorkflowSpecMap = WorkflowSpecMap,
> {
  /**
   * The capability's identity: the `pithy add <name>` argument, the migration namespace, the
   * `pithy_<name>_*` table prefix, the error-code domain, and the first segment of every workflow
   * dispatch key. `defineCapability` captures it as a literal so those keys type precisely.
   */
  name: Name;
  /**
   * Other capabilities this one needs composed alongside it (by `name`) — the runtime mirror of the
   * manifest's `peerCapabilities`. `createBackend` fails fast at assembly if a listed peer is absent,
   * so a capability that reads another's seam (e.g. turnstile reading secrets) surfaces a missing
   * dependency at startup rather than as a per-request error.
   */
  dependsOn?: readonly string[];
  /** Validated env/config/secrets for this capability. */
  config?: z.ZodType;
  /**
   * The user-facing strings this capability owns, keyed by locale then by `<domain>/<path>` —
   * the peer of {@link Capability.migrations} and {@link Capability.seeds}, merged the same way.
   *
   * **A capability may only declare keys under its own `name`**, and `composeMessages` refuses
   * anything else. That is the `pithy_<capability>_<table>` rule and the `auth/invalid_token` rule,
   * for the third time and for the same reason: the domain segment is what makes two capabilities'
   * contributions incapable of colliding. For an error the key *is* the code, so `KitErrorCode` is the
   * checklist a locale has to cover and there is no second identifier to keep in sync.
   *
   * Kit packages contribute their **English**, which is what makes the i18n capability optional: with
   * nothing composed, `c.var.t` is a translator over exactly this. Translations ship in
   * `@pithy-sh/i18n`, so a typo fix or a new locale reaches every adopter as a package upgrade rather
   * than as a merge into files they own. An adopter's own `app` capability contributes here too, under
   * its own domain, exactly as a kit package does.
   */
  messages?: LocaleCatalogs;
  /**
   * The secrets this capability reads, as a registry slice (CLAUDE.md §secrets). Additive and
   * optional. `@pithy-sh/secrets` aggregates every capability's slice into one combined registry at
   * worker startup (via {@link Capability.compose}), so the shared per-invocation accessor resolves
   * every declared secret in one batch — and no capability needs to know another's secrets.
   */
  secretRegistry?: SecretRegistrySeam;
  /**
   * Which branches of this capability's `json` secrets this Worker's configuration uses — see
   * {@link SecretBranchSeam}. Additive and optional: a capability whose secrets are flat, or which has
   * no `json` secret at all, declares nothing.
   */
  secretBranches?: SecretBranchSeam;
  /**
   * Which of this capability's secrets this Worker's configuration cannot reach, and why — see
   * {@link InapplicableSecretSeam}. Additive and optional: a capability whose secrets all apply
   * whenever it is composed declares nothing, which is the ordinary case.
   */
  inapplicableSecrets?: InapplicableSecretSeam;
  /**
   * Extra CF permissions this capability needs the **CI system token** to hold, as short catalog keys
   * (e.g. `kv:write` for a module that seeds KV in CI). They union into the one `ci-system` token
   * `pithy token mint ci-system` produces — so a new capability extends what CI can do without the adopter
   * hand-editing token scopes. Account-level keys only: a zone-level one is granted on zones, through
   * {@link inboundRouting} or a Worker's `domains`. Additive and optional.
   */
  ciPermissions?: readonly string[];
  /**
   * That this capability's provisioning routes inbound mail through Cloudflare Email Routing, and the addresses
   * it routes, as composed for the environment. The `ci-system` token is granted Zone Read, Zone Settings Read and
   * Email Routing Rules Write on the zones that hold those addresses, and a signed-in session asks for the same
   * scopes whenever any capability declares this, addresses or none. Build it from the resolved config.
   * Additive and optional.
   */
  inboundRouting?: { readonly addresses: readonly string[] };
  /**
   * The CF permissions this capability's **deployed Workers** call Cloudflare with, as short catalog keys
   * (`secrets:write`, `images:write`, `analytics:read`). The runtime counterpart of {@link ciPermissions}.
   *
   * **A deployed application holds one Cloudflare API token, and this is the only way into it.**
   * Every composed capability's keys union into the project-level `runtime` profile, minted per
   * environment into the Secrets Store and read by every Worker of that environment through one binding,
   * the way every capability's `ciPermissions` union into the one `ci-system` token. A capability cannot
   * declare a token of its own. A project whose composition declares none mints no runtime token.
   *
   * Build it from the resolved config, as `secretRegistry` is built: a capability configured to call
   * nothing on Cloudflare declares nothing, and adds nothing to the token. Additive and optional.
   */
  runtimePermissions?: readonly string[];
  /**
   * The admin routes this capability contributes behind the `control-plane` strategy, described well
   * enough for a management client to call them — full mounted path, required scope, and a one-line
   * summary. Omit it, or leave it empty, when a capability has no management surface; that is the
   * normal case.
   *
   * Federated the same way migrations, error codes, and audit actions are: a capability declares its
   * own and `GET /control-plane/manifest` reports the union, so a management client composes both its
   * navigation *and* its calls from what the Worker says about itself. Knowing a capability is
   * installed is not enough to call it — `basePath` is configurable, so a client that hardcoded
   * `/payments` breaks against an adopter who mounted it at `/billing`.
   *
   * **Build the paths from the capability's resolved config, never from its defaults**, or the
   * declaration describes a Worker other than this one. `missingAdminRoutes` checks each entry against
   * the router that actually mounted; a stale declaration is worse than none, because a client
   * believes it.
   */
  adminRoutes?: readonly AdminRouteDeclaration[];
  /**
   * The bounded health summary this capability contributes to its own manifest entry — a small, fixed
   * set of scalars a management client can render beside a rail without a second round trip.
   * Omit it when a capability has nothing to say, which is the normal case.
   *
   * **Declared alongside the routes, and only through `defineCapabilityHealth`.** The type is branded,
   * so an inline object literal does not compile: every declaration in the tree is parsed, which is what
   * keeps the vocabulary closed, the values scalar, and each value's cost stated. See
   * `controlPlane/discovery/healthSummary.ts` for why those three rules are in the type rather than in
   * a comment.
   *
   * Each key is behind a scope this capability's own `adminRoutes` already require — never a new one,
   * because the scopes an adopter is offered at connect are read off those routes, and a value behind
   * anything else could never be granted. `capabilityHealthSources` refuses that at assembly.
   */
  health?: CapabilityHealth;
  /**
   * The configured facts this capability states into its own manifest entry — the decisions an adopter
   * already made that a management client has to respect to call anything. Omit it when nothing
   * this capability is configured with changes how a client calls it, which is the normal case.
   *
   * **A third field, because the two obvious names are taken and neither is this.**
   * {@link Capability.config} is the Zod type this capability validates its own env with — a schema, not
   * a value, and it holds provider credentials. {@link Capability.settings} is `pithy doctor`'s seam,
   * which reads local config *before* anything is deployed. This one is a value, resolved at assembly,
   * on the wire, behind `manifest:read`.
   *
   * **Declared only through `defineManifestConfig`.** The type is branded, so an inline literal does not
   * compile: every fact in the tree is checked against a declaration that travels with it, which is what
   * keeps the values scalar and stops `manifestConfig: resolved` from ever being written.
   *
   * **Build it from the capability's resolved config, never from its defaults** — the same rule
   * {@link Capability.adminRoutes} states, and here it is the only defense there is. Nothing downstream
   * compares a fact against the capability's behavior, because the declaration and the value come from
   * one object.
   */
  manifestConfig?: CapabilityManifestConfig;
  /**
   * How this capability checks that its own **settings work**, as opposed to being merely present — the
   * seam `pithy doctor` runs for every capability every Worker composes. Omit it when a capability
   * has nothing worth checking, which is the normal case and is silent rather than a fault.
   *
   * Declared here, on the instance, and **never keyed off `pithy.manifest.json`**: `@pithy-sh/matchmaking`
   * and `@pithy-sh/rating` are published capability packages that ship no manifest, so a manifest-keyed
   * rule would skip both without saying so — the same trap the version stamper documents.
   *
   * Beside {@link Capability.health} and deliberately not part of it. That one is a bounded scalar summary
   * a **deployed** Worker reports into `GET /control-plane/manifest` for a dashboard; this one reads local
   * config **before** anything is deployed, which is where a wrong `fromAddress` or a `BASE_URL` from the
   * other environment is cheapest to find. See `capability/settings.ts` for the two tiers and why an
   * unreachable account is *skipped* rather than passed.
   */
  settings?: CapabilitySettings;
  /**
   * The npm version of the package that supplies this capability, or `null` where there is none.
   *
   * Every `@pithy-sh/*` capability sets it from its generated `PACKAGE_VERSION` constant
   * (`scripts/stampVersions.ts`) — a Worker cannot read its own `package.json`, so the value has to be
   * written into the source. **Nullable, and not merely optional**, because the adopter's own `app`
   * capability has a name and no npm version at all; that is an ordinary permanent state, not a gap.
   *
   * `GET /control-plane/manifest` reports it **per capability, never aggregated**. The package name is
   * the join key against a release feed, and a project composes some capabilities and not others — so
   * only the intersection of what a project composes and what actually changed is worth reporting, and
   * that intersection is computable only if both sides stay per-module. Aggregate them and a client
   * tells someone they are "five versions behind" counting packages they never installed.
   *
   * Distinct from the Cloudflare version id the manifest reports beside it. That id is opaque and
   * per-deploy: it says *which build*, which is what forensics needs and what `pithy deploy` verifies.
   * This says *which features*, which is what an upgrade decision needs. Neither answers the other's
   * question.
   */
  version?: string | null;
  /**
   * The npm **package** that supplies this capability, or `null` where there is none.
   *
   * The join key {@link Capability.version} is useless without. A version joins against a release feed
   * by package name, and without this a client has to guess
   * `@pithy-sh/${name}`, which is right for most capabilities and wrong for the one that matters:
   * `controlplane` ships inside `@pithy-sh/core`, so the guess reaches a package that has never been
   * published and the join comes back empty, which is indistinguishable from "up to date".
   *
   * **A capability name and a package name are different kinds of thing.** One is what a composition
   * calls a concept; the other is how that concept is distributed. A package may ship more than one
   * capability — `core` already ships `controlplane` — so no convention makes the second derivable from
   * the first, and the relationship is a fact only the producing package knows. Which is why **the
   * framework never fills this in from `name`**: deriving it here would re-create the bug inside the fix.
   *
   * Every `@pithy-sh/*` capability sets it from its generated `PACKAGE_NAME` constant
   * (`scripts/stampVersions.ts`), beside the version off the same stamp. **Nullable for the same reason
   * `version` is**, and null in the same breath: the adopter's own `app` capability has a name, no
   * package and no version. Neither alone is a state worth having — a package with no version says
   * nothing joinable, and a version with no package is the defect this field closes.
   */
  package?: string | null;
  /**
   * Optional startup hook, called once when {@link createBackend} assembles the backend, with every
   * composed capability. Runs after binding and `dependsOn` validation, before middleware and routes
   * mount. Lets a capability wire across capabilities at startup — `@pithy-sh/secrets` aggregates
   * every {@link Capability.secretRegistry} slice here into one combined registry.
   */
  compose?: (context: CapabilityComposeContext) => void;
  /**
   * Optional **entrypoint** hook, called once by {@link createEntrypoint} with every composed
   * capability, after {@link Capability.compose} has run for all of them.
   *
   * **The distinction from `compose` is the audience, and it is load-bearing.** `createBackend` assembles
   * a backend for anything that wants to look at one, and the CLI is a caller: `pithy ui` builds the app
   * to read its route tree, and `composeCapabilities` runs every `compose` hook to read what a capability
   * reports. `createEntrypoint` is the other thing — it is only ever called by a Worker's own
   * `src/index.ts`, so a throw from here is a Worker that does not serve, and nothing else.
   *
   * So this is where a capability refuses a composition that must never take a request but must still
   * *load*, because the adopter's own toolchain has to keep working on the project while they fix it.
   * `@pithy-sh/payments` is the case it exists for: `pithy add` scaffolds an unimplemented
   * `resolveSubject`, every CLI command keeps loading that config, and the Worker refuses to boot until
   * the adopter has written it. A check that can be made at composition still belongs at
   * composition — earlier is better, and a refusal the CLI can raise is a refusal an adopter sees sooner.
   */
  boot?: (context: CapabilityComposeContext) => void;
  /**
   * This capability's routes: every method and path it serves, declared up front, and a loader for the module
   * that mounts them — `{ declared, load: async () => (await import("./http/routes")).mount }`.
   *
   * `createBackend` registers the declared table at assembly and builds the module's routes, and every schema
   * only they use, on the first request that reaches one of them, behind every middleware a route mounted
   * eagerly would sit behind. A capability's own test holds the table to what the module mounts with
   * `routeDrift` (`../http/lazyRoutes.ts`). A function in its place is refused at assembly.
   */
  routes?: CapabilityRoutes;
  /**
   * The WebSockets this capability serves, described for the AsyncAPI contract (`../http/socket.ts`). Built
   * from the resolved config, like `adminRoutes`: the paths it mounted, and the schemas its frames are
   * parsed with. A capability with no socket leaves it unset.
   */
  sockets?: readonly SocketChannel[];
  /**
   * The presence room kinds this capability serves (`../presence/declaration.ts`): who else has one of its
   * records open, live. Omit it when a capability has no record more than one person acts on, which is the
   * normal case.
   *
   * **Declaring it is the whole of the wiring.** `defineCapability` adds the `PRESENCE_ROOMS` Durable Object
   * binding and the room socket to this capability's {@link requiredBindings} and {@link sockets};
   * `createBackend` mounts `{basePath}/presence/tickets` and `{basePath}/presence/rooms/:kind/:recordId`
   * beside its routes; the control-plane seam answers `POST /control-plane/presence/tickets` for every kind
   * and lists them in the manifest. Build it from the resolved config, like {@link adminRoutes}.
   */
  presence?: PresenceDeclaration;
  /**
   * Composable middleware (e.g. turnstile(), requireAuth()). Runs on every request, the control-plane
   * surface included. A refusal that protects a route — a rate limit, authentication, a CSRF check —
   * belongs here. A refusal because the Worker itself is broken belongs in {@link Capability.readiness}.
   */
  middleware?: PithyMiddleware[];
  /**
   * Guards that refuse because **this Worker is misconfigured or unprovisioned** — `@pithy-sh/vector`'s
   * `provisionGuard`, when the deployed index disagrees with config. Not for protecting a route: a rate
   * limit, authentication and a CSRF check refuse a *caller*, and they belong in
   * {@link Capability.middleware}.
   *
   * `createBackend` mounts every readiness guard after every capability's `middleware` and before any
   * capability's routes, so the verifier, `emit` and every rate limit are already in place. It skips
   * each guard on the admin surface — every composed capability's `adminRoutes`, the seam's own
   * included, the set CORS is derived from. The control plane is the diagnostic surface, so it cannot
   * sit behind the faults it diagnoses. Every other request meets the guard, `GET /health` aside, which
   * is registered ahead of all of it.
   *
   * A handler rather than a registrar like `middleware`, because core decides where it mounts. A guard
   * that wanted its own path would be deciding the exemption by path shape, which is the thing this
   * exists to take away from it.
   */
  readiness?: PithyReadinessGuard[];
  /**
   * Whether this capability fills the entitlement seam — replaces `c.var.entitlements` with a real
   * resolver. `@pithy-sh/payments` declares it; nothing else does today.
   *
   * It exists so the **CLI** can answer a question no amount of runtime care can: a Worker whose routes
   * call `requireEntitlement()` while composing no provider is not broken, it is silently paywalled
   * shut. The seam already fails closed, so the runtime cannot tell that mistake from a legitimately
   * unentitled user. `pithy doctor` and `pithy dev` compare the gates in a Worker's source against this
   * flag and say so, which turns a fleet of production 403s into one line at startup.
   */
  providesEntitlements?: boolean;
  /**
   * Whether this capability fills `AuthContext.scopes` — whether anything will ever put a string in the
   * array the scope gates read. `@pithy-sh/auth` declares it when an adopter supplies `resolveScopes`, and
   * not otherwise.
   *
   * The same reason {@link providesEntitlements} exists, one seam over. Every scope gate fails closed, so a
   * Worker composing `leaderboard` with no resolver is not broken: it refuses every caller on the gated
   * routes, forever, and the runtime cannot tell that from a caller who simply is not trusted. `pithy doctor`
   * compares this flag against {@link scopeGates} and says so.
   */
  providesScopes?: boolean;
  /**
   * The routes this capability gates on an `AuthContext` scope, built from the resolved config — a gate the
   * config has switched off is not declared. Omit it when nothing is gated, which is the ordinary case.
   *
   * **Declared so the CLI can name what will deny.** With no capability composed that
   * {@link providesScopes}, every route listed here answers 403 to every caller, and `pithy doctor` names
   * each one. Each capability's route-contract test holds this list to the `scopes` its `describeRoute`s
   * carry, so the declaration cannot drift from the routes.
   */
  scopeGates?: readonly ScopeGate[];
  /**
   * This capability's client-safe projection — the **only** values of its config that may reach a
   * browser bundle. Resolved at build time against a {@link ClientProjectionContext} (the environment),
   * validated through {@link ClientProjection}, and inlined by the Vite plugin as `virtual:pithy/<name>`.
   * A capability with no browser surface declares none, and the front end reads `{ enabled: false }`.
   * Opt-in by construction: a new config field never ships to a browser unless it is projected here.
   */
  client?: (context: ClientProjectionContext) => ClientProjection;
  /**
   * Durable jobs this capability registers (job name → {@link WorkflowSpec}) — the peer of
   * `databases` and `kvNamespaces`. `createBackend` merges every capability's map into one registry
   * keyed `<capability>/<job>`, derives each job's Workflow binding so a missing one fails at boot,
   * and serves the typed dispatcher on `c.var.workflows`. The CLI reads the same specs to write the
   * host worker's `workflows` array and its cron triggers.
   */
  workflows?: Workflows;
  /**
   * Inbound-email handler. The entrypoint (`createEntrypoint`) fans every incoming message to each
   * capability that declares one (e.g. `@pithy-sh/email`'s bounce/complaint handler).
   */
  email?: CapabilityEmailHandler;
  /**
   * Queue consumer. The entrypoint (`createEntrypoint`) exposes the Worker's one `queue` export when any
   * capability declares one, and hands each the messages of a batch whose body names it — see
   * `../queue/consumer.ts` for why the body, not the queue name, decides. The queue itself is declared as a
   * `queue` binding with a `consumer`, which is what writes the `queues.consumers` entry that delivers here.
   */
  queue?: CapabilityQueueHandler;
  /**
   * The audit recorder this capability provides **for code that has no request** — a Workflow step, which the
   * runtime constructs with `env` and nothing else. `@pithy-sh/audit` declares it; nothing else does.
   *
   * A route records through `c.var.emit`, which the same capability's middleware fills, and keeps doing that.
   * This is the other door, for the purge that erases a deleted account: it runs in a Workflow and still owes
   * the trail its event. `../audit/composed.ts` finds it among the composed capabilities, so a capability that
   * audits from a step imports no audit package — principle 4, the same reason `c.var.emit` is a seam. Built
   * from the env per call, like the request recorder is built per request. Non-fatal by the same contract.
   */
  auditRecorder?: (env: Record<string, unknown>) => AuditEmit;
  /**
   * The trail's citation reader: which recorded events name a resource, and where each sits in its chain.
   * `@pithy-sh/audit` declares it; nothing else does. The erasure attestation cites a purge's events through it,
   * found among the composed capabilities by `../audit/citations.ts`, so the control plane imports no audit package.
   */
  auditCitations?: (env: Record<string, unknown>) => AuditCitationReader;
  /**
   * The purposes this capability processes under consent — `@pithy-sh/email` declares `email.marketing`
   * and `email.tracking`. Omit it when nothing here needs consent, which is the ordinary case.
   *
   * **Only under this capability's own `name`**, as `<name>.<purpose>`: `defineCapability` refuses anything else,
   * the rule tables and error codes follow. The consent capability composes every declaration into the catalog its
   * `hasConsent` answers from, and `pithy doctor` names a composition that declares purposes and records no consent.
   */
  consentPurposes?: readonly ConsentPurpose[];
  /**
   * The processing activities this capability performs on personal data — `@pithy-sh/auth` declares `auth.account`.
   * Each names a purpose, the data classes it uses and, where the capability can say, a default legal basis. Only
   * under this capability's own `name`, as `<name>.<activity>`. `GET /control-plane/processing` derives the GDPR
   * Article 30 record from them; see `../processing/activity.ts`. Build it from the resolved config, so a recipient
   * that is switched off is not named.
   */
  processing?: readonly ProcessingActivity[];
  /**
   * The consent seam's provider: a reader built over this run's env. `@pithy-sh/consent` declares it;
   * nothing else does. A capability asks it through `composedConsent` in `../consent/reader.ts`, never by
   * importing the consent package.
   */
  consentReader?: (env: Record<string, unknown>) => ConsentReader;
  /**
   * Hear of a withdrawal from one of this capability's own purposes, to keep its own state in step — email
   * suppresses an address for marketing when `email.marketing` is withdrawn. The consent capability calls
   * it after the withdrawal is recorded, only for purposes under this capability's name.
   */
  consentWithdrawn?: ConsentWithdrawnListener;
  /**
   * Hear of a grant to one of this capability's own purposes once it stands — the other half of
   * {@link Capability.consentWithdrawn}. Email lifts the marketing suppression a withdrawal wrote when
   * `email.marketing` is granted again, so the suppression list and the record never disagree either way.
   */
  consentGranted?: ConsentGrantedListener;
  /**
   * Hear of a session replaced by its successor, to carry state keyed on the old session id to the new one —
   * `@pithy-sh/organization` moves the acting selection. The capability that owns sessions announces it through
   * `announceSessionRotated` in `../session/rotated.ts`, so neither side imports the other.
   */
  sessionRotated?: SessionRotatedListener;
  /**
   * An account's email address, by user id, or `null` when it has none — the capability that owns accounts
   * declares it (`@pithy-sh/auth`), so a capability holding state by address finds one without importing auth.
   * Read on demand, never carried.
   */
  addressOf?: (env: Record<string, unknown>, userId: string) => Promise<string | null>;
  /**
   * A person's membership in an organization, and what its role allows, for code with no request — the capability
   * that owns memberships declares it (`@pithy-sh/organization`), so a Workflow that runs as a person checks the
   * person's power without importing tenancy. Read on demand, never carried.
   */
  memberStanding?: MemberStandingResolver;
  /**
   * Named D1 databases this capability contributes tables to (database name → {@link DatabaseSpec}).
   * `createBackend` merges every capability's slices per database (via `composeDatabases`) and serves
   * one typed `Kysely` per database on `c.var.db.<name>`. Multiple databases (app, analytics, …)
   * coexist; no central schema file.
   */
  databases?: Databases;
  /**
   * Named lakehouses this capability serves, each a factory building its surface from the request's `env`.
   * `createBackend` serves each on `c.var.lakehouse.<name>`, built on first read, and refuses a name two
   * capabilities both declare. `@pithy-sh/lakehouse` declares them; core knows nothing of the surface.
   */
  lakehouses?: LakehouseFactories;
  /**
   * Named KV namespaces this capability registers (namespace name → {@link KvNamespaceSpec}). Each
   * namespace is a binding holding named typed stores; `createBackend` merges them and serves each
   * store as a live `TypedKv` on `c.var.kv.<namespace>.<store>`. The peer of `databases`.
   */
  kvNamespaces?: Namespaces;
  /**
   * Seed sets this capability contributes to `pithy seed` (the peer of {@link Capability.databases}).
   * Additive and optional. `composeSeeds` merges every capability's sets library-before-app by
   * `order` and filters them by the target environment; the CLI writes them idempotently and
   * non-destructively. App-shape fixtures are re-encoded and Zod-validated at write time.
   */
  seeds?: readonly SeedSet[];
  /**
   * What an adopter plugged into this capability — see {@link CapabilityExtension}. Additive and
   * optional; the normal case is none. Resolved from this capability's own config at construction
   * time, and read by `pithy doctor`.
   */
  extensions?: readonly CapabilityExtension[];
  /**
   * How this capability erases one subject's rows when that subject is purged — see `./purge.ts`. Omit it
   * when this capability holds nothing keyed to a person, which is the ordinary case.
   *
   * **The purge Workflow runs each composed contribution as its own step**, named for this capability, so a
   * failure retries that step alone and the steps that finished are not re-run. That is why `erase` must succeed
   * when there is nothing left to erase. Several for one subject each take their own `step` name and run as
   * `<capability>/<step>`. `defineCapability` refuses a contribution for a subject the kit does not know, and
   * several for one subject without distinct step names. An adopter declares one on their own `app` capability
   * for their own tables, with the same types — or one per feature, each named.
   */
  purge?: readonly PurgeContribution[];
  /**
   * How this capability's record of a purge is read back — declared by the capability that owns a purge
   * subject and runs its purge: `@pithy-sh/auth` for a user, `@pithy-sh/organization` for an organization. The
   * control plane's erasure attestation reads it. See `./erasure.ts`.
   */
  erasureRecords?: ErasureRecords;
  /**
   * This capability's own soft-delete window — declared by the capability that owns a deletion, from its
   * own `retention.purgeAfterDays`. A Worker's `retention` block may replace it; `GET /control-plane/manifest`
   * and `pithy doctor` report which window takes effect and where it came from. See `../retention/policy.ts`.
   */
  purgeWindow?: PurgeWindowDefault;
  /**
   * The audit actions that record this capability's lifecycle transitions beyond its erasure — a suspension, a
   * reinstatement, a restore. The retention floor covers each, beside the actions `erasureRecords` names, so an
   * operator lifting a suspension is kept as long as the deletion it reversed. See `../retention/policy.ts`.
   */
  lifecycleAuditActions?: readonly string[];
  /**
   * The role powers this capability's own routes gate on, through the acting-organization seam —
   * `media:manage`, `storage:manage`. Omit it when a capability asks no power, which is the normal case.
   *
   * **Declared so the catalog requirement can be conditional.** `@pithy-sh/organization` refuses a role
   * catalog in which no role holds a power a composed capability gates on — a route nobody could ever use
   * — and a project that composes no media must not be refused for not placing `media:manage`. The
   * organization capability reads this list at compose, across every composed capability, rather than
   * importing any of them.
   */
  powers?: readonly string[];
  /**
   * The Vectorize indexes this capability owns and re-embeds in a Workflow of its own — see `./vectorIndex.ts`.
   * `pithy vector reprocess` reads them beside `vector()`'s own indexes, so one command re-embeds every
   * index in the project. Omit it when a capability owns no index, which is the ordinary case.
   */
  vectorIndexes?: readonly VectorIndexContribution[];
  /**
   * The wrangler vars this capability reads, from `defineVars` in `../worker/vars.ts`. `pithy worker sync` writes
   * each into every stanza of a Worker composing it, beside the Worker's own `vars`, and a name declared twice is
   * refused.
   */
  vars?: WorkerVarsDeclaration;
  /** Bindings this capability needs in the env (normalized — `optional` is always set). */
  requiredBindings: BindingSpec[];
}

/** Authoring shape: `requiredBindings` may omit `optional`; `defineCapability` normalizes them. */
export type CapabilityInput<
  Databases extends DatabaseSpecMap = Record<never, never>,
  Namespaces extends KvNamespaceSpecMap = Record<never, never>,
  Name extends string = string,
  Workflows extends WorkflowSpecMap = Record<never, never>,
> = Omit<Capability<Databases, Namespaces, Name, Workflows>, "requiredBindings" | "processing" | "workflows"> & {
  requiredBindings: BindingSpecInput[];
  processing?: readonly ProcessingActivityInput[];
  /**
   * As {@link Capability.workflows}. Intersected with {@link WorkflowSpecMap} so a function field such as
   * `instanceId` is typed from the spec while `Workflows` is still being inferred from the literal.
   */
  workflows?: Workflows & WorkflowSpecMap;
};

/**
 * Author a capability. Parses each binding through `BindingSpec` — normalizing `optional`
 * and validating at define time, so an invalid binding fails here (attributed to this
 * capability) rather than deep in backend assembly. The `const` type params capture the precise
 * `databases`/`kvNamespaces` literals so `createBackend` can infer the merged registries.
 */
export function defineCapability<
  const Databases extends DatabaseSpecMap = Record<never, never>,
  const Namespaces extends KvNamespaceSpecMap = Record<never, never>,
  const Name extends string = string,
  const Workflows extends WorkflowSpecMap = Record<never, never>,
>(input: CapabilityInput<Databases, Namespaces, Name, Workflows>): Capability<Databases, Namespaces, Name, Workflows> {
  // A retained table is declared on the `down`s that could drop it the moment the capability exists, so a
  // migration the runner is handed carries it however its provider was built.
  for (const spec of Object.values(input.databases ?? {})) {
    if (spec.migrations && spec.retained) declareRetained(spec.migrations, spec.retained);
  }
  // A purge contribution no purge could run — a subject the kit does not know, or two sharing a step — is refused
  // where it is written, naming the capability, rather than on the day somebody is erased.
  if (input.purge) assertPurgeContributions(input.name, input.purge);
  // An index no reprocess could re-embed is refused the same way, naming the capability.
  if (input.vectorIndexes) {
    assertVectorIndexContributions(input.name, input.vectorIndexes, Object.keys(input.workflows ?? {}));
  }
  // A read-in-a-body marker on a route that is not a POST read is refused where it is written, naming the capability.
  if (input.adminRoutes) assertReadInBody(input.name, input.adminRoutes);
  // A consent purpose outside the capability's own domain, or declared twice, is refused where it is written.
  const consentPurposes = input.consentPurposes
    ? parseConsentPurposes(input.name, input.consentPurposes, input.name)
    : undefined;
  const processing = input.processing ? parseProcessingActivities(input.name, input.processing, input.name) : undefined;
  // A capability that declares room kinds needs the room's binding and serves the room's socket, so both are
  // added here, once, rather than spelled by every capability that declares one and drifting from it.
  const presence = input.presence && input.presence.rooms.length > 0 ? input.presence : undefined;
  if (presence) assertPresenceDeclaration(input.name, presence, input.adminRoutes ?? []);
  const requiredBindings =
    presence && !input.requiredBindings.some((binding) => binding.name === PRESENCE_ROOMS_BINDING_SPEC.name)
      ? [...input.requiredBindings, PRESENCE_ROOMS_BINDING_SPEC]
      : input.requiredBindings;
  const { processing: _declared, ...declared } = input;
  return {
    ...declared,
    ...(consentPurposes ? { consentPurposes } : {}),
    ...(processing ? { processing } : {}),
    ...(presence ? { sockets: [...(input.sockets ?? []), presenceRoomsSocket(input.name, presence)] } : {}),
    requiredBindings: requiredBindings.map((binding) => BindingSpec.parse(binding)),
  };
}

/** Distribute a union into an intersection — merges each capability's slice into one combined map. */
type UnionToIntersection<U> = (U extends unknown ? (k: U) => void : never) extends (k: infer I) => void ? I : never;

/** This capability's database specs (or `never` when it isn't a `Capability`). */
type DatabasesOf<C> = C extends Capability<infer D, KvNamespaceSpecMap, string, WorkflowSpecMap> ? D : never;

/** This capability's KV namespace specs (or `never` when it isn't a `Capability`). */
type NamespacesOf<C> = C extends Capability<DatabaseSpecMap, infer N, string, WorkflowSpecMap> ? N : never;

/**
 * This capability's jobs as a dispatch-key map: `<capability>/<job>` → that job's parameter type
 * (the schema's **input** side, since the caller supplies pre-parse values). Re-keying here is what
 * lets `trigger` accept a flat, namespaced key while a capability still declares its jobs by bare
 * name.
 */
type WorkflowParamsOf<C> =
  C extends Capability<DatabaseSpecMap, KvNamespaceSpecMap, infer Name, infer W>
    ? { [Job in keyof W & string as `${Name}/${Job}`]: z.input<W[Job]["params"]> }
    : never;

/**
 * Merge a union of per-capability slices into one combined map, clamped to `Bound` so it is always
 * usable: an empty capability set merges to `unknown`, which falls back to the empty map. The
 * intersection unions same-named groups (table union per database, store union per namespace).
 */
type MergeClamped<Slices, Bound> =
  UnionToIntersection<Slices> extends infer Merged ? (Merged extends Bound ? Merged : Record<never, never>) : never;

/** The project-wide databases: every capability's `databases` merged into one map. */
export type MergedDatabases<Caps extends readonly Capability[]> = MergeClamped<
  DatabasesOf<Caps[number]>,
  DatabaseSpecMap
>;

/** The project-wide KV namespaces: every capability's `kvNamespaces` merged into one map. */
export type MergedKvNamespaces<Caps extends readonly Capability[]> = MergeClamped<
  NamespacesOf<Caps[number]>,
  KvNamespaceSpecMap
>;

/**
 * The project-wide workflow parameter map: dispatch key → parameter type, across every composed
 * capability. `createBackend` uses it to type `c.var.workflows.trigger`, so an unregistered key or a
 * payload that does not match the declaring capability's schema is a compile error, not a 500.
 */
export type MergedWorkflowParams<Caps extends readonly Capability[]> = MergeClamped<
  WorkflowParamsOf<Caps[number]>,
  Record<string, unknown>
>;
