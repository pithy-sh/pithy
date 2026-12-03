// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { beforeEach, describe, expect, test } from "vitest";
import { ERASED_PRINCIPAL } from "../data/identity";
import type { ScheduleRecord } from "../data/schedule";
import type { SavedQueryStore } from "../data/store";
import type { QueryRun } from "../queries/runLog";
import { type ScheduleDatabase, scheduleDatabase } from "../testing/schedules";
import type { OwnerStanding } from "./owner";
import { runSchedule, type ScheduleStep, type StepRetries } from "./run";
import type { ScheduleRunParams } from "./specs";
import { tickSchedules } from "./tick";

const ID = "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d";
const NOW = new Date("2026-12-05T02:15:00.000Z");
const DAY = 86_400_000;
const day = (iso: string) => `${iso}T00:00:00.000Z`;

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
  nextWindowStart: new Date(day("2026-12-02")),
  materialization: null,
  systemJob: null,
  lakehouse: null,
  createdAt: NOW,
  updatedAt: NOW,
};

class Terminal extends Error {}

type OwnerMode = "allow" | "refuse" | "flaky" | "down";

/**
 * The platform as a run sees it: the tick and run bodies over one D1, Workflow instances held by id as Cloudflare
 * holds them, each run once when the test says, and a step that retries a throwing body as the platform does.
 */
interface Platform {
  readonly db: ScheduleDatabase;
  readonly runs: QueryRun[];
  readonly events: AuditEventInput[];
  readonly materialized: string[];
  /** Instances started and not yet run, by id. */
  readonly pending: Map<string, ScheduleRunParams>;
  owner: OwnerMode;
  /** The time a run reads. */
  clock: Date;
  /** Faults to inject: a start, a run-log insert or an audit emit that throws, and work between a step's retries. */
  readonly hooks: Hooks;
  tick(at?: Date): Promise<{ started: number; existing: number; skipped: number }>;
  run(id: string): Promise<unknown>;
  runParams(params: ScheduleRunParams): Promise<unknown>;
  drain(): Promise<void>;
}

interface Hooks {
  startFails: (id: string) => boolean;
  /** The nth run-log insert: `fail` throws before Basin takes it, `accept` throws after Basin took it. */
  insert: (n: number) => "ok" | "fail" | "accept";
  emitFails: (n: number) => boolean;
  betweenRetries: () => Promise<void>;
}

/**
 * A step that runs each body, retrying a throw as often as its policy allows, twice when it names none. A step that
 * returned is never run again, as the platform journals it.
 */
function retryingStep(hooks?: Hooks): ScheduleStep {
  const step = {
    async do<T>(_name: string, policy: StepRetries | (() => Promise<T>), body?: () => Promise<T>): Promise<T> {
      const fn = typeof policy === "function" ? policy : (body as () => Promise<T>);
      const limit = typeof policy === "function" ? 2 : policy.retries.limit;
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await fn();
        } catch (error) {
          if (attempt >= limit) throw error;
          await hooks?.betweenRetries();
        }
      }
    },
  };
  return step as ScheduleStep;
}

