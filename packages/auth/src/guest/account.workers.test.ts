// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, test } from "vitest";
import { authDatabase } from "../data/tables";
import { resetGuestStore, userRow } from "../test-utils/guestApp";
import { giveGuestEmail, guestStanding, isLiveGuest } from "./account";

const NOW = new Date("2026-12-01T00:00:00.000Z");
const db = () => authDatabase(env.DB);

beforeEach(() => resetGuestStore(env));

async function seed(id: string, columns: { email?: string; guest?: boolean; deleted?: boolean; name?: string } = {}) {
  await env.DB.prepare(
    "insert into pithy_auth_users (id, name, email, email_verified, is_guest, deleted_at, created_at, updated_at) values (?, ?, ?, 0, ?, ?, 'x', 'x')",
  )
    .bind(
      id,
      columns.name ?? "",
      columns.email ?? `temp-${id}@guest.invalid`,
      columns.guest === false ? 0 : 1,
      columns.deleted ? NOW.getTime() : null,
    )
    .run();
}

describe("isLiveGuest", () => {
  test("is true of a guest, and of nobody who is deleted, has an email or does not exist", async () => {
    await seed("guest");
    await seed("gone", { deleted: true });
    await seed("full", { guest: false });
    const live = await Promise.all(["guest", "gone", "full", "nobody"].map((id) => isLiveGuest(db(), id)));
    expect(live).toEqual([true, false, false, false]);
  });
});

describe("giveGuestEmail", () => {
  test("puts the email on the guest, lowercased and verified, and takes the mark away", async () => {
    await seed("g1");
    expect(await giveGuestEmail(db(), "g1", { email: "Ada@Example.test", name: "Ada" }, NOW)).toBe(true);
    expect(await userRow(env, "g1")).toMatchObject({
      email: "ada@example.test",
      email_verified: 1,
      is_guest: 0,
      name: "Ada",
    });
  });

  test("keeps a name the guest chose over the provider's", async () => {
    await seed("g1", { name: "Countess" });
    await giveGuestEmail(db(), "g1", { email: "ada@example.test", name: "Ada" }, NOW);
    expect((await userRow(env, "g1"))?.name).toBe("Countess");
  });

  test("writes nothing when the email is somebody's, deleted or not", async () => {
    await seed("owner", { guest: false, email: "ada@example.test", deleted: true });
    await seed("g1");
    expect(await giveGuestEmail(db(), "g1", { email: "ada@example.test" }, NOW)).toBe(false);
    expect(await userRow(env, "g1")).toMatchObject({ is_guest: 1, email_verified: 0 });
  });

  test("writes nothing on a suspended guest, until the suspension has run out", async () => {
    await seed("g1");
    const suspend = (until: number | null) =>
      env.DB.prepare("update pithy_auth_users set suspended_at = ?, suspended_until = ? where id = 'g1'")
        .bind(NOW.getTime() - 1000, until)
        .run();
    for (const until of [null, NOW.getTime() + 1]) {
      await suspend(until);
      expect(await guestStanding(db(), "g1", NOW)).toBe("suspended");
      expect(await isLiveGuest(db(), "g1", NOW)).toBe(false);
      expect(await giveGuestEmail(db(), "g1", { email: "ada@example.test" }, NOW)).toBe(false);
    }
    await suspend(NOW.getTime());
    expect(await guestStanding(db(), "g1", NOW)).toBe("live");
    expect(await giveGuestEmail(db(), "g1", { email: "ada@example.test" }, NOW)).toBe(true);
  });

  test("writes nothing on an account that is no guest, or is deleted", async () => {
    await seed("full", { guest: false, email: "full@example.test" });
    await seed("gone", { deleted: true });
    expect(await giveGuestEmail(db(), "full", { email: "ada@example.test" }, NOW)).toBe(false);
    expect(await giveGuestEmail(db(), "gone", { email: "ada@example.test" }, NOW)).toBe(false);
    expect((await userRow(env, "full"))?.email).toBe("full@example.test");
  });

  test("of two guests proving one email at once, exactly one takes it", async () => {
    await seed("g1");
    await seed("g2");
    const taken = await Promise.all(
      ["g1", "g2"].map((id) => giveGuestEmail(db(), id, { email: "ada@example.test" }, NOW)),
    );
    expect(taken.filter(Boolean)).toHaveLength(1);
  });
});
