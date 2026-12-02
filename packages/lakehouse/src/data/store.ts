// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { LakehouseQueryNameTakenError } from "../error/errors";
import { SavedQueryRecord } from "./records";
import { type LakehouseDatabase, SAVED_QUERIES_TABLE } from "./tables";

/** The saved-query table's reads and writes. Every row is decoded through its Zod object on the way out. */
export interface SavedQueryStore {
  get(name: string): Promise<SavedQueryRecord | undefined>;
  list(): Promise<SavedQueryRecord[]>;
  /** Insert a new record. A name already held is `lakehouse/query_name_taken`, however the race fell. */
  insert(record: SavedQueryRecord): Promise<void>;
  /** Replace a record's fields, keeping its name, creator and creation time. Whether a row was there to replace. */
  replace(record: SavedQueryRecord): Promise<boolean>;
  /** Delete a record. Whether one was there. */
  remove(name: string): Promise<boolean>;
}

/** Whether a D1 failure is the primary key refusing a second row with one name. */
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && /UNIQUE constraint failed|PRIMARY KEY/i.test(error.message);
}

export function savedQueryStore(db: LakehouseDatabase): SavedQueryStore {
  return {
    async get(name) {
      const row = await db.selectFrom(SAVED_QUERIES_TABLE).selectAll().where("name", "=", name).executeTakeFirst();
      return row === undefined ? undefined : SavedQueryRecord.parse(row);
    },

    async list() {
      const rows = await db.selectFrom(SAVED_QUERIES_TABLE).selectAll().orderBy("name").execute();
      return rows.map((row) => SavedQueryRecord.parse(row));
    },

    async insert(record) {
      try {
        await db.insertInto(SAVED_QUERIES_TABLE).values(SavedQueryRecord.encode(record)).execute();
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        throw new LakehouseQueryNameTakenError({ detail: `a saved query named ${record.name} already exists` });
      }
    },

    async replace(record) {
      const row = SavedQueryRecord.encode(record);
      const result = await db
        .updateTable(SAVED_QUERIES_TABLE)
        .set({
          purpose: row.purpose,
          power: row.power,
          query: row.query,
          parameters: row.parameters,
          maxBytesScanned: row.maxBytesScanned,
          updatedAt: row.updatedAt,
        })
        .where("name", "=", record.name)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async remove(name) {
      const result = await db.deleteFrom(SAVED_QUERIES_TABLE).where("name", "=", name).executeTakeFirst();
      return Number(result.numDeletedRows) > 0;
    },
  };
}
