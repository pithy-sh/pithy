// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { defineMaterialization } from "@pithy-sh/basin/src/materialize/materialize";
import { manifest, pageViews, pageViewsDaily, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { querySuccess } from "@pithy-sh/basin/src/testing/probe";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { dateTrunc } from "kysely-basin/src/portability";
import { z } from "zod";
import { SystemJobsConfig } from "../config/config";
import { defineLakehouse, type LakehouseDefinition } from "../define/lakehouse";
import { withSystemJobs } from "../define/systemJobs";
import { queryRuns } from "../queries/runLog";

/** The system job every cross-tenant fixture runs under. */
export const ROLLUP_JOB = "daily-rollup";

/** Every tenant's daily per-page rollup of page views, run under {@link ROLLUP_JOB}. */
export const allTenantsPages = defineMaterialization({
  name: "allTenantsPages",
  tables: [pageViews],
  params: z
    .object({ from: z.date().describe("The first day."), to: z.date().describe("The day after the last.") })
    .describe("A window of days, every tenant's."),
  window: ({ from, to }) => ({ from, to, allTenants: true }),
  query: (db, { from, to }) =>
    db
      .selectFrom("pageViews")
      .select((eb) => [
        "tenantId",
        "page",
        dateTrunc("day", eb.ref("occurredAt")).as("day"),
        eb.fn.countAll<number>().as("views"),
        eb.fn.count<number>("sessionId").distinct().as("sessions"),
      ])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
  systemJob: ROLLUP_JOB,
});

/** The lakehouse as `defineLakehouse` declares it: the rollup, and no jobs, since only `lakehouse()` attaches them. */
export const rollupLakehouse = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily, queryRuns],
  materializations: [{ materialization: allTenantsPages, into: pageViewsDaily }],
  schedules: true,
});

/** The lakehouse as `lakehouse({ systemJobs })` serves it: {@link ROLLUP_JOB} declared over page views. */
export const servedRollupLakehouse: LakehouseDefinition = withSystemJobs(
  [rollupLakehouse],
  SystemJobsConfig.parse({ [ROLLUP_JOB]: { tables: ["pageViews"], tenants: "all" } }),
)[0] as LakehouseDefinition;

/** Basin SQL's answer for the rollup: two tenants' rows for one day. */
export const rollupAnswer = {
  ...querySuccess,
  result: {
    ...querySuccess.result,
    schema: [
      { name: "tenant_id", descriptor: { type: { name: "string" }, nullable: false } },
      { name: "page", descriptor: { type: { name: "string" }, nullable: false } },
      {
        name: "day",
        descriptor: { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: false },
      },
      { name: "views", descriptor: { type: { name: "int64" }, nullable: false } },
      { name: "sessions", descriptor: { type: { name: "int64" }, nullable: false } },
    ],
    rows: [
      { tenant_id: "site-1", page: "/", day: "2026-11-01T00:00:00.000000Z", views: 3, sessions: 2 },
      { tenant_id: "site-2", page: "/", day: "2026-11-01T00:00:00.000000Z", views: 1, sessions: 1 },
    ],
  },
} as const;

/** The rollup lakehouse's version manifest: the example tables and one run-log version. */
export const rollupManifest: VersionManifest = {
  format: 1,
  tables: {
    ...manifest.tables,
    queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
  },
};
