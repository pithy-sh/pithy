// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AuthAuditActions } from "../audit/actions";
import type { AuthWiring } from "../capability";
import { countOf, type GuestApp, guestApp, resetGuestStore, userRow } from "../test-utils/guestApp";
import { GuestEmailConfirmResponse, GuestEmailRequestResponse } from "./responses";

const REQUEST = "/auth/guest/email/request";
const CONFIRM = "/auth/guest/email/confirm";

beforeEach(() => resetGuestStore(env));
afterEach(() => {
  resetSharedSecrets();
});

/** A guest proves an email through the kit's two routes. */
async function prove(app: GuestApp, token: string, email: string, headers?: Record<string, string>) {
  const asked = await app.post(REQUEST, { email }, { token });
  expect(asked.status).toBe(200);
  const answer = await asked.json();
  expect(GuestEmailRequestResponse.parse(answer)).toEqual({ requested: true });
  return app.post(CONFIRM, { email, code: app.codeFor(email) }, { token, headers });
}

/** Whether a session token still opens anything. */
async function works(app: GuestApp, token: string): Promise<boolean> {
  return (await app.get("/auth/devices", { token })).status === 200;
}

describe("guest sign-in", () => {
  test("opens an account with no email, signs the device in and registers it", async () => {
    const app = guestApp(env);
    const guest = await app.guest("phone-1");

    const row = await userRow(env, guest.id);
    expect(row).toMatchObject({ email_verified: 0, is_guest: 1, name: "", deleted_at: null });
    expect(row?.email).toMatch(/\.invalid$/);
    const devices = await app.get("/auth/devices", { token: guest.token });
    expect(await devices.json()).toMatchObject({ devices: [{ id: "phone-1", platform: "ios" }] });
    expect(app.mail).toEqual([]);
  });

  test("is off by default: the route answers 404 and opens nothing", async () => {
    const app = guestApp(env, { config: { methods: {} } });
    expect((await app.post("/auth/sign-in/anonymous", {})).status).toBe(404);
    expect(await countOf(env, "users")).toBe(0);
  });

  test("never lets a guest be erased through Better Auth's own route", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    expect((await app.post("/auth/delete-anonymous-user", {}, { token: guest.token })).status).toBe(400);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });

  test("cannot be claimed or cleared by the account's own holder", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    await app.post("/auth/update-user", { isAnonymous: false, name: "Ada" }, { token: guest.token });
    expect((await userRow(env, guest.id))?.is_guest).toBe(1);
  });
});

describe("a guest adds an email nobody has", () => {
  test("and keeps its user id, with the email verified and the guest mark gone", async () => {
    const app = guestApp(env);
    const guest = await app.guest("phone-1");

    const answer = await prove(app, guest.token, "ada@example.test", {
      "x-pithy-device-id": "phone-1",
      "x-pithy-platform": "ios",
    });
    expect(answer.status).toBe(200);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    const body = await answer.json();
    const added = GuestEmailConfirmResponse.parse(body);
    expect(added).toEqual(body);
    expect(added).toMatchObject({ outcome: "added", user: { id: guest.id, email: "ada@example.test" } });
    expect(await userRow(env, guest.id)).toMatchObject({ email: "ada@example.test", email_verified: 1, is_guest: 0 });
    expect(await countOf(env, "users")).toBe(1);

    // The guest's old credential is spent, and the new one is the only way in.
    expect(added.token).not.toBe(guest.token);
    expect(await works(app, guest.token)).toBe(false);
    expect(await works(app, added.token)).toBe(true);
    expect(app.events).toContainEqual(
      expect.objectContaining({ action: AuthAuditActions.guestEmailAdded, outcome: "success", actorId: guest.id }),
    );
  });

  test("through the ordinary code sign-in too, when it carries the guest's credential", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    await app.post("/auth/email-otp/send-verification-otp", { email: "ada@example.test", type: "sign-in" });
    const signedIn = await app.post(
      "/auth/sign-in/email-otp",
      { email: "ada@example.test", otp: app.codeFor("ada@example.test") },
      { token: guest.token },
    );
    expect(await signedIn.json()).toMatchObject({ user: { id: guest.id, email: "ada@example.test" } });
  });

  test("and a wrong code changes nothing", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    await app.post(REQUEST, { email: "ada@example.test" }, { token: guest.token });
    const refused = await app.post(CONFIRM, { email: "ada@example.test", code: "000000x" }, { token: guest.token });
    expect(refused.status).toBe(400);
    expect(await refused.json()).toMatchObject({ code: "INVALID_OTP" });
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, email_verified: 0 });
    expect(await countOf(env, "users")).toBe(1);
    expect(await works(app, guest.token)).toBe(true);
  });

  test("however old the guest is: the recent sign-in rule does not apply", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    await env.DB.prepare("update pithy_auth_sessions set authenticated_at = '2020-01-01T00:00:00.000Z'").run();
    expect((await prove(app, guest.token, "ada@example.test")).status).toBe(200);
  });

  test("and a sign-in by code for somebody with no credential is untouched: a new account", async () => {
    const app = guestApp(env);
    const guest = await app.guest();
    const other = await app.signIn("ada@example.test");
    expect(other.id).not.toBe(guest.id);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });
});

