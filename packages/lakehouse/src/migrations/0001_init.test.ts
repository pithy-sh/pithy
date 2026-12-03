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
      connection
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'pithy_lakehouse_%' ORDER BY name")
        .all() as {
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

const TABLES = ["pithy_lakehouse_saved_queries", "pithy_lakehouse_schedule_windows", "pithy_lakehouse_schedules"];

describe("lakehouse_0001_init", () => {
  test("up creates the saved-query, schedule and window-ledger tables with their prefix", async () => {
    const { db, catalog } = open();
    await lakehouse_0001_init.up(db);
    expect(catalog()).toEqual(TABLES);
  });

  test("the schedule table is indexed on its organization and its status", async () => {
    const { connection, db } = open();
    await lakehouse_0001_init.up(db);
    const indexes = (
      connection
        .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'pithy_lakehouse_schedules'")
        .all() as { name: string }[]
    ).map((row) => row.name);
    expect(indexes).toEqual(
      expect.arrayContaining(["pithy_lakehouse_schedules_organization", "pithy_lakehouse_schedules_status"]),
    );
  });

  test("a name is unique: the second record with it is refused", async () => {
    const { db, insert } = open();
    await lakehouse_0001_init.up(db);
    insert("top-pages");
    expect(() => insert("top-pages")).toThrow(/UNIQUE|PRIMARY/);
  });

  test("a window is keyed on its schedule and start, belongs to a schedule, and goes with it", async () => {
    const { connection, db } = open();
    await lakehouse_0001_init.up(db);
    const window = () =>
      connection
        .prepare(
          "INSERT INTO pithy_lakehouse_schedule_windows (schedule_id, window_start, window_end, attempt, state, updated_at) VALUES ('s', 0, 1, 0, 'open', 0)",
        )
        .run();
    expect(() => window()).toThrow(/FOREIGN KEY/);
    connection
      .prepare(
        "INSERT INTO pithy_lakehouse_schedules (id, query_name, target, cadence, offset_minutes, window_from, window_to, arguments, organization_id, owner_kind, owner_id, status, next_window_start, created_at, updated_at) VALUES ('s', 'q', 't', 'daily', 0, 'from', 'to', '{}', 'org', 'person', 'u', 'active', 0, 0, 0)",
      )
      .run();
    window();
    expect(() => window()).toThrow(/UNIQUE|PRIMARY/);
    connection.prepare("DELETE FROM pithy_lakehouse_schedules WHERE id = 's'").run();
    expect(connection.prepare("SELECT count(*) AS n FROM pithy_lakehouse_schedule_windows").all()).toEqual([{ n: 0 }]);
  });

  test("down is the exact inverse, and re-runnable", async () => {
    const { db, catalog } = open();
    await lakehouse_0001_init.up(db);
    await lakehouse_0001_init.down?.(db);
    expect(catalog()).toEqual([]);
    await lakehouse_0001_init.up(db);
    expect(catalog()).toEqual(TABLES);
  });
});
