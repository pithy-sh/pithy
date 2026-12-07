// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { DAY } from "../table/define";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import { keyOf, stageBackfill, stageDayClear } from "./backfill";
import { type BackfillScope, partitionDay } from "./filter";
import type { IcebergTableMetadata } from "./metadata";
import { BACKFILL_SUMMARY } from "./snapshot";
import { liveEntries, scanTable } from "./stage";
import type { IcebergStorage } from "./storage";

const NS = "analytics";
const TABLE = "conversions__c0de0002";
const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const NOV_3 = new Date("2026-11-03T00:00:00.000Z");
const TODAY = new Date("2026-12-02T10:00:00.000Z");

const at = (day: Date, hour: number) => new Date(day.getTime() + hour * 3_600_000);
const record = (tenant: string, eventId: string, occurredAt: Date, goal = "signup") => ({
  event_id: eventId,
  tenant_id: tenant,
  goal,
  occurred_at: occurredAt.toISOString(),
});

const KEY = ["tenant_id", "event_id"];
const day = (from: Date, key: readonly string[] | "append" = KEY): BackfillScope => ({
  timeColumn: "occurred_at",
  from,
  to: new Date(from.getTime() + DAY),
  key: key === "append" ? undefined : key,
});

let basin: MemoryBasin;

beforeEach(() => {
  basin = memoryBasin();
  basin.createTable(NS, TABLE, [
    { name: "event_id", type: "string", required: true },
    { name: "goal", type: "string", required: true },
    { name: "occurred_at", type: "timestamp", required: true },
    { name: "tenant_id", type: "string", required: true },
  ]);
});

async function backfill(scope: BackfillScope, records: readonly Record<string, unknown>[], storage?: IcebergStorage) {
  const staged = await stageBackfill({
    metadata: basin.metadata(NS, TABLE),
    storage: storage ?? basin.storage,
    scope,
    records,
    now: () => TODAY,
  });
  if (staged !== undefined) expect(await basin.commit(NS, TABLE, staged.staged)).toBe(true);
  return staged;
}

/** A row as the sink writes it, landed at its ingest time. */
const landed = (tenant: string, eventId: string, occurredAt: Date, ingestedAt: Date, goal = "signup") => ({
  __ingest_ts: ingestedAt,
  event_id: eventId,
  goal,
  occurred_at: occurredAt,
  tenant_id: tenant,
});

const stored = async () =>
  (await basin.rows(NS, TABLE))
    .map(
      (row) =>
        `${row.tenant_id}:${row.event_id}:${row.goal}:${(row.__ingest_ts as Date).toISOString()}=${(row.occurred_at as Date).toISOString()}`,
    )
    .sort();

/** How many snapshots the table has, one per commit. */
const snapshots = () => basin.metadata(NS, TABLE).snapshots?.length ?? 0;

function summary(metadata: IcebergTableMetadata): Record<string, string> | undefined {
  const current = metadata.snapshots?.find((snapshot) => snapshot["snapshot-id"] === metadata["current-snapshot-id"]);
  return (current as { summary?: Record<string, string> } | undefined)?.summary;
}

function operation(metadata: IcebergTableMetadata): unknown {
  return summary(metadata)?.operation;
}

/** The ingest day of every live data file, as a date. */
async function ingestDays(): Promise<string[]> {
  const metadata = basin.metadata(NS, TABLE);
  const scan = await scanTable(metadata, basin.storage);
  return liveEntries(scan)
    .map(({ entry }) => {
      const day = partitionDay(entry.data_file.partition.__ingest_ts_day) as number;
      return new Date(day * DAY).toISOString().slice(0, 10);
    })
    .sort();
}

describe("keyOf", () => {
  it("compares a whole number and a bigint alike, and a moment by its milliseconds", () => {
    expect(keyOf({ a: 3n, b: new Date(5) }, ["a", "b"])).toBe(keyOf({ a: 3, b: new Date(5) }, ["a", "b"]));
    expect(keyOf({ a: "x" }, ["a"])).not.toBe(keyOf({ a: "y" }, ["a"]));
    expect(keyOf({ a: "1" }, ["a"])).toBe(keyOf({ a: 1 }, ["a"]));
  });
});

