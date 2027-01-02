// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthAuditActions } from "../audit/actions";
import type { AuthWiring } from "../capability";
import { countOf, type GuestApp, guestApp, resetGuestStore, userRow } from "../test-utils/guestApp";
import { HANDOFF_CHALLENGE_PARAM, HANDOFF_CODE_PARAM } from "../token/handoff";

/** RFC 7636 appendix B: a verifier and the S256 challenge it hashes to. */
const VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";
const APP_LINK = `myapp://auth/callback?${HANDOFF_CHALLENGE_PARAM}=${CHALLENGE}`;
const WEB = "http://localhost/home";

let googleKeys: CryptoKeyPair;
beforeAll(async () => {
  googleKeys = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
});

beforeEach(async () => {
  await resetGuestStore(env);
  const jwk = (await crypto.subtle.exportKey("jwk", googleKeys.publicKey)) as JsonWebKey;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("https://github.com/login/oauth/access_token")) {
      return Response.json({ access_token: "gho_test", token_type: "bearer", scope: "user:email" });
    }
    if (url.startsWith("https://www.googleapis.com/oauth2/v3/certs")) {
      return Response.json({ keys: [{ ...jwk, kid: "k1", alg: "RS256", use: "sig" }] });
    }
    throw new Error(`this suite calls no ${url}`);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetSharedSecrets();
});

const text = (value: string | Uint8Array) =>
  btoa(String.fromCharCode(...(typeof value === "string" ? new TextEncoder().encode(value) : value)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");

/** An id token Google would have signed. */
async function googleToken(claims: { sub: string; email: string; email_verified: boolean }): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const head = text(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }));
  const body = text(
    JSON.stringify({ iss: "https://accounts.google.com", aud: "g-client", iat: now, exp: now + 600, ...claims }),
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    googleKeys.privateKey,
    new TextEncoder().encode(`${head}.${body}`),
  );
  return `${head}.${body}.${text(new Uint8Array(signature))}`;
}

const cookiesOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((line) => line.split(";")[0])
    .join("; ");

/** Start the GitHub redirect and come back through its callback with the same browser's cookies. */
async function redirectSignIn(
  app: GuestApp,
  options: { token?: string; cookie?: string; callbackURL?: string; path?: string } = {},
): Promise<Response> {
  const callbackURL = options.callbackURL ?? WEB;
  const started = await app.post(
    options.path ?? "/auth/sign-in/social",
    { provider: "github", callbackURL },
    { token: options.token, headers: options.cookie ? { cookie: options.cookie } : {} },
  );
  if (started.status !== 200) throw new Error(`the start answered ${started.status}: ${await started.text()}`);
  const cookie = [options.cookie, cookiesOf(started)].filter(Boolean).join("; ");
  return comeBack(app, (await started.json<{ url: string }>()).url, cookie);
}

function comeBack(
  app: GuestApp,
  authorize: string,
  cookie: string,
  headers: Record<string, string> = {},
): Promise<Response> {
  const state = new URL(authorize).searchParams.get("state") ?? "";
  return app.get(`/auth/callback/github?code=c&state=${encodeURIComponent(state)}`, {
    headers: { ...headers, cookie },
  });
}

/** The native flow's browser half: the sheet starts the sign-in, and the callback answers the app's link. */
async function nativeCallback(app: GuestApp, headers?: Record<string, string>): Promise<Response> {
  const started = await app.get(
    `/auth/sign-in/social/start?${new URLSearchParams({ provider: "github", callbackURL: APP_LINK })}`,
  );
  return comeBack(app, started.headers.get("location") ?? "", cookiesOf(started), headers);
}

/** The one-time code the callback put on the app's link. */
async function nativeCode(app: GuestApp): Promise<string> {
  const landed = await nativeCallback(app);
  const code = new URL(landed.headers.get("location") ?? "").searchParams.get(HANDOFF_CODE_PARAM);
  if (!code) throw new Error(`no code on ${landed.headers.get("location")}`);
  expect(cookiesOf(landed)).not.toContain("session_token=");
  return code;
}

