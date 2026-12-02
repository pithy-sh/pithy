// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { createDatabase } from "@pithy-sh/core/src/data/db";
import type { Kysely } from "kysely";
import { describe, expect, test } from "vitest";
import { sqliteD1 } from "../testing/d1";
import { lakehouse_0001_init } from "./0001_init";

function open() {
  const connection = new DatabaseSync(":memory:");
  const db = createDatabase(sqliteD1(connection), {}) as unknown as Kysely<unknown>;
  const catalog = () =>
    (
      connection.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'pithy_lakehouse_%' ORDER BY name").all() as {
        name: string;
      }[]
    ).map((row) => row.name);
  const insert = (name: string) =>
    connection
      .prepare(
        "INSERT INTO pithy_lakehouse_saved_queries (name, purpose, power, query, parameters, created_by_kind, created_by_id, created_at, updated_at) VALUES (?, 'p', 'analytics:read', '{}', '{}', 'person', 'u', 0, 0)",
      )
      .run(name);
  return { connection, db, catalog, insert };
}

describe("lakehouse_0001_init", () => {
  test("up creates the saved-query table with its prefix", async () => {
    const { db, catalog } = open();
    await lakehouse_0001_init.up(db);
    expect(catalog()).toEqual(["pithy_lakehouse_saved_queries"]);
  });

  test("a name is unique: the second record with it is refused", async () => {
    const { db, insert } = open();
    await lakehouse_0001_init.up(db);
    insert("top-pages");
    expect(() => insert("top-pages")).toThrow(/UNIQUE|PRIMARY/);
  });

  test("down is the exact inverse, and re-runnable", async () => {
    const { db, catalog } = open();
    await lakehouse_0001_init.up(db);
    await lakehouse_0001_init.down?.(db);
    expect(catalog()).toEqual([]);
    await lakehouse_0001_init.up(db);
    expect(catalog()).toEqual(["pithy_lakehouse_saved_queries"]);
  });
});
