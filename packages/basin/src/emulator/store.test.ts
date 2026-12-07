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

  describe("deleteRows", () => {
    const pages = async () =>
      (await store.read('select page from "analytics"."page_views__abcd1234" order by page')).rows.map(
        (row) => basinRow(row).page,
      );

    beforeEach(async () => {
      await store.append(
        target,
        [
          { page: "/a", views: 1, occurred_at: "2026-11-30T11:00:00.000Z" },
          { page: "/b", views: 2, occurred_at: "2026-11-30T11:00:00.000Z" },
        ],
        new Date("2026-11-30T12:00:00.000Z"),
      );
      await store.append(target, [{ page: "/a", views: 3, occurred_at: "2026-12-01T11:00:00.000Z" }], at);
    });

    it("deletes the rows whose every named column matches, and says how many", async () => {
      expect(await store.deleteRows("analytics", "page_views__abcd1234", { equals: { page: "/a", views: 3n } })).toBe(
        1,
      );
      expect(await pages()).toEqual(["/a", "/b"]);
      expect(await store.deleteRows("analytics", "page_views__abcd1234", { equals: { page: "/a" } })).toBe(1);
      expect(await pages()).toEqual(["/b"]);
    });

    it("deletes only the ingest days wholly before the cutoff's day, as a partition drop does", async () => {
      const cutoff = new Date("2026-12-01T18:00:00.000Z");
      expect(await store.deleteRows("analytics", "page_views__abcd1234", { equals: {}, ingestBefore: cutoff })).toBe(2);
      expect(await pages()).toEqual(["/a"]);
    });

    it("combines an ingest bound with columns", async () => {
      const cutoff = new Date("2026-12-01T00:00:00.000Z");
      expect(
        await store.deleteRows("analytics", "page_views__abcd1234", { equals: { page: "/a" }, ingestBefore: cutoff }),
      ).toBe(1);
      expect(await pages()).toEqual(["/a", "/b"]);
    });

    it("answers a table not there as Basin's not found, and refuses a delete that would drop the table", async () => {
      await expect(store.deleteRows("analytics", "nosuch", { equals: { page: "/a" } })).rejects.toMatchObject({
        kind: "not_found",
        status: 404,
      });
      await expect(store.deleteRows("analytics", "page_views__abcd1234", { equals: {} })).rejects.toMatchObject({
        kind: "refused",
      });
      expect(await pages()).toEqual(["/a", "/a", "/b"]);
    });
  });
});

describe("BasinStore.replaceWindow", () => {
  const scope = {
    timeColumn: "occurred_at",
    from: new Date("2026-12-01T00:00:00.000Z"),
    to: new Date("2026-12-02T00:00:00.000Z"),
    equals: { page: "/" },
  };
  const pages = async () =>
    (await store.read(`SELECT page, views FROM analytics.page_views__abcd1234 ORDER BY page, views`)).rows.map(
      (row) => `${String(row.page)}:${String(row.views)}`,
    );

  it("has the table at once when created empty, as the catalog creates a derived table", async () => {
    await store.createTable(target);
    expect(await store.hasTable("analytics", "page_views__abcd1234")).toBe(true);
    expect(await pages()).toEqual([]);
  });

  it("replaces only the rows in the window and the scope, in one write", async () => {
    await store.createTable(target);
    await store.append(
      target,
      [
        { page: "/", views: 1, occurred_at: "2026-12-01T00:00:00.000Z" },
        { page: "/a", views: 2, occurred_at: "2026-12-01T00:00:00.000Z" },
        { page: "/", views: 3, occurred_at: "2026-12-02T00:00:00.000Z" },
      ],
      at,
    );
    const result = await store.replaceWindow(
      target,
      scope,
      [{ page: "/", views: 9, occurred_at: "2026-12-01T00:00:00.000Z" }],
      at,
    );
    expect(result).toEqual({ replaced: 1, written: 1 });
    expect(await pages()).toEqual(["/:3", "/:9", "/a:2"]);
  });

  it("changes nothing when a record does not fit, and answers a table not there as Basin's not found", async () => {
    await store.createTable(target);
    await store.append(target, [{ page: "/", views: 1, occurred_at: "2026-12-01T00:00:00.000Z" }], at);
    await expect(store.replaceWindow(target, scope, [{ page: "/", views: "x" }], at)).rejects.toMatchObject({
      kind: "invalid_row",
    });
    expect(await pages()).toEqual(["/:1"]);
    await expect(store.replaceWindow({ ...target, table: "missing__00000000" }, scope, [], at)).rejects.toMatchObject({
      kind: "not_found",
    });
  });
});

