// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import { defineTable, type Table, type TableMaintenance } from "../table/define";
import { GameEvent, gameEvents, interactions } from "../testing/exampleTables";
import { fakeAccount } from "../testing/fakeAccount";
import { ACCOUNT, BUCKET } from "../testing/probe";
import type { VersionManifest } from "../versions/manifest";
import { maintenanceConfig, maintenanceMatches, resourceNames, sync } from "./sync";

const base = {
  accountId: ACCOUNT,
  bucket: BUCKET,
  token: "edit-token",
  prefix: "shop_prod",
  now: () => new Date("2026-12-02T00:00:00.000Z"),
};
const V1 = GameEvent.omit({ mode: true });
const gameEventsV1 = defineTable({ name: "gameEvents", namespace: "analytics", schema: V1, timeField: "occurredAt" });

function run(
  account: ReturnType<typeof fakeAccount>,
  tables: readonly Table[] = [gameEventsV1],
  versions?: VersionManifest,
  extra: Partial<Parameters<typeof sync>[0]> = {},
) {
  return sync({ ...base, fetch: account.fetch, tables, ...(versions === undefined ? {} : { versions }), ...extra });
}

describe("sync", () => {
  it("creates the stream, a basin_catalog sink and the pipeline, and returns the manifest", async () => {
    const account = fakeAccount();
    const { versions, actions } = await run(account);
    const entry = versions.tables.gameEvents;
    expect(entry?.namespace).toBe("analytics");
    expect(entry?.versions).toHaveLength(1);
    const [v1] = entry?.versions ?? [];
    expect(v1?.tableName).toMatch(/^game_events__[0-9a-f]{8}$/);
    expect(v1?.streamName).toMatch(/^shop_prod_analytics_game_events__[0-9a-f]{8}_stream$/);
    expect(v1?.endpoint).toBe(`https://${v1?.streamId}.ingest.cloudflare.com`);
    expect(actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "mint-version",
    ]);
    const sink = account.requests.find((request) => request.url.endsWith("/sinks") && request.method === "POST")
      ?.body as { type: string; config: Record<string, unknown> };
    expect(sink.type).toBe("basin_catalog");
    expect(sink.config.table_name).toBe(v1?.tableName);
    expect(sink.config).not.toHaveProperty("partitioning");
    expect(sink.config).not.toHaveProperty("partition_spec");
    expect(sink.config).not.toHaveProperty("sort_order");
    const pipeline = account.requests.find((request) => request.url.endsWith("/pipelines") && request.method === "POST")
      ?.body as { sql: string };
    expect(pipeline.sql).toBe(
      `INSERT INTO ${v1?.streamName?.replace(/_stream$/, "_sink")} SELECT * FROM ${v1?.streamName}`,
    );
  });

  it("is idempotent: against an unchanged schema it creates nothing and changes nothing", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const before = account.writes().length;
    const second = await run(account, [gameEventsV1], first.versions);
    expect(second.actions).toEqual([]);
    expect(second.versions).toEqual(first.versions);
    expect(account.writes().length).toBe(before);
  });

  it("finishes a run cut short: resources found by name are adopted, not created twice", async () => {
    const account = fakeAccount();
    await run(account);
    const again = await run(account);
    expect(again.actions.map((action) => action.action)).toEqual(["mint-version"]);
    expect(account.streams.size).toBe(1);
    expect(account.sinks.size).toBe(1);
    expect(account.pipelines.size).toBe(1);
  });

  it("mints a new stream, pipeline, sink and hashed table on a schema change, and retires the old write path while its table stays readable", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const second = await run(account, [gameEvents], first.versions);
    const [v1, v2] = second.versions.tables.gameEvents?.versions ?? [];
    expect(second.versions.tables.gameEvents?.versions).toHaveLength(2);
    expect(v2?.tableName).not.toBe(v1?.tableName);
    expect(v2?.fields.map((field) => field.name)).toContain("mode");
    expect(v1).toMatchObject({
      tableName: first.versions.tables.gameEvents?.versions[0]?.tableName,
      streamId: null,
      sinkId: null,
      pipelineId: null,
      endpoint: null,
    });
    expect(second.actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "mint-version",
      "retire-pipeline",
      "retire-sink",
      "retire-stream",
    ]);
    expect(account.streams.size).toBe(1);
    expect(account.sinks.size).toBe(1);
    expect(account.pipelines.size).toBe(1);
  });

  it("keeps the superseded write path with retire: false, and retires it on the next run", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const kept = await run(account, [gameEvents], first.versions, { retire: false });
    expect(account.streams.size).toBe(2);
    expect(kept.versions.tables.gameEvents?.versions[0]?.streamId).not.toBeNull();
    const later = await run(account, [gameEvents], kept.versions);
    expect(later.actions.map((action) => action.action)).toEqual(["retire-pipeline", "retire-sink", "retire-stream"]);
    expect(account.streams.size).toBe(1);
  });

  it("finishes a retire cut short: the next run, handed the old manifest, deletes what is left and skips what is gone", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    let fail = true;
    const flaky: typeof account.fetch = async (input, init) => {
      if (fail && init?.method === "DELETE" && /\/sinks\//.test(input)) {
        fail = false;
        throw new TypeError("fetch failed");
      }
      return account.fetch(input, init);
    };
    await expect(run(account, [gameEvents], first.versions, { fetch: flaky })).rejects.toMatchObject({
      kind: "network",
    });
    expect(account.pipelines.size).toBe(1);
    expect(account.sinks.size).toBe(2);
    const resumed = await run(account, [gameEvents], first.versions);
    expect(resumed.actions.map((action) => action.action)).toEqual([
      "mint-version",
      "retire-pipeline",
      "retire-sink",
      "retire-stream",
    ]);
    expect(account.streams.size).toBe(1);
    expect(account.sinks.size).toBe(1);
    expect(account.pipelines.size).toBe(1);
    expect(resumed.versions.tables.gameEvents?.versions[0]).toMatchObject({ pipelineId: null, sinkId: null });
  });

  it("refuses to create a sink over a table that already exists, which no sink can write to", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    account.sinks.clear();
    const error = await run(account, [gameEventsV1], {
      ...first.versions,
      tables: {
        gameEvents: {
          namespace: "analytics",
          versions: (first.versions.tables.gameEvents?.versions ?? []).map((version) => ({ ...version, sinkId: null })),
        },
      },
    }).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect((error as BasinError).kind).toBe("refused");
    expect((error as BasinError).message).toMatch(/exists but its sink is gone/);
    expect(
      account.writes().filter((request) => request.method === "POST" && request.url.endsWith("/sinks")),
    ).toHaveLength(1);
  });

  it("drops a superseded version whose table never received a row, so no read names a table that is not there", async () => {
    const account = fakeAccount();
    const first = await run(account);
    const second = await run(account, [gameEvents], first.versions);
    expect(second.versions.tables.gameEvents?.versions).toHaveLength(1);
    expect(second.actions.map((action) => action.action)).toContain("drop-empty-version");
  });

  it("moves a reverted schema's version, still live under retire: false, to newest instead of listing it twice", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const changed = await run(account, [gameEvents], first.versions, { retire: false });
    account.land();
    const before = account.writes().length;
    const reverted = await run(account, [gameEventsV1], changed.versions, { retire: false });
    const [original] = first.versions.tables.gameEvents?.versions ?? [];
    const [, newer] = changed.versions.tables.gameEvents?.versions ?? [];
    expect(reverted.versions.tables.gameEvents?.versions).toEqual([newer, original]);
    expect(reverted.actions).toEqual([{ table: "gameEvents", action: "restore-version", name: original?.tableName }]);
    expect(account.writes().length).toBe(before);

    const retired = await run(account, [gameEventsV1], reverted.versions);
    expect(
      retired.versions.tables.gameEvents?.versions.map((version) => [version.tableName, version.streamId]),
    ).toEqual([
      [newer?.tableName, null],
      [original?.tableName, original?.streamId],
    ]);
    expect(retired.actions.map((action) => action.action)).toEqual(["retire-pipeline", "retire-sink", "retire-stream"]);
  });

  it("refuses a reverted schema whose version was retired with rows, since no sink can write its table again, and creates no stream first", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const changed = await run(account, [gameEvents], first.versions);
    account.land();
    const streams = account.streams.size;
    const error = await run(account, [gameEventsV1], changed.versions).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect((error as BasinError).message).toMatch(/exists but its sink is gone/);
    expect(account.streams.size).toBe(streams);
  });

  it("mints a reverted schema afresh when its version was dropped for never receiving a row", async () => {
    const account = fakeAccount();
    const first = await run(account);
    const changed = await run(account, [gameEvents], first.versions);
    account.land();
    const reverted = await run(account, [gameEventsV1], changed.versions);
    const tables = reverted.versions.tables.gameEvents?.versions.map((version) => version.tableName);
    expect(tables).toEqual([
      changed.versions.tables.gameEvents?.versions[0]?.tableName,
      first.versions.tables.gameEvents?.versions[0]?.tableName,
    ]);
    expect(reverted.actions.map((action) => action.action)).toContain("mint-version");
  });

  it("hashes the whole union: a field added to one variant mints one new version", async () => {
    const account = fakeAccount();
    const first = await run(account, [interactions]);
    account.land();
    const [pageView, click, download] = interactions.schema.options;
    const widened = defineTable({
      name: "interactions",
      namespace: "analytics",
      schema: z.discriminatedUnion("eventType", [
        pageView,
        click.extend({ label: z.string().nullable().describe("The element's label.") }),
        download,
      ]),
      timeField: "occurredAt",
    });
    const second = await run(account, [widened], first.versions);
    expect(second.versions.tables.interactions?.versions).toHaveLength(2);
    expect(second.actions.filter((action) => action.action === "mint-version")).toHaveLength(1);
  });

  describe("maintenance", () => {
    const maintained = (maintenance: TableMaintenance) =>
      defineTable({ name: "gameEvents", namespace: "analytics", schema: V1, timeField: "occurredAt", maintenance });

    it("waits for the table, then applies it, and a re-sync changes nothing", async () => {
      const account = fakeAccount();
      const table = maintained({ compaction: { targetSizeMb: 128 } });
      const first = await run(account, [table]);
      expect(first.actions.at(-1)?.action).toBe("maintenance-waits-for-table");
      account.land();
      const second = await run(account, [table], first.versions);
      expect(second.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
      const third = await run(account, [table], second.versions);
      expect(third.actions).toEqual([]);
    });

    it("updates settings without minting a version when only maintenance changes", async () => {
      const account = fakeAccount();
      const first = await run(account, [maintained({ compaction: { targetSizeMb: 128 } })]);
      account.land();
      const second = await run(account, [maintained({ compaction: { targetSizeMb: 256 } })], first.versions);
      expect(second.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
      expect(second.versions).toEqual(first.versions);
    });

    it("refuses table snapshot expiration while the catalog's is off, naming what to do", async () => {
      const account = fakeAccount();
      const table = maintained({ snapshotExpiration: { maxSnapshotAge: "7d", minSnapshotsToKeep: 5 } });
      const first = await run(account, [table]);
      account.land();
      await expect(run(account, [table], first.versions)).rejects.toThrow(/Enable it on analytics-bucket/);
      account.catalogExpiry = true;
      expect((await run(account, [table], first.versions)).actions.map((action) => action.action)).toEqual([
        "set-maintenance",
      ]);
    });
  });

  it("refuses a table whose partition spec was changed, which Basin SQL can no longer read", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const { loadTableTwoSpecs } = await import("../testing/probe");
    account.on({
      method: "GET",
      url: /\/namespaces\/analytics\/tables\/game_events__/,
      reply: { json: loadTableTwoSpecs },
    });
    const error = await run(account, [gameEventsV1], first.versions).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect((error as BasinError).message).toContain("2 partition specs");
  });

  it("refuses a table moving namespace, and a prefix Pipelines cannot carry", async () => {
    const account = fakeAccount();
    const first = await run(account);
    const moved = defineTable({ name: "gameEvents", namespace: "games", schema: V1, timeField: "occurredAt" });
    await expect(run(account, [moved], first.versions)).rejects.toMatchObject({ kind: "refused" });
    expect(() => resourceNames("Shop-Prod", gameEventsV1, "a".repeat(64))).toThrow(BasinError);
  });
});

