// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { manifest, pageViews, pageViewsDaily, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET, querySuccess } from "@pithy-sh/basin/src/testing/probe";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { pithyErrorHandler } from "@pithy-sh/core/src/error/http";
import { noopLogger } from "@pithy-sh/core/src/logger/logger";
import { Hono } from "hono";
import { beforeEach, describe, expect, test } from "vitest";
import { SavedQueriesConfig, SystemSchedulesConfig } from "../config/config";
import { scheduleStore } from "../data/scheduleStore";
import { type D1Binding, lakehouseDatabase } from "../data/tables";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { queryRuns } from "../queries/runLog";
import { createLakehouse } from "../runtime/createLakehouse";
import { reconcileSystemSchedules, resolveSystemSchedules, systemScheduleId } from "../schedules/system";
import { scheduleDatabase } from "../testing/schedules";
import { servedRollupLakehouse } from "../testing/systemJobs";
import { DeletedSchedule, ScheduleList, ScheduleStatsView, ScheduleView } from "./responses";
import { registerSavedQueryRoutes } from "./routes";

const SQL_URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const tables = [pageViews, pageViewsDaily, queryRuns] as const;
const analytics = defineLakehouse({ name: "analytics", tables, schedules: true });
const lock = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_prod_analytics",
  versions: {
    format: 1,
    tables: {
      ...manifest.tables,
      queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
    },
  },
});

const create = { query: "daily-pages", target: "pageViewsDaily", cadence: { every: "daily", at: "02:15" } };

interface World {
  app: Hono<PithyHonoEnv>;
  powers: string[];
  user: { value: string | null };
  events: AuditEventInput[];
  sql: string[];
  env: Record<string, unknown>;
}
let world: World;

beforeEach(async () => {
  const db = await scheduleDatabase(new DatabaseSync(":memory:"));
  const events: AuditEventInput[] = [];
  const powers: string[] = ["analytics:read"];
  const user = { value: "user-1" as string | null };
  const sql: string[] = [];
  const fake = fakeFetch({
    method: "POST",
    url: SQL_URL,
    reply: (request) => {
      sql.push((request.body as { query: string }).query);
      return {
        json: {
          ...querySuccess,
          result: {
            ...querySuccess.result,
            schema: [],
            rows: [{ outcome: "success", runs: 2, bytesScanned: 40, rowsWritten: 9, durationMs: 5, lastRanAt: null }],
          },
        },
      };
    },
  });
  const env = { ENVIRONMENT: "prod", DB: db.d1 };
  const surface = createLakehouse(env, analytics, { lock, token: async () => "t", fetch: fake.fetch });
  const app = new Hono<PithyHonoEnv>();
  app.onError(pithyErrorHandler);
  app.use("*", async (c, next) => {
    if (user.value !== null) c.set("auth", { userId: user.value, sessionId: "s", scopes: [] });
    c.set("actingOrganization", async () => ({
      organizationId: "org-1",
      roleAllows: (power: string) => powers.includes(power),
    }));
    c.set("emit", async (event) => void events.push(event));
    c.set("log", noopLogger);
    c.set("lakehouse", { analytics: surface });
    await next();
  });
  registerSavedQueryRoutes({
    config: SavedQueriesConfig.parse({ lakehouse: "analytics", authorPower: "analytics:author" }),
    tables,
    declaredPowers: () => ["analytics:author", "analytics:read"],
    schedules: true,
  })(app);
  world = { app, powers, user, events, sql, env };
});

function send(method: string, path: string, body?: unknown) {
  return world.app.request(
    path,
    {
      method,
      ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    },
    world.env,
  );
}

async function codeOf(response: Response): Promise<string> {
  return ((await response.json()) as { error: { code: string } }).error.code;
}

async function created(): Promise<ScheduleView> {
  const response = await send("POST", "/lakehouse/schedules", create);
  expect(response.status).toBe(201);
  return ScheduleView.parse(await response.json());
}

describe("POST /schedules", () => {
  test("creates a schedule owned by the caller, answering the view its schema promises", async () => {
    const schedule = await created();
    expect(schedule).toMatchObject({
      query: "daily-pages",
      target: "pageViewsDaily",
      cadence: { every: "daily", at: "02:15" },
      window: { from: "from", to: "to" },
      organizationId: "org-1",
      owner: { kind: "person", id: "user-1", onBehalfOf: null },
      status: "active",
    });
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/schedule_created" });
  });

  test("refuses a caller without the saved query's power, and an anonymous one", async () => {
    world.powers.length = 0;
    expect(await codeOf(await send("POST", "/lakehouse/schedules", create))).toBe("lakehouse/query_not_found");
    world.user.value = null;
    expect((await send("POST", "/lakehouse/schedules", create)).status).toBe(401);
  });

  test("refuses a target that is not a declared derived table", async () => {
    const response = await send("POST", "/lakehouse/schedules", { ...create, target: "pageViews" });
    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("lakehouse/invalid_schedule");
  });

  test("a body that sets a caller-bound parameter is refused, whatever value it sends", async () => {
    const response = await send("POST", "/lakehouse/schedules", { ...create, arguments: { tenantId: "org-1" } });
    expect(response.status).toBe(400);
    expect(await codeOf(response)).toBe("lakehouse/invalid_arguments");
  });

  test("refuses a body outside the schema before anything is read", async () => {
    expect(await codeOf(await send("POST", "/lakehouse/schedules", { ...create, owner: "user-9" }))).toBe(
      "validation/invalid_input",
    );
    expect(
      await codeOf(
        await send("POST", "/lakehouse/schedules", { ...create, cadence: { every: "weekly", at: "02:15" } }),
      ),
    ).toBe("validation/invalid_input");
  });
});

