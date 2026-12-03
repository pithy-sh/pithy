// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { defineMaterialization } from "@pithy-sh/basin/src/materialize/materialize";
import { dailyPageRollup, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { SystemSchedulesConfig } from "../config/config";
import { isSystemSchedule } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import { defineLakehouse } from "../define/lakehouse";
import { queryRuns } from "../queries/runLog";
import { scheduleDatabase } from "../testing/schedules";
import { allTenantsPages, ROLLUP_JOB, servedRollupLakehouse } from "../testing/systemJobs";
import { latestDueStart } from "./cadence";
import {
  reconcileSystemSchedules,
  resolveSystemSchedules,
  SYSTEM_OWNER,
  systemRunParams,
  systemScheduleId,
} from "./system";

const NOW = new Date("2026-12-02T02:20:00.000Z");
const declared = SystemSchedulesConfig.parse({
  "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily", at: "02:15" } },
});

function refusal(run: () => unknown): { code: string; message: string } | undefined {
  try {
    run();
  } catch (error) {
    if (!(error instanceof PithyError)) throw error;
    return { code: error.payload.code, message: error.payload.message };
  }
  return undefined;
}

describe("resolveSystemSchedules", () => {
  test("resolves each schedule to its materialization, its target and the window parameters it binds", () => {
    const [schedule] = resolveSystemSchedules(declared, servedRollupLakehouse);
    expect(schedule?.name).toBe("daily-pages-all");
    expect(schedule?.declared.materialization).toBe(allTenantsPages);
    expect(schedule?.declared.into).toBe(pageViewsDaily);
    expect(schedule?.window).toEqual({ from: "from", to: "to" });
    expect(schedule?.offsetMinutes).toBe(135);
    expect(schedule?.systemJob).toBe(ROLLUP_JOB);
  });

  test("declares none when none is declared, with or without a scheduling lakehouse", () => {
    expect(resolveSystemSchedules({}, undefined)).toEqual([]);
    expect(resolveSystemSchedules({}, servedRollupLakehouse)).toEqual([]);
  });

  test("refuses a schedule when saved queries are off, or their lakehouse does not declare schedules: true", () => {
    expect(refusal(() => resolveSystemSchedules(declared, undefined))?.message).toContain("queries");
    const quiet = { ...servedRollupLakehouse, schedules: false };
    expect(refusal(() => resolveSystemSchedules(declared, quiet))?.message).toContain("schedules: true");
  });

  test("refuses a materialization the lakehouse does not declare", () => {
    const found = refusal(() =>
      resolveSystemSchedules(
        SystemSchedulesConfig.parse({ nightly: { materialization: "nightly", cadence: { every: "daily" } } }),
        servedRollupLakehouse,
      ),
    );
    expect(found?.code).toBe("lakehouse/invalid_config");
    expect(found?.message).toContain("nightly");
  });

  test("refuses window parameters the materialization does not take as dates, or arguments that name them", () => {
    for (const schedule of [
      { materialization: "allTenantsPages", cadence: { every: "daily" }, window: { from: "since", to: "to" } },
      { materialization: "allTenantsPages", cadence: { every: "daily" }, window: { from: "to", to: "to" } },
      { materialization: "allTenantsPages", cadence: { every: "daily" }, arguments: { from: "2026-11-01" } },
    ]) {
      expect(
        refusal(() => resolveSystemSchedules(SystemSchedulesConfig.parse({ nightly: schedule }), servedRollupLakehouse))
          ?.code,
        JSON.stringify(schedule),
      ).toBe("lakehouse/invalid_config");
    }
  });

  test("refuses arguments the materialization's parameters refuse, at config time", () => {
    const lakehouse = {
      ...defineLakehouse({
        name: "analytics",
        tables: [pageViews, pageViewsDaily, queryRuns],
        materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
        schedules: true,
      }),
      systemJobs: {},
    };
    const missing = SystemSchedulesConfig.parse({
      "site-pages": { materialization: "dailyPageRollup", cadence: { every: "daily" } },
    });
    expect(refusal(() => resolveSystemSchedules(missing, lakehouse))?.message).toContain("tenantId");
    const given = SystemSchedulesConfig.parse({
      "site-pages": {
        materialization: "dailyPageRollup",
        cadence: { every: "daily" },
        arguments: { tenantId: "site-1" },
      },
    });
    expect(resolveSystemSchedules(given, lakehouse)[0]?.systemJob).toBeNull();
  });

  test("refuses a window that does not cover exactly the period a run binds", () => {
    const shifted = defineMaterialization({
      name: "shifted",
      tables: [pageViews],
      params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
      window: ({ from }) => ({ from, to: new Date(from.getTime() + 1), allTenants: true }),
      query: (db) => db.selectFrom("pageViews").selectAll(),
      systemJob: ROLLUP_JOB,
    });
    const lakehouse = {
      ...servedRollupLakehouse,
      materializations: [{ materialization: shifted, into: pageViewsDaily }],
    };
    const found = refusal(() =>
      resolveSystemSchedules(
        SystemSchedulesConfig.parse({ shifted: { materialization: "shifted", cadence: { every: "daily" } } }),
        lakehouse,
      ),
    );
    expect(found?.message).toContain("window");
  });
});

