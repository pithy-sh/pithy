// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gameEvents, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { savedQueryStore } from "../data/store";
import { lakehouseDatabase } from "../data/tables";
import { defineLakehouse } from "../define/lakehouse";
import { type LocalLakehouses, startLocalLakehouses } from "../local/service";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { createLocalLakehouse } from "../runtime/local";
import { sqliteD1 } from "../testing/d1";
import { ParameterDeclarations } from "./declarations";
import { createSavedQueries, type QueryCaller, type SavedQueries, type SaveQueryInput } from "./registry";
import { queryRuns } from "./runLog";
import { QuerySpec } from "./spec";

const tables = [pageViews, gameEvents, queryRuns] as const;
const analytics = defineLakehouse({ name: "analytics", tables });
const at = new Date("2026-11-01T12:00:00.000Z");

const parameters = ParameterDeclarations.parse({
  tenantId: { type: "string", description: "The site.", bind: "organization" },
  from: { type: "timestamp", description: "The window's first instant." },
  to: { type: "timestamp", description: "The instant after the window." },
});
const topPages = QuerySpec.parse({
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
  orderBy: [{ by: "views", direction: "desc" }],
  limit: 10,
});
const unguarded = QuerySpec.parse({ ...topPages, where: topPages.where.slice(1) });
const input: SaveQueryInput = {
  name: "top-pages",
  purpose: "The ten most viewed pages of a site in a window.",
  power: "analytics:read",
  query: topPages,
  parameters,
};
const args = { from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z" };

const author: QueryCaller = {
  principal: { kind: "person", id: "user-1", onBehalfOf: null },
  organizationId: "site-1",
  roleAllows: (power) => ["analytics:author", "analytics:read"].includes(power),
};

const view = (tenantId: string, page: string) => ({
  tenantId,
  sessionId: "s1",
  page,
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T11:00:00.000Z"),
});

interface World {
  registry: (maxAdHocBytes?: number) => SavedQueries;
  events: AuditEventInput[];
}

let project: string;
let service: LocalLakehouses;
let world: World;

beforeEach(async () => {
  project = mkdtempSync(join(tmpdir(), "lakehouse-queries-local-"));
  service = await startLocalLakehouses({ persistTo: join(project, ".wrangler", "state"), now: () => at });
  await service.sync([analytics]);
  const surface = createLocalLakehouse(analytics, { origin: service.origin, token: service.token }, { now: () => at });
  await surface.pageViews.insert([
    view("site-1", "/pricing"),
    view("site-1", "/pricing"),
    view("site-1", "/docs"),
    view("site-2", "/pricing"),
  ]);
  const d1 = lakehouseDatabase(sqliteD1(new DatabaseSync(":memory:")));
  await lakehouse_0001_init.up(d1 as unknown as Kysely<unknown>);
  await lakehouse_0002_system_schedules.up(d1 as unknown as Kysely<unknown>);
  const events: AuditEventInput[] = [];
  world = {
    events,
    registry: (maxAdHocBytes = 1_000_000) =>
      createSavedQueries({
        store: savedQueryStore(d1),
        lakehouse: () => surface as never,
        tables,
        declaredPowers: ["analytics:author", "analytics:read"],
        authorPower: "analytics:author",
        maxAdHocBytes,
        emit: async (event) => void events.push(event),
        now: () => at,
      }),
  };
});

afterEach(async () => {
  await service.close();
  rmSync(project, { recursive: true, force: true });
});

async function codeOf(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : String(error);
  }
  throw new Error("expected a refusal");
}

describe("saved queries over the local lakehouse", () => {
  test("a query the guard refuses is refused at save, as on Basin", async () => {
    expect(await codeOf(() => world.registry().save({ ...input, query: unguarded }, author))).toBe(
      "lakehouse/invalid_query",
    );
  });

  test("a query the guard refuses is refused at update, estimate and ad-hoc run", async () => {
    const registry = world.registry();
    await registry.save(input, author);
    expect(await codeOf(() => registry.update({ ...input, query: unguarded }, author))).toBe("lakehouse/invalid_query");
    expect(await codeOf(() => registry.estimate({ query: unguarded, parameters }, args, author))).toBe(
      "lakehouse/invalid_query",
    );
    expect(await codeOf(() => registry.runAdHoc({ query: unguarded, parameters }, args, author))).toBe(
      "lakehouse/invalid_query",
    );
  });

  test("saves and runs a query, and reads its run back from the local run log", async () => {
    const registry = world.registry();
    await registry.save(input, author);
    const result = await registry.run("top-pages", args, author);
    expect(result.rows).toEqual([
      { page: "/pricing", views: 2 },
      { page: "/docs", views: 1 },
    ]);
    expect(await registry.stats("top-pages", {}, author)).toMatchObject({ runs: 1, failures: 0 });
  });

  test("estimates an ad-hoc query from the local plan", async () => {
    const estimate = await world.registry().estimate({ query: topPages, parameters }, args, author);
    expect(estimate.rowsEstimate).toBeGreaterThan(0);
    expect(estimate.bytes).toBeGreaterThan(0);
  });

  test("runs an ad-hoc query under the cap, records the SQL that ran, and refuses one over it", async () => {
    const result = await world.registry().runAdHoc({ query: topPages, parameters }, args, author);
    expect(result.rows).toHaveLength(2);
    expect(result.estimate.bytes).toBeGreaterThan(0);
    const statement = world.events.at(-1)?.metadata?.statement;
    expect(statement).toContain("page_views__");
    expect(statement).toContain("'site-1'");
    expect(await codeOf(() => world.registry(1).runAdHoc({ query: topPages, parameters }, args, author))).toBe(
      "lakehouse/over_cap",
    );
  });

  test("a capped saved query runs under its ceiling and is refused over it", async () => {
    const registry = world.registry();
    await registry.save({ ...input, maxBytesScanned: 1_000_000 }, author);
    expect((await registry.run("top-pages", args, author)).rows).toHaveLength(2);
    await registry.update({ ...input, maxBytesScanned: 1 }, author);
    expect(await codeOf(() => registry.run("top-pages", args, author))).toBe("lakehouse/over_cap");
  });
});
