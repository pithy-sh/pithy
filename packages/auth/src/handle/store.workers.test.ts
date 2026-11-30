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
import { HandleSettings } from "./config";
import {
  eraseHandleStatements,
  exportHandle,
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
