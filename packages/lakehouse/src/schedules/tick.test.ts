// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import type { WorkflowBinding } from "@pithy-sh/core/src/workflow/spec";
import { beforeEach, describe, expect, test } from "vitest";
import type { ScheduleRecord } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import type { WindowLedger } from "../data/windowLedger";
import { queryRuns } from "../queries/runLog";
import { scheduleDatabase } from "../testing/schedules";
import { skippedRun } from "./run";
import type { ScheduleRunParams } from "./specs";
import { type StartResult, startRun, tickSchedules } from "./tick";

const ID = "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d";
const at = (iso: string) => new Date(iso);

const schedule: ScheduleRecord = {
  id: ID,
  queryName: "daily-pages",
  target: "pageViewsDaily",
  cadence: "daily",
  offsetMinutes: 135,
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
  nextWindowStart: at("2026-12-01T00:00:00Z"),
  createdAt: at("2026-12-01T10:00:00Z"),
  updatedAt: at("2026-12-01T10:00:00Z"),
};

const step = { do: <T>(_name: string, fn: () => Promise<T>) => fn() };

let schedules: ScheduleStore;
let windows: WindowLedger;
let instances: Map<string, ScheduleRunParams>;

/** A binding-backed start: Cloudflare's one instance per id, and a second create under a taken one refused. */
const start = async (id: string, params: ScheduleRunParams): Promise<StartResult> => {
  if (instances.has(id)) return "exists";
  instances.set(id, params);
  return "started";
};

function deps(now: string) {
  return {
    schedules,
    windows,
    start,
    now: () => at(now),
  };
}

beforeEach(async () => {
  const db = await scheduleDatabase(new DatabaseSync(":memory:"));
  schedules = db.schedules;
  windows = db.windows;
  instances = new Map();
});

describe("tickSchedules", () => {
  test("starts one run for yesterday's window once it is due, and a second firing for it starts none", async () => {
    await schedules.insert(schedule);
    expect(await tickSchedules(deps("2026-12-02T01:00:00Z"), step)).toEqual({ started: 0, existing: 0, skipped: 0 });
    expect(await tickSchedules(deps("2026-12-02T02:15:00Z"), step)).toEqual({ started: 1, existing: 0, skipped: 0 });
    expect([...instances.entries()]).toEqual([
      [
        `lakehouse-run-${ID}-20261201T0000-1`,
        {
          scheduleId: ID,
          windowStart: "2026-12-01T00:00:00.000Z",
          windowEnd: "2026-12-02T00:00:00.000Z",
          attempt: 1,
        },
      ],
    ]);
    expect((await schedules.get(ID))?.nextWindowStart).toEqual(at("2026-12-02T00:00:00Z"));
    expect(await windows.get(ID, at("2026-12-01T00:00:00Z"))).toMatchObject({ state: "claimed", attempt: 1 });
    expect(await tickSchedules(deps("2026-12-02T02:30:00Z"), step)).toEqual({ started: 0, existing: 1, skipped: 0 });
    expect(instances.size).toBe(1);
  });

  test("two ticks that read the same window start one run between them, and move the schedule once", async () => {
    await schedules.insert(schedule);
    const first = tickSchedules(deps("2026-12-02T02:15:00Z"), step);
    const second = tickSchedules(deps("2026-12-02T02:15:00Z"), step);
    const outcomes = await Promise.all([first, second]);
    expect(outcomes.reduce((sum, each) => sum + each.started, 0)).toBe(1);
    expect(outcomes.reduce((sum, each) => sum + each.existing, 0)).toBe(1);
    expect(instances.size).toBe(1);
  });

  test("runs missed periods oldest first, up to seven, and starts one run recording the older ones as skipped", async () => {
    await schedules.insert({ ...schedule, nextWindowStart: at("2026-11-21T00:00:00Z") });
    const outcome = await tickSchedules(deps("2026-12-02T02:15:00Z"), step);
    expect(outcome).toEqual({ started: 7, existing: 0, skipped: 4 });
    expect([...instances.values()].map((params) => params.windowStart)).toEqual([
      "2026-11-21T00:00:00.000Z",
      "2026-11-25T00:00:00.000Z",
      "2026-11-26T00:00:00.000Z",
      "2026-11-27T00:00:00.000Z",
      "2026-11-28T00:00:00.000Z",
      "2026-11-29T00:00:00.000Z",
      "2026-11-30T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
    ]);
    expect(await windows.get(ID, at("2026-11-21T00:00:00Z"))).toMatchObject({
      windowEnd: at("2026-11-25T00:00:00Z"),
      skippedPeriods: 4,
      state: "claimed",
    });
    await tickSchedules(deps("2026-12-02T02:30:00Z"), step);
    expect(instances.size).toBe(8);
  });

  test("a paused schedule starts nothing and keeps its place", async () => {
    await schedules.insert(schedule);
    await schedules.pause(ID, "paused", at("2026-12-01T12:00:00Z"));
    expect(await tickSchedules(deps("2026-12-02T02:15:00Z"), step)).toEqual({ started: 0, existing: 0, skipped: 0 });
    expect((await schedules.get(ID))?.nextWindowStart).toEqual(schedule.nextWindowStart);
  });
});

describe("skippedRun", () => {
  test("is one run-log row spanning the skipped periods, as the owner, that the run log takes", () => {
    const row = skippedRun(
      schedule,
      { start: at("2026-11-21T00:00:00Z"), end: at("2026-11-25T00:00:00Z") },
      4,
      at("2026-12-02T02:15:00Z"),
      `${ID}/2026-11-21T00:00:00.000Z/1`,
    );
    expect(row).toMatchObject({
      kind: "scheduled",
      outcome: "skipped",
      callerId: "user-1",
      scheduleId: ID,
      rowsWritten: null,
      runId: `${ID}/2026-11-21T00:00:00.000Z/1`,
    });
    expect(row.detail).toBe("4 periods were older than the last seven, so they were skipped.");
    expect(queryRuns.schema.safeParse(row).success).toBe(true);
  });
});

describe("startRun", () => {
  const params = {
    scheduleId: ID,
    windowStart: "2026-12-01T00:00:00.000Z",
    windowEnd: "2026-12-02T00:00:00.000Z",
    attempt: 1,
  };

  test("starts an instance under the id, and finds one a create refused as already there", async () => {
    const created: unknown[] = [];
    const fresh: WorkflowBinding = { create: async (options) => void created.push(options) };
    expect(await startRun(fresh, "id-1", params)).toBe("started");
    expect(created).toEqual([{ id: "id-1", params }]);
    const taken: WorkflowBinding = {
      create: async () => Promise.reject(new Error("instance already exists")),
      get: async () => ({}),
    };
    expect(await startRun(taken, "id-1", params)).toBe("exists");
  });

  test("throws any other refusal, for the step to retry", async () => {
    const broken: WorkflowBinding = {
      create: async () => Promise.reject(new Error("internal")),
      get: async () => Promise.reject(new Error("not found")),
    };
    await expect(startRun(broken, "id-1", params)).rejects.toThrow("internal");
  });
});
