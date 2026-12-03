// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { gameEvents, manifest, PageView, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { ACCOUNT, BUCKET, querySuccess } from "@pithy-sh/basin/src/testing/probe";
import { profilePermissions, resolveTokenProfiles } from "@pithy-sh/cloudflare/src/tokens/profiles";
import { RUNTIME_TOKEN_SECRET } from "@pithy-sh/cloudflare/src/tokens/runtime";
import { type Capability, defineCapability, type PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { CapabilityManifest } from "@pithy-sh/core/src/capability/manifest";
import { createBackend } from "@pithy-sh/core/src/createBackend";
import { pithyErrorHandler } from "@pithy-sh/core/src/error/http";
import type { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { mountRoutes } from "@pithy-sh/core/src/http/lazyRoutes";
import { noopLogger } from "@pithy-sh/core/src/logger/logger";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { stubSecrets } from "@pithy-sh/secrets/src/test-utils/secretFixtures";
import { Hono } from "hono";
import type { Kysely } from "kysely";
import { afterEach, describe, expect, expectTypeOf, test, vi } from "vitest";
import { isLakehouseCapability, LAKEHOUSE_MIGRATION_ORDER, lakehouse } from "./capability";
import { lakehouseDatabase } from "./data/tables";
import { defineLakehouse } from "./define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "./lock/lockfile";
import { lakehouse_0001_init } from "./migrations/0001_init";
import { queryRuns } from "./queries/runLog";
import { createLakehouse } from "./runtime/createLakehouse";
import { lakehouseSecretsRegistry } from "./secret/registry";
import { sqliteD1 } from "./testing/d1";
import { ROLLUP_JOB, rollupLakehouse } from "./testing/systemJobs";
import { PACKAGE_VERSION } from "./version.generated";

afterEach(() => {
  resetSharedSecrets();
  vi.unstubAllGlobals();
});

/** Stands in for the secrets capability `dependsOn` names; the token itself is stubbed. */
const secretsStandIn = defineCapability({ name: "secrets", requiredBindings: [] });

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const telemetry = defineLakehouse({ name: "telemetry", tables: [gameEvents] });
const entry = { accountId: ACCOUNT, bucket: BUCKET, prefix: "shop_prod_analytics", versions: manifest };
const lock = withLockEntry(withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", entry), "prod", "telemetry", {
  ...entry,
  prefix: "shop_prod_telemetry",
});

const view = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/pricing",
  pageType: "pricing",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date(),
};

describe("lakehouse()", () => {
  test("declares its version, the secrets it depends on, and the token keys it adds", () => {
    const capability = lakehouse({ lakehouses: [analytics], lock });
    expect(capability.name).toBe("lakehouse");
    expect(capability.version).toBe(PACKAGE_VERSION);
    expect(capability.dependsOn).toEqual(["secrets"]);
    expect(capability.requiredBindings).toEqual([]);
    expect(capability.runtimePermissions).toEqual(["basin-sql:read", "r2:read", "pipelines:send"]);
    expect(capability.runtimePermissions).not.toContain("r2:write");
    expect(capability.ciPermissions).toEqual([
      "basin-sql:read",
      "r2:write",
      "basin-catalog:write",
      "pipelines:write",
      "pipelines:send",
    ]);
    expect(Object.keys(capability.secretRegistry ?? {})).toEqual([RUNTIME_TOKEN_SECRET]);
    expect(isLakehouseCapability(capability)).toBe(true);
    expect(capability.lakehouseConfig.lock).toEqual(lock);
  });

  test("the query token is minted at R2 Read, the narrowest storage level, and never R2 Write", () => {
    const runtime = resolveTokenProfiles([lakehouse({ lakehouses: [analytics], lock })]).runtime;
    if (runtime === undefined) throw new Error("lakehouse composes a runtime token");
    expect(runtime.permissions).toEqual(["basin-sql:read", "r2:read", "pipelines:send"]);
    // The mint request itself: one account-scoped policy, and no write group on R2 in it.
    const [policy, ...rest] = profilePermissions(runtime, ACCOUNT);
    expect(rest).toEqual([]);
    expect(policy?.permissionGroupNames).toEqual(["Workers R2 SQL Read", "Workers R2 Storage Read", "Pipelines Send"]);
    expect(policy?.resources).toEqual({ [`com.cloudflare.api.account.${ACCOUNT}`]: "*" });
    expect(policy?.permissionGroupNames.some((name) => /Write|Edit/.test(name))).toBe(false);
  });

  test("refuses two lakehouses with one name, and a lockfile that does not validate", () => {
    const codeOf = (run: () => unknown) => {
      try {
        run();
      } catch (error) {
        return (error as PithyError).payload.code;
      }
      return undefined;
    };
    expect(codeOf(() => lakehouse({ lakehouses: [analytics, analytics] }))).toBe("lakehouse/invalid_config");
    expect(codeOf(() => lakehouse({ lakehouses: [analytics], lock: { format: 2 } }))).toBe("lakehouse/invalid_config");
  });
});

