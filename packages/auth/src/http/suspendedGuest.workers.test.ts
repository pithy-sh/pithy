// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { CONTROLPLANE_MIGRATION_ORDER, controlplane } from "@pithy-sh/core/src/controlPlane/capability";
import { ControlPlaneConnection, type Ed25519PublicJwk } from "@pithy-sh/core/src/controlPlane/data/connection";
import { CONTROL_PLANE_CONNECTIONS_TABLE, controlPlaneDatabase } from "@pithy-sh/core/src/controlPlane/data/tables";
import { controlplane_0001_init } from "@pithy-sh/core/src/controlPlane/migrations/0001_init";
import { controlplane_0002_management_origin } from "@pithy-sh/core/src/controlPlane/migrations/0002_management_origin";
import { controlplane_0003_connection_principal } from "@pithy-sh/core/src/controlPlane/migrations/0003_connection_principal";
import type { ControlPlaneScope } from "@pithy-sh/core/src/controlPlane/scope/scope";
import { exportPublicJwk, mintControlPlaneToken } from "@pithy-sh/core/src/controlPlane/token/mint";
import { CONTROL_PLANE_HEADER } from "@pithy-sh/core/src/controlPlane/wire";
import { createBackend } from "@pithy-sh/core/src/createBackend";
import { UnauthorizedError } from "@pithy-sh/core/src/error/pithyError";
import { routesOf } from "@pithy-sh/core/src/http/lazyRoutes";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import { EMAIL_MIGRATION_ORDER, email } from "@pithy-sh/email/src/capability";
import { emailSigningRegistry } from "@pithy-sh/email/src/crypto/signingKey";
import { email_0001_init } from "@pithy-sh/email/src/migrations/0001_init";
import { email_0001_suppressions } from "@pithy-sh/email/src/migrations/0001_suppressions";
import { secrets } from "@pithy-sh/secrets/src/capability";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { type SecretFixture, seedSecrets } from "@pithy-sh/secrets/src/test-utils/secretFixtures";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { auth } from "../capability";
import { authSecretsRegistry } from "../instance/secrets";
import type { UserLifecycleHookEvent, UserLifecycleHooks } from "../lifecycle/hooks";
import { AUTH_MIGRATION_ORDER } from "../migrations/0001_init";
import { authMigrations } from "../migrations/set";
import { AUTH_USERS_LOGOUT_SCOPE, AUTH_USERS_SUSPEND_SCOPE } from "./guards";

/**
 * A guest suspended by an operator keeps its session, refused everywhere, and comes back with it.
 *
 * Every suspension here goes through `POST /auth/admin/users/:userId/suspend` with a signed control-plane token, on a
 * real `createBackend` and a real D1. Time is moved with the clock and never by writing a column. The lifetime is
 * configured away from its default, so an expiry that ignored the configuration shows.
 */

const ORIGIN = "http://localhost";
const ENVIRONMENT = "dev";
const CONNECTION_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3399";
const ISSUER = "https://app.pithy.sh";
const KEY_ID = "cpk_admin_1";
const SUBJECT = "ops@dashboard.test";
const DAY = 86_400_000;
/** The session lifetime this Worker is configured with, in seconds: not the default, so a hard-coded one shows. */
const LIFETIME = 3 * 86_400;
const LIFETIME_MS = LIFETIME * 1000;

const REGISTRY = { ...authSecretsRegistry, ...emailSigningRegistry };
const SECRETS: SecretFixture<typeof REGISTRY> = {
  "auth-session-secret": "test-secret-please-rotate-0000000000",
  "auth-google-credentials": { clientId: "g", clientSecret: "g" },
  "auth-apple-credentials": { clientId: "a", clientSecret: "a" },
  "auth-facebook-credentials": { clientId: "f", clientSecret: "f" },
  "auth-github-credentials": { clientId: "h", clientSecret: "h" },
  "email-link-signing-key": "dev-link-signing-key",
};

const AUTH_TABLES = [
  "pithy_auth_accounts",
  "pithy_auth_app_attest_keys",
  "pithy_auth_attestation_challenges",
  "pithy_auth_devices",
  "pithy_auth_handles",
  "pithy_auth_handle_holds",
  "pithy_auth_handle_blocks",
  "pithy_auth_jwks",
  "pithy_auth_rate_limit",
  "pithy_auth_rotated_tokens",
  "pithy_auth_user_lifecycle",
  "pithy_auth_verification_outcomes",
  "pithy_auth_sessions",
  "pithy_auth_users",
  "pithy_auth_verifications",
  "pithy_email_jobs",
  "pithy_email_events",
  "pithy_email_suppressions",
];

