// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import type { D1Database } from "@cloudflare/workers-types";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import type { ModerationVerdict } from "@pithy-sh/core/src/moderation/moderator";
import { beforeEach, describe, expect, test } from "vitest";
import { handleDatabase } from "../data/tables";
import { AUTH_MIGRATION_ORDER } from "../migrations/0001_init";
import { authMigrations } from "../migrations/set";
import { isBlocked, listHandleBlocks, unblockHandle } from "./blocks";
import { HandleSettings } from "./config";
import { type ResetHandleInput, resetHandle } from "./reset";
import {
  eraseHandleStatements,
  exportHandle,
  findByHandle,
  handlesOf,
  lookupHandle,
  readOwnHandle,
  type SetHandleInput,
  setHandle,
} from "./store";

const d1 = env.DB as unknown as D1Database;
const db = handleDatabase(d1);
const SETTINGS = HandleSettings.parse({});
const HOUR = 3_600_000;
const T0 = new Date("2026-11-30T12:00:00.000Z");
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);

const allow = async (): Promise<ModerationVerdict> => ({ verdict: "allow" });

async function user(id: string): Promise<void> {
  await d1
    .prepare(
      "insert into pithy_auth_users (id, name, email, email_verified, created_at, updated_at) values (?, ?, ?, 0, '', '')",
    )
    .bind(id, id, `${id}@test.com`)
    .run();
}

/** Set a handle, answering the view, or the refusal's code and params. */
async function set(
  userId: string,
  handle: string,
  now: Date = T0,
  extra: Partial<SetHandleInput> = {},
): Promise<{ handle: string | null; changeableAt: string | null } | { code: string; params?: unknown }> {
  try {
    const view = await setHandle(db, d1, { userId, handle, settings: SETTINGS, now, moderate: allow, ...extra });
    return { handle: view.handle, changeableAt: view.changeableAt?.toISOString() ?? null };
  } catch (error) {
    if (!(error instanceof PithyError)) throw error;
    return { code: error.payload.code, params: error.payload.params };
  }
}

/** Reset a handle as an operator does, answering the new one, or the refusal's code. */
async function reset(
  userId: string,
  handle: string,
  now: Date = T0,
  extra: Partial<ResetHandleInput> = {},
): Promise<{ handle: string } | { code: string }> {
  try {
    return await resetHandle(db, d1, { userId, handle, reason: "abuse", settings: SETTINGS, now, ...extra });
  } catch (error) {
    if (!(error instanceof PithyError)) throw error;
    return { code: error.payload.code };
  }
}

/** Every row the three handle tables hold, to compare before and after a write that must change nothing. */
async function everything() {
  return {
    handles: await rows("select * from pithy_auth_handles order by user_id"),
    holds: await rows("select * from pithy_auth_handle_holds order by folded"),
    blocks: await rows("select * from pithy_auth_handle_blocks order by folded"),
  };
}

const TAKEN = { code: "auth/handle_taken", params: undefined };

async function rows(sql: string, ...values: unknown[]): Promise<Record<string, unknown>[]> {
  return (
    await d1
      .prepare(sql)
      .bind(...values)
      .all<Record<string, unknown>>()
  ).results;
}

beforeEach(async () => {
  await d1.prepare("pragma defer_foreign_keys = on").run();
  for (const row of await rows("select name from sqlite_master where type = 'table' and name like 'pithy_%'")) {
    await d1.prepare(`drop table if exists ${row.name}`).run();
  }
  const provider = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: authMigrations(true) },
  ]).app;
  if (!provider) throw new Error("expected a provider");
  await runMigrations(d1, provider);
  await user("u1");
  await user("u2");
});