const trade = (app: GuestApp, code: string, options: { token?: string; headers?: Record<string, string> } = {}) =>
  app.post("/auth/handoff", { code, verifier: VERIFIER }, options);

/** Who a session token belongs to. */
async function holderOf(token: string): Promise<string | undefined> {
  const row = await env.DB.prepare("select user_id from pithy_auth_sessions where token = ?")
    .bind(token)
    .first<{ user_id: string }>();
  return row?.user_id;
}

const tokenIn = (response: Response) =>
  decodeURIComponent(/session_token=([^;]+)/.exec(cookiesOf(response))?.[1] ?? "").split(".")[0] ?? "";

/** The session token in the last session cookie a response sets, which is the one a browser keeps. */
const sessionCookie = (response: Response) => {
  const last = response.headers
    .getSetCookie()
    .filter((line) => line.includes("session_token="))
    .at(-1);
  return decodeURIComponent(/session_token=([^;]*)/.exec(last ?? "")?.[1] ?? "").split(".")[0] ?? "";
};

/** Suspend an account since a minute ago, until `until` or for good. */
async function suspend(id: string, until: number | null): Promise<void> {
  await env.DB.prepare("update pithy_auth_users set suspended_at = ?, suspended_until = ? where id = ?")
    .bind(Date.now() - 60_000, until, id)
    .run();
}

describe("a guest signs in with a provider's id token", () => {
  test("gains the email, keeps its id, and the provider is attached to it", async () => {
    const app = guestApp(env, { config: { google: { enabled: true } } });
    const guest = await app.guest();
    const token = await googleToken({ sub: "g-1", email: "Ada@example.test", email_verified: true });
    const answer = await app.post(
      "/auth/sign-in/social",
      { provider: "google", idToken: { token } },
      { token: guest.token },
    );
    expect(answer.status).toBe(200);
    expect(await answer.json()).toMatchObject({ user: { id: guest.id, email: "ada@example.test" } });
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 0, email_verified: 1 });
    expect(await countOf(env, "users")).toBe(1);
    expect(await countOf(env, "accounts", `user_id = '${guest.id}' and provider_id = 'google'`)).toBe(1);
  });

  test("joins the account that email already has, and the hook is given both ids", async () => {
    const mergeGuest = vi.fn<NonNullable<AuthWiring["mergeGuest"]>>(async () => undefined);
    const app = guestApp(env, { config: { google: { enabled: true } }, wiring: { mergeGuest } });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    const token = await googleToken({ sub: "g-1", email: "ada@example.test", email_verified: true });
    const answer = await app.post(
      "/auth/sign-in/social",
      { provider: "google", idToken: { token } },
      { token: guest.token },
    );
    expect(await answer.json()).toMatchObject({ user: { id: owner.id } });
    expect(mergeGuest.mock.calls.map(([merge]) => merge)).toEqual([{ guestId: guest.id, accountId: owner.id }]);
    expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
  });

  test("an email the provider has not verified changes nothing", async () => {
    const app = guestApp(env, { config: { google: { enabled: true } } });
    const guest = await app.guest();
    const token = await googleToken({ sub: "g-1", email: "ada@example.test", email_verified: false });
    const answer = await app.post(
      "/auth/sign-in/social",
      { provider: "google", idToken: { token } },
      { token: guest.token },
    );
    expect(answer.status).toBeGreaterThanOrEqual(400);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, email_verified: 0, deleted_at: null });
    expect(await countOf(env, "users")).toBe(1);
  });
});