describe("BasinStore.backfillDay", () => {
  const day = (key: readonly string[] | undefined) => ({
    timeColumn: "occurred_at",
    from: new Date("2026-11-01T00:00:00.000Z"),
    to: new Date("2026-11-02T00:00:00.000Z"),
    key,
  });
  const rows = async () =>
    (
      await store.read(
        `SELECT page, views, strftime(__ingest_ts, '%Y-%m-%dT%H:%M') AS ingested FROM analytics.page_views__abcd1234 ORDER BY page, views`,
      )
    ).rows.map((row) => `${String(row.page)}:${String(row.views)}@${String(row.ingested)}`);

  it("stores each record's own time as its __ingest_ts", async () => {
    await store.append(target, [{ page: "/live", views: 1, occurred_at: at.toISOString() }], at);
    const result = await store.backfillDay(target, day(["page"]), [
      { page: "/", views: 3, occurred_at: "2026-11-01T09:30:00.000Z" },
    ]);
    expect(result).toEqual({ replaced: 0, written: 1 });
    expect(await rows()).toEqual(["/:3@2026-11-01T09:30", "/live:1@2026-12-01T12:00"]);
  });

  it("replaces rows of that day carrying a written key, and none of another day", async () => {
    await store.append(target, [{ page: "/", views: 1, occurred_at: at.toISOString() }], at);
    await store.backfillDay(target, day(["page"]), [
      { page: "/", views: 3, occurred_at: "2026-11-01T09:30:00.000Z" },
      { page: "/a", views: 4, occurred_at: "2026-11-01T10:00:00.000Z" },
    ]);
    const again = await store.backfillDay(target, day(["page"]), [
      { page: "/", views: 5, occurred_at: "2026-11-01T09:30:00.000Z" },
    ]);
    expect(again).toEqual({ replaced: 1, written: 1 });
    expect(await rows()).toEqual(["/:1@2026-12-01T12:00", "/:5@2026-11-01T09:30", "/a:4@2026-11-01T10:00"]);
  });

  it("appends without a key", async () => {
    await store.append(target, [{ page: "/live", views: 1, occurred_at: at.toISOString() }], at);
    const record = { page: "/", views: 3, occurred_at: "2026-11-01T09:30:00.000Z" };
    await store.backfillDay(target, day(undefined), [record]);
    await store.backfillDay(target, day(undefined), [record]);
    expect(await rows()).toEqual(["/:3@2026-11-01T09:30", "/:3@2026-11-01T09:30", "/live:1@2026-12-01T12:00"]);
  });

  it("writes several consecutive days in one write, and reports each day's share by the day of each written key", async () => {
    await store.append(target, [{ page: "/live", views: 1, occurred_at: at.toISOString() }], at);
    await store.backfillDay(target, day(["page"]), [{ page: "/b", views: 1, occurred_at: "2026-11-01T08:00:00.000Z" }]);
    const result = await store.backfillDay(target, { ...day(["page"]), to: new Date("2026-11-03T00:00:00.000Z") }, [
      { page: "/a", views: 3, occurred_at: "2026-11-01T09:30:00.000Z" },
      { page: "/b", views: 4, occurred_at: "2026-11-02T10:00:00.000Z" },
      { page: "/c", views: 5, occurred_at: "2026-11-02T11:00:00.000Z" },
    ]);
    expect(result).toEqual({
      replaced: 1,
      written: 3,
      days: [
        { day: "2026-11-01", replaced: 0, written: 1 },
        { day: "2026-11-02", replaced: 1, written: 2 },
      ],
    });
    expect(await rows()).toEqual([
      "/a:3@2026-11-01T09:30",
      "/b:4@2026-11-02T10:00",
      "/c:5@2026-11-02T11:00",
      "/live:1@2026-12-01T12:00",
    ]);
  });

  it("changes nothing for a record outside the day or one that does not fit, and answers a table not there as not found", async () => {
    await store.append(target, [{ page: "/live", views: 1, occurred_at: at.toISOString() }], at);
    await expect(
      store.backfillDay(target, day(["page"]), [{ page: "/", views: 1, occurred_at: "2026-11-02T00:00:00.000Z" }]),
    ).rejects.toMatchObject({ kind: "invalid_row" });
    await expect(
      store.backfillDay(target, day(["page"]), [{ page: "/", views: "x", occurred_at: "2026-11-01T01:00:00.000Z" }]),
    ).rejects.toMatchObject({ kind: "invalid_row" });
    expect(await rows()).toEqual(["/live:1@2026-12-01T12:00"]);
    await expect(
      store.backfillDay({ ...target, table: "missing__00000000" }, day(undefined), []),
    ).rejects.toMatchObject({
      kind: "not_found",
    });
  });
});

