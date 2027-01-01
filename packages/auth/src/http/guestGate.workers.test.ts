// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, createAuthMiddleware } from "better-auth/api";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { ATTESTATION_TEST_ASSERTION } from "../attestation/verifier";
import { ATTESTATION_HEADER, encodeAttestation } from "../attestation/wire";
import type { AuthConfigInput, AuthWiring } from "../capability";
import { countOf, type GuestApp, guestApp, resetGuestStore } from "../test-utils/guestApp";

const ATTESTATION: AuthConfigInput["attestation"] = {
  environments: { staging: { mode: "test", ios: [{ teamId: "ABCDE12345", bundleId: "com.example.app" }] } },
};

beforeEach(() => resetGuestStore(env));
afterEach(() => {
  resetSharedSecrets();
});

/** An app under attestation, and every Better Auth endpoint a request reached in it. */
function gatedApp(options: { config?: Partial<AuthConfigInput>; wiring?: Partial<AuthWiring> } = {}) {
  const reached: string[] = [];
  const probe: BetterAuthPlugin = {
    id: "probe",
    endpoints: {
      send: createAuthEndpoint("/probe/send", { method: "POST" }, async (ctx) => ctx.json({ sent: true })),
      other: createAuthEndpoint("/probe/other", { method: "POST" }, async (ctx) => ctx.json({ sent: true })),
    },
    hooks: {
      before: [
        {
          matcher: () => true,
          handler: createAuthMiddleware(async (ctx) => {
            const path = (ctx as { path?: string }).path ?? "?";
            // The session middleware's own read, ahead of every route.
            if (path !== "/get-session") reached.push(path);
          }),
        },
      ],
    },
  };
  const app = guestApp(env, {
    environment: "staging",
    config: { attestation: { ...ATTESTATION, routes: ["/probe/send"] }, plugins: [probe], ...options.config },
    wiring: options.wiring,
  });
  return { app, reached };
}

async function attested(app: GuestApp, platform: "ios" | "android" = "ios"): Promise<Record<string, string>> {
  const res = await app.post(`${app.wiring.config.basePath}/attestation/challenge`, {});
  const { challenge } = await res.json<{ challenge: string }>();
  return {
    [ATTESTATION_HEADER]: encodeAttestation({ platform, challenge, assertion: ATTESTATION_TEST_ASSERTION }),
  };
}

const codeOf = async (res: Response) => ({
  status: res.status,
  code: (await res.json<{ error?: { code?: string } }>()).error?.code,
});

describe.each(["/sign-in/anonymous", "/probe/send"])("the gate on %s", (path) => {
  test("no attestation and no Turnstile is refused, and the endpoint never runs", async () => {
    const { app, reached } = gatedApp();
    expect(await codeOf(await app.post(`/auth${path}`, {}))).toEqual({ status: 400, code: "auth/attestation_missing" });
    expect(reached).toEqual([]);
    expect(await countOf(env, "users")).toBe(0);
  });

  test.each(["ios", "android"] as const)("a test attestation from %s passes", async (platform) => {
    const { app, reached } = gatedApp();
    expect((await app.post(`/auth${path}`, {}, { headers: await attested(app, platform) })).status).toBe(200);
    expect(reached).toEqual([path]);
  });

  test("a failed attestation is refused and never falls through to Turnstile", async () => {
    const { app, reached } = gatedApp({
      wiring: { turnstile: { mode: "visible", token: { field: "cf-turnstile-response" } } },
    });
    const headers = await attested(app);
    expect((await app.post(`/auth${path}`, {}, { headers })).status).toBe(200);
    reached.length = 0;
    const replayed = await app.post(`/auth${path}`, { "cf-turnstile-response": "any" }, { headers });
    expect(await codeOf(replayed)).toEqual({ status: 403, code: "auth/attestation_failed" });
    expect(reached).toEqual([]);
  });

  test("no attestation goes to Turnstile where turnstile is composed", async () => {
    const { app, reached } = gatedApp({
      wiring: { turnstile: { mode: "visible", token: { field: "cf-turnstile-response" } } },
    });
    expect(await codeOf(await app.post(`/auth${path}`, {}))).toEqual({ status: 400, code: "turnstile/missing_token" });
    expect(reached).toEqual([]);
  });
});

describe("adding an email under the gate", () => {
  test("asking for a code takes an attestation and a guest, and confirming takes the code alone", async () => {
    const { app } = gatedApp();
    const opened = await app.post("/auth/sign-in/anonymous", {}, { headers: await attested(app) });
    const { token } = await opened.json<{ token: string }>();
    const email = "ada@example.test";

    const bare = await app.post("/auth/guest/email/request", { email }, { token });
    expect(await codeOf(bare)).toEqual({ status: 400, code: "auth/attestation_missing" });
    expect(app.mail).toEqual([]);

    const nobody = await app.post("/auth/guest/email/request", { email }, { headers: await attested(app) });
    expect(nobody.status).toBe(401);

    const asked = await app.post("/auth/guest/email/request", { email }, { token, headers: await attested(app) });
    expect(asked.status).toBe(200);
    const confirmed = await app.post("/auth/guest/email/confirm", { email, code: app.codeFor(email) }, { token });
    expect(await confirmed.json()).toMatchObject({ outcome: "added" });
  });
});

describe("a basePath written without its leading slash", () => {
  test.each(["/sign-in/anonymous", "/probe/send"])("still has %s gated", async (route) => {
    const { app, reached } = gatedApp({ config: { basePath: "auth" } });
    expect(await codeOf(await app.post(`/auth${route}`, {}))).toEqual({
      status: 400,
      code: "auth/attestation_missing",
    });
    expect(reached).toEqual([]);
    expect((await app.post(`/auth${route}`, {}, { headers: await attested(app) })).status).toBe(200);
  });
});