describe("a guest signs in with a provider's redirect, on the web", () => {
  test("gains the email and keeps its id", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    const landed = await redirectSignIn(app, { token: guest.token });
    expect(landed.headers.get("location")).toBe(WEB);
    expect(await holderOf(tokenIn(landed))).toBe(guest.id);
    expect(await userRow(env, guest.id)).toMatchObject({ email: "ada@example.test", is_guest: 0, name: "Ada" });
    expect(await countOf(env, "users")).toBe(1);
  });

  test("does so even where the provider may open no account: this one is open already", async () => {
    const app = guestApp(env, { config: { github: { enabled: true, allowSignUp: false } } });
    const guest = await app.guest();
    expect(await holderOf(tokenIn(await redirectSignIn(app, { token: guest.token })))).toBe(guest.id);
  });

  test("joins an account that has the provider attached, whatever email the provider now says", async () => {
    const app = guestApp(env);
    const first = await redirectSignIn(app);
    const owner = await holderOf(tokenIn(first));
    app.github = { ...app.github, email: "moved@example.test" };
    const guest = await app.guest();
    expect(await holderOf(tokenIn(await redirectSignIn(app, { token: guest.token })))).toBe(owner);
    expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
  });

  test("a failed hook sends the browser back with the code, and the guest is unchanged", async () => {
    const app = guestApp(env, {
      wiring: {
        mergeGuest: async () => {
          throw new Error("busy");
        },
      },
    });
    await app.signIn("ada@example.test");
    const guest = await app.guest();
    const landed = await redirectSignIn(app, { token: guest.token });
    expect(new URL(landed.headers.get("location") ?? "").searchParams.get("error")).toBe("auth/guest_merge_failed");
    expect(landed.headers.get("location")).not.toContain("busy");
    expect(tokenIn(landed)).toBe("");
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
    expect(await holderOf(guest.token)).toBe(guest.id);
  });

  test("an unverified email gets the same neutral refusal whether or not it has an account", async () => {
    const app = guestApp(env);
    app.github = { ...app.github, emailVerified: false };
    const guest = await app.guest();
    const nobody = (await redirectSignIn(app, { token: guest.token })).headers.get("location");
    await app.signIn("ada@example.test");
    const somebody = (await redirectSignIn(app, { token: guest.token })).headers.get("location");
    expect(nobody).toContain("error=");
    expect(somebody).toBe(nobody);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });

  test("a guest id the caller writes into the state names nobody", async () => {
    const app = guestApp(env);
    const victim = await app.guest();
    const started = await app.post("/auth/sign-in/social", {
      provider: "github",
      callbackURL: WEB,
      additionalData: { pithyGuestId: victim.id, serverContext: { pithyGuestId: victim.id } },
    });
    const landed = await comeBack(app, (await started.json<{ url: string }>()).url, cookiesOf(started));
    expect(await holderOf(tokenIn(landed))).not.toBe(victim.id);
    expect(await userRow(env, victim.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });
});

describe("a guest whose session is a cookie", () => {
  test.each(["added", "joined"])("comes back from the provider signed in: %s", async (outcome) => {
    const app = guestApp(env);
    const owner = outcome === "joined" ? await app.signIn("ada@example.test") : null;
    const opened = await app.post("/auth/sign-in/anonymous", {});
    const { user } = await opened.json<{ user: { id: string } }>();
    const landed = await redirectSignIn(app, { cookie: cookiesOf(opened) });
    expect(landed.headers.get("location")).toBe(WEB);
    expect(await holderOf(sessionCookie(landed))).toBe(owner?.id ?? user.id);
  });
});

describe("a guest suspended while it is at the provider", () => {
  test.each(["unclaimed", "claimed"])("is refused and unchanged, with the email %s", async (email) => {
    const mergeGuest = vi.fn(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    if (email === "claimed") await app.signIn("ada@example.test");
    const guest = await app.guest();
    const users = await countOf(env, "users");
    const started = await app.post(
      "/auth/sign-in/social",
      { provider: "github", callbackURL: WEB },
      { token: guest.token },
    );
    await suspend(guest.id, null);
    const landed = await comeBack(app, (await started.json<{ url: string }>()).url, cookiesOf(started));
    expect(new URL(landed.headers.get("location") ?? "").searchParams.get("error")).toBe("auth/account_suspended");
    expect(sessionCookie(landed)).toBe("");
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, email_verified: 0, deleted_at: null });
    expect(await countOf(env, "users")).toBe(users);
    expect(app.events).toContainEqual(
      expect.objectContaining({ outcome: "denied", metadata: { reason: "auth/account_suspended" } }),
    );
  });

  test("and one whose suspension has run out is a guest like any other", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    const started = await app.post(
      "/auth/sign-in/social",
      { provider: "github", callbackURL: WEB },
      { token: guest.token },
    );
    await suspend(guest.id, Date.now() - 1000);
    const landed = await comeBack(app, (await started.json<{ url: string }>()).url, cookiesOf(started));
    expect(await holderOf(sessionCookie(landed))).toBe(guest.id);
  });
});

