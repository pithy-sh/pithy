// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { sync as basinSync } from "@pithy-sh/basin/src/sync/sync";
import { defineTable, MINUTE } from "@pithy-sh/basin/src/table/define";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { savedQueryStore } from "../data/store";
import { lakehouseDatabase } from "../data/tables";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { createLakehouse } from "../runtime/createLakehouse";
import { sqliteD1 } from "../testing/d1";
import { ParameterDeclarations } from "./declarations";
import { QUERY_RUNS_NAMESPACE } from "./names";
import { createSavedQueries, type QueryCaller } from "./registry";
import { queryRuns } from "./runLog";
import { QuerySpec } from "./spec";

/**
 * The run path and the run log against a real Basin account. It runs only when `BASIN_LIVE_ACCOUNT_ID` and
 * `BASIN_LIVE_TOKEN` are set; the token needs R2 Storage Edit, Basin Catalog Edit, Basin SQL Read and Basin Pipelines
 * Edit and Send. It makes one bucket named `pithy-global-basin-probe-*` and streams, sinks and pipelines named
 * `pithy_global_basin_probe_*`, writes a guarded table, saves a query over it, runs it by name with a caller-bound
 * tenant, estimates an ad-hoc query from its plan, and reads the run log back. Everything is deleted at the end.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const live = ACCOUNT !== undefined && TOKEN !== undefined;

const run = randomBytes(3).toString("hex");
const BUCKET = `pithy-global-basin-probe-${run}`;
const NAMESPACE = `pithy_global_basin_probe_${run}`;
const PREFIX = `pithy_global_basin_probe_${run}`;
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const View = z
  .object({
    tenantId: z.string().describe("The site."),
    page: z.string().describe("The path."),
    occurredAt: z.date().describe("When."),
  })
  .describe("One view.");
const views = defineTable({
  name: "pithyGlobalBasinProbeViews",
  namespace: NAMESPACE,
  schema: View,
  timeField: "occurredAt",
  tenantField: "tenantId",
});
const tables = [views, queryRuns] as const;
const analytics = defineLakehouse({ name: "analytics", tables });

/** Run `work` until it answers without `lakehouse/not_synced`, which is what a table whose first rows have not landed reads as. */
async function untilLanded<T>(work: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
  const deadline = Date.now() + 8 * MINUTE;
  for (;;) {
    await sleep(15_000);
    try {
      const value = await work();
      if (done(value) || Date.now() > deadline) return value;
    } catch (error) {
      if (!(error instanceof PithyError && error.payload.code === "lakehouse/not_synced") || Date.now() > deadline) {
        throw error;
      }
    }
  }
}

