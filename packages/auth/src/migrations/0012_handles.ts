// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

const FOLDED_INDEX = "pithyAuthHandlesFoldedIdx";
const HOLD_OWNER_INDEX = "pithyAuthHandleHoldsUserIdIdx";
const HOLD_EXPIRY_INDEX = "pithyAuthHandleHoldsExpiresAtIdx";

/**
 * Public handles, composed only under `auth({ handles })`: `pithy_auth_handles`, one row per account that has
 * a handle, unique by its folded form, and `pithy_auth_handle_holds`, the folded handles given up and not yet
 * free. See `../data/handle.ts`. Every date is `integer`, ms-epoch.
 */
export const auth_0012_handles: Migration = {
  async up(db: Kysely<unknown>): Promise<void> {
    await db.schema
      .createTable("pithyAuthHandles")
      .addColumn("userId", "text", (c) => c.primaryKey().references("pithyAuthUsers.id").onDelete("cascade"))
      .addColumn("handle", "text", (c) => c.notNull())
      .addColumn("folded", "text", (c) => c.notNull())
      .addColumn("setAt", "integer", (c) => c.notNull())
      .addColumn("changedAt", "integer")
      .execute();
    await db.schema.createIndex(FOLDED_INDEX).unique().on("pithyAuthHandles").column("folded").execute();
    await db.schema
      .createTable("pithyAuthHandleHolds")
      .addColumn("folded", "text", (c) => c.primaryKey())
      .addColumn("userId", "text")
      .addColumn("expiresAt", "integer", (c) => c.notNull())
      .execute();
    await db.schema.createIndex(HOLD_OWNER_INDEX).on("pithyAuthHandleHolds").column("userId").execute();
    await db.schema.createIndex(HOLD_EXPIRY_INDEX).on("pithyAuthHandleHolds").column("expiresAt").execute();
  },
  async down(db: Kysely<unknown>): Promise<void> {
    await db.schema.dropIndex(HOLD_EXPIRY_INDEX).execute();
    await db.schema.dropIndex(HOLD_OWNER_INDEX).execute();
    await db.schema.dropTable("pithyAuthHandleHolds").execute();
    await db.schema.dropIndex(FOLDED_INDEX).execute();
    await db.schema.dropTable("pithyAuthHandles").execute();
  },
};
