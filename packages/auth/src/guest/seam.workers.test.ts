// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { countOf, guestApp, resetGuestStore, userRow } from "../test-utils/guestApp";
import { type GuestMerge, guestSeam } from "./seam";

beforeEach(() => resetGuestStore(env));
afterEach(() => {
  resetSharedSecrets();
});

/** An app with a route that retires whatever merge it is given. */
function retiring() {
  const app = guestApp(env);
  const due: GuestMerge[] = [];
  app.hono.post("/retire", async (c) => {
    const merge = due.pop();
    if (merge) await guestSeam(c, app.wiring).retire(merge);
    return c.json({});
  });
  const retire = (merge: GuestMerge) => {
    due.push(merge);
    return app.post("/retire", {});
  };
  return { app, retire };
}

describe("retiring a guest", () => {
  test("a second request finishing the same merge succeeds, and the guest is deleted once", async () => {
    const { app, retire } = retiring();
    const owner = await app.signIn("ada@example.test");
    const guest = await app.guest();
    const merge = { guestId: guest.id, accountId: owner.id };
    expect((await retire(merge)).status).toBe(200);
    expect((await retire(merge)).status).toBe(200);
    expect((await userRow(env, guest.id))?.deleted_at).not.toBeNull();
    expect(await countOf(env, "user_lifecycle", `user_id = '${guest.id}'`)).toBe(1);
  });

  test("a guest somebody else deleted is not merged", async () => {
    const { app, retire } = retiring();
    const owner = await app.signIn("ada@example.test");
    const other = await app.signIn("other@example.test");
    const guest = await app.guest();
    await retire({ guestId: guest.id, accountId: other.id });
    const refused = await retire({ guestId: guest.id, accountId: owner.id });
    expect(refused.status).toBe(500);
    expect(await refused.json()).toMatchObject({ error: { code: "auth/guest_merge_failed" } });
  });
});
