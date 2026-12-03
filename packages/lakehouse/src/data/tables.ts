// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createDatabase, type DatabaseSchema } from "@pithy-sh/core/src/data/db";
import type { Kysely } from "kysely";
import type { z } from "zod";
import { SavedQueryRecord } from "./records";
import { ScheduleRecord } from "./schedule";
import { ScheduleWindowRecord } from "./window";

/** The saved-query table. `createDatabase` installs `CamelCasePlugin`, so query code never types `pithy_lakehouse_*`. */
export const SAVED_QUERIES_TABLE = "pithyLakehouseSavedQueries";

/** The schedule table: `pithy_lakehouse_schedules`. */
export const SCHEDULES_TABLE = "pithyLakehouseSchedules";

/** The window ledger: `pithy_lakehouse_schedule_windows`. */
export const SCHEDULE_WINDOWS_TABLE = "pithyLakehouseScheduleWindows";

/** The capability's D1 tables. */
export function lakehouseTables(): Record<string, z.ZodObject> {
  return {
    [SAVED_QUERIES_TABLE]: SavedQueryRecord,
    [SCHEDULES_TABLE]: ScheduleRecord,
    [SCHEDULE_WINDOWS_TABLE]: ScheduleWindowRecord,
  };
}

type LakehouseTables = {
  [SAVED_QUERIES_TABLE]: typeof SavedQueryRecord;
  [SCHEDULES_TABLE]: typeof ScheduleRecord;
  [SCHEDULE_WINDOWS_TABLE]: typeof ScheduleWindowRecord;
};
export type LakehouseDatabase = Kysely<DatabaseSchema<LakehouseTables>>;

/** The D1 binding `createDatabase` takes. */
export type D1Binding = Parameters<typeof createDatabase>[0];

export function lakehouseDatabase(d1: D1Binding): LakehouseDatabase {
  return createDatabase(d1, lakehouseTables()) as unknown as LakehouseDatabase;
}
