// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Whether an account is a guest, on `pithy_auth_users`. Every account already there has an email, so the column
 * starts at 0. `down` drops it, which leaves a guest's row as an ordinary one with a placeholder address.
 *
 * Named `is_guest` rather than `is_anonymous`, the column Better Auth's own anonymous plugin adds: a project that
 * composed that plugin and migrated has one already, and adding it again would fail part-way through its migration.
 */
export const auth_0013_guest: Migration = {
  async up(db: Kysely<unknown>): Promise<void> {
    await db.schema
      .alterTable("pithyAuthUsers")
      .addColumn("isGuest", "integer", (column) => column.notNull().defaultTo(0))
      .execute();
  },
  async down(db: Kysely<unknown>): Promise<void> {
    await db.schema.alterTable("pithyAuthUsers").dropColumn("isGuest").execute();
  },
};