describe("setting a handle", () => {
  test("the first set stores it as typed, and reading it back answers it", async () => {
    expect(await set("u1", "Ada_Lovelace")).toEqual({ handle: "Ada_Lovelace", changeableAt: null });
    expect(await readOwnHandle(db, "u1", SETTINGS, T0)).toEqual({ handle: "Ada_Lovelace", changeableAt: null });
    expect(await readOwnHandle(db, "u2", SETTINGS, T0)).toEqual({ handle: null, changeableAt: null });
  });

  test("a handle outside the rule is refused before anything is read", async () => {
    expect(await set("u1", "ab")).toEqual({ code: "auth/handle_length", params: { minLength: 3, maxLength: 20 } });
    expect(await set("u1", "_ab")).toMatchObject({ code: "auth/handle_charset" });
  });

  test.each([
    ["Ada", "ada"],
    ["b0b", "bob"],
    ["lce", "1ce"],
  ])("%s and %s cannot both be held", async (first, second) => {
    expect(await set("u1", first)).toMatchObject({ handle: first });
    expect(await set("u2", second)).toEqual({ code: "auth/handle_taken", params: undefined });
    expect(await readOwnHandle(db, "u2", SETTINGS, T0)).toEqual({ handle: null, changeableAt: null });
  });

  test("a handle another account takes while this write is in flight is refused, not doubled", async () => {
    // The moderator runs after every check and before the write, so a write landing there is the race.
    const moderate = async (): Promise<ModerationVerdict> => {
      await d1
        .prepare("insert into pithy_auth_handles (user_id, handle, folded, set_at) values ('u2', 'ADA', 'ada', 0)")
        .run();
      return { verdict: "allow" };
    };
    expect(await set("u1", "Ada", T0, { moderate })).toMatchObject({ code: "auth/handle_taken" });
    expect(await rows("select user_id from pithy_auth_handles")).toEqual([{ user_id: "u2" }]);
  });

  test("a hold that lands while this write is in flight is honored, and nothing is held for the old handle", async () => {
    await set("u1", "Grace");
    const moderate = async (): Promise<ModerationVerdict> => {
      await d1
        .prepare("insert into pithy_auth_handle_holds (folded, user_id, expires_at) values ('ada', null, ?)")
        .bind(at(10).getTime())
        .run();
      return { verdict: "allow" };
    };
    expect(await set("u1", "Ada", at(1), { moderate })).toMatchObject({ code: "auth/handle_taken" });
    expect(await readOwnHandle(db, "u1", SETTINGS, at(1))).toEqual({ handle: "Grace", changeableAt: null });
    expect(await rows("select folded from pithy_auth_handle_holds")).toEqual([{ folded: "ada" }]);
  });

  test("a change that lost to the same change does not renew the hold the first one made", async () => {
    await set("u1", "Ada");
    let after: Awaited<ReturnType<typeof everything>> | undefined;
    const moderate = async (): Promise<ModerationVerdict> => {
      await set("u1", "Grace", at(1));
      after = await everything();
      return { verdict: "allow" };
    };
    expect(await set("u1", "Grace", at(2), { moderate })).toEqual(TAKEN);
    expect(await everything()).toEqual(after);
  });

  test("setting the handle already held changes nothing", async () => {
    await set("u1", "Ada");
    expect(await set("u1", "Ada", at(1))).toEqual({ handle: "Ada", changeableAt: null });
  });
});

describe("moderation", () => {
  test("a rejected handle is refused with the verdict's reason, and nothing is stored", async () => {
    const asked: string[] = [];
    const moderate = async (text: string): Promise<ModerationVerdict> => {
      asked.push(text);
      return { verdict: "reject", reason: "blocklist" };
    };
    expect(await set("u1", "Rude", T0, { moderate })).toEqual({
      code: "auth/handle_rejected",
      params: { reason: "blocklist" },
    });
    expect(asked).toEqual(["Rude"]);
    expect(await rows("select * from pithy_auth_handles")).toEqual([]);
  });

  test("review leaves the handle unset on a first set, and as it was on a change", async () => {
    const moderate = async (): Promise<ModerationVerdict> => ({ verdict: "review", reason: "classifier_unsure" });
    expect(await set("u1", "Maybe", T0, { moderate })).toEqual({ code: "auth/handle_in_review", params: undefined });
    expect(await readOwnHandle(db, "u1", SETTINGS, T0)).toEqual({ handle: null, changeableAt: null });
    await set("u1", "Ada");
    expect(await set("u1", "Maybe", at(1), { moderate })).toMatchObject({ code: "auth/handle_in_review" });
    expect(await readOwnHandle(db, "u1", SETTINGS, at(1))).toEqual({ handle: "Ada", changeableAt: null });
    expect(await rows("select * from pithy_auth_handle_holds")).toEqual([]);
  });
});

