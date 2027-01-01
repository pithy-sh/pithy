// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { pithyErrorHandler } from "@pithy-sh/core/src/error/http";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import { email_0001_init } from "@pithy-sh/email/src/migrations/0001_init";
import type { SecretsStoreEnv } from "@pithy-sh/secrets/src/env/bindings";
import { configureSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { type SecretFixture, seedSecrets } from "@pithy-sh/secrets/src/test-utils/secretFixtures";
import { turnstileSecretsRegistry } from "@pithy-sh/turnstile/src/secret/registry";
import { Hono } from "hono";
import { AuthConfig, type AuthConfigInput, type AuthWiring } from "../capability";
import { publishSameOrigin } from "../http/csrf";
import { createSessionMiddleware } from "../http/middleware";
import { createAuthRoutes } from "../http/routes";
import { authSecretsRegistry } from "../instance/secrets";
import { AUTH_MIGRATION_ORDER } from "../migrations/0001_init";
import { AUTH_MIGRATIONS } from "../migrations/set";

/** The bindings a guest suite runs on. */
type GuestEnv = { DB: D1Database } & SecretsStoreEnv;

const REGISTRY = { ...authSecretsRegistry, ...turnstileSecretsRegistry };
const SECRETS: SecretFixture<typeof REGISTRY> = {
  "auth-session-secret": "test-secret-please-rotate-0000000000",
  "auth-github-credentials": { clientId: "gh-client", clientSecret: "gh-secret" },
  "auth-google-credentials": { clientId: "g-client", clientSecret: "g-secret" },
  "turnstile-secret-keys": { visible: { key: "1x0000000000000000000000000000000AA" } },
};

const TABLES = [
  "accounts",
  "app_attest_keys",
  "attestation_challenges",
  "devices",
  "jwks",
  "rate_limit",
  "rotated_tokens",
  "user_lifecycle",
  "verification_outcomes",
  "sessions",
  "users",
  "verifications",
].map((table) => `pithy_auth_${table}`);

/** Empty tables and seeded secrets. Call before each test. */
export async function resetGuestStore(env: GuestEnv): Promise<void> {
  for (const table of [
    ...TABLES,
    "pithy_email_jobs",
    "pithy_email_events",
    "pithy_migrations",
    "pithy_migrations_lock",
  ]) {
    await env.DB.prepare(`drop table if exists ${table}`).run();
  }
  const provider = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: AUTH_MIGRATIONS },
    { database: "app", namespace: "email", order: 200, migrations: { "0001_init": email_0001_init } },
  ]).app;
  if (!provider) throw new Error('expected a provider for database "app"');
  await runMigrations(env.DB, provider);
  configureSharedSecrets({ registry: REGISTRY });
  await seedSecrets(env, REGISTRY, SECRETS);
}

/** What the GitHub identity of the next sign-in is. */
export interface FakeIdentity {
  id: number;
  email: string;
  emailVerified: boolean;
  name?: string;
}

/** One app with guests on, and everything a test reads back from it. */
export interface GuestApp {
  hono: Hono<PithyHonoEnv>;
  wiring: AuthWiring;
  events: AuditEventInput[];
  /** Every mail asked for, in order. */
  mail: { to: string; template: string; payload: Record<string, unknown> }[];
  /** Who the next GitHub sign-in is. */
  github: FakeIdentity;
  post(path: string, body: unknown, options?: { token?: string; headers?: Record<string, string> }): Promise<Response>;
  get(path: string, options?: { token?: string; headers?: Record<string, string> }): Promise<Response>;
  /** Open a guest and answer its session token and id. */
  guest(device?: string): Promise<{ token: string; id: string }>;
  /** Sign an address in by code with no credential, and answer its session token and id. */
  signIn(email: string, device?: string): Promise<{ token: string; id: string }>;
  /** The newest code mailed to an address. */
  codeFor(email: string): string;
  /** Forget Better Auth's request counts, so a long test is not told to slow down. */
  unthrottle(): Promise<void>;
}

/** The environment a request runs in. */
function guestEnv(env: GuestEnv, environment?: string): Record<string, unknown> {
  return {
    ...env,
    AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...(environment === undefined ? {} : { ENVIRONMENT: environment }),
  };
}

