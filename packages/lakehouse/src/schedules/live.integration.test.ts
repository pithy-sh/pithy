// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import type { Materialization } from "@pithy-sh/basin/src/materialize/materialize";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { sync as basinSync } from "@pithy-sh/basin/src/sync/sync";
import { defineTable, HOUR, MINUTE, type Table } from "@pithy-sh/basin/src/table/define";
import { deleteLiveBucket } from "@pithy-sh/basin/src/testing/liveBucket";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { scheduleStore } from "../data/scheduleStore";
import { savedQueryStore } from "../data/store";
import { lakehouseDatabase } from "../data/tables";
import { windowLedger } from "../data/windowLedger";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { basinTarget } from "../ops/target";
import { lakehousePurge } from "../purge/contribution";
import type { AnyTables } from "../queries/compile";
import { ParameterDeclarations } from "../queries/declarations";
import { QUERY_RUNS_NAMESPACE } from "../queries/names";
import { createSavedQueries, type QueryCaller, type QueryLakehouse } from "../queries/registry";
import { type QueryRun, queryRuns } from "../queries/runLog";
import { QuerySpec } from "../queries/spec";
import { createLakehouse } from "../runtime/createLakehouse";
import { sqliteD1 } from "../testing/d1";
import { latestDueStart } from "./cadence";
import { ownerCheck } from "./owner";
import { createSchedules } from "./registry";
import { runSchedule, type ScheduleStep, type StepRetries } from "./run";
import type { ScheduleRunParams } from "./specs";
import { tickSchedules } from "./tick";

/**
 * A daily per-tenant, per-page rollup on a schedule, end to end against a real Basin account. It runs only when
 * `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set; the token needs R2 Storage Edit, Basin Catalog Edit, Basin
 * SQL Read and Basin Pipelines Edit and Send, as the runtime token of a lakehouse with `schedules: true` would. It
 * makes one bucket named `pithy-global-basin-probe-*` and streams, sinks and pipelines named
 * `pithy_global_basin_probe_*`, lands yesterday's page views for two sites, saves the rollup, schedules it daily for
 * one site, ticks, runs the tick's one window through the Workflow's own step bodies, reads the derived table and the
 * run log back, reruns the window, and erases the owner's runs through the purge. Everything is deleted at the end.
 *
 * What it cannot run is the Workflow engine itself: the tick's start goes to a recording stand-in for the run
 * binding, and each step runs in process with the retry policy the platform would apply.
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
    sessionId: z.string().describe("The visit."),
    page: z.string().describe("The path."),
    occurredAt: z.date().describe("When."),
  })
  .describe("One page view.");
const views = defineTable({
  name: "pithyGlobalBasinProbeViews",
  namespace: NAMESPACE,
  schema: View,
  timeField: "occurredAt",
  tenantField: "tenantId",
  // Yesterday's views are sent today, so a read bounded on yesterday reaches them only inside this lateness.
  maxLateness: 48 * HOUR,
});

const Daily = z
  .object({
    tenantId: z.string().describe("The site."),
    page: z.string().describe("The path."),
    day: z.date().describe("The UTC day."),
    views: z.int().describe("Views that day."),
    sessions: z.int().describe("Distinct visits that day."),
  })
  .describe("One page's views on one day.");
const daily = defineTable({
  name: "pithyGlobalBasinProbeDaily",
  namespace: NAMESPACE,
  schema: Daily,
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

const tables = [views, daily, queryRuns] as const;
const analytics = defineLakehouse({ name: "analytics", tables, schedules: true });

/** A step that runs each body in process, retrying a throw as the platform would under the step's policy. */
function inProcessStep(): ScheduleStep {
  return {
    async do<T>(_name: string, policy: StepRetries | (() => Promise<T>), body?: () => Promise<T>): Promise<T> {
      const fn = typeof policy === "function" ? policy : (body as () => Promise<T>);
      const limit = typeof policy === "function" ? 0 : policy.retries.limit;
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await fn();
        } catch (error) {
          if (attempt >= limit) throw error;
          await sleep(5_000);
        }
      }
    },
  } as ScheduleStep;
}

