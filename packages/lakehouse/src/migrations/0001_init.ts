// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates `pithy_lakehouse_saved_queries`. The name is the primary key, so two records can never share an address.
 * No run statistic lives here: runs append to the Basin run log, and a run writes nothing to D1.
 */
export const lakehouse_0001_init: Migration = {
  up: async (db: Kysely<unknown>) => {
    await db.schema
      .createTable("pithyLakehouseSavedQueries")
      .addColumn("name", "text", (c) => c.primaryKey())
      .addColumn("purpose", "text", (c) => c.notNull())
      .addColumn("power", "text", (c) => c.notNull())
      .addColumn("query", "text", (c) => c.notNull())
      .addColumn("parameters", "text", (c) => c.notNull())
      .addColumn("maxBytesScanned", "integer")
      .addColumn("createdByKind", "text", (c) => c.notNull())
      .addColumn("createdById", "text", (c) => c.notNull())
      .addColumn("createdOnBehalfOf", "text")
      .addColumn("createdAt", "integer", (c) => c.notNull())
      .addColumn("updatedAt", "integer", (c) => c.notNull())
      .execute();
  },

  down: async (db: Kysely<unknown>) => {
    await db.schema.dropTable("pithyLakehouseSavedQueries").execute();
  },
};