describe("a guest proves an email that has an account", () => {
  test("joins that account on this device, and the account lists both devices", async () => {
    const mergeGuest = vi.fn<NonNullable<AuthWiring["mergeGuest"]>>(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    const owner = await app.signIn("ada@example.test", "old-phone");
    const guest = await app.guest("new-phone");
    await app.unthrottle();

    const answer = await prove(app, guest.token, "ada@example.test", {
      "x-pithy-device-id": "new-phone",
      "x-pithy-platform": "ios",
    });
    expect(answer.status).toBe(200);
    const joined = GuestEmailConfirmResponse.parse(await answer.json());
    expect(joined).toMatchObject({ outcome: "joined", user: { id: owner.id, email: "ada@example.test" } });

    expect(mergeGuest).toHaveBeenCalledTimes(1);
    expect(mergeGuest.mock.calls[0]?.[0]).toEqual({ guestId: guest.id, accountId: owner.id });

    const listed = await (await app.get("/auth/devices", { token: joined.token })).json<{
      devices: { id: string }[];
    }>();
    expect(listed.devices.map((device) => device.id).sort()).toEqual(["new-phone", "old-phone"]);
    expect(await works(app, owner.token)).toBe(true);

    // The spare guest left through the kit's lifecycle: soft, restorable, its sessions ended, nobody mailed.
    const spare = await userRow(env, guest.id);
    expect(spare?.deleted_at).not.toBeNull();
    expect(Number(spare?.purge_after)).toBeGreaterThan(Date.now());
    expect(await countOf(env, "sessions", `user_id = '${guest.id}'`)).toBe(0);
    expect(app.mail.filter((one) => one.template !== "otp")).toEqual([]);
    expect(app.events).toContainEqual(
      expect.objectContaining({
        action: AuthAuditActions.guestMerged,
        actorId: owner.id,
        metadata: expect.objectContaining({ guestId: guest.id, mergedInto: owner.id }),
      }),
    );
  });

  test("with no hook configured the guest is still deleted", async () => {
    const app = guestApp(env);
    await app.signIn("ada@example.test");
    const guest = await app.guest();
    await app.unthrottle();
    expect((await prove(app, guest.token, "ada@example.test")).status).toBe(200);
    expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
  });

  test("runs the hook before anything is deleted, and its failure leaves the guest exactly as it was", async () => {
    const seen: unknown[] = [];
    let broken = true;
    const app = guestApp(env, {
      wiring: {
        mergeGuest: async ({ guestId }) => {
          seen.push((await userRow(env, guestId))?.deleted_at);
          if (broken) throw new Error("the app's tables are busy");
        },
      },
    });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest("new-phone");
    await app.unthrottle();
    const sessions = await countOf(env, "sessions");

    const refused = await prove(app, guest.token, "ada@example.test", {
      "x-pithy-device-id": "new-phone",
      "x-pithy-platform": "ios",
    });
    expect(refused.status).toBe(500);
    const body = await refused.json<{ error: Record<string, unknown> }>();
    expect(body.error.code).toBe("auth/guest_merge_failed");
    expect(JSON.stringify(body)).not.toContain("busy");
    expect(seen).toEqual([null]);
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
    expect(await works(app, guest.token)).toBe(true);
    expect(await countOf(env, "sessions")).toBe(sessions);
    expect(await countOf(env, "devices", `id = 'new-phone' and user_id = '${guest.id}'`)).toBe(1);

    // And the same pair goes through once the hook does.
    broken = false;
    await app.unthrottle();
    const joined = await prove(app, guest.token, "ada@example.test");
    expect(await joined.json()).toMatchObject({ outcome: "joined", user: { id: owner.id } });
    expect(seen).toHaveLength(2);
  });

  test("a suspended or deleted account refuses the sign-in, and the guest is unchanged", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    for (const [column, code] of [
      ["suspended_at", "auth/account_suspended"],
      ["deleted_at", "auth/account_deleted"],
    ]) {
      await resetGuestStore(env);
      const app = guestApp(env, { wiring: { mergeGuest } });
      const owner = await app.signIn("ada@example.test");
      const guest = await app.guest();
      await app.unthrottle();
      await env.DB.prepare(`update pithy_auth_users set ${column} = ?, purge_after = ? where id = ?`)
        .bind(Date.now() - 1000, Date.now() + 1e9, owner.id)
        .run();
      const refused = await prove(app, guest.token, "ada@example.test");
      expect(refused.status).toBe(403);
      expect(await refused.json()).toMatchObject({ error: { code } });
      expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
      expect(await works(app, guest.token)).toBe(true);
    }
    expect(mergeGuest).not.toHaveBeenCalled();
  });

  test("a suspended account let in only to delete itself takes no guest with it", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    await app.unthrottle();
    await env.DB.prepare("update pithy_auth_users set suspended_at = ? where id = ?")
      .bind(Date.now() - 1000, owner.id)
      .run();
    await prove(app, guest.token, "ada@example.test", { "x-pithy-intent": "delete-account" });
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, guest.id)).toMatchObject({ is_guest: 1, deleted_at: null });
  });
});

