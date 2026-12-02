// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { Hono } from "hono";
import { z } from "zod";
import { noActingOrganization } from "./access/acting";
import { noopEmit } from "./audit/recorder";
import { BindingSpec } from "./capability/bindings";
import type {
  Capability,
  MergedDatabases,
  MergedKvNamespaces,
  MergedWorkflowParams,
  PithyHonoEnv,
  PithyVars,
} from "./capability/capability";
import { recordComposition } from "./capability/composition";
import {
  buildLakehouseRegistry,
  composeLakehouses,
  type LakehouseRegistry,
  type MergedLakehouses,
} from "./capability/lakehouse";
import { validateBindings } from "./capability/validateBindings";
import { pithyCommandOf } from "./cli/command";
import { isControlPlaneCapability } from "./controlPlane/capability";
import { allowedOriginSet, corsSurface, registerControlPlaneCors } from "./controlPlane/http/cors";
import { registerReadinessGuards } from "./controlPlane/http/readiness";
import { buildDbRegistry, composeDatabases, type DbRegistry } from "./data/databases";
import { noEntitlementProvider } from "./entitlement/entitlement";
import { ValidationError } from "./error/pithyError";
import { type CapabilityRoutes, mountLazy } from "./http/lazyRoutes";
import { rateLimitGate } from "./http/rateLimitDeclarations";
import { describeRoute } from "./http/routeSpec";
import { assertMessageDomains, catalogFor, composeMessages } from "./i18n/registry";
import { bakedTranslator, DEFAULT_LOCALE, deferredTranslator } from "./i18n/translator";
import { noPublicIdentity } from "./identity/publicIdentity";
import { buildKvRegistry, composeKv, type KvRegistry } from "./kv/namespaces";
import { loggingErrorHandler } from "./logger/errorHandler";
import type { Logger } from "./logger/logger";
import { bindRequestContext, createWorkerLogger } from "./logger/worker";
import { type ModerationConfig, resolveModeration } from "./moderation/config";
import { guardModerator } from "./moderation/moderator";
import { type RecordedRouteGroup, recordRouteGroups } from "./openapi/routeGroups";
import { type PresenceDeclaration, presenceSocketPath, presenceTicketPath } from "./presence/declaration";
import { refuseEncryptedKvStores } from "./privacy/encryptedColumns";
import { effectiveProcessing, recordProcessing } from "./processing/composed";
import { effectiveRetention, recordRetention } from "./retention/composed";
import { HEALTH_PATH } from "./worker/health";
import { workerVersion } from "./worker/identity";
import { registeredWorkflowBinding } from "./workflow/bindings";
import { buildWorkflowDispatcher, type WorkflowDispatcher } from "./workflow/dispatch";
import { composeWorkflows } from "./workflow/register";

