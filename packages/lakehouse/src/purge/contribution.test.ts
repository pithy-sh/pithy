// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { createBasin } from "@pithy-sh/basin/src/basin";
import type { RowFilter } from "@pithy-sh/basin/src/iceberg/filter";
import type { SqlClient } from "@pithy-sh/basin/src/sql/client";
import { manifest, pageViews, pageViewsDaily, version } from "@pithy-sh/basin/src/testing/exampleTables";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { credentialFields, type PurgeContext, type PurgeContribution } from "@pithy-sh/core/src/capability/purge";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { beforeEach, describe, expect, test } from "vitest";
import { ERASED_PRINCIPAL } from "../data/identity";
import type { ScheduleRecord } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import type { SavedQueryStore } from "../data/store";
import type { WindowLedger } from "../data/windowLedger";
import { DEFAULT_SNAPSHOT_EXPIRATION, type SnapshotExpiration, UNRECORDED_BYTES } from "../define/expiration";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, type Lockfile, withLockEntry } from "../lock/lockfile";
import { queryRuns } from "../queries/runLog";
import { claimWindow, dailyPagesRecord, scheduleDatabase } from "../testing/schedules";
import { lakehousePurge, runsPurgeSummary, SAVED_QUERIES_PURGE_SUMMARY, SCHEDULES_PURGE_SUMMARY } from "./contribution";

const NOW = new Date("2026-12-02T10:00:00.000Z");
const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, pageViewsDaily, queryRuns] });
const versions: VersionManifest = {
  format: 1,
  tables: {
    ...manifest.tables,
    queryRuns: {
      namespace: "pithy_lakehouse",
      versions: [
        version(
          "query_runs__0000aaaa",
          queryRuns.fields.filter(
            (field) => !["schedule_id", "window_start", "window_end", "rows_written", "detail"].includes(field.name),
          ),
          false,
        ),
        version("query_runs__0000bbbb", queryRuns.fields),
      ],
    },
  },
};

const schedule: ScheduleRecord = {
  id: "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d",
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
  nextWindowStart: NOW,
  materialization: null,
  systemJob: null,
  lakehouse: null,
  createdAt: NOW,
  updatedAt: NOW,
};

let env: Record<string, unknown>;
let queries: SavedQueryStore;
let schedules: ScheduleStore;
let deleted: { namespace: string; table: string; filter: RowFilter }[];
let sent: string[];
let steps: Record<string, PurgeContribution>;

const context = (id = "user-1", type: "user" | "organization" = "user"): PurgeContext => ({
  subject: { type, id },
  env,
});

function step(name: string): PurgeContribution {
  const found = steps[name];
  if (found === undefined) throw new Error(`no ${name} step`);
  return found;
}

async function erase(name: string, at: PurgeContext = context()): Promise<void> {
  const contribution = step(name);
  if (contribution.erase === undefined) throw new Error(`${name} does not erase`);
  await contribution.erase(at);
}

async function exported(name: string, at: PurgeContext = context()): Promise<Record<string, unknown>> {
  const contribution = step(name);
  if (contribution.export === undefined) throw new Error(`${name} does not export`);
  return contribution.export(at);
}

let windows: WindowLedger;