describe("a guest links a provider", () => {
  test("is a sign-in, however long ago the guest was opened", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    await env.DB.prepare("update pithy_auth_sessions set authenticated_at = '2020-01-01T00:00:00.000Z'").run();
    const landed = await redirectSignIn(app, { token: guest.token, path: "/auth/link-social" });
    expect(await holderOf(tokenIn(landed))).toBe(guest.id);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 0 });
  });

  test("and an account with an email still needs its recent sign-in", async () => {
    const app = guestApp(env);
    const full = await app.signIn("full@example.test");
    await env.DB.prepare("update pithy_auth_sessions set authenticated_at = '2020-01-01T00:00:00.000Z'").run();
    const refused = await app.post(
      "/auth/link-social",
      { provider: "github", callbackURL: WEB },
      { token: full.token },
    );
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: { code: "auth/session_not_fresh" } });
  });
});

describe("a guest signs in with a provider from a native app", () => {
  test("keeps its id: nobody is created until the app trades the code with the guest's token", async () => {
    const app = guestApp(env);
    const guest = await app.guest("phone-1");
    const code = await nativeCode(app);
    expect(await countOf(env, "users")).toBe(1);
    expect(await countOf(env, "sessions")).toBe(1);

    const traded = await trade(app, code, {
      token: guest.token,
      headers: { "x-pithy-device-id": "phone-1", "x-pithy-platform": "ios" },
    });
    expect(traded.status).toBe(200);
    const { token } = await traded.json<{ token: string }>();
    expect(await holderOf(token)).toBe(guest.id);
    expect(await userRow(env, guest.id)).toMatchObject({ email: "ada@example.test", is_guest: 0 });
    expect(await holderOf(guest.token)).toBeUndefined();
    expect(traded.headers.get("set-cookie")).toBeNull();
    const devices = await app.get("/auth/devices", { token });
    expect(await devices.json()).toMatchObject({ devices: [{ id: "phone-1" }] });
  });

  test("the identity waits encrypted: neither the email nor a provider token is readable in its row", async () => {
    const app = guestApp(env);
    await nativeCode(app);
    const rows = await env.DB.prepare("select * from pithy_auth_verifications").all();
    const stored = JSON.stringify(rows.results);
    expect(stored).toContain("pithy-handoff");
    expect(stored).not.toContain("ada@example.test");
    expect(stored).not.toContain("gho_test");
  });

  test("joins the account that has the email, and ends the guest", async () => {
    const mergeGuest = vi.fn<NonNullable<AuthWiring["mergeGuest"]>>(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    const code = await nativeCode(app);
    expect(mergeGuest).not.toHaveBeenCalled();
    const traded = await trade(app, code, { token: guest.token });
    expect(await holderOf((await traded.json<{ token: string }>()).token)).toBe(owner.id);
    expect(mergeGuest.mock.calls.map(([merge]) => merge)).toEqual([{ guestId: guest.id, accountId: owner.id }]);
    expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
    expect(app.events).toContainEqual(expect.objectContaining({ action: AuthAuditActions.guestMerged }));
  });

  test("a failed hook keeps the guest and its session, and leaves no other session behind", async () => {
    const app = guestApp(env, {
      wiring: {
        mergeGuest: async () => {
          throw new Error("busy");
        },
      },
    });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    const code = await nativeCode(app);
    const refused = await trade(app, code, { token: guest.token });
    expect(refused.status).toBe(500);
    expect(await refused.json()).toMatchObject({ error: { code: "auth/guest_merge_failed" } });
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
    expect(await holderOf(guest.token)).toBe(guest.id);
    expect(await countOf(env, "sessions", `user_id = '${owner.id}'`)).toBe(1);
  });

  test("with no credential the code opens an ordinary account, once", async () => {
    const app = guestApp(env);
    const code = await nativeCode(app);
    const traded = await trade(app, code);
    const userId = await holderOf((await traded.json<{ token: string }>()).token);
    expect(await userRow(env, String(userId))).toMatchObject({ email: "ada@example.test", is_guest: 0, name: "Ada" });
    expect((await trade(app, code)).status).toBe(400);
    expect(await countOf(env, "users")).toBe(1);
  });

  test("a wrong verifier opens nobody and spends the code", async () => {
    const app = guestApp(env);
    const code = await nativeCode(app);
    const wrong = await app.post("/auth/handoff", { code, verifier: "a".repeat(43) });
    expect(wrong.status).toBe(400);
    expect((await trade(app, code)).status).toBe(400);
    expect(await countOf(env, "users")).toBe(0);
  });

  test("a guest's cookie is not the app's word: the trade takes no guest from it", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    await app.signIn("ada@example.test");
    const opened = await app.post("/auth/sign-in/anonymous", {});
    const { user } = await opened.json<{ user: { id: string } }>();
    const code = await nativeCode(app);
    expect((await trade(app, code, { headers: { cookie: cookiesOf(opened) } })).status).toBe(200);
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, user.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });

  test("a provider that may open no account opens none without a guest, and still serves one", async () => {
    const app = guestApp(env, { config: { github: { enabled: true, allowSignUp: false } } });
    const guest = await app.guest();
    const refused = await trade(app, await nativeCode(app));
    expect(refused.status).toBe(403);
    expect(await countOf(env, "users")).toBe(1);
    const traded = await trade(app, await nativeCode(app), { token: guest.token });
    expect(await holderOf((await traded.json<{ token: string }>()).token)).toBe(guest.id);
  });

  test("an account with an email that trades a code is signed in there, and kept", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    await app.signIn("ada@example.test");
    const other = await app.signIn("other@example.test");
    expect((await trade(app, await nativeCode(app), { token: other.token })).status).toBe(200);
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, other.id)).toMatchObject({ deleted_at: null });
  });
});