describe("the cooldown", () => {
  test("the first set is free, the first change starts it, and a second change inside it is refused", async () => {
    await set("u1", "Ada");
    expect(await set("u1", "Grace", at(1))).toEqual({ handle: "Grace", changeableAt: at(25).toISOString() });
    expect(await set("u1", "Hopper", at(2))).toEqual({
      code: "auth/handle_cooldown",
      params: { changeableAt: at(25).toISOString() },
    });
    expect(await readOwnHandle(db, "u1", SETTINGS, at(2))).toEqual({
      handle: "Grace",
      changeableAt: at(25),
    });
    expect(await set("u1", "Hopper", at(25))).toEqual({ handle: "Hopper", changeableAt: at(49).toISOString() });
  });

  test("a change of case alone is a change", async () => {
    await set("u1", "ada");
    await set("u1", "grace", at(1));
    expect(await set("u1", "Grace", at(2))).toMatchObject({ code: "auth/handle_cooldown" });
  });

  test("follows a configured cooldown", async () => {
    const settings = HandleSettings.parse({ cooldownHours: 2 });
    await set("u1", "Ada", T0, { settings });
    await set("u1", "Grace", at(1), { settings });
    expect(await set("u1", "Hopper", at(2), { settings })).toMatchObject({ code: "auth/handle_cooldown" });
    expect(await set("u1", "Hopper", at(3), { settings })).toMatchObject({ handle: "Hopper" });
  });
});

describe("the hold", () => {
  test("a handle freed by a change is held for its previous owner, refused to anyone else, and free once it ends", async () => {
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    expect(await set("u2", "ada", at(2))).toMatchObject({ code: "auth/handle_taken" });
    // Inside the hold and inside the cooldown: the previous owner takes it back.
    expect(await set("u1", "ADA", at(3))).toMatchObject({ handle: "ADA" });
    // The one it replaced is held for nobody, and only until the hold it took back would have ended.
    expect(await set("u2", "Grace", at(4))).toMatchObject({ code: "auth/handle_taken" });
    expect(await set("u2", "Grace", at(25))).toMatchObject({ handle: "Grace" });
  });

  test("a take-back cannot be taken back again: switching back and forth is refused", async () => {
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    expect(await set("u1", "Ada", at(2))).toEqual({ handle: "Ada", changeableAt: at(25).toISOString() });
    expect(await set("u1", "Grace", at(3))).toMatchObject({ code: "auth/handle_taken" });
    expect(await readOwnHandle(db, "u1", SETTINGS, at(3))).toEqual({ handle: "Ada", changeableAt: at(25) });
    expect(await rows("select folded, user_id, expires_at from pithy_auth_handle_holds")).toEqual([
      { folded: "grace", user_id: null, expires_at: at(25).getTime() },
    ]);
  });

  test("take-backs never pile up holds or outlast the cooldown of the change they undo", async () => {
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    await set("u1", "Ada", at(23));
    // The cooldown from the change at hour 1 has passed: one real change, then its take-back.
    expect(await set("u1", "Hopper", at(25))).toMatchObject({ handle: "Hopper" });
    expect(await set("u1", "Ada", at(26))).toMatchObject({ handle: "Ada" });
    expect(await set("u1", "Hopper", at(27))).toMatchObject({ code: "auth/handle_taken" });
    expect(await set("u1", "Grace", at(27))).toMatchObject({ code: "auth/handle_cooldown" });
    expect(await rows("select folded, user_id, expires_at from pithy_auth_handle_holds order by folded")).toEqual([
      { folded: "hopper", user_id: null, expires_at: at(49).getTime() },
    ]);
    expect(await set("u2", "Grace", at(27))).toMatchObject({ handle: "Grace" });
    expect(await set("u2", "Hopper", at(48))).toMatchObject({ code: "auth/handle_taken" });
  });

  test("an unclaimed hold ends with the cooldown", async () => {
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    expect(await set("u2", "Ada", at(24))).toMatchObject({ code: "auth/handle_taken" });
    expect(await set("u2", "Ada", at(25))).toMatchObject({ handle: "Ada" });
  });
});

