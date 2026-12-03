// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { beforeEach, describe, expect, test } from "vitest";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { ParameterDeclarations } from "../queries/declarations";
import { QuerySpec } from "../queries/spec";
import { sqliteD1 } from "../testing/d1";
import { creatorOf, SavedQueryRecord } from "./records";
import { type SavedQueryStore, savedQueryStore } from "./store";
import { lakehouseDatabase } from "./tables";

const record: SavedQueryRecord = {
  name: "top-pages",
  purpose: "The ten most viewed pages of a site in a window.",
  power: "analytics:read",
  query: QuerySpec.parse({ from: "pageViews", select: [{ kind: "column", column: "page" }] }),
  parameters: ParameterDeclarations.parse({ from: { type: "timestamp", description: "From." } }),
  maxBytesScanned: null,
  createdByKind: "agent",
  createdById: "explorer",
  createdOnBehalfOf: "user-1",
  createdAt: new Date("2026-11-01T00:00:00.000Z"),
  updatedAt: new Date("2026-11-01T00:00:00.000Z"),
};

let store: SavedQueryStore;
let connection: DatabaseSync;

beforeEach(async () => {
  connection = new DatabaseSync(":memory:");
  const db = lakehouseDatabase(sqliteD1(connection));
  await lakehouse_0001_init.up(db as unknown as Kysely<unknown>);
  await lakehouse_0002_system_schedules.up(db as unknown as Kysely<unknown>);
  store = savedQueryStore(db);
});

describe("SavedQueryRecord", () => {
  test("round-trips through its codecs: JSON columns as text, dates as ms-epoch", () => {
    const row = SavedQueryRecord.encode(record);
    expect(typeof row.query).toBe("string");
    expect(row.createdAt).toBe(record.createdAt.getTime());
    expect(SavedQueryRecord.parse(row)).toEqual(record);
  });

  test("refuses a name that is not lowercase words joined by hyphens", () => {
    expect(SavedQueryRecord.shape.name.safeParse("top-pages-2").success).toBe(true);
    for (const name of ["Top", "top_pages", "-top", "top-", "a".repeat(65)]) {
      expect(SavedQueryRecord.shape.name.safeParse(name).success, name).toBe(false);
    }
  });

  test("names its creator as a principal, an agent included", () => {
    expect(creatorOf(record)).toEqual({ kind: "agent", id: "explorer", onBehalfOf: "user-1" });
  });
});

describe("savedQueryStore", () => {
  test("inserts, reads back and lists a record exactly as saved", async () => {
    await store.insert(record);
    expect(await store.get("top-pages")).toEqual(record);
    expect(await store.list()).toEqual([record]);
    expect(await store.get("absent")).toBeUndefined();
  });

  test("a second record with one name is lakehouse/query_name_taken", async () => {
    await store.insert(record);
    let code = "none";
    try {
      await store.insert({ ...record, purpose: "Another." });
    } catch (error) {
      code = error instanceof PithyError ? error.payload.code : String(error);
    }
    expect(code).toBe("lakehouse/query_name_taken");
  });

  test("replace changes the fields and keeps the name, creator and creation time", async () => {
    await store.insert(record);
    const updatedAt = new Date("2026-11-05T00:00:00.000Z");
    expect(
      await store.replace({
        ...record,
        purpose: "Changed.",
        maxBytesScanned: 1000,
        createdById: "someone-else",
        createdAt: updatedAt,
        updatedAt,
      }),
    ).toBe(true);
    expect(await store.get("top-pages")).toEqual({ ...record, purpose: "Changed.", maxBytesScanned: 1000, updatedAt });
    expect(await store.replace({ ...record, name: "absent" })).toBe(false);
  });

  test("remove deletes the record, and says whether there was one", async () => {
    await store.insert(record);
    expect(await store.remove("top-pages")).toBe(true);
    expect(await store.remove("top-pages")).toBe(false);
    expect(await store.list()).toEqual([]);
  });
});
