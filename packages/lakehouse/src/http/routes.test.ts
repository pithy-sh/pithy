// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET, explainSuccess, querySuccess } from "@pithy-sh/basin/src/testing/probe";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { pithyErrorHandler } from "@pithy-sh/core/src/error/http";
import { noopLogger } from "@pithy-sh/core/src/logger/logger";
import { Hono } from "hono";
import type { Kysely } from "kysely";
import { beforeEach, describe, expect, test } from "vitest";
import { SavedQueriesConfig } from "../config/config";
import { lakehouseDatabase } from "../data/tables";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { queryRuns } from "../queries/runLog";
import { createLakehouse } from "../runtime/createLakehouse";
import { sqliteD1 } from "../testing/d1";
import {
  AdHocResultView,
  CostEstimateView,
  DeletedQuery,
  QueryResultView,
  QueryStatsView,
  SavedQueryList,
  SavedQueryView,
} from "./responses";
import { registerSavedQueryRoutes } from "./routes";

const SQL_URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const tables = [pageViews, queryRuns] as const;
const analytics = defineLakehouse({ name: "analytics", tables });
const lock = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_prod_analytics",
  versions: {
    format: 1,
    tables: {
      pageViews: manifest.tables.pageViews as NonNullable<(typeof manifest.tables)["pageViews"]>,
      queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
    },
  },
});

