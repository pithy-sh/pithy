// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { dateTrunc } from "kysely-basin/src/portability";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import { BasinError } from "../error";
import { defineMaterialization, type TableWriter } from "../materialize/materialize";
import { defineTable } from "../table/define";
import { dailyPageRollup, PageViewsDaily, pageViews, pageViewsDaily } from "../testing/exampleTables";
import { type BasinEmulator, startBasinEmulator } from "./emulator";

const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const NOV_3 = new Date("2026-11-03T00:00:00.000Z");

let running: BasinEmulator | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

const view = (tenantId: string, sessionId: string, page: string, occurredAt: Date) => ({
  tenantId,
  sessionId,
  page,
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt,
});

/** The emulator with page views for two tenants over two days, each sent at its own time. */
async function seeded(systemJobs?: Parameters<typeof createBasin>[0]["systemJobs"]) {
  let now = NOV_1;
  const emulator = await startBasinEmulator({ ephemeral: true, now: () => now });
  running = emulator;
  const versions = await emulator.sync([pageViews, pageViewsDaily]);
  const basin = createBasin({
    tables: [pageViews, pageViewsDaily],
    versions,
    sql: emulator.sql,
    ingest: { token: emulator.token },
    writer: emulator.writer,
    now: () => now,
    ...(systemJobs === undefined ? {} : { systemJobs }),
  });
  const at = (day: Date, hour: number) => new Date(day.getTime() + hour * 3_600_000);
  for (const [day, views] of [
    [
      NOV_1,
      [
        view("acme", "s1", "/", at(NOV_1, 9)),
        view("acme", "s1", "/pricing", at(NOV_1, 9)),
        view("acme", "s2", "/", at(NOV_1, 10)),
        view("other", "s9", "/", at(NOV_1, 11)),
      ],
    ],
    [NOV_2, [view("acme", "s3", "/docs", at(NOV_2, 8))]],
  ] as const) {
    now = at(day, 12);
    await basin.insert("pageViews", [...views]);
  }
  now = at(NOV_3, 1);
  return { emulator, basin, setNow: (next: Date) => (now = next) };
}

async function rollupRows(basin: Awaited<ReturnType<typeof seeded>>["basin"], tenantId = "acme") {
  return basin.db
    .selectFrom("pageViewsDaily")
    .select(["tenantId", "page", "day", "views", "sessions"])
    .where("tenantId", "=", tenantId)
    .where("day", ">=", NOV_1)
    .where("day", "<", NOV_3)
    .orderBy("day")
    .orderBy("page")
    .execute();
}

