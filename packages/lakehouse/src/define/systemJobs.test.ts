// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createBasin } from "@pithy-sh/basin/src/basin";
import { defineMaterialization } from "@pithy-sh/basin/src/materialize/materialize";
import {
  dailyPageRollup,
  gameEvents,
  manifest,
  pageViews,
  pageViewsDaily,
  sessions,
} from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { SystemJobsConfig } from "../config/config";
import { defineLakehouse, type LakehouseDefinition } from "./lakehouse";
import { basinSystemJobs, namedSystemJob, withSystemJobs } from "./systemJobs";

const allTenantsRollup = (systemJob: string | undefined, tables = [pageViews] as const) =>
  defineMaterialization({
    name: "allTenantsRollup",
    tables,
    params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
    window: ({ from, to }) => ({ from, to, allTenants: true }),
    query: (db, { from, to }) =>
      db.selectFrom("pageViews").selectAll().where("occurredAt", ">=", from).where("occurredAt", "<", to),
    ...(systemJob === undefined ? {} : { systemJob }),
  });

const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily],
  materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
});
const games = defineLakehouse({ name: "games", tables: [gameEvents] });

function refusal(run: () => unknown): { code: string; message: string } | undefined {
  try {
    run();
  } catch (error) {
    if (!(error instanceof PithyError)) throw error;
    return { code: error.payload.code, message: error.payload.message };
  }
  return undefined;
}

describe("SystemJobsConfig", () => {
  test("takes each job's tables and tenants, and fills a listed job's cap", () => {
    expect(
      SystemJobsConfig.parse({
        "daily-rollup": { tables: ["pageViews"], tenants: "all" },
        "partner-report": { lakehouse: "analytics", tables: ["pageViews"], tenants: "listed" },
      }),
    ).toEqual({
      "daily-rollup": { tables: ["pageViews"], tenants: "all" },
      "partner-report": { lakehouse: "analytics", tables: ["pageViews"], tenants: "listed", maxTenants: 1000 },
    });
  });

  test("refuses a name that is not kebab-case, a job with no tables, and a field it does not know", () => {
    for (const declared of [
      { DailyRollup: { tables: ["pageViews"], tenants: "all" } },
      { "daily-rollup": { tables: [], tenants: "all" } },
      { "daily-rollup": { tables: ["pageViews"], tenants: "some" } },
      { "daily-rollup": { tables: ["pageViews"], tenants: "all", maxTenants: 5 } },
      { "daily-rollup": { tables: ["pageViews"], tenants: "listed", maxTenants: 0 } },
    ]) {
      expect(SystemJobsConfig.safeParse(declared).success, JSON.stringify(declared)).toBe(false);
    }
  });
});

