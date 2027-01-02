// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { authDatabase } from "../data/tables";
import { resetGuestStore, userRow } from "../test-utils/guestApp";
import { type GuestFlow, guestFlow } from "./flow";
import type { GuestSeam } from "./seam";

type Identity = Parameters<GuestFlow["signInWithProvider"]>[1];
type Lookups = Parameters<GuestFlow["signInWithProvider"]>[2];
type FlowContext = Parameters<GuestFlow["startingCode"]>[0];

/** What Better Auth says about a user it is about to open. */
const SOURCE = { method: "email-otp" } as const;
const db = () => authDatabase(env.DB);
const seam = (over: Partial<GuestSeam> = {}): GuestSeam => ({
  caller: async () => "guest",
  move: async () => undefined,
  retire: async () => undefined,
  emailAdded: async () => undefined,
  ...over,
});

beforeEach(async () => {
  await resetGuestStore(env);
  await seed("guest", "temp@guest.invalid", 1);
});

async function seed(id: string, email: string, guest: 0 | 1) {
  await env.DB.prepare(
    "insert into pithy_auth_users (id, name, email, email_verified, is_guest, created_at, updated_at) values (?, '', ?, 0, ?, 'x', 'x')",
  )
    .bind(id, email, guest)
    .run();
}

describe("admits", () => {
  const user = { isAnonymous: true };
  test("is the guest sign-in and nothing else", () => {
    const flow = guestFlow(db(), seam());
    expect(flow.admits(user, "/sign-in/anonymous")).toBe(true);
    expect(flow.admits(user, "/sign-in/email-otp")).toBe(false);
    expect(flow.admits(user, undefined)).toBe(false);
    expect(flow.admits({}, "/sign-in/anonymous")).toBe(false);
    expect(flow.admits({ isAnonymous: false }, "/sign-in/anonymous")).toBe(false);
  });

  test("is nobody with guests off", () => {
    expect(guestFlow(db(), undefined).admits(user, "/sign-in/anonymous")).toBe(false);
  });
});

describe("a code sign-in by a guest", () => {
  /** An adapter that answers from the real rows, and records the accounts it was asked to open. */
  function context() {
    const createUser = vi.fn(async (user: Record<string, unknown>) => ({ id: "opened", ...user }));
    const row = (where: string, value: string) =>
      env.DB.prepare(`select id, email from pithy_auth_users where ${where} = ?`).bind(value).first();
    const internalAdapter = {
      createUser,
      findUserById: (id: string) => row("id", id),
      findUserByEmail: async (email: string) => {
        const user = await row("email", email);
        return user ? { user, accounts: [] } : null;
      },
    };
    return { createUser, ctx: { context: { internalAdapter } } as unknown as FlowContext };
  }
  const proven = { email: "Ada@example.test", emailVerified: true, name: "" };

  test("is answered with the guest in place of a new account", async () => {
    const { createUser, ctx } = context();
    await guestFlow(db(), seam()).startingCode(ctx);
    expect(await ctx.context.internalAdapter.createUser(proven, SOURCE)).toMatchObject({ id: "guest" });
    expect(createUser).not.toHaveBeenCalled();
    expect(await userRow(env, "guest")).toMatchObject({ email: "ada@example.test", is_guest: 0 });
  });

  test("signs in to the account that took the email since it was looked up, and the guest joins it", async () => {
    const moved: unknown[] = [];
    const flow = guestFlow(db(), seam({ move: async (merge) => void moved.push(merge) }));
    const { createUser, ctx } = context();
    await flow.startingCode(ctx);
    await seed("owner", "ada@example.test", 0);
    expect(await ctx.context.internalAdapter.createUser(proven, SOURCE)).toMatchObject({ id: "owner" });
    expect(createUser).not.toHaveBeenCalled();
    expect(await userRow(env, "guest")).toMatchObject({ is_guest: 1 });
    await flow.sessionStarting("owner", "open");
    expect(moved).toEqual([{ guestId: "guest", accountId: "owner" }]);
  });

  test("an email nobody proved goes on no guest", async () => {
    const { createUser, ctx } = context();
    await guestFlow(db(), seam()).startingCode(ctx);
    await ctx.context.internalAdapter.createUser({ ...proven, emailVerified: false }, SOURCE);
    expect(createUser).toHaveBeenCalledOnce();
    expect(await userRow(env, "guest")).toMatchObject({ is_guest: 1, email: "temp@guest.invalid" });
  });

  test("with no guest calling, the adapter is the one Better Auth gave", async () => {
    const { ctx } = context();
    const given = ctx.context.internalAdapter;
    await guestFlow(db(), seam({ caller: async () => null })).startingCode(ctx);
    expect(ctx.context.internalAdapter).toBe(given);
  });
});