/** Build the app: real routes, real D1 and real secrets, with the mail captured and GitHub's identity chosen. */
export function guestApp(
  env: GuestEnv,
  options: { config?: Partial<AuthConfigInput>; wiring?: Partial<AuthWiring>; environment?: string } = {},
): GuestApp {
  const events: AuditEventInput[] = [];
  const mail: GuestApp["mail"] = [];
  const state: { github: FakeIdentity } = {
    github: { id: 4242, email: "ada@example.test", emailVerified: true, name: "Ada" },
  };
  const wiring: AuthWiring = {
    config: AuthConfig.parse({
      baseURL: "http://localhost",
      basePath: "/auth",
      trustedOrigins: ["http://localhost", "myapp://"],
      methods: { guest: true },
      github: { enabled: true },
      ...options.config,
    }),
    resolveGithubUserInfo: async () => ({
      user: { email: state.github.email, emailVerified: state.github.emailVerified, name: state.github.name ?? "" },
      data: { id: state.github.id, name: state.github.name ?? null, login: "x", avatar_url: null },
    }),
    enqueueEmail: (async (_env: unknown, input: GuestApp["mail"][number]) => {
      mail.push(input);
      return { jobId: crypto.randomUUID(), status: "queued" };
    }) as unknown as AuthWiring["enqueueEmail"],
    turnstile: undefined,
    ...options.wiring,
  };
  const hono = new Hono<PithyHonoEnv>();
  hono.onError(pithyErrorHandler);
  hono.use("*", async (c, next) => {
    c.set("emit", async (event: AuditEventInput) => void events.push(event));
    c.set("auth", null);
    await next();
  });
  publishSameOrigin(wiring)(hono);
  createSessionMiddleware(wiring)(hono);
  createAuthRoutes(wiring)(hono);

  const headersOf = (given: { token?: string; headers?: Record<string, string> } = {}) => ({
    ...(given.token ? { authorization: `Bearer ${given.token}` } : {}),
    ...given.headers,
  });
  const deviceHeaders = (device?: string): Record<string, string> =>
    device ? { "x-pithy-device-id": device, "x-pithy-platform": "ios" } : {};
  const app: GuestApp = {
    hono,
    wiring,
    events,
    mail,
    get github() {
      return state.github;
    },
    set github(identity) {
      state.github = identity;
    },
    post: async (path, body, given) =>
      hono.request(
        path,
        {
          method: "POST",
          redirect: "manual",
          headers: { "content-type": "application/json", origin: "http://localhost", ...headersOf(given) },
          body: JSON.stringify(body),
        },
        guestEnv(env, options.environment),
      ),
    get: async (path, given) =>
      hono.request(path, { redirect: "manual", headers: headersOf(given) }, guestEnv(env, options.environment)),
    guest: async (device) => {
      const res = await app.post("/auth/sign-in/anonymous", {}, { headers: deviceHeaders(device) });
      if (res.status !== 200) throw new Error(`guest sign-in answered ${res.status}: ${await res.text()}`);
      const body = await res.json<{ token: string; user: { id: string } }>();
      return { token: body.token, id: body.user.id };
    },
    signIn: async (email, device) => {
      await app.post("/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
      const res = await app.post(
        "/auth/sign-in/email-otp",
        { email, otp: app.codeFor(email) },
        { headers: deviceHeaders(device) },
      );
      if (res.status !== 200) throw new Error(`code sign-in answered ${res.status}: ${await res.text()}`);
      const body = await res.json<{ token: string; user: { id: string } }>();
      return { token: body.token, id: body.user.id };
    },
    codeFor: (email) => {
      const sent = mail.filter((one) => one.to === email && one.template === "otp").at(-1);
      if (!sent) throw new Error(`no code was mailed to ${email}`);
      return String(sent.payload.code);
    },
    unthrottle: async () => {
      await env.DB.prepare("delete from pithy_auth_rate_limit").run();
    },
  };
  return app;
}

/** One user row, as the columns a guest test asks about. */
export function userRow(
  env: GuestEnv,
  id: string,
): Promise<{
  email: string;
  email_verified: number;
  is_guest: number;
  name: string;
  deleted_at: number | null;
  purge_after: number | null;
} | null> {
  return env.DB.prepare(
    "select email, email_verified, is_guest, name, deleted_at, purge_after from pithy_auth_users where id = ?",
  )
    .bind(id)
    .first();
}

/** How many rows a table holds. */
export async function countOf(env: GuestEnv, table: string, where = "1 = 1"): Promise<number> {
  const row = await env.DB.prepare(`select count(*) as n from pithy_auth_${table} where ${where}`).first<{
    n: number;
  }>();
  return row?.n ?? 0;
}