let signingKey: CryptoKey;
let emitted: AuditEventInput[] = [];
let revokedSessions: { id: string; userId: string }[] = [];
let fired: { hook: keyof UserLifecycleHooks; event: UserLifecycleHookEvent }[] = [];

function memoryKv() {
  const entries = new Map<string, string>();
  return {
    get: async (name: string) => entries.get(name) ?? null,
    put: async (name: string, value: string) => void entries.set(name, value),
  };
}

function workerEnv(): Record<string, unknown> {
  return {
    ...(env as unknown as Record<string, unknown>),
    ENVIRONMENT,
    EMAIL_SUPPRESSIONS: env.DB,
    EMAIL_SENDER: {},
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ROUTE_RATE_LIMIT_30_PER_60S: { limit: async () => ({ success: true }) },
    CONTROL_PLANE: memoryKv(),
  };
}

const captureCapability = defineCapability({
  name: "capture",
  requiredBindings: [],
  middleware: [
    (app) => {
      app.use("*", async (c, next) => {
        c.set("emit", async (event: AuditEventInput) => void emitted.push(event));
        await next();
      });
    },
  ],
  // The guard every other capability carries: its own copy, which knows nothing of this one's verdict.
  routes: routesOf((app) => {
    app.get("/elsewhere", async (c) => {
      if (!c.var.auth) throw new UnauthorizedError({ message: "Authentication required." });
      return c.json({ userId: c.var.auth.userId });
    });
  }),
});

const hook =
  (name: keyof UserLifecycleHooks) =>
  (event: UserLifecycleHookEvent): void =>
    void fired.push({ hook: name, event });

function buildApp() {
  return createBackend({
    capabilities: [
      secrets({ registry: authSecretsRegistry }),
      email({ fromAddress: "no@reply.test", fromName: "Test", baseUrl: ORIGIN }),
      auth({
        baseURL: ORIGIN,
        basePath: "/auth",
        trustedOrigins: [ORIGIN],
        methods: { guest: true },
        handles: true,
        sessionExpiresIn: LIFETIME,
        onSessionRevoked: async (session) => {
          revokedSessions.push(session);
        },
        onUserSuspended: hook("onUserSuspended"),
        onUserReinstated: hook("onUserReinstated"),
      }),
      controlplane(),
    ],
    app: captureCapability,
  });
}

async function registerConnection(publicKey: Ed25519PublicJwk, scopes: readonly ControlPlaneScope[]): Promise<void> {
  const now = new Date();
  await controlPlaneDatabase(env.DB)
    .insertInto(CONTROL_PLANE_CONNECTIONS_TABLE)
    .values(
      ControlPlaneConnection.encode({
        id: CONNECTION_ID,
        environment: ENVIRONMENT,
        issuer: ISSUER,
        workerUrl: "https://worker.example.test",
        basePath: "/control-plane",
        managementOrigin: null,
        authorizedBy: "ada@example.com",
        actorKind: "dashboard",
        purpose: "The hosted dashboard.",
        scopes: [...scopes],
        keys: [
          {
            keyId: KEY_ID,
            publicKey,
            validFrom: new Date(now.getTime() - 60_000),
            validUntil: null,
            revokedAt: null,
          },
        ],
        createdAt: now,
        updatedAt: now,
      }),
    )
    .execute();
}

async function grant(scopes: readonly ControlPlaneScope[]): Promise<void> {
  await env.DB.prepare("delete from pithy_controlplane_connections").run();
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  signingKey = pair.privateKey;
  await registerConnection(await exportPublicJwk(pair.publicKey), scopes);
}

/** One management call, carrying a freshly minted, body-bound control-plane token. */
async function call(path: string, body: unknown, scope: ControlPlaneScope = AUTH_USERS_SUSPEND_SCOPE) {
  const payload = JSON.stringify(body);
  const token = await mintControlPlaneToken({
    privateKey: signingKey,
    keyId: KEY_ID,
    issuer: ISSUER,
    connectionId: CONNECTION_ID,
    subject: SUBJECT,
    scope,
    body: new TextEncoder().encode(payload),
  });
  return buildApp().request(
    path,
    {
      method: "POST",
      headers: { "content-type": "application/json", [CONTROL_PLANE_HEADER]: token, "cf-ray": "ray-1" },
      body: payload,
    },
    workerEnv(),
  );
}