async function platform(record: ScheduleRecord = schedule): Promise<Platform> {
  const db = await scheduleDatabase(new DatabaseSync(":memory:"));
  await db.schedules.insert(record);
  const queries: SavedQueryStore = {
    ...db.queries,
    get: async (name) => {
      const found = await db.queries.get(name);
      return found && { ...found, maxBytesScanned: null };
    },
  };
  const created = new Set<string>();
  let flips = 0;
  let inserts = 0;
  let emits = 0;
  const hooks: Hooks = {
    startFails: () => false,
    insert: () => "ok",
    emitFails: () => false,
    betweenRetries: async () => {},
  };
  const world: Platform = {
    db,
    runs: [],
    events: [],
    materialized: [],
    pending: new Map(),
    owner: "allow",
    clock: NOW,
    hooks,
    tick: (at = NOW) =>
      tickSchedules(
        {
          schedules: db.schedules,
          windows: db.windows,
          start: async (id, params) => {
            if (hooks.startFails(id)) throw new Error("the binding is down");
            if (created.has(id)) return "exists";
            created.add(id);
            world.pending.set(id, params);
            return "started";
          },
          now: () => at,
        },
        retryingStep(hooks),
      ),
    runParams: (params) =>
      runSchedule(
        {
          schedules: db.schedules,
          windows: db.windows,
          queries,
          tables: [pageViews, pageViewsDaily],
          owner: async (): Promise<OwnerStanding> => {
            if (world.owner === "refuse") return { allowed: false, reason: "owner_lacks_power" };
            if (world.owner === "down") throw new Error("D1 is unavailable");
            if (world.owner === "flaky" && flips++ % 2 === 0) throw new Error("D1 blinked");
            return { allowed: true };
          },
          lakehouse: () =>
            ({
              queryRuns: {
                insert: async (rows: readonly QueryRun[]) => {
                  const fault = hooks.insert(inserts++);
                  if (fault === "fail") throw new Error("Basin did not answer");
                  world.runs.push(...rows);
                  if (fault === "accept") throw new Error("Basin took the rows, then timed out");
                },
              },
            }) as never,
          materialize: async (materialization) => {
            world.materialized.push(materialization.window({}).from.toISOString());
            return { rowsWritten: 1, rowsReplaced: 0, bytesScanned: 1, durationMs: 1 };
          },
          emit: async (event) => {
            if (hooks.emitFails(emits++)) throw new Error("the audit sink blinked");
            world.events.push(event);
          },
          now: () => world.clock,
        },
        retryingStep(hooks),
        Terminal,
        params,
      ).catch((error: unknown) => {
        if (error instanceof Terminal) return { outcome: "failure" };
        throw error;
      }),
    run: async (id) => {
      const params = world.pending.get(id);
      if (params === undefined) throw new Error(`no instance ${id}`);
      world.pending.delete(id);
      return world.runParams(params);
    },
    async drain() {
      for (let round = 0; round < 10; round += 1) {
        await world.tick();
        if (world.pending.size === 0) return;
        for (const id of [...world.pending.keys()]) await world.run(id);
      }
      throw new Error("the schedule never settled");
    },
  };
  return world;
}

/** Each window's run-log rows, as `[windowStart, outcome]`, oldest first. */
function outcomes(world: Platform): [string | undefined, string][] {
  return world.runs
    .map((row): [string | undefined, string] => [row.windowStart?.toISOString(), row.outcome])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
}

let world: Platform;

beforeEach(async () => {
  world = await platform();
});

