// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { createBasin } from "../basin";
import type { IcebergTableMetadata } from "../iceberg/metadata";
import type { Fetch } from "../rest/http";
import type { SqlClient } from "../sql/client";
import { dailyPageRollup, manifest, pageViews, pageViewsDaily } from "../testing/exampleTables";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
import { createCatalogWriter } from "./catalog";

const NS = "analytics";
const TABLE = "page_views_daily__dddd0001";
const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const RAN = new Date("2026-11-02T00:10:00.000Z");
const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };

const TIMESTAMP = { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: true };

/** A SQL client answering every query with the rollup rows given. */
function answering(rows: () => readonly Record<string, unknown>[]): SqlClient {
  return {
    async query() {
      return {
        requestId: "r",
        columns: [{ name: "day", descriptor: TIMESTAMP }],
        rows: rows(),
        metrics: { bytes_scanned: 512 },
        bytesScanned: 512,
        durationMs: 1,
        cached: false,
      };
    },
  };
}

const rollup = (page: string, views: number, tenant = "acme") => ({
  tenant_id: tenant,
  page,
  day: "2026-11-01T00:00:00.000000Z",
  views,
  sessions: views,
});

let basin: MemoryBasin;

beforeEach(() => {
  basin = memoryBasin();
  basin.createTable(
    NS,
    TABLE,
    [
      { name: "day", type: "timestamp", required: true },
      { name: "page", type: "string", required: true },
      { name: "sessions", type: "long", required: true },
      { name: "tenant_id", type: "string", required: true },
      { name: "views", type: "long", required: true },
    ],
    { partitionOn: "day" },
  );
});

function onBasin(rows: () => readonly Record<string, unknown>[]) {
  return createBasin({
    tables: [pageViews, pageViewsDaily],
    versions: manifest,
    sql: answering(rows),
    writer: createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch: basin.fetch,
      sleep: async () => {},
      now: () => RAN,
    }),
  });
}

const stored = async () =>
  (await basin.rows(NS, TABLE))
    .map((row) => `${row.tenant_id}:${row.page}:${(row.day as Date).toISOString().slice(0, 10)}:${row.views}`)
    .sort();

function operation(metadata: IcebergTableMetadata): unknown {
  const current = metadata.snapshots?.find((snapshot) => snapshot["snapshot-id"] === metadata["current-snapshot-id"]);
  return (current as { summary?: { operation?: string } } | undefined)?.summary?.operation;
}

describe("createCatalogWriter under materialize, against Basin Catalog in memory", () => {
  it("writes Parquet to R2 and commits one overwrite snapshot through the Iceberg REST catalog, never a pipeline", async () => {
    const run = await onBasin(() => [rollup("/", 3), rollup("/pricing", 1)]).materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params,
    });
    expect(run.rowsWritten).toBe(2);
    expect(await stored()).toEqual(["acme:/:2026-11-01:3", "acme:/pricing:2026-11-01:1"]);
    const puts = basin.requests.filter((request) => request.method === "PUT").map((request) => request.url);
    expect(puts.some((url) => url.endsWith(".parquet"))).toBe(true);
    const commits = basin.requests.filter((request) => request.method === "POST");
    expect(commits).toHaveLength(1);
    expect(commits[0]?.url).toContain(`/namespaces/${NS}/tables/${TABLE}`);
    expect(basin.requests.some((request) => /ingest|pipelines|streams/.test(request.url))).toBe(false);
    expect(operation(basin.metadata(NS, TABLE))).toBe("overwrite");
    expect(basin.metadata(NS, TABLE).snapshots).toHaveLength(1);
  });

  it("leaves one row per grain when the same window runs twice: the second run's rows replace the first's", async () => {
    let views = 3;
    const rollupBasin = onBasin(() => [rollup("/", views), rollup("/pricing", 1)]);
    await rollupBasin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    views = 4;
    const second = await rollupBasin.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(second).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });
    expect(await stored()).toEqual(["acme:/:2026-11-01:4", "acme:/pricing:2026-11-01:1"]);
    expect(basin.metadata(NS, TABLE).snapshots).toHaveLength(2);
    expect(operation(basin.metadata(NS, TABLE))).toBe("overwrite");
  });

  it("replaces only its own tenant's rows in the window", async () => {
    await onBasin(() => [rollup("/", 7, "other")]).materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params: { ...params, tenantId: "other" },
    });
    await onBasin(() => [rollup("/", 3)]).materialize(dailyPageRollup, { into: pageViewsDaily, params });
    await onBasin(() => [rollup("/", 5)]).materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(await stored()).toEqual(["acme:/:2026-11-01:5", "other:/:2026-11-01:7"]);
  });

  it("stages again on the fresh snapshot when another run's commit lands first", async () => {
    const writer = onBasin(() => [rollup("/", 3)]);
    let raced = false;
    basin.beforeCommit = async () => {
      if (raced) return;
      raced = true;
      basin.beforeCommit = undefined;
      await onBasin(() => [rollup("/", 9)]).materialize(dailyPageRollup, { into: pageViewsDaily, params });
    };
    await writer.materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(basin.commits.refused).toBe(1);
    expect(await stored()).toEqual(["acme:/:2026-11-01:3"]);
  });
});