describe("the manifest", () => {
  test("says when to enable it in terms of the tables, never the word lakehouse", () => {
    const manifest = CapabilityManifest.parse(
      JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "pithy.manifest.json"), "utf8")),
    );
    expect(manifest.whenToEnable).toMatch(/event and telemetry tables/);
    expect(manifest.whenToEnable).not.toMatch(/lakehouse/i);
  });
});

describe("stream binding names across lakehouses", () => {
  test("refuses two tables whose stream bindings share one name, naming both", () => {
    const pages = defineLakehouse({
      name: "analyticsPage",
      tables: [defineTable({ name: "views", namespace: "analytics", schema: PageView, timeField: "occurredAt" })],
    });
    let failure: PithyError | undefined;
    try {
      lakehouse({ lakehouses: [analytics, pages] });
    } catch (error) {
      failure = error as PithyError;
    }
    expect(failure?.payload.code).toBe("lakehouse/invalid_config");
    expect(failure?.payload.message).toMatch(/LAKEHOUSE_ANALYTICS_PAGE_VIEWS/);
    expect(failure?.payload.message).toMatch(/analytics\.pageViews/);
    expect(failure?.payload.message).toMatch(/analyticsPage\.views/);
  });
});

describe("c.var.lakehouse through createBackend", () => {
  test("serves one typed surface per named lakehouse, and a write lands through its own binding", async () => {
    const sent: Record<string, unknown[]> = { views: [], games: [] };
    const app = createBackend({
      capabilities: [secretsStandIn, lakehouse({ lakehouses: [analytics, telemetry], lock })],
    });
    app.post("/views", async (c) => {
      expectTypeOf(c.var.lakehouse.analytics.pageViews.insert).parameter(0).toEqualTypeOf<
        readonly {
          tenantId: string;
          sessionId: string;
          page: string;
          pageType: string;
          referrerHost: string | null;
          utmSource: string | null;
          occurredAt: Date;
        }[]
      >();
      const result = await c.var.lakehouse.analytics.pageViews.insert([view]);
      await c.var.lakehouse.telemetry.gameEvents.insert([
        { playerId: "p1", score: 3, mode: null, occurredAt: new Date() },
      ]);
      return c.json({ committed: result.committed, names: Object.keys(c.var.lakehouse) });
    });
    const response = await app.request(
      "/views",
      { method: "POST" },
      {
        ENVIRONMENT: "prod",
        LAKEHOUSE_ANALYTICS_PAGE_VIEWS: { send: async (rows: unknown[]) => sent.views?.push(...rows) },
        LAKEHOUSE_TELEMETRY_GAME_EVENTS: { send: async (rows: unknown[]) => sent.games?.push(...rows) },
      },
    );
    expect(await response.json()).toEqual({ committed: 1, names: ["analytics", "telemetry"] });
    expect(sent.views).toHaveLength(1);
    expect(sent.games).toHaveLength(1);
  });

  test("reads take the runtime token through the secrets reader", async () => {
    stubSecrets(lakehouseSecretsRegistry, { [RUNTIME_TOKEN_SECRET]: "runtime-token" });
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      seen.push(new Headers(init.headers).get("authorization") ?? "");
      return Response.json({
        ...querySuccess,
        result: {
          ...querySuccess.result,
          schema: [{ name: "page", descriptor: { type: { name: "string" }, nullable: false } }],
          rows: [{ page: "/pricing" }],
        },
      });
    });
    const app = createBackend({ capabilities: [secretsStandIn, lakehouse({ lakehouses: [analytics], lock })] });
    app.get("/top", async (c) => {
      const rows = await c.var.lakehouse.analytics.pageViews
        .query()
        .select("page")
        .where("tenantId", "=", "site-1")
        .where("occurredAt", ">=", new Date("2026-11-01T00:00:00Z"))
        .where("occurredAt", "<", new Date("2026-11-02T00:00:00Z"))
        .execute();
      return c.json(rows);
    });
    const response = await app.request("/top", {}, { ENVIRONMENT: "prod" });
    expect(await response.json()).toEqual([{ page: "/pricing" }]);
    expect(seen).toEqual(["Bearer runtime-token"]);
  });

  test("a refused query reaches the wire as lakehouse/query_refused, never a Basin error", async () => {
    const app = createBackend({ capabilities: [secretsStandIn, lakehouse({ lakehouses: [analytics], lock })] });
    app.get("/top", async (c) => c.json(await c.var.lakehouse.analytics.pageViews.query().select("page").execute()));
    const response = await app.request("/top", {}, { ENVIRONMENT: "prod" });
    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).toContain("lakehouse/query_refused");
  });

  test("a Worker composing no lakehouse serves an empty registry", async () => {
    const app = createBackend({ capabilities: [] });
    app.get("/", (c) => c.json(Object.keys(c.var.lakehouse as object)));
    expect(await (await app.request("/", {}, {})).json()).toEqual([]);
  });
});

