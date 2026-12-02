// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StreamField } from "../pipelines/client";
import { QueryRefused } from "./failure";
import { BasinStore } from "./store";
import { basinRow } from "./values";

const fields: StreamField[] = [
  { name: "page", type: "string", required: true },
  { name: "views", type: "int64", required: false },
  { name: "occurred_at", type: "timestamp", required: true },
];
const target = { namespace: "analytics", table: "page_views__abcd1234", fields };
const at = new Date("2026-12-01T12:00:00.000Z");

let dir: string;
let store: BasinStore;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "basin-store-"));
  store = await BasinStore.open(join(dir, "local.duckdb"));
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

async function refusal(promise: Promise<unknown>): Promise<QueryRefused> {
  const thrown = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(QueryRefused);
  return thrown as QueryRefused;
}

describe("BasinStore", () => {
  it("has no table until rows land, as a sink creates its table with the first rows", async () => {
    expect(await store.hasTable("analytics", "page_views__abcd1234")).toBe(false);
    await store.append(target, [{ page: "/", views: 1, occurred_at: "2026-12-01T11:00:00.000Z" }], at);
    expect(await store.hasTable("analytics", "page_views__abcd1234")).toBe(true);
  });

  it("appends rows with the hidden __ingest_ts, and reads them back", async () => {
    const result = await store.append(
      target,
      [
        { page: "/a", views: 2, occurred_at: "2026-12-01T11:00:00.000Z" },
        { page: "/b", views: null, occurred_at: "2026-12-01T11:30:00.000Z" },
      ],
      at,
    );
    expect(result).toEqual({ appended: 2, dropped: 0 });
    const read = await store.read(
      'select "page", "views", "occurred_at", "__ingest_ts" from "analytics"."page_views__abcd1234" order by "page"',
    );
    expect(read.columns.map((column) => column.name)).toEqual(["page", "views", "occurred_at", "__ingest_ts"]);
    expect(read.rows.map(basinRow)).toEqual([
      {
        page: "/a",
        views: 2,
        occurred_at: "2026-12-01T11:00:00.000000Z",
        __ingest_ts: "2026-12-01T12:00:00.000000Z",
      },
      {
        page: "/b",
        views: null,
        occurred_at: "2026-12-01T11:30:00.000000Z",
        __ingest_ts: "2026-12-01T12:00:00.000000Z",
      },
    ]);
  });

  it("drops a row the stream schema refuses and keeps the rest, as Basin does after ingest", async () => {
    const result = await store.append(
      target,
      [
        { page: "/ok", views: 1, occurred_at: "2026-12-01T11:00:00.000Z" },
        { views: 1, occurred_at: "2026-12-01T11:00:00.000Z" },
        { page: "/bad", views: "many", occurred_at: "2026-12-01T11:00:00.000Z" },
      ],
      at,
    );
    expect(result).toEqual({ appended: 1, dropped: 2 });
    const read = await store.read('select count(*) as n from "analytics"."page_views__abcd1234"');
    expect(read.rows.map(basinRow)).toEqual([{ n: 1 }]);
  });

  it("creates nothing when every row is dropped", async () => {
    expect(await store.append(target, [{ page: 5 }], at)).toEqual({ appended: 0, dropped: 1 });
    expect(await store.hasTable("analytics", "page_views__abcd1234")).toBe(false);
  });

  it("binds parameters, a Date as a timestamp", async () => {
    await store.append(target, [{ page: "/", views: 3, occurred_at: "2026-12-01T11:00:00.000Z" }], at);
    const read = await store.read(
      'select "views" from "analytics"."page_views__abcd1234" where "occurred_at" >= ? and "page" = ? limit ?',
      [new Date("2026-12-01T10:00:00.000Z"), "/", 5],
    );
    expect(read.rows.map(basinRow)).toEqual([{ views: 3 }]);
  });

  it("refuses a second statement, as Basin does", async () => {
    const refused = await refusal(store.read("select 1; select 2"));
    expect(refused.failure).toEqual({
      status: 400,
      code: 40003,
      message: "invalid SQL: expected a single SQL statement, got 2 instead",
    });
  });

  it("refuses anything but a read: Basin SQL is read-only", async () => {
    for (const sql of ['create table "x" (a int)', "insert into analytics.t values (1)", "set threads = 1"]) {
      const refused = await refusal(store.read(sql));
      expect(refused.failure).toMatchObject({ status: 400, code: 40003 });
    }
    expect(await store.hasTable("main", "x")).toBe(false);
  });

  it("answers a missing table and a missing namespace as Basin does", async () => {
    await store.append(target, [{ page: "/", views: 1, occurred_at: "2026-12-01T11:00:00.000Z" }], at);
    expect((await refusal(store.read('select * from "analytics"."missing__00000000"'))).failure).toEqual({
      status: 404,
      code: 40010,
      message: 'iceberg table not found "analytics.missing__00000000"',
    });
    expect((await refusal(store.read('select * from "nowhere"."t"'))).failure).toMatchObject({
      status: 404,
      code: 40014,
    });
  });

  it("reads its own tables and no file on the machine, whichever way the path is spelled", async () => {
    const file = join(dir, "secret.csv");
    writeFileSync(file, "secret,value\nkey,hunter2\n");
    for (const sql of [`select * from '${file}'`, `select * from "${file}"`, `select * from read_csv('${file}')`]) {
      const refused = await refusal(store.read(sql));
      expect(refused.failure.message).not.toContain("hunter2");
    }
  });

  it("creates a namespace with no table in it, so a query on a table not yet there answers table not found", async () => {
    await store.createNamespace("analytics");
    await store.createNamespace("analytics");
    expect((await refusal(store.read('select * from "analytics"."page_views__abcd1234"'))).failure).toEqual({
      status: 404,
      code: 40010,
      message: 'iceberg table not found "analytics.page_views__abcd1234"',
    });
  });

  it("keeps its rows in the file it was given, and nowhere else", async () => {
    await store.append(target, [{ page: "/", views: 1, occurred_at: "2026-12-01T11:00:00.000Z" }], at);
    store.close();
    expect(readdirSync(dir).every((name) => name.startsWith("local.duckdb"))).toBe(true);
    store = await BasinStore.open(join(dir, "local.duckdb"));
    const read = await store.read('select count(*) as n from "analytics"."page_views__abcd1234"');
    expect(read.rows.map(basinRow)).toEqual([{ n: 1 }]);
  });

  it("serializes concurrent appends to one table without losing a row", async () => {
    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        store.append(target, [{ page: `/${index}`, views: index, occurred_at: "2026-12-01T11:00:00.000Z" }], at),
      ),
    );
    const read = await store.read('select count(*) as n from "analytics"."page_views__abcd1234"');
    expect(read.rows.map(basinRow)).toEqual([{ n: 10 }]);
  });
});
