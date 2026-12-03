// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { createBasin } from "@pithy-sh/basin/src/basin";
import { BasinError } from "@pithy-sh/basin/src/error";
import type { ReplaceScope } from "@pithy-sh/basin/src/iceberg/filter";
import type { Materialization, TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { SqlClient } from "@pithy-sh/basin/src/sql/client";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { manifest, pageViews, pageViewsDaily, version } from "@pithy-sh/basin/src/testing/exampleTables";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { beforeEach, describe, expect, test } from "vitest";
import { SystemSchedulesConfig } from "../config/config";
import type { ScheduleRecord } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import type { SavedQueryStore } from "../data/store";
import type { WindowLedger } from "../data/windowLedger";
import { basinSystemJobs } from "../define/systemJobs";
import type { QueryLakehouse } from "../queries/registry";
import { type QueryRun, queryRuns } from "../queries/runLog";
import { claimWindow, dailyPagesRecord, scheduleDatabase } from "../testing/schedules";
import { ROLLUP_JOB, rollupLakehouse, rollupManifest, servedRollupLakehouse } from "../testing/systemJobs";
import type { OwnerStanding } from "./owner";
import { runSchedule, type ScheduleStep, type StepRetries } from "./run";
import { declaredFor, reconcileSystemSchedules, resolveSystemSchedules, systemScheduleId } from "./system";

const ID = "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d";
const params = {
  scheduleId: ID,
  windowStart: "2026-12-01T00:00:00.000Z",
  windowEnd: "2026-12-02T00:00:00.000Z",
  attempt: 1,
};
const NOW = new Date("2026-12-02T02:15:00.000Z");
const tables = [pageViews, pageViewsDaily, queryRuns];
const versions = {
  format: 1 as const,
  tables: {
    ...manifest.tables,
    queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
  },
};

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
  ownerKind: "agent",
  ownerId: "explorer",
  ownerOnBehalfOf: "user-1",
  maxBytesScanned: null,
  status: "active",
  pausedReason: null,
  pausedAt: null,
  nextWindowStart: new Date("2026-12-02T00:00:00.000Z"),
  materialization: null,
  systemJob: null,
  lakehouse: null,
  createdAt: NOW,
  updatedAt: NOW,
};

/** A step that runs each body, retrying a throw as many times as its policy allows. */
function retryingStep() {
  const calls: string[] = [];
  const step = {
    async do<T>(name: string, policy: StepRetries | (() => Promise<T>), body?: () => Promise<T>): Promise<T> {
      const fn = typeof policy === "function" ? policy : (body as () => Promise<T>);
      const limit = typeof policy === "function" ? 0 : policy.retries.limit;
      for (let attempt = 0; ; attempt += 1) {
        calls.push(name);
        try {
          return await fn();
        } catch (error) {
          if (attempt >= limit) throw error;
        }
      }
    },
  };
  return { calls, step: step as ScheduleStep };
}

class Terminal extends Error {}

interface World {
  schedules: ScheduleStore;
  windows: WindowLedger;
  queries: SavedQueryStore;
  runs: QueryRun[];
  events: AuditEventInput[];
  explainBytes: { value: number };
  standing: { value: OwnerStanding };
  owners: string[];
  materialized: { materialization: Materialization; into: Table }[];
  materialize: { next: (() => Promise<unknown>)[] };
}

let world: World;

/** Open a window in the ledger and claim it, as a tick does before it starts the claim's run. */
async function claim(db: { schedules: ScheduleStore; windows: WindowLedger }, start: string) {
  const from = new Date(start);
  await claimWindow(db, ID, from, new Date(from.getTime() + 86_400_000));
}