/** Ask until `done`, riding out a table whose first rows have not landed. */
async function until<T>(work: () => Promise<T>, done: (value: T) => boolean): Promise<T> {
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

describe.skipIf(!live)("live scheduled rollup", () => {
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
    await deleteLiveBucket({ accountId: ACCOUNT as string, token: TOKEN as string, bucket: BUCKET });
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
  });

  it("runs a daily per-tenant, per-page rollup on a schedule, as its owner, within its ceiling", async () => {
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
    const entry = lock.environments.prod?.analytics;
    if (entry === undefined) throw new Error("no lock entry");
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, { lock, token: async () => TOKEN as string });

    // Yesterday, UTC: the window a daily schedule at 00:00 runs first.
    const start = latestDueStart("daily", 0, new Date());
    const noon = new Date(start.getTime() + 12 * 60 * MINUTE);
    await surface.pithyGlobalBasinProbeViews.insert([
      { tenantId: "site-a", sessionId: "s1", page: "/pricing", occurredAt: noon },
      { tenantId: "site-a", sessionId: "s2", page: "/pricing", occurredAt: noon },
      { tenantId: "site-a", sessionId: "s1", page: "/docs", occurredAt: noon },
      { tenantId: "site-b", sessionId: "s9", page: "/pricing", occurredAt: noon },
    ]);

    const connection = new DatabaseSync(":memory:");
    const d1 = sqliteD1(connection);
    const db = lakehouseDatabase(d1);
    await lakehouse_0001_init.up(db as unknown as Kysely<unknown>);
    await lakehouse_0002_system_schedules.up(db as unknown as Kysely<unknown>);
    const events: AuditEventInput[] = [];
    const emit = async (event: AuditEventInput) => void events.push(event);
    const owner: QueryCaller = {
      principal: { kind: "person", id: "user-1", onBehalfOf: null },
      organizationId: "site-a",
      roleAllows: (power) => power === "analytics:read",
    };
    const registry = createSavedQueries({
      store: savedQueryStore(db),
      lakehouse: () => surface as unknown as QueryLakehouse,
      tables,
      declaredPowers: ["analytics:author", "analytics:read"],
      authorPower: "analytics:author",
      maxAdHocBytes: 1024 ** 3,
      emit,
    });
    await registry.save(
      {
        name: "probe-daily-pages",
        purpose: "Each page's views and visits on one day, for one site.",
        power: "analytics:read",
        maxBytesScanned: 1024 ** 3,
        parameters: ParameterDeclarations.parse({
          tenantId: { type: "string", description: "The site.", bind: "organization" },
          from: { type: "timestamp", description: "The window's first instant." },
          to: { type: "timestamp", description: "The instant after the window." },
        }),
        query: QuerySpec.parse({
          from: "pithyGlobalBasinProbeViews",
          select: [
            { kind: "column", column: "tenantId" },
            { kind: "column", column: "page" },
            { kind: "parameter", param: "from", as: "day" },
            { kind: "aggregate", fn: "count", as: "views" },
            { kind: "aggregate", fn: "countDistinct", column: "sessionId", as: "sessions" },
          ],
          where: [
            { column: "tenantId", op: "=", value: { param: "tenantId" } },
            { column: "occurredAt", op: ">=", value: { param: "from" } },
            { column: "occurredAt", op: "<", value: { param: "to" } },
          ],
          groupBy: ["tenantId", "page"],
        }),
      },
      { ...owner, roleAllows: () => true },
    );

    const schedules = createSchedules({
      schedules: scheduleStore(db),
      queries: savedQueryStore(db),
      tables,
      authorPower: "analytics:author",
      emit,
      db: () => surface.db as unknown as Kysely<AnyTables>,
    });
    const schedule = await schedules.create(
      { query: "probe-daily-pages", target: "pithyGlobalBasinProbeDaily", cadence: { every: "daily", at: "00:00" } },
      owner,
    );
    const tight = await schedules.create(
      {
        query: "probe-daily-pages",
        target: "pithyGlobalBasinProbeDaily",
        cadence: { every: "daily", at: "00:00" },
        maxBytesScanned: 1,
      },
      owner,
    );

    // The tick: one run per due schedule and window, and a second firing starts none.
    const started = new Map<string, ScheduleRunParams>();
    const tick = () =>
      tickSchedules(
        {
          schedules: scheduleStore(db),
          windows: windowLedger(d1),
          start: async (id, params) => {
            if (started.has(id)) return "exists";
            started.set(id, params);
            return "started";
          },
        },
        { do: (_name, fn) => fn() },
      );
    expect(await tick()).toEqual({ started: 2, existing: 0, skipped: 0 });
    expect(await tick()).toEqual({ started: 0, existing: 2, skipped: 0 });
    const window = [...started.values()].find((params) => params.scheduleId === schedule.id);
    expect(window).toEqual({
      scheduleId: schedule.id,
      windowStart: start.toISOString(),
      windowEnd: new Date(start.getTime() + 24 * 60 * MINUTE).toISOString(),
      attempt: 1,
    });

    // The views land about two minutes after insert.
    await until(
      async () =>
        (await surface.pithyGlobalBasinProbeViews
          .query()
          .select((eb) => eb.fn.countAll<number>().as("n"))
          .where("tenantId", "=", "site-a")
          .where("occurredAt", ">=", start)
          .where("occurredAt", "<", new Date(start.getTime() + 24 * 60 * MINUTE))
          .execute()) as { n: number }[],
      (rows) => Number(rows[0]?.n ?? 0) >= 3,
    );

    // The run, through the Workflow's step bodies, with the runtime token's Basin Catalog Write and R2 Write.
    const target = basinTarget({ definition: analytics, entry, token: TOKEN as string });
    const log = surface as unknown as QueryLakehouse;
    const appended: QueryRun[] = [];
    const recording: QueryLakehouse = {
      db: log.db,
      execute: (query) => log.execute(query),
      compile: (query) => log.compile(query),
      queryRuns: {
        insert: async (rows) => {
          appended.push(...rows);
          return log.queryRuns.insert(rows);
        },
      },
    };
    const deps = {
      schedules: scheduleStore(db),
      windows: windowLedger(d1),
      queries: savedQueryStore(db),
      tables,
      owner: ownerCheck({
        env: {},
        standing: async () => ({
          state: "member" as const,
          acting: { organizationId: "site-a", roleAllows: (power: string) => power === "analytics:read" },
        }),
      }),
      lakehouse: () => recording,
      materialize: (materialization: Materialization, into: Table) =>
        target.basin.materialize(materialization, { into, params: {} as never }),
      emit,
    };
    const outcome = await runSchedule(deps, inProcessStep(), Error, window as ScheduleRunParams);
    expect(outcome).toMatchObject({ outcome: "success", rowsWritten: 2 });

    const rollup = async () =>
      (
        (await surface.pithyGlobalBasinProbeDaily
          .query()
          .select(["page", "views", "sessions", "day"])
          .where("tenantId", "=", "site-a")
          .where("day", ">=", start)
          .where("day", "<", new Date(start.getTime() + 24 * 60 * MINUTE))
          .orderBy("page")
          .execute()) as { page: string; views: number; sessions: number; day: Date }[]
      ).map((row) => ({
        page: row.page,
        views: Number(row.views),
        sessions: Number(row.sessions),
        day: new Date(row.day),
      }));
    expect(await rollup()).toEqual([
      { page: "/docs", views: 1, sessions: 1, day: start },
      { page: "/pricing", views: 2, sessions: 2, day: start },
    ]);

    // The window's instance run again finds it settled in the ledger, and writes nothing.
    expect(await runSchedule(deps, inProcessStep(), Error, window as ScheduleRunParams)).toEqual({
      outcome: "idle",
      reason: "superseded",
    });
    expect(await rollup()).toHaveLength(2);

    // The schedule whose own ceiling is one byte is refused at its estimate, recorded, and still runs.
    const tightWindow = [...started.values()].find((params) => params.scheduleId === tight.id) as ScheduleRunParams;
    expect(await runSchedule(deps, inProcessStep(), Error, tightWindow)).toEqual({
      outcome: "refused",
      reason: "over_ceiling",
    });

    // Each run appended one row to the run log, read back from Basin as the schedule's stats.
    const stats = await until(
      () => schedules.stats(schedule.id, {}, owner),
      (answer) => answer.runs >= 1,
    );
    expect(stats).toMatchObject({ runs: 1, failures: 0, rowsWritten: 2 });
    expect(stats.bytesScanned).toBeGreaterThan(0);

    // An append retried after Basin took it lands a second copy under the same run id; stats still count one run.
    const succeeded = appended.find((row) => row.scheduleId === schedule.id) as QueryRun;
    await log.queryRuns.insert([succeeded]);
    const copies = await until(
      async () =>
        Number(
          (
            (await (log.db as Kysely<AnyTables>)
              .selectFrom("queryRuns")
              .select((eb) => eb.fn.countAll<number>().as("n"))
              .where("runId", "=", succeeded.runId)
              .execute()) as { n: number }[]
          )[0]?.n ?? 0,
        ),
      (n) => n >= 2,
    );
    expect(copies).toBe(2);
    expect(await schedules.stats(schedule.id, {}, owner)).toMatchObject({ runs: 1, rowsWritten: 2 });
    const refused = await until(
      () => schedules.stats(tight.id, {}, owner),
      (answer) => answer.refused >= 1,
    );
    expect(refused).toMatchObject({ runs: 0, refused: 1 });
    expect(events.filter((event) => event.action === "lakehouse/schedule_run").map((event) => event.outcome)).toEqual([
      "success",
      "denied",
    ]);

    // The account purge erases the owner's runs from the run log, through erase(), on Basin.
    const purge = lakehousePurge({
      definition: analytics,
      lock,
      surface: () => surface,
      token: async () => TOKEN as string,
    }).find((each) => each.step === "runs");
    if (purge?.erase === undefined || purge.export === undefined) throw new Error("no run-log purge step");
    const context = { subject: { type: "user" as const, id: "user-1" }, env: { ENVIRONMENT: "prod" } };
    expect(((await purge.export(context)).runs as unknown[]).length).toBe(3);
    await purge.erase(context);
    expect((await purge.export(context)).runs).toEqual([]);
  });
});
