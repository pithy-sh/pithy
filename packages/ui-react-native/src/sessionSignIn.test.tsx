// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { decodeAttestation } from "@pithy-sh/auth/src/attestation/wire";
import { BEARER_STORAGE_KEY } from "@pithy-sh/auth/src/client/bearer";
import { AUTH_DISABLED } from "@pithy-sh/ui-core/src/config";
import { act, renderHook, waitFor } from "@testing-library/react";
import { Platform } from "react-native";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { linking } from "../testing/expo-linking";
import { secureStore } from "../testing/expo-secure-store";

const links = vi.hoisted(() => ({ universal: null as string | null }));

vi.mock("../templates/src/pithy-config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../templates/src/pithy-config")>()),
  authConfig: { ...AUTH_DISABLED, enabled: true, attestation: { mode: "test" } },
  get universalLinkOrigin() {
    return links.universal;
  },
}));

const ORIGIN = "http://localhost:8787";

interface Call {
  url: string;
  init: RequestInit & { headers?: Record<string, string> };
}

let calls: Call[] = [];
let answer: (url: string, init: Call["init"]) => { status: number; body: unknown };

const json = (status: number, body: unknown) => ({ status, body });

beforeEach(() => {
  calls = [];
  links.universal = null;
  answer = (url) => {
    if (url.endsWith("/get-session")) return json(200, { user: { id: "u1", email: "ada@example.com" } });
    if (url.endsWith("/handoff")) return json(200, { token: "traded-token", expiresAt: "2999-01-01T00:00:00Z" });
    if (url.endsWith("/sign-in/social")) return json(200, { redirect: false, token: "id-token-session", user: {} });
    return json(200, {});
  };
  vi.stubGlobal("fetch", async (url: string, init: Call["init"]) => {
    calls.push({ url, init });
    const { status, body } = answer(url, init);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
});

const os = Platform.OS;
afterEach(() => {
  Platform.OS = os;
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function load(platform: "ios" | "android" | "web") {
  Platform.OS = platform;
  return import("../templates/src/session");
}

/** The base64url SHA-256 of `text`, as RFC 7636's S256 computes it. */
async function s256(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

describe("a redirect sign-in on a phone", () => {
  test("returns to the app's own link carrying the challenge of a verifier only the app holds", async () => {
    const session = await load("ios");
    const callbackURL = await session.beginHandoff("/callback");
    expect(callbackURL.startsWith(`${linking.scheme}://callback?handoff_challenge=`)).toBe(true);
    const verifier = secureStore.items.get(session.HANDOFF_VERIFIER_KEY);
    expect(verifier).toBeTruthy();
    const challenge = decodeURIComponent(callbackURL.split("handoff_challenge=")[1] ?? "");
    expect(challenge).toBe(await s256(verifier ?? ""));
  });

  test("keeps a resume target on the link, ahead of the challenge", async () => {
    const session = await load("android");
    const callbackURL = await session.beginHandoff("/callback?resume=%2Fauth%2Fx");
    expect(callbackURL).toMatch(/^pithyapp:\/\/callback\?resume=%2Fauth%2Fx&handoff_challenge=/);
  });

  test("trades the code and the verifier once, adopts the token, and forgets the verifier", async () => {
    const session = await load("ios");
    await session.beginHandoff("/callback");
    const verifier = secureStore.items.get(session.HANDOFF_VERIFIER_KEY);
    const [first, second] = await Promise.all([
      session.completeHandoff("one-time"),
      session.completeHandoff("one-time"),
    ]);
    expect(first).toEqual({ ok: true });
    expect(second).toEqual({ ok: true });
    const trades = calls.filter((call) => call.url === `${ORIGIN}/auth/handoff`);
    expect(trades).toHaveLength(1);
    expect(JSON.parse(String(trades[0]?.init.body))).toEqual({ code: "one-time", verifier });
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("traded-token");
    expect(secureStore.items.has(session.HANDOFF_VERIFIER_KEY)).toBe(false);
    expect(calls.at(-1)?.init.headers?.authorization).toBe("Bearer traded-token");
  });

  test("a code with no sign-in waiting for it is refused without asking the Worker", async () => {
    const session = await load("ios");
    expect(await session.completeHandoff("stray")).toEqual({ ok: false, code: session.NO_HANDOFF });
    expect(calls).toEqual([]);
  });

  test("a refused trade says why, and stores no session", async () => {
    answer = () =>
      json(400, { error: { code: "auth/handoff_invalid", message: "That sign-in link has expired.", action: null } });
    const session = await load("ios");
    await session.beginHandoff("/callback");
    expect(await session.completeHandoff("spent")).toEqual({ ok: false, code: "auth/handoff_invalid" });
    expect(secureStore.items.has(BEARER_STORAGE_KEY)).toBe(false);
  });

  test("a trade the Worker never heard can be tried again with the same code", async () => {
    let offline = true;
    const reach = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: Call["init"]) => {
      if (offline && url.endsWith("/handoff")) throw new TypeError("Network request failed");
      return reach(url, init);
    });
    const session = await load("ios");
    await session.beginHandoff("/callback");
    expect(await session.completeHandoff("one-time")).toEqual({ ok: false, code: "client/unreachable" });
    offline = false;
    expect(await session.completeHandoff("one-time")).toEqual({ ok: true });
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("traded-token");
  });

  test("a trade that throws is not kept: the same code is traded again", async () => {
    let broken = true;
    vi.doMock("@pithy-sh/auth/src/client/handoff", async (importOriginal) => {
      const actual = await importOriginal<typeof import("@pithy-sh/auth/src/client/handoff")>();
      return {
        ...actual,
        exchangeHandoff: (...args: Parameters<typeof actual.exchangeHandoff>) => {
          if (!broken) return actual.exchangeHandoff(...args);
          broken = false;
          return Promise.reject(new Error("The trade broke."));
        },
      };
    });
    try {
      const session = await load("ios");
      await session.beginHandoff("/callback");
      await expect(session.completeHandoff("one-time")).rejects.toThrow("The trade broke.");
      expect(await session.completeHandoff("one-time")).toEqual({ ok: true });
      expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("traded-token");
    } finally {
      vi.doUnmock("@pithy-sh/auth/src/client/handoff");
    }
  });

  test("a trade the Worker refused stays refused: the code is not sent twice", async () => {
    answer = () =>
      json(400, { error: { code: "auth/handoff_invalid", message: "That sign-in link has expired.", action: null } });
    const session = await load("ios");
    await session.beginHandoff("/callback");
    expect(await session.completeHandoff("spent")).toEqual({ ok: false, code: "auth/handoff_invalid" });
    expect(await session.completeHandoff("spent")).toEqual({ ok: false, code: "auth/handoff_invalid" });
    expect(calls.filter((call) => call.url === `${ORIGIN}/auth/handoff`)).toHaveLength(1);
  });

  test("a stray link with a junk code does not cancel the sign-in waiting for its own code", async () => {
    answer = (url, init) => {
      if (url.endsWith("/handoff") && JSON.parse(String(init.body)).code !== "real") {
        return json(400, { error: { code: "auth/handoff_invalid", message: "Expired.", action: null } });
      }
      if (url.endsWith("/handoff")) return json(200, { token: "traded-token", expiresAt: "2999-01-01T00:00:00Z" });
      return json(200, { user: { id: "u1", email: "ada@example.com" } });
    };
    const session = await load("ios");
    await session.beginHandoff("/callback");
    const verifier = secureStore.items.get(session.HANDOFF_VERIFIER_KEY);
    expect(await session.completeHandoff("junk")).toEqual({ ok: false, code: "auth/handoff_invalid" });
    expect(secureStore.items.get(session.HANDOFF_VERIFIER_KEY)).toBe(verifier);
    expect(await session.completeHandoff("real")).toEqual({ ok: true });
    const trades = calls.filter((call) => call.url === `${ORIGIN}/auth/handoff`);
    expect(JSON.parse(String(trades.at(-1)?.init.body))).toEqual({ code: "real", verifier });
    expect(secureStore.items.has(session.HANDOFF_VERIFIER_KEY)).toBe(false);
  });

  test("returns to the universal link when the app has one, not the app's scheme", async () => {
    links.universal = "https://links.example.com";
    const session = await load("ios");
    const callbackURL = await session.beginHandoff("/callback?resume=%2Fauth%2Fx");
    expect(callbackURL).toMatch(/^https:\/\/links\.example\.com\/callback\?resume=%2Fauth%2Fx&handoff_challenge=/);
    expect(session.returnLink("/callback")).toBe("https://links.example.com/callback");
  });

  test("returns to the app's scheme when no universal link is set", async () => {
    const session = await load("ios");
    expect(session.returnLink("/callback")).toBe("pithyapp://callback");
  });

  test("an abandoned sign-in forgets its verifier", async () => {
    const session = await load("ios");
    await session.beginHandoff("/callback");
    await session.abandonHandoff();
    expect(secureStore.items.has(session.HANDOFF_VERIFIER_KEY)).toBe(false);
  });
});

describe("a native id-token sign-in", () => {
  test("posts the provider's token to the social route, with the device, and adopts the session", async () => {
    const session = await load("ios");
    expect(await session.signInWithIdToken("apple", { token: "identity", nonce: "raw" })).toEqual({ ok: true });
    const post = calls.find((call) => call.url === `${ORIGIN}/auth/sign-in/social`);
    expect(JSON.parse(String(post?.init.body))).toEqual({
      provider: "apple",
      idToken: { token: "identity", nonce: "raw" },
    });
    expect(post?.init.headers?.["x-pithy-platform"]).toBe("ios");
    expect(post?.init.credentials).toBe("omit");
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("id-token-session");
  });

  test("a refusal comes back with its code, and nothing is stored", async () => {
    answer = () => json(403, { error: { code: "auth/account_suspended", message: "Suspended.", action: null } });
    const session = await load("android");
    expect(await session.signInWithIdToken("google", { token: "id" })).toEqual({
      ok: false,
      code: "auth/account_suspended",
      reason: "Suspended.",
    });
    expect(secureStore.items.has(BEARER_STORAGE_KEY)).toBe(false);
  });

  test("Apple's name and address go with the token when Apple handed them over", async () => {
    const session = await load("ios");
    await session.signInWithIdToken("apple", {
      token: "identity",
      nonce: "raw",
      user: { name: { firstName: "Ada", lastName: "Lovelace" }, email: "ada@example.com" },
    });
    const post = calls.find((call) => call.url === `${ORIGIN}/auth/sign-in/social`);
    expect(JSON.parse(String(post?.init.body)).idToken.user).toEqual({
      name: { firstName: "Ada", lastName: "Lovelace" },
      email: "ada@example.com",
    });
  });

  test("an answer with no session in it is a sign-in that did not take", async () => {
    answer = () => json(200, { redirect: false });
    const session = await load("ios");
    const outcome = await session.signInWithIdToken("apple", { token: "identity" });
    expect(outcome.ok).toBe(false);
  });
});

const GUEST = { id: "g1", email: "x1@anonymous.placeholder.invalid", isAnonymous: true };

/** What the phone's secure store holds from an earlier launch. */
function stored(token: string): void {
  secureStore.items.set(BEARER_STORAGE_KEY, JSON.stringify({ token, expiresAt: null }));
}

/** The requests made to one auth route, in order. */
function sentTo(route: string): Call[] {
  return calls.filter((call) => call.url === `${ORIGIN}/auth${route}`);
}

describe("a guest account on first launch", () => {
  /** Who the Worker says holds each token. A token it does not know is nobody's. */
  let sessions: Record<string, unknown>;

  beforeEach(() => {
    sessions = { "guest-token": GUEST, "traded-token": { id: "u1", email: "ada@example.com" } };
    answer = (url, init) => {
      if (url.endsWith("/attestation/challenge")) return json(200, { challenge: "nonce", expiresAt: "2999-01-01" });
      if (url.endsWith("/sign-in/anonymous")) return json(200, { token: "guest-token", user: GUEST });
      if (url.endsWith("/handoff")) return json(200, { token: "traded-token", expiresAt: "2999-01-01T00:00:00Z" });
      const user = sessions[String(init.headers?.authorization).replace("Bearer ", "")];
      return json(200, user ? { user } : null);
    };
  });

  test("opens one, attested, and holds its token", async () => {
    const session = await load("ios");
    expect(await session.signInAsGuest()).toEqual({ ok: true });
    const [opened] = sentTo("/sign-in/anonymous");
    expect(opened?.init.body).toBe("{}");
    expect(decodeAttestation(String(opened?.init.headers?.["x-pithy-attestation"]))).toMatchObject({
      ok: true,
      value: { platform: "ios", challenge: "nonce" },
    });
    expect(opened?.init.headers?.["x-pithy-device-id"]).toBeTruthy();
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("guest-token");
  });

  test("keeps the session an earlier launch stored, and opens nothing", async () => {
    stored("earlier-token");
    sessions["earlier-token"] = { id: "u1", email: "ada@example.com" };
    const session = await load("ios");
    expect(await session.signInAsGuest()).toEqual({ ok: true });
    expect(sentTo("/sign-in/anonymous")).toEqual([]);
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("earlier-token");
  });

  test("keeps the stored session when the Worker cannot be reached to ask about it", async () => {
    stored("earlier-token");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Network request failed");
    });
    const session = await load("android");
    expect(await session.signInAsGuest()).toEqual({ ok: true });
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("earlier-token");
  });

  describe("whose account is suspended", () => {
    const UNTIL = "2030-01-02T03:04:05.000Z";
    const refuse = (message: string, params?: Record<string, unknown>) => {
      answer = (url) =>
        url.endsWith("/sign-in/anonymous")
          ? json(200, { token: "another-guest", user: GUEST })
          : json(403, {
              error: { code: "auth/account_suspended", status: 403, message, ...(params ? { params } : {}) },
            });
    };

    test.each(["ios", "android", "web"] as const)(
      "is told why on %s, and no other account is opened",
      async (platform) => {
        if (platform !== "web") stored("guest-token");
        refuse("Under review.", { guest: true, suspendedUntil: UNTIL });
        const session = await load(platform);
        const refused = { ok: false, code: "auth/account_suspended", reason: "Under review.", suspendedUntil: UNTIL };
        expect(await session.signInAsGuest()).toEqual(refused);
        expect(await session.signInAsGuest()).toEqual(refused);
        expect(sentTo("/sign-in/anonymous")).toEqual([]);
        if (platform !== "web") expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("guest-token");
      },
    );

    test("is told neither a reason nor an end the Worker did not give", async () => {
      stored("guest-token");
      refuse("This account is suspended.", { guest: true });
      const session = await load("ios");
      expect(await session.signInAsGuest()).toEqual({ ok: false, code: "auth/account_suspended" });
    });

    test("is back in the same account with the same token when the suspension ends", async () => {
      stored("guest-token");
      const back = answer;
      refuse("Under review.", { guest: true });
      const session = await load("ios");
      expect((await session.signInAsGuest()).ok).toBe(false);
      answer = back;
      sessions["guest-token"] = GUEST;
      expect(await session.signInAsGuest()).toEqual({ ok: true });
      expect(sentTo("/sign-in/anonymous")).toEqual([]);
      expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("guest-token");
    });
  });

  test("a deleted account is told so, and keeps nothing opened over it", async () => {
    stored("gone-token");
    answer = () =>
      json(403, { error: { code: "auth/account_deleted", status: 403, message: "This account is deleted." } });
    const session = await load("ios");
    expect(await session.signInAsGuest()).toEqual({ ok: false, code: "auth/account_deleted" });
    expect(sentTo("/sign-in/anonymous")).toEqual([]);
  });

  test("opens one when the Worker says the stored session has ended", async () => {
    stored("dead-token");
    const session = await load("ios");
    expect(await session.signInAsGuest()).toEqual({ ok: true });
    expect(sentTo("/sign-in/anonymous")[0]?.init.headers?.authorization).toBeUndefined();
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("guest-token");
  });

  test("opens nothing while the secure store cannot be read, and keeps the stored session once it can", async () => {
    stored("earlier-token");
    sessions["earlier-token"] = GUEST;
    secureStore.failing = true;
    const session = await load("ios");
    expect(await session.signInAsGuest()).toEqual({ ok: false, code: session.STORE_UNREADABLE });
    expect(calls).toEqual([]);
    secureStore.failing = false;
    expect(await session.signInAsGuest()).toEqual({ ok: true });
    expect(sentTo("/sign-in/anonymous")).toEqual([]);
    expect(sentTo("/get-session")[0]?.init.headers?.authorization).toBe("Bearer earlier-token");
  });

  test("the suspended screen is told nothing of the account while the secure store cannot be read", async () => {
    stored("guest-token");
    secureStore.failing = true;
    const session = await load("ios");
    const { result } = renderHook(() => session.useHeldAccount());
    await waitFor(() => expect(result.current.failure?.message).toBe(session.STORE_UNREADABLE));
    expect(result.current.account).toBeNull();
    expect(calls).toEqual([]);
    secureStore.failing = false;
    act(() => result.current.check());
    await waitFor(() => expect(result.current.back).toBe(true));
    expect(result.current.account).toMatchObject({ guest: true, live: true });
  });

  test("calls at once open one account between them", async () => {
    const session = await load("ios");
    expect(await Promise.all([session.signInAsGuest(), session.signInAsGuest()])).toEqual([{ ok: true }, { ok: true }]);
    expect(sentTo("/sign-in/anonymous")).toHaveLength(1);
  });

  test("a refusal comes back with its code, stores nothing, and can be tried again", async () => {
    const take = answer;
    answer = (url, init) =>
      url.endsWith("/sign-in/anonymous")
        ? json(403, { error: { code: "auth/attestation_failed", message: "No.", action: null } })
        : take(url, init);
    const session = await load("ios");
    expect(await session.signInAsGuest()).toEqual({ ok: false, code: "auth/attestation_failed" });
    expect(secureStore.items.has(BEARER_STORAGE_KEY)).toBe(false);
    answer = take;
    expect(await session.signInAsGuest()).toEqual({ ok: true });
  });

  test("never replaces an account signed in to while the guest was being opened", async () => {
    const session = await load("ios");
    const { transport } = await import("../templates/src/transport");
    const reach = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string, init: Call["init"]) => {
      if (url.endsWith("/sign-in/anonymous")) await transport.adopt("ada-token");
      return reach(url, init);
    });
    expect(await session.signInAsGuest()).toEqual({ ok: true });
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("ada-token");
  });

  test("on the web keeps the cookie's session, and otherwise opens one through the page's humanity check", async () => {
    let user: unknown = { id: "u1", email: "ada@example.com" };
    answer = (url) => {
      if (url.endsWith("/get-session")) return json(200, user ? { user } : null);
      return json(200, { token: "guest-token", user: GUEST });
    };
    const session = await load("web");
    const gate = (body: Record<string, unknown>) => ({
      body: { ...body, "cf-turnstile-response": "tok" },
      headers: {},
    });
    expect(await session.signInAsGuest({ gate })).toEqual({ ok: true });
    expect(calls.map((call) => call.url)).toEqual(["/auth/get-session"]);
    user = null;
    expect(await session.signInAsGuest({ gate })).toEqual({ ok: true });
    expect(calls.at(-1)?.url).toBe("/auth/sign-in/anonymous");
    expect(calls.at(-1)?.init.body).toBe('{"cf-turnstile-response":"tok"}');
    expect(secureStore.items.size).toBe(0);
  });

  test("on the web opens nothing when the Worker cannot say whether somebody is signed in", async () => {
    answer = () => json(503, { error: { code: "core/internal", message: "No.", action: null } });
    const session = await load("web");
    expect(await session.signInAsGuest()).toEqual({ ok: false, code: "core/internal" });
    expect(calls).toHaveLength(1);
  });

  test("a redirect sign-in is traded with the guest's credential, and its token replaces the guest's", async () => {
    stored("guest-token");
    const session = await load("ios");
    await session.beginHandoff("/callback");
    expect(await session.completeHandoff("one-time")).toEqual({ ok: true });
    expect(sentTo("/handoff")[0]?.init.headers?.authorization).toBe("Bearer guest-token");
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("traded-token");
  });

  test("a trade carries the guest's credential even when the store could not be read at launch", async () => {
    stored("guest-token");
    secureStore.failing = true;
    const session = await load("ios");
    await session.getSession();
    secureStore.failing = false;
    await session.beginHandoff("/callback");
    expect(await session.completeHandoff("one-time")).toEqual({ ok: true });
    expect(sentTo("/handoff")[0]?.init.headers?.authorization).toBe("Bearer guest-token");
  });
});