describe("(a) every due window runs to one recorded outcome, once", () => {
  /** A seeded generator, so a failing interleaving reruns exactly. */
  function random(seed: number) {
    let state = seed;
    return () => {
      state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
      return state / 2_147_483_648;
    };
  }

  test("across interleaved ticks, runs, pauses, resumes, refusals and failing checks", async () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const next = random(seed);
      const each = await platform({ ...schedule, nextWindowStart: new Date(day("2026-11-30")) });
      const ops: (() => Promise<unknown>)[] = [];
      for (let op = 0; op < 14; op += 1) {
        const pick = next();
        if (pick < 0.25) ops.push(() => Promise.all([each.tick(), each.tick()]));
        else if (pick < 0.55) {
          const ids = [...each.pending.keys()].filter(() => next() < 0.6);
          ops.push(() => Promise.all(ids.map((id) => (each.pending.has(id) ? each.run(id) : undefined))));
        } else if (pick < 0.65) ops.push(() => each.db.schedules.pause(ID, "paused", NOW));
        else if (pick < 0.75) {
          ops.push(() => each.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW));
        } else {
          const modes: OwnerMode[] = ["allow", "refuse", "flaky", "down"];
          const mode = modes[Math.floor(next() * modes.length)] ?? "allow";
          ops.push(async () => {
            each.owner = mode;
          });
        }
      }
      for (const op of ops) await op();
      each.owner = "allow";
      await each.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW);
      await each.drain();

      const windows = outcomes(each).map(([start]) => start);
      expect(windows, `seed ${seed}`).toEqual([
        day("2026-11-30"),
        day("2026-12-01"),
        day("2026-12-02"),
        day("2026-12-03"),
        day("2026-12-04"),
      ]);
      const succeeded = outcomes(each)
        .filter(([, outcome]) => outcome === "success")
        .map(([start]) => start);
      expect([...each.materialized].sort(), `seed ${seed}`).toEqual(succeeded);
      expect(await each.db.windows.owed(ID), `seed ${seed}`).toEqual([]);
    }
  });

  test("two ticks of one firing start one run per window between them", async () => {
    const both = await Promise.all([world.tick(), world.tick()]);
    expect(both.reduce((sum, each) => sum + each.started, 0)).toBe(3);
    expect(world.pending.size).toBe(3);
  });

  test("a check that fails until the step gives up is recorded through the ledger as a failure, once", async () => {
    world.owner = "down";
    await world.tick();
    const [first] = [...world.pending.values()] as ScheduleRunParams[];
    await world.drain();
    expect(outcomes(world)).toEqual([
      [day("2026-12-02"), "failure"],
      [day("2026-12-03"), "failure"],
      [day("2026-12-04"), "failure"],
    ]);
    expect(await world.db.windows.get(ID, new Date(day("2026-12-02")))).toMatchObject({
      state: "done",
      outcome: "failure",
    });
    await world.runParams(first as ScheduleRunParams);
    expect(world.runs).toHaveLength(3);
  });

  test("an owner refusal records that window as refused, and the rest run once after a resume", async () => {
    world.owner = "refuse";
    await world.tick();
    const ids = [...world.pending.keys()];
    for (const id of ids) await world.run(id);
    expect(outcomes(world)).toEqual([[day("2026-12-02"), "refused"]]);
    world.owner = "allow";
    await world.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW);
    await world.drain();
    expect(outcomes(world)).toEqual([
      [day("2026-12-02"), "refused"],
      [day("2026-12-03"), "success"],
      [day("2026-12-04"), "success"],
    ]);
  });

  test("a stale instance that runs after its window was handed back and claimed again does nothing", async () => {
    await world.tick();
    const stale = [...world.pending.values()] as ScheduleRunParams[];
    world.pending.clear();
    await world.db.schedules.pause(ID, "paused", NOW);
    for (const params of stale) await world.runParams(params);
    await world.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW);
    await world.tick();
    for (const params of stale)
      expect(await world.runParams(params)).toEqual({ outcome: "idle", reason: "superseded" });
    await world.drain();
    expect(outcomes(world).map(([, outcome]) => outcome)).toEqual(["success", "success", "success"]);
    expect(world.materialized).toHaveLength(3);
  });
});

describe("(b) a window that succeeded is never materialized again", () => {
  test("windows that succeed before a pause, and one that runs after the resume, each run once", async () => {
    await world.tick();
    const [w1, w2, w3] = [...world.pending.values()] as ScheduleRunParams[];
    world.pending.clear();
    expect(await world.runParams(w2 as ScheduleRunParams)).toMatchObject({ outcome: "success" });
    expect(await world.runParams(w3 as ScheduleRunParams)).toMatchObject({ outcome: "success" });
    await world.db.schedules.pause(ID, "owner_lacks_power", NOW);
    await world.db.schedules.resume(ID, { kind: "person", id: "user-1", onBehalfOf: null }, NOW);
    expect(await world.runParams(w1 as ScheduleRunParams)).toMatchObject({ outcome: "success" });
    expect(await world.tick()).toEqual({ started: 0, existing: 0, skipped: 0 });
    await world.drain();
    expect(outcomes(world)).toEqual([
      [day("2026-12-02"), "success"],
      [day("2026-12-03"), "success"],
      [day("2026-12-04"), "success"],
    ]);
    expect(world.materialized.sort()).toEqual([day("2026-12-02"), day("2026-12-03"), day("2026-12-04")]);
  });

  test("an instance run twice for one claim writes once", async () => {
    await world.tick();
    const [params] = [...world.pending.values()] as ScheduleRunParams[];
    await world.runParams(params as ScheduleRunParams);
    expect(await world.runParams(params as ScheduleRunParams)).toEqual({ outcome: "idle", reason: "superseded" });
    expect(world.materialized).toEqual([day("2026-12-02")]);
    expect(world.runs).toHaveLength(1);
  });
});

