// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Adds `pithy_lakehouse_schedules.materialization`, `system_job` and `lakehouse`: the declared materialization a
 * config-declared schedule runs, the system job it runs under, and the lakehouse it runs on, which with its name is its
 * identity. All three are null on a schedule of a saved query, which every row before this one is: @pithy-sh/lakehouse
 * 0.1.0, the only release before it, shipped without config-declared schedules, so no system row needs migrating.
 * Nullable, since SQLite adds a `NOT NULL` column only with a constant default.
 */
export const lakehouse_0002_system_schedules: Migration = {
  up: async (db: Kysely<unknown>) => {
    await db.schema.alterTable("pithyLakehouseSchedules").addColumn("materialization", "text").execute();
    await db.schema.alterTable("pithyLakehouseSchedules").addColumn("systemJob", "text").execute();
    await db.schema.alterTable("pithyLakehouseSchedules").addColumn("lakehouse", "text").execute();
  },

  down: async (db: Kysely<unknown>) => {
    await db.schema.alterTable("pithyLakehouseSchedules").dropColumn("lakehouse").execute();
    await db.schema.alterTable("pithyLakehouseSchedules").dropColumn("systemJob").execute();
    await db.schema.alterTable("pithyLakehouseSchedules").dropColumn("materialization").execute();
  },
};