/** Inputs to {@link createBackend}: the capabilities to assemble, plus the app's own capability. */
export interface CreateBackendOptions<Caps extends readonly Capability[], App extends Capability> {
  /** Library capabilities (core + each `@pithy-sh/*`), composed in order. */
  capabilities: Caps;
  /**
   * The app itself, as a `Capability` — principle 4: the app is just another capability. Its
   * databases, KV namespaces, middleware, routes, and bindings compose with the rest; routes last.
   */
  app?: App;
  /**
   * The base logger bound to `c.var.log`, set **once** here at assembly (the per-request `env`
   * constraint is honored: correlation fields are bound per request, not at module load). Defaults to
   * the CF-native Mode 2 worker logger (`info`, structured records to Workers Logs). Pass a configured
   * one to change the level or attach a tail/Logpush transport.
   */
  logger?: Logger;
  /**
   * Fallback environment name (`dev` | `staging` | `production`) for the log correlation `env` field.
   * The primary signal is the per-request `ENVIRONMENT` var (the convention `@pithy-sh/secrets` and
   * `@pithy-sh/email` already stamp into each deployed Worker); this is only used where that var is
   * absent — e.g. a non-provisioned local run. Falls through to `unknown` when neither is present.
   */
  env?: string;
  /**
   * How long this Worker keeps deleted accounts, the audit trail and each class of personal data — the
   * `retention` block of the Worker's `pithy.config.ts`, which `createEntrypoint(config)` hands through. Parsed and
   * resolved here, at assembly, so a block that does not parse, or keeps a floored audit action under the floor,
   * refuses to deploy. See `retention/policy.ts`.
   */
  retention?: unknown;
  /**
   * The adopter's own processing activities, and the legal bases they state for a capability's — the `processing`
   * block of the Worker's `pithy.config.ts`. Resolved here over what this Worker composes, so a block that does not
   * parse, or overrides an activity nothing declares, refuses to deploy. See `processing/activity.ts`.
   */
  processing?: unknown;
  /**
   * How this Worker checks text one person writes and others see — the `moderation` block of the Worker's
   * `pithy.config.ts`, read through `c.var.moderator`. Absent, the seam checks the blocklist the kit ships. Parsed
   * here, at assembly, so a block that does not parse refuses to deploy. See `moderation/config.ts`.
   */
  moderation?: ModerationConfig;
}

/** The Hono env `createBackend` returns — `db`/`kv`/`workflows` typed precisely from the merged capabilities. */
type BackendEnv<Caps extends readonly Capability[]> = {
  Bindings: Record<string, unknown>;
  Variables: Omit<PithyVars, "db" | "kv" | "workflows" | "lakehouse"> & {
    lakehouse: LakehouseRegistry<MergedLakehouses<Caps>>;
    db: DbRegistry<MergedDatabases<Caps>>;
    kv: KvRegistry<MergedKvNamespaces<Caps>>;
    workflows: WorkflowDispatcher<MergedWorkflowParams<Caps>>;
  };
};

/**
 * Collapse duplicate bindings (same `type:name`) — capability and derived specs overlap. A binding
 * required by **any** source stays required: a derived database/namespace binding (structurally
 * required — the request context builds a handle on it) must not be masked by an author marking the
 * same binding `optional`. So `optional` is the AND of every occurrence.
 */
function dedupeBindings(specs: BindingSpec[]): BindingSpec[] {
  const byKey = new Map<string, BindingSpec>();
  for (const spec of specs) {
    const key = `${spec.type}:${spec.name}`;
    const existing = byKey.get(key);
    if (!existing) byKey.set(key, { ...spec });
    else if (!spec.optional) existing.optional = false;
  }
  return [...byKey.values()];
}

/**
 * The deployed Worker version id, for the log record's `version` correlation field.
 *
 * Delegates to `workerVersion` rather than re-reading the binding: this used to be a private copy here,
 * and a second reader of one binding is how the name and the declaration drift apart. `undefined` rather
 * than `null` because the logger omits an undefined field.
 */
function versionOf(env: Record<string, unknown>): string | undefined {
  return workerVersion(env) ?? undefined;
}

/**
 * The environment name for log correlation, resolved from context: the per-request `ENVIRONMENT` var
 * (the signal `@pithy-sh/secrets`/`@pithy-sh/email` stamp into each deployed Worker), else the explicit
 * `createBackend({ env })` fallback, else `unknown`. No caller effort where `ENVIRONMENT` is present.
 */
function envNameOf(env: Record<string, unknown>, fallback: string | undefined): string {
  return typeof env.ENVIRONMENT === "string" && env.ENVIRONMENT.length > 0 ? env.ENVIRONMENT : (fallback ?? "unknown");
}

/** What `GET /health` answers. */
export const HealthBody = z
  .object({
    status: z.literal("ok").describe("Always `ok`: an answer at all is the liveness signal."),
    version: z
      .string()
      .nullable()
      .describe("The Cloudflare version id of the build answering, or null where the Worker cannot say."),
  })
  .describe("Liveness, and which build is answering.");