/** What a guest's sign-in came to: the session it opened, or the code it was refused with. */
type Outcome = { token: string | null; refused: string | null };
type Way = (app: GuestApp, token: string | undefined, headers?: Record<string, string>) => Promise<Outcome>;

const withIdToken =
  (path: string): Way =>
  async (app, token, headers) => {
    const idToken = { token: await googleToken({ sub: "g-1", email: "ada@example.test", email_verified: true }) };
    const answer = await app.post(path, { provider: "google", idToken }, { token, headers });
    const body = await answer.json<{ token?: string; error?: { code: string } }>();
    return { token: body.token ?? null, refused: body.error?.code ?? null };
  };

const byIdToken = withIdToken("/auth/sign-in/social");
const byLink = withIdToken("/auth/link-social");

/** The code a redirect carries back, or null when it carries none or the answer is no redirect at all. */
const errorIn = (landed: Response) => {
  const location = landed.headers.get("location");
  return location === null ? null : new URL(location).searchParams.get("error");
};

const byRedirect: Way = async (app, token, headers) => {
  const started = await app.post("/auth/sign-in/social", { provider: "github", callbackURL: WEB }, { token });
  const landed = await comeBack(app, (await started.json<{ url: string }>()).url, cookiesOf(started), headers);
  return { token: tokenIn(landed) || null, refused: errorIn(landed) };
};

const byPhone: Way = async (app, token, headers) => {
  const landed = await nativeCallback(app, headers);
  const refused = errorIn(landed);
  if (refused) return { token: null, refused };
  const code = new URL(landed.headers.get("location") ?? "").searchParams.get(HANDOFF_CODE_PARAM) ?? "";
  const body = await (await trade(app, code, { token, headers })).json<{ token?: string; error?: { code: string } }>();
  return { token: body.token ?? null, refused: body.error?.code ?? null };
};

/** Every way a guest joins an account through a provider. */
const WAYS: [string, Way][] = [
  ["an id token", byIdToken],
  ["a link call", byLink],
  ["the browser redirect", byRedirect],
  ["the phone handoff", byPhone],
];

const attachments = async () =>
  (await env.DB.prepare("select * from pithy_auth_accounts order by id").all<{ id: string; user_id: string }>())
    .results;

