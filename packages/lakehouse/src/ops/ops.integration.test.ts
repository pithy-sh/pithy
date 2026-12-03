// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { type CatalogClient, createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createCatalogWriter } from "@pithy-sh/basin/src/materialize/catalog";
import { defineMaterialization } from "@pithy-sh/basin/src/materialize/materialize";
import { sync } from "@pithy-sh/basin/src/sync/sync";
import { DAY, defineTable } from "@pithy-sh/basin/src/table/define";
import { deleteLiveBucket } from "@pithy-sh/basin/src/testing/liveBucket";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { dateTrunc } from "kysely-basin/src/portability";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { SystemJobsConfig } from "../config/config";
import { defineLakehouse, type LakehouseDefinition } from "../define/lakehouse";
import { withSystemJobs } from "../define/systemJobs";
import { runDelete, runMaterialize } from "./run";
import { basinTarget } from "./target";

/**
 * The live suite for what `pithy lakehouse materialize` and `pithy lakehouse delete` run against Basin, through the
 * same target the CLI builds. It runs only when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set; the token
 * needs R2 Storage Edit, Basin Catalog Edit and Basin SQL Read, as `ci-system` holds them. It makes no stream, sink or
 * pipeline. Its bucket is `pithy-global-basin-probe-*` and its namespace `pithy_global_basin_probe_*`, and the bucket
 * is emptied and deleted at the end through `@pithy-sh/cloudflare`, the way `pithy feature destroy` deletes one.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const live = ACCOUNT !== undefined && TOKEN !== undefined;

const run = randomBytes(3).toString("hex");
const BUCKET = `pithy-global-basin-probe-${run}`;
const NAMESPACE = `pithy_global_basin_probe_${run}`;
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;

const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const NOV_4 = new Date("2026-11-04T00:00:00.000Z");

const views = defineTable({
  name: "probeViews",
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
  name: "probeDaily",
  namespace: NAMESPACE,
  schema: z
    .object({
      tenantId: z.string().describe("The site."),
      page: z.string().describe("The path."),
      day: z.date().describe("The UTC day."),
      views: z.int().describe("Views that day."),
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
      tenantId: z.string().min(1).describe("The site."),
      from: z.date().describe("From."),
      to: z.date().describe("To."),
    })
    .describe("One tenant's window."),
  window: ({ tenantId, from, to }) => ({ from, to, tenant: tenantId }),
  query: (db, { tenantId, from, to }) =>
    db
      .selectFrom("probeViews")
      .select((eb) => [
        "tenantId",
        "page",
        dateTrunc("day", eb.ref("occurredAt")).as("day"),
        eb.fn.countAll<number>().as("views"),
      ])
      .where("tenantId", "=", tenantId)
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
});

/** Every tenant's rollup, run under the probe's system job. */
const everyTenant = defineMaterialization({
  name: "probeEveryTenant",
  tables: [views],
  params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
  window: ({ from, to }) => ({ from, to, allTenants: true }),
  query: (db, { from, to }) =>
    db
      .selectFrom("probeViews")
      .select((eb) => [
        "tenantId",
        "page",
        dateTrunc("day", eb.ref("occurredAt")).as("day"),
        eb.fn.countAll<number>().as("views"),
      ])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
  systemJob: "probe-rollup",
});

/** The probe as `lakehouse({ systemJobs })` serves it, the job declared over its views. */
const probe = withSystemJobs(
  [
    defineLakehouse({
      name: "probe",
      tables: [views, daily],
      materializations: [
        { materialization: rollup, into: daily },
        { materialization: everyTenant, into: daily },
      ],
    }),
  ],
  SystemJobsConfig.parse({ "probe-rollup": { tables: ["probeViews"], tenants: "all" } }),
)[0] as LakehouseDefinition;

async function cloudflare(method: string, path: string, body?: unknown): Promise<{ status: number }> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  await response.text();
  return { status: response.status };
}

