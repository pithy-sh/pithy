// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { Migration } from "kysely/migration";

/**
 * Creates `pithy_lakehouse_saved_queries`, `pithy_lakehouse_schedules` and `pithy_lakehouse_schedule_windows`. A saved
 * query's name is its primary key, so two records can never share an address, and a window is keyed on its schedule
 * and start, so a tick opens it once, and goes with its schedule through the foreign key. No run statistic lives here: runs append to the Basin run log, and a run writes
 * nothing to D1 but its window's state and, when its owner loses the power, its schedule's pause.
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
    await db.schema
      .createTable("pithyLakehouseSchedules")
      .addColumn("id", "text", (c) => c.primaryKey())
      .addColumn("queryName", "text", (c) => c.notNull())
      .addColumn("target", "text", (c) => c.notNull())
      .addColumn("cadence", "text", (c) => c.notNull())
      .addColumn("offsetMinutes", "integer", (c) => c.notNull())
      .addColumn("windowFrom", "text", (c) => c.notNull())
      .addColumn("windowTo", "text", (c) => c.notNull())
      .addColumn("arguments", "text", (c) => c.notNull())
      .addColumn("organizationId", "text", (c) => c.notNull())
      .addColumn("ownerKind", "text", (c) => c.notNull())
      .addColumn("ownerId", "text", (c) => c.notNull())
      .addColumn("ownerOnBehalfOf", "text")
      .addColumn("maxBytesScanned", "integer")
      .addColumn("status", "text", (c) => c.notNull())
      .addColumn("pausedReason", "text")
      .addColumn("pausedAt", "integer")
      .addColumn("nextWindowStart", "integer", (c) => c.notNull())
      .addColumn("createdAt", "integer", (c) => c.notNull())
      .addColumn("updatedAt", "integer", (c) => c.notNull())
      .execute();
    await db.schema
      .createIndex("pithyLakehouseSchedulesOrganization")
      .on("pithyLakehouseSchedules")
      .columns(["organizationId", "createdAt"])
      .execute();
    await db.schema
      .createIndex("pithyLakehouseSchedulesStatus")
      .on("pithyLakehouseSchedules")
      .column("status")
      .execute();
    await db.schema
      .createTable("pithyLakehouseScheduleWindows")
      .addColumn("scheduleId", "text", (c) => c.notNull())
      .addColumn("windowStart", "integer", (c) => c.notNull())
      .addColumn("windowEnd", "integer", (c) => c.notNull())
      .addColumn("attempt", "integer", (c) => c.notNull())
      .addColumn("state", "text", (c) => c.notNull())
      .addColumn("outcome", "text")
      .addColumn("skippedPeriods", "integer")
      .addColumn("updatedAt", "integer", (c) => c.notNull())
      .addPrimaryKeyConstraint("pithyLakehouseScheduleWindowsKey", ["scheduleId", "windowStart"])
      .addForeignKeyConstraint(
        "pithyLakehouseScheduleWindowsSchedule",
        ["scheduleId"],
        "pithyLakehouseSchedules",
        ["id"],
        (fk) => fk.onDelete("cascade"),
      )
      .execute();
    await db.schema
      .createIndex("pithyLakehouseScheduleWindowsState")
      .on("pithyLakehouseScheduleWindows")
      .columns(["state", "scheduleId"])
      .execute();
  },

  down: async (db: Kysely<unknown>) => {
    await db.schema.dropIndex("pithyLakehouseScheduleWindowsState").execute();
    await db.schema.dropTable("pithyLakehouseScheduleWindows").execute();
    await db.schema.dropIndex("pithyLakehouseSchedulesStatus").execute();
    await db.schema.dropIndex("pithyLakehouseSchedulesOrganization").execute();
    await db.schema.dropTable("pithyLakehouseSchedules").execute();
    await db.schema.dropTable("pithyLakehouseSavedQueries").execute();
  },
};