/** What Better Auth writes again on every sign-in from a provider the account already has. */
const REFRESHED = [
  "access_token",
  "refresh_token",
  "id_token",
  "access_token_expires_at",
  "refresh_token_expires_at",
  "updated_at",
];

/** The attached providers without {@link REFRESHED}: every column a sign-in leaves alone. */
const settled = async () =>
  (await attachments()).map((row) =>
    Object.fromEntries(Object.entries(row).filter(([column]) => !REFRESHED.includes(column))),
  );

describe.each(WAYS)("a guest that joins an account through %s", (_, signIn) => {
  const both = { google: { enabled: true }, github: { enabled: true } } as const;

  /** An account, with the provider on it or not, and a guest beside it. */
  async function meet(mergeGuest: NonNullable<AuthWiring["mergeGuest"]>, attached = false) {
    const app = guestApp(env, { config: both, wiring: { mergeGuest } });
    const owner = await app.signIn("ada@example.test");
    // With nobody signed in, `/link-social` links nothing, so an id token attaches the same identity.
    if (attached) await (signIn === byLink ? byIdToken : signIn)(app, undefined);
    expect(await attachments()).toHaveLength(attached ? 1 : 0);
    const guest = await app.guest();
    await app.unthrottle();
    return { app, owner, guest };
  }

  /** A hook that gives the guest an email of its own, so the kit may no longer delete it. */
  const keepingTheGuest: NonNullable<AuthWiring["mergeGuest"]> = async ({ guestId }) => {
    await env.DB.prepare("update pithy_auth_users set email = 'own@example.test', is_guest = 0 where id = ?")
      .bind(guestId)
      .run();
  };

  test.each([false, true])(
    "changes nothing when the hook refuses, and trying again works (provider attached: %s)",
    async (attached) => {
      const mergeGuest = vi.fn<NonNullable<AuthWiring["mergeGuest"]>>(async () => undefined);
      const { app, owner, guest } = await meet(mergeGuest, attached);
      const before = await attachments();
      const sessions = await countOf(env, "sessions");

      mergeGuest.mockRejectedValueOnce(new Error("ask the person first"));
      expect(await signIn(app, guest.token)).toEqual({ token: null, refused: "auth/guest_merge_failed" });
      expect(mergeGuest).toHaveBeenCalledTimes(1);
      expect(await attachments()).toEqual(before);
      expect(await countOf(env, "sessions")).toBe(sessions);
      expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
      expect((await app.get("/auth/devices", { token: guest.token })).status).toBe(200);

      await app.unthrottle();
      const { token } = await signIn(app, guest.token);
      expect(await holderOf(String(token))).toBe(owner.id);
      expect(mergeGuest).toHaveBeenCalledTimes(2);
      expect(await countOf(env, "accounts", `user_id = '${owner.id}'`)).toBe(1);
      expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
    },
  );

  test.each([false, true])(
    "runs the hook once, before the provider is linked and the session opens (provider attached: %s)",
    async (attached) => {
      const seen: unknown[] = [];
      const { app, owner, guest } = await meet(async (merge) => {
        seen.push({ ...merge, accounts: await attachments(), sessions: await countOf(env, "sessions") });
      }, attached);
      const accounts = await attachments();
      const sessions = await countOf(env, "sessions");
      const { token } = await signIn(app, guest.token);
      expect(seen).toEqual([{ guestId: guest.id, accountId: owner.id, accounts, sessions }]);
      expect(await holderOf(String(token))).toBe(owner.id);
    },
  );

  test.each([false, true])(
    "takes back only what it added when the guest cannot be deleted (provider attached: %s)",
    async (attached) => {
      const { app, owner, guest } = await meet(keepingTheGuest, attached);
      const before = await settled();
      const sessions = await countOf(env, "sessions", `user_id = '${owner.id}'`);
      expect(await signIn(app, guest.token)).toEqual({ token: null, refused: "auth/guest_merge_failed" });
      // Better Auth stores the newer tokens before it opens the session, and a sign-in undone after that keeps them.
      expect(await settled()).toEqual(before);
      expect(await countOf(env, "sessions", `user_id = '${owner.id}'`)).toBe(sessions);
      expect(await userRow(env, guest.id)).toMatchObject({ deleted_at: null });
    },
  );

  test.each([
    ["suspended_at", "auth/account_suspended", false],
    ["suspended_at", "auth/account_suspended", true],
    ["deleted_at", "auth/account_deleted", false],
    ["deleted_at", "auth/account_deleted", true],
  ])(
    "is refused by an account with %s set, with %s and no hook (provider attached: %s)",
    async (column, code, attached) => {
      const mergeGuest = vi.fn(async () => undefined);
      const { app, owner, guest } = await meet(mergeGuest, attached);
      await env.DB.prepare(`update pithy_auth_users set ${column} = ?, purge_after = ? where id = ?`)
        .bind(Date.now() - 1000, Date.now() + 1e9, owner.id)
        .run();
      const before = await attachments();
      expect(await signIn(app, guest.token)).toEqual({ token: null, refused: code });
      expect(mergeGuest).not.toHaveBeenCalled();
      expect(await attachments()).toEqual(before);
      expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
      expect(await holderOf(guest.token)).toBe(guest.id);
    },
  );

  test("stays behind when the account is suspended and the sign-in is only to delete it", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    const { app, owner, guest } = await meet(mergeGuest);
    await suspend(owner.id, null);
    const { token } = await signIn(app, guest.token, { "x-pithy-intent": "delete-account" });
    expect(await holderOf(String(token))).toBe(owner.id);
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });

  test("takes the provider back when the device cannot be registered", async () => {
    const { app, guest } = await meet(async () => undefined);
    const sessions = await countOf(env, "sessions");
    // Dropped with its table before the next test.
    await env.DB.prepare(
      "create trigger no_devices before insert on pithy_auth_devices begin select raise(abort, 'd1 down'); end",
    ).run();
    const { token } = await signIn(app, guest.token, { "x-pithy-device-id": "phone-1", "x-pithy-platform": "ios" });
    expect(token).toBeNull();
    expect(app.events).toContainEqual(expect.objectContaining({ action: AuthAuditActions.oauthLinked }));
    expect(await attachments()).toEqual([]);
    expect(await countOf(env, "sessions")).toBe(sessions);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });

  test("takes the provider back when the account is suspended while the hook runs", async () => {
    const { app, owner, guest } = await meet(async ({ accountId }) => suspend(accountId, null));
    expect(await signIn(app, guest.token)).toEqual({ token: null, refused: "auth/account_suspended" });
    expect(await attachments()).toEqual([]);
    expect(await countOf(env, "users", `id = '${owner.id}'`)).toBe(1);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });
});

