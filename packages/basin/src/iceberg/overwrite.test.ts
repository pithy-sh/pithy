// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import type { ReplaceScope } from "./filter";
import type { IcebergTableMetadata } from "./metadata";
import { stageOverwrite } from "./overwrite";
import type { IcebergStorage } from "./storage";

const NS = "analytics";
const TABLE = "page_views_daily__a1b2c3d4";
const NOV_1 = new Date("2026-11-01T00:00:00Z");
const NOV_2 = new Date("2026-11-02T00:00:00Z");
const NOV_3 = new Date("2026-11-03T00:00:00Z");
const WRITTEN = new Date("2026-11-04T01:00:00Z");

const row = (tenant: string, page: string, day: Date, views: number) => ({
  tenant_id: tenant,
  page,
  day: day.toISOString(),
  views,
});

const scope = (from: Date, to: Date, tenant?: string): ReplaceScope => ({
  timeColumn: "day",
  from,
  to,
  equals: tenant === undefined ? {} : { tenant_id: tenant },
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
      { name: "tenant_id", type: "string", required: true },
      { name: "views", type: "long", required: true },
    ],
    { partitionOn: "day" },
  );
});

async function overwrite(window: ReplaceScope, records: readonly Record<string, unknown>[], storage?: IcebergStorage) {
  const staged = await stageOverwrite({
    metadata: basin.metadata(NS, TABLE),
    storage: storage ?? basin.storage,
    scope: window,
    records,
    now: () => WRITTEN,
  });
  if (staged !== undefined) expect(await basin.commit(NS, TABLE, staged.staged)).toBe(true);
  return staged;
}

const rows = async () =>
  (await basin.rows(NS, TABLE))
    .map((found) => `${found.tenant_id}:${found.page}:${(found.day as Date).toISOString().slice(0, 10)}:${found.views}`)
    .sort();

function operation(metadata: IcebergTableMetadata): unknown {
  const current = metadata.snapshots?.find((snapshot) => snapshot["snapshot-id"] === metadata["current-snapshot-id"]);
  return (current as { summary?: { operation?: string } } | undefined)?.summary?.operation;
}