describe("stageBackfill", () => {
  it("marks every snapshot it stages as a backfill's, which a sink's append never carries", async () => {
    await basin.append(NS, TABLE, [landed("acme", "e0", at(NOV_1, 8), at(NOV_1, 8))]);
    expect(summary(basin.metadata(NS, TABLE))?.[BACKFILL_SUMMARY]).toBeUndefined();
    await backfill(day(NOV_1, "append"), [record("acme", "e1", at(NOV_1, 9))]);
    expect(summary(basin.metadata(NS, TABLE))).toMatchObject({ operation: "append", [BACKFILL_SUMMARY]: "true" });
    await backfill(day(NOV_1), [record("acme", "e1", at(NOV_1, 9), "purchase")]);
    expect(summary(basin.metadata(NS, TABLE))).toMatchObject({ operation: "overwrite", [BACKFILL_SUMMARY]: "true" });
  });

  it("sets each row's __ingest_ts to its own time, so it lands in its own day's partition", async () => {
    const staged = await backfill(day(NOV_1), [
      record("acme", "e1", at(NOV_1, 9)),
      record("acme", "e2", at(NOV_1, 23)),
    ]);
    expect(staged?.counts).toEqual({ replacedRows: 0, writtenRows: 2, deletedFiles: 0, rewrittenFiles: 0 });
    expect(await stored()).toEqual([
      "acme:e1:signup:2026-11-01T09:00:00.000Z=2026-11-01T09:00:00.000Z",
      "acme:e2:signup:2026-11-01T23:00:00.000Z=2026-11-01T23:00:00.000Z",
    ]);
    expect(operation(basin.metadata(NS, TABLE))).toBe("append");
    await backfill(day(NOV_3), [record("acme", "e3", at(NOV_3, 0))]);
    expect(await ingestDays()).toEqual(["2026-11-01", "2026-11-03"]);
  });

  it("replaces the rows of that day carrying a written key, and leaves one copy on a rerun", async () => {
    await backfill(day(NOV_1), [record("acme", "e1", at(NOV_1, 9)), record("acme", "e2", at(NOV_1, 10))]);
    const second = await backfill(day(NOV_1), [
      record("acme", "e1", at(NOV_1, 9), "purchase"),
      record("acme", "e2", at(NOV_1, 10)),
    ]);
    expect(second?.counts).toEqual({ replacedRows: 2, writtenRows: 2, deletedFiles: 1, rewrittenFiles: 0 });
    expect(await stored()).toEqual([
      "acme:e1:purchase:2026-11-01T09:00:00.000Z=2026-11-01T09:00:00.000Z",
      "acme:e2:signup:2026-11-01T10:00:00.000Z=2026-11-01T10:00:00.000Z",
    ]);
    expect(operation(basin.metadata(NS, TABLE))).toBe("overwrite");
  });

  it("keeps another tenant's row with the same event id, and rows of that day whose key it does not carry", async () => {
    await basin.append(NS, TABLE, [
      landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9)),
      landed("other", "e1", at(NOV_1, 9), at(NOV_1, 9)),
      landed("acme", "e9", at(NOV_1, 11), at(NOV_1, 11)),
    ]);
    const staged = await backfill(day(NOV_1), [record("acme", "e1", at(NOV_1, 9), "purchase")]);
    expect(staged?.counts).toEqual({ replacedRows: 1, writtenRows: 1, deletedFiles: 0, rewrittenFiles: 1 });
    expect(await stored()).toEqual([
      "acme:e1:purchase:2026-11-01T09:00:00.000Z=2026-11-01T09:00:00.000Z",
      "acme:e9:signup:2026-11-01T11:00:00.000Z=2026-11-01T11:00:00.000Z",
      "other:e1:signup:2026-11-01T09:00:00.000Z=2026-11-01T09:00:00.000Z",
    ]);
  });

  it("reads no data file outside its day: the live sink's files are never touched", async () => {
    await basin.append(NS, TABLE, [landed("acme", "live", TODAY, TODAY)]);
    await backfill(day(NOV_2), [record("acme", "e1", at(NOV_2, 9))]);
    const read: string[] = [];
    const storage: IcebergStorage = {
      ...basin.storage,
      reader(path, byteLength) {
        read.push(path);
        return basin.storage.reader(path, byteLength);
      },
    };
    await backfill(day(NOV_2), [record("acme", "e1", at(NOV_2, 9))], storage);
    expect(read.filter((path) => path.endsWith(".parquet"))).toHaveLength(1);
    expect(await stored()).toHaveLength(2);
  });

  it("appends without a key, reading no data file, so a rerun leaves two copies", async () => {
    const read: string[] = [];
    const storage: IcebergStorage = {
      ...basin.storage,
      reader(path, byteLength) {
        read.push(path);
        return basin.storage.reader(path, byteLength);
      },
    };
    await backfill(day(NOV_3, "append"), [record("acme", "e1", at(NOV_3, 1))], storage);
    await backfill(day(NOV_3, "append"), [record("acme", "e1", at(NOV_3, 1))], storage);
    expect(read.filter((path) => path.endsWith(".parquet"))).toEqual([]);
    expect(await stored()).toHaveLength(2);
    expect(operation(basin.metadata(NS, TABLE))).toBe("append");
  });

  it("refuses a row outside its day, before anything is written", async () => {
    await expect(backfill(day(NOV_1), [record("acme", "e1", at(NOV_2, 1))])).rejects.toMatchObject({
      kind: "invalid_row",
    });
    expect(basin.objects.size).toBe(0);
  });

  it("refuses a window that ends before it starts, a column the table lacks, and a table not partitioned by ingest day", async () => {
    await expect(backfill({ ...day(NOV_1), to: NOV_1 }, [])).rejects.toThrow(/ends after it starts/);
    await expect(backfill({ ...day(NOV_1), key: ["session_id"] }, [])).rejects.toThrow(/no column session_id/);
    basin.createTable(NS, "derived", [{ name: "occurred_at", type: "timestamp", required: true }], {
      partitionOn: "occurred_at",
    });
    await expect(
      stageBackfill({
        metadata: basin.metadata(NS, "derived"),
        storage: basin.storage,
        scope: day(NOV_1),
        records: [],
      }),
    ).rejects.toThrow(/not partitioned day\(__ingest_ts\)/);
  });

  it("on a latest-wins table, keeps a copy already in the day that a read keeps over the given one, and replaces one it does not", async () => {
    const SESSIONS = "sessions__5e550001";
    basin.createTable(NS, SESSIONS, [
      { name: "closed_at", type: "timestamp", required: true },
      { name: "page_views", type: "long", required: true },
      { name: "session_id", type: "string", required: true },
      { name: "started_at", type: "timestamp", required: true },
      { name: "tenant_id", type: "string", required: true },
    ]);
    const scope: BackfillScope = {
      timeColumn: "started_at",
      from: NOV_1,
      to: NOV_2,
      key: ["tenant_id", "session_id"],
      order: "closed_at",
    };
    const visit = (session: string, closedAt: Date, pageViews: number) => ({
      tenant_id: "acme",
      session_id: session,
      started_at: at(NOV_1, 10).toISOString(),
      closed_at: closedAt.toISOString(),
      page_views: pageViews,
    });
    await basin.append(NS, SESSIONS, [
      {
        __ingest_ts: new Date(at(NOV_1, 10).getTime() + 30 * 60_000),
        closed_at: new Date(at(NOV_1, 10).getTime() + 30 * 60_000),
        page_views: 9n,
        session_id: "s1",
        started_at: at(NOV_1, 10),
        tenant_id: "acme",
      },
    ]);
    const write = async (records: readonly Record<string, unknown>[]) => {
      const staged = await stageBackfill({
        metadata: basin.metadata(NS, SESSIONS),
        storage: basin.storage,
        scope,
        records,
        now: () => TODAY,
      });
      if (staged !== undefined) expect(await basin.commit(NS, SESSIONS, staged.staged)).toBe(true);
      return staged;
    };
    const views = async () =>
      (await basin.rows(NS, SESSIONS)).map((row) => `${row.session_id}:${Number(row.page_views)}`).sort();

    const older = await write([
      visit("s1", new Date(at(NOV_1, 10).getTime() + 5 * 60_000), 2),
      visit("s2", at(NOV_1, 11), 4),
    ]);
    expect(older?.counts).toEqual({ replacedRows: 0, writtenRows: 1, deletedFiles: 0, rewrittenFiles: 0 });
    expect(await views()).toEqual(["s1:9", "s2:4"]);

    expect(await write([visit("s1", new Date(at(NOV_1, 10).getTime() + 5 * 60_000), 2)])).toBeUndefined();
    expect(await views()).toEqual(["s1:9", "s2:4"]);

    const newer = await write([visit("s1", at(NOV_1, 12), 11)]);
    expect(newer?.counts).toMatchObject({ replacedRows: 1, writtenRows: 1 });
    expect(await views()).toEqual(["s1:11", "s2:4"]);

    const rerun = await write([visit("s1", at(NOV_1, 12), 11)]);
    expect(rerun?.counts).toMatchObject({ replacedRows: 1, writtenRows: 1 });
    expect(await views()).toEqual(["s1:11", "s2:4"]);
  });

  it("on a stable-stream version, marks every row it writes as backfilled, and never replaces the cutover marker row", async () => {
    const STABLE = "conversions__c0de0003";
    basin.createTable(NS, STABLE, [
      { name: "event_id", type: "string" },
      { name: "goal", type: "string" },
      { name: "occurred_at", type: "timestamp" },
      { name: "tenant_id", type: "string" },
      { name: "__basin_marker", type: "string" },
      { name: "__basin_backfill", type: "boolean" },
    ]);
    await basin.append(NS, STABLE, [
      { ...landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9)), __basin_marker: null, __basin_backfill: null },
      {
        __ingest_ts: at(NOV_1, 12),
        event_id: null,
        goal: null,
        occurred_at: null,
        tenant_id: null,
        __basin_marker: "conversions__c0de0003:m",
        __basin_backfill: null,
      },
    ]);
    const write = async (records: readonly Record<string, unknown>[], scope = day(NOV_1)) => {
      const staged = await stageBackfill({
        metadata: basin.metadata(NS, STABLE),
        storage: basin.storage,
        scope,
        records,
        now: () => TODAY,
      });
      if (staged !== undefined) expect(await basin.commit(NS, STABLE, staged.staged)).toBe(true);
      return staged;
    };
    const first = await write([record("acme", "e1", at(NOV_1, 9), "purchase"), record("acme", "e2", at(NOV_1, 10))]);
    expect(first?.counts).toMatchObject({ replacedRows: 1, writtenRows: 2 });
    const nullKey = await write([{ ...record("acme", "e3", at(NOV_1, 11)), tenant_id: null, event_id: null }]);
    expect(nullKey?.counts).toMatchObject({ replacedRows: 0, writtenRows: 1 });
    const rows = (await basin.rows(NS, STABLE)).map((row) => [row.event_id, row.__basin_marker, row.__basin_backfill]);
    expect(rows).toEqual(
      expect.arrayContaining([
        ["e1", null, true],
        ["e2", null, true],
        [null, null, true],
        [null, "conversions__c0de0003:m", null],
      ]),
    );
    expect(rows).toHaveLength(4);
  });

  it("refuses a stable-stream version that has no backfill column, since a read after its cutover could not see the rows", async () => {
    basin.createTable(NS, "conversions__c0de0004", [
      { name: "event_id", type: "string" },
      { name: "goal", type: "string" },
      { name: "occurred_at", type: "timestamp" },
      { name: "tenant_id", type: "string" },
      { name: "__basin_marker", type: "string" },
    ]);
    await expect(
      stageBackfill({
        metadata: basin.metadata(NS, "conversions__c0de0004"),
        storage: basin.storage,
        scope: day(NOV_1),
        records: [record("acme", "e1", at(NOV_1, 9))],
      }),
    ).rejects.toThrow(/__basin_marker but no __basin_backfill/);
  });

  it("writes several consecutive days in one snapshot, each row in its own day, and reports each day's rows", async () => {
    await backfill(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))]);
    await basin.append(NS, TABLE, [landed("acme", "e2", at(NOV_1, 8), at(NOV_1, 8))]);
    const before = snapshots();
    const staged = await backfill({ ...day(NOV_1), to: NOV_3 }, [
      record("acme", "e1", at(NOV_1, 9), "purchase"),
      record("acme", "e2", at(NOV_2, 9)),
      record("acme", "e3", at(NOV_2, 10)),
    ]);
    expect(snapshots()).toBe(before + 1);
    expect(staged?.counts).toMatchObject({ replacedRows: 2, writtenRows: 3 });
    expect(staged?.days).toEqual([
      { day: "2026-11-01", replacedRows: 1, writtenRows: 1 },
      { day: "2026-11-02", replacedRows: 1, writtenRows: 2 },
    ]);
    expect(await stored()).toEqual([
      "acme:e1:purchase:2026-11-01T09:00:00.000Z=2026-11-01T09:00:00.000Z",
      "acme:e2:signup:2026-11-02T09:00:00.000Z=2026-11-02T09:00:00.000Z",
      "acme:e3:signup:2026-11-02T10:00:00.000Z=2026-11-02T10:00:00.000Z",
    ]);
    expect(await ingestDays()).toEqual(["2026-11-01", "2026-11-02"]);
  });

  it("reads no data file outside its days, and leaves out the day breakdown for a window of one day", async () => {
    await basin.append(NS, TABLE, [landed("acme", "e9", at(NOV_3, 9), at(NOV_3, 9))]);
    await backfill({ ...day(NOV_1), to: NOV_3 }, [record("acme", "e1", at(NOV_1, 9))]);
    const read: string[] = [];
    const storage: IcebergStorage = {
      ...basin.storage,
      reader(path, byteLength) {
        read.push(path);
        return basin.storage.reader(path, byteLength);
      },
    };
    await backfill({ ...day(NOV_1), to: NOV_3 }, [record("acme", "e1", at(NOV_1, 9))], storage);
    expect(read.filter((path) => path.endsWith(".parquet"))).toHaveLength(1);
    expect((await backfill(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))]))?.days).toBeUndefined();
  });

  it("stages nothing for no rows", async () => {
    expect(await backfill(day(NOV_1), [])).toBeUndefined();
  });

  it("asserts the snapshot it read, so a sink commit racing it is refused", async () => {
    const staged = await stageBackfill({
      metadata: basin.metadata(NS, TABLE),
      storage: basin.storage,
      scope: day(NOV_1),
      records: [record("acme", "e1", at(NOV_1, 9))],
    });
    await basin.append(NS, TABLE, [landed("acme", "live", TODAY, TODAY)]);
    expect(await basin.commit(NS, TABLE, staged?.staged as NonNullable<typeof staged>["staged"])).toBe(false);
  });
});