describe("materialize on the local Basin", () => {
  it("creates the derived table at sync, with no stream, and refuses an insert into it", async () => {
    const { emulator, basin } = await seeded();
    const [version] = emulator.versions.tables.pageViewsDaily?.versions ?? [];
    expect(version?.streamId).toBeNull();
    expect(await rollupRows(basin)).toEqual([]);
    expect(() => emulator.stream("pageViewsDaily")).toThrow(/no live stream/);
    await expect(
      basin.insert("pageViewsDaily", [{ tenantId: "acme", page: "/", day: NOV_1, views: 1, sessions: 1 }]),
    ).rejects.toThrow(/derived/);
  });

  it("produces a daily per-tenant, per-page rollup from the raw table", async () => {
    const { basin } = await seeded();
    const run = await basin.materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params: { tenantId: "acme", from: NOV_1, to: NOV_3 },
    });
    expect(run).toMatchObject({ rowsWritten: 3, rowsReplaced: 0, bytesScanned: 0 });
    expect(run.durationMs).toBeGreaterThanOrEqual(0);
    expect(await rollupRows(basin)).toEqual([
      { tenantId: "acme", page: "/", day: NOV_1, views: 2, sessions: 2 },
      { tenantId: "acme", page: "/pricing", day: NOV_1, views: 1, sessions: 1 },
      { tenantId: "acme", page: "/docs", day: NOV_2, views: 1, sessions: 1 },
    ]);
    expect(await rollupRows(basin, "other")).toEqual([]);
  });

  it("leaves one row per grain when the same window runs twice, and takes in rows that landed between", async () => {
    const { basin, setNow } = await seeded();
    const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };
    await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    setNow(new Date("2026-11-01T13:00:00.000Z"));
    await basin.insert("pageViews", [view("acme", "s4", "/", new Date("2026-11-01T12:30:00.000Z"))]);
    setNow(NOV_3);
    const second = await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(second).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });
    const rows = await rollupRows(basin);
    expect(rows).toEqual([
      { tenantId: "acme", page: "/", day: NOV_1, views: 3, sessions: 3 },
      { tenantId: "acme", page: "/pricing", day: NOV_1, views: 1, sessions: 1 },
    ]);
    const grains = rows.map((row) => `${row.page}:${row.day.toISOString()}`);
    expect(new Set(grains).size).toBe(grains.length);
  });

  it("replaces one tenant's window and leaves every other tenant's and every other day's rows", async () => {
    const { basin } = await seeded();
    await basin.materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params: { tenantId: "other", from: NOV_1, to: NOV_2 },
    });
    await basin.materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params: { tenantId: "acme", from: NOV_1, to: NOV_3 },
    });
    await basin.materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params: { tenantId: "acme", from: NOV_2, to: NOV_3 },
    });
    expect(await rollupRows(basin, "other")).toEqual([
      { tenantId: "other", page: "/", day: NOV_1, views: 1, sessions: 1 },
    ]);
    expect((await rollupRows(basin)).map((row) => row.page)).toEqual(["/", "/pricing", "/docs"]);
  });

  it("replaces the window in every version after the target's schema changes, so a rerun shows it once", async () => {
    const { emulator, basin } = await seeded();
    const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };
    await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    const narrower = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: PageViewsDaily.omit({ sessions: true }),
      timeField: "day",
      tenantField: "tenantId",
      derived: true,
    });
    const versions = await emulator.sync([pageViews, narrower]);
    expect(versions.tables.pageViewsDaily?.versions).toHaveLength(2);
    const next = createBasin({
      tables: [pageViews, narrower],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOV_3,
    });
    const rerun = await next.materialize(dailyPageRollup as never, { into: narrower, params });
    expect(rerun).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });
    const rows = await next.db
      .selectFrom("pageViewsDaily")
      .select(["page", "day", "views"])
      .where("tenantId", "=", "acme")
      .where("day", ">=", NOV_1)
      .where("day", "<", NOV_2)
      .orderBy("page")
      .execute();
    expect(rows).toEqual([
      { page: "/", day: NOV_1, views: 2 },
      { page: "/pricing", day: NOV_1, views: 1 },
    ]);
  });

  it("writes and reads the window once through a manifest that lists the newest version's table twice", async () => {
    const { emulator, basin } = await seeded();
    const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };
    await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    const narrower = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: PageViewsDaily.omit({ sessions: true }),
      timeField: "day",
      tenantField: "tenantId",
      derived: true,
    });
    const versions = await emulator.sync([pageViews, narrower]);
    const entry = versions.tables.pageViewsDaily;
    const [original, changed] = entry?.versions ?? [];
    if (entry === undefined || original === undefined || changed === undefined)
      throw new Error("sync made no versions");
    const twice = createBasin({
      tables: [pageViews, pageViewsDaily],
      versions: {
        ...versions,
        tables: { ...versions.tables, pageViewsDaily: { ...entry, versions: [original, changed, original] } },
      },
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOV_3,
    });
    const rerun = await twice.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(rerun).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });
    expect(await rollupRows(twice)).toEqual([
      { tenantId: "acme", page: "/", day: NOV_1, views: 2, sessions: 2 },
      { tenantId: "acme", page: "/pricing", day: NOV_1, views: 1, sessions: 1 },
    ]);
  });

  it("reads the window once after the target's schema changes and changes back", async () => {
    const { emulator, basin } = await seeded();
    const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };
    await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    const narrower = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: PageViewsDaily.omit({ sessions: true }),
      timeField: "day",
      tenantField: "tenantId",
      derived: true,
    });
    const changed = await emulator.sync([pageViews, narrower]);
    const reverted = await emulator.sync([pageViews, pageViewsDaily]);
    const names = reverted.tables.pageViewsDaily?.versions.map((version) => version.tableName) ?? [];
    expect(names).toEqual(
      [...(changed.tables.pageViewsDaily?.versions.map((version) => version.tableName) ?? [])].reverse(),
    );
    const back = createBasin({
      tables: [pageViews, pageViewsDaily],
      versions: reverted,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOV_3,
    });
    expect(await rollupRows(back)).toEqual([
      { tenantId: "acme", page: "/", day: NOV_1, views: 2, sessions: 2 },
      { tenantId: "acme", page: "/pricing", day: NOV_1, views: 1, sessions: 1 },
    ]);
    const rerun = await back.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(rerun).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });
    expect(await rollupRows(back)).toHaveLength(2);
  });

  describe("after the target's schema changes, a write that fails partway", () => {
    async function twoVersions() {
      const { emulator, basin } = await seeded();
      const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };
      await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
      const narrower = defineTable({
        name: "pageViewsDaily",
        namespace: "analytics",
        schema: PageViewsDaily.omit({ sessions: true }),
        timeField: "day",
        tenantField: "tenantId",
        derived: true,
      });
      const versions = await emulator.sync([pageViews, narrower]);
      const tableNames = (versions.tables.pageViewsDaily?.versions ?? []).map((version) => version.tableName);
      const failingOn = (tableName: string | undefined): TableWriter => ({
        async replaceWindow(namespace, table, scope, records) {
          if (table === tableName) throw new BasinError("refused", "the commit was refused.");
          return emulator.writer.replaceWindow(namespace, table, scope, records);
        },
        backfillDay: emulator.writer.backfillDay,
        clearDay: emulator.writer.clearDay,
      });
      const basinWith = (writer: TableWriter) =>
        createBasin({
          tables: [pageViews, narrower],
          versions,
          sql: emulator.sql,
          ingest: { token: emulator.token },
          writer,
          now: () => NOV_3,
        });
      const windowRows = (on: ReturnType<typeof basinWith>) =>
        on.db
          .selectFrom("pageViewsDaily")
          .select(["page", "views"])
          .where("tenantId", "=", "acme")
          .where("day", ">=", NOV_1)
          .where("day", "<", NOV_2)
          .orderBy("page")
          .execute();
      return { narrower, params, tableNames, failingOn, basinWith, windowRows };
    }

    it("leaves the older version's rows readable when the newest version's write fails", async () => {
      const { narrower, params, tableNames, failingOn, basinWith, windowRows } = await twoVersions();
      const failing = basinWith(failingOn(tableNames.at(-1)));
      await expect(failing.materialize(dailyPageRollup as never, { into: narrower, params })).rejects.toMatchObject({
        kind: "refused",
      });
      expect(await windowRows(failing)).toEqual([
        { page: "/", views: 2 },
        { page: "/pricing", views: 1 },
      ]);
    });

    it("says reads count the window twice until a run succeeds when clearing an older version fails", async () => {
      const { narrower, params, tableNames, failingOn, basinWith, windowRows } = await twoVersions();
      const failing = basinWith(failingOn(tableNames[0]));
      await expect(failing.materialize(dailyPageRollup as never, { into: narrower, params })).rejects.toMatchObject({
        kind: "refused",
        retryable: false,
        message: expect.stringMatching(/newest version holds the window's new rows.*twice until a run succeeds/),
      });
      expect(await windowRows(failing)).toHaveLength(4);
      const healthy = basinWith(failingOn(undefined));
      await healthy.materialize(dailyPageRollup as never, { into: narrower, params });
      expect(await windowRows(healthy)).toEqual([
        { page: "/", views: 2 },
        { page: "/pricing", views: 1 },
      ]);
    });
  });

  it("refuses a window with no tenant into a tenant table, and replaces every tenant's rows only when told to", async () => {
    const { basin } = await seeded();
    await basin.materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params: { tenantId: "other", from: NOV_1, to: NOV_2 },
    });
    const careless = defineMaterialization({
      ...dailyPageRollup,
      name: "careless",
      window: ({ from, to }) => ({ from, to }),
    });
    await expect(
      basin.materialize(careless, { into: pageViewsDaily, params: { tenantId: "acme", from: NOV_1, to: NOV_2 } }),
    ).rejects.toMatchObject({ kind: "refused", retryable: false, message: expect.stringMatching(/allTenants/) });
    expect(await rollupRows(basin, "other")).toEqual([
      { tenantId: "other", page: "/", day: NOV_1, views: 1, sessions: 1 },
    ]);
    const everyTenant = defineMaterialization({
      ...dailyPageRollup,
      name: "everyTenant",
      window: ({ from, to }) => ({ from, to, allTenants: true }),
    });
    const run = await basin.materialize(everyTenant, {
      into: pageViewsDaily,
      params: { tenantId: "acme", from: NOV_1, to: NOV_2 },
    });
    expect(run.rowsReplaced).toBe(1);
    expect(await rollupRows(basin, "other")).toEqual([]);
  });

  it("rolls up every tenant from the guarded source in one query under a system job, and refuses it without one", async () => {
    const { basin } = await seeded({ "daily-rollup": { tenants: "all" } });
    const definition = (systemJob?: string) =>
      defineMaterialization({
        name: "everyTenantRollup",
        tables: [pageViews],
        params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
        window: ({ from, to }) => ({ from, to, allTenants: true }),
        query: (db, { from, to }) =>
          db
            .selectFrom("pageViews")
            .select((eb) => [
              "tenantId",
              "page",
              dateTrunc("day", eb.ref("occurredAt")).as("day"),
              eb.fn.countAll<number>().as("views"),
              eb.fn.count<number>("sessionId").distinct().as("sessions"),
            ])
            .where("occurredAt", ">=", from)
            .where("occurredAt", "<", to)
            .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
        ...(systemJob === undefined ? {} : { systemJob }),
      });
    await expect(
      basin.materialize(definition(), { into: pageViewsDaily, params: { from: NOV_1, to: NOV_3 } }),
    ).rejects.toMatchObject({ kind: "refused", retryable: false });
    const run = await basin.materialize(definition("daily-rollup"), {
      into: pageViewsDaily,
      params: { from: NOV_1, to: NOV_3 },
    });
    expect(run.rowsWritten).toBe(4);
    expect(await rollupRows(basin, "acme")).toEqual([
      { tenantId: "acme", page: "/", day: NOV_1, views: 2, sessions: 2 },
      { tenantId: "acme", page: "/pricing", day: NOV_1, views: 1, sessions: 1 },
      { tenantId: "acme", page: "/docs", day: NOV_2, views: 1, sessions: 1 },
    ]);
    expect(await rollupRows(basin, "other")).toEqual([
      { tenantId: "other", page: "/", day: NOV_1, views: 1, sessions: 1 },
    ]);
  });

  it("answers a write to a table it does not hold as Basin's not found", async () => {
    const { emulator } = await seeded();
    await expect(
      emulator.writer.replaceWindow(
        "analytics",
        "nothing__00000000",
        { timeColumn: "day", from: NOV_1, to: NOV_2, equals: {} },
        [],
      ),
    ).rejects.toMatchObject({ kind: "not_found" });
  });
});
