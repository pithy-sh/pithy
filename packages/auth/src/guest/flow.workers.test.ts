// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { authDatabase } from "../data/tables";
import { resetGuestStore, userRow } from "../test-utils/guestApp";
import { type GuestFlow, guestFlow } from "./flow";
import type { GuestSeam } from "./seam";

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
    await flow.sessionStarting("owner", false);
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
