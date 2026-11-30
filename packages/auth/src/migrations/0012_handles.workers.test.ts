// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import type { MigrationProvider } from "kysely/migration";
import { beforeEach, describe, expect, test } from "vitest";
import { rollbackThrough } from "../test-utils/rollbackThrough";
import { AUTH_MIGRATION_ORDER } from "./0001_init";
import { authMigrations } from "./set";

function provider(handles: boolean): MigrationProvider {
  const found = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: authMigrations(handles) },
  ]).app;
  if (!found) throw new Error('expected a provider for database "app"');
  return found;
}

async function names(type: "table" | "index"): Promise<string[]> {
  const rows = await env.DB.prepare("select name from sqlite_master where type = ?").bind(type).all<{ name: string }>();
  return rows.results.map((row) => row.name);
}

async function columns(table: string): Promise<string[]> {
  const rows = await env.DB.prepare("select name from pragma_table_info(?)").bind(table).all<{ name: string }>();
  return rows.results.map((row) => row.name).sort();
}

beforeEach(async () => {
  await env.DB.prepare("pragma defer_foreign_keys = on").run();
  for (const row of (
    await env.DB.prepare("select name from sqlite_master where type = 'table' and name like 'pithy_%'").all<{
      name: string;
    }>()
  ).results) {
    await env.DB.prepare(`drop table if exists ${row.name}`).run();
  }
});

describe("auth_0012_handles", () => {
  test("without handles, no handle table, no hold table, and the user table is as it was", async () => {
    await runMigrations(env.DB, provider(false));
    const tables = await names("table");
    expect(tables).not.toContain("pithy_auth_handles");
    expect(tables).not.toContain("pithy_auth_handle_holds");
    expect(await columns("pithy_auth_users")).not.toContain("handle");
  });

  test("with handles, up adds the handle table and the hold table", async () => {
    await runMigrations(env.DB, provider(true));
    expect(await columns("pithy_auth_handles")).toEqual(["changed_at", "folded", "handle", "set_at", "user_id"]);
    expect(await columns("pithy_auth_handle_holds")).toEqual(["expires_at", "folded", "user_id"]);
    expect(await names("index")).toEqual(
      expect.arrayContaining(["pithy_auth_handles_folded_idx", "pithy_auth_handle_holds_user_id_idx"]),
    );
  });

  test("the folded form is unique", async () => {
    await runMigrations(env.DB, provider(true));
    const user = (id: string) =>
      env.DB.prepare(
        "insert into pithy_auth_users (id, name, email, email_verified, created_at, updated_at) values (?, ?, ?, 0, '', '')",
      )
        .bind(id, id, `${id}@test.com`)
        .run();
    await user("u1");
    await user("u2");
    const set = (id: string, handle: string) =>
      env.DB.prepare("insert into pithy_auth_handles (user_id, handle, folded, set_at) values (?, ?, ?, 0)")
        .bind(id, handle, handle.toLowerCase())
        .run();
    await set("u1", "Ada");
    await expect(set("u2", "ada")).rejects.toThrow(/UNIQUE/);
  });

  test("down takes both tables away, and up again is clean", async () => {
    await runMigrations(env.DB, provider(true));
    await rollbackThrough(env.DB, provider(true), "0012_handles");
    const tables = await names("table");
    expect(tables).not.toContain("pithy_auth_handles");
    expect(tables).not.toContain("pithy_auth_handle_holds");
    expect(tables).toContain("pithy_auth_users");
    await runMigrations(env.DB, provider(true));
    expect(await names("table")).toContain("pithy_auth_handle_holds");
  });
});