describe.skipIf(!live)("live Basin, the lakehouse's materialize and delete", () => {
  let catalog: CatalogClient;
  let versions: VersionManifest;
  const target = () =>
    basinTarget({
      definition: probe,
      entry: { accountId: ACCOUNT as string, bucket: BUCKET, prefix: NAMESPACE, versions },
      token: TOKEN as string,
    });

  afterAll(async () => {
    if (!live) return;
    const tables = await catalog.listTables(NAMESPACE).catch(() => [] as string[]);
    for (const table of tables) await catalog.dropTable(NAMESPACE, table).catch(() => undefined);
    await catalog.dropNamespace(NAMESPACE).catch(() => undefined);
    // The raw call answers a status and never throws, so a refused disable still reaches the bucket's delete.
    await cloudflare("POST", `/r2-catalog/${BUCKET}/disable`);
    await deleteLiveBucket({ accountId: ACCOUNT as string, token: TOKEN as string, bucket: BUCKET });
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
  });

  it("makes a bucket with Basin Catalog on it, and syncs the lakehouse's derived tables", async () => {
    expect((await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status).toBe(200);
    catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    await catalog.enable();
    const result = await sync({
      tables: probe.tables,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: NAMESPACE,
    });
    versions = result.versions;
    expect(Object.keys(versions.tables).sort()).toEqual(["probeDaily", "probeViews"]);
    const table = versions.tables.probeViews?.versions[0]?.tableName as string;
    const rows = [0, 1, 2].flatMap((day) =>
      Array.from({ length: 6 }, (_, i) => ({
        tenant_id: i < 4 ? "t1" : "t2",
        session_id: `d${day}-s${i}`,
        page: i % 2 === 0 ? "/" : "/docs",
        occurred_at: new Date(NOV_1.getTime() + day * DAY + (i + 1) * 60_000).toISOString(),
      })),
    );
    const written = await createCatalogWriter({
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
    }).replaceWindow(NAMESPACE, table, { timeColumn: "occurred_at", from: NOV_1, to: NOV_4, equals: {} }, rows);
    expect(written.writtenRows).toBe(18);
  });

  it("materializes a declared rollup by name from JSON parameters, and a rerun replaces the window", async () => {
    const params = { tenantId: "t1", from: NOV_1.toISOString(), to: NOV_2.toISOString() };
    const first = await runMaterialize(target(), probe, "probeRollup", params);
    expect(first).toMatchObject({
      lakehouse: "probe",
      materialization: "probeRollup",
      into: "probeDaily",
      rowsWritten: 2,
    });
    expect(first.bytesScanned).toBeGreaterThan(0);
    const again = await runMaterialize(target(), probe, "probeRollup", params);
    expect(again).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });
  });

  it("refuses parameters its Zod object refuses, before any query", async () => {
    const refused = await runMaterialize(target(), probe, "probeRollup", { tenantId: "" }).catch((error) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.code).toBe("validation/invalid_input");
  });

  it("materializes every tenant's window under the system job in one query, replacing what the window held", async () => {
    const params = { from: NOV_1.toISOString(), to: NOV_2.toISOString() };
    const run = await runMaterialize(target(), probe, "probeEveryTenant", params);
    expect(run).toMatchObject({
      materialization: "probeEveryTenant",
      into: "probeDaily",
      rowsWritten: 4,
      rowsReplaced: 2,
    });
    expect(run.bytesScanned).toBeGreaterThan(0);
  });

  it("refuses the same run on a Basin that declares no job, before any query", async () => {
    const bare = { ...probe, systemJobs: {} };
    const refused = await runMaterialize(
      basinTarget({
        definition: bare,
        entry: { accountId: ACCOUNT as string, bucket: BUCKET, prefix: NAMESPACE, versions },
        token: TOKEN as string,
      }),
      bare,
      "probeEveryTenant",
      { from: NOV_1.toISOString(), to: NOV_2.toISOString() },
    ).catch((error: unknown) => error);
    expect(refused instanceof PithyError && refused.payload.code).toBe("lakehouse/invalid_config");
  });

  it("counts a dry-run erase and purge through Basin SQL, then erases, and the count follows", async () => {
    const erase = { operation: "erase", table: "probeViews", where: { sessionId: "d0-s0" } } as const;
    const planned = await runDelete(target(), probe, erase, { dryRun: true });
    expect(planned).toMatchObject({ dryRun: true, deletedRows: 1 });
    const purge = { operation: "purge", table: "probeViews", tenant: "t2" } as const;
    expect((await runDelete(target(), probe, purge, { dryRun: true })).deletedRows).toBe(6);

    const done = await runDelete(target(), probe, erase, { dryRun: false });
    expect(done).toMatchObject({ dryRun: false, deletedRows: 1 });
    expect(done.versions[0]?.attempts).toBeGreaterThan(0);
    expect((await runDelete(target(), probe, erase, { dryRun: true })).deletedRows).toBe(0);
    expect((await runDelete(target(), probe, purge, { dryRun: true })).deletedRows).toBe(6);
  });
});