export type HealthBody = z.infer<typeof HealthBody>;

/** A capability's presence routes, loaded with the first request that reaches one. */
function presenceRoutes(presence: PresenceDeclaration): CapabilityRoutes {
  return {
    declared: [
      { method: "POST", path: presenceTicketPath(presence.basePath) },
      { method: "GET", path: presenceSocketPath(presence.basePath) },
    ],
    load: async () => {
      const { registerPresenceRoutes } = await import("./presence/http/routes");
      return (app) => registerPresenceRoutes(app, presence);
    },
  };
}

/**
 * Assemble capabilities into a deployable Hono app — a valid Worker `fetch` handler.
 *
 * Serves `GET /health`; merges every capability's `databases` and `kvNamespaces` into registries
 * (tables/stores unioned per group); validates that every required binding is present; composes
 * each capability's middleware; and mounts the capability (then app) routes. On every request
 * `c.var.db` is the typed database registry — one `Kysely` per named database (`c.var.db.app`) —
 * and `c.var.kv` the typed namespace registry — one `TypedKv` per store (`c.var.kv.cms.pages`).
 * `PithyError`s become their declared HTTP status via {@link loggingErrorHandler}, which also writes
 * each fault to the request logger with its `action` and `detail` — the fields the wire body strips.
 *
 * Binding validation runs **once on the first request**, not at module load: in Workers `env` is
 * per-request, so there is no env to check until a request arrives. The result is memoized.
 *
 * The return is typed precisely from the capabilities array — `createBackend({ capabilities }).get(
 * "/x", (c) => c.var.db.app.selectFrom("…"))` gets autocomplete on every registered table.
 */
export function createBackend<
  const Caps extends readonly Capability[],
  const App extends Capability = Capability<Record<never, never>, Record<never, never>>,
