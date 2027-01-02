// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

const FOLDED_INDEX = "pithyAuthHandleBlocksFoldedIdx";

/**
 * The handles an operator took away, composed only under `auth({ handles })`: `pithy_auth_handle_blocks`, one row
 * per blocked handle, unique by its folded form. It has no user id, and no foreign key, so nothing about an account
 * removes a block. See `../data/handle.ts`. The date is `integer`, ms-epoch.
 */
export const auth_0014_handle_blocks: Migration = {
  async up(db: Kysely<unknown>): Promise<void> {
    await db.schema
      .createTable("pithyAuthHandleBlocks")
      .addColumn("id", "integer", (c) => c.primaryKey().autoIncrement())
      .addColumn("folded", "text", (c) => c.notNull())
      .addColumn("handle", "text", (c) => c.notNull())
      .addColumn("reason", "text", (c) => c.notNull())
      .addColumn("blockedAt", "integer", (c) => c.notNull())
      .execute();
    await db.schema.createIndex(FOLDED_INDEX).unique().on("pithyAuthHandleBlocks").column("folded").execute();
  },
  async down(db: Kysely<unknown>): Promise<void> {
    await db.schema.dropIndex(FOLDED_INDEX).execute();
    await db.schema.dropTable("pithyAuthHandleBlocks").execute();
  },
};
