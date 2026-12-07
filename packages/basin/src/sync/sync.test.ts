// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import type { Catalog } from "../catalog/client";
import { BasinError } from "../error";
import { createPipelinesClient } from "../pipelines/client";
import { defineTable, type Table, type TableMaintenance } from "../table/define";
import { GameEvent, gameEvents, Interaction, interactions, sessions } from "../testing/exampleTables";
import { fakeAccount } from "../testing/fakeAccount";
import { ACCOUNT, BUCKET } from "../testing/probe";
import type { VersionManifest } from "../versions/manifest";
import { catalogMaintenanceProblem, maintenanceConfig, maintenanceMatches, resourceNames, sync } from "./sync";

const base = {
  accountId: ACCOUNT,
  bucket: BUCKET,
  token: "edit-token",
  prefix: "shop_prod",
  now: () => new Date("2026-12-02T00:00:00.000Z"),
};
const V1 = GameEvent.omit({ mode: true });
const gameEventsV1 = defineTable({
  name: "gameEvents",
  namespace: "analytics",
  schema: V1,
  timeField: "occurredAt",
  stream: "fixed",
});
const gameEventsV2 = defineTable({
  name: "gameEvents",
  namespace: "analytics",
  schema: GameEvent,
  timeField: "occurredAt",
  stream: "fixed",
});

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
    const second = await run(account, [gameEventsV2], first.versions);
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
    const kept = await run(account, [gameEventsV2], first.versions, { retire: false });
    expect(account.streams.size).toBe(2);
    expect(kept.versions.tables.gameEvents?.versions[0]?.streamId).not.toBeNull();
    const later = await run(account, [gameEventsV2], kept.versions);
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
    await expect(run(account, [gameEventsV2], first.versions, { fetch: flaky })).rejects.toMatchObject({
      kind: "network",
    });
    expect(account.pipelines.size).toBe(1);
    expect(account.sinks.size).toBe(2);
    const resumed = await run(account, [gameEventsV2], first.versions);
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
    const second = await run(account, [gameEventsV2], first.versions);
    expect(second.versions.tables.gameEvents?.versions).toHaveLength(1);
    expect(second.actions.map((action) => action.action)).toContain("drop-empty-version");
  });

  it("moves a reverted schema's version, still live under retire: false, to newest instead of listing it twice", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const changed = await run(account, [gameEventsV2], first.versions, { retire: false });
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
    const changed = await run(account, [gameEventsV2], first.versions);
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
    const changed = await run(account, [gameEventsV2], first.versions);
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

    const catalogReads = (account: ReturnType<typeof fakeAccount>) =>
      account.requests.filter((request) => request.method === "GET" && request.url.endsWith(`/r2-catalog/${BUCKET}`));

    it("refuses table snapshot expiration while the catalog's is off, before it creates anything", async () => {
      const account = fakeAccount();
      const table = maintained({ snapshotExpiration: { maxSnapshotAge: "7d", minSnapshotsToKeep: 5 } });
      const error = await run(account, [table]).catch((thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(BasinError);
      expect(error).toMatchObject({ kind: "refused" });
      expect((error as BasinError).message).toContain("gameEvents sets snapshot expiration");
      expect(account.writes()).toEqual([]);
      account.catalogExpiry = true;
      const first = await run(account, [table]);
      expect(first.actions.at(-1)?.action).toBe("maintenance-waits-for-table");
      account.land();
      expect((await run(account, [table], first.versions)).actions.map((action) => action.action)).toEqual([
        "set-maintenance",
      ]);
    });

    it("refuses compaction or expiration while the catalog holds no maintenance credential, before it creates anything", async () => {
      for (const maintenance of [
        { compaction: { targetSizeMb: 128 } },
        { snapshotExpiration: { maxSnapshotAge: "7d", minSnapshotsToKeep: 1 } },
      ] satisfies TableMaintenance[]) {
        const account = fakeAccount();
        account.catalogExpiry = true;
        account.credentialStatus = undefined;
        const error = await run(account, [maintained(maintenance)]).catch((thrown: unknown) => thrown);
        expect(error).toMatchObject({ kind: "refused" });
        expect((error as BasinError).message).toContain("no maintenance credential");
        expect(account.writes()).toEqual([]);
      }
    });

    it("refuses a derived table's maintenance before it creates the table", async () => {
      const account = fakeAccount();
      account.credentialStatus = "absent";
      const table = { ...pageViewsDaily, maintenance: { compaction: { targetSizeMb: 64 } } };
      await expect(run(account, [table])).rejects.toMatchObject({ kind: "refused" });
      expect(account.writes()).toEqual([]);
    });

    it("reads the catalog once for every maintained table, and not at all when none sets either", async () => {
      const account = fakeAccount();
      account.catalogExpiry = true;
      const other = defineTable({
        name: "clicks",
        namespace: "analytics",
        schema: V1,
        timeField: "occurredAt",
        maintenance: { snapshotExpiration: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } },
      });
      await run(account, [maintained({ compaction: { targetSizeMb: 128 } }), other]);
      expect(catalogReads(account)).toHaveLength(1);

      const bare = fakeAccount();
      await run(bare, [gameEventsV1]);
      expect(catalogReads(bare)).toHaveLength(0);
    });

    it("does not check the catalog for a table that only turns snapshot expiration off", async () => {
      const account = fakeAccount();
      account.credentialStatus = undefined;
      const result = await run(account, [maintained({ snapshotExpiration: false })]);
      expect(result.actions.map((action) => action.action)).toContain("mint-version");
      expect(catalogReads(account)).toHaveLength(0);
    });

    it("turns snapshot expiration off on a table that keeps its snapshots, with the catalog's on or off", async () => {
      const account = fakeAccount();
      const table = maintained({ snapshotExpiration: false });
      const first = await run(account, [table]);
      account.land();
      const second = await run(account, [table], first.versions);
      expect(second.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
      const [key] = [...account.maintenance.keys()];
      expect(account.maintenance.get(key as string)).toEqual({ snapshot_expiration: { state: "disabled" } });
      expect((await run(account, [table], second.versions)).actions).toEqual([]);
    });

    it("applies a table's maintenance to every version it holds, a superseded one included", async () => {
      const account = fakeAccount();
      account.catalogExpiry = true;
      const maintenance = { snapshotExpiration: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } };
      const first = await run(account, [gameEventsV1]);
      account.land();
      const v2 = { ...gameEventsV2, maintenance };
      const second = await run(account, [v2], first.versions);
      account.land();
      const third = await run(account, [v2], second.versions);
      const names = (third.versions.tables.gameEvents?.versions ?? []).map((version) => version.tableName);
      expect(names).toHaveLength(2);
      expect(
        [...second.actions, ...third.actions]
          .filter((action) => action.action === "set-maintenance")
          .map((action) => action.name)
          .sort(),
      ).toEqual([...names].sort());
      for (const name of names) {
        expect(account.maintenance.get(`analytics.${name}`)?.snapshot_expiration).toEqual({
          state: "enabled",
          max_snapshot_age: "1d",
          min_snapshots_to_keep: 1,
        });
      }
      expect((await run(account, [v2], third.versions)).actions).toEqual([]);
    });

    it("turns a table's expiration off once its definition opts out", async () => {
      const account = fakeAccount();
      account.catalogExpiry = true;
      const expiring = maintained({ snapshotExpiration: { maxSnapshotAge: "7d", minSnapshotsToKeep: 1 } });
      const first = await run(account, [expiring]);
      account.land();
      const second = await run(account, [expiring], first.versions);
      const third = await run(account, [maintained({ snapshotExpiration: false })], second.versions);
      expect(third.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
      const [key] = [...account.maintenance.keys()];
      expect(account.maintenance.get(key as string)?.snapshot_expiration).toEqual({ state: "disabled" });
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

describe("catalogMaintenanceProblem", () => {
  const table = (name: string, maintenance: TableMaintenance) =>
    defineTable({ name, namespace: "analytics", schema: V1, timeField: "occurredAt", maintenance });
  const expiring = { snapshotExpiration: { maxSnapshotAge: "7d", minSnapshotsToKeep: 1 } };
  const compacting = { compaction: { targetSizeMb: 128 } };
  const where = { accountId: ACCOUNT, bucket: BUCKET };
  const catalog = (credential: string | undefined, expiry: "enabled" | "disabled"): Catalog => ({
    id: "c",
    bucket: BUCKET,
    status: "active",
    maintenance_config: { snapshot_expiration: { state: expiry } },
    ...(credential === undefined ? {} : { credential_status: credential }),
  });

  it("answers nothing when the catalog holds a credential and has expiration on", () => {
    expect(
      catalogMaintenanceProblem([table("a", expiring), table("b", compacting)], catalog("present", "enabled"), where),
    ).toBeUndefined();
  });

  it("answers nothing for compaction alone with the credential stored and expiration off", () => {
    expect(catalogMaintenanceProblem([table("a", compacting)], catalog("present", "disabled"), where)).toBeUndefined();
  });

  it("names every table a missing credential stops, and every one that needs catalog expiration", () => {
    const problem = catalogMaintenanceProblem(
      [table("a", expiring), table("b", compacting), table("c", { snapshotExpiration: false }), table("d", expiring)],
      catalog(undefined, "disabled"),
      where,
    );
    expect(problem).toContain("a, b and d need it for compaction and snapshot expiration");
    expect(problem).toContain("a and d set snapshot expiration, which needs it on for the whole catalog first");
    expect(problem).not.toMatch(/\bc\b/);
  });

  it("names both fix calls and their endpoints, and says the credential must not expire", () => {
    const problem = catalogMaintenanceProblem([table("a", compacting)], catalog("absent", "enabled"), where) ?? "";
    expect(problem).toContain(`storeCredential() (POST /accounts/${ACCOUNT}/r2-catalog/${BUCKET}/credential)`);
    expect(problem).toContain(
      `setCatalogMaintenance() (POST /accounts/${ACCOUNT}/r2-catalog/${BUCKET}/maintenance-configs)`,
    );
    expect(problem).toContain("an API token that does not expire");
    expect(problem).toContain("a needs it");
  });

  it("asks only for catalog expiration when the credential is stored", () => {
    const problem = catalogMaintenanceProblem([table("a", expiring)], catalog("present", "disabled"), where) ?? "";
    expect(problem).toContain("a sets snapshot expiration");
    expect(problem).not.toContain("no maintenance credential");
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

  it("matches an opt-out on the state alone, whatever age and count the table last held", () => {
    const desired = maintenanceConfig({ snapshotExpiration: false });
    expect(desired).toEqual({ snapshot_expiration: { state: "disabled" } });
    expect(
      maintenanceMatches(
        { snapshot_expiration: { state: "disabled", max_snapshot_age: "7d", min_snapshots_to_keep: 1 } },
        desired,
      ),
    ).toBe(true);
    expect(
      maintenanceMatches(
        { snapshot_expiration: { state: "enabled", max_snapshot_age: "7d", min_snapshots_to_keep: 1 } },
        desired,
      ),
    ).toBe(false);
    expect(maintenanceMatches({ interval: "1h" }, desired)).toBe(false);
  });
});

const StableV1 = GameEvent.omit({ mode: true });
const stableV1 = defineTable({ name: "gameEvents", namespace: "analytics", schema: StableV1, timeField: "occurredAt" });
const stableV2 = gameEvents;
const interactionsOptions = {
  name: "interactions",
  namespace: "analytics",
  schema: Interaction,
  timeField: "occurredAt",
  tenantField: "tenantId",
} as const;

/** A clock the cutover's waits advance, so a timeout runs in no time. */
function clock() {
  let at = Date.parse("2026-12-02T00:00:00.000Z");
  return {
    now: () => new Date(at),
    sleep: async (ms: number) => {
      at += ms;
    },
    elapsed: () => at - Date.parse("2026-12-02T00:00:00.000Z"),
  };
}

function posted(account: ReturnType<typeof fakeAccount>, suffix: string) {
  return account.requests
    .filter((request) => request.method === "POST" && request.url.endsWith(suffix))
    .map((request) => request.body as Record<string, unknown>);
}

describe("sync, for a stable-stream table", () => {
  it("creates one schema-less stream, named without a hash, and a pipeline whose SQL it generates", async () => {
    const account = fakeAccount();
    const { versions, actions } = await run(account, [stableV1]);
    const [v1] = versions.tables.gameEvents?.versions ?? [];
    expect(v1).toMatchObject({
      stream: "stable",
      streamName: "shop_prod_analytics_game_events_stream",
      cutoverAt: null,
    });
    expect(actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "send-marker",
      "mint-version",
    ]);
    const [stream] = posted(account, "/streams");
    expect(stream).not.toHaveProperty("schema");
    const [pipeline] = posted(account, "/pipelines");
    expect(pipeline?.sql).toMatch(
      /^INSERT INTO shop_prod_analytics_game_events__[0-9a-f]{8}_sink SELECT .* FROM shop_prod_analytics_game_events_stream WHERE /,
    );
    expect(pipeline?.sql).toContain("TRY_CAST(value->>'occurred_at' AS TIMESTAMP) AS occurred_at");
  });

  it("sends one marker row through the stream of a new version, so its sink commits and the table exists, without waiting for it", async () => {
    const account = fakeAccount();
    const time = clock();
    const { versions, actions } = await run(account, [stableV1], undefined, time);
    const [v1] = versions.tables.gameEvents?.versions ?? [];
    expect(actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "send-marker",
      "mint-version",
    ]);
    expect(actions.find((action) => action.action === "send-marker")?.name).toBe(v1?.tableName);
    const markers = posted(account, ".ingest.cloudflare.com");
    expect(markers).toEqual([[{ value: { __basin_marker: expect.stringMatching(/^game_events__[0-9a-f]{8}:/) } }]]);
    expect(account.requests.filter((request) => request.url.includes("basin-sql"))).toEqual([]);
    expect(time.elapsed()).toBe(0);
  });

  it("fails the sync with the ingest status when the marker of a new version cannot be sent", async () => {
    const account = fakeAccount();
    account.on({ method: "POST", url: /\.ingest\.cloudflare\.com$/, reply: { status: 503, json: {} } });
    const error = await run(account, [stableV1]).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect(error).toMatchObject({ kind: "edge", status: 503 });
    expect((error as BasinError).message).toMatch(/marker row could not be sent: ingest answered HTTP 503/);
  });

  it("sends no marker when a sync mints nothing", async () => {
    const account = fakeAccount();
    const first = await run(account, [stableV1]);
    const before = posted(account, ".ingest.cloudflare.com").length;
    const again = await run(account, [stableV1], first.versions);
    expect(again.actions).toEqual([]);
    expect(posted(account, ".ingest.cloudflare.com")).toHaveLength(before);
  });

  it("sends no marker when it finishes the write path of a version the manifest holds, with no table yet", async () => {
    const account = fakeAccount();
    const first = await run(account, [stableV1]);
    account.sinks.clear();
    const before = posted(account, ".ingest.cloudflare.com").length;
    const resumed = await run(account, [stableV1], {
      ...first.versions,
      tables: {
        gameEvents: {
          namespace: "analytics",
          versions: (first.versions.tables.gameEvents?.versions ?? []).map((version) => ({ ...version, sinkId: null })),
        },
      },
    });
    expect(resumed.actions.map((action) => action.action)).toEqual(["create-sink"]);
    expect(posted(account, ".ingest.cloudflare.com")).toHaveLength(before);
    expect(resumed.versions.tables.gameEvents?.versions[0]?.sinkId).not.toBeNull();
  });

  it("keeps the stream id across a schema change, adding a pipeline and sink, and retires the old pair once the marker has landed in both", async () => {
    const account = fakeAccount();
    const time = clock();
    const first = await run(account, [stableV1], undefined, time);
    account.land();
    account.pipelineCreatedAt = "2026-12-02T01:00:00.000Z";
    const second = await run(account, [stableV2], first.versions, time);
    const [v1, v2] = second.versions.tables.gameEvents?.versions ?? [];
    expect(v2?.streamId).toBe(first.versions.tables.gameEvents?.versions[0]?.streamId);
    expect(v2).toMatchObject({ stream: "stable", cutoverAt: "2026-12-02T01:00:00.000Z" });
    expect(v1).toMatchObject({ streamId: null, sinkId: null, pipelineId: null });
    expect(account.streams.size).toBe(1);
    expect(account.sinks.size).toBe(1);
    expect(account.pipelines.size).toBe(1);
    expect(second.actions.map((action) => action.action)).toEqual([
      "create-sink",
      "create-pipeline",
      "cutover",
      "mint-version",
      "retire-pipeline",
      "retire-sink",
    ]);
    const [, marker, extra] = posted(account, ".ingest.cloudflare.com");
    expect(extra).toBeUndefined();
    expect(marker).toEqual([{ value: { __basin_marker: expect.stringMatching(/^game_events__[0-9a-f]{8}:/) } }]);
    const looked = account.requests
      .filter((request) => request.url.includes("basin-sql"))
      .map((request) => (request.body as { query: string }).query);
    expect(looked.some((query) => query.includes(`"${v1?.tableName}"`))).toBe(true);
    expect(looked.some((query) => query.includes(`"${v2?.tableName}"`))).toBe(true);
  });

  it("completes the cutover on a quiet table: the marker alone proves both pipelines", async () => {
    const account = fakeAccount();
    const time = clock();
    const first = await run(account, [stableV1], undefined, time);
    const second = await run(account, [stableV2], first.versions, time);
    const [v1] = second.versions.tables.gameEvents?.versions ?? [];
    expect(second.versions.tables.gameEvents?.versions).toHaveLength(2);
    expect(account.tables.has(`analytics.${v1?.tableName}`)).toBe(true);
    expect(time.elapsed()).toBe(0);
  });

  it("fails after the timeout when the marker never lands, naming the pipeline and its status, and keeps both pipelines", async () => {
    const account = fakeAccount();
    const time = clock();
    const first = await run(account, [stableV1], undefined, time);
    account.land();
    const v2Table = (await run(fakeAccount(), [stableV2])).versions.tables.gameEvents?.versions[0]?.tableName;
    account.stalled.add(`analytics.${v2Table}`);
    const error = await run(account, [stableV2], first.versions, { ...time, cutoverTimeoutMs: 60_000 }).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(BasinError);
    expect((error as BasinError).message).toMatch(
      new RegExp(
        `the cutover marker did not land in ${v2Table} within 60 seconds\\. Pipeline shop_prod_analytics_game_events__[0-9a-f]{8}_pipeline \\(running\\)\\. Both pipelines are kept running`,
      ),
    );
    expect(time.elapsed()).toBe(60_000);
    expect(account.pipelines.size).toBe(2);
    expect(account.sinks.size).toBe(2);

    account.stalled.clear();
    const resumed = await run(account, [stableV2], first.versions, time);
    expect(resumed.versions.tables.gameEvents?.versions).toHaveLength(2);
    expect(account.pipelines.size).toBe(1);
  });

  it("keeps the old pipeline and sink with retire: false, after the cutover, and never retires the stream", async () => {
    const account = fakeAccount();
    const time = clock();
    const first = await run(account, [stableV1], undefined, time);
    const kept = await run(account, [stableV2], first.versions, { ...time, retire: false });
    expect(account.pipelines.size).toBe(2);
    expect(kept.actions.map((action) => action.action)).toContain("cutover");
    const later = await run(account, [stableV2], kept.versions, time);
    expect(later.actions.map((action) => action.action)).toEqual(["retire-pipeline", "retire-sink"]);
    expect(account.streams.size).toBe(1);
  });

  it("refuses a version that adds a required field, naming it, before it creates anything", async () => {
    const account = fakeAccount();
    const first = await run(account, [stableV1]);
    const before = account.writes().length;
    const stricter = defineTable({
      name: "gameEvents",
      namespace: "analytics",
      schema: StableV1.extend({ region: z.string().describe("The region.") }),
      timeField: "occurredAt",
    });
    await expect(run(account, [stricter], first.versions)).rejects.toThrow(
      /gameEvents: this version adds the required field region\./,
    );
    expect(account.writes().length).toBe(before);
  });

  it("refuses a version that makes a field required, naming it", async () => {
    const account = fakeAccount();
    const first = await run(account, [stableV2]);
    const stricter = defineTable({
      name: "gameEvents",
      namespace: "analytics",
      schema: GameEvent.extend({ mode: z.string().describe("The mode.") }),
      timeField: "occurredAt",
    });
    await expect(run(account, [stricter], first.versions)).rejects.toThrow(/makes the field mode required/);
  });

  it("refuses a reverted schema, since reads split each version on its cutover", async () => {
    const account = fakeAccount();
    const time = clock();
    const first = await run(account, [stableV1], undefined, time);
    const changed = await run(account, [stableV2], first.versions, { ...time, retire: false });
    await expect(run(account, [stableV1], changed.versions, time)).rejects.toThrow(
      /matches an earlier version.*Change the schema to mint a new version/,
    );
  });

  it("leaves an existing structured-stream version alone until its schema changes", async () => {
    const account = fakeAccount();
    const fixed = await run(account, [gameEventsV1]);
    const again = await run(account, [stableV1], fixed.versions);
    expect(again.actions).toEqual([]);
    expect(again.versions).toEqual(fixed.versions);
  });

  it("moves an existing structured-stream table onto a stable stream at its next schema change", async () => {
    const account = fakeAccount();
    const time = clock();
    const fixed = await run(account, [gameEventsV1], undefined, time);
    account.land();
    const moved = await run(account, [stableV2], fixed.versions, time);
    const [v1, v2] = moved.versions.tables.gameEvents?.versions ?? [];
    expect(v2).toMatchObject({
      stream: "stable",
      streamName: "shop_prod_analytics_game_events_stream",
      cutoverAt: null,
    });
    expect(v2?.streamId).not.toBe(fixed.versions.tables.gameEvents?.versions[0]?.streamId);
    expect(v1).toMatchObject({ streamId: null, pipelineId: null });
    expect(moved.actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "cutover",
      "mint-version",
      "retire-pipeline",
      "retire-sink",
      "retire-stream",
    ]);
    const looked = account.requests
      .filter((request) => request.url.includes("basin-sql"))
      .map((request) => (request.body as { query: string }).query);
    expect(looked).toHaveLength(1);
    expect(looked[0]).toContain(`"${v2?.tableName}"`);
  });

  it("keeps today's stream per version with stream: fixed", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1]);
    account.land();
    const second = await run(account, [gameEventsV2], first.versions);
    const [, v2] = second.versions.tables.gameEvents?.versions ?? [];
    expect(v2?.stream).toBeUndefined();
    expect(v2?.streamId).not.toBe(first.versions.tables.gameEvents?.versions[0]?.streamId);
    expect(posted(account, ".ingest.cloudflare.com")).toEqual([]);
    expect(second.actions.map((action) => action.action)).not.toContain("send-marker");
  });

  it("mints a version when a variant-only field is relaxed, regenerating the pipeline without that variant's guard", async () => {
    const account = fakeAccount();
    const time = clock();
    const first = await run(account, [interactions], undefined, time);
    account.land();
    const relaxed = defineTable({
      name: "interactions",
      namespace: "analytics",
      schema: z.discriminatedUnion("eventType", [
        Interaction.options[0],
        Interaction.options[1].extend({ element: z.string().nullable().describe("The element clicked.") }),
        Interaction.options[2],
      ]),
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    expect(relaxed.fields).toEqual(interactions.fields);
    const second = await run(account, [relaxed], first.versions, time);
    expect(second.actions.map((action) => action.action)).toContain("mint-version");
    const [v1, v2] = second.versions.tables.interactions?.versions ?? [];
    expect(v2?.tableName).not.toBe(v1?.tableName);
    expect(v2?.variants?.required.click).not.toContain("element");
    const sql = posted(account, "/pipelines").at(-1)?.sql;
    expect(sql).toContain("(value->>'event_type' <> 'click' OR value->>'page' IS NOT NULL)");
    expect(sql).not.toContain("value->>'element' IS NOT NULL");
  });

  it("leaves an existing structured-stream union version alone until its schema changes", async () => {
    const account = fakeAccount();
    const fixed = await run(account, [defineTable({ ...interactionsOptions, stream: "fixed" })]);
    const again = await run(account, [interactions], fixed.versions);
    expect(again.actions).toEqual([]);
    expect(again.versions).toEqual(fixed.versions);
  });

  it("generates the union guards per variant and records them on the version", async () => {
    const account = fakeAccount();
    const { versions } = await run(account, [interactions]);
    const [pipeline] = posted(account, "/pipelines");
    expect(pipeline?.sql).toContain("value->>'event_type' IS NOT NULL");
    expect(pipeline?.sql).toContain(
      "(value->>'event_type' <> 'click' OR (value->>'element' IS NOT NULL AND value->>'page' IS NOT NULL))",
    );
    expect(versions.tables.interactions?.versions[0]?.variants?.required.click).toContain("element");
  });
});

describe("sync, verifying the sink token", () => {
  const verify = (account: ReturnType<typeof fakeAccount>) =>
    account.requests.filter((request) => request.url.endsWith("/tokens/verify"));
  const invalid = {
    status: 401,
    json: { success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null },
  };
  const refuseEverywhere = (account: ReturnType<typeof fakeAccount>) =>
    account.on(
      { method: "GET", url: `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/tokens/verify`, reply: invalid },
      { method: "GET", url: "https://api.cloudflare.com/client/v4/user/tokens/verify", reply: invalid },
    );

  it("verifies the token the sinks get, once, before it creates anything", async () => {
    const account = fakeAccount();
    await run(account, [gameEventsV1, sessions], undefined, { catalogToken: "sink-token" });
    const checks = verify(account);
    expect(checks).toHaveLength(1);
    expect(checks[0]?.headers.authorization).toBe("Bearer sink-token");
    const first = account.requests.indexOf(checks[0] as (typeof account.requests)[number]);
    expect(account.requests.findIndex((request) => request.method !== "GET")).toBeGreaterThan(first);
  });

  it("refuses a token neither endpoint reports active, before any stream, pipeline or sink exists", async () => {
    for (const table of [gameEventsV1, sessions]) {
      const account = fakeAccount();
      refuseEverywhere(account);
      const error = await run(account, [table]).then(
        () => undefined,
        (thrown: unknown) => thrown,
      );
      expect(error).toBeInstanceOf(BasinError);
      expect(error).toMatchObject({ kind: "refused" });
      expect((error as BasinError).message).toContain("keeps the token it was created with for life");
      expect(account.writes()).toEqual([]);
      expect(verify(account).map((request) => request.url)).toEqual([
        `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/tokens/verify`,
        "https://api.cloudflare.com/client/v4/user/tokens/verify",
      ]);
    }
  });

  it("leaves the sink token to an injected pipelines client, unless asked to verify it", async () => {
    const account = fakeAccount();
    refuseEverywhere(account);
    const pipelines = createPipelinesClient({ accountId: ACCOUNT, token: "edit-token", fetch: account.fetch });
    await run(account, [gameEventsV1], undefined, { pipelines });
    expect(verify(account)).toEqual([]);

    const asked = fakeAccount();
    refuseEverywhere(asked);
    const own = createPipelinesClient({ accountId: ACCOUNT, token: "edit-token", fetch: asked.fetch });
    await expect(
      run(asked, [gameEventsV1], undefined, { pipelines: own, verifySinkToken: true }),
    ).rejects.toMatchObject({ kind: "refused" });
    expect(asked.writes()).toEqual([]);
  });

  it("skips the check when told to", async () => {
    const account = fakeAccount();
    refuseEverywhere(account);
    await run(account, [gameEventsV1], undefined, { verifySinkToken: false });
    expect(verify(account)).toEqual([]);
    expect(account.sinks.size).toBe(1);
  });

  it("makes no verify call when it creates no sink", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    refuseEverywhere(account);
    const again = await run(account, [gameEventsV1], first.versions);
    expect(again.actions).toEqual([]);
    expect(verify(account)).toHaveLength(1);

    const derived = fakeAccount();
    refuseEverywhere(derived);
    await run(derived, [pageViewsDaily]);
    expect(verify(derived)).toEqual([]);
  });
});

describe("sync, repairing a write path", () => {
  const verify = (account: ReturnType<typeof fakeAccount>) =>
    account.requests.filter((request) => request.url.endsWith("/tokens/verify"));
  const invalid = {
    status: 401,
    json: { success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null },
  };
  const refuseEverywhere = (account: ReturnType<typeof fakeAccount>) =>
    account.on(
      { method: "GET", url: `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/tokens/verify`, reply: invalid },
      { method: "GET", url: "https://api.cloudflare.com/client/v4/user/tokens/verify", reply: invalid },
    );
  const deletes = (account: ReturnType<typeof fakeAccount>) =>
    account.writes().filter((request) => request.method === "DELETE");

  it("deletes the pipeline, then the sink, recreates both with the current token, and keeps the manifest entry", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1], undefined, { catalogToken: "old-token" });
    const before = first.versions.tables.gameEvents?.versions[0];
    const repaired = await run(account, [gameEventsV1], first.versions, {
      catalogToken: "new-token",
      repair: ["gameEvents"],
      now: () => new Date("2026-12-09T00:00:00.000Z"),
    });
    const resources = resourceNames("shop_prod", gameEventsV1, before?.schemaHash ?? "");
    expect(repaired.actions).toEqual([
      { table: "gameEvents", action: "delete-pipeline", name: resources.pipeline },
      { table: "gameEvents", action: "delete-sink", name: resources.sink },
      { table: "gameEvents", action: "create-sink", name: resources.sink },
      { table: "gameEvents", action: "create-pipeline", name: resources.pipeline },
      { table: "gameEvents", action: "repair-version", name: before?.tableName },
    ]);
    expect(deletes(account).map((request) => request.url)).toEqual([
      expect.stringMatching(new RegExp(`/pipelines/${before?.pipelineId}$`)),
      expect.stringMatching(new RegExp(`/sinks/${before?.sinkId}$`)),
    ]);
    const [after] = repaired.versions.tables.gameEvents?.versions ?? [];
    expect(repaired.versions.tables.gameEvents?.versions).toHaveLength(1);
    expect(after).toEqual({
      ...before,
      sinkId: expect.any(String),
      pipelineId: expect.any(String),
    });
    expect(after?.sinkId).not.toBe(before?.sinkId);
    expect(after?.pipelineId).not.toBe(before?.pipelineId);
    expect([...account.sinks.keys()]).toEqual([after?.sinkId]);
    expect([...account.pipelines.keys()]).toEqual([after?.pipelineId]);
    const sinks = posted(account, "/sinks") as { config: { credentials?: unknown; token?: unknown } }[];
    expect(JSON.stringify(sinks.at(-1))).toContain("new-token");
    expect(JSON.stringify(sinks.at(-1))).not.toContain("old-token");
  });

  it("keeps a stable-stream table's shared stream, and sends a marker so the new sink creates the table", async () => {
    const account = fakeAccount();
    const first = await run(account, [stableV1]);
    const before = first.versions.tables.gameEvents?.versions[0];
    const streamWrites = () => account.writes().filter((request) => request.url.includes("/streams"));
    const streamsBefore = streamWrites().length;
    const repaired = await run(account, [stableV1], first.versions, { repair: ["gameEvents"] });
    expect(repaired.actions.map((action) => action.action)).toEqual([
      "delete-pipeline",
      "delete-sink",
      "create-sink",
      "create-pipeline",
      "send-marker",
      "repair-version",
    ]);
    expect(streamWrites()).toHaveLength(streamsBefore);
    expect([...account.streams.keys()]).toEqual([before?.streamId]);
    const [after] = repaired.versions.tables.gameEvents?.versions ?? [];
    expect(after).toMatchObject({
      schemaHash: before?.schemaHash,
      tableName: before?.tableName,
      streamName: before?.streamName,
      streamId: before?.streamId,
      endpoint: before?.endpoint,
      createdAt: before?.createdAt,
      stream: "stable",
    });
    expect(after?.sinkId).not.toBe(before?.sinkId);
    expect(after?.pipelineId).not.toBe(before?.pipelineId);
  });

  it("deletes a leftover sink and pipeline found by name, so a repair cut short is finished by running it again", async () => {
    const account = fakeAccount();
    const first = await run(account);
    await run(account, [gameEventsV1], first.versions, { repair: ["gameEvents"] });
    const again = await run(account, [gameEventsV1], first.versions, { repair: ["gameEvents"] });
    expect(again.actions.map((action) => action.action)).toEqual([
      "delete-pipeline",
      "delete-sink",
      "create-sink",
      "create-pipeline",
      "repair-version",
    ]);
    expect(account.sinks.size).toBe(1);
    expect(account.pipelines.size).toBe(1);
  });

  it("repairs only the newest version, and leaves an earlier live version's sink, pipeline and manifest entry alone", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const second = await run(account, [gameEventsV2], first.versions, { retire: false });
    const [v1, v2] = second.versions.tables.gameEvents?.versions ?? [];
    expect(v1?.sinkId).not.toBeNull();
    expect(account.tables.has(`analytics.${v2?.tableName}`)).toBe(false);
    const repaired = await run(account, [gameEventsV2], second.versions, { retire: false, repair: ["gameEvents"] });
    const resources = resourceNames("shop_prod", gameEventsV2, v2?.schemaHash ?? "");
    expect(repaired.actions).toEqual([
      { table: "gameEvents", action: "delete-pipeline", name: resources.pipeline },
      { table: "gameEvents", action: "delete-sink", name: resources.sink },
      { table: "gameEvents", action: "create-sink", name: resources.sink },
      { table: "gameEvents", action: "create-pipeline", name: resources.pipeline },
      { table: "gameEvents", action: "repair-version", name: v2?.tableName },
    ]);
    expect(deletes(account).map((request) => request.url)).toEqual([
      expect.stringMatching(new RegExp(`/pipelines/${v2?.pipelineId}$`)),
      expect.stringMatching(new RegExp(`/sinks/${v2?.sinkId}$`)),
    ]);
    const [v1After, v2After] = repaired.versions.tables.gameEvents?.versions ?? [];
    expect(repaired.versions.tables.gameEvents?.versions).toHaveLength(2);
    expect(JSON.stringify(v1After)).toBe(JSON.stringify(v1));
    expect(v2After).toEqual({ ...v2, sinkId: expect.any(String), pipelineId: expect.any(String) });
    expect(v2After?.sinkId).not.toBe(v2?.sinkId);
    expect(v2After?.pipelineId).not.toBe(v2?.pipelineId);
    expect([...account.sinks.keys()].sort()).toEqual([v1?.sinkId, v2After?.sinkId].sort());
    expect([...account.pipelines.keys()].sort()).toEqual([v1?.pipelineId, v2After?.pipelineId].sort());
  });

  it("refuses a table whose Iceberg table exists, with a BasinError, and deletes nothing", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const before = account.writes().length;
    const error = await run(account, [gameEventsV1], first.versions, { repair: ["gameEvents"] }).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toBeInstanceOf(BasinError);
    expect(error).toMatchObject({ kind: "refused" });
    expect((error as BasinError).message).toMatch(/a sink cannot write to an existing table/);
    expect((error as BasinError).message).toMatch(/schema change mints a new version/);
    expect(account.writes()).toHaveLength(before);
  });

  it("refuses an unknown table, a derived table, and a table with no version yet, before anything is deleted", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1, pageViewsDaily]);
    const before = account.writes().length;
    const cases: [readonly Table[], string, RegExp][] = [
      [[gameEventsV1, pageViewsDaily], "nope", /nope matches no table/],
      [[gameEventsV1, pageViewsDaily], "pageViewsDaily", /pageViewsDaily is derived/],
      [[gameEventsV1, pageViewsDaily, sessions], "sessions", /sessions has no version/],
    ];
    for (const [tables, name, message] of cases) {
      const error = await run(account, tables, first.versions, { repair: ["gameEvents", name] }).catch(
        (thrown: unknown) => thrown,
      );
      expect(error).toBeInstanceOf(BasinError);
      expect(error).toMatchObject({ kind: "refused" });
      expect((error as BasinError).message).toMatch(message);
      expect(account.writes()).toHaveLength(before);
    }
  });

  it("refuses a table whose schema changed, since the sync mints a new version instead", async () => {
    const account = fakeAccount();
    const first = await run(account);
    const before = account.writes().length;
    await expect(run(account, [gameEventsV2], first.versions, { repair: ["gameEvents"] })).rejects.toMatchObject({
      kind: "refused",
      message: expect.stringMatching(/schema changed/),
    });
    expect(account.writes()).toHaveLength(before);
  });

  it("makes every refusal, for any table, before it deletes anything for any table", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1]);
    account.land();
    const second = await run(account, [gameEventsV1, interactions], first.versions);
    account.tables.clear();
    account.tables.add(`analytics.${second.versions.tables.interactions?.versions[0]?.tableName}`);
    const before = account.writes().length;
    await expect(
      run(account, [gameEventsV1, interactions], second.versions, { repair: ["gameEvents", "interactions"] }),
    ).rejects.toMatchObject({
      kind: "refused",
      message: expect.stringMatching(/^Cannot repair interactions: .* exists/),
    });
    expect(account.writes()).toHaveLength(before);
  });

  it("refuses a repaired table that moved namespace, before anything is deleted", async () => {
    const account = fakeAccount();
    const first = await run(account);
    const before = account.writes().length;
    const moved = defineTable({ name: "gameEvents", namespace: "games", schema: V1, timeField: "occurredAt" });
    await expect(run(account, [moved], first.versions, { repair: ["gameEvents"] })).rejects.toMatchObject({
      kind: "refused",
      message: expect.stringMatching(/moved from namespace analytics to games/),
    });
    expect(account.writes()).toHaveLength(before);
  });

  it("refuses another table that moved namespace, before anything is deleted", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1, interactions]);
    const before = account.writes().length;
    const moved = defineTable({ ...interactionsOptions, namespace: "games" });
    await expect(run(account, [gameEventsV1, moved], first.versions, { repair: ["gameEvents"] })).rejects.toMatchObject(
      { kind: "refused", message: expect.stringMatching(/^interactions moved from namespace/) },
    );
    expect(account.writes()).toHaveLength(before);
  });

  it("deletes nothing when a table ahead of the repaired one is refused", async () => {
    const account = fakeAccount();
    const first = await run(account, [interactions, gameEventsV1]);
    const interactionsTable = first.versions.tables.interactions?.versions[0]?.tableName;
    account.tables.add(`analytics.${interactionsTable}`);
    const { loadTableTwoSpecs } = await import("../testing/probe");
    account.on({
      method: "GET",
      url: new RegExp(`/namespaces/analytics/tables/${interactionsTable}$`),
      reply: { json: loadTableTwoSpecs },
    });
    const before = account.writes().length;
    await expect(
      run(account, [interactions, gameEventsV1], first.versions, { repair: ["gameEvents"] }),
    ).rejects.toMatchObject({ kind: "refused", message: expect.stringContaining("2 partition specs") });
    expect(deletes(account)).toEqual([]);
    expect(account.writes()).toHaveLength(before);
  });

  it("leaves the repaired table a sink and pipeline under its own names when a later table is refused", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1, interactions]);
    const before = first.versions.tables.gameEvents?.versions[0];
    const interactionsTable = first.versions.tables.interactions?.versions[0]?.tableName;
    account.tables.add(`analytics.${interactionsTable}`);
    const { loadTableTwoSpecs } = await import("../testing/probe");
    account.on({
      method: "GET",
      url: new RegExp(`/namespaces/analytics/tables/${interactionsTable}$`),
      reply: { json: loadTableTwoSpecs },
    });
    await expect(
      run(account, [gameEventsV1, interactions], first.versions, { repair: ["gameEvents"] }),
    ).rejects.toMatchObject({ kind: "refused", message: expect.stringContaining("2 partition specs") });
    const resources = resourceNames("shop_prod", gameEventsV1, before?.schemaHash ?? "");
    const sinkNames = [...account.sinks.values()].map((sink) => sink.name);
    const pipelineNames = [...account.pipelines.values()].map((pipeline) => pipeline.name);
    expect(sinkNames).toContain(resources.sink);
    expect(pipelineNames).toContain(resources.pipeline);
    expect(account.sinks.has(before?.sinkId ?? "")).toBe(false);
    const again = await run(account, [gameEventsV1], first.versions, { repair: ["gameEvents"] });
    expect(again.actions.map((action) => action.action)).toEqual([
      "delete-pipeline",
      "delete-sink",
      "create-sink",
      "create-pipeline",
      "repair-version",
    ]);
  });

  const cutShortThenLanded = async (gameEventsTable: Table) => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsTable, interactions]);
    const interactionsTable = first.versions.tables.interactions?.versions[0]?.tableName;
    account.tables.add(`analytics.${interactionsTable}`);
    const { loadTableTwoSpecs } = await import("../testing/probe");
    account.on({
      method: "GET",
      url: new RegExp(`/namespaces/analytics/tables/${interactionsTable}$`),
      reply: { json: loadTableTwoSpecs },
    });
    await expect(
      run(account, [gameEventsTable, interactions], first.versions, { repair: ["gameEvents"] }),
    ).rejects.toMatchObject({ kind: "refused", message: expect.stringContaining("2 partition specs") });
    account.tables.add(`analytics.${first.versions.tables.gameEvents?.versions[0]?.tableName}`);
    return { account, first };
  };

  for (const [label, table] of [
    ["a stable-stream", stableV1],
    ["a fixed", gameEventsV1],
  ] as const) {
    it(`records the live sink and pipeline of a repair cut short after the new sink created ${label} table`, async () => {
      const { account, first } = await cutShortThenLanded(table);
      const before = first.versions.tables.gameEvents?.versions[0];
      const sinks = [...account.sinks.keys()];
      const pipelines = [...account.pipelines.keys()];
      const writes = account.writes().length;
      const again = await run(account, [table], first.versions, { repair: ["gameEvents"] });
      expect(again.actions).toEqual([{ table: "gameEvents", action: "repair-version", name: before?.tableName }]);
      expect(account.writes()).toHaveLength(writes);
      const [after] = again.versions.tables.gameEvents?.versions ?? [];
      expect(after).toEqual({ ...before, sinkId: expect.any(String), pipelineId: expect.any(String) });
      expect(sinks).toContain(after?.sinkId);
      expect(pipelines).toContain(after?.pipelineId);
      expect(after?.sinkId).not.toBe(before?.sinkId);
      expect(after?.pipelineId).not.toBe(before?.pipelineId);
    });
  }

  it("still refuses an existing table whose recorded sink or pipeline is live", async () => {
    const { account, first } = await cutShortThenLanded(gameEventsV1);
    const before = first.versions.tables.gameEvents?.versions[0];
    const [live] = account.sinks.keys();
    const manifest = structuredClone(first.versions);
    const entry = manifest.tables.gameEvents;
    if (entry === undefined || before === undefined) throw new Error("no gameEvents version");
    entry.versions = [{ ...before, sinkId: live ?? null }];
    await expect(run(account, [gameEventsV1], manifest, { repair: ["gameEvents"] })).rejects.toMatchObject({
      kind: "refused",
      message: expect.stringMatching(/a sink cannot write to an existing table/),
    });
  });

  it("skips the token check on a repair given verifySinkToken: false", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1], undefined, { verifySinkToken: false });
    refuseEverywhere(account);
    const repaired = await run(account, [gameEventsV1], first.versions, {
      repair: ["gameEvents"],
      verifySinkToken: false,
    });
    expect(verify(account)).toEqual([]);
    expect(repaired.actions.map((action) => action.action)).toContain("repair-version");
  });

  it("checks the sink token before any deletion, even with an injected pipelines client", async () => {
    const account = fakeAccount();
    const first = await run(account);
    refuseEverywhere(account);
    const before = account.writes().length;
    const pipelines = createPipelinesClient({ accountId: ACCOUNT, token: "edit-token", fetch: account.fetch });
    await expect(
      run(account, [gameEventsV1], first.versions, { pipelines, repair: ["gameEvents"] }),
    ).rejects.toMatchObject({ kind: "refused", message: expect.stringContaining("not an active API token") });
    expect(account.writes()).toHaveLength(before);
    expect(verify(account).length).toBeGreaterThan(1);
  });

  it("verifies the token once, ahead of the first deletion", async () => {
    const account = fakeAccount();
    const first = await run(account, [gameEventsV1], undefined, { verifySinkToken: false });
    await run(account, [gameEventsV1], first.versions, { repair: ["gameEvents"], catalogToken: "sink-token" });
    const checks = verify(account);
    expect(checks).toHaveLength(1);
    expect(checks[0]?.headers.authorization).toBe("Bearer sink-token");
    const firstDelete = account.requests.findIndex((request) => request.method === "DELETE");
    expect(account.requests.indexOf(checks[0] as (typeof account.requests)[number])).toBeLessThan(firstDelete);
  });

  it("does nothing more than a sync for an empty repair list", async () => {
    const account = fakeAccount();
    const first = await run(account);
    account.land();
    const again = await run(account, [gameEventsV1], first.versions, { repair: [] });
    expect(again.actions).toEqual([]);
  });
});
