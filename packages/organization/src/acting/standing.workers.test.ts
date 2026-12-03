// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { AUTH_MIGRATION_ORDER } from "@pithy-sh/auth/src/migrations/0001_init";
import { AUTH_MIGRATIONS } from "@pithy-sh/auth/src/migrations/set";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import type { MigrationProvider } from "kysely/migration";
import { beforeEach, describe, expect, test } from "vitest";
import { Membership } from "../data/membership";
import { Organization } from "../data/organization";
import { MEMBERSHIPS_TABLE, ORGANIZATIONS_TABLE, organizationDatabase } from "../data/tables";
import { ORGANIZATION_MIGRATION_ORDER } from "../migrations/0001_init";
import { ORGANIZATION_MIGRATIONS } from "../migrations/set";
import { defineRoles, ORGANIZATION_POWERS } from "../roles/roles";
import { memberStandingOf } from "./standing";

/**
 * The member check a Workflow asks with no request: the account, the membership and the role, read from the rows a
 * request's seam reads.
 */

const ACME = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-10-23T12:00:00.000Z");

const catalog = defineRoles({
  powers: ["analytics:read"],
  roles: {
    member: ["organization:read"],
    analyst: ["organization:read", "analytics:read"],
    admin: [...ORGANIZATION_POWERS, "analytics:read"],
  },
  administrativePower: "organization:manage",
});

const TABLES = [
  "pithy_organization_foundings",
  "pithy_organization_lifecycle",
  "pithy_organization_acting",
  "pithy_organization_ownership_nominations",
  "pithy_organization_invitations",
  "pithy_organization_memberships",
  "pithy_organization_organizations",
  "pithy_auth_accounts",
  "pithy_auth_app_attest_keys",
  "pithy_auth_attestation_challenges",
  "pithy_auth_devices",
  "pithy_auth_jwks",
  "pithy_auth_rate_limit",
  "pithy_auth_rotated_tokens",
  "pithy_auth_user_lifecycle",
  "pithy_auth_verification_outcomes",
  "pithy_auth_sessions",
  "pithy_auth_users",
  "pithy_auth_verifications",
  "pithy_migrations",
  "pithy_migrations_lock",
];

function provider(): MigrationProvider {
  const registry = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: AUTH_MIGRATIONS },
    {
      database: "app",
      namespace: "organization",
      order: ORGANIZATION_MIGRATION_ORDER,
      migrations: ORGANIZATION_MIGRATIONS,
    },
  ]);
  const found = registry.app;
  if (!found) throw new Error('expected a provider for database "app"');
  return found;
}

async function seedUser(id: string): Promise<void> {
  await env.DB.prepare(
    "insert into pithy_auth_users (id, name, email, email_verified, image, locale, created_at, updated_at) values (?, ?, ?, 1, null, null, ?, ?)",
  )
    .bind(id, id, `${id}@example.com`, NOW.toISOString(), NOW.toISOString())
    .run();
}

async function member(userId: string, role: string): Promise<void> {
  await organizationDatabase(env.DB)
    .insertInto(MEMBERSHIPS_TABLE)
    .values(Membership.encode({ id: crypto.randomUUID(), organizationId: ACME, userId, role, createdAt: NOW }))
    .execute();
}

const standing = memberStandingOf(catalog);
const check = (userId: string) => standing({ DB: env.DB }, { userId, organizationId: ACME, now: NOW });

beforeEach(async () => {
  for (const table of TABLES) await env.DB.exec(`DROP TABLE IF EXISTS ${table}`);
  await runMigrations(env.DB, provider());
  await organizationDatabase(env.DB)
    .insertInto(ORGANIZATIONS_TABLE)
    .values(Organization.encode({ id: ACME, name: "Acme", slug: "acme", logo: null, createdAt: NOW, updatedAt: NOW }))
    .execute();
  for (const [id, role] of [
    ["ana", "analyst"],
    ["mel", "member"],
  ] as const) {
    await seedUser(id);
    await member(id, role);
  }
  await seedUser("out");
});

describe("memberStandingOf", () => {
  test("a member's role is asked through the catalog", async () => {
    const analyst = await check("ana");
    expect(analyst.state).toBe("member");
    if (analyst.state !== "member") return;
    expect(analyst.acting.organizationId).toBe(ACME);
    expect(analyst.acting.roleAllows("analytics:read")).toBe(true);
    expect(analyst.acting.roleAllows("organization:manage")).toBe(false);
    expect(analyst.acting.roleAllows("undeclared:power")).toBe(false);
    const plain = await check("mel");
    expect(plain.state === "member" && plain.acting.roleAllows("analytics:read")).toBe(false);
  });

  test("no membership, and no account, refuse as not a member", async () => {
    expect(await check("out")).toEqual({ state: "refused", reason: "not_member" });
    expect(await check("nobody")).toEqual({ state: "refused", reason: "not_member" });
  });

  test("a deleted or suspended account refuses as inactive", async () => {
    await env.DB.prepare("update pithy_auth_users set deleted_at = ? where id = 'ana'").bind(NOW.getTime()).run();
    expect(await check("ana")).toEqual({ state: "refused", reason: "account_inactive" });
    await env.DB.prepare("update pithy_auth_users set suspended_at = ? where id = 'mel'").bind(NOW.getTime()).run();
    expect(await check("mel")).toEqual({ state: "refused", reason: "account_inactive" });
  });

  test("a suspended organization refuses as inactive, and a deleted one as not a member", async () => {
    await env.DB.prepare("update pithy_organization_organizations set suspended_at = ? where id = ?")
      .bind(NOW.getTime(), ACME)
      .run();
    expect(await check("ana")).toEqual({ state: "refused", reason: "organization_inactive" });
    await env.DB.prepare("update pithy_organization_organizations set suspended_at = null, deleted_at = ? where id = ?")
      .bind(NOW.getTime(), ACME)
      .run();
    expect(await check("ana")).toEqual({ state: "refused", reason: "not_member" });
  });

  test("a missing binding is a wiring fault", async () => {
    await expect(standing({}, { userId: "ana", organizationId: ACME })).rejects.toThrow(/not configured/);
  });
});