describe("BasinStore.clearDay", () => {
  const day = (key: readonly string[] | undefined, order?: string) => ({
    timeColumn: "occurred_at",
    from: new Date("2026-11-01T00:00:00.000Z"),
    to: new Date("2026-11-02T00:00:00.000Z"),
    key,
    ...(order === undefined ? {} : { order }),
  });
  const rows = async () =>
    (
      await store.read(
        `SELECT page, views, strftime(__ingest_ts, '%Y-%m-%dT%H:%M') AS ingested FROM analytics.page_views__abcd1234 ORDER BY page, views`,
      )
    ).rows.map((row) => `${String(row.page)}:${String(row.views)}@${String(row.ingested)}`);
  const seeded = async () => {
    await store.append(target, [{ page: "/", views: 1, occurred_at: at.toISOString() }], at);
    await store.backfillDay(target, day(["page"]), [
      { page: "/", views: 3, occurred_at: "2026-11-01T09:30:00.000Z" },
      { page: "/a", views: 4, occurred_at: "2026-11-01T10:00:00.000Z" },
    ]);
  };

  it("removes that day's rows carrying a given key, writes none of the records, and leaves other days", async () => {
    await seeded();
    const cleared = await store.clearDay(target, day(["page"]), [
      { page: "/", views: 30, occurred_at: "2026-11-01T09:30:00.000Z", revenue: 2 },
    ]);
    expect(cleared).toEqual({ cleared: 1, outranked: [] });
    expect(await rows()).toEqual(["/:1@2026-12-01T12:00", "/a:4@2026-11-01T10:00"]);
  });

  it("on a dry run counts the same rows and removes nothing", async () => {
    await seeded();
    const counted = await store.clearDay(
      target,
      day(["page"]),
      [
        { page: "/", views: 30, occurred_at: "2026-11-01T09:30:00.000Z" },
        { page: "/a", views: 40, occurred_at: "2026-11-01T10:00:00.000Z" },
      ],
      { dryRun: true },
    );
    expect(counted).toEqual({ cleared: 2, outranked: [] });
    expect(await rows()).toHaveLength(3);
  });

  it("with an order, keeps a key whose copy a read keeps over the record and names the record", async () => {
    await seeded();
    const cleared = await store.clearDay(target, day(["page"], "views"), [
      { page: "/", views: 2, occurred_at: "2026-11-01T09:30:00.000Z" },
      { page: "/a", views: 9, occurred_at: "2026-11-01T10:00:00.000Z" },
    ]);
    expect(cleared).toEqual({ cleared: 1, outranked: [0] });
    expect(await rows()).toEqual(["/:1@2026-12-01T12:00", "/:3@2026-11-01T09:30"]);
  });

  it("clears several consecutive days in one write, and reports each day's share by the day of each given key", async () => {
    await seeded();
    await store.backfillDay(
      target,
      { ...day(["page"]), from: new Date("2026-11-02T00:00:00.000Z"), to: new Date("2026-11-03T00:00:00.000Z") },
      [{ page: "/b", views: 6, occurred_at: "2026-11-02T09:00:00.000Z" }],
    );
    const twoDays = { ...day(["page"]), to: new Date("2026-11-03T00:00:00.000Z") };
    const records = [
      { page: "/", views: 30, occurred_at: "2026-11-01T09:30:00.000Z" },
      { page: "/b", views: 60, occurred_at: "2026-11-02T09:00:00.000Z" },
    ];
    const days = [
      { day: "2026-11-01", cleared: 1 },
      { day: "2026-11-02", cleared: 1 },
    ];
    expect(await store.clearDay(target, twoDays, records, { dryRun: true })).toEqual({
      cleared: 2,
      outranked: [],
      days,
    });
    expect(await store.clearDay(target, twoDays, records)).toEqual({ cleared: 2, outranked: [], days });
    expect(await rows()).toEqual(["/:1@2026-12-01T12:00", "/a:4@2026-11-01T10:00"]);
  });

  it("clears nothing on a version lacking a key column or holding no fitting value, and a table not there is not found", async () => {
    await seeded();
    expect(
      await store.clearDay(target, day(["page", "referrer"]), [
        { page: "/", referrer: "x", occurred_at: "2026-11-01T09:30:00.000Z" },
      ]),
    ).toEqual({ cleared: 0, outranked: [] });
    expect(
      await store.clearDay(target, day(["views"]), [
        { page: "/", views: "three", occurred_at: "2026-11-01T09:30:00.000Z" },
      ]),
    ).toEqual({ cleared: 0, outranked: [] });
    expect(await rows()).toHaveLength(3);
    await expect(store.clearDay({ ...target, table: "missing__00000000" }, day(["page"]), [])).rejects.toMatchObject({
      kind: "not_found",
    });
    await expect(store.clearDay(target, day(undefined), [])).rejects.toThrow(/by key/);
  });
});