test("a guest whose email has a suspended account hears what anybody signing in to it does", async () => {
  const app = guestApp(env, { config: { google: { enabled: true } } });
  const owner = await app.signIn("ada@example.test");
  const guest = await app.guest();
  await suspend(owner.id, null);
  await env.DB.prepare(
    "insert into pithy_auth_user_lifecycle (user_id, action, actor_type, actor_id, reason, created_at) values (?, 'suspended', 'user', 'x', 'Chargeback on order 9', 1)",
  )
    .bind(owner.id)
    .run();
  const described = async (token?: string) => {
    const landed = new URL((await redirectSignIn(app, { token })).headers.get("location") ?? "");
    return landed.search;
  };
  const asGuest = await described(guest.token);
  expect(new URLSearchParams(asGuest).get("error_description")).toContain("Chargeback on order 9");
  expect(asGuest).toBe(await described());

  const idToken = { token: await googleToken({ sub: "g-1", email: "ada@example.test", email_verified: true }) };
  const answered = async (token?: string) =>
    (await app.post("/auth/sign-in/social", { provider: "google", idToken }, { token })).json();
  await app.unthrottle();
  const answer = await answered(guest.token);
  expect(JSON.stringify(answer)).toContain("Chargeback on order 9");
  expect(answer).toEqual(await answered());
});