describe("(c) windows started when a pause landed run once after the resume", () => {
  test("they hand themselves back while paused, and the next tick after the resume claims them again", async () => {
    await world.tick();
    await world.db.schedules.pause(ID, "paused", NOW);
    for (const id of [...world.pending.keys()]) {
      expect(await world.run(id)).toEqual({ outcome: "idle", reason: "paused" });
    }
    expect(world.runs).toEqual([]);
    expect(await world.tick()).toEqual({ started: 0, existing: 0, skipped: 0 });
    await world.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW);
    expect(await world.tick()).toEqual({ started: 3, existing: 0, skipped: 0 });
    await world.drain();
    expect(outcomes(world)).toEqual([
      [day("2026-12-02"), "success"],
      [day("2026-12-03"), "success"],
      [day("2026-12-04"), "success"],
    ]);
  });

  test("a window handed back while paused, and a resume landing mid-run, still runs once", async () => {
    await world.tick();
    const ids = [...world.pending.keys()];
    await world.db.schedules.pause(ID, "paused", NOW);
    await Promise.all([
      ...ids.map((id) => world.run(id)),
      world.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW),
    ]);
    await world.drain();
    expect(outcomes(world).map(([start]) => start)).toEqual([day("2026-12-02"), day("2026-12-03"), day("2026-12-04")]);
  });
});

describe("(d) a window older than the catch-up bound is recorded as skipped", () => {
  test("periods older than seven are one skipped row, recorded once, and the seven run", async () => {
    const each = await platform({ ...schedule, nextWindowStart: new Date(day("2026-11-24")) });
    const both = await Promise.all([each.tick(), each.tick()]);
    expect(both.reduce((sum, one) => sum + one.started, 0)).toBe(7);
    expect(both.reduce((sum, one) => sum + one.skipped, 0)).toBe(4);
    await each.drain();
    const rows = outcomes(each);
    expect(rows[0]).toEqual([day("2026-11-24"), "skipped"]);
    expect(rows.slice(1).map(([, outcome]) => outcome)).toEqual(Array(7).fill("success"));
    const skipped = each.runs.find((row) => row.outcome === "skipped");
    expect(skipped?.windowEnd).toEqual(new Date(day("2026-11-28")));
    expect(skipped?.detail).toBe("4 periods were older than the last seven, so they were skipped.");
  });

  test("a window handed back while paused that falls behind the bound before the resume is skipped", async () => {
    await world.tick();
    await world.db.schedules.pause(ID, "paused", NOW);
    for (const id of [...world.pending.keys()]) await world.run(id);
    await world.db.schedules.resume(ID, { kind: "person", id: "user-2", onBehalfOf: null }, NOW);
    const later = new Date(NOW.getTime() + 6 * DAY);
    await world.tick(later);
    for (const id of [...world.pending.keys()]) await world.run(id);
    const rows = outcomes(world);
    expect(rows.filter(([, outcome]) => outcome === "skipped").map(([start]) => start)).toEqual([
      day("2026-12-02"),
      day("2026-12-03"),
    ]);
    expect(rows.filter(([, outcome]) => outcome === "success")).toHaveLength(7);
    expect(rows).toHaveLength(9);
  });
});