function deps() {
  const sql: SqlClient = {
    async query(statement) {
      const plan = JSON.stringify({ name: "DataSourceExec", bytes: world.explainBytes.value, rows_estimate: 10 });
      return {
        requestId: "r",
        columns: [],
        rows: statement.startsWith("explain") ? [{ plan }] : [],
        metrics: { bytes_scanned: 0 },
        bytesScanned: 0,
        durationMs: 1,
        cached: false,
      };
    },
  };
  const basin = createBasin({ tables, versions, sql });
  const lakehouse = {
    db: basin.db,
    execute: basin.execute,
    compile: async (query: { compile(): unknown }) => query.compile(),
    queryRuns: {
      insert: async (rows: readonly QueryRun[]) => {
        world.runs.push(...rows);
      },
    },
  } as unknown as QueryLakehouse;
  return {
    schedules: world.schedules,
    windows: world.windows,
    queries: world.queries,
    tables,
    owner: async (owner: { id: string; onBehalfOf: string | null }) => {
      world.owners.push(owner.onBehalfOf ?? owner.id);
      return world.standing.value;
    },
    lakehouse: () => lakehouse,
    materialize: async (materialization: Materialization, into: Table) => {
      world.materialized.push({ materialization, into });
      const next = world.materialize.next.shift();
      if (next !== undefined) await next();
      return { rowsWritten: 12, rowsReplaced: 3, bytesScanned: 4096, durationMs: 250 };
    },
    emit: async (event: AuditEventInput) => void world.events.push(event),
    now: () => NOW,
  };
}

beforeEach(async () => {
  const db = await scheduleDatabase(new DatabaseSync(":memory:"));
  await db.schedules.insert(schedule);
  await claim(db, params.windowStart);
  world = {
    schedules: db.schedules,
    windows: db.windows,
    queries: db.queries,
    runs: [],
    events: [],
    explainBytes: { value: 5000 },
    standing: { value: { allowed: true } },
    owners: [],
    materialized: [],
    materialize: { next: [] },
  };
});