const save = {
  name: "top-pages",
  purpose: "The most viewed pages of a site in a window.",
  power: "analytics:read",
  query: {
    from: "pageViews",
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
  },
  parameters: {
    tenantId: { type: "string", description: "The site.", bind: "organization" },
    from: { type: "timestamp", description: "From." },
    to: { type: "timestamp", description: "To." },
  },
};
const window = { from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z" };

interface World {
  app: Hono<PithyHonoEnv>;
  powers: string[];
  runs: unknown[];
  events: AuditEventInput[];
  sql: string[];
  env: Record<string, unknown>;
  explainBytes: { value: number };
}
let world: World;

beforeEach(async () => {
  const connection = new DatabaseSync(":memory:");
  const d1 = sqliteD1(connection);
  await lakehouse_0001_init.up(lakehouseDatabase(d1) as unknown as Kysely<unknown>);
  await lakehouse_0002_system_schedules.up(lakehouseDatabase(d1) as unknown as Kysely<unknown>);
  const runs: unknown[] = [];
  const events: AuditEventInput[] = [];
  const powers: string[] = [];
  const sql: string[] = [];
  const explainBytes = { value: 4 * 1024 ** 3 };
  const fake = fakeFetch({
    method: "POST",
    url: SQL_URL,
    reply: (request) => {
      const text = (request.body as { query: string }).query;
      sql.push(text);
      if (text.startsWith("explain")) {
        const plan = JSON.stringify({ name: "DataSourceExec", bytes: explainBytes.value, rows_estimate: 9 });
        return { json: { ...explainSuccess, result: { ...explainSuccess.result, rows: [{ plan }] } } };
      }
      return {
        json: {
          ...querySuccess,
          result: { ...querySuccess.result, schema: [], rows: [{ page: "/pricing", views: 3 }] },
        },
      };
    },
  });
  const env = {
    ENVIRONMENT: "prod",
    DB: d1,
    LAKEHOUSE_ANALYTICS_QUERY_RUNS: { send: async (rows: unknown[]) => void runs.push(...rows) },
  };
  const surface = createLakehouse(env, analytics, { lock, token: async () => "t", fetch: fake.fetch });

  const app = new Hono<PithyHonoEnv>();
  app.onError(pithyErrorHandler);
  app.use("*", async (c, next) => {
    c.set("auth", { userId: "user-1", sessionId: "s", scopes: [] });
    c.set("actingOrganization", async () => ({
      organizationId: "site-1",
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
  })(app);
  world = { app, powers, runs, events, sql, env, explainBytes };
});

function send(path: string, method: string, body?: unknown) {
  return world.app.request(
    path,
    body === undefined
      ? { method }
      : { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
    world.env,
  );
}
const post = (path: string, body: unknown) => send(path, "POST", body);
const get = (path: string) => send(path, "GET");

async function code(response: Response): Promise<string> {
  return ((await response.json()) as { error?: { code?: string }; code?: string }).error?.code ?? "none";
}

describe("the saved-query routes", () => {
  test("saving is gated on the author power by describeRoute", async () => {
    expect((await post("/lakehouse/queries", save)).status).toBe(403);
  });

  test("saves a query and answers with the record, an agent's included", async () => {
    world.powers.push("analytics:author");
    const response = await post("/lakehouse/queries", { ...save, agent: { id: "explorer" } });
    expect(response.status).toBe(201);
    const view = SavedQueryView.parse(await response.json());
    expect(view).toMatchObject({
      name: "top-pages",
      power: "analytics:read",
      createdBy: { kind: "agent", id: "explorer", onBehalfOf: "user-1" },
    });
  });

  test("a record naming an undeclared power is refused at save", async () => {
    world.powers.push("analytics:author");
    const response = await post("/lakehouse/queries", { ...save, power: "analytics:nope" });
    expect(response.status).toBe(400);
    expect(await code(response)).toBe("lakehouse/undeclared_power");
  });

  describe("once saved", () => {
    beforeEach(async () => {
      world.powers.push("analytics:author");
      expect((await post("/lakehouse/queries", save)).status).toBe(201);
      world.powers.length = 0;
      world.events.length = 0;
    });

    test("runs by name with the arguments in a POST body, gated on the record's power", async () => {
      const refused = await post("/lakehouse/queries/top-pages/run", { arguments: window });
      expect(refused.status).toBe(404);
      world.powers.push("analytics:read");
      const response = await post("/lakehouse/queries/top-pages/run", { arguments: window });
      expect(response.status).toBe(200);
      expect(QueryResultView.parse(await response.json())).toMatchObject({
        rows: [{ page: "/pricing", views: 3 }],
        bytesScanned: 14243,
      });
      expect(world.sql[0]).toContain(`"tenant_id" = 'site-1'`);
      expect(world.runs).toEqual([expect.objectContaining({ query_name: "top-pages", bytes_scanned: 14243 })]);
      expect(world.events.map((event) => event.action)).toEqual(["lakehouse/query_run"]);
    });

    test("a body that sets the caller-bound tenant is refused", async () => {
      world.powers.push("analytics:read");
      const response = await post("/lakehouse/queries/top-pages/run", { arguments: { ...window, tenantId: "site-2" } });
      expect(response.status).toBe(400);
      expect(await code(response)).toBe("lakehouse/invalid_arguments");
      expect(world.sql).toEqual([]);
    });

    test("a caller-bound parameter takes the signed-in person, whatever agent the body names", async () => {
      world.powers.push("analytics:author", "analytics:read");
      const mine = {
        ...save,
        name: "my-pages",
        query: {
          ...save.query,
          where: [...save.query.where, { column: "sessionId", op: "=", value: { param: "me" } }],
        },
        parameters: { ...save.parameters, me: { type: "string", description: "Who.", bind: "caller" } },
      };
      expect((await post("/lakehouse/queries", mine)).status).toBe(201);
      const response = await post("/lakehouse/queries/my-pages/run", { arguments: window, agent: { id: "user-2" } });
      expect(response.status).toBe(200);
      expect(world.sql.at(-1)).toContain(`"session_id" = 'user-1'`);
      expect(world.sql.join("\n")).not.toContain("'user-2'");
    });

    test("lists, reads and counts what the caller may see", async () => {
      world.powers.push("analytics:read");
      const list = SavedQueryList.parse(await (await get("/lakehouse/queries")).json());
      expect(list.queries.map((each) => each.name)).toEqual(["top-pages"]);
      expect(SavedQueryView.parse(await (await get("/lakehouse/queries/top-pages")).json()).name).toBe("top-pages");
      const stats = QueryStatsView.parse(
        await (await get("/lakehouse/queries/top-pages/stats?from=2026-11-01T00:00:00Z")).json(),
      );
      expect(stats).toMatchObject({ name: "top-pages", runs: 0, lastRanAt: null });
      expect(world.sql.at(-1)).toContain(`"ran_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`);
    });

    test("changes and deletes, each under the author power", async () => {
      expect((await send("/lakehouse/queries/top-pages", "DELETE")).status).toBe(403);
      world.powers.push("analytics:author");
      const { name: _name, ...fields } = save;
      const changed = await send("/lakehouse/queries/top-pages", "PUT", { ...fields, purpose: "Changed." });
      expect(SavedQueryView.parse(await changed.json()).purpose).toBe("Changed.");
      const deleted = await send("/lakehouse/queries/top-pages", "DELETE");
      expect(DeletedQuery.parse(await deleted.json())).toEqual({ name: "top-pages", deleted: true });
      expect(world.events.map((event) => event.action)).toEqual(["lakehouse/query_updated", "lakehouse/query_deleted"]);
    });
  });

  test("the ad-hoc path estimates, and refuses above the cap with nothing run", async () => {
    world.powers.push("analytics:author");
    const body = { query: save.query, parameters: save.parameters, arguments: window };
    const estimate = CostEstimateView.parse(await (await post("/lakehouse/adhoc/estimate", body)).json());
    expect(estimate).toEqual({ bytes: 4 * 1024 ** 3, rowsEstimate: 9, cap: 1024 ** 3 });
    const refused = await post("/lakehouse/adhoc/run", body);
    expect(refused.status).toBe(400);
    expect(await code(refused)).toBe("lakehouse/over_cap");
    expect(world.sql.every((each) => each.startsWith("explain"))).toBe(true);
    expect(world.runs).toEqual([]);
  });

  test("an ad-hoc run under the cap answers with its rows and its estimate, audited with its statement", async () => {
    world.powers.push("analytics:author");
    world.explainBytes.value = 2048;
    const body = { query: save.query, parameters: save.parameters, arguments: window };
    const response = await post("/lakehouse/adhoc/run", body);
    expect(response.status).toBe(200);
    expect(AdHocResultView.parse(await response.json())).toMatchObject({
      rows: [{ page: "/pricing", views: 3 }],
      estimate: { bytes: 2048, rowsEstimate: 9, cap: 1024 ** 3 },
    });
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/adhoc_run", outcome: "success" });
    expect(String(world.events.at(-1)?.metadata?.statement)).toContain(`"tenant_id" = 'site-1'`);
    expect(world.runs).toEqual([expect.objectContaining({ kind: "adhoc" })]);
  });

  test("an unauthenticated caller is refused before the body is read", async () => {
    const anonymous = new Hono<PithyHonoEnv>();
    anonymous.onError(pithyErrorHandler);
    anonymous.use("*", async (c, next) => {
      c.set("auth", null);
      await next();
    });
    registerSavedQueryRoutes({
      config: SavedQueriesConfig.parse({ lakehouse: "analytics", authorPower: "analytics:author" }),
      tables,
      declaredPowers: () => [],
    })(anonymous);
    const response = await anonymous.request("/lakehouse/queries/top-pages/run", { method: "POST", body: "{" });
    expect(response.status).toBe(401);
  });
});

describe("no saved-query route names a system job", () => {
  test("saving, changing, running and both ad-hoc routes refuse a body naming one, and nothing is sent or stored", async () => {
    world.powers.push("analytics:author");
    const job = { systemJob: "daily-rollup" };
    expect((await post("/lakehouse/queries", { ...save, ...job })).status).toBe(400);
    expect((await post("/lakehouse/queries", { ...save, query: { ...save.query, ...job } })).status).toBe(400);
    expect((await post("/lakehouse/queries", save)).status).toBe(201);
    const { name: _name, ...fields } = save;
    expect((await send("/lakehouse/queries/top-pages", "PUT", { ...fields, ...job })).status).toBe(400);
    expect((await post("/lakehouse/queries/top-pages/run", { arguments: window, ...job })).status).toBe(400);
    const adHoc = { query: save.query, parameters: save.parameters, arguments: window };
    for (const path of ["/lakehouse/adhoc/run", "/lakehouse/adhoc/estimate"]) {
      expect((await post(path, { ...adHoc, ...job })).status, path).toBe(400);
      expect((await post(path, { ...adHoc, query: { ...save.query, ...job } })).status, path).toBe(400);
    }
    expect(world.sql).toEqual([]);
    expect(world.runs).toEqual([]);
    const stored = (await (await get("/lakehouse/queries/top-pages")).json()) as { query: object };
    expect(JSON.stringify(stored)).not.toContain("systemJob");
  });
});