const suspend = (userId: string, body: unknown, scope?: ControlPlaneScope) =>
  call(`/auth/admin/users/${userId}/suspend`, body, scope);
const reinstate = (userId: string, body: unknown, scope?: ControlPlaneScope) =>
  call(`/auth/admin/users/${userId}/reinstate`, body, scope);

/** The newest code mailed to an address. */
async function codeFor(address: string): Promise<string> {
  const row = await env.DB.prepare(
    "select payload from pithy_email_jobs where to_address = ? and template = 'otp' order by rowid desc limit 1",
  )
    .bind(address)
    .first<{ payload: string }>();
  if (!row) throw new Error("no code was mailed");
  return (JSON.parse(row.payload) as { code: string }).code;
}

/** Ask for a one-time code and post it back, the way a reader signs in. */
async function signInWithOtp(address: string): Promise<Response> {
  const headers = { "content-type": "application/json", origin: ORIGIN };
  const sent = await buildApp().request(
    "/auth/email-otp/send-verification-otp",
    { method: "POST", headers, body: JSON.stringify({ email: address, type: "sign-in" }) },
    workerEnv(),
  );
  expect(sent.status).toBe(200);
  const code = await codeFor(address);
  return buildApp().request(
    "/auth/sign-in/email-otp",
    { method: "POST", headers, body: JSON.stringify({ email: address, otp: code }) },
    workerEnv(),
  );
}

async function signedIn(address: string): Promise<{ token: string; userId: string }> {
  const res = await signInWithOtp(address);
  expect(res.status).toBe(200);
  const body = await res.json<{ token: string; user: { id: string } }>();
  return { token: body.token, userId: body.user.id };
}

async function guest(): Promise<{ token: string; userId: string }> {
  const res = await buildApp().request(
    "/auth/sign-in/anonymous",
    { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN }, body: "{}" },
    workerEnv(),
  );
  expect(res.status).toBe(200);
  const body = await res.json<{ token: string; user: { id: string } }>();
  return { token: body.token, userId: body.user.id };
}

function asHolder(token: string, path: string, method = "GET", body?: unknown): Promise<Response> {
  return Promise.resolve(
    buildApp().request(
      path,
      {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          origin: ORIGIN,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      workerEnv(),
    ),
  );
}

/** Who a token opens: the account's id, `null` for nobody, or the refusal's code. */
async function opens(token: string): Promise<string | null> {
  const res = await asHolder(token, "/auth/get-session");
  const body = await res.json<{ user?: { id: string }; error?: { code: string } } | null>();
  return body?.error?.code ?? body?.user?.id ?? null;
}

async function sessions(userId: string): Promise<{ id: string; expires_at: string }[]> {
  const rows = await env.DB.prepare("select id, expires_at from pithy_auth_sessions where user_id = ? order by id")
    .bind(userId)
    .all<{ id: string; expires_at: string }>();
  return rows.results;
}

const events = (action: string) => emitted.filter((event) => event.action === action);

/** Move the clock. The fake covers `Date` alone, so D1 and every promise run as they do in a Worker. */
const travel = (to: number) => vi.setSystemTime(to);

/** When the test began. */
let start: number;

beforeEach(async () => {
  for (const table of [
    ...AUTH_TABLES,
    "pithy_controlplane_connections",
    "pithy_controlplane_replays",
    "pithy_migrations",
    "pithy_migrations_lock",
  ]) {
    await env.DB.prepare(`drop table if exists ${table}`).run();
  }
  const provider = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: authMigrations(true) },
    { database: "app", namespace: "email", order: EMAIL_MIGRATION_ORDER, migrations: { "0001_init": email_0001_init } },
    // The suppression table an OTP send reads before it mails, from the capability's own migration.
    {
      database: "app",
      namespace: "emailsuppressions",
      order: EMAIL_MIGRATION_ORDER + 10,
      migrations: { "0001_suppressions": email_0001_suppressions },
    },
    {
      database: "app",
      namespace: "controlplane",
      order: CONTROLPLANE_MIGRATION_ORDER,
      migrations: {
        "0001_init": controlplane_0001_init,
        "0002_management_origin": controlplane_0002_management_origin,
        "0003_connection_principal": controlplane_0003_connection_principal,
      },
    },
  ]).app;
  if (!provider) throw new Error('expected a provider for database "app"');
  await runMigrations(env.DB, provider);
  await seedSecrets(env, REGISTRY, SECRETS);
  emitted = [];
  fired = [];
  revokedSessions = [];
  await grant([AUTH_USERS_SUSPEND_SCOPE, AUTH_USERS_LOGOUT_SCOPE]);
});