describe("an unverified sign-up that is not the guest sign-in", () => {
  test("is refused with guests on, whatever it says about itself", async () => {
    const open: BetterAuthPlugin = {
      id: "opener",
      endpoints: {
        open: createAuthEndpoint("/opener/open", { method: "POST" }, async (ctx) =>
          ctx.json(
            await ctx.context.internalAdapter.createUser(
              {
                email: "ada@example.test",
                emailVerified: false,
                isAnonymous: true,
                name: "",
              },
              { method: "anonymous" },
            ),
          ),
        ),
      },
    };
    const app = guestApp(env, { config: { plugins: [open] } });
    expect((await app.post("/auth/opener/open", {})).status).toBe(403);
    expect(await countOf(env, "users")).toBe(0);
  });
});

describe("what the gate leaves alone", () => {
  test("a plugin route nobody named is ungated", async () => {
    const { app } = gatedApp();
    expect((await app.post("/auth/probe/other", {})).status).toBe(200);
  });

  test("an environment with no attestation block and no Turnstile is ungated, as the send routes are", async () => {
    const app = guestApp(env, { config: { attestation: ATTESTATION }, environment: "dev" });
    expect((await app.post("/auth/sign-in/anonymous", {})).status).toBe(200);
  });
});

/**
 * workerd hands the Worker a URL with `%2e` segments and backslashes still in it, which `new Request` resolves. So
 * the raw form is put back over the request, or the test would ask about the plain path.
 */
function sendRaw(app: GuestApp, target: string, body: unknown, headers: Record<string, string>): Promise<Response> {
  const request = new Request("http://localhost/", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "http://localhost", ...headers },
    body: JSON.stringify(body),
  });
  Object.defineProperty(request, "url", { value: `http://localhost${target}` });
  return Promise.resolve(
    app.hono.request(request, undefined, {
      ...env,
      ENVIRONMENT: "staging",
      AUTH_RATE_LIMITER: { limit: async () => ({ success: true }) },
    }),
  );
}

/** Ways to write `/first/rest` that are not that string. */
function spellingsOf(base: string, route: string): string[] {
  const [, first = "", ...rest] = route.split("/");
  const tail = rest.join("/");
  const after = tail ? `/${tail}` : "";
  return [
    `${base}/%2e/${first}${after}`,
    `${base}/%2E/${first}${after}`,
    `${base}/x/%2e%2e/${first}${after}`,
    `${base}/x/.%2e/${first}${after}`,
    `${base}/x/%2E./${first}${after}`,
    ...(tail ? [`${base}/${first}/%2e/${tail}`, `${base}/${first}\\${tail}`, `${base}/${first}%2f${tail}`] : []),
    `${base}\\${first}${after}`,
    `${base}${route}/`,
    `${base}${route}//`,
    `${base}//${first}${after}`,
    `/${base}${route}`,
    `/zz/%2e%2e${base}${route}`,
    `${base}/%${first.charCodeAt(0).toString(16)}${first.slice(1)}${after}`,
    `${base}${route}%2f`,
    `${base}${route}%00`,
    `${base}${route}%20`,
    `${base}${route};x=1`,
    `${base}${route}?x=1`,
    `${base}${route}?`,
    `${base}${route}#x`,
    `${base}${route.toUpperCase()}`,
  ];
}

const BASE = "/api/identity";

describe("no other spelling of a path gets round its guard", () => {
  const email = "ada@example.test";
  const routes: [string, unknown][] = [
    ["/sign-in/anonymous", {}],
    ["/guest/email/request", { email }],
    ["/sign-in/magic-link", { email }],
    ["/email-otp/send-verification-otp", { email, type: "sign-in" }],
    ["/probe/send", {}],
  ];
  test.each(routes)("%s, with no attestation", async (route, body) => {
    const { app, reached } = gatedApp({ config: { basePath: BASE } });
    const token =
      route === "/guest/email/request"
        ? (
            await (
              await app.post(`${BASE}/sign-in/anonymous`, {}, { headers: await attested(app) })
            ).json<{ token: string }>()
          ).token
        : undefined;
    const before = await countOf(env, "users");
    reached.length = 0;
    for (const spelling of [`${BASE}${route}`, ...spellingsOf(BASE, route)]) {
      await app.unthrottle();
      const res = await sendRaw(app, spelling, body, token ? { authorization: `Bearer ${token}` } : {});
      expect([400, 404], `${spelling} answered ${res.status}`).toContain(res.status);
      expect(reached, spelling).toEqual([]);
    }
    expect(app.mail).toEqual([]);
    expect(await countOf(env, "users")).toBe(before);
  });

  test.each([
    ["/link-social", { provider: "github", callbackURL: "http://localhost/home" }],
    ["/unlink-account", { providerId: "github" }],
  ])("%s, for an account that signed in long ago", async (route, body) => {
    const { app, reached } = gatedApp({ config: { basePath: BASE, attestation: undefined } });
    await app.post(`${BASE}/email-otp/send-verification-otp`, { email, type: "sign-in" });
    const signedIn = await app.post(`${BASE}/sign-in/email-otp`, { email, otp: app.codeFor(email) });
    const { token } = await signedIn.json<{ token: string }>();
    await env.DB.prepare("update pithy_auth_sessions set authenticated_at = '2020-01-01T00:00:00.000Z'").run();
    reached.length = 0;
    for (const spelling of [`${BASE}${route}`, ...spellingsOf(BASE, route)]) {
      await app.unthrottle();
      const res = await sendRaw(app, spelling, body, { authorization: `Bearer ${token}` });
      expect([403, 404], `${spelling} answered ${res.status}`).toContain(res.status);
      expect(reached, spelling).not.toContain(route);
    }
  });
});