describe("lookupHandle", () => {
  test("answers the handle as its owner shows it on a hit, by any folded form, and null on a miss", async () => {
    await set("u1", "Ada_L0velace");
    expect(await lookupHandle(db, "ada_lovelace", T0)).toEqual({ handle: "Ada_L0velace", held: false });
    expect(await lookupHandle(db, "nobody", T0)).toBeNull();
  });

  test("answers a held handle as held, and a free one once the hold ends", async () => {
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    expect(await lookupHandle(db, "Ada", at(2))).toEqual({ handle: "Ada", held: true });
    expect(await lookupHandle(db, "Ada", at(25))).toBeNull();
  });
});

describe("handlesOf", () => {
  test("resolves every id that has a handle in one call, and leaves out those that have none", async () => {
    await set("u1", "Ada");
    expect(await handlesOf(db, ["u1", "u2", "missing", "u1"])).toEqual(new Map([["u1", "Ada"]]));
    expect(await handlesOf(db, [])).toEqual(new Map());
  });

  test("resolves more ids than one statement may bind", async () => {
    const ids = Array.from({ length: 150 }, (_, index) => `x${index}`);
    for (const id of ids) await user(id);
    for (const id of ids) await set(id, `p${id}`);
    const resolved = await handlesOf(db, ids);
    expect(resolved.size).toBe(150);
    expect(resolved.get("x149")).toBe("px149");
  });
});

describe("erasure and export", () => {
  test("the export holds the handle, when it was set and changed, and what is held for the account", async () => {
    expect(await exportHandle(db, "u1")).toBeNull();
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    expect(await exportHandle(db, "u1")).toEqual({
      handle: "Grace",
      setAt: T0.toISOString(),
      changedAt: at(1).toISOString(),
      held: [{ folded: "ada", expiresAt: at(25).toISOString() }],
    });
  });

  test("erasing an account holds its handle for nobody, turns its holds ownerless, and leaves no row naming it", async () => {
    await set("u1", "Ada");
    await set("u1", "Grace", at(1));
    await d1.batch(eraseHandleStatements(db, d1, "u1", at(2), SETTINGS));
    expect(await rows("select * from pithy_auth_handles where user_id = 'u1'")).toEqual([]);
    expect(await rows("select * from pithy_auth_handle_holds where user_id is not null")).toEqual([]);
    expect(await rows("select folded, user_id, expires_at from pithy_auth_handle_holds order by folded")).toEqual([
      { folded: "ada", user_id: null, expires_at: at(25).getTime() },
      { folded: "grace", user_id: null, expires_at: at(26).getTime() },
    ]);
    expect(await set("u2", "Grace", at(3))).toMatchObject({ code: "auth/handle_taken" });
    expect(await set("u2", "Grace", at(26))).toMatchObject({ handle: "Grace" });
  });

  test("erasing an account with no handle changes nothing", async () => {
    await d1.batch(eraseHandleStatements(db, d1, "u1", T0, SETTINGS));
    expect(await rows("select * from pithy_auth_handle_holds")).toEqual([]);
  });
});