describe("reading, pausing, resuming and deleting", () => {
  test("lists and reads the schedule", async () => {
    const schedule = await created();
    const list = ScheduleList.parse(await (await send("GET", "/lakehouse/schedules")).json());
    expect(list.schedules.map((each) => each.id)).toEqual([schedule.id]);
    expect(ScheduleView.parse(await (await send("GET", `/lakehouse/schedules/${schedule.id}`)).json()).id).toBe(
      schedule.id,
    );
    expect((await send("GET", "/lakehouse/schedules/not-a-uuid")).status).toBe(400);
  });

  test("pauses, then resumes as another holder of the power, who becomes the owner", async () => {
    const schedule = await created();
    const paused = ScheduleView.parse(
      await (await send("POST", `/lakehouse/schedules/${schedule.id}/pause`, {})).json(),
    );
    expect(paused).toMatchObject({ status: "paused", pausedReason: "paused" });
    world.user.value = "user-2";
    const resumed = ScheduleView.parse(
      await (await send("POST", `/lakehouse/schedules/${schedule.id}/resume`, {})).json(),
    );
    expect(resumed).toMatchObject({ status: "active", owner: { id: "user-2" } });
    expect(world.events.map((event) => event.action)).toEqual([
      "lakehouse/schedule_created",
      "lakehouse/schedule_paused",
      "lakehouse/schedule_resumed",
    ]);
  });

  test("deletes, and the schedule is gone", async () => {
    const schedule = await created();
    const response = await send("DELETE", `/lakehouse/schedules/${schedule.id}`);
    expect(DeletedSchedule.parse(await response.json())).toEqual({ id: schedule.id, deleted: true });
    expect(await codeOf(await send("GET", `/lakehouse/schedules/${schedule.id}`))).toBe("lakehouse/schedule_not_found");
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/schedule_deleted" });
  });

  test("reads a schedule's runs, bytes and rows written from the run log", async () => {
    const schedule = await created();
    const response = await send("GET", `/lakehouse/schedules/${schedule.id}/stats`);
    expect(ScheduleStatsView.parse(await response.json())).toMatchObject({
      id: schedule.id,
      runs: 2,
      bytesScanned: 40,
      rowsWritten: 9,
    });
    expect(world.sql.at(-1)).toContain(`"schedule_id" = '${schedule.id}'`);
  });
});

describe("no schedule route creates, changes or names a system job", () => {
  test("creating a schedule that names a system job is refused, and nothing is created", async () => {
    for (const named of [{ systemJob: "daily-rollup" }, { systemJobs: {} }, { materialization: "allTenantsPages" }]) {
      const response = await send("POST", "/lakehouse/schedules", { ...create, ...named });
      expect(response.status, JSON.stringify(named)).toBe(400);
    }
    const list = ScheduleList.parse(await (await send("GET", "/lakehouse/schedules")).json());
    expect(list.schedules).toEqual([]);
    expect(world.events).toEqual([]);
  });

  test("a schedule declared in code is never listed, read, paused, resumed, deleted or counted over a route", async () => {
    const store = scheduleStore(lakehouseDatabase(world.env.DB as D1Binding));
    const mine = await created();
    const [system] = resolveSystemSchedules(
      SystemSchedulesConfig.parse({
        "daily-pages": { materialization: "allTenantsPages", cadence: { every: "daily" } },
      }),
      servedRollupLakehouse,
    );
    await reconcileSystemSchedules(store, [system as NonNullable<typeof system>], new Date());
    const id = await systemScheduleId("analytics", "daily-pages");
    const list = ScheduleList.parse(await (await send("GET", "/lakehouse/schedules")).json());
    expect(list.schedules.map((each) => each.id)).toEqual([mine.id]);
    for (const [method, path] of [
      ["GET", `/lakehouse/schedules/${id}`],
      ["POST", `/lakehouse/schedules/${id}/pause`],
      ["POST", `/lakehouse/schedules/${id}/resume`],
      ["DELETE", `/lakehouse/schedules/${id}`],
      ["GET", `/lakehouse/schedules/${id}/stats`],
    ] as const) {
      const response = await send(method, path, method === "POST" ? {} : undefined);
      expect(response.status, `${method} ${path}`).toBe(404);
      expect(await codeOf(response)).toBe("lakehouse/schedule_not_found");
    }
    expect(await store.get(id)).toMatchObject({ ownerKind: "system", status: "active" });
  });
});