describe("lakehouse({ systemJobs })", () => {
  const systemJobs = { "daily-rollup": { tables: ["pageViews"], tenants: "all" as const } };
  const crossTenant = (c: { var: { lakehouse: Record<string, unknown> } }, job: string) =>
    (c.var.lakehouse.analytics as { db: Kysely<never> }).db
      .selectFrom("pageViews" as never)
      .select("page" as never)
      .where("occurredAt" as never, ">=", new Date("2026-11-01T00:00:00Z") as never)
      .where("occurredAt" as never, "<", new Date("2026-11-02T00:00:00Z") as never)
      .$systemJob(job)
      .execute();

  test("hands each served lakehouse its jobs, and the Basin behind c.var reads across tenants under one", async () => {
    stubSecrets(lakehouseSecretsRegistry, { [RUNTIME_TOKEN_SECRET]: "runtime-token" });
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent.push(String((JSON.parse(String(init.body)) as { query: string }).query));
      return Response.json({
        ...querySuccess,
        result: {
          ...querySuccess.result,
          schema: [{ name: "page", descriptor: { type: { name: "string" }, nullable: false } }],
          rows: [{ page: "/" }],
        },
      });
    });
    const capability = lakehouse({ lakehouses: [analytics], lock, systemJobs });
    expect(capability.lakehouseConfig.lakehouses[0]?.systemJobs).toEqual({
      "daily-rollup": { tables: ["pageViews"], tenants: "all" },
    });
    const app = createBackend({ capabilities: [secretsStandIn, capability] });
    app.get("/all", async (c) => c.json(await crossTenant(c as never, "daily-rollup")));
    app.get("/undeclared", async (c) => c.json(await crossTenant(c as never, "everything")));
    expect(await (await app.request("/all", {}, { ENVIRONMENT: "prod" })).json()).toEqual([{ page: "/" }]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain('"tenant_id" =');
    const refused = await app.request("/undeclared", {}, { ENVIRONMENT: "prod" });
    expect(JSON.stringify(await refused.json())).toContain("lakehouse/query_refused");
    expect(sent).toHaveLength(1);
  });

  test("without jobs, a cross-tenant read is refused before anything is sent", async () => {
    const sent: unknown[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      sent.push(url);
      return Response.json({});
    });
    const app = createBackend({ capabilities: [secretsStandIn, lakehouse({ lakehouses: [analytics], lock })] });
    app.get("/all", async (c) => c.json(await crossTenant(c as never, "daily-rollup")));
    const response = await app.request("/all", {}, { ENVIRONMENT: "prod" });
    expect(JSON.stringify(await response.json())).toContain("lakehouse/query_refused");
    expect(sent).toEqual([]);
  });

  test("refuses at config time a job naming a table its lakehouse does not declare", () => {
    expect(() =>
      lakehouse({
        lakehouses: [analytics],
        lock,
        systemJobs: { "daily-rollup": { tables: ["visits"], tenants: "all" } },
      }),
    ).toThrow(/visits/);
  });
});