>(options: CreateBackendOptions<Caps, App>): Hono<BackendEnv<readonly [...Caps, App]>> {
  // The app is just another capability, composed last so its routes mount after the libraries'.
  const all: Capability[] = options.app ? [...options.capabilities, options.app] : [...options.capabilities];

  // A capability that hands core a function for its routes predates the loader shape: refused by name, so the
  // fix is in the message rather than in a stack trace from the first request.
  for (const cap of all) {
    if (typeof (cap.routes as unknown) === "function") {
      throw new ValidationError({
        message: `Capability "${cap.name}" hands core its routes as a function. Declare them and a loader instead.`,
        action:
          'Set `routes: { declared: [{ method, path }, …], load: async () => (await import("./http/routes")).mount }`. See the capability guide.',
        detail: `capability ${cap.name} routes is a function; Capability.routes is { declared, load }`,
      });
    }
  }

  // Fail fast on a missing peer capability: a capability that reads another's seam (e.g. turnstile
  // reading secrets) must be composed with it, or its requests would only fail one-by-one at runtime.
  const present = new Set(all.map((cap) => cap.name));
  for (const cap of all) {
    for (const dep of cap.dependsOn ?? []) {
      if (!present.has(dep)) {
        throw new ValidationError({
          message: `Capability "${cap.name}" requires the "${dep}" capability, which is not composed.`,
          action: `Add ${dep}() to createBackend's capabilities (run \`${pithyCommandOf("add", { args: [dep], flags: { "--with-prerequisites": true } }, { runtime: true })}\`).`,
        });
      }
    }
  }

  // Startup hooks: each capability may wire across the full composed set (e.g. @pithy-sh/secrets
  // aggregates every capability's secretRegistry into one combined registry). Runs once at assembly,
  // after dependsOn validation so a hook can rely on its peers being present.
  for (const cap of all) cap.compose?.({ capabilities: all });

  // Recorded after the hooks, so a capability found later is one whose own wiring is complete. This is
  // the only way back to a composed seam from a Workflow step, which the runtime constructs with `env`
  // and nothing else — see `capability/composition.ts`.
  recordComposition(all);
  // The retention block, resolved over what this Worker composes and recorded beside it, so a purge, a prune and
  // the inactivity pass read the policy the routes report. A block under the audit floor throws here.
  recordRetention(effectiveRetention(options.retention, all));
  recordProcessing(effectiveProcessing(options.processing, all));

  const databases = composeDatabases(all);
  // A message key outside its capability's domain is refused here, at boot, so a Worker carrying one never
  // starts and its deploy is refused. Only the keys are read; the merge waits for the first message.
  assertMessageDomains(all);
  // The seam's behavior with no i18n capability composed — the baked English, no negotiation, no merge.
  // `@pithy-sh/i18n`'s middleware replaces it per request; nothing else ever does. Every composed
  // capability's English is merged on the first message rendered, once: it is a pure function of the
  // capability set, which cannot change between requests.
  const defaultTranslator = deferredTranslator(DEFAULT_LOCALE, () =>
    bakedTranslator(catalogFor(composeMessages(all), DEFAULT_LOCALE)),
  );
  // The moderator before its guard. The guard is bound per request, so a failure logs with that request.
  const moderation = resolveModeration(options.moderation);
  const namespaces = composeKv(all);
  // An encrypted field in a KV store is refused here, at boot: a KV envelope cannot be found by key version,
  // so it could never be rotated. The refusal names the store, the field and D1.
  refuseEncryptedKvStores(all);
  const workflows = composeWorkflows(all);
  const lakehouses = composeLakehouses(all);

  // Each named database implies its D1 binding; each KV namespace implies its KV binding; each
  // registered job implies its Workflow binding. Derive them so the fail-fast check covers every
  // binding the request context will actually build or dispatch to.
  //
  // A job's `optional` rides through: `@pithy-sh/media` declares its enrichment Workflows optional
  // so an app still boots before `pithy media provision` has deployed the host, and `dedupeBindings`
  // ANDs `optional` across occurrences — deriving these as unconditionally required would override
  // that and break every project that has not provisioned yet.
  const required = dedupeBindings([
    ...all.flatMap((cap) => cap.requiredBindings),
    ...Object.values(databases).map((db) => BindingSpec.parse({ type: "d1", name: db.binding })),
    ...Object.values(namespaces).map((ns) => BindingSpec.parse({ type: "kv", name: ns.binding })),
    ...Object.values(workflows).map((entry) => BindingSpec.parse(registeredWorkflowBinding(entry))),
  ]);

  // Build internally against the loose base env (db/kv are `unknown`, so `c.set` accepts the merged
  // registries); the precise types ride on the return below.
  const app = new Hono<PithyHonoEnv>();
  // The logging handler, not the bare encoder: a fault's `action` names the var or command an operator
  // must fix, and `clientError` strips it on the way to the wire, so the log is the one surface it reaches.
  app.onError(loggingErrorHandler);

  // Set once at assembly (the per-request `env` constraint holds: correlation binds per request below,
  // not here). Defaults to the CF-native Mode 2 logger — structured records to Workers Logs, zero-config.
  const baseLogger = options.logger ?? createWorkerLogger();

  // Every composed capability's `adminRoutes`, folded per path: the surface CORS answers for, and the
  // surface no readiness guard may refuse. One computation, so the two cannot disagree.
  const adminSurface = corsSurface(all);

  // **CORS first — before this Worker's own base middleware and before every capability's.**
  //
  // Hono runs middleware in registration order, so whatever registers first is the only thing that can
  // put a header on a response somebody else short-circuits. Capabilities short-circuit for real
  // reasons: a rate limit, or a readiness guard like `@pithy-sh/vector`'s `provisionGuard`, which
  // throws on every request off the admin surface when the provision record disagrees with config.
  // Register CORS after either and the refusal reaches a browser with no `Access-Control-Allow-Origin`,
  // so the dashboard sees the opaque `fetch` TypeError this exists to remove instead of the reason.
  // Ahead of `validateBindings` for the same reason.
  //
  // It lives here rather than in the capability's `middleware` hook because that hook runs inside the
  // loop below, in the adopter's composition order, and this must not depend on where they listed
  // `controlplane()`. The surface is every composed capability's `adminRoutes` — `corsSurface` reads
  // exactly the shape a `Capability` already has — so nothing outside that table gains a header.
  const controlPlane = all.find(isControlPlaneCapability);
  if (controlPlane) {
    const cors = controlPlane.controlPlaneConfig;
    registerControlPlaneCors(app, adminSurface, allowedOriginSet(cors), cors.corsMaxAgeSeconds);
  }

  let validated = false;
  app.use("*", async (c, next) => {
    const env = c.env as Record<string, unknown>;
    if (!validated) {
      validateBindings(env, required);
      validated = true;
    }
    if (c.get("auth") === undefined) c.set("auth", null);
    // Nothing in force until `@pithy-sh/organization`'s middleware publishes a resolver. Media and storage
    // read it to scope every record, so a Worker with no tenancy answers null rather than throwing.
    if (c.get("actingOrganization") === undefined) c.set("actingOrganization", noActingOrganization);
    // Null means nothing negotiated, which is not the same fact as "the default was chosen" — only
    // `@pithy-sh/i18n` ever sets it, and `c.var.t` works either way.
    if (c.get("locale") === undefined) c.set("locale", null);
    // Zero-config like `log`: a real translator is always present, so no capability null-checks one.
    if (c.get("t") === undefined) c.set("t", defaultTranslator);
    // Its own variable, never folded into `auth`: a management client is not a user of this app, so a
    // control-plane call must not satisfy any capability's `requireAuth()`. Null until the seam's
    // middleware verifies a credential, which is what makes every control-plane route default-denied.
    if (c.get("controlPlane") === undefined) c.set("controlPlane", null);
    // Null unless the `controlplane()` capability's middleware publishes one. Every
    // `requireControlPlane()` gate in the tree denies while it is null, so an admin route in a Worker
    // that never composed the seam is closed rather than unguarded.
    if (c.get("controlPlaneVerifier") === undefined) c.set("controlPlaneVerifier", null);
    // Null unless a capability publishes a gate bound to the origins it resolved. Every
    // `requireSameOrigin()` denies while it is null — a CSRF check whose policy is missing must refuse,
    // not wave the request through.
    if (c.get("sameOrigin") === undefined) c.set("sameOrigin", null);
    if (c.get("emit") === undefined) c.set("emit", noopEmit);
    // Fail closed: with no payments capability composed, nothing is held and every gate denies.
    if (c.get("entitlements") === undefined) c.set("entitlements", noEntitlementProvider);
    if (c.get("log") === undefined) {
      c.set(
        "log",
        bindRequestContext(baseLogger, {
          // The CF ray id correlates a request across Cloudflare's logs; fall back to a uuid off-platform.
          request: c.req.header("cf-ray") ?? crypto.randomUUID(),
          method: c.req.method,
          path: c.req.path,
          env: envNameOf(env, options.env),
          version: versionOf(env),
        }),
      );
    }
    // Zero-config like `t`: a real moderator is always present, so no caller null-checks one.
    if (c.get("moderator") === undefined) {
      c.set("moderator", guardModerator(moderation.moderator, { timeoutMs: moderation.timeoutMs, log: c.var.log }));
    }
    // No handles until `@pithy-sh/auth`'s middleware publishes them, so a reader leaves the field out.
    if (c.get("publicIdentity") === undefined) c.set("publicIdentity", noPublicIdentity);
    if (c.get("db") === undefined) c.set("db", buildDbRegistry(env, databases));
    if (c.get("kv") === undefined) c.set("kv", buildKvRegistry(env, namespaces, c.var.log));
    if (c.get("lakehouse") === undefined) c.set("lakehouse", buildLakehouseRegistry(env, lakehouses));
    if (c.get("workflows") === undefined) c.set("workflows", buildWorkflowDispatcher(env, workflows, c.var.log));

    // Auto access-log: one record per request carrying the response `status` and `elapsed`, resolved
    // from context with no caller effort — the completion of the request-correlation seam.
    const start = Date.now();
    await next();
    c.var.log.info("request", { status: c.res.status, elapsed: Date.now() - start });
  });

  /**
   * `GET {@link HEALTH_PATH}` — liveness, and **which build is answering**.
   *
   * The path is `worker/health.ts`'s, not a literal here. Three other sites need the same string — the
   * CLI's route allowlist, `pithy deploy`'s post-deploy probe, and the bare home screen a no-auth
   * scaffold seeds — and that last one is in somebody else's repository, rendering nothing but this
   * request's answer.
   *
   * The version is what turns `pithy deploy`'s post-deploy check from a liveness probe into an
   * assertion. `status: "ok"` at the declared domain proves *a* Worker is there; it does not prove it is
   * the one just shipped, and the old version answering happily is exactly the failure worth catching —
   * a deploy that landed somewhere else while the declared domain kept serving what was already on it.
   * With the id here, `deploy` compares what it shipped against what replies.
   *
   * **Public, deliberately.** A Cloudflare version id is an opaque UUID carrying no version semantics
   * and no exploitable detail, and most platforms expose a build identifier. The alternative — reporting
   * it only through the authenticated control-plane manifest — is better for privacy and useless for
   * deploy verification, since `deploy` holds no control-plane credential.
   *
   * `null` where the binding is absent, which is honest rather than misleading: a project scaffolded
   * before `version_metadata` was declared reports "I cannot tell you", and `deploy` reports the check
   * as inconclusive instead of failing it.
   */
  const groups: RecordedRouteGroup[] = [];
  const healthStart = app.routes.length;
  app.get(
    HEALTH_PATH,
    describeRoute({
      summary: "Report liveness, and which build is answering.",
      verification: "public",
      responses: { 200: HealthBody },
    }),
    (c) => c.json({ status: "ok", version: workerVersion(c.env) } satisfies HealthBody),
  );
  groups.push({ tag: "core", routes: app.routes.slice(healthStart) });

  for (const cap of all) {
    for (const middleware of cap.middleware ?? []) middleware(app);
  }
  // Readiness guards after every capability's middleware, so the verifier, `emit` and every rate limit
  // are in place, and before any capability's routes, so a terminal handler cannot outrun them. Each is
  // skipped on the admin surface: the control plane answers whatever else is wrong with the Worker,
  // because it is how a management client finds out what that is.
  registerReadinessGuards(
    app,
    adminSurface,
    all.flatMap((cap) => cap.readiness ?? []),
  );
  // Each capability's declared routes are registered here and built on the first request that reaches one
  // (`http/lazyRoutes.ts`). Each capability's routes are noted as it mounts, so the OpenAPI contract can tag
  // every operation with the capability that owns it (`openapi/routeGroups.ts`).
  const host = { composed: app };
  for (const cap of all) {
    // A capability's presence routes are its own, tagged with it, under the base path it declared.
    const lazy = [cap.routes, cap.presence && cap.presence.rooms.length > 0 ? presenceRoutes(cap.presence) : undefined]
      .filter((routes) => routes !== undefined)
      .map((routes) => mountLazy(app, routes, host, rateLimitGate));
    groups.push({
      tag: cap.name,
      routes: [],
      ...(lazy.length > 0
        ? { loaded: async () => (await Promise.all(lazy.map((mount) => mount.routes()))).flat() }
        : {}),
    });
  }
  recordRouteGroups(app, groups);

  return app as unknown as Hono<BackendEnv<readonly [...Caps, App]>>;
}