/** What a browser sends back after this response: each cookie's last value, and none that was cleared. */
function jar(response: Response, before = ""): string {
  const held = new Map(
    before
      .split("; ")
      .filter(Boolean)
      .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]),
  );
  for (const line of response.headers.getSetCookie()) {
    const pair = line.split(";")[0] ?? "";
    held.set(pair.slice(0, pair.indexOf("=")), /max-age=0/i.test(line) ? "" : pair.slice(pair.indexOf("=") + 1));
  }
  return [...held]
    .filter(([, value]) => value !== "")
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

describe("a browser, whose session is its cookie", () => {
  const email = "ada@example.test";
  const opens = async (app: GuestApp, cookie: string) =>
    (await app.get("/auth/devices", { headers: { cookie } })).status === 200;

  test.each(["added", "joined"])("is still signed in after the guest's email is %s", async (outcome) => {
    const app = guestApp(env);
    if (outcome === "joined") await app.signIn(email);
    const cookie = jar(await app.post("/auth/sign-in/anonymous", {}));
    expect(await opens(app, cookie)).toBe(true);
    await app.unthrottle();
    expect((await app.post(REQUEST, { email }, { headers: { cookie } })).status).toBe(200);
    const confirmed = await app.post(CONFIRM, { email, code: app.codeFor(email) }, { headers: { cookie } });
    expect(await confirmed.json()).toMatchObject({ outcome });
    const now = jar(confirmed, cookie);
    expect(now).not.toBe(cookie);
    expect(await opens(app, now)).toBe(true);
  });

  test("signs in over a cookie whose session has ended, as a guest or with an email", async () => {
    const app = guestApp(env);
    const stale = jar(await app.post("/auth/sign-in/anonymous", {}));
    await env.DB.prepare("delete from pithy_auth_sessions").run();
    const guest = await app.post("/auth/sign-in/anonymous", {}, { headers: { cookie: stale } });
    expect(await opens(app, jar(guest, stale))).toBe(true);
    await app.post("/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
    const full = await app.post(
      "/auth/sign-in/email-otp",
      { email, otp: app.codeFor(email) },
      { headers: { cookie: stale } },
    );
    expect(await opens(app, jar(full, stale))).toBe(true);
  });

  test("a guest that asks to be a guest again is refused and keeps its session", async () => {
    const app = guestApp(env);
    const cookie = jar(await app.post("/auth/sign-in/anonymous", {}));
    const again = await app.post("/auth/sign-in/anonymous", {}, { headers: { cookie } });
    expect(again.status).toBe(400);
    expect(await opens(app, jar(again, cookie))).toBe(true);
    expect(await countOf(env, "users")).toBe(1);
  });
});

describe("a guest that signs in by code itself", () => {
  test("keeps the locale it sent, as a new account would", async () => {
    const app = guestApp(env);
    const email = "ada@example.test";
    const guest = await app.guest();
    await app.post("/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
    const answer = await app.post(
      "/auth/sign-in/email-otp",
      { email, otp: app.codeFor(email), locale: "es" },
      { token: guest.token },
    );
    expect(await answer.json()).toMatchObject({ user: { id: guest.id } });
    const row = await env.DB.prepare("select locale from pithy_auth_users where id = ?").bind(guest.id).first();
    expect(row).toEqual({ locale: "es" });
  });
});

describe("only a guest may add or merge", () => {
  test("an account with an email is refused on both routes, and never deleted", async () => {
    const app = guestApp(env);
    await app.signIn("other@example.test");
    const full = await app.signIn("ada@example.test");
    await app.unthrottle();
    for (const [path, body] of [
      [REQUEST, { email: "other@example.test" }],
      [CONFIRM, { email: "other@example.test", code: "123456" }],
    ] as const) {
      const refused = await app.post(path, body, { token: full.token });
      expect(refused.status).toBe(403);
      expect(await refused.json()).toMatchObject({ error: { code: "auth/guest_required" } });
    }
    expect(await userRow(env, full.id)).toMatchObject({ email: "ada@example.test", deleted_at: null });
  });

  test("and one that signs in to another account by code is simply signed in there, both accounts kept", async () => {
    const mergeGuest = vi.fn(async () => undefined);
    const app = guestApp(env, { wiring: { mergeGuest } });
    const other = await app.signIn("other@example.test");
    const full = await app.signIn("ada@example.test");
    await app.unthrottle();
    await app.post("/auth/email-otp/send-verification-otp", { email: "other@example.test", type: "sign-in" });
    const signedIn = await app.post(
      "/auth/sign-in/email-otp",
      { email: "other@example.test", otp: app.codeFor("other@example.test") },
      { token: full.token },
    );
    expect(await signedIn.json()).toMatchObject({ user: { id: other.id } });
    expect(mergeGuest).not.toHaveBeenCalled();
    expect(await userRow(env, full.id)).toMatchObject({ deleted_at: null });
  });

  test("nobody signed in is refused with 401", async () => {
    const app = guestApp(env);
    expect((await app.post(REQUEST, { email: "ada@example.test" })).status).toBe(401);
    expect((await app.post(CONFIRM, { email: "ada@example.test", code: "1" })).status).toBe(401);
    expect(app.mail).toEqual([]);
  });

  test("asking for a code answers the same whether or not the address has an account", async () => {
    const app = guestApp(env);
    await app.signIn("known@example.test");
    const guest = await app.guest();
    await app.unthrottle();
    const known = await app.post(REQUEST, { email: "known@example.test" }, { token: guest.token });
    const unknown = await app.post(REQUEST, { email: "stranger@example.test" }, { token: guest.token });
    expect(known.status).toBe(unknown.status);
    expect(await known.text()).toBe(await unknown.text());
  });
});

describe("two things at once", () => {
  test("two guests proving one email end on one account, and neither is lost", async () => {
    const app = guestApp(env);
    const [one, two] = [await app.guest("phone-1"), await app.guest("phone-2")];
    await app.unthrottle();
    const first = await prove(app, one.token, "ada@example.test");
    await app.unthrottle();
    const second = await prove(app, two.token, "ada@example.test");
    expect(await first.json()).toMatchObject({ outcome: "added", user: { id: one.id } });
    expect(await second.json()).toMatchObject({ outcome: "joined", user: { id: one.id } });
    expect((await userRow(env, two.id))?.deleted_at).not.toBeNull();
    expect((await userRow(env, one.id))?.deleted_at).toBeNull();
  });

  test("an account that gained its email while the hook ran is kept, and the sign-in is refused", async () => {
    const app = guestApp(env, {
      wiring: {
        mergeGuest: async ({ guestId }) => {
          await env.DB.prepare("update pithy_auth_users set email = 'own@example.test', is_guest = 0 where id = ?")
            .bind(guestId)
            .run();
        },
      },
    });
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    await app.unthrottle();
    const refused = await prove(app, guest.token, "ada@example.test");
    expect(refused.status).toBe(500);
    expect(await refused.json()).toMatchObject({ error: { code: "auth/guest_merge_failed" } });
    expect(await userRow(env, guest.id)).toMatchObject({ email: "own@example.test", deleted_at: null });
    expect(await countOf(env, "sessions", `user_id = '${owner.id}'`)).toBe(1);
  });
});