describe("schedules: true", () => {
  test("a lakehouse that schedules widens the runtime token with Basin Catalog Write and R2 Write", () => {
    const scheduling = defineLakehouse({ name: "analytics", tables: [pageViews], schedules: true });
    expect(scheduling.schedules).toBe(true);
    const capability = lakehouse({ lakehouses: [scheduling, telemetry], lock });
    expect(capability.runtimePermissions).toEqual([
      "basin-sql:read",
      "r2:read",
      "pipelines:send",
      "basin-catalog:write",
      "r2:write",
    ]);
    const declared = capability.secretRegistry?.[RUNTIME_TOKEN_SECRET] as { origin?: { needs?: unknown } };
    expect(declared.origin?.needs).toEqual({ cloudflare: capability.runtimePermissions });
  });

  test("every other lakehouse keeps R2 Read, and the runtime profile carries no write", () => {
    expect(defineLakehouse({ name: "analytics", tables: [pageViews] }).schedules).toBe(false);
    const plain = resolveTokenProfiles([lakehouse({ lakehouses: [analytics, telemetry], lock })]);
    expect(plain.runtime?.permissions).toEqual(["basin-sql:read", "r2:read", "pipelines:send"]);
    const scheduling = defineLakehouse({ name: "analytics", tables: [pageViews], schedules: true });
    const widened = resolveTokenProfiles([lakehouse({ lakehouses: [scheduling], lock })]);
    expect(widened.runtime?.permissions).toEqual(expect.arrayContaining(["basin-catalog:write", "r2:write"]));
  });
});