describe("a scheduled run", () => {
  test("checks the owner first, materializes the window as the owner, appends one run-log row, and is audited as the schedule", async () => {
    const { step } = retryingStep();
    expect(await runSchedule(deps(), step, Terminal, params)).toEqual({
      outcome: "success",
      rowsWritten: 12,
      bytesScanned: 4096,
    });
    expect(world.owners).toEqual(["user-1"]);
    expect(world.materialized).toHaveLength(1);
    const compiled = world.materialized[0]?.materialization
      .query(
        createBasin({ tables, versions, sql: { query: async () => Promise.reject(new Error("no")) } }).db as never,
        {},
      )
      .compile() as { sql: string };
    expect(compiled.sql).toContain(`"tenant_id" = 'org-1'`);
    expect(world.materialized[0]?.into).toBe(pageViewsDaily);
    expect(world.runs).toEqual([
      expect.objectContaining({
        queryName: "daily-pages",
        kind: "scheduled",
        callerKind: "agent",
        callerId: "explorer",
        organizationId: "org-1",
        outcome: "success",
        bytesScanned: 4096,
        durationMs: 250,
        scheduleId: ID,
        windowStart: new Date(params.windowStart),
        windowEnd: new Date(params.windowEnd),
        rowsWritten: 12,
        detail: null,
      }),
    ]);
    expect(queryRuns.schema.safeParse(world.runs[0]).success).toBe(true);
    expect(world.events).toEqual([
      expect.objectContaining({
        action: "lakehouse/schedule_run",
        outcome: "success",
        actorType: "service",
        actorId: `schedule:${ID}`,
        resourceId: ID,
        tenant: "org-1",
        metadata: expect.objectContaining({ onBehalfOf: "explorer", ownerKind: "agent", ownerOnBehalfOf: "user-1" }),
      }),
    ]);
  });

  test("an owner without the power pauses the schedule with the reason, runs nothing, and records the refusal", async () => {
    world.standing.value = { allowed: false, reason: "owner_lacks_power" };
    const { step } = retryingStep();
    expect(await runSchedule(deps(), step, Terminal, params)).toEqual({
      outcome: "refused",
      reason: "owner_lacks_power",
    });
    expect(world.materialized).toEqual([]);
    expect(await world.schedules.get(ID)).toMatchObject({ status: "paused", pausedReason: "owner_lacks_power" });
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "refused", rowsWritten: null })]);
    expect(world.runs[0]?.detail).toMatch(/no longer holds analytics:read/);
    expect(world.events.map((event) => [event.action, event.outcome])).toEqual([
      ["lakehouse/schedule_paused", "success"],
      ["lakehouse/schedule_run", "denied"],
    ]);
  });

  test("a deleted, suspended or departed owner, or a revoked agent, pauses with its own reason", async () => {
    const reasons = ["owner_inactive", "owner_not_member", "organization_inactive", "agent_revoked"] as const;
    for (const [index, reason] of reasons.entries()) {
      await world.schedules.resume(ID, { kind: "agent", id: "explorer", onBehalfOf: "user-1" }, NOW);
      world.standing.value = { allowed: false, reason };
      const windowStart = `2026-11-2${index + 6}T00:00:00.000Z`;
      await claim(world, windowStart);
      await runSchedule(deps(), retryingStep().step, Terminal, { ...params, windowStart });
      expect((await world.schedules.get(ID))?.pausedReason).toBe(reason);
    }
  });

  test("an estimate above the saved query's ceiling refuses the run, recorded, and leaves the schedule running", async () => {
    world.explainBytes.value = 2_000_000;
    expect(await runSchedule(deps(), retryingStep().step, Terminal, params)).toEqual({
      outcome: "refused",
      reason: "over_ceiling",
    });
    expect(world.materialized).toEqual([]);
    expect((await world.schedules.get(ID))?.status).toBe("active");
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "refused" })]);
    expect(world.runs[0]?.detail).toMatch(/2000000 bytes is above the ceiling of 1000000/);
    expect(world.events.at(-1)).toMatchObject({
      outcome: "denied",
      metadata: expect.objectContaining({ estimatedBytes: 2_000_000, ceiling: 1_000_000 }),
    });
  });

  test("a plan the ceiling cannot measure fails the run once, recorded, and is not retried", async () => {
    world.explainBytes.value = Number.NaN;
    const { calls, step } = retryingStep();
    await expect(runSchedule(deps(), step, Terminal, params)).rejects.toBeInstanceOf(Terminal);
    expect(calls.filter((name) => name === "check")).toHaveLength(1);
    expect(world.materialized).toEqual([]);
    expect(world.runs[0]?.detail).toMatch(/no scan the ceiling can measure/);
  });

  test("a schedule's lower ceiling holds a run the saved query's would let through", async () => {
    await world.schedules.remove(ID);
    await world.schedules.insert({ ...schedule, maxBytesScanned: 1000 });
    await claim(world, params.windowStart);
    expect(await runSchedule(deps(), retryingStep().step, Terminal, params)).toEqual({
      outcome: "refused",
      reason: "over_ceiling",
    });
  });

  test("a failure materialize() marks retryable is retried by the step, and the run then succeeds", async () => {
    world.materialize.next = [
      async () => {
        throw new BasinError("edge", "80001", { retryable: true });
      },
    ];
    const { calls, step } = retryingStep();
    expect((await runSchedule(deps(), step, Terminal, params)).outcome).toBe("success");
    expect(calls.filter((name) => name === "materialize")).toHaveLength(2);
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "success" })]);
  });

  test("a final failure is recorded, not retried, and ends the instance with the terminal error", async () => {
    world.materialize.next = [
      async () => {
        throw new BasinError("invalid_row", "row 0 is outside the window, final.", { retryable: false });
      },
    ];
    const { calls, step } = retryingStep();
    await expect(runSchedule(deps(), step, Terminal, params)).rejects.toBeInstanceOf(Terminal);
    expect(calls.filter((name) => name === "materialize")).toHaveLength(1);
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "failure", bytesScanned: 0, rowsWritten: null })]);
    expect(world.runs[0]?.detail).toMatch(/outside the window/);
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/schedule_run", outcome: "failure" });
    expect((await world.schedules.get(ID))?.status).toBe("active");
  });

  test("a retryable failure that never clears is recorded once the retries run out", async () => {
    const fail = async () => {
      throw new BasinError("network", "no answer", { retryable: true });
    };
    world.materialize.next = [fail, fail, fail, fail, fail, fail];
    const { calls, step } = retryingStep();
    await expect(runSchedule(deps(), step, Terminal, params)).rejects.toBeInstanceOf(Terminal);
    expect(calls.filter((name) => name === "materialize")).toHaveLength(6);
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "failure" })]);
    expect(world.runs[0]?.detail).toMatch(/Retried until the step gave up/);
  });

  test("a paused schedule hands its window back, a deleted one does nothing, and neither records anything", async () => {
    await world.schedules.pause(ID, "paused", NOW);
    expect(await runSchedule(deps(), retryingStep().step, Terminal, params)).toEqual({
      outcome: "idle",
      reason: "paused",
    });
    expect(await world.windows.get(ID, new Date(params.windowStart))).toMatchObject({ state: "open", attempt: 1 });
    await world.windows.claim(ID, new Date(params.windowStart), 1, null, NOW);
    await world.schedules.remove(ID);
    expect(await runSchedule(deps(), retryingStep().step, Terminal, { ...params, attempt: 2 })).toEqual({
      outcome: "idle",
      reason: "superseded",
    });
    expect(world.runs).toEqual([]);
    expect(world.events).toEqual([]);
  });

  test("a check that fails retryably until the step gives up is recorded as a failure and audited", async () => {
    const failing: SqlClient = {
      async query() {
        throw new BasinError("edge", "Basin 503", { retryable: true, status: 503 });
      },
    };
    const basin = createBasin({ tables, versions, sql: failing });
    const lakehouse = {
      db: basin.db,
      queryRuns: { insert: async (rows: readonly QueryRun[]) => void world.runs.push(...rows) },
    } as unknown as QueryLakehouse;
    const { calls, step } = retryingStep();
    await expect(runSchedule({ ...deps(), lakehouse: () => lakehouse }, step, Terminal, params)).rejects.toBeInstanceOf(
      Terminal,
    );
    expect(calls.filter((name) => name === "check")).toHaveLength(1);
    expect(world.materialized).toEqual([]);
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "failure", rowsWritten: null })]);
    expect(world.runs[0]?.detail).toMatch(/Basin 503/);
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/schedule_run", outcome: "failure" });
  });

  test("an owner check that throws until the step gives up is recorded as a failure", async () => {
    const { step } = retryingStep();
    const broken = {
      ...deps(),
      owner: async () => {
        throw new Error("D1 is unavailable");
      },
    };
    await expect(runSchedule(broken, step, Terminal, params)).rejects.toBeInstanceOf(Terminal);
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "failure" })]);
    expect(world.runs[0]?.detail).toMatch(/D1 is unavailable/);
    expect((await world.schedules.get(ID))?.status).toBe("active");
  });

  test("a deleted saved query pauses the schedule", async () => {
    await world.queries.remove(dailyPagesRecord.name);
    expect(await runSchedule(deps(), retryingStep().step, Terminal, params)).toEqual({
      outcome: "refused",
      reason: "query_deleted",
    });
    expect((await world.schedules.get(ID))?.pausedReason).toBe("query_deleted");
  });

  test("the run's values come from the schedule: a stored argument for a caller-bound parameter fails the run", async () => {
    await world.schedules.remove(ID);
    await world.schedules.insert({ ...schedule, arguments: { tenantId: "org-2" } });
    await claim(world, params.windowStart);
    await expect(runSchedule(deps(), retryingStep().step, Terminal, params)).rejects.toBeInstanceOf(Terminal);
    expect(world.materialized).toEqual([]);
    expect(world.runs[0]?.detail).toMatch(/tenantId is bound from the caller/);
  });
});