describe("withSystemJobs", () => {
  test("hands each lakehouse the jobs that read its tables, and leaves the definition it was given alone", () => {
    const [served, other] = withSystemJobs(
      [analytics, games],
      SystemJobsConfig.parse({
        "daily-rollup": { lakehouse: "analytics", tables: ["pageViews"], tenants: "all" },
        "season-close": { lakehouse: "games", tables: ["gameEvents"], tenants: "listed", maxTenants: 20 },
      }),
    );
    expect(served?.systemJobs).toEqual({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } });
    expect(other?.systemJobs).toEqual({
      "season-close": { tables: ["gameEvents"], tenants: "listed", maxTenants: 20 },
    });
    expect(served?.tables).toBe(analytics.tables);
    expect(served?.materializations).toBe(analytics.materializations);
    expect(analytics.systemJobs).toBeUndefined();
  });

  test("names the only lakehouse when a job names none", () => {
    const [served] = withSystemJobs(
      [analytics],
      SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } }),
    );
    expect(Object.keys(served?.systemJobs ?? {})).toEqual(["daily-rollup"]);
  });

  test("declares none on each lakehouse when no job is declared", () => {
    const [served] = withSystemJobs([analytics], {});
    expect(served?.systemJobs).toEqual({});
  });

  test("refuses a job naming a table its lakehouse does not declare, at config time", () => {
    const found = refusal(() =>
      withSystemJobs(
        [analytics],
        SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViewz"], tenants: "all" } }),
      ),
    );
    expect(found?.code).toBe("lakehouse/invalid_config");
    expect(found?.message).toContain("pageViewz");
    expect(found?.message).toContain("analytics");
  });

  test("refuses a job naming a lakehouse the Worker does not declare, or none when it declares several", () => {
    expect(
      refusal(() =>
        withSystemJobs(
          [analytics],
          SystemJobsConfig.parse({ "daily-rollup": { lakehouse: "billing", tables: ["pageViews"], tenants: "all" } }),
        ),
      )?.message,
    ).toContain("billing");
    expect(
      refusal(() =>
        withSystemJobs(
          [analytics, games],
          SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } }),
        ),
      )?.message,
    ).toContain("names no lakehouse");
  });

  test("refuses a materialization naming a job its lakehouse does not declare", () => {
    const rollups = defineLakehouse({
      name: "analytics",
      tables: [pageViews, pageViewsDaily],
      materializations: [{ materialization: allTenantsRollup("daily-rollup"), into: pageViewsDaily }],
    });
    const found = refusal(() => withSystemJobs([rollups], {}));
    expect(found?.code).toBe("lakehouse/invalid_config");
    expect(found?.message).toContain("daily-rollup");
    expect(
      withSystemJobs([rollups], SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } })),
    ).toHaveLength(1);
  });

  test("refuses a materialization that reads a table its job does not name", () => {
    const rollups = defineLakehouse({
      name: "analytics",
      tables: [pageViews, pageViewsDaily, gameEvents],
      materializations: [
        { materialization: allTenantsRollup("daily-rollup", [pageViews, gameEvents] as never), into: pageViewsDaily },
      ],
    });
    const found = refusal(() =>
      withSystemJobs([rollups], SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } })),
    );
    expect(found?.code).toBe("lakehouse/invalid_config");
    expect(found?.message).toContain("gameEvents");
  });
});

describe("basinSystemJobs", () => {
  test("is the shape createBasin takes: each job's tables and tenants, and a listed job's cap", () => {
    const [served] = withSystemJobs(
      [analytics],
      SystemJobsConfig.parse({
        "daily-rollup": { tables: ["pageViews"], tenants: "all" },
        "partner-report": { tables: ["pageViews"], tenants: "listed", maxTenants: 50 },
      }),
    );
    expect(basinSystemJobs(served ?? analytics)).toEqual({
      "daily-rollup": { tenants: "all", tables: ["pageViews"] },
      "partner-report": { tenants: "listed", maxTenants: 50, tables: ["pageViews"] },
    });
  });

  test("holds a query under a job to the job's tables, so another tenant-guarded table still takes tenantId = ?", async () => {
    const [served] = withSystemJobs(
      [defineLakehouse({ name: "analytics", tables: [pageViews, sessions] })],
      SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } }),
    );
    const sent: string[] = [];
    const { db } = createBasin({
      tables: [pageViews, sessions],
      versions: manifest,
      sql: {
        query: async (text: string) => {
          sent.push(text);
          return { rows: [], cost: { bytesScanned: 0, rowsScanned: 0 } };
        },
      } as never,
      systemJobs: basinSystemJobs(served as LakehouseDefinition),
    });
    const from = new Date("2026-11-01T00:00:00.000Z");
    const to = new Date("2026-11-02T00:00:00.000Z");
    expect(() =>
      db
        .selectFrom("pageViews")
        .selectAll()
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .$systemJob("daily-rollup")
        .compile(),
    ).not.toThrow();
    const read = db
      .selectFrom("sessions")
      .selectAll()
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .$systemJob("daily-rollup");
    expect(() => read.compile()).toThrow(/system job daily-rollup does not cover sessions/);
    expect(sent).toEqual([]);
  });

  test("is empty for a definition no lakehouse() served", () => {
    expect(basinSystemJobs(analytics)).toEqual({});
  });
});

describe("namedSystemJob", () => {
  test("finds a system job named at the top of an input or in its query, and nothing else", () => {
    expect(namedSystemJob({ name: "q", systemJob: "daily-rollup" })).toBe("systemJob");
    expect(namedSystemJob({ query: { from: "pageViews", systemJobs: {} } })).toBe("systemJobs");
    expect(namedSystemJob({ name: "q", query: { from: "pageViews" }, arguments: { systemJob: "x" } })).toBeUndefined();
    expect(namedSystemJob(undefined)).toBeUndefined();
    expect(namedSystemJob("systemJob")).toBeUndefined();
  });
});
