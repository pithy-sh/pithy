// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createDatabase, type DatabaseSchema } from "@pithy-sh/core/src/data/db";
import type { Kysely } from "kysely";
import type { z } from "zod";
import { SavedQueryRecord } from "./records";

/** The saved-query table. `createDatabase` installs `CamelCasePlugin`, so query code never types `pithy_lakehouse_*`. */
export const SAVED_QUERIES_TABLE = "pithyLakehouseSavedQueries";

/** The capability's one D1 table. */
export function lakehouseTables(): Record<string, z.ZodObject> {
  return { [SAVED_QUERIES_TABLE]: SavedQueryRecord };
}

type LakehouseTables = { [SAVED_QUERIES_TABLE]: typeof SavedQueryRecord };
export type LakehouseDatabase = Kysely<DatabaseSchema<LakehouseTables>>;

/** The D1 binding `createDatabase` takes. */
export type D1Binding = Parameters<typeof createDatabase>[0];

export function lakehouseDatabase(d1: D1Binding): LakehouseDatabase {
  return createDatabase(d1, lakehouseTables()) as unknown as LakehouseDatabase;
}