afterEach(() => {
  vi.useRealTimers();
  resetSharedSecrets();
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  start = Date.now();
});

describe("suspending a guest", () => {
  test("leaves its session in place: the response and the audit event report none revoked, and only the suspension's hook fires", async () => {
    const { token, userId } = await guest();
    const [before] = await sessions(userId);
    const res = await suspend(userId, { reason: "Under review." });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ userId, outcome: "suspended", sessionsRevoked: 0 });
    expect((await sessions(userId)).map((row) => row.id)).toEqual([before?.id]);
    expect(events("auth/admin_user_sessions_revoked")).toEqual([
      expect.objectContaining({
        resourceId: userId,
        metadata: expect.objectContaining({ revoked: 0, cause: "suspended" }),
      }),
    ]);
    expect(fired.map((each) => each.hook)).toEqual(["onUserSuspended"]);
    expect(revokedSessions).toEqual([]);
    expect(await opens(token)).toBe("auth/account_suspended");
  });

  test("an account with an email still loses every session, and its token is not one again", async () => {
    const { token, userId } = await signedIn("held@example.test");
    const res = await suspend(userId, { reason: "Under review." });
    expect(await res.json()).toMatchObject({ sessionsRevoked: 1 });
    expect(await sessions(userId)).toEqual([]);
    expect(revokedSessions.map((session) => session.userId)).toEqual([userId]);
    expect((await reinstate(userId, { reason: "Cleared." })).status).toBe(200);
    expect(await opens(token)).toBeNull();
  });

  test("a guest that gained an email before the suspension is an account with an email", async () => {
    const { token, userId } = await guest();
    const address = "gained@example.test";
    const asked = await asHolder(token, "/auth/guest/email/request", "POST", { email: address });
    expect(asked.status).toBe(200);
    const code = await codeFor(address);
    const confirmed = await asHolder(token, "/auth/guest/email/confirm", "POST", { email: address, code });
    expect(confirmed.status).toBe(200);
    const held = (await sessions(userId)).length;
    expect(held).toBeGreaterThan(0);
    expect(await (await suspend(userId, { reason: "Under review." })).json()).toMatchObject({
      sessionsRevoked: held,
    });
    expect(await sessions(userId)).toEqual([]);
  });
});