describe("a guest trading the code of a plugin's own redirect", () => {
  /** A plugin that signs an account in and sends the browser to the app's link, as a provider it brings would. */
  const signsIn = (userId: string): BetterAuthPlugin => ({
    id: "own-provider",
    endpoints: {
      land: createAuthEndpoint("/own/callback", { method: "GET" }, async (ctx) => {
        const user = await ctx.context.internalAdapter.findUserById(userId);
        if (!user) throw new Error("the test's account is gone");
        await setSessionCookie(ctx, { session: await ctx.context.internalAdapter.createSession(userId), user });
        throw ctx.redirect(APP_LINK);
      }),
    },
  });

  test.each([false, true])("joins that account, or stays when the hook refuses (refuses: %s)", async (refuses) => {
    const mergeGuest = vi.fn<NonNullable<AuthWiring["mergeGuest"]>>(async () => {
      if (refuses) throw new Error("ask the person first");
    });
    const owner = await guestApp(env).signIn("ada@example.test");
    const app = guestApp(env, { config: { plugins: [signsIn(owner.id)] }, wiring: { mergeGuest } });
    const guest = await app.guest();
    const landed = await app.get("/auth/own/callback");
    const code = new URL(landed.headers.get("location") ?? "").searchParams.get(HANDOFF_CODE_PARAM) ?? "";
    const traded = await trade(app, code, { token: guest.token });
    expect(traded.status).toBe(refuses ? 500 : 200);
    expect(mergeGuest.mock.calls.map(([merge]) => merge)).toEqual([{ guestId: guest.id, accountId: owner.id }]);
    expect((await userRow(env, guest.id))?.deleted_at === null).toBe(refuses);
    expect(await countOf(env, "sessions", `user_id = '${owner.id}'`)).toBe(refuses ? 1 : 2);
  });
});

describe("a native sign-in to an account that exists, with guests on", () => {
  test("adds the provider at the trade, and never on the callback alone", async () => {
    const app = guestApp(env);
    const owner = await app.signIn("ada@example.test");
    const code = await nativeCode(app);
    expect(await attachments()).toEqual([]);
    const { token } = await (await trade(app, code)).json<{ token: string }>();
    expect(await holderOf(token)).toBe(owner.id);
    expect(await attachments()).toMatchObject([{ user_id: owner.id, provider_id: "github" }]);
  });

  test("an unverified email still opens the account its provider is on, for a guest as for anybody", async () => {
    const app = guestApp(env);
    const owner = await app.signIn("ada@example.test");
    await trade(app, await nativeCode(app));
    app.github = { ...app.github, email: "new@example.test", emailVerified: false };
    const guest = await app.guest();
    for (const token of [undefined, guest.token]) {
      const traded = await trade(app, await nativeCode(app), { token });
      expect(await holderOf((await traded.json<{ token: string }>()).token)).toBe(owner.id);
    }
    expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
  });
});

describe("a guest app that trades the code of a mailed link", () => {
  test("is signed in to the link's account, and no guest is merged or deleted", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    const app = guestApp(env, {
      config: { trustedOrigins: ["http://localhost", "https://app.example.test"] },
      wiring: { mergeGuest },
    });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    await app.unthrottle();
    const callbackURL = `https://app.example.test/auth/callback?${HANDOFF_CHALLENGE_PARAM}=${CHALLENGE}`;
    await app.post("/auth/sign-in/magic-link", { email: "ada@example.test", callbackURL });
    const link = new URL(String(app.mail.at(-1)?.payload.url));
    const opened = await app.get(`${link.pathname}${link.search}`);
    const code = new URL(opened.headers.get("location") ?? "").searchParams.get(HANDOFF_CODE_PARAM) ?? "";
    const traded = await trade(app, code, { token: guest.token });
    expect(traded.status).toBe(200);
    expect(await holderOf((await traded.json<{ token: string }>()).token)).toBe(owner.id);
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
    expect(await holderOf(guest.token)).toBe(guest.id);
  });
});

describe("with guests off", () => {
  test("a native sign-in opens its account at the callback, as it always has", async () => {
    const app = guestApp(env, { config: { methods: {} } });
    await nativeCode(app);
    expect(await countOf(env, "users")).toBe(1);
  });
});