describe("a guest's email", () => {
  const INPUT = { email: "ada@example.com", code: "123456" };

  test.each(["added", "joined"] as const)("confirmed as `%s` holds the new token", async (outcome) => {
    stored("guest-token");
    const user = { id: "u1", email: "ada@example.com" };
    answer = (url) => json(200, url.endsWith("/confirm") ? { outcome, token: "new-token", user } : { user });
    const session = await load("ios");
    expect(await session.confirmGuestEmail(INPUT)).toEqual({ ok: true, outcome });
    const [confirm] = sentTo("/guest/email/confirm");
    expect(JSON.parse(String(confirm?.init.body))).toEqual(INPUT);
    expect(confirm?.init.headers?.authorization).toBe("Bearer guest-token");
    expect(confirm?.init.headers?.["x-pithy-attestation"]).toBeUndefined();
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("new-token");
  });

  test("refused keeps the guest signed in, and says why", async () => {
    stored("guest-token");
    answer = () => json(500, { error: { code: "auth/guest_merge_failed", message: "No.", action: null } });
    const session = await load("ios");
    expect(await session.confirmGuestEmail(INPUT)).toEqual({ ok: false, code: "auth/guest_merge_failed" });
    expect(secureStore.items.get(BEARER_STORAGE_KEY)).toContain("guest-token");
  });
});