describe("a retried step never loses or repeats a window's outcome", () => {
  test("a skip span settled while a tick step retries is not discovered again, and no second skip appears", async () => {
    const each = await platform({ ...schedule, nextWindowStart: new Date(day("2026-11-24")) });
    let fails = 0;
    each.hooks.startFails = (id) => id.includes("20261204T0000") && fails++ < 2;
    each.hooks.betweenRetries = async () => {
      for (const id of [...each.pending.keys()]) await each.run(id);
    };
    await each.tick();
    await each.drain();
    await each.tick(new Date(NOW.getTime() + 2 * DAY));
    await each.drain();
    expect(outcomes(each).filter(([, outcome]) => outcome === "skipped")).toEqual([[day("2026-11-24"), "skipped"]]);
    expect(await each.db.windows.owed(ID)).toEqual([]);
  });

  test("a claimed window whose start failed until it fell behind the catch-up bound is started, and recorded as skipped", async () => {
    world.hooks.startFails = () => true;
    await expect(world.tick()).rejects.toThrow(/binding is down/);
    world.hooks.startFails = () => false;
    const later = new Date(NOW.getTime() + 7 * DAY);
    world.clock = later;
    expect(await world.tick(later)).toEqual({ started: 7, existing: 0, skipped: 3 });
    for (const id of [...world.pending.keys()]) await world.run(id);
    world.clock = new Date(later.getTime() + DAY);
    await world.tick(world.clock);
    for (const id of [...world.pending.keys()]) await world.run(id);
    const rows = outcomes(world);
    expect(rows.filter(([, outcome]) => outcome === "skipped").map(([start]) => start)).toEqual([
      day("2026-12-02"),
      day("2026-12-03"),
      day("2026-12-04"),
    ]);
    expect(rows.filter(([, outcome]) => outcome === "success")).toHaveLength(8);
    expect(await world.db.windows.owed(ID)).toEqual([]);
  });

  test("an audit emit that fails after the run-log append does not append again", async () => {
    world.hooks.emitFails = (n) => n === 0;
    await world.drain();
    expect(outcomes(world)).toEqual([
      [day("2026-12-02"), "success"],
      [day("2026-12-03"), "success"],
      [day("2026-12-04"), "success"],
    ]);
  });

  test("an append Basin took before it timed out is sent again under the same run id, which the deduped read counts once", async () => {
    world.hooks.insert = (n) => (n === 0 ? "accept" : "ok");
    await world.drain();
    const [first, second] = world.runs;
    expect(world.runs).toHaveLength(4);
    expect(second?.runId).toBe(first?.runId);
    expect(new Set(world.runs.map((row) => row.runId)).size).toBe(3);
    expect(first?.runId).toBe(`${ID}/${day("2026-12-02")}/1`);
  });

  test("a skip span's run-log append retried after a tick ran in between is recorded once", async () => {
    const each = await platform({ ...schedule, nextWindowStart: new Date(day("2026-11-24")) });
    await each.tick();
    each.hooks.insert = (n) => (n === 0 ? "fail" : "ok");
    let ticked = false;
    each.hooks.betweenRetries = async () => {
      if (ticked) return;
      ticked = true;
      await each.tick(new Date(NOW.getTime() + 2 * DAY));
    };
    const skip = [...each.pending.keys()].find((id) => id.includes("20261124")) as string;
    expect(await each.run(skip)).toEqual({ outcome: "skipped", periods: 4 });
    expect(outcomes(each)).toEqual([[day("2026-11-24"), "skipped"]]);
  });

  test("a run-log append that fails through every retry leaves the window settled and the run log without it", async () => {
    world.hooks.insert = () => "fail";
    await world.tick();
    const [id] = [...world.pending.keys()];
    await expect(world.run(id as string)).rejects.toThrow(/Basin did not answer/);
    expect(await world.db.windows.get(ID, new Date(day("2026-12-02")))).toMatchObject({
      state: "done",
      outcome: "success",
    });
    expect(world.runs).toEqual([]);
  });

  test("an owner erased by the account purge between a failed append and its retry stays erased in the run log and the audit", async () => {
    world.hooks.insert = (n) => (n === 0 ? "fail" : "ok");
    let purged = false;
    world.hooks.betweenRetries = async () => {
      if (purged) return;
      purged = true;
      await world.db.schedules.pseudonymizeOwner("user-1", ERASED_PRINCIPAL, NOW);
      world.runs.splice(0, world.runs.length, ...world.runs.filter((row) => row.callerId !== "user-1"));
    };
    await world.tick();
    const [id] = [...world.pending.keys()];
    expect(await world.run(id as string)).toMatchObject({ outcome: "success" });
    expect(world.runs.map((row) => row.callerId)).toEqual([ERASED_PRINCIPAL]);
    expect(JSON.stringify(world.events)).not.toContain("user-1");
    expect(world.events.map((event) => event.action)).toEqual(["lakehouse/schedule_run"]);
  });
});
