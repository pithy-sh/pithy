// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { BasinSqlError } from "kysely-basin/src/error";
import { dateTrunc } from "kysely-basin/src/portability";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import { type CatalogClient, createCatalogClient, partitioningProblem } from "../catalog/client";
import type { QueryEvent } from "../read/driver";
import { createSqlClient, type SqlClient } from "../sql/client";
import { sync } from "../sync/sync";
import { DAY, defineTable } from "../table/define";
import type { VersionManifest } from "../versions/manifest";
import { createCatalogWriter } from "./catalog";
import { defineMaterialization } from "./materialize";

/**
 * The live suite for derived tables, against a real Basin account. It runs only when
 * `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set; the token needs Workers R2 Storage Write, Workers R2
 * Data Catalog Write and Workers R2 SQL Read. It makes no stream, sink or pipeline. Its bucket is named
 * `pithy-global-basin-probe-*` and its namespace `pithy_global_basin_probe_*`, and both are deleted at
 * the end, the bucket last.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const live = ACCOUNT !== undefined && TOKEN !== undefined;

const run = randomBytes(3).toString("hex");
const BUCKET = `pithy-global-basin-probe-${run}`;
const NAMESPACE = `pithy_global_basin_probe_${run}`;
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;

async function cloudflare(method: string, path: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, json: text === "" ? null : (JSON.parse(text) as unknown) };
}

const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const NOV_4 = new Date("2026-11-04T00:00:00.000Z");

const views = defineTable({
  name: "pithyGlobalBasinProbeViews",
  namespace: NAMESPACE,
  schema: z
    .object({
      tenantId: z.string().describe("The site."),
      sessionId: z.string().describe("The visit."),
      page: z.string().describe("The path."),
      occurredAt: z.date().describe("When."),
    })
    .describe("One page view."),
  timeField: "occurredAt",
  tenantField: "tenantId",
  derived: true,
});

const daily = defineTable({
  name: "pithyGlobalBasinProbeDaily",
  namespace: NAMESPACE,
  schema: z
    .object({
      tenantId: z.string().describe("The site."),
      page: z.string().describe("The path."),
      day: z.date().describe("The UTC day."),
      views: z.int().describe("Views that day."),
      sessions: z.int().describe("Distinct visits that day."),
    })
    .describe("One page's views on one day."),
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

const rollup = defineMaterialization({
  name: "probeRollup",
  tables: [views],
  params: z
    .object({
      tenantId: z.string().describe("The site."),
      from: z.date().describe("From."),
      to: z.date().describe("To."),
    })
    .describe("One tenant's window."),
  window: ({ tenantId, from, to }) => ({ from, to, tenant: tenantId }),
  query: (db, { tenantId, from, to }) =>
    db
      .selectFrom("pithyGlobalBasinProbeViews")
      .select((eb) => [
        "tenantId",
        "page",
        dateTrunc("day", eb.ref("occurredAt")).as("day"),
        eb.fn.countAll<number>().as("views"),
        eb.fn.count<number>("sessionId").distinct().as("sessions"),
      ])
      .where("tenantId", "=", tenantId)
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
});

/** Ten views a day for three days: pages `/` and `/docs`, five visits each day. */
function seedRows(): Record<string, unknown>[] {
  return [0, 1, 2].flatMap((day) =>
    Array.from({ length: 10 }, (_, i) => ({
      tenant_id: "t1",
      session_id: `d${day}-s${i % 5}`,
      page: i % 2 === 0 ? "/" : "/docs",
      occurred_at: new Date(NOV_1.getTime() + day * DAY + (i + 1) * 60_000).toISOString(),
    })),
  );
}

const filesOf = (rows: readonly { plan?: unknown }[]) => {
  const text = String(rows[0]?.plan);
  return { text, files: [...text.matchAll(/"files":\s*(\d+)/g)].reduce((sum, match) => sum + Number(match[1]), 0) };
};