describe("a suspended guest's token", () => {
  const DOORS = [
    ["/auth/get-session", "GET"],
    ["/auth/token", "GET"],
    ["/auth/token/rotate", "POST"],
    ["/auth/handle", "GET"],
    ["/auth/devices", "GET"],
  ] as const;

  test.each(DOORS)("is refused at %s with the reason, and with the end when there is one", async (path, method) => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "Under review." });
    const open = await asHolder(token, path, method);
    expect(open.status).toBe(403);
    expect((await open.json<{ error: unknown }>()).error).toEqual({
      code: "auth/account_suspended",
      status: 403,
      message: "Under review.",
      params: { guest: true },
    });

    const until = new Date(start + DAY).toISOString();
    await suspend(userId, { reason: "Cooling off.", until });
    const timed = await asHolder(token, path, method);
    expect(timed.status).toBe(403);
    expect((await timed.json<{ error: unknown }>()).error).toMatchObject({
      code: "auth/account_suspended",
      message: "Cooling off.",
      params: { guest: true, suspendedUntil: until },
    });
  });

  test("is admitted by no other capability's guard", async () => {
    const { token, userId } = await guest();
    expect(await (await asHolder(token, "/elsewhere")).json()).toEqual({ userId });
    await suspend(userId, { reason: "Under review." });
    expect((await asHolder(token, "/elsewhere")).status).toBe(401);
  });

  test("is not spent by a refused rotation: it rotates once the suspension is lifted", async () => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "Under review." });
    for (let tried = 0; tried < 3; tried += 1) {
      expect((await asHolder(token, "/auth/token/rotate", "POST")).status).toBe(403);
    }
    expect(await sessions(userId)).toHaveLength(1);
    await reinstate(userId, { reason: "Cleared." });
    const rotated = await asHolder(token, "/auth/token/rotate", "POST");
    expect(rotated.status).toBe(200);
    expect(await opens((await rotated.json<{ refreshToken: string }>()).refreshToken)).toBe(userId);
  });

  test("adds no email and joins no account", async () => {
    const { userId: holder } = await signedIn("holder@example.test");
    const { token, userId } = await guest();
    const address = "new@example.test";
    await asHolder(token, "/auth/guest/email/request", "POST", { email: address });
    const code = await codeFor(address);
    await suspend(userId, { reason: "Under review." });
    const confirmed = await asHolder(token, "/auth/guest/email/confirm", "POST", { email: address, code });
    expect(confirmed.status).toBe(403);
    expect((await asHolder(token, "/auth/guest/email/request", "POST", { email: "holder@example.test" })).status).toBe(
      403,
    );
    const row = await env.DB.prepare("select is_guest, email, deleted_at from pithy_auth_users where id = ?")
      .bind(userId)
      .first<{ is_guest: number; email: string; deleted_at: number | null }>();
    expect(row).toMatchObject({ is_guest: 1, deleted_at: null });
    expect(row?.email).toMatch(/\.invalid$/);
    expect(holder).not.toBe(userId);
  });

  test("deletes its account, which ends its sessions", async () => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "Under review." });
    expect((await asHolder(token, "/auth/account", "DELETE", { confirm: true })).status).toBe(200);
    expect(await sessions(userId)).toEqual([]);
    expect(await opens(token)).toBeNull();
  });

  test("is ended by an operator revoking the guest's sessions by hand", async () => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "Under review." });
    const res = await call(`/auth/admin/users/${userId}/sessions/revoke`, {}, AUTH_USERS_LOGOUT_SCOPE);
    expect(await res.json()).toEqual({ revoked: 1 });
    expect(revokedSessions.map((session) => session.userId)).toEqual([userId]);
    expect(await opens(token)).toBeNull();
  });
});