describe("resetting a handle", () => {
  test("gives the player a generated handle, and blocks the old one with the reason and no user id", async () => {
    await set("u1", "Nasty");
    const result = await reset("u1", "Nasty");
    expect(result).toEqual({ handle: expect.stringMatching(/^player-\d{4}$/) });
    expect(await readOwnHandle(db, "u1", SETTINGS, T0)).toEqual({ ...result, changeableAt: null });
    expect(await rows("select * from pithy_auth_handle_blocks")).toEqual([
      { id: 1, folded: "nasty", handle: "Nasty", reason: "abuse", blocked_at: T0.getTime() },
    ]);
  });

  test("clears a running cooldown, and the free change is exactly one", async () => {
    await set("u1", "Ada");
    await set("u1", "Nasty", at(1));
    await reset("u1", "Nasty", at(2));
    expect(await set("u1", "Grace", at(3))).toEqual({ handle: "Grace", changeableAt: at(27).toISOString() });
    expect(await set("u1", "Lady", at(4))).toMatchObject({ code: "auth/handle_cooldown" });
    // The handle given up before the reset is no second free change.
    expect(await set("u1", "Ada", at(4))).toEqual(TAKEN);
    expect(await set("u1", "Lady", at(27))).toMatchObject({ handle: "Lady" });
  });

  test("two changes racing for the free one: only the first lands, though it changes nothing but case", async () => {
    await set("u1", "Nasty");
    await reset("u1", "Nasty", T0, { generate: () => "player-4821" });
    let first: Awaited<ReturnType<typeof set>> | undefined;
    const moderate = async (): Promise<ModerationVerdict> => {
      first = await set("u1", "Player-4821", at(1));
      return { verdict: "allow" };
    };
    expect(await set("u1", "Grace", at(1), { moderate })).toEqual(TAKEN);
    expect(first).toMatchObject({ handle: "Player-4821" });
    expect(await readOwnHandle(db, "u1", SETTINGS, at(1))).toEqual({ handle: "Player-4821", changeableAt: at(25) });
    expect((await everything()).holds).toEqual([]);
  });

  test("a take-back the reset overtakes is refused, and the handle stays held for its player", async () => {
    await set("u1", "Ada");
    await set("u1", "Nasty", at(1));
    let after: Awaited<ReturnType<typeof everything>> | undefined;
    const moderate = async (): Promise<ModerationVerdict> => {
      await reset("u1", "Nasty", at(2));
      after = await everything();
      return { verdict: "allow" };
    };
    expect(await set("u1", "Ada", at(2), { moderate })).toEqual(TAKEN);
    expect(after?.holds).toEqual([{ folded: "ada", user_id: "u1", expires_at: at(25).getTime() }]);
    expect(await everything()).toEqual(after);
    expect(await set("u2", "Ada", at(3))).toEqual(TAKEN);
    expect(await set("u1", "Ada", at(3))).toMatchObject({ handle: "Ada" });
  });

  test("taking back the handle given up before the reset is the free change, and starts the cooldown", async () => {
    await set("u1", "Ada");
    await set("u1", "Nasty", at(1));
    await reset("u1", "Nasty", at(2));
    expect(await set("u1", "Ada", at(3))).toEqual({ handle: "Ada", changeableAt: at(27).toISOString() });
    expect(await set("u1", "Lady", at(4))).toMatchObject({ code: "auth/handle_cooldown" });
  });

  test("a handle the player changed since is refused, and nothing changes", async () => {
    await set("u1", "Nasty");
    await set("u1", "Ada", at(1));
    const before = await everything();
    expect(await reset("u1", "Nasty", at(2))).toEqual({ code: "auth/handle_changed" });
    expect(await everything()).toEqual(before);
  });

  test("a handle the player changes while the reset is in flight is refused, with no block left behind", async () => {
    await set("u1", "Nasty");
    let raced: Awaited<ReturnType<typeof everything>> | undefined;
    // The reset has read the account and drawn its handle; the player's change lands before the batch.
    const racing = new Proxy(d1, {
      get(target, key) {
        if (key !== "batch") return Reflect.get(target, key).bind(target);
        return async (statements: Parameters<D1Database["batch"]>[0]) => {
          if (!raced) {
            await set("u1", "Ada", at(1));
            raced = await everything();
          }
          return target.batch(statements);
        };
      },
    });
    await expect(
      resetHandle(db, racing, { userId: "u1", handle: "Nasty", reason: "abuse", settings: SETTINGS, now: at(1) }),
    ).rejects.toMatchObject({ payload: { code: "auth/handle_changed" } });
    expect(raced).toBeDefined();
    expect(await everything()).toEqual(raced);
  });

  test("a generated handle somebody takes while the reset is in flight is drawn again, not reported", async () => {
    await set("u1", "Nasty");
    let batches = 0;
    const racing = new Proxy(d1, {
      get(target, key) {
        if (key !== "batch") return Reflect.get(target, key).bind(target);
        return async (statements: Parameters<D1Database["batch"]>[0]) => {
          if (batches++ === 0) await set("u2", "player-1111");
          const results = await target.batch(statements);
          if (batches === 1) expect((await everything()).blocks).toEqual([]);
          return results;
        };
      },
    });
    const generate = (_settings: HandleSettings, attempt: number) => (attempt === 0 ? "player-1111" : "player-2222");
    expect(
      await resetHandle(db, racing, {
        userId: "u1",
        handle: "Nasty",
        reason: "abuse",
        settings: SETTINGS,
        now: T0,
        generate,
      }),
    ).toEqual({ handle: "player-2222" });
    expect(batches).toBe(2);
    expect(await readOwnHandle(db, "u2", SETTINGS, T0)).toMatchObject({ handle: "player-1111" });
  });

  test("a write that fails part way changes nothing", async () => {
    await set("u1", "Nasty");
    const before = await everything();
    await d1
      .prepare(
        "create trigger refuse_reset before update on pithy_auth_handles begin select raise(abort, 'refused'); end",
      )
      .run();
    await expect(reset("u1", "Nasty")).rejects.toThrow(/refused/);
    expect(await everything()).toEqual(before);
  });

  test("the generated handle is neither taken, held nor blocked, by any look-alike of it", async () => {
    await user("u3");
    await user("u4");
    await set("u2", "player-1000");
    await set("u3", "PLAYER-2000");
    await set("u3", "Other", at(1));
    await set("u4", "player-3000");
    await reset("u4", "player-3000", at(1), { generate: () => "player-9999" });
    await set("u1", "Nasty");
    const draws = ["player-1ooo", "player-2000", "player-3000", "player-4000"];
    let drawn = 0;
    const generate = () => draws[drawn++ % draws.length] ?? "";
    expect(await reset("u1", "Nasty", at(2), { generate })).toEqual({ handle: "player-4000" });
  });

  test("a range with nothing free is refused with a code, and nothing changes", async () => {
    await set("u2", "a", T0, { settings: HandleSettings.parse({ minLength: 1, maxLength: 1 }) });
    await set("u1", "Nasty");
    const before = await everything();
    expect(await reset("u1", "Nasty", T0, { generate: () => "a" })).toEqual({ code: "auth/handle_none_free" });
    expect(await everything()).toEqual(before);
  });

  test("a range of one character still gives a handle while one is free", async () => {
    const settings = HandleSettings.parse({ minLength: 1, maxLength: 1 });
    await set("u1", "x", T0, { settings });
    const result = await reset("u1", "x", T0, { settings });
    expect(result).toEqual({ handle: expect.stringMatching(/^[a-z0-9]$/) });
    expect(result).not.toEqual({ handle: "x" });
  });

  test("an account with no handle is refused with its own code", async () => {
    expect(await reset("u1", "Nasty")).toEqual({ code: "auth/handle_not_set" });
    expect((await everything()).blocks).toEqual([]);
  });
});