beforeEach(async () => {
  const world = await scheduleDatabase(new DatabaseSync(":memory:"));
  queries = world.queries;
  schedules = world.schedules;
  windows = world.windows;
  await queries.insert({
    ...dailyPagesRecord,
    name: "agent-pages",
    createdByKind: "agent",
    createdById: "explorer",
    createdOnBehalfOf: "user-1",
  });
  await queries.insert({ ...dailyPagesRecord, name: "other-pages", createdById: "user-2" });
  await schedules.insert(schedule);
  env = { DB: world.d1 };
  deleted = [];
  sent = [];
  const sql: SqlClient = {
    async query(statement) {
      sent.push(statement);
      return {
        requestId: "r",
        columns: [],
        rows: [{ query_name: "daily-pages", caller_id: "user-1", bytes_scanned: 10 }],
        metrics: { bytes_scanned: 0 },
        bytesScanned: 0,
        durationMs: 1,
        cached: false,
      };
    },
  };
  const basin = createBasin({ tables: analytics.tables, versions, sql });
  const contributions = lakehousePurge({
    definition: analytics,
    lock: EMPTY_LOCKFILE,
    surface: () => ({ db: basin.db }),
    token: async () => "runtime-token",
    target: async () => ({
      basin,
      bucket: "lakehouse-analytics",
      versions,
      sql,
      writer: {
        replaceWindow: async () => Promise.reject(new Error("the purge writes no window")),
        backfillDay: async () => Promise.reject(new Error("the purge backfills nothing")),
        clearDay: async () => Promise.reject(new Error("the purge clears no backfilled day")),
      },
      deleter: {
        deleteRows: async (namespace, table, filter) => {
          deleted.push({ namespace, table, filter });
          return { deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1, attempts: 1 };
        },
      },
    }),
    now: () => NOW,
  });
  steps = Object.fromEntries(contributions.map((each) => [`${each.subject}/${each.step}`, each]));
});

describe("the saved-query step", () => {
  test("pseudonymizes a purged person's creator fields, and the record stays callable", async () => {
    await erase("user/saved-queries");
    expect(await queries.get("daily-pages")).toMatchObject({
      createdById: ERASED_PRINCIPAL,
      query: dailyPagesRecord.query,
      power: "analytics:read",
    });
    expect(await queries.get("agent-pages")).toMatchObject({
      createdById: "explorer",
      createdOnBehalfOf: ERASED_PRINCIPAL,
    });
    expect((await queries.get("other-pages"))?.createdById).toBe("user-2");
    await erase("user/saved-queries");
  });

  test("exports the records a person created, or an agent created for them", async () => {
    const data = await exported("user/saved-queries");
    const names = (data.savedQueries as { name: string }[]).map((each) => each.name);
    expect(names).toEqual(["agent-pages", "daily-pages"]);
    expect(credentialFields(data)).toEqual([]);
  });
});

describe("the schedule step", () => {
  test("pseudonymizes the owner and pauses the schedule, and exports what they owned", async () => {
    const data = await exported("user/schedules");
    expect((data.schedules as { id: string }[]).map((each) => each.id)).toEqual([schedule.id]);
    await erase("user/schedules");
    expect(await schedules.get(schedule.id)).toMatchObject({
      ownerId: ERASED_PRINCIPAL,
      status: "paused",
      pausedReason: "owner_purged",
    });
    expect((await exported("user/schedules")).schedules).toEqual([]);
  });

  test("an organization's purge deletes its schedules and their window ledger", async () => {
    const start = new Date("2026-12-01T00:00:00.000Z");
    await claimWindow({ schedules, windows }, schedule.id, start, new Date("2026-12-02T00:00:00.000Z"));
    expect(
      ((await exported("organization/schedules", context("org-1", "organization"))).schedules as unknown[]).length,
    ).toBe(1);
    await erase("organization/schedules", context("org-1", "organization"));
    expect(await schedules.get(schedule.id)).toBeUndefined();
    expect(await windows.get(schedule.id, start)).toBeUndefined();
  });
});