const PageDay = z
  .object({
    tenantId: z.string().describe("The site."),
    page: z.string().describe("The path."),
    day: z.date().describe("The UTC day."),
    views: z.int().describe("Views that day."),
  })
  .describe("One page's views on one day.");
const pageViewsDaily = defineTable({
  name: "pageViewsDaily",
  namespace: "analytics",
  schema: PageDay,
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

describe("sync, for a derived table", () => {
  it("creates the table through Basin Catalog, partitioned day(<time column>), with no stream, sink or pipeline", async () => {
    const account = fakeAccount();
    const { versions, actions } = await run(account, [pageViewsDaily]);
    const [version] = versions.tables.pageViewsDaily?.versions ?? [];
    expect(version?.tableName).toMatch(/^page_views_daily__[0-9a-f]{8}$/);
    expect(version).toMatchObject({ streamName: null, streamId: null, endpoint: null, sinkId: null, pipelineId: null });
    expect(actions.map((action) => action.action)).toEqual(["create-table", "mint-version"]);
    expect(account.streams.size + account.sinks.size + account.pipelines.size).toBe(0);
    expect(account.namespaces.has("analytics")).toBe(true);
    const created = account.created.get(`analytics.${version?.tableName}`) as {
      "partition-specs": { fields: { transform: string; "source-id": number }[] }[];
      schemas: { fields: { id: number; name: string }[] }[];
    };
    const [field] = created["partition-specs"][0]?.fields ?? [];
    expect(field?.transform).toBe("day");
    expect(created.schemas[0]?.fields.find((column) => column.id === field?.["source-id"])?.name).toBe("day");
  });

  it("is versioned like any other table: unchanged does nothing, a schema change mints a hashed table and keeps the old", async () => {
    const account = fakeAccount();
    const first = await run(account, [pageViewsDaily]);
    const before = account.writes().length;
    const again = await run(account, [pageViewsDaily], first.versions);
    expect(again.actions).toEqual([]);
    expect(account.writes().length).toBe(before);

    const wider = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: PageDay.extend({ sessions: z.int().nullable().describe("Distinct visits that day.") }),
      timeField: "day",
      tenantField: "tenantId",
      derived: true,
    });
    const second = await run(account, [wider], first.versions);
    expect(second.actions.map((action) => action.action)).toEqual(["create-table", "mint-version"]);
    const tables = second.versions.tables.pageViewsDaily?.versions.map((version) => version.tableName) ?? [];
    expect(tables).toHaveLength(2);
    expect(tables[0]).toBe(first.versions.tables.pageViewsDaily?.versions[0]?.tableName);
    expect(tables[1]).not.toBe(tables[0]);
  });

  it("creates the table again when a run was cut short after the manifest but before the catalog", async () => {
    const account = fakeAccount();
    const first = await run(account, [pageViewsDaily]);
    const key = `analytics.${first.versions.tables.pageViewsDaily?.versions[0]?.tableName}`;
    account.tables.delete(key);
    account.created.delete(key);
    const again = await run(account, [pageViewsDaily], first.versions);
    expect(again.actions.map((action) => action.action)).toEqual(["create-table"]);
    expect(again.versions).toEqual(first.versions);
  });

  it("retires a stream table's write path when the table turns derived, and keeps its table", async () => {
    const account = fakeAccount();
    const stream = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: PageDay,
      timeField: "day",
      tenantField: "tenantId",
    });
    const first = await run(account, [stream]);
    account.land();
    const second = await run(account, [pageViewsDaily], first.versions);
    expect(second.actions.map((action) => action.action)).toEqual([
      "create-table",
      "mint-version",
      "retire-pipeline",
      "retire-sink",
      "retire-stream",
    ]);
    expect(second.versions.tables.pageViewsDaily?.versions.map((version) => version.streamId)).toEqual([null, null]);
  });

  it("moves a reverted schema's version to newest instead of listing it twice, and keeps its table", async () => {
    const account = fakeAccount();
    const first = await run(account, [pageViewsDaily]);
    const narrower = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: PageDay.omit({ views: true }),
      timeField: "day",
      tenantField: "tenantId",
      derived: true,
    });
    const changed = await run(account, [narrower], first.versions);
    const before = account.writes().length;
    const reverted = await run(account, [pageViewsDaily], changed.versions);
    const [original] = first.versions.tables.pageViewsDaily?.versions ?? [];
    const [, newer] = changed.versions.tables.pageViewsDaily?.versions ?? [];
    expect(reverted.versions.tables.pageViewsDaily?.versions).toEqual([newer, original]);
    expect(reverted.actions).toEqual([
      { table: "pageViewsDaily", action: "restore-version", name: original?.tableName },
    ]);
    expect(account.writes().length).toBe(before);
    const again = await run(account, [pageViewsDaily], reverted.versions);
    expect(again.actions).toEqual([]);
  });

  it("refuses a derived table whose partition spec is not day(<time column>)", async () => {
    const account = fakeAccount();
    const first = await run(account, [pageViewsDaily]);
    const { loadTableSinkCreated } = await import("../testing/probe");
    account.on({
      method: "GET",
      url: /\/namespaces\/analytics\/tables\/page_views_daily__/,
      reply: { json: loadTableSinkCreated },
    });
    await expect(run(account, [pageViewsDaily], first.versions)).rejects.toThrow(/is not partitioned day\(day\)/);
  });
});

describe("maintenanceMatches", () => {
  it("compares only what the table declares", () => {
    const desired = maintenanceConfig({ compaction: { targetSizeMb: 64 } });
    expect(
      maintenanceMatches({ interval: "1h", compaction: { state: "enabled", target_size_mb: "64" } }, desired),
    ).toBe(true);
    expect(maintenanceMatches({ interval: "1h" }, desired)).toBe(false);
    expect(maintenanceMatches({ compaction: { state: "enabled", target_size_mb: "128" } }, desired)).toBe(false);
  });
});