describe("lakehouse({ queries })", () => {
  const withLog = defineLakehouse({ name: "analytics", tables: [pageViews, queryRuns] });
  const queries = { lakehouse: "analytics", authorPower: "analytics:author" };
  const tenancy = (powers: readonly string[]) =>
    Object.assign(defineCapability({ name: "organization", requiredBindings: [] }), {
      organizationRoles: { powers },
    }) as Capability;

  test("without queries, mounts no route and needs no D1", () => {
    const capability = lakehouse({ lakehouses: [withLog], lock });
    expect(capability.requiredBindings).toEqual([]);
    expect(capability.routes).toBeUndefined();
    expect(capability.databases).toBeUndefined();
  });

  test("with queries, migrates its D1 tables at its allocated order and declares every route lazily", () => {
    const capability = lakehouse({ lakehouses: [withLog], lock, queries });
    expect(capability.requiredBindings).toEqual([expect.objectContaining({ type: "d1", name: "DB" })]);
    expect(capability.powers).toEqual(["analytics:author"]);
    const app = capability.databases?.app;
    expect(app?.migrationOrder).toBe(LAKEHOUSE_MIGRATION_ORDER);
    expect(Object.keys(app?.migrations ?? {})).toEqual(["0001_init", "0002_system_schedules"]);
    expect(Object.keys(app?.tables ?? {})).toEqual([
      "pithyLakehouseSavedQueries",
      "pithyLakehouseSchedules",
      "pithyLakehouseScheduleWindows",
    ]);
    const routes = capability.routes as { declared: readonly { method: string; path: string }[] };
    const declared = routes.declared.map((route) => `${route.method} ${route.path}`);
    expect(declared).toContain("POST /lakehouse/queries/:name/run");
    expect(declared.some((route) => route.includes("/schedules"))).toBe(false);
    expect(capability.workflows).toBeUndefined();
    expect(capability.lakehouseSchedules).toBeUndefined();
  });

  test("purges and exports a person's saved queries, schedules and runs, each its own step, and an organization's schedules", () => {
    const capability = lakehouse({ lakehouses: [withLog], lock, queries });
    expect(capability.purge?.map((each) => `${each.subject}/${each.step}`)).toEqual([
      "user/saved-queries",
      "user/schedules",
      "user/runs",
      "organization/schedules",
    ]);
    expect(capability.purge?.every((each) => typeof each.export === "function")).toBe(true);
    expect(lakehouse({ lakehouses: [withLog], lock }).purge).toBeUndefined();
  });

  test("saved queries alone keep R2 Read: only schedules: true widens the token", () => {
    const capability = lakehouse({ lakehouses: [withLog], lock, queries });
    expect(capability.runtimePermissions).toEqual(["basin-sql:read", "r2:read", "pipelines:send"]);
    expect(resolveTokenProfiles([capability]).runtime?.permissions).toEqual([
      "basin-sql:read",
      "r2:read",
      "pipelines:send",
    ]);
  });

  test("with schedules, declares the tick and the run Workflows, the schedule routes, and the wiring a run reads", () => {
    const scheduling = defineLakehouse({ name: "analytics", tables: [pageViews, queryRuns], schedules: true });
    const capability = lakehouse({ lakehouses: [scheduling], lock, queries });
    expect(Object.keys(capability.workflows ?? {})).toEqual(["schedule-tick", "schedule-run"]);
    const tick = capability.workflows?.["schedule-tick"];
    expect(tick).toMatchObject({ binding: "LAKEHOUSE_SCHEDULE_TICK", schedule: "*/15 * * * *", optional: true });
    expect(tick?.instanceId?.({ firedAt: new Date("2026-12-02T02:15:00Z"), params: {} })).toBe(
      "lakehouse-tick-20261202T0215",
    );
    expect(capability.workflows?.["schedule-run"]).toMatchObject({ binding: "LAKEHOUSE_SCHEDULE_RUN", optional: true });
    const routes = capability.routes as { declared: readonly { method: string; path: string }[] };
    expect(routes.declared.map((route) => `${route.method} ${route.path}`)).toEqual(
      expect.arrayContaining([
        "POST /lakehouse/schedules",
        "GET /lakehouse/schedules",
        "POST /lakehouse/schedules/:id/pause",
        "POST /lakehouse/schedules/:id/resume",
        "DELETE /lakehouse/schedules/:id",
      ]),
    );
    expect(capability.lakehouseSchedules?.definition.tables).toBe(scheduling.tables);
    expect(capability.lakehouseSchedules?.standing()).toBeUndefined();
    const standing = async () => ({ state: "refused" as const, reason: "not_member" as const });
    const org = Object.assign(tenancy(["analytics:author"]), { memberStanding: standing });
    capability.compose?.({ capabilities: [capability, org] } as never);
    expect(capability.lakehouseSchedules?.standing()).toBe(standing);
  });

  test("hands a run the schedules declared in code, each resolved against the saved-query lakehouse", () => {
    const capability = lakehouse({
      lakehouses: [rollupLakehouse],
      lock,
      queries,
      systemJobs: { [ROLLUP_JOB]: { tables: ["pageViews"], tenants: "all" } },
      schedules: {
        "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily", at: "02:15" } },
      },
    });
    expect(capability.lakehouseSchedules?.systemSchedules).toEqual([
      expect.objectContaining({ name: "daily-pages-all", systemJob: ROLLUP_JOB, offsetMinutes: 135 }),
    ]);
  });

  test("refuses a schedule declared in code without saved queries, or whose materialization's job is undeclared", () => {
    const schedules = {
      "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily" as const } },
    };
    expect(() =>
      lakehouse({
        lakehouses: [rollupLakehouse],
        lock,
        systemJobs: { [ROLLUP_JOB]: { tables: ["pageViews"], tenants: "all" } },
        schedules,
      }),
    ).toThrow(/saved queries are off/);
    expect(() => lakehouse({ lakehouses: [rollupLakehouse], lock, queries, schedules })).toThrow(/daily-rollup/);
  });

  test("refuses a queries lakehouse this Worker does not declare, or one with no run log", () => {
    expect(() => lakehouse({ lakehouses: [withLog], lock, queries: { ...queries, lakehouse: "telemetry" } })).toThrow(
      /does not declare/,
    );
    expect(() => lakehouse({ lakehouses: [analytics], lock, queries })).toThrow(/no run log/);
  });

  test("refuses a composition with no organization, or an author power the catalog does not declare", () => {
    const capability = lakehouse({ lakehouses: [withLog], lock, queries });
    expect(() => capability.compose?.({ capabilities: [capability] } as never)).toThrow(/organization is not composed/);
    expect(() => capability.compose?.({ capabilities: [capability, tenancy(["analytics:read"])] } as never)).toThrow(
      /not declared/,
    );
    expect(() =>
      capability.compose?.({ capabilities: [capability, tenancy(["analytics:author"])] } as never),
    ).not.toThrow();
  });
  test("hands the powers compose read to the loaded routes, so a save naming a declared power is kept", async () => {
    const capability = lakehouse({ lakehouses: [withLog], lock, queries });
    capability.compose?.({ capabilities: [capability, tenancy(["analytics:author", "analytics:read"])] } as never);
    const d1 = sqliteD1(new DatabaseSync(":memory:"));
    await lakehouse_0001_init.up(lakehouseDatabase(d1) as unknown as Kysely<unknown>);
    const env = { ENVIRONMENT: "prod", DB: d1 };
    const synced = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
      ...entry,
      versions: {
        format: 1,
        tables: {
          pageViews: manifest.tables.pageViews as NonNullable<(typeof manifest.tables)["pageViews"]>,
          queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
        },
      },
    });
    const surface = createLakehouse(env, withLog, {
      lock: synced,
      token: async () => "t",
      fetch: async () => new Response(),
    });
    const app = new Hono<PithyHonoEnv>();
    app.onError(pithyErrorHandler);
    app.use("*", async (c, next) => {
      c.set("auth", { userId: "user-1", sessionId: "s", scopes: [] });
      c.set("actingOrganization", async () => ({ organizationId: "site-1", roleAllows: () => true }));
      c.set("emit", async () => undefined);
      c.set("log", noopLogger);
      c.set("lakehouse", { analytics: surface });
      await next();
    });
    await mountRoutes(capability.routes, app);
    const save = {
      name: "top-pages",
      purpose: "The most viewed pages of a site in a window.",
      power: "analytics:read",
      query: {
        from: "pageViews",
        select: [{ kind: "column", column: "page" }],
        where: [
          { column: "tenantId", op: "=", value: { param: "tenantId" } },
          { column: "occurredAt", op: ">=", value: { param: "from" } },
          { column: "occurredAt", op: "<", value: { param: "to" } },
        ],
      },
      parameters: {
        tenantId: { type: "string", description: "The site.", bind: "organization" },
        from: { type: "timestamp", description: "From." },
        to: { type: "timestamp", description: "To." },
      },
    };
    const send = (body: unknown) =>
      app.request(
        "/lakehouse/queries",
        { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
        env,
      );
    expect((await send(save)).status).toBe(201);
    const refused = await send({ ...save, name: "other-pages", power: "analytics:nope" });
    expect(((await refused.json()) as { error: { code: string } }).error.code).toBe("lakehouse/undeclared_power");
  });
});