describe("the run-log step", () => {
  test("erases a purged person's runs through erase(), in every version of the run log", async () => {
    await erase("user/runs");
    expect(deleted.map((each) => each.table)).toEqual(["query_runs__0000aaaa", "query_runs__0000bbbb"]);
    expect(deleted.every((each) => each.namespace === "pithy_lakehouse")).toBe(true);
    expect(JSON.stringify(deleted[0]?.filter)).toContain("user-1");
  });

  test("exports the runs a person made, read from the run log", async () => {
    const data = await exported("user/runs");
    expect(data.runs).toEqual([expect.objectContaining({ callerId: "user-1" })]);
    expect(sent[0]).toContain(`"caller_id" = 'user-1'`);
    expect(sent[0]).toContain("query_runs__0000aaaa");
    expect(sent[0]).toContain("query_runs__0000bbbb");
  });

  test("its summary, which the erasure attestation carries, says the bytes leave R2 within the run log's applied age", () => {
    const recorded = (lock: Lockfile, env: string, applied: Record<string, SnapshotExpiration | null> | undefined) =>
      withLockEntry(lock, env, "analytics", {
        accountId: "account",
        bucket: "lakehouse-analytics",
        prefix: `shop_${env}_analytics`,
        versions,
        ...(applied === undefined ? {} : { snapshotExpiration: applied }),
      });
    const weekly = recorded(recorded(EMPTY_LOCKFILE, "prod", { queryRuns: DEFAULT_SNAPSHOT_EXPIRATION }), "staging", {
      queryRuns: DEFAULT_SNAPSHOT_EXPIRATION,
    });
    expect(runsPurgeSummary(analytics, weekly)).toBe(
      "Erases the person's runs from the saved-query run log, in every version. Reads stop returning them at once. The bytes leave R2 within about 7 days, the table's snapshot age, plus the wait for Basin's catalog maintenance, which runs each table on a 1 hour schedule and can start later, to expire the snapshots that still hold them.",
    );
    const monthly = recorded(EMPTY_LOCKFILE, "prod", { queryRuns: { maxSnapshotAge: "30d", minSnapshotsToKeep: 1 } });
    expect(runsPurgeSummary(analytics, monthly)).toMatch(/The bytes leave R2 within about 30 days,/);
    expect(step("user/saved-queries").summary).toBe(SAVED_QUERIES_PURGE_SUMMARY);
    expect(step("user/schedules").summary).toBe(SCHEDULES_PURGE_SUMMARY);
  });

  test("its summary claims no age until every environment's lockfile entry records one applied to the whole run log", () => {
    const unrecorded = `Erases the person's runs from the saved-query run log, in every version. Reads stop returning them at once. ${UNRECORDED_BYTES}`;
    expect(step("user/runs").summary).toBe(unrecorded);
    expect(runsPurgeSummary(analytics, EMPTY_LOCKFILE)).toBe(unrecorded);
    const entry = (applied?: Record<string, SnapshotExpiration | null>) => ({
      accountId: "account",
      bucket: "lakehouse-analytics",
      prefix: "shop_prod_analytics",
      versions,
      ...(applied === undefined ? {} : { snapshotExpiration: applied }),
    });
    const synced = withLockEntry(
      EMPTY_LOCKFILE,
      "prod",
      "analytics",
      entry({ queryRuns: DEFAULT_SNAPSHOT_EXPIRATION }),
    );
    expect(runsPurgeSummary(analytics, withLockEntry(synced, "staging", "analytics", entry()))).toBe(unrecorded);
    expect(runsPurgeSummary(analytics, withLockEntry(synced, "staging", "analytics", entry({})))).toBe(unrecorded);
    const differing = withLockEntry(
      synced,
      "staging",
      "analytics",
      entry({ queryRuns: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } }),
    );
    expect(runsPurgeSummary(analytics, differing)).toBe(unrecorded);
    expect(unrecorded).not.toMatch(/leave R2/);
  });

  test("a run log that keeps its snapshots still erases, and its summary says plainly the bytes stay", () => {
    const keeping = defineLakehouse({
      name: "analytics",
      tables: [{ ...queryRuns, maintenance: { snapshotExpiration: false } }],
    });
    const contribution = lakehousePurge({
      definition: keeping,
      lock: withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
        accountId: "account",
        bucket: "lakehouse-analytics",
        prefix: "shop_prod_analytics",
        versions,
        snapshotExpiration: { queryRuns: null },
      }),
      surface: () => ({}),
      token: async () => "",
    });
    const runs = contribution.find((each) => `${each.subject}/${each.step}` === "user/runs");
    expect(runs?.erase).toBeTypeOf("function");
    expect(runs?.summary).toBe(
      "Erases the person's runs from the saved-query run log, in every version. Reads stop returning them at once. The bytes stay in R2: the table keeps every snapshot, and the older ones still hold them.",
    );
    expect(runs?.summary).not.toMatch(/leave R2/);
  });

  test("an environment the lockfile does not reach holds no run, so there is nothing to erase or export", async () => {
    const real = lakehousePurge({
      definition: analytics,
      lock: EMPTY_LOCKFILE,
      surface: () => {
        throw new Error("no surface is built for an environment with no run log");
      },
      token: async () => "t",
    }).find((each) => each.step === "runs");
    const unsynced = { subject: { type: "user" as const, id: "user-1" }, env: { ENVIRONMENT: "prod" } };
    await expect(real?.erase?.(unsynced)).resolves.toBeUndefined();
    expect(await real?.export?.(unsynced)).toEqual({ runs: [] });
  });

  /** A run log holding `rows` for every read, through the read-only SQL path, and the statements it was sent. */
  function runLog(rows: Record<string, unknown>[]): { surface: () => unknown; sent: string[] } {
    const statements: string[] = [];
    const sql: SqlClient = {
      async query(statement) {
        statements.push(statement);
        return {
          requestId: "r",
          columns: [],
          rows,
          metrics: { bytes_scanned: 0 },
          bytesScanned: 0,
          durationMs: 1,
          cached: false,
        };
      },
    };
    const basin = createBasin({ tables: analytics.tables, versions, sql });
    return { surface: () => ({ db: basin.db }), sent: statements };
  }

  test("a run log in a lakehouse that does not schedule is refused in the Worker, naming the fix, before any writer loads", async () => {
    const tokens: string[] = [];
    const log = runLog([{ query_name: "daily-pages", caller_id: "user-1", bytes_scanned: 10 }]);
    const real = lakehousePurge({
      definition: analytics,
      lock: withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
        accountId: "acct",
        bucket: "bucket",
        prefix: "p",
        versions,
      }),
      surface: log.surface,
      token: async () => {
        tokens.push("read");
        return "t";
      },
    }).find((each) => each.step === "runs");
    const refused = await real?.erase?.({ subject: { type: "user", id: "user-1" }, env: { ENVIRONMENT: "prod" } }).then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.code).toBe("lakehouse/invalid_config");
    expect((refused as PithyError).payload.action).toMatch(/schedules: true/);
    expect((refused as PithyError).payload.action).toMatch(/pithy lakehouse delete erase --table queryRuns/);
    expect(tokens).toEqual([]);
    expect(log.sent[0]).toContain(`"caller_id" = 'user-1'`);
  });

  test("a lakehouse that does not schedule, holding no run of the person's, completes the step: none made, or erased from CI", async () => {
    const log = runLog([]);
    const real = lakehousePurge({
      definition: analytics,
      lock: withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
        accountId: "acct",
        bucket: "bucket",
        prefix: "p",
        versions,
      }),
      surface: log.surface,
      token: async () => {
        throw new Error("no token is read when nothing is left to erase");
      },
    }).find((each) => each.step === "runs");
    await expect(
      real?.erase?.({ subject: { type: "user", id: "user-1" }, env: { ENVIRONMENT: "prod" } }),
    ).resolves.toBeUndefined();
    expect(log.sent).toHaveLength(1);
    expect(log.sent[0]).toContain(`"caller_id" = 'user-1'`);
    expect(log.sent[0]).toContain("query_runs__0000bbbb");
  });

  test("an environment the lockfile reaches commits the erasure through Basin with the runtime token", async () => {
    const real = lakehousePurge({
      definition: defineLakehouse({
        name: "analytics",
        tables: [pageViews, pageViewsDaily, queryRuns],
        schedules: true,
      }),
      lock: withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
        accountId: "acct",
        bucket: "bucket",
        prefix: "p",
        versions,
      }),
      surface: () => ({}),
      token: async () => {
        throw new Error("token read");
      },
    }).find((each) => each.step === "runs");
    await expect(
      real?.erase?.({ subject: { type: "user", id: "user-1" }, env: { ENVIRONMENT: "prod" } }),
    ).rejects.toThrow("token read");
  });
});