describe("a blocked handle", () => {
  beforeEach(async () => {
    await set("u1", "Nasty");
    await reset("u1", "Nasty");
  });

  test.each([
    ["before the cooldown ends", 1],
    ["long after it", 1000],
  ])("is taken for everyone %s, in every look-alike, its previous owner included", async (_name, hours) => {
    for (const handle of ["Nasty", "nasty", "NASTY"]) {
      expect(await set("u1", handle, at(hours))).toEqual(TAKEN);
      expect(await set("u2", handle, at(hours))).toEqual(TAKEN);
    }
  });

  test("is taken for a player holding it from a change of their own", async () => {
    await d1
      .prepare("insert into pithy_auth_handle_holds (folded, user_id, expires_at) values ('nasty', 'u1', ?)")
      .bind(at(24).getTime())
      .run();
    expect(await set("u1", "Nasty", at(1))).toEqual(TAKEN);
    // Nor does the export say it is there to take back.
    expect((await exportHandle(db, "u1"))?.held).toEqual([]);
  });

  test("a block that lands while a player's write of that handle is in flight is honored", async () => {
    const block = async (): Promise<ModerationVerdict> => {
      await d1
        .prepare(
          "insert into pithy_auth_handle_blocks (folded, handle, reason, blocked_at) values ('rude', 'Rude', 'x', 0)",
        )
        .run();
      return { verdict: "allow" };
    };
    expect(await set("u2", "Rude", T0, { moderate: block })).toEqual(TAKEN);
    expect(await readOwnHandle(db, "u2", SETTINGS, T0)).toMatchObject({ handle: null });
    await d1.prepare("delete from pithy_auth_handle_blocks where folded = 'rude'").run();
    await set("u2", "Grace");
    expect(await set("u2", "Rude", T0, { moderate: block })).toEqual(TAKEN);
    expect(await readOwnHandle(db, "u2", SETTINGS, T0)).toMatchObject({ handle: "Grace" });
  });

  test("looks up as a held one does, for as long as it is blocked", async () => {
    expect(await lookupHandle(db, "NASTY", at(1000))).toEqual({ handle: "NASTY", held: true });
  });

  test("survives its player's erasure, and names nobody", async () => {
    await d1.batch(eraseHandleStatements(db, d1, "u1", at(1), SETTINGS));
    await d1.prepare("delete from pithy_auth_users where id = 'u1'").run();
    expect(await isBlocked(db, "nasty")).toBe(true);
    expect(JSON.stringify(await rows("select * from pithy_auth_handle_blocks"))).not.toContain("u1");
    expect(await set("u2", "Nasty", at(1000))).toEqual(TAKEN);
  });

  test("is free to anyone once it is unblocked, by any look-alike, and unblocking again finds nothing", async () => {
    expect(await unblockHandle(db, "nASTY")).toMatchObject({ handle: "Nasty", reason: "abuse", blockedAt: T0 });
    expect(await unblockHandle(db, "Nasty")).toBeNull();
    expect(await lookupHandle(db, "Nasty", T0)).toBeNull();
    expect(await set("u2", "Nasty")).toEqual({ handle: "Nasty", changeableAt: null });
  });

  test("a hold on it goes with the reset, so unblocking frees it for everyone", async () => {
    await set("u2", "Rude");
    await d1
      .prepare("insert into pithy_auth_handle_holds (folded, user_id, expires_at) values ('rude', 'u2', ?)")
      .bind(at(24).getTime())
      .run();
    await reset("u2", "Rude");
    await unblockHandle(db, "Rude");
    await user("u3");
    expect(await set("u3", "Rude", at(1))).toMatchObject({ handle: "Rude" });
  });

  test("is listed newest first, a page at a time, on a cursor that does not hold the handle", async () => {
    await set("u2", "Rude");
    await reset("u2", "Rude", at(1));
    const first = await listHandleBlocks(db, { limit: 1 });
    expect(first.items.map((block) => block.handle)).toEqual(["Rude"]);
    expect(atob(first.nextCursor ?? "")).not.toMatch(/rude|nasty/i);
    const second = await listHandleBlocks(db, { limit: 1, cursor: first.nextCursor ?? undefined });
    expect(second.items.map((block) => block.handle)).toEqual(["Nasty"]);
    expect(second.nextCursor).toBeNull();
  });
});

describe("finding who shows a handle", () => {
  test("folds as uniqueness folds, and finds nobody for a free, held or blocked one", async () => {
    await set("u1", "B0b");
    expect(await findByHandle(db, "bob")).toEqual({ userId: "u1", handle: "B0b" });
    await reset("u1", "B0b");
    expect(await findByHandle(db, "bob")).toBeNull();
    expect(await findByHandle(db, "nobody")).toBeNull();
  });
});