describe("a provider sign-in by a guest", () => {
  const identity: Identity = { providerId: "apple", accountId: "a-1", email: "Ada@example.test", emailVerified: true };
  const pair = { guestId: "guest", accountId: "owner" };

  /** The two reads the flow makes, over the real rows, with the provider on an account or on nobody's. */
  const lookups = (attached: string | null = null) =>
    ({
      findAccountOwnerByKey: async () =>
        attached === null ? null : { kind: "owned", user: { id: attached }, account: {} },
      findUserByEmail: async (email: string) => {
        const row = await env.DB.prepare("select id, email_verified from pithy_auth_users where email = ?")
          .bind(email)
          .first<{ id: string; email_verified: number }>();
        return row ? { user: { id: row.id, emailVerified: row.email_verified === 1 }, accounts: [] } : null;
      },
    }) as unknown as Lookups;

  /** An account with a verified email, and a flow that records what it moves and unlinks. */
  async function meeting(over: Partial<GuestSeam> = {}, headers?: Headers) {
    await seed("owner", "ada@example.test", 0);
    await env.DB.prepare("update pithy_auth_users set email_verified = 1 where id = 'owner'").run();
    const move = vi.fn(async () => undefined);
    const unlinked: string[] = [];
    const adapter = {
      deleteAccount: async (id: string) => void unlinked.push(id),
      deleteSession: async () => undefined,
    } as unknown as Parameters<GuestFlow["sessionStarted"]>[1];
    return { flow: guestFlow(db(), seam({ move, ...over }), headers), move, unlinked, adapter };
  }
  const suspendOwner = () => env.DB.prepare("update pithy_auth_users set suspended_at = 1 where id = 'owner'").run();

  test("runs the hook at once, and the session that follows does not run it again", async () => {
    const { flow, move } = await meeting();
    expect(await flow.signInWithProvider("guest", identity, lookups())).toBeNull();
    expect(move.mock.calls).toEqual([[pair]]);
    await flow.sessionStarting("owner", "open");
    expect(move).toHaveBeenCalledTimes(1);
  });

  test("joins the account the provider is on, whoever has the email", async () => {
    const { flow, move } = await meeting();
    await seed("other", "other@example.test", 0);
    await flow.signInWithProvider("guest", { ...identity, emailVerified: false }, lookups("other"));
    expect(move.mock.calls).toEqual([[{ guestId: "guest", accountId: "other" }]]);
  });

  test("gives the guest an email nobody has, and moves nobody", async () => {
    const move = vi.fn(async () => undefined);
    const flow = guestFlow(db(), seam({ move }));
    expect(await flow.signInWithProvider("guest", identity, lookups())).toBeNull();
    await flow.sessionStarting("guest", "open");
    expect(move).not.toHaveBeenCalled();
    expect(await userRow(env, "guest")).toMatchObject({ email: "ada@example.test", is_guest: 0 });
  });

  test("an unverified email proves nothing, and the answer says whether it has an account", async () => {
    const unproven = { ...identity, emailVerified: false };
    const nobody = guestFlow(db(), seam());
    expect(await nobody.signInWithProvider("guest", unproven, lookups())).toEqual({ accountExists: false });
    const { flow, move } = await meeting();
    expect(await flow.signInWithProvider("guest", unproven, lookups())).toEqual({ accountExists: true });
    expect(move).not.toHaveBeenCalled();
  });

  test("an account that may not act refuses it before the hook", async () => {
    const { flow, move } = await meeting();
    await suspendOwner();
    await expect(flow.signInWithProvider("guest", identity, lookups())).rejects.toMatchObject({
      payload: { code: "auth/account_suspended" },
    });
    expect(move).not.toHaveBeenCalled();
  });

  test("one that signs in only to delete itself is let through with no guest", async () => {
    const { flow, move } = await meeting({}, new Headers({ "x-pithy-intent": "delete-account" }));
    await suspendOwner();
    expect(await flow.signInWithProvider("guest", identity, lookups())).toBeNull();
    await flow.sessionStarting("owner", "deletion-only");
    expect(move).not.toHaveBeenCalled();
  });

  test("a session for any account but the one the hook ran for is refused", async () => {
    const { flow, move } = await meeting();
    await flow.signInWithProvider("guest", identity, lookups());
    await expect(flow.sessionStarting("other", "open")).rejects.toMatchObject({
      payload: { code: "auth/guest_merge_failed" },
    });
    expect(move).toHaveBeenCalledTimes(1);
  });

  test("a deletion that fails takes back the provider linked since the hook, once, and no other", async () => {
    const { flow, unlinked, adapter } = await meeting({
      retire: async () => {
        throw new Error("busy");
      },
    });
    flow.linked("before");
    await flow.signInWithProvider("guest", identity, lookups());
    flow.linked("added");
    await expect(flow.sessionStarted({ token: "t", userId: "owner" }, adapter)).rejects.toThrow("busy");
    expect(unlinked).toEqual(["added"]);
    await flow.undo(adapter);
    expect(unlinked).toEqual(["added"]);
  });

  test("a cleanup that fails once the guest is deleted keeps the provider", async () => {
    await env.DB.prepare(
      "insert into pithy_auth_sessions (id, token, user_id, expires_at, created_at, updated_at) values ('left', 'left', 'guest', 'x', 'x', 'x')",
    ).run();
    const { flow, unlinked, adapter } = await meeting();
    adapter.deleteSession = async () => {
      throw new Error("d1 down");
    };
    await flow.signInWithProvider("guest", identity, lookups());
    flow.linked("added");
    await expect(flow.sessionStarted({ token: "t", userId: "owner" }, adapter)).rejects.toThrow("d1 down");
    expect(unlinked).toEqual([]);
  });

  test("a deletion that fails takes the provider back even when the new session cannot be ended", async () => {
    const { flow, unlinked, adapter } = await meeting({
      retire: async () => {
        throw new Error("busy");
      },
    });
    adapter.deleteSession = async () => {
      throw new Error("d1 down");
    };
    await flow.signInWithProvider("guest", identity, lookups());
    flow.linked("added");
    await expect(flow.sessionStarted({ token: "t", userId: "owner" }, adapter)).rejects.toThrow("d1 down");
    expect(unlinked).toEqual(["added"]);
  });

  test("a merge that completes keeps it", async () => {
    const { flow, unlinked, adapter } = await meeting();
    await flow.signInWithProvider("guest", identity, lookups());
    flow.linked("added");
    await flow.sessionStarted({ token: "t", userId: "owner" }, adapter);
    expect(unlinked).toEqual([]);
  });
});