describe.skipIf(!live)("live Basin, derived tables", () => {
  let catalog: CatalogClient;
  let sqlClient: SqlClient;
  let versions: VersionManifest;
  const writer = () => createCatalogWriter({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
  const basinFor = () => createBasin({ tables: [views, daily], versions, sql: sqlClient, writer: writer() });

  afterAll(async () => {
    if (!live) return;
    const tables = await catalog.listTables(NAMESPACE).catch(() => [] as string[]);
    for (const table of tables) await catalog.dropTable(NAMESPACE, table);
    await catalog.dropNamespace(NAMESPACE).catch(() => undefined);
    await cloudflare("POST", `/r2-catalog/${BUCKET}/disable`);
    for (let round = 0; round < 20; round += 1) {
      const listed = (await cloudflare("GET", `/r2/buckets/${BUCKET}/objects?per_page=1000`)).json as {
        result?: { key: string }[];
      } | null;
      const objects = listed?.result ?? [];
      if (objects.length === 0) break;
      for (const object of objects)
        await cloudflare("DELETE", `/r2/buckets/${BUCKET}/objects/${encodeURIComponent(object.key)}`);
    }
    await cloudflare("DELETE", `/r2/buckets/${BUCKET}`);
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
  });

  it("makes a bucket with Basin Catalog on it", async () => {
    expect((await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status).toBe(200);
    catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    sqlClient = createSqlClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    await catalog.enable();
    expect((await catalog.get()).status).toBe("active");
  });

  it("syncs two derived tables through Basin Catalog, partitioned on their time fields, with no stream, sink or pipeline", async () => {
    const result = await sync({
      tables: [views, daily],
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: NAMESPACE,
    });
    expect(result.actions.map((action) => action.action)).toEqual([
      "create-table",
      "mint-version",
      "create-table",
      "mint-version",
    ]);
    versions = result.versions;
    for (const [table, column] of [
      [views, "occurred_at"],
      [daily, "day"],
    ] as const) {
      const version = versions.tables[table.name]?.versions[0];
      expect(version?.streamId).toBeNull();
      expect(
        partitioningProblem(await catalog.loadTable(NAMESPACE, version?.tableName as string), column),
      ).toBeUndefined();
    }
    const again = await sync({
      tables: [views, daily],
      versions,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: NAMESPACE,
    });
    expect(again.actions).toEqual([]);
  });

  it("writes three days into the source through the catalog, and Basin SQL reads them at once", async () => {
    const table = versions.tables.pithyGlobalBasinProbeViews?.versions[0]?.tableName as string;
    const written = await writer().replaceWindow(
      NAMESPACE,
      table,
      { timeColumn: "occurred_at", from: NOV_1, to: NOV_4, equals: { tenant_id: "t1" } },
      seedRows(),
    );
    expect(written).toMatchObject({ writtenRows: 30, replacedRows: 0, attempts: 1 });
    const [counted] = await basinFor()
      .db.selectFrom("pithyGlobalBasinProbeViews")
      .select((eb) => eb.fn.countAll<number>().as("rows"))
      .where("tenantId", "=", "t1")
      .where("occurredAt", ">=", NOV_1)
      .where("occurredAt", "<", NOV_4)
      .execute();
    expect(Number(counted?.rows)).toBe(30);
  });

  it("reads every tenant of the guarded source in one time-bounded query under a system job, and refuses it without one", async () => {
    const table = versions.tables.pithyGlobalBasinProbeViews?.versions[0]?.tableName as string;
    const second = seedRows()
      .slice(0, 4)
      .map((row) => ({ ...row, tenant_id: "t2" }));
    const written = await writer().replaceWindow(
      NAMESPACE,
      table,
      { timeColumn: "occurred_at", from: NOV_1, to: NOV_4, equals: { tenant_id: "t2" } },
      second,
    );
    expect(written.writtenRows).toBe(4);
    const events: QueryEvent[] = [];
    const basin = createBasin({
      tables: [views, daily],
      versions,
      sql: sqlClient,
      systemJobs: { "probe-closure": { tenants: "all" } },
      onQuery: (event) => events.push(event),
    });
    const perTenant = () =>
      basin.db
        .selectFrom("pithyGlobalBasinProbeViews")
        .select(["tenantId", (eb) => eb.fn.countAll<number>().as("rows")])
        .where("occurredAt", ">=", NOV_1)
        .where("occurredAt", "<", NOV_4)
        .groupBy("tenantId")
        .orderBy("tenantId");
    const rows = await perTenant().$systemJob("probe-closure").execute();
    expect(rows.map((row) => ({ tenantId: row.tenantId, rows: Number(row.rows) }))).toEqual([
      { tenantId: "t1", rows: 30 },
      { tenantId: "t2", rows: 4 },
    ]);
    expect(events).toHaveLength(1);
    expect(events[0]?.systemJob).toBe("probe-closure");
    expect(events[0]?.bytesScanned).toBeGreaterThan(0);
    await expect(perTenant().execute()).rejects.toBeInstanceOf(BasinSqlError);
    expect(events).toHaveLength(1);
    await writer().replaceWindow(
      NAMESPACE,
      table,
      { timeColumn: "occurred_at", from: NOV_1, to: NOV_4, equals: { tenant_id: "t2" } },
      [],
    );
  });

  it("materializes a daily per-tenant, per-page rollup, and a rerun of the window leaves one row per grain", async () => {
    const basin = basinFor();
    const params = { tenantId: "t1", from: NOV_1, to: NOV_4 };
    const first = await basin.materialize(rollup, { into: daily, params });
    expect(first.rowsWritten).toBe(6);
    expect(first.bytesScanned).toBeGreaterThan(0);
    expect(first.durationMs).toBeGreaterThan(0);
    const second = await basin.materialize(rollup, { into: daily, params });
    expect(second).toMatchObject({ rowsWritten: 6, rowsReplaced: 6 });

    const rows = await basin.db
      .selectFrom("pithyGlobalBasinProbeDaily")
      .select(["page", "day", "views", "sessions"])
      .where("tenantId", "=", "t1")
      .where("day", ">=", NOV_1)
      .where("day", "<", NOV_4)
      .orderBy("day")
      .orderBy("page")
      .execute();
    expect(rows.map((row) => `${row.day.toISOString().slice(0, 10)}:${row.page}:${row.views}:${row.sessions}`)).toEqual(
      [
        "2026-11-01:/:5:5",
        "2026-11-01:/docs:5:5",
        "2026-11-02:/:5:5",
        "2026-11-02:/docs:5:5",
        "2026-11-03:/:5:5",
        "2026-11-03:/docs:5:5",
      ],
    );
  });

  it("prunes a read of a catalog-created derived table to the queried days", async () => {
    const basin = basinFor();
    const window = (from: Date, to: Date) =>
      basin.db
        .selectFrom("pithyGlobalBasinProbeDaily")
        .select(["page", "views"])
        .where("tenantId", "=", "t1")
        .where("day", ">=", from)
        .where("day", "<", to);
    const all = filesOf(await window(NOV_1, NOV_4).explain("json"));
    const oneDay = filesOf(await window(NOV_2, new Date(NOV_2.getTime() + DAY)).explain("json"));
    expect(all.files, all.text).toBe(3);
    expect(oneDay.files, oneDay.text).toBe(1);
    expect(oneDay.text).not.toContain("__ingest_ts");
    const read = await basin.execute(window(NOV_2, new Date(NOV_2.getTime() + DAY)));
    expect(read.rows).toHaveLength(2);
    const source = filesOf(
      await basin.db
        .selectFrom("pithyGlobalBasinProbeViews")
        .select("page")
        .where("tenantId", "=", "t1")
        .where("occurredAt", ">=", NOV_2)
        .where("occurredAt", "<", new Date(NOV_2.getTime() + DAY))
        .explain("json"),
    );
    expect(source.files, source.text).toBe(1);
  });
});