describe("stageOverwrite", () => {
  it("writes the first run's rows as one overwrite snapshot, one file per day, ingest time set", async () => {
    const staged = await overwrite(scope(NOV_1, NOV_3, "a"), [
      row("a", "/", NOV_1, 3),
      row("a", "/pricing", NOV_1, 1),
      row("a", "/", NOV_2, 5),
    ]);
    expect(staged?.counts).toEqual({ replacedRows: 0, writtenRows: 3, deletedFiles: 0, rewrittenFiles: 0 });
    expect(await rows()).toEqual(["a:/:2026-11-01:3", "a:/:2026-11-02:5", "a:/pricing:2026-11-01:1"]);
    expect(operation(basin.metadata(NS, TABLE))).toBe("overwrite");
    expect(
      (await basin.rows(NS, TABLE)).every((found) => (found.__ingest_ts as Date).getTime() === WRITTEN.getTime()),
    ).toBe(true);
    const parquet = [...basin.objects.keys()].filter((key) => key.endsWith(".parquet"));
    expect(parquet).toHaveLength(2);
  });

  it("leaves one result for a window run twice: the second run's rows replace the first's", async () => {
    await overwrite(scope(NOV_1, NOV_2, "a"), [row("a", "/", NOV_1, 3), row("a", "/old", NOV_1, 9)]);
    const snapshots = basin.metadata(NS, TABLE).snapshots?.length ?? 0;
    const second = await overwrite(scope(NOV_1, NOV_2, "a"), [row("a", "/", NOV_1, 4)]);
    expect(second?.counts).toEqual({ replacedRows: 2, writtenRows: 1, deletedFiles: 1, rewrittenFiles: 0 });
    expect(await rows()).toEqual(["a:/:2026-11-01:4"]);
    expect(basin.metadata(NS, TABLE).snapshots?.length).toBe(snapshots + 1);
    expect(operation(basin.metadata(NS, TABLE))).toBe("overwrite");
  });

  it("replaces only its tenant and its days: another tenant's rows in the same file, and other days, stay", async () => {
    await overwrite(scope(NOV_1, NOV_3), [row("a", "/", NOV_1, 1), row("b", "/", NOV_1, 2), row("a", "/", NOV_2, 3)]);
    const staged = await overwrite(scope(NOV_1, NOV_2, "a"), [row("a", "/", NOV_1, 10)]);
    expect(staged?.counts).toEqual({ replacedRows: 1, writtenRows: 1, deletedFiles: 0, rewrittenFiles: 1 });
    expect(await rows()).toEqual(["a:/:2026-11-01:10", "a:/:2026-11-02:3", "b:/:2026-11-01:2"]);
  });

  it("reads no data file outside the days its window touches", async () => {
    await overwrite(scope(NOV_1, NOV_2), [row("a", "/", NOV_1, 1)]);
    await overwrite(scope(NOV_2, NOV_3), [row("a", "/", NOV_2, 1)]);
    const read: string[] = [];
    const storage: IcebergStorage = {
      ...basin.storage,
      reader(path, byteLength) {
        read.push(path);
        return basin.storage.reader(path, byteLength);
      },
    };
    await overwrite(scope(NOV_2, NOV_3), [row("a", "/", NOV_2, 2)], storage);
    expect(read.filter((path) => path.endsWith(".parquet"))).toHaveLength(1);
    expect(await rows()).toEqual(["a:/:2026-11-01:1", "a:/:2026-11-02:2"]);
  });

  it("clears its window when the run returns no rows, and stages nothing when there was nothing to clear", async () => {
    await overwrite(scope(NOV_1, NOV_2, "a"), [row("a", "/", NOV_1, 1)]);
    const cleared = await overwrite(scope(NOV_1, NOV_2, "a"), []);
    expect(cleared?.counts.replacedRows).toBe(1);
    expect(await rows()).toEqual([]);
    expect(await overwrite(scope(NOV_1, NOV_2, "a"), [])).toBeUndefined();
  });

  it("refuses a row outside its window or its tenant before writing anything", async () => {
    await expect(overwrite(scope(NOV_1, NOV_2, "a"), [row("a", "/", NOV_2, 1)])).rejects.toMatchObject({
      kind: "invalid_row",
    });
    await expect(overwrite(scope(NOV_1, NOV_2, "a"), [row("b", "/", NOV_1, 1)])).rejects.toMatchObject({
      kind: "invalid_row",
    });
    expect(basin.objects.size).toBe(0);
  });

  it("refuses an empty window, a column the table lacks, and a table not partitioned on the time column", async () => {
    await expect(overwrite(scope(NOV_2, NOV_1), [])).rejects.toMatchObject({ kind: "refused" });
    await expect(overwrite({ timeColumn: "day", from: NOV_1, to: NOV_2, equals: { site: "a" } }, [])).rejects.toThrow(
      /no column site/,
    );
    basin.createTable(NS, "sink_fed", [{ name: "day", type: "timestamp", required: true }]);
    await expect(
      stageOverwrite({
        metadata: basin.metadata(NS, "sink_fed"),
        storage: basin.storage,
        scope: scope(NOV_1, NOV_2),
        records: [],
      }),
    ).rejects.toThrow(/not partitioned day\(day\)/);
  });

  it("asserts the snapshot it read, so a commit racing it is refused", async () => {
    await overwrite(scope(NOV_1, NOV_2), [row("a", "/", NOV_1, 1)]);
    const staged = await stageOverwrite({
      metadata: basin.metadata(NS, TABLE),
      storage: basin.storage,
      scope: scope(NOV_1, NOV_2),
      records: [row("a", "/", NOV_1, 2)],
    });
    await overwrite(scope(NOV_2, NOV_3), [row("a", "/", NOV_2, 1)]);
    expect(await basin.commit(NS, TABLE, staged?.staged as NonNullable<typeof staged>["staged"])).toBe(false);
  });
});