describe("coming back", () => {
  /** The token opens the account now, still does just short of one lifetime on, and not after it. */
  async function ordinaryFrom(at: number, token: string, userId: string): Promise<void> {
    const [session] = await sessions(userId);
    expect(session?.expires_at).toBe(new Date(at + LIFETIME_MS).toISOString());
    travel(at);
    expect(await opens(token)).toBe(userId);
    travel(at + LIFETIME_MS + 1);
    expect(await opens(token)).toBeNull();
  }

  test("a suspension with no end, lifted years later, gives the same token the same account for an ordinary lifetime", async () => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "Under review." });
    const lifted = start + 2000 * DAY;
    travel(lifted);
    expect(await opens(token)).toBe("auth/account_suspended");
    await grant([AUTH_USERS_SUSPEND_SCOPE]);
    expect((await reinstate(userId, { reason: "Cleared." })).status).toBe(200);
    await ordinaryFrom(lifted, token, userId);
  });

  test("a suspension that ends on its own does too, with nothing run to end it", async () => {
    const { token, userId } = await guest();
    const end = start + 90 * DAY;
    await suspend(userId, { reason: "Cooling off.", until: new Date(end).toISOString() });
    travel(end - 1);
    expect(await opens(token)).toBe("auth/account_suspended");
    await ordinaryFrom(end, token, userId);
  });

  test("a suspension lifted before its end counts the lifetime from the lifting, not the end", async () => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "Cooling off.", until: new Date(start + 90 * DAY).toISOString() });
    travel(start + 10 * DAY);
    await reinstate(userId, { reason: "Cleared." });
    await ordinaryFrom(start + 10 * DAY, token, userId);
  });

  test.each([
    ["extended", 30, 60],
    ["shortened", 60, 30],
    ["given to one that had none", null, 30],
  ] as const)("an end %s holds the session to the new end", async (_change, first, second) => {
    const { token, userId } = await guest();
    await suspend(userId, {
      reason: "First.",
      ...(first === null ? {} : { until: new Date(start + first * DAY).toISOString() }),
    });
    travel(start + 20 * DAY);
    const end = start + second * DAY;
    await grant([AUTH_USERS_SUSPEND_SCOPE]);
    const restated = await suspend(userId, { reason: "Second.", until: new Date(end).toISOString() });
    expect(await restated.json()).toMatchObject({ outcome: "updated", sessionsRevoked: 0 });
    travel(end - 1);
    expect(await opens(token)).toBe("auth/account_suspended");
    await ordinaryFrom(end, token, userId);
  });

  test("an end taken away holds the session until the suspension is lifted", async () => {
    const { token, userId } = await guest();
    await suspend(userId, { reason: "First.", until: new Date(start + 5 * DAY).toISOString() });
    await suspend(userId, { reason: "Second." });
    travel(start + 400 * DAY);
    await grant([AUTH_USERS_SUSPEND_SCOPE]);
    await reinstate(userId, { reason: "Cleared." });
    await ordinaryFrom(start + 400 * DAY, token, userId);
  });

  test("a session that had expired when the suspension began stays expired", async () => {
    const { token, userId } = await guest();
    travel(start + LIFETIME_MS + 1);
    await suspend(userId, { reason: "Under review." });
    expect(await opens(token)).toBeNull();
    await reinstate(userId, { reason: "Cleared." });
    expect(await opens(token)).toBeNull();
  });

  /** The Worker's D1, running `first` once, just before the first statement that matches `write`. */
  function overtaking(write: RegExp, first: () => Promise<unknown>): Record<string, unknown> {
    let waiting = true;
    const before = <T extends object>(statement: T): T =>
      new Proxy(statement, {
        get(target, key) {
          const value = Reflect.get(target, key);
          if (typeof value !== "function") return value;
          if (key === "bind") return (...values: unknown[]) => before(value.apply(target, values));
          return async (...rest: unknown[]) => {
            if (waiting) {
              waiting = false;
              await first();
            }
            return value.apply(target, rest);
          };
        },
      });
    const db = new Proxy(env.DB, {
      get(target, key) {
        const value = Reflect.get(target, key);
        if (key === "prepare") return (query: string) => (write.test(query) ? before : same)(target.prepare(query));
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    return { ...workerEnv(), DB: db };
  }
  const same = <T>(value: T): T => value;

  const send = (token: string, path: string, method: string, bindings: Record<string, unknown>) =>
    buildApp().request(path, { method, headers: { authorization: `Bearer ${token}`, origin: ORIGIN } }, bindings);

  test("a rotation the suspension overtakes mints a session that is held like any other", async () => {
    const { token, userId } = await guest();
    const end = start + 90 * DAY;
    const suspending = vi.fn(() => suspend(userId, { reason: "Cooling off.", until: new Date(end).toISOString() }));
    const bindings = overtaking(/^insert into "?pithy_auth_sessions/i, suspending);
    const rotated = await send(token, "/auth/token/rotate", "POST", bindings);
    expect(suspending).toHaveBeenCalledTimes(1);
    expect(rotated.status).toBe(200);
    const successor = (await rotated.json<{ refreshToken: string }>()).refreshToken;
    expect(await opens(successor)).toBe("auth/account_suspended");
    await ordinaryFrom(end, successor, userId);
  });

  test("a token spent before the suspension is still a replay after it, and ends the family", async () => {
    const { token: spent, userId } = await guest();
    const first = await asHolder(spent, "/auth/token/rotate", "POST");
    const successor = (await first.json<{ refreshToken: string }>()).refreshToken;
    const end = start + 30 * DAY;
    await suspend(userId, { reason: "Cooling off.", until: new Date(end).toISOString() });

    // Anybody's rotation prunes the ledger, and by now the spent token is older than a session lifetime.
    travel(end - DAY);
    const { token: other } = await guest();
    expect((await asHolder(other, "/auth/token/rotate", "POST")).status).toBe(200);

    travel(end);
    expect(await opens(successor)).toBe(userId);
    expect((await asHolder(spent, "/auth/token/rotate", "POST")).status).toBe(401);
    expect(await opens(successor)).toBeNull();
    expect(events("auth/token_reuse_detected")).toHaveLength(1);
  });

  test("a refresh in place the suspension overtakes does not shorten the hold", async () => {
    const { token, userId } = await guest();
    travel(start + 2 * DAY);
    const end = start + 90 * DAY;
    const suspending = vi.fn(() => suspend(userId, { reason: "Cooling off.", until: new Date(end).toISOString() }));
    await send(token, "/auth/get-session", "GET", overtaking(/^update "?pithy_auth_sessions/i, suspending));
    expect(suspending).toHaveBeenCalledTimes(1);
    expect(await opens(token)).toBe("auth/account_suspended");
    await ordinaryFrom(end, token, userId);
  });
});
