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

const TABLE = "pithy_auth_handle_blocks";

function provider(handles: boolean): MigrationProvider {
  const found = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: authMigrations(handles) },
  ]).app;
  if (!found) throw new Error('expected a provider for database "app"');
  return found;
}

async function tables(): Promise<string[]> {
  const rows = await env.DB.prepare("select name from sqlite_master where type = 'table'").all<{ name: string }>();
  return rows.results.map((row) => row.name);
}

const block = (folded: string) =>
  env.DB.prepare(`insert into ${TABLE} (folded, handle, reason, blocked_at) values (?, ?, 'abuse', 0)`)
    .bind(folded, folded)
    .run();

beforeEach(async () => {
  await env.DB.prepare("pragma defer_foreign_keys = on").run();
  for (const name of (await tables()).filter((table) => table.startsWith("pithy_"))) {
    await env.DB.prepare(`drop table if exists ${name}`).run();
  }
});

describe("auth_0014_handle_blocks", () => {
  test("without handles, there is no block table", async () => {
    await runMigrations(env.DB, provider(false));
    expect(await tables()).not.toContain(TABLE);
  });

  test("with handles, up adds a table with no user id, unique by the folded form", async () => {
    await runMigrations(env.DB, provider(true));
    const columns = await env.DB.prepare("select name from pragma_table_info(?)").bind(TABLE).all<{ name: string }>();
    expect(columns.results.map((row) => row.name)).toEqual(["id", "folded", "handle", "reason", "blocked_at"]);
    await block("ada");
    await expect(block("ada")).rejects.toThrow(/UNIQUE/);
  });

  test("down takes the block table away and leaves the handle tables, and up again is clean", async () => {
    await runMigrations(env.DB, provider(true));
    await rollbackThrough(env.DB, provider(true), "0014_handle_blocks");
    expect(await tables()).not.toContain(TABLE);
    expect(await tables()).toEqual(expect.arrayContaining(["pithy_auth_handles", "pithy_auth_handle_holds"]));
    await runMigrations(env.DB, provider(true));
    await expect(block("ada")).resolves.toBeDefined();
  });
});
