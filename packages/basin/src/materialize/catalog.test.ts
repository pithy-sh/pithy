// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { createBasin } from "../basin";
import type { IcebergTableMetadata } from "../iceberg/metadata";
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
