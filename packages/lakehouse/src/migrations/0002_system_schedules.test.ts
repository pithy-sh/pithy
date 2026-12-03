// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { createDatabase } from "@pithy-sh/core/src/data/db";
import type { Kysely } from "kysely";
import { describe, expect, test } from "vitest";
import { sqliteD1 } from "../testing/d1";
import { lakehouse_0001_init } from "./0001_init";
import { lakehouse_0002_system_schedules } from "./0002_system_schedules";

async function migrated() {
  const connection = new DatabaseSync(":memory:");
  const db = createDatabase(sqliteD1(connection), {}) as unknown as Kysely<unknown>;
  await lakehouse_0001_init.up(db);
  const columns = () =>
    (connection.prepare("PRAGMA table_info(pithy_lakehouse_schedules)").all() as { name: string }[]).map(
      (row) => row.name,
    );
  const insert = () =>
    connection
      .prepare(
        "INSERT INTO pithy_lakehouse_schedules (id, query_name, target, cadence, offset_minutes, window_from, window_to, arguments, organization_id, owner_kind, owner_id, status, next_window_start, created_at, updated_at) VALUES ('s', 'q', 't', 'daily', 0, 'from', 'to', '{}', 'org', 'person', 'u', 'active', 0, 0, 0)",
      )
      .run();
  return { connection, db, columns, insert };
}

describe("lakehouse_0002_system_schedules", () => {
  test("up adds the materialization, system job and lakehouse a config-declared schedule runs, null on every row before it", async () => {
    const { connection, db, columns, insert } = await migrated();
    insert();
    await lakehouse_0002_system_schedules.up(db);
    expect(columns()).toEqual(expect.arrayContaining(["materialization", "system_job", "lakehouse"]));
    expect(
      connection.prepare("SELECT materialization, system_job, lakehouse FROM pithy_lakehouse_schedules").all(),
    ).toEqual([{ materialization: null, system_job: null, lakehouse: null }]);
  });

  test("down is the exact inverse, keeps every row, and is re-runnable", async () => {
    const { connection, db, columns, insert } = await migrated();
    const before = columns();
    insert();
    await lakehouse_0002_system_schedules.up(db);
    await lakehouse_0002_system_schedules.down?.(db);
    expect(columns()).toEqual(before);
    expect(connection.prepare("SELECT count(*) AS n FROM pithy_lakehouse_schedules").all()).toEqual([{ n: 1 }]);
    await lakehouse_0002_system_schedules.up(db);
    expect(columns()).toEqual(expect.arrayContaining(["materialization", "system_job", "lakehouse"]));
  });
});