describe("a run of a schedule declared in code", () => {
  const declared = resolveSystemSchedules(
    SystemSchedulesConfig.parse({
      "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily", at: "02:15" } },
    }),
    servedRollupLakehouse,
  );
  let systemParams: typeof params;

  /** A Basin over the rollup lakehouse, with the jobs `definition` declares, that records what it sends and writes. */
  function basinFor(definition: typeof servedRollupLakehouse) {
    const sent: string[] = [];
    const written: ReplaceScope[] = [];
    const sql: SqlClient = {
      async query(statement) {
        sent.push(statement);
        return {
          requestId: "r",
          columns: [],
          rows: [],
          metrics: { bytes_scanned: 64 },
          bytesScanned: 64,
          durationMs: 1,
          cached: false,
        };
      },
    };
    const writer: TableWriter = {
      async replaceWindow(_namespace, _table, scope) {
        written.push(scope);
        return { replacedRows: 0, writtenRows: 0, attempts: 1 };
      },
      async backfillDay() {
        return { replacedRows: 0, writtenRows: 0, attempts: 1 };
      },
      clearDay: async () => Promise.reject(new Error("a scheduled run clears no backfilled day")),
    };
    const basin = createBasin({
      tables: definition.tables,
      versions: rollupManifest,
      sql,
      writer,
      systemJobs: basinSystemJobs(definition),
    });
    return { sent, written, basin };
  }

  function systemDeps(basin: ReturnType<typeof basinFor>["basin"]) {
    return {
      ...deps(),
      materialize: async (materialization: Materialization, into: Table, values?: Record<string, unknown>) =>
        basin.materialize(materialization as never, { into, params: (values ?? {}) as never }),
      system: (row: ScheduleRecord) => declaredFor(declared, row),
    };
  }

  beforeEach(async () => {
    await reconcileSystemSchedules(world.schedules, declared, new Date("2026-12-01T03:00:00.000Z"));
    const id = await systemScheduleId("analytics", "daily-pages-all");
    await claimWindow(world, id, new Date(params.windowStart), new Date(params.windowEnd));
    systemParams = { ...params, scheduleId: id };
  });

  test("reads every tenant under its job, writes every tenant's window, and records the system as its actor", async () => {
    const { sent, written, basin } = basinFor(servedRollupLakehouse);
    const { step } = retryingStep();
    expect(await runSchedule(systemDeps(basin), step, Terminal, systemParams)).toMatchObject({ outcome: "success" });
    expect(world.owners).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toContain('"tenant_id" =');
    expect(sent[0]).toContain(`"occurred_at" >= TIMESTAMP '2026-12-01T00:00:00.000Z'`);
    expect(written).toEqual([expect.objectContaining({ equals: {} })]);
    expect(world.runs).toEqual([
      expect.objectContaining({
        queryName: null,
        kind: "scheduled",
        callerKind: "system",
        callerId: ROLLUP_JOB,
        organizationId: null,
        outcome: "success",
        scheduleId: systemParams.scheduleId,
      }),
    ]);
    expect(queryRuns.schema.safeParse(world.runs[0]).success).toBe(true);
    expect(world.events).toEqual([
      expect.objectContaining({
        action: "lakehouse/schedule_run",
        outcome: "success",
        actorType: "system",
        actorId: null,
        tenant: null,
        metadata: expect.objectContaining({ systemJob: ROLLUP_JOB, materialization: "allTenantsPages" }),
      }),
    ]);
  });

  test("an undeclared job refuses the read before anything is sent, and the run is recorded as failed", async () => {
    const { sent, written, basin } = basinFor(rollupLakehouse);
    const { step } = retryingStep();
    await expect(runSchedule(systemDeps(basin), step, Terminal, systemParams)).rejects.toBeInstanceOf(Terminal);
    expect(sent).toEqual([]);
    expect(written).toEqual([]);
    expect(world.runs).toEqual([
      expect.objectContaining({
        callerKind: "system",
        outcome: "failure",
        detail: expect.stringContaining("daily-rollup"),
      }),
    ]);
  });

  test("a schedule no longer declared fails its run without reading anything", async () => {
    const { sent, basin } = basinFor(servedRollupLakehouse);
    const { step } = retryingStep();
    const gone = { ...systemDeps(basin), system: () => undefined };
    await expect(runSchedule(gone, step, Terminal, systemParams)).rejects.toBeInstanceOf(Terminal);
    expect(sent).toEqual([]);
    expect(world.runs).toEqual([
      expect.objectContaining({ outcome: "failure", detail: expect.stringContaining("no longer declared") }),
    ]);
  });
});