describe("createCatalogWriter under backfill, against Basin Catalog in memory", () => {
  const SINK_TABLE = "conversions__c0de0002";
  const KEY = ["tenant_id", "event_id"];
  const day = (from: Date) => ({
    timeColumn: "occurred_at",
    from,
    to: new Date(from.getTime() + 86_400_000),
    key: KEY,
  });
  const conversion = (eventId: string, occurredAt: string) => ({
    event_id: eventId,
    tenant_id: "acme",
    session_id: "s1",
    goal: "signup",
    revenue: null,
    occurred_at: occurredAt,
  });
  const live = (eventId: string) => ({
    __ingest_ts: RAN,
    event_id: eventId,
    tenant_id: "acme",
    session_id: "s1",
    goal: "signup",
    revenue: null,
    occurred_at: RAN,
  });
  const writer = () =>
    createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch: basin.fetch,
      sleep: async () => {},
      now: () => RAN,
    });
  const ids = async () =>
    (await basin.rows(NS, SINK_TABLE))
      .map((row) => `${row.event_id}@${(row.__ingest_ts as Date).toISOString().slice(0, 10)}`)
      .sort();

  const SINK_COLUMNS = [
    { name: "event_id", type: "string", required: true },
    { name: "goal", type: "string", required: true },
    { name: "occurred_at", type: "timestamp", required: true },
    { name: "revenue", type: "double" },
    { name: "session_id", type: "string", required: true },
    { name: "tenant_id", type: "string", required: true },
  ];

  beforeEach(() => {
    basin.createTable(NS, SINK_TABLE, SINK_COLUMNS);
  });

  /**
   * A writer whose first commit is answered 500 and lands only when the next one is sent. Between the two, the
   * writer loads and stages against `seen`, a copy of the table a sink has added rows to, so the second attempt
   * stages other counts and is refused, and the third finds the first commit's snapshot.
   */
  function landingLate(seen: MemoryBasin) {
    let held: { url: string; init: RequestInit | undefined } | undefined;
    let posts = 0;
    const fetch: Fetch = async (url, init) => {
      if (init?.method !== "POST") return (posts === 1 ? seen : basin).fetch(url, init);
      posts += 1;
      if (posts === 1) {
        held = { url, init };
        return new Response("<html>500 Internal Server Error</html>", { status: 500 });
      }
      if (held !== undefined) {
        await basin.fetch(held.url, held.init);
        held = undefined;
      }
      return basin.fetch(url, init);
    };
    return createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch,
      sleep: async () => {},
      now: () => RAN,
    });
  }

  it("commits one day through the Iceberg REST catalog, never a pipeline, into that day's partition", async () => {
    const written = await writer().backfillDay(NS, SINK_TABLE, day(NOV_1), [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
    ]);
    expect(written).toEqual({ replacedRows: 0, writtenRows: 1, attempts: 1 });
    expect(await ids()).toEqual(["e1@2026-11-01"]);
    expect(basin.requests.filter((request) => request.method === "POST")).toHaveLength(1);
    expect(basin.requests.some((request) => /ingest|pipelines|streams/.test(request.url))).toBe(false);
    expect(operation(basin.metadata(NS, SINK_TABLE))).toBe("append");
  });

  it("stages again on the fresh snapshot when a sink commit lands between attempts: nothing lost, nothing doubled", async () => {
    await basin.append(NS, SINK_TABLE, [live("live-1")]);
    let raced = false;
    basin.beforeCommit = async () => {
      if (raced) return;
      raced = true;
      await basin.append(NS, SINK_TABLE, [live("live-2")]);
    };
    const written = await writer().backfillDay(NS, SINK_TABLE, day(NOV_1), [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
    ]);
    basin.beforeCommit = undefined;
    expect(basin.commits.refused).toBe(1);
    expect(written).toEqual({ replacedRows: 0, writtenRows: 1, attempts: 2 });
    expect(await ids()).toEqual(["e1@2026-11-01", "live-1@2026-11-02", "live-2@2026-11-02"]);
    const parquet = [...basin.objects.keys()].filter((key) => key.endsWith(".parquet"));
    expect(parquet).toHaveLength(3);
  });

  it.each([
    ["a keyed day", KEY],
    ["an appended day", undefined],
  ])("leaves one copy of %s when its commit landed and Basin answered 500, then retried", async (_, key) => {
    await basin.append(NS, SINK_TABLE, [live("live-1")]);
    let failed = false;
    const fetch: Fetch = async (url, init) => {
      const answer = await basin.fetch(url, init);
      if (init?.method !== "POST" || failed) return answer;
      failed = true;
      return new Response("<html>500 Internal Server Error</html>", { status: 500 });
    };
    const flaky = createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch,
      sleep: async () => {},
      now: () => RAN,
    });
    const written = await flaky.backfillDay(NS, SINK_TABLE, { ...day(NOV_1), key }, [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
      conversion("e2", "2026-11-01T10:00:00.000Z"),
    ]);
    expect(failed).toBe(true);
    expect(written).toEqual({ replacedRows: 0, writtenRows: 2, attempts: 1 });
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(await ids()).toEqual(["e1@2026-11-01", "e2@2026-11-01", "live-1@2026-11-02"]);
  });

  it("leaves one copy of each day when a commit of several days landed and Basin answered 500, then retried", async () => {
    let failed = false;
    const fetch: Fetch = async (url, init) => {
      const answer = await basin.fetch(url, init);
      if (init?.method !== "POST" || failed) return answer;
      failed = true;
      return new Response("<html>500 Internal Server Error</html>", { status: 500 });
    };
    const flaky = createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch,
      sleep: async () => {},
      now: () => RAN,
    });
    const twoDays = { ...day(NOV_1), to: new Date(NOV_2.getTime() + 86_400_000) };
    const written = await flaky.backfillDay(NS, SINK_TABLE, twoDays, [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
      conversion("e2", "2026-11-02T10:00:00.000Z"),
    ]);
    expect(written).toEqual({
      replacedRows: 0,
      writtenRows: 2,
      attempts: 1,
      days: [
        { day: "2026-11-01", replacedRows: 0, writtenRows: 1 },
        { day: "2026-11-02", replacedRows: 0, writtenRows: 1 },
      ],
    });
    expect(await ids()).toEqual(["e1@2026-11-01", "e2@2026-11-02"]);
  });

  it("reports each day of the commit that landed late, not of a later attempt that staged other counts", async () => {
    const seen = memoryBasin();
    seen.createTable(NS, SINK_TABLE, SINK_COLUMNS);
    await seen.append(NS, SINK_TABLE, [live("e2")]);
    const twoDays = { ...day(NOV_1), to: new Date(NOV_2.getTime() + 86_400_000) };
    const written = await landingLate(seen).backfillDay(NS, SINK_TABLE, twoDays, [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
      conversion("e2", "2026-11-02T10:00:00.000Z"),
    ]);
    expect(seen.commits).toEqual({ applied: 0, refused: 0 });
    expect(basin.commits).toEqual({ applied: 1, refused: 1 });
    expect(written).toEqual({
      replacedRows: 0,
      writtenRows: 2,
      attempts: 1,
      days: [
        { day: "2026-11-01", replacedRows: 0, writtenRows: 1 },
        { day: "2026-11-02", replacedRows: 0, writtenRows: 1 },
      ],
    });
    expect(await ids()).toEqual(["e1@2026-11-01", "e2@2026-11-02"]);
  });

  it("replaces by key on a rerun, leaving one copy, and a table that does not exist is a not_found", async () => {
    await writer().backfillDay(NS, SINK_TABLE, day(NOV_1), [conversion("e1", "2026-11-01T09:00:00.000Z")]);
    const again = await writer().backfillDay(NS, SINK_TABLE, day(NOV_1), [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
    ]);
    expect(again).toMatchObject({ replacedRows: 1, writtenRows: 1 });
    expect(await ids()).toEqual(["e1@2026-11-01"]);
    await expect(writer().backfillDay(NS, "missing__00000000", day(NOV_1), [])).rejects.toMatchObject({
      kind: "not_found",
    });
  });

  it("commits several consecutive days in one commit, and reports each day's share", async () => {
    const written = await writer().backfillDay(
      NS,
      SINK_TABLE,
      { ...day(NOV_1), to: new Date(NOV_2.getTime() + 86_400_000) },
      [
        conversion("e1", "2026-11-01T09:00:00.000Z"),
        conversion("e2", "2026-11-02T09:00:00.000Z"),
        conversion("e3", "2026-11-02T10:00:00.000Z"),
      ],
    );
    expect(written).toEqual({
      replacedRows: 0,
      writtenRows: 3,
      attempts: 1,
      days: [
        { day: "2026-11-01", replacedRows: 0, writtenRows: 1 },
        { day: "2026-11-02", replacedRows: 0, writtenRows: 2 },
      ],
    });
    expect(await ids()).toEqual(["e1@2026-11-01", "e2@2026-11-02", "e3@2026-11-02"]);
    expect(basin.requests.filter((request) => request.method === "POST")).toHaveLength(1);
  });

  it("reports each day as empty, and commits nothing, when the table already holds a winning copy of every key across several days", async () => {
    const SESSIONS = "sessions__5e550002";
    basin.createTable(NS, SESSIONS, [
      { name: "closed_at", type: "timestamp", required: true },
      { name: "session_id", type: "string", required: true },
      { name: "started_at", type: "timestamp", required: true },
      { name: "tenant_id", type: "string", required: true },
    ]);
    const held = (session: string, startedAt: string) => ({
      __ingest_ts: new Date(startedAt),
      closed_at: new Date(new Date(startedAt).getTime() + 3_600_000),
      session_id: session,
      started_at: new Date(startedAt),
      tenant_id: "acme",
    });
    await basin.append(NS, SESSIONS, [held("s1", "2026-11-01T09:00:00.000Z"), held("s2", "2026-11-02T09:00:00.000Z")]);
    const posts = basin.requests.filter((request) => request.method === "POST").length;
    const visit = (session: string, startedAt: string) => ({
      tenant_id: "acme",
      session_id: session,
      started_at: startedAt,
      closed_at: startedAt,
    });
    const written = await writer().backfillDay(
      NS,
      SESSIONS,
      {
        timeColumn: "started_at",
        from: NOV_1,
        to: new Date(NOV_2.getTime() + 86_400_000),
        key: ["tenant_id", "session_id"],
        order: "closed_at",
      },
      [visit("s1", "2026-11-01T09:00:00.000Z"), visit("s2", "2026-11-02T09:00:00.000Z")],
    );
    expect(written).toEqual({ replacedRows: 0, writtenRows: 0, attempts: 0, days: [] });
    expect(basin.requests.filter((request) => request.method === "POST")).toHaveLength(posts);
  });

  it("says whether a version's table exists, without writing", async () => {
    expect(await writer().tableExists?.(NS, SINK_TABLE)).toBe(true);
    expect(await writer().tableExists?.(NS, "missing__00000000")).toBe(false);
    expect(basin.requests.filter((request) => request.method !== "GET")).toEqual([]);
  });

  describe("clearDay", () => {
    const OLDER = "conversions__c0de0001";
    const olderRow = (eventId: string, occurredAt: string) => ({
      __ingest_ts: new Date(occurredAt),
      event_id: eventId,
      tenant_id: "acme",
      session_id: "s1",
      goal: "signup",
      occurred_at: new Date(occurredAt),
    });
    const olderIds = async () =>
      (await basin.rows(NS, OLDER)).map((row) => `${row.event_id}@${(row.__ingest_ts as Date).toISOString()}`).sort();

    beforeEach(() => {
      basin.createTable(NS, OLDER, [
        { name: "event_id", type: "string", required: true },
        { name: "goal", type: "string", required: true },
        { name: "occurred_at", type: "timestamp", required: true },
        { name: "session_id", type: "string", required: true },
        { name: "tenant_id", type: "string", required: true },
      ]);
    });

    it("on a dry run counts that day's rows carrying a given key and commits nothing", async () => {
      await basin.append(NS, OLDER, [
        olderRow("e1", "2026-11-01T09:00:00.000Z"),
        olderRow("e2", "2026-11-01T10:00:00.000Z"),
      ]);
      const posts = basin.requests.filter((request) => request.method === "POST").length;
      const counted = await writer().clearDay(NS, OLDER, day(NOV_1), [conversion("e1", "2026-11-01T09:00:00.000Z")], {
        dryRun: true,
      });
      expect(counted).toEqual({ clearedRows: 1, outranked: [], attempts: 0 });
      expect(basin.requests.filter((request) => request.method === "POST")).toHaveLength(posts);
      expect(await olderIds()).toEqual(["e1@2026-11-01T09:00:00.000Z", "e2@2026-11-01T10:00:00.000Z"]);
    });

    it("removes them in one commit through the Iceberg REST catalog, writing no row", async () => {
      await basin.append(NS, OLDER, [
        olderRow("e1", "2026-11-01T09:00:00.000Z"),
        olderRow("e2", "2026-11-01T10:00:00.000Z"),
      ]);
      const cleared = await writer().clearDay(NS, OLDER, day(NOV_1), [conversion("e1", "2026-11-01T09:00:00.000Z")]);
      expect(cleared).toEqual({ clearedRows: 1, outranked: [], attempts: 1 });
      expect(await olderIds()).toEqual(["e2@2026-11-01T10:00:00.000Z"]);
      const again = await writer().clearDay(NS, OLDER, day(NOV_1), [conversion("e1", "2026-11-01T09:00:00.000Z")]);
      expect(again).toEqual({ clearedRows: 0, outranked: [], attempts: 0 });
    });

    it("clears several days in one commit, and reports each day's share, on a dry run too", async () => {
      await basin.append(NS, OLDER, [
        olderRow("e1", "2026-11-01T09:00:00.000Z"),
        olderRow("e2", "2026-11-02T10:00:00.000Z"),
      ]);
      const twoDays = { ...day(NOV_1), to: new Date(NOV_2.getTime() + 86_400_000) };
      const records = [conversion("e1", "2026-11-01T09:00:00.000Z"), conversion("e2", "2026-11-02T10:00:00.000Z")];
      const days = [
        { day: "2026-11-01", clearedRows: 1 },
        { day: "2026-11-02", clearedRows: 1 },
      ];
      expect(await writer().clearDay(NS, OLDER, twoDays, records, { dryRun: true })).toEqual({
        clearedRows: 2,
        outranked: [],
        attempts: 0,
        days,
      });
      expect(await writer().clearDay(NS, OLDER, twoDays, records)).toEqual({
        clearedRows: 2,
        outranked: [],
        attempts: 1,
        days,
      });
      expect(await olderIds()).toEqual([]);
    });

    it("reports the outranked rows and each day of the clear that landed late, not of a later attempt that staged other counts", async () => {
      const SESSIONS = "sessions__5e550001";
      const columns = [
        { name: "closed_at", type: "timestamp", required: true },
        { name: "session_id", type: "string", required: true },
        { name: "started_at", type: "timestamp", required: true },
        { name: "tenant_id", type: "string", required: true },
      ];
      const held = (session: string, startedAt: string, closedAt: string) => ({
        __ingest_ts: new Date(startedAt),
        closed_at: new Date(closedAt),
        session_id: session,
        started_at: new Date(startedAt),
        tenant_id: "acme",
      });
      const copies = [
        held("s1", "2026-11-01T09:00:00.000Z", "2026-11-01T10:00:00.000Z"),
        held("s2", "2026-11-02T09:00:00.000Z", "2026-11-02T10:00:00.000Z"),
      ];
      basin.createTable(NS, SESSIONS, columns);
      await basin.append(NS, SESSIONS, copies);
      const seen = memoryBasin();
      seen.createTable(NS, SESSIONS, columns);
      await seen.append(NS, SESSIONS, copies);
      await seen.append(NS, SESSIONS, [held("s2", "2026-11-02T09:00:00.000Z", "2026-11-02T23:00:00.000Z")]);
      const visit = (session: string, startedAt: string, closedAt: string) => ({
        tenant_id: "acme",
        session_id: session,
        started_at: startedAt,
        closed_at: closedAt,
      });
      const cleared = await landingLate(seen).clearDay(
        NS,
        SESSIONS,
        {
          timeColumn: "started_at",
          from: NOV_1,
          to: new Date(NOV_2.getTime() + 86_400_000),
          key: ["tenant_id", "session_id"],
          order: "closed_at",
        },
        [
          visit("s1", "2026-11-01T09:00:00.000Z", "2026-11-01T12:00:00.000Z"),
          visit("s2", "2026-11-02T09:00:00.000Z", "2026-11-02T12:00:00.000Z"),
        ],
      );
      expect(seen.commits).toEqual({ applied: 0, refused: 0 });
      expect(basin.commits).toEqual({ applied: 1, refused: 1 });
      expect(cleared).toEqual({
        clearedRows: 2,
        outranked: [],
        attempts: 1,
        days: [
          { day: "2026-11-01", clearedRows: 1 },
          { day: "2026-11-02", clearedRows: 1 },
        ],
      });
      expect(await basin.rows(NS, SESSIONS)).toEqual([]);
    });

    it("stages again on the fresh snapshot when a commit lands between attempts, and a missing table is a not_found", async () => {
      await basin.append(NS, OLDER, [olderRow("e1", "2026-11-01T09:00:00.000Z")]);
      let raced = false;
      basin.beforeCommit = async () => {
        if (raced) return;
        raced = true;
        await basin.append(NS, OLDER, [olderRow("e2", "2026-11-01T11:00:00.000Z")]);
      };
      const cleared = await writer().clearDay(NS, OLDER, day(NOV_1), [conversion("e1", "2026-11-01T09:00:00.000Z")]);
      basin.beforeCommit = undefined;
      expect(basin.commits.refused).toBe(1);
      expect(cleared).toEqual({ clearedRows: 1, outranked: [], attempts: 2 });
      expect(await olderIds()).toEqual(["e2@2026-11-01T11:00:00.000Z"]);
      await expect(writer().clearDay(NS, "missing__00000000", day(NOV_1), [])).rejects.toMatchObject({
        kind: "not_found",
      });
      await expect(writer().clearDay(NS, "missing__00000000", day(NOV_1), [], { dryRun: true })).rejects.toMatchObject({
        kind: "not_found",
      });
    });
  });
});