describe("systemScheduleId", () => {
  test("is one UUID per name, the same on every call and every Worker", async () => {
    const id = await systemScheduleId("analytics", "daily-pages-all");
    expect(id).toBe(await systemScheduleId("analytics", "daily-pages-all"));
    expect(id).not.toBe(await systemScheduleId("analytics", "weekly-pages-all"));
    expect(id).not.toBe(await systemScheduleId("other", "daily-pages-all"));
    expect(z.uuid().safeParse(id).success).toBe(true);
  });
});

describe("systemRunParams", () => {
  test("binds the window to its two date parameters, and revives each fixed date argument", () => {
    const span = { start: new Date("2026-12-01T00:00:00.000Z"), end: new Date("2026-12-02T00:00:00.000Z") };
    const [schedule] = resolveSystemSchedules(declared, servedRollupLakehouse);
    expect(systemRunParams(schedule as never, span)).toEqual({ from: span.start, to: span.end });
  });
});

describe("reconcileSystemSchedules", () => {
  let store: ScheduleStore;
  beforeEach(async () => {
    store = (await scheduleDatabase(new DatabaseSync(":memory:"))).schedules;
  });

  test("writes each declared schedule as a row owned by the system, due from the latest period", async () => {
    const schedules = resolveSystemSchedules(declared, servedRollupLakehouse);
    await reconcileSystemSchedules(store, schedules, NOW);
    const [row] = await store.system("analytics");
    expect(row).toMatchObject({
      id: await systemScheduleId("analytics", "daily-pages-all"),
      queryName: "daily-pages-all",
      target: "pageViewsDaily",
      cadence: "daily",
      offsetMinutes: 135,
      ownerKind: "system",
      ownerId: SYSTEM_OWNER,
      organizationId: "",
      materialization: "allTenantsPages",
      systemJob: ROLLUP_JOB,
      lakehouse: "analytics",
      status: "active",
      nextWindowStart: latestDueStart("daily", 135, NOW),
    });
    expect(isSystemSchedule(row as never)).toBe(true);
    expect(await store.list("")).toEqual([]);
  });

  test("leaves an unchanged row alone, moves a changed one, and keeps one this Worker does not declare", async () => {
    const schedules = resolveSystemSchedules(declared, servedRollupLakehouse);
    await reconcileSystemSchedules(store, schedules, NOW);
    const first = await store.system("analytics");
    await reconcileSystemSchedules(store, schedules, new Date(NOW.getTime() + 86_400_000));
    expect(await store.system("analytics")).toEqual(first);

    const hourly = resolveSystemSchedules(
      SystemSchedulesConfig.parse({
        "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "hourly", at: "00:20" } },
      }),
      servedRollupLakehouse,
    );
    const later = new Date(NOW.getTime() + 86_400_000);
    await reconcileSystemSchedules(store, hourly, later);
    expect(await store.system("analytics")).toEqual([
      expect.objectContaining({
        cadence: "hourly",
        offsetMinutes: 20,
        nextWindowStart: latestDueStart("hourly", 20, later),
      }),
    ]);

    const kept = await store.system("analytics");
    await reconcileSystemSchedules(store, [], new Date(later.getTime() + 2 * 86_400_000));
    expect(await store.system("analytics")).toEqual(kept);
  });

  test("two lakehouses on one database each keep their own row under one schedule name, and neither reconcile rewrites the other's", async () => {
    const other = { ...servedRollupLakehouse, name: "other" };
    const analytics = resolveSystemSchedules(declared, servedRollupLakehouse);
    const elsewhere = resolveSystemSchedules(
      SystemSchedulesConfig.parse({
        "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily", at: "06:00" } },
      }),
      other,
    );
    await reconcileSystemSchedules(store, analytics, NOW);
    const mine = await store.system("analytics");
    const later = new Date(NOW.getTime() + 2 * 86_400_000);
    await reconcileSystemSchedules(store, elsewhere, later);
    expect(await store.system("analytics")).toEqual(mine);
    expect(await store.system("other")).toEqual([
      expect.objectContaining({
        id: await systemScheduleId("other", "daily-pages-all"),
        lakehouse: "other",
        offsetMinutes: 360,
        nextWindowStart: latestDueStart("daily", 360, later),
      }),
    ]);
    const theirs = await store.system("other");
    await reconcileSystemSchedules(store, analytics, new Date(later.getTime() + 86_400_000));
    expect(await store.system("analytics")).toEqual(mine);
    expect(await store.system("other")).toEqual(theirs);
  });

  test("never touches a schedule a person created", async () => {
    const schedules = resolveSystemSchedules(declared, servedRollupLakehouse);
    const [system] = await (async () => {
      await reconcileSystemSchedules(store, schedules, NOW);
      return store.system("analytics");
    })();
    const person = {
      ...(system as NonNullable<typeof system>),
      id: "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d",
      queryName: "daily-pages",
      organizationId: "org-1",
      ownerKind: "person" as const,
      ownerId: "user-1",
      materialization: null,
      systemJob: null,
      lakehouse: null,
    };
    await store.insert(person);
    await reconcileSystemSchedules(store, [], NOW);
    expect(await store.get(person.id)).toEqual(person);
    expect(await store.list("org-1")).toEqual([person]);
  });
});