describe("BasinStore snapshots", () => {
  it("has none for a table that is not there, and none for a table made empty", async () => {
    expect(await store.snapshots("analytics", target.table)).toBeUndefined();
    await store.createTable(target);
    expect(await store.snapshots("analytics", target.table)).toEqual([]);
  });

  it("records an append for each landing that keeps a row, at its ingest time, and none when every row drops", async () => {
    await store.append(target, [{ page: "/a", views: 1, occurred_at: at.toISOString() }], at);
    await store.append(target, [{ page: 7 }], new Date(at.getTime() + 60_000));
    const later = new Date(at.getTime() + 120_000);
    await store.append(target, [{ page: "/b", views: 2, occurred_at: at.toISOString() }], later);
    expect(await store.snapshots("analytics", target.table)).toEqual([
      { "snapshot-id": 1, "timestamp-ms": at.getTime(), summary: { operation: "append" } },
      { "snapshot-id": 2, "timestamp-ms": later.getTime(), summary: { operation: "append" } },
    ]);
  });

  it("records a commit another writer made, with a backfill's marker when it is one", async () => {
    await store.createTable(target);
    await store.recordSnapshot("analytics", target.table, at, { operation: "overwrite", backfill: true });
    await store.recordSnapshot("analytics", target.table, at, { operation: "replace", backfill: false });
    expect(await store.snapshots("analytics", target.table)).toEqual([
      { "snapshot-id": 1, "timestamp-ms": at.getTime(), summary: { operation: "overwrite", "basin.backfill": "true" } },
      { "snapshot-id": 2, "timestamp-ms": at.getTime(), summary: { operation: "replace" } },
    ]);
  });

  it("keeps them across a reopen, beside the rows", async () => {
    await store.append(target, [{ page: "/a", views: 1, occurred_at: at.toISOString() }], at);
    store.close();
    store = await BasinStore.open(join(dir, "local.duckdb"));
    expect(await store.snapshots("analytics", target.table)).toHaveLength(1);
  });
});
