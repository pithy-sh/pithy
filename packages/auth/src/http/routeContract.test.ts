// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { noopEmit } from "@pithy-sh/core/src/audit/recorder";
import type { Capability, PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { missingAdminRoutes, undeclaredAdminRoutes } from "@pithy-sh/core/src/controlPlane/discovery/drift";
import { compositionEnvironment } from "@pithy-sh/core/src/env/ambient";
import { pithyErrorHandler } from "@pithy-sh/core/src/error/http";
import { mountRoutes, routeDrift } from "@pithy-sh/core/src/http/lazyRoutes";
import { routeRateLimitBindings } from "@pithy-sh/core/src/http/rateLimitDeclarations";
import { pathParams, uncoveredParamRoutes } from "@pithy-sh/core/src/http/routeContract";
import { noopLogger } from "@pithy-sh/core/src/logger/logger";
import { openApiDocument, undescribedFields, undescribedRoutes } from "@pithy-sh/core/src/openapi/document";
import { Hono } from "hono";
import { afterEach, describe, expect, test, vi } from "vitest";
import { AuthConfig, type AuthWiring, auth, type TurnstileLoginGate } from "../capability";
import { registerDevLoginRoute } from "./devLoginRoute";
import {
  AUTH_CONTROL_PLANE_SCOPES,
  AUTH_DEVICES_READ_SCOPE,
  AUTH_DEVICES_REVOKE_SCOPE,
  AUTH_HANDLES_MODERATE_SCOPE,
  AUTH_SESSIONS_REVOKE_SCOPE,
  AUTH_USERS_DELETE_SCOPE,
  AUTH_USERS_EXPORT_SCOPE,
  AUTH_USERS_LOGOUT_SCOPE,
  AUTH_USERS_READ_SCOPE,
  AUTH_USERS_SUSPEND_SCOPE,
  AUTH_VERIFICATIONS_READ_SCOPE,
  authAdminRoutes,
} from "./guards";
import { createAuthRoutes } from "./routes";

/**
 * The path-param half of the route request contract, and the control-plane half of the verification
 * contract.
 *
 * Query and body are covered by the `no-raw-request-input` Biome plugin — `c.req.query()` and
 * `c.req.json()` are banned, so a handler can only read them through a validator it declared. A path
 * param has no such chokepoint: `c.req.param()` hands one over whether or not a schema exists. The
 * first block is the positive check that replaces the ban.
 *
 * The rest is about the admin surface, and one of its assertions cannot be made by inspecting
 * `app.routes` at all — see "registered before the catch-all" below.
 */

/**
 * The wiring `createAuthRoutes` needs to register: config only. The email and turnstile seams are optional. An
 * attestation block is set so the attestation routes mount, as they do in a project that configures one, and
 * handles are on so the handle routes mount.
 */
function buildWiring(turnstile?: TurnstileLoginGate, basePath = "/auth"): AuthWiring {
  return {
    config: AuthConfig.parse({
      baseURL: "http://localhost",
      basePath,
      trustedOrigins: ["http://localhost"],
      attestation: { environments: { prod: { ios: [{ teamId: "ABCDE12345", bundleId: "com.example.app" }] } } },
      handles: true,
    }),
    resolveGithubUserInfo: undefined,
    enqueueEmail: undefined,
    turnstile,
  };
}

/**
 * The composed route table, mounted the way `createBackend` mounts it.
 *
 * The error handler and the seeded request variables are not decoration: `createBackend` installs
 * `pithyErrorHandler` and seeds `c.var` on every real deployment, so a bare Hono app would answer 500
 * where production answers 403 and would crash where production audits a denial. Turnstile is composed
 * so the gate sees the maximal route surface — the humanity check mounts two extra middleware paths
 * that a turnstile-less project never registers.
 *
 * `controlPlaneVerifier` is null, as it is in a Worker that never composed `controlplane()` — which is
 * exactly the state the seam is meant to deny in, and therefore the one worth testing.
 */
function makeApp(basePath = "/auth") {
  const app = new Hono<PithyHonoEnv>();
  app.onError(pithyErrorHandler);
  app.use("*", async (c, next) => {
    c.set("auth", null);
    c.set("controlPlane", null);
    c.set("controlPlaneVerifier", null);
    c.set("emit", noopEmit);
    c.set("log", noopLogger);
    await next();
  });
  createAuthRoutes(buildWiring({ mode: "visible", token: { field: "cf-turnstile-response" } }, basePath))(app);
  return app;
}

/** Every admin route, as `guards.ts` advertises it — the one list both the routes and the manifest read. */
const ADMIN_ROUTES = authAdminRoutes("/auth", true);

/**
 * Every distinct `METHOD /path` Hono mounted, the `ALL` entries excluded.
 *
 * `ALL` is the turnstile middleware and the Better Auth catch-all: neither is a route with a method a
 * client dispatches, and the catch-all matches every path there is, so including it would make the
 * probe below answer for paths nobody registered.
 */
function mountedRoutes(app: Hono<PithyHonoEnv>): { method: string; path: string }[] {
  const seen = new Map<string, { method: string; path: string }>();
  for (const route of app.routes) {
    if (route.method === "ALL") continue;
    seen.set(`${route.method} ${route.path}`, { method: route.method, path: route.path });
  }
  return [...seen.values()];
}

/**
 * The routes that actually answer `controlplane/not_connected` to a request carrying no credential —
 * the admin surface as the router behaves, not as anything declares it.
 *
 * Read from behavior on purpose. A set computed from `authAdminRoutes` could not observe a route
 * mounted with `requireControlPlane` and never declared, which is the whole failure this exists for,
 * and a path-prefix filter would miss one mounted outside `/auth/admin/`. Sending the request is the
 * only question that cannot be answered by the declaration under test.
 */
async function gatedRoutes(): Promise<string[]> {
  const found: string[] = [];
  for (const route of mountedRoutes(makeApp())) {
    const response = await makeApp().request(route.path.replace(":userId", "u-1"), {
      method: route.method,
      ...(route.method === "POST" ? { body: "{}", headers: { "content-type": "application/json" } } : {}),
    });
    if (response.status !== 403) continue;
    const body = (await response.json()) as { error?: { code?: string } };
    if (body.error?.code === "controlplane/not_connected") found.push(`${route.method} ${route.path}`);
  }
  return found.sort();
}

describe("route contract: every path param is validated", () => {
  test("the param-bearing routes are the admin ones that name a user, and nothing else", () => {
    const app = makeApp();
    expect(app.routes.length).toBeGreaterThan(0);

    // Auth was a zero-param capability until the control-plane admin surface landed; the previous
    // revision of this file pinned the empty set on purpose, so that adding a `:segment` would point
    // its author at the contract. This is that list, updated rather than worked around.
    const paramPaths = [...new Set(app.routes.filter((r) => pathParams(r.path).length > 0).map((r) => r.path))].sort();
    expect(
      paramPaths,
      `Auth grew a path-param route. Give it a validate("param", …) schema in src/http/schemas.ts, then add its path here.`,
    ).toEqual([
      "/auth/admin/users/:userId",
      "/auth/admin/users/:userId/devices/revoke",
      "/auth/admin/users/:userId/export",
      "/auth/admin/users/:userId/handle/reset",
      "/auth/admin/users/:userId/reinstate",
      "/auth/admin/users/:userId/restore",
      "/auth/admin/users/:userId/sessions/revoke",
      "/auth/admin/users/:userId/suspend",
    ]);
  });

  test("no auth route reads a path param it never declared a schema for", async () => {
    const uncovered = await uncoveredParamRoutes(makeApp() as unknown as Hono<never>);
    expect(
      uncovered,
      `These routes declare path params but register no validate("param", …):\n${uncovered
        .map((r) => `  ${r.method} ${r.path} — :${r.params.join(", :")}`)
        .join("\n")}\nAdd a param schema in src/http/schemas.ts and declare it on the route line.`,
    ).toEqual([]);
  });
});

describe("the control-plane admin surface", () => {
  test("every admin route actually runs its gate, with no credential at all", async () => {
    // The real gate, and the one a middleware count could never be. `requireControlPlane` must answer
    // 403 `controlplane/not_connected`, which only happens if the guard genuinely ran. A route that
    // lost its guard would fall through to the handler and fail differently — or worse, succeed.
    for (const route of ADMIN_ROUTES) {
      const response = await makeApp().request(route.path.replace(":userId", "u-1"), {
        method: route.method,
        ...(route.method === "POST" ? { body: "{}", headers: { "content-type": "application/json" } } : {}),
      });
      expect(response.status, `${route.method} ${route.path}`).toBe(403);
      const body = (await response.json()) as { error?: { code?: string } };
      expect(body.error?.code, `${route.method} ${route.path}`).toBe("controlplane/not_connected");
    }
  });

  test("the admin routes are registered BEFORE the Better Auth catch-all", async () => {
    // The assertion `app.routes` cannot make, and the reason this is a request test.
    //
    // `createAuthRoutes` ends with `app.all(`${base}/*`, handleBetterAuth)`, and `handleBetterAuth`
    // returns a Response, which ends the chain. An admin route registered after that line would still
    // be *mounted* — it would appear in `app.routes`, it would satisfy `missingAdminRoutes`, and it
    // would never run. Every management call would instead reach Better Auth, which knows no such
    // endpoint and, on this wiring (no email seam composed), fails building its instance: a 500 with
    // `core/internal`, not a 403 from a gate.
    //
    // So the 403 above is itself the ordering proof; this pins the discriminator explicitly, because
    // the failure it guards against is invisible to every other kind of check in this file.
    const response = await makeApp().request("/auth/admin/users");
    expect(response.status).toBe(403);
    const body = (await response.json()) as { error?: { code?: string } };
    expect(body.error?.code).not.toBe("core/internal");

    // And the catch-all really is there, taking everything else — so the ordering above is a genuine
    // race that was won rather than an absence of a catch-all.
    const better = await makeApp().request("/auth/sign-in/anything");
    expect(better.status).toBe(500);
    expect(((await better.json()) as { error?: { code?: string } }).error?.code).toBe("core/internal");
  });

  test("the guard runs BEFORE the validator, so a malformed body still gets 403 and not 400", async () => {
    // A validator ahead of the gate turns a 403 into a 400 and tells an unverified caller which requests
    // were well-formed. On an identity surface that is a live oracle for the adopter's user model, so
    // the ordering is asserted rather than trusted to the order somebody typed the arguments in.
    for (const route of ADMIN_ROUTES.filter((entry) => entry.method === "POST" || entry.method === "DELETE")) {
      const response = await makeApp().request(route.path.replace(":userId", "u-1"), {
        method: route.method,
        body: JSON.stringify({ nonsense: true, sessionId: 42, deviceId: null }),
        headers: { "content-type": "application/json" },
      });
      expect(response.status, `${route.method} ${route.path}`).toBe(403);
    }
  });

  test("and before the query validator too", async () => {
    // Same oracle, the other input surface: an out-of-range `limit` must not be reported to a caller who
    // has not proved anything.
    const response = await makeApp().request("/auth/admin/users?limit=99999");
    expect(response.status).toBe(403);
    // And an export or a search with no body, which a verified caller is refused with a 400.
    expect((await makeApp().request("/auth/admin/users/u-1/export", { method: "POST" })).status).toBe(403);
    expect((await makeApp().request("/auth/admin/users/search", { method: "POST" })).status).toBe(403);
  });

  test("delete and restore are advertised under auth:users:delete, export under auth:users:export", () => {
    const of = (scope: string) =>
      ADMIN_ROUTES.filter((route) => route.scope === scope)
        .map((route) => `${route.method} ${route.path}`)
        .sort();
    expect(of(AUTH_USERS_DELETE_SCOPE)).toEqual([
      "DELETE /auth/admin/users/:userId",
      "POST /auth/admin/users/:userId/restore",
    ]);
    expect(of(AUTH_USERS_EXPORT_SCOPE)).toEqual(["POST /auth/admin/users/:userId/export"]);
  });

  test("suspend and reinstate are advertised under auth:users:suspend, and nothing else is", () => {
    // One grant ends an account's access and gives it back. Reading the user confers neither.
    const lifecycle = ADMIN_ROUTES.filter((route) => route.scope === AUTH_USERS_SUSPEND_SCOPE);
    expect(lifecycle.map((route) => `${route.method} ${route.path}`).sort()).toEqual([
      "POST /auth/admin/users/:userId/reinstate",
      "POST /auth/admin/users/:userId/suspend",
    ]);
  });

  test("each advertised route names a scope this capability defines", () => {
    for (const route of ADMIN_ROUTES) {
      expect(AUTH_CONTROL_PLANE_SCOPES, route.path).toContain(route.scope);
    }
  });

  test("read, revoke, and sign-out-everywhere are separate scopes", () => {
    // One `auth:admin` flag would mean a credential issued to look a customer up could also sign the
    // entire user base out — and, the other way round, an incident-response credential that kills a
    // stolen session would carry every customer's email address with it. `scopeCovers` matches exactly,
    // with no prefix rule, so these five confer nothing about each other.
    expect(
      new Set([
        AUTH_USERS_READ_SCOPE,
        AUTH_DEVICES_READ_SCOPE,
        AUTH_SESSIONS_REVOKE_SCOPE,
        AUTH_USERS_LOGOUT_SCOPE,
        AUTH_DEVICES_REVOKE_SCOPE,
        AUTH_USERS_SUSPEND_SCOPE,
        AUTH_USERS_DELETE_SCOPE,
        AUTH_USERS_EXPORT_SCOPE,
        AUTH_VERIFICATIONS_READ_SCOPE,
        AUTH_HANDLES_MODERATE_SCOPE,
      ]).size,
    ).toBe(10);
    expect(AUTH_CONTROL_PLANE_SCOPES).toHaveLength(10);
  });

  test("resetting and unblocking a handle are one grant, finding and listing are the user read", () => {
    const of = (scope: string) =>
      ADMIN_ROUTES.filter((route) => route.scope === scope && route.path.includes("handle")).map(
        (route) => `${route.method} ${route.path}`,
      );
    expect(AUTH_HANDLES_MODERATE_SCOPE).toBe("auth:handles:moderate");
    expect(of(AUTH_HANDLES_MODERATE_SCOPE)).toEqual([
      "POST /auth/admin/handles/unblock",
      "POST /auth/admin/users/:userId/handle/reset",
    ]);
    expect(of(AUTH_USERS_READ_SCOPE)).toEqual(["POST /auth/admin/handles/lookup", "GET /auth/admin/handles/blocks"]);
    expect(authAdminRoutes("/auth").filter((route) => route.path.includes("handle"))).toEqual([]);
  });

  test("the verification ledger is its own read, and reading a user confers none of it (#829)", () => {
    // The fleet's deliverability, not one person: a pane that looks people up holds none of it by holding
    // `auth:users:read`, and a deliverability pane holds nothing about who anybody is.
    expect(AUTH_VERIFICATIONS_READ_SCOPE).toBe("auth:verifications:read");
    expect(AUTH_CONTROL_PLANE_SCOPES).toContain(AUTH_VERIFICATIONS_READ_SCOPE);
    const routes = authAdminRoutes("/auth").filter((route) => route.scope === AUTH_VERIFICATIONS_READ_SCOPE);
    expect(routes.map((route) => `${route.method} ${route.path}`)).toEqual(["GET /auth/admin/verifications"]);
  });

  test("reading a user, ending their access and erasing them are three different grants (#620)", () => {
    // The lifecycle's three, each its own blast radius: `export` hands over everything the kit holds about
    // one person, `suspend` takes their access away and gives it back, and `delete` starts the clock on
    // erasing them. A support tool that looks people up holds none of them by holding `auth:users:read`.
    expect(AUTH_USERS_SUSPEND_SCOPE).toBe("auth:users:suspend");
    expect(AUTH_USERS_DELETE_SCOPE).toBe("auth:users:delete");
    expect(AUTH_USERS_EXPORT_SCOPE).toBe("auth:users:export");
    for (const scope of [AUTH_USERS_SUSPEND_SCOPE, AUTH_USERS_DELETE_SCOPE, AUTH_USERS_EXPORT_SCOPE]) {
      expect(AUTH_CONTROL_PLANE_SCOPES).toContain(scope);
      expect(scope).not.toBe(AUTH_USERS_READ_SCOPE);
    }
  });

  test("nothing on this surface is named for impersonation", () => {
    // Excluded on purpose: signing in as a user produces a credential indistinguishable from
    // their own, so every action taken with it reads in the trail as theirs. It gets its own design and
    // its own security review, not a scope quietly added to this list.
    for (const scope of AUTH_CONTROL_PLANE_SCOPES) {
      expect(scope).not.toMatch(/impersonat|sudo|assume|masquerade/);
    }
    for (const route of ADMIN_ROUTES) {
      expect(route.path).not.toMatch(/impersonat|sudo|assume|masquerade/);
    }
  });

  test("no admin route is a user-facing one and no user-facing route is an admin one", () => {
    // The two surfaces share a `basePath`, so this is the check that they do not share a route: a
    // `requireAuth()` route appearing in the manifest would tell a management client to call something
    // its credential can never open, and an admin route reachable with a user's bearer token would be
    // the escalation `controlPlaneIsolation.workers.test.ts` exists to forbid.
    const advertised = new Set(ADMIN_ROUTES.map((route) => route.path));
    for (const path of ["/auth/devices", "/auth/devices/revoke", "/auth/token/rotate", "/auth/account"]) {
      expect(advertised.has(path), path).toBe(false);
    }
    for (const route of ADMIN_ROUTES) {
      expect(route.path.startsWith("/auth/admin/"), route.path).toBe(true);
    }
  });
});

describe("the advertised admin surface matches what is mounted", () => {
  const capability = auth({ baseURL: "http://localhost" }) as unknown as Capability;

  test("every advertised admin route is actually mounted", async () => {
    const app = new Hono<PithyHonoEnv>();
    await mountRoutes(capability.routes, app);
    const drift = missingAdminRoutes(app as unknown as Hono<never>, [capability]);
    expect(
      drift,
      "The control-plane manifest advertises routes that no router mounts. A management client composes its calls from that manifest, so a drifted entry is a 404 nobody can diagnose.",
    ).toEqual([]);

    // And the CORS surface derives from `adminRoutes` too. A guarded route nobody declared
    // gets no preflight, so no browser reaches it — while this suite stays green.
    expect(
      undeclaredAdminRoutes(app as unknown as Hono<never>, [capability]),
      "A route wears requireControlPlane() but authAdminRoutes does not declare it. It gets no manifest entry and no CORS preflight.",
    ).toEqual([]);
  });

  test("and nothing is mounted behind the control-plane gate that the manifest does not declare", async () => {
    // The other direction, which five capabilities assert and auth did not. `missingAdminRoutes` above
    // only asks whether a declaration has a route; a route added with `requireControlPlane(...)` and no
    // entry in `authAdminRoutes` is invisible to it, so a management surface can grow without ever
    // appearing in the manifest a client dispatches from — and without appearing in a review of the
    // manifest either, because the manifest is where it is missing.
    //
    // Method and path together. An extra method on a declared path is an undeclared route.
    expect(await gatedRoutes()).toEqual(ADMIN_ROUTES.map((route) => `${route.method} ${route.path}`).sort());
  });

  test("the probe reads the whole mounted surface, not a slice of it", () => {
    // Anti-vacuity for the check above, exact rather than a floor: thirty-five routes carry a method — the seventeen
    // admin ones and the eighteen a person or an app calls. A thirty-sixth is either a new admin route, which the
    // check above then demands a declaration for, or a new user route, which is a deliberate edit here.
    expect(
      mountedRoutes(makeApp())
        .map((route) => `${route.method} ${route.path}`)
        .sort(),
    ).toEqual([
      // The signed-in person deleting their own account. The one route a suspended account reaches.
      "DELETE /auth/account",
      "DELETE /auth/admin/users/:userId",
      "GET /auth/admin/devices",
      "GET /auth/admin/handles/blocks",
      "GET /auth/admin/users",
      "GET /auth/admin/users/:userId",
      "GET /auth/admin/verifications",
      "GET /auth/devices",
      // The caller's own public handle, under `handles` only.
      "GET /auth/handle",
      // Better Auth's email sign-in endpoints, mounted ahead of the catch-all so the contract names each method
      // composed. Both methods are on here.
      "GET /auth/magic-link/verify",
      // The caller's own stored picture. No id in the path — `routes.ts`'s `serveMyImage` says why.
      "GET /auth/profile/image",
      // The address a native app opens in the system browser to start a redirect sign-in there.
      "GET /auth/sign-in/social/start",
      "POST /auth/admin/handles/lookup",
      "POST /auth/admin/handles/unblock",
      "POST /auth/admin/sessions/revoke",
      "POST /auth/admin/users/:userId/devices/revoke",
      "POST /auth/admin/users/:userId/export",
      "POST /auth/admin/users/:userId/handle/reset",
      "POST /auth/admin/users/:userId/reinstate",
      "POST /auth/admin/users/:userId/restore",
      "POST /auth/admin/users/:userId/sessions/revoke",
      "POST /auth/admin/users/:userId/suspend",
      "POST /auth/admin/users/search",
      // A native app's attestation: a single-use challenge, and the one-time registration of an App Attest key.
      // Public, and mounted only where an environment has an attestation block.
      "POST /auth/attestation/challenge",
      "POST /auth/attestation/ios/keys",
      "POST /auth/devices/revoke",
      "POST /auth/email-otp/send-verification-otp",
      // A native app trading the one-time code a redirect sign-in left on its deep link. Public: the code is the credential.
      "POST /auth/handles/lookup",
      "POST /auth/handoff",
      // Better Auth's own endpoint, mounted explicitly ahead of the catch-all so the link-freshness gate
      // can sit in front of it. It takes no kit validator for the catch-all's own reason: the body is
      // Better Auth's, and reading it here would consume the stream `handleBetterAuth` forwards.
      "POST /auth/link-social",
      "POST /auth/sign-in/email-otp",
      "POST /auth/sign-in/magic-link",
      "POST /auth/token/rotate",
      // Better Auth's own, mounted ahead of the catch-all for the same reason `link-social` is: its own
      // guard reads `session.createdAt`, which a rotation resets. See `http/providerFreshness.ts`.
      "POST /auth/unlink-account",
      "PUT /auth/handle",
    ]);
  });

  test("the advertised paths follow a moved basePath", () => {
    // An adopter who mounts auth at `/identity` must get a manifest naming `/identity/admin/users`, or a
    // client composing its calls from it 404s against exactly the adopters who customized anything.
    const moved = auth({ baseURL: "http://localhost", basePath: "/identity" }) as unknown as Capability;
    expect(moved.adminRoutes ?? []).not.toHaveLength(0);
    for (const route of moved.adminRoutes ?? []) {
      expect(route.path.startsWith("/identity/admin/")).toBe(true);
    }
  });

  test("and the routes move with them, so the manifest still describes the router", async () => {
    const app = makeApp("/identity");
    const response = await app.request("/identity/admin/users");
    expect(response.status).toBe(403);
    // The default mount is genuinely gone, rather than both being registered.
    expect((await makeApp("/identity").request("/auth/admin/users")).status).toBe(404);
  });
});

describe("route contract: every route is described for the OpenAPI contract", () => {
  /**
   * The dev-login route mounts only in a `dev` composition outside CI, so the app above never has it. It
   * is composed here on its own, in exactly that environment, so the contract covers it too.
   */
  function devLoginApp() {
    const app = new Hono<PithyHonoEnv>();
    registerDevLoginRoute(buildWiring(), { ENVIRONMENT: "dev" })(app);
    return app;
  }
  const groups = () => [
    { tag: "auth", routes: makeApp().routes },
    { tag: "auth", routes: devLoginApp().routes },
  ];

  test("the dev-login app really mounts its route, so describing it is not vacuous", () => {
    expect(devLoginApp().routes.length).toBeGreaterThan(0);
  });

  test("every route declares describeRoute", () => {
    expect(undescribedRoutes(groups())).toEqual([]);
  });

  test("every field and parameter in the contract carries a description", () => {
    const document = openApiDocument({ title: "auth", version: "0" }, groups());
    expect(Object.keys(document.paths).length).toBeGreaterThan(0);
    expect(undescribedFields(document)).toEqual([]);
  });

  test("the native sign-in start answers a redirect and names every query field it takes", () => {
    const document = openApiDocument({ title: "auth", version: "0" }, groups()) as unknown as {
      paths: Record<string, { get?: { responses?: Record<string, unknown>; parameters?: { name: string }[] } }>;
    };
    const start = document.paths["/auth/sign-in/social/start"]?.get;
    expect(Object.keys(start?.responses ?? {})).toContain("302");
    expect((start?.parameters ?? []).map((parameter) => parameter.name).sort()).toEqual([
      "callbackURL",
      "errorCallbackURL",
      "provider",
    ]);
  });
});

describe("route contract: the email sign-in routes follow the methods composed", () => {
  const MAGIC_LINK = ["/auth/sign-in/magic-link", "/auth/magic-link/verify"];
  const OTP = ["/auth/email-otp/send-verification-otp", "/auth/sign-in/email-otp"];

  /** The paths the OpenAPI document names for one `auth()`, composed the way `createBackend` mounts it. */
  async function documentedPaths(capability: Capability): Promise<string[]> {
    const app = new Hono<PithyHonoEnv>();
    await mountRoutes(capability.routes, app);
    const paths = Object.keys(
      openApiDocument({ title: "auth", version: "0" }, [{ tag: "auth", routes: app.routes }]).paths,
    );
    // The declared table core registers at startup follows the same methods, or a request never reaches a route.
    const declared = new Set((capability.routes?.declared ?? []).map((route) => route.path));
    for (const path of [...MAGIC_LINK, ...OTP]) expect(declared.has(path)).toBe(paths.includes(path));
    return paths;
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("without methods, every email sign-in route is in the document", async () => {
    const paths = await documentedPaths(auth({ baseURL: "http://localhost" }));
    for (const path of [...MAGIC_LINK, ...OTP]) expect(paths).toContain(path);
  });

  test("magicLink: false drops the magic-link routes and keeps OTP's", async () => {
    const paths = await documentedPaths(auth({ baseURL: "http://localhost", methods: { magicLink: false } }));
    for (const path of MAGIC_LINK) expect(paths).not.toContain(path);
    for (const path of OTP) expect(paths).toContain(path);
  });

  test("emailOtp: false drops the OTP routes and keeps the magic link's", async () => {
    const paths = await documentedPaths(auth({ baseURL: "http://localhost", methods: { emailOtp: false } }));
    for (const path of OTP) expect(paths).not.toContain(path);
    for (const path of MAGIC_LINK) expect(paths).toContain(path);
  });

  /** A config that offers email in `dev` only, as an adopter writes it in `pithy.config.ts`. */
  function devOnlyEmail(): Capability {
    const dev = compositionEnvironment() === "dev";
    return auth({ baseURL: "http://localhost", methods: { magicLink: dev, emailOtp: dev } });
  }

  test("a config branching on compositionEnvironment() composes email in dev", async () => {
    vi.stubEnv("ENVIRONMENT", "dev");
    const capability = devOnlyEmail();
    expect((capability as ReturnType<typeof auth>).authConfig.methods).toEqual({
      magicLink: true,
      emailOtp: true,
      guest: false,
    });
    const paths = await documentedPaths(capability);
    for (const path of [...MAGIC_LINK, ...OTP]) expect(paths).toContain(path);
  });

  test("and not in prod", async () => {
    vi.stubEnv("ENVIRONMENT", "prod");
    const capability = devOnlyEmail();
    expect((capability as ReturnType<typeof auth>).authConfig.methods).toEqual({
      magicLink: false,
      emailOtp: false,
      guest: false,
    });
    const paths = await documentedPaths(capability);
    for (const path of [...MAGIC_LINK, ...OTP]) expect(paths).not.toContain(path);
  });
});

describe("route contract: the guest routes follow methods.guest", () => {
  const SIGN_IN = "POST /auth/sign-in/anonymous";
  const EMAIL = ["POST /auth/guest/email/request", "POST /auth/guest/email/confirm"];

  test.each([
    ["off", { guest: false }, []],
    ["on", { guest: true }, [SIGN_IN, ...EMAIL]],
    ["on with no code sign-in", { guest: true, emailOtp: false }, [SIGN_IN]],
  ] as const)("with guests %s, the declared table and the loaded module agree", async (_name, methods, expected) => {
    const capability = auth({ baseURL: "http://localhost", methods });
    if (!capability.routes) throw new Error("auth declares routes");
    expect(await routeDrift(capability.routes)).toEqual({ undeclared: [], unmounted: [] });
    const declared = capability.routes.declared.map((route) => `${route.method} ${route.path}`);
    for (const route of [SIGN_IN, ...EMAIL]) {
      expect(declared.includes(route), route).toBe((expected as readonly string[]).includes(route));
    }
    const app = new Hono<PithyHonoEnv>();
    await mountRoutes(capability.routes, app);
    const groups = [{ tag: "auth", routes: app.routes }];
    expect(undescribedRoutes(groups)).toEqual([]);
    expect(undescribedFields(openApiDocument({ title: "auth", version: "0" }, groups))).toEqual([]);
  });
});

describe("route contract: the handle routes follow handles", () => {
  const HANDLE_ROUTES = [
    "GET /auth/handle",
    "PUT /auth/handle",
    "POST /auth/handles/lookup",
    "POST /auth/admin/handles/lookup",
    "GET /auth/admin/handles/blocks",
    "POST /auth/admin/handles/unblock",
    "POST /auth/admin/users/:userId/handle/reset",
  ];

  test.each([
    ["off", false],
    ["on", true],
  ] as const)("with handles %s, the declared table and the lazily loaded module agree", async (_name, handles) => {
    const capability = auth({ baseURL: "http://localhost", handles });
    if (!capability.routes) throw new Error("auth declares routes");
    expect(await routeDrift(capability.routes)).toEqual({ undeclared: [], unmounted: [] });
    const declared = capability.routes.declared.map((route) => `${route.method} ${route.path}`);
    for (const route of HANDLE_ROUTES) expect(declared.includes(route)).toBe(handles);
  });

  test("the public lookup declares its own rate limit, per client address", async () => {
    const capability = auth({ baseURL: "http://localhost", handles: true });
    const app = new Hono<PithyHonoEnv>();
    await mountRoutes(capability.routes, app);
    const document = openApiDocument({ title: "auth", version: "0" }, [{ tag: "auth", routes: app.routes }]);
    const operation = (document.paths["/auth/handles/lookup"] as Record<string, unknown> | undefined)?.post;
    expect(operation).toBeDefined();
    expect(routeRateLimitBindings([{ tag: "auth", routes: app.routes }])).toEqual([
      { name: "ROUTE_RATE_LIMIT_30_PER_60S", limit: 30, period: 60 },
    ]);
  });
});