describe("stageDayClear", () => {
  const clear = async (
    scope: BackfillScope,
    records: readonly Record<string, unknown>[],
    options: { dryRun?: boolean; storage?: IcebergStorage; table?: string } = {},
  ) => {
    const table = options.table ?? TABLE;
    const cleared = await stageDayClear({
      metadata: basin.metadata(NS, table),
      storage: options.storage ?? basin.storage,
      scope,
      records,
      now: () => TODAY,
      ...(options.dryRun === undefined ? {} : { dryRun: options.dryRun }),
    });
    if (cleared.staged !== undefined) expect(await basin.commit(NS, table, cleared.staged)).toBe(true);
    return cleared;
  };

  it("removes that day's rows carrying a given key, and writes none of the given rows", async () => {
    await basin.append(NS, TABLE, [
      landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9)),
      landed("acme", "e2", at(NOV_1, 10), at(NOV_1, 10)),
      landed("other", "e1", at(NOV_1, 9), at(NOV_1, 9)),
    ]);
    await basin.append(NS, TABLE, [landed("acme", "e1", at(NOV_2, 9), at(NOV_2, 9))]);
    const cleared = await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9), "purchase")]);
    expect(cleared.counts).toEqual({ clearedRows: 1, outranked: [], deletedFiles: 0, rewrittenFiles: 1 });
    expect(await stored()).toEqual([
      "acme:e1:signup:2026-11-02T09:00:00.000Z=2026-11-02T09:00:00.000Z",
      "acme:e2:signup:2026-11-01T10:00:00.000Z=2026-11-01T10:00:00.000Z",
      "other:e1:signup:2026-11-01T09:00:00.000Z=2026-11-01T09:00:00.000Z",
    ]);
    expect(operation(basin.metadata(NS, TABLE))).toBe("overwrite");
  });

  it("drops a file whole when every row in it goes, as a delete snapshot", async () => {
    await basin.append(NS, TABLE, [landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9))]);
    const cleared = await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))]);
    expect(cleared.counts).toEqual({ clearedRows: 1, outranked: [], deletedFiles: 1, rewrittenFiles: 0 });
    expect(await stored()).toEqual([]);
    expect(operation(basin.metadata(NS, TABLE))).toBe("delete");
    expect(summary(basin.metadata(NS, TABLE))?.[BACKFILL_SUMMARY]).toBe("true");
  });

  it("on a dry run counts the same rows and stages nothing", async () => {
    await basin.append(NS, TABLE, [
      landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9)),
      landed("acme", "e2", at(NOV_1, 10), at(NOV_1, 10)),
    ]);
    const before = basin.metadata(NS, TABLE)["current-snapshot-id"];
    const cleared = await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9)), record("acme", "e2", at(NOV_1, 10))], {
      dryRun: true,
    });
    expect(cleared.staged).toBeUndefined();
    expect(cleared.counts).toMatchObject({ clearedRows: 2, outranked: [] });
    expect(basin.metadata(NS, TABLE)["current-snapshot-id"]).toBe(before);
    expect(await stored()).toHaveLength(2);
  });

  it("stages nothing when no row of the day carries a given key, the table has no snapshot, or lacks a key column", async () => {
    const empty = await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))]);
    expect(empty).toEqual({
      staged: undefined,
      counts: { clearedRows: 0, outranked: [], deletedFiles: 0, rewrittenFiles: 0 },
    });
    await basin.append(NS, TABLE, [landed("acme", "e9", at(NOV_1, 9), at(NOV_1, 9))]);
    expect((await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))])).staged).toBeUndefined();
    const lacking = await clear({ ...day(NOV_1), key: ["tenant_id", "session_id"] }, [
      { ...record("acme", "e9", at(NOV_1, 9)), session_id: "s1" },
    ]);
    expect(lacking.counts.clearedRows).toBe(0);
    expect(await stored()).toHaveLength(1);
  });

  it("reads no data file of another day, the live sink's among them", async () => {
    await basin.append(NS, TABLE, [landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9))]);
    await basin.append(NS, TABLE, [landed("acme", "live", TODAY, TODAY)]);
    const read: string[] = [];
    const storage: IcebergStorage = {
      ...basin.storage,
      reader(path, byteLength) {
        read.push(path);
        return basin.storage.reader(path, byteLength);
      },
    };
    const cleared = await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))], { storage });
    expect(cleared.counts.clearedRows).toBe(1);
    expect(read.filter((path) => path.endsWith(".parquet"))).toHaveLength(1);
  });

  it("on a latest-wins table, keeps a copy a read keeps over the given row and names that row, and removes one it does not", async () => {
    const SESSIONS = "sessions__5e550001";
    basin.createTable(NS, SESSIONS, [
      { name: "closed_at", type: "timestamp", required: true },
      { name: "page_views", type: "long", required: true },
      { name: "session_id", type: "string", required: true },
      { name: "started_at", type: "timestamp", required: true },
      { name: "tenant_id", type: "string", required: true },
    ]);
    const held = (session: string, closedAt: Date, pageViews: bigint) => ({
      __ingest_ts: closedAt,
      closed_at: closedAt,
      page_views: pageViews,
      session_id: session,
      started_at: at(NOV_1, 10),
      tenant_id: "acme",
    });
    await basin.append(NS, SESSIONS, [held("s1", at(NOV_1, 12), 9n), held("s2", at(NOV_1, 11), 4n)]);
    const visit = (session: string, closedAt: Date, pageViews: number) => ({
      tenant_id: "acme",
      session_id: session,
      started_at: at(NOV_1, 10).toISOString(),
      closed_at: closedAt.toISOString(),
      page_views: pageViews,
      exit_page: "/",
    });
    const scope: BackfillScope = {
      ...day(NOV_1, ["tenant_id", "session_id"]),
      timeColumn: "started_at",
      order: "closed_at",
    };
    const cleared = await clear(scope, [visit("s1", at(NOV_1, 11), 2), visit("s2", at(NOV_1, 13), 6)], {
      table: SESSIONS,
    });
    expect(cleared.counts).toMatchObject({ clearedRows: 1, outranked: [0] });
    const views = (await basin.rows(NS, SESSIONS)).map((row) => `${row.session_id}:${Number(row.page_views)}`);
    expect(views).toEqual(["s1:9"]);
  });

  it("never removes a stable-stream version's cutover marker row", async () => {
    const STABLE = "conversions__c0de0003";
    basin.createTable(NS, STABLE, [
      { name: "event_id", type: "string" },
      { name: "goal", type: "string" },
      { name: "occurred_at", type: "timestamp" },
      { name: "tenant_id", type: "string" },
      { name: "__basin_marker", type: "string" },
      { name: "__basin_backfill", type: "boolean" },
    ]);
    await basin.append(NS, STABLE, [
      { ...landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9)), __basin_marker: null, __basin_backfill: true },
      {
        __ingest_ts: at(NOV_1, 12),
        event_id: "e1",
        goal: null,
        occurred_at: null,
        tenant_id: "acme",
        __basin_marker: "conversions__c0de0003:m",
        __basin_backfill: null,
      },
    ]);
    const cleared = await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))], { table: STABLE });
    expect(cleared.counts.clearedRows).toBe(1);
    expect((await basin.rows(NS, STABLE)).map((row) => row.__basin_marker)).toEqual(["conversions__c0de0003:m"]);
  });

  it("refuses a scope with no key and a window that ends before it starts", async () => {
    await expect(clear(day(NOV_1, "append"), [])).rejects.toThrow(/by key/);
    await expect(clear({ ...day(NOV_1), to: NOV_1 }, [])).rejects.toThrow(/ends after it starts/);
  });

  it("clears several days in one snapshot, and reports each day's rows by the day of the key that removed them", async () => {
    await basin.append(NS, TABLE, [
      landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9)),
      landed("acme", "e2", at(NOV_2, 9), at(NOV_2, 9)),
      landed("acme", "e2", at(NOV_1, 8), at(NOV_1, 8)),
    ]);
    await basin.append(NS, TABLE, [landed("acme", "e3", at(NOV_3, 9), at(NOV_3, 9))]);
    const counted = await clear(
      { ...day(NOV_1), to: NOV_3 },
      [record("acme", "e1", at(NOV_1, 9)), record("acme", "e2", at(NOV_2, 9))],
      {
        dryRun: true,
      },
    );
    expect(counted.counts.clearedRows).toBe(3);
    expect(counted.days).toEqual([
      { day: "2026-11-01", clearedRows: 1 },
      { day: "2026-11-02", clearedRows: 2 },
    ]);
    const before = snapshots();
    const cleared = await clear({ ...day(NOV_1), to: NOV_3 }, [
      record("acme", "e1", at(NOV_1, 9)),
      record("acme", "e2", at(NOV_2, 9)),
      record("acme", "e3", at(NOV_2, 10)),
    ]);
    expect(snapshots()).toBe(before + 1);
    expect(cleared.days).toEqual([
      { day: "2026-11-01", clearedRows: 1 },
      { day: "2026-11-02", clearedRows: 2 },
    ]);
    expect(await stored()).toEqual(["acme:e3:signup:2026-11-03T09:00:00.000Z=2026-11-03T09:00:00.000Z"]);
  });

  it("leaves out the day breakdown for a window of one day, whose totals are that day's", async () => {
    await basin.append(NS, TABLE, [landed("acme", "e1", at(NOV_1, 9), at(NOV_1, 9))]);
    expect((await clear(day(NOV_1), [record("acme", "e1", at(NOV_1, 9))])).days).toBeUndefined();
  });
});
