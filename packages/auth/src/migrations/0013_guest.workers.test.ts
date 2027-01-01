// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import type { MigrationProvider } from "kysely/migration";
import { beforeEach, describe, expect, test } from "vitest";
import { rollbackThrough } from "../test-utils/rollbackThrough";
import { AUTH_MIGRATION_ORDER } from "./0001_init";
import { AUTH_MIGRATIONS } from "./set";

/** The auth set as `pithy migrate` composes it, through `upTo` when named, so a row can predate `0013`. */
function provider(upTo?: keyof typeof AUTH_MIGRATIONS): MigrationProvider {
  const keys = Object.keys(AUTH_MIGRATIONS) as (keyof typeof AUTH_MIGRATIONS)[];
  const kept = upTo === undefined ? keys : keys.slice(0, keys.indexOf(upTo) + 1);
  const found = createMigrationRegistry([
    {
      database: "app",
      namespace: "auth",
      order: AUTH_MIGRATION_ORDER,
      migrations: Object.fromEntries(kept.map((key) => [key, AUTH_MIGRATIONS[key]])),
    },
  ]).app;
  if (!found) throw new Error('expected a provider for database "app"');
  return found;
}

async function userColumns(): Promise<string[]> {
  const rows = await env.DB.prepare("select name from pragma_table_info('pithy_auth_users')").all<{ name: string }>();
  return rows.results.map((row) => row.name);
}

const seedUser = () =>
  env.DB.prepare(
    "insert into pithy_auth_users (id, name, email, email_verified, created_at, updated_at) values ('u1', 'Sam', 'u1@test.com', 1, 'x', 'x')",
  ).run();

beforeEach(async () => {
  const tables = await env.DB.prepare(
    "select name from sqlite_master where type = 'table' and name like 'pithy_%'",
  ).all<{ name: string }>();
  for (const { name } of tables.results) await env.DB.prepare(`drop table "${name}"`).run();
});

describe("auth_0013_guest", () => {
  test("up marks every existing account as no guest", async () => {
    await runMigrations(env.DB, provider("0011_retained_basis_key"));
    await seedUser();
    await runMigrations(env.DB, provider());
    expect(await env.DB.prepare("select is_guest from pithy_auth_users").first()).toEqual({ is_guest: 0 });
  });

  test("up runs beside the column Better Auth's own anonymous plugin added", async () => {
    await runMigrations(env.DB, provider("0011_retained_basis_key"));
    await env.DB.prepare("alter table pithy_auth_users add column is_anonymous integer").run();
    await runMigrations(env.DB, provider());
    expect(await userColumns()).toEqual(expect.arrayContaining(["is_anonymous", "is_guest"]));
  });

  test("down takes the column away, the account stays, and up again is clean", async () => {
    await runMigrations(env.DB, provider());
    await seedUser();
    await rollbackThrough(env.DB, provider(), "0013_guest");
    expect(await userColumns()).not.toContain("is_guest");
    expect(await env.DB.prepare("select id from pithy_auth_users").first()).toEqual({ id: "u1" });
    await runMigrations(env.DB, provider());
    expect(await userColumns()).toContain("is_guest");
  });
});