describe.skipIf(!live)("live saved queries", () => {
  const pipelines = createPipelinesClient({ accountId: ACCOUNT as string, token: TOKEN as string });
  const catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });

  afterAll(async () => {
    if (!live) return;
    const owned = (name: string) => name.startsWith(PREFIX);
    for (const pipeline of (await pipelines.listPipelines()).filter((item) => owned(item.name)))
      await pipelines.deletePipeline(pipeline.id);
    for (const sink of (await pipelines.listSinks()).filter((item) => owned(item.name)))
      await pipelines.deleteSink(sink.id);
    for (const stream of (await pipelines.listStreams()).filter((item) => owned(item.name)))
      await pipelines.deleteStream(stream.id);
    for (const namespace of [NAMESPACE, QUERY_RUNS_NAMESPACE]) {
      for (const table of await catalog.listTables(namespace).catch(() => [] as string[]))
        await catalog.dropTable(namespace, table);
      await catalog.dropNamespace(namespace).catch(() => undefined);
    }
    await cloudflare("POST", `/r2-catalog/${BUCKET}/disable`);
    // A sink still flushing can leave objects behind the first empty listing, so the bucket is emptied and deleted
    // until R2 answers 404 for it.
    for (let round = 0; round < 40; round += 1) {
      const listed = (await cloudflare("GET", `/r2/buckets/${BUCKET}/objects?per_page=1000`)).json as {
        result?: { key: string }[];
      } | null;
      for (const object of listed?.result ?? [])
        await cloudflare("DELETE", `/r2/buckets/${BUCKET}/objects/${encodeURIComponent(object.key)}`);
      await cloudflare("DELETE", `/r2/buckets/${BUCKET}`);
      if ((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status === 404) break;
      await sleep(15_000);
    }
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
  });

  it("runs a saved query by name, estimates an ad-hoc one from its plan, and reads the run log back", async () => {
    expect((await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status).toBe(200);
    expect((await cloudflare("POST", `/r2-catalog/${BUCKET}/enable`)).status).toBe(200);
    const synced = await basinSync({
      tables,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    const lock = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      prefix: PREFIX,
      versions: synced.versions,
    });
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, { lock, token: async () => TOKEN as string });

    const now = new Date();
    await surface.pithyGlobalBasinProbeViews.insert([
      { tenantId: "site-a", page: "/pricing", occurredAt: now },
      { tenantId: "site-a", page: "/pricing", occurredAt: now },
      { tenantId: "site-a", page: "/docs", occurredAt: now },
      { tenantId: "site-b", page: "/pricing", occurredAt: now },
    ]);

    const connection = new DatabaseSync(":memory:");
    const d1 = lakehouseDatabase(sqliteD1(connection));
    await lakehouse_0001_init.up(d1 as unknown as Kysely<unknown>);
    const events: AuditEventInput[] = [];
    const registry = createSavedQueries({
      store: savedQueryStore(d1),
      lakehouse: () => surface as never,
      tables,
      declaredPowers: ["analytics:author", "analytics:read"],
      authorPower: "analytics:author",
      maxAdHocBytes: 1024 ** 3,
      emit: async (event) => void events.push(event),
    });
    const caller: QueryCaller = {
      principal: { kind: "agent", id: "explorer", onBehalfOf: "user-1" },
      organizationId: "site-a",
      roleAllows: () => true,
    };
    const parameters = ParameterDeclarations.parse({
      tenantId: { type: "string", description: "The site.", bind: "organization" },
      from: { type: "timestamp", description: "From." },
      to: { type: "timestamp", description: "To." },
    });
    const query = QuerySpec.parse({
      from: "pithyGlobalBasinProbeViews",
      select: [
        { kind: "column", column: "page" },
        { kind: "aggregate", fn: "count", as: "views" },
      ],
      where: [
        { column: "tenantId", op: "=", value: { param: "tenantId" } },
        { column: "occurredAt", op: ">=", value: { param: "from" } },
        { column: "occurredAt", op: "<", value: { param: "to" } },
      ],
      groupBy: ["page"],
      orderBy: [{ by: "page", direction: "asc" }],
    });
    await registry.save(
      { name: "probe-top-pages", purpose: "Views per page for one site.", power: "analytics:read", query, parameters },
      caller,
    );

    const window = {
      from: new Date(now.getTime() - 10 * MINUTE).toISOString(),
      to: new Date(now.getTime() + 10 * MINUTE).toISOString(),
    };
    const result = await untilLanded(
      () => registry.run("probe-top-pages", window, caller),
      (answer) => answer.rows.length >= 2,
    );
    expect(result.rows.map((row) => ({ page: row.page, views: Number(row.views) }))).toEqual([
      { page: "/docs", views: 1 },
      { page: "/pricing", views: 2 },
    ]);
    expect(result.bytesScanned).toBeGreaterThan(0);

    const estimate = await registry.estimate({ query, parameters }, window, caller);
    expect(estimate.bytes).toBeGreaterThan(0);
    expect(estimate.rowsEstimate).toBeGreaterThan(0);
    const capped = createSavedQueries({
      store: savedQueryStore(d1),
      lakehouse: () => surface as never,
      tables,
      declaredPowers: ["analytics:author"],
      authorPower: "analytics:author",
      maxAdHocBytes: 1,
      emit: async () => {},
    });
    const refused = await capped.runAdHoc({ query, parameters }, window, caller).then(
      () => "ran",
      (error: unknown) => (error instanceof PithyError ? error.payload.code : String(error)),
    );
    expect(refused).toBe("lakehouse/over_cap");

    const stats = await untilLanded(
      () => registry.stats("probe-top-pages", {}, caller),
      (answer) => answer.runs >= 1 && answer.bytesScanned > 0,
    );
    // Runs made before the views landed scanned nothing, and the log lands them first, so this waits for a run that read.
    expect(stats.runs).toBeGreaterThanOrEqual(1);
    expect(stats.bytesScanned).toBeGreaterThan(0);
    expect(connection.prepare("SELECT count(*) AS n FROM pithy_lakehouse_saved_queries").get()).toEqual({ n: 1 });
    expect(events.map((event) => event.action)).toContain("lakehouse/query_run");
  });
});
