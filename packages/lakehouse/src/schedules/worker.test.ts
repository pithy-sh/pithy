// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { manifest, pageViews, pageViewsDaily, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import type { MemberStanding } from "@pithy-sh/core/src/access/acting";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { forgetComposition } from "@pithy-sh/core/src/capability/composition";
import { createBackend } from "@pithy-sh/core/src/createBackend";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { lakehouse } from "../capability";
import type { ScheduleRecord } from "../data/schedule";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { queryRuns } from "../queries/runLog";
import { claimWindow, type ScheduleDatabase, scheduleDatabase } from "../testing/schedules";
import { latestDueStart, runInstanceId } from "./cadence";
import { runLakehouseSchedule, runLakehouseScheduleTick } from "./workflow";

const ID = "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d";
const schedule: ScheduleRecord = {
  id: ID,
  queryName: "daily-pages",
  target: "pageViewsDaily",
  cadence: "daily",
  offsetMinutes: 0,
  windowFrom: "from",
  windowTo: "to",
  arguments: {},
  organizationId: "org-1",
  ownerKind: "person",
  ownerId: "user-1",
  ownerOnBehalfOf: null,
  maxBytesScanned: null,
  status: "active",
  pausedReason: null,
  pausedAt: null,
  nextWindowStart: latestDueStart("daily", 0, new Date()),
  createdAt: new Date("2026-11-30T00:00:00.000Z"),
  updatedAt: new Date("2026-11-30T00:00:00.000Z"),
};

const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily, queryRuns],
  schedules: true,
});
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

const step = {
  do: async <T>(_name: string, a: unknown, b?: () => Promise<T>) =>
    ((typeof a === "function" ? a : b) as () => Promise<T>)(),
};
class Terminal extends Error {}

let standing: MemberStanding;
let runs: unknown[];
let created: { id?: string; params?: unknown }[];
let env: Record<string, unknown>;
let world: ScheduleDatabase;

function compose(): void {
  const tenancy = Object.assign(defineCapability({ name: "organization", requiredBindings: [] }), {
    organizationRoles: { powers: ["analytics:author", "analytics:read"] },
    memberStanding: async () => standing,
  });
  createBackend({
    capabilities: [
      defineCapability({ name: "secrets", requiredBindings: [] }),
      tenancy,
      lakehouse({
        lakehouses: [analytics],
        lock,
        queries: { lakehouse: "analytics", authorPower: "analytics:author" },
      }),
    ],
  });
}

beforeEach(async () => {
  world = await scheduleDatabase(new DatabaseSync(":memory:"));
  await world.schedules.insert(schedule);
  standing = { state: "refused", reason: "not_member" };
  runs = [];
  created = [];
  env = {
    ENVIRONMENT: "prod",
    DB: world.d1,
    LAKEHOUSE_ANALYTICS_QUERY_RUNS: { send: async (rows: unknown[]) => void runs.push(...rows) },
    LAKEHOUSE_SCHEDULE_RUN: {
      create: async (options: { id?: string; params?: unknown }) => void created.push(options),
    },
  };
  compose();
});

afterEach(() => {
  forgetComposition();
});

describe("the schedule Workflows over a Worker's composition", () => {
  test("the tick starts each due window on the run binding", async () => {
    const outcome = await runLakehouseScheduleTick(env, {}, step);
    expect(outcome.started).toBe(1);
    const start = schedule.nextWindowStart;
    expect(created[0]?.id).toBe(runInstanceId(ID, { start, end: new Date(start.getTime() + 86_400_000) }, 1));
  });

  test("a Worker that has not bound the run Workflow starts nothing and moves no schedule", async () => {
    const { LAKEHOUSE_SCHEDULE_RUN: _unbound, ...rest } = env;
    expect(await runLakehouseScheduleTick(rest, {}, step)).toEqual({ started: 0, existing: 0, skipped: 0 });
  });

  test("a run asks the composed member check, and an owner no longer a member pauses the schedule", async () => {
    const end = latestDueStart("daily", 0, new Date());
    const start = new Date(end.getTime() - 86_400_000);
    const payload = { scheduleId: ID, windowStart: start.toISOString(), windowEnd: end.toISOString(), attempt: 1 };
    await claimWindow(world, ID, start, end);
    expect(await runLakehouseSchedule(env, { payload }, step, Terminal)).toEqual({
      outcome: "refused",
      reason: "owner_not_member",
    });
    expect(runs).toEqual([expect.objectContaining({ outcome: "refused", schedule_id: ID })]);
  });

  test("a run refuses a payload that is not one", async () => {
    await expect(runLakehouseSchedule(env, { payload: { scheduleId: "x" } }, step, Terminal)).rejects.toThrow();
  });
});
