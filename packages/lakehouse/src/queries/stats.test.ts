// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { createBasin } from "@pithy-sh/basin/src/basin";
import { version } from "@pithy-sh/basin/src/testing/exampleTables";
import { sqliteBasin } from "@pithy-sh/basin/src/testing/sqlite";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import type { Kysely } from "kysely";
import { describe, expect, test } from "vitest";
import type { AnyTables } from "./compile";
import { queryRuns, UNSCHEDULED } from "./runLog";
import { foldStats, statsQuery } from "./stats";

const manifest: VersionManifest = {
  format: 1,
  tables: {
    queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
  },
};

/** The run log at two versions: one from before the scheduling columns, and the current one. */
const twoVersions: VersionManifest = {
  format: 1,
  tables: {
    queryRuns: {
      namespace: "pithy_lakehouse",
      versions: [
        version(
          "query_runs__0000aaaa",
          queryRuns.fields.filter(
            (field) =>
              !["run_id", "schedule_id", "window_start", "window_end", "rows_written", "detail"].includes(field.name),
          ),
          false,
        ),
        version("query_runs__0000bbbb", queryRuns.fields),
      ],
    },
  },
};

function scheduled(
  scheduleId: string,
  outcome: "success" | "failure" | "refused" | "skipped",
  bytes: number,
  rows: number | null,
  ranAt: string,
) {
  return {
    ...run("top-pages", outcome === "success" ? "success" : "failure", bytes, ranAt),
    kind: "scheduled",
    outcome,
    schedule_id: scheduleId,
    window_start: "2026-11-01T00:00:00.000Z",
    window_end: "2026-11-02T00:00:00.000Z",
    rows_written: rows,
    detail: null,
  };
}

let runs = 0;

function run(queryName: string | null, outcome: "success" | "failure", bytes: number, ranAt: string) {
  runs += 1;
  return {
    run_id: `run-${runs}`,
    query_name: queryName,
    kind: queryName === null ? "adhoc" : "named",
    caller_kind: "person",
    caller_id: "user-1",
    organization_id: "org-1",
    outcome,
    bytes_scanned: bytes,
    duration_ms: 100,
    request_id: "r",
    ran_at: ranAt,
    __ingest_ts: ranAt,
  };
}

/** A row as a version from before the run id and the scheduling columns holds it. */
function withoutRunId(row: ReturnType<typeof run>) {
  const { run_id: _runId, ...rest } = row;
  return rest;
}

describe("statsQuery", () => {
  test("reads one saved query's runs, failures, bytes and duration from the run log, and nothing else's", async () => {
    const sqlite = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    sqlite.land("query_runs__0000aaaa", [
      run("top-pages", "success", 1000, "2026-11-01T00:00:00.000Z"),
      run("top-pages", "success", 500, "2026-11-02T00:00:00.000Z"),
      run("top-pages", "failure", 0, "2026-11-03T00:00:00.000Z"),
      run("other", "success", 9999, "2026-11-01T00:00:00.000Z"),
      run(null, "success", 7777, "2026-11-01T00:00:00.000Z"),
    ]);
    const basin = createBasin({ tables: [queryRuns], versions: manifest, sql: sqlite.client });
    const db = basin.db as unknown as Kysely<AnyTables>;
    const stats = foldStats((await statsQuery(db, "top-pages").execute()) as Record<string, unknown>[]);
    expect(stats).toEqual({
      runs: 3,
      failures: 1,
      refused: 0,
      skipped: 0,
      bytesScanned: 1500,
      rowsWritten: 0,
      durationMs: 300,
      lastRanAt: new Date("2026-11-03T00:00:00.000Z"),
    });

    const windowed = foldStats(
      (await statsQuery(db, "top-pages", {
        from: new Date("2026-11-02T00:00:00.000Z"),
        to: new Date("2026-11-03T00:00:00.000Z"),
      }).execute()) as Record<string, unknown>[],
    );
    expect(windowed).toMatchObject({ runs: 1, failures: 0, bytesScanned: 500 });
  });

  test("reads across a version from before the scheduling columns: a query's runs from both, a schedule's from one", async () => {
    const sqlite = sqliteBasin(twoVersions, () => new DatabaseSync(":memory:"));
    sqlite.land("query_runs__0000aaaa", [
      withoutRunId(run("top-pages", "success", 1000, "2026-11-01T00:00:00.000Z")),
      withoutRunId(run("top-pages", "failure", 0, "2026-11-01T01:00:00.000Z")),
    ]);
    sqlite.land("query_runs__0000bbbb", [
      scheduled("sch-1", "success", 300, 40, "2026-11-02T02:15:00.000Z"),
      scheduled("sch-1", "refused", 0, null, "2026-11-03T02:15:00.000Z"),
      scheduled("sch-1", "skipped", 0, null, "2026-11-03T02:15:00.000Z"),
      scheduled("sch-2", "success", 50, 7, "2026-11-02T02:15:00.000Z"),
    ]);
    const basin = createBasin({ tables: [queryRuns], versions: twoVersions, sql: sqlite.client });
    const db = basin.db as unknown as Kysely<AnyTables>;
    const byQuery = foldStats((await statsQuery(db, { query: "top-pages" }).execute()) as Record<string, unknown>[]);
    expect(byQuery).toEqual({
      runs: 4,
      failures: 1,
      refused: 1,
      skipped: 1,
      bytesScanned: 1350,
      rowsWritten: 47,
      durationMs: 600,
      lastRanAt: new Date("2026-11-02T02:15:00.000Z"),
    });
    const bySchedule = foldStats((await statsQuery(db, { schedule: "sch-1" }).execute()) as Record<string, unknown>[]);
    expect(bySchedule).toMatchObject({ runs: 1, refused: 1, skipped: 1, bytesScanned: 300, rowsWritten: 40 });
  });

  test("counts an append retried after Basin took it once, and keeps runs from before the run id apart", async () => {
    const sqlite = sqliteBasin(twoVersions, () => new DatabaseSync(":memory:"));
    sqlite.land("query_runs__0000aaaa", [
      withoutRunId(run("top-pages", "success", 10, "2026-11-01T00:00:00.000Z")),
      withoutRunId({ ...run("top-pages", "success", 20, "2026-11-01T00:00:00.000Z"), caller_id: "user-2" }),
      withoutRunId(run("top-pages", "success", 30, "2026-11-01T01:00:00.000Z")),
    ]);
    const retried = scheduled("sch-1", "success", 300, 40, "2026-11-02T02:15:00.000Z");
    sqlite.land("query_runs__0000bbbb", [retried, { ...retried, __ingest_ts: "2026-11-02T02:16:00.000Z" }]);
    const basin = createBasin({ tables: [queryRuns], versions: twoVersions, sql: sqlite.client });
    const db = basin.db as unknown as Kysely<AnyTables>;
    const bySchedule = foldStats((await statsQuery(db, { schedule: "sch-1" }).execute()) as Record<string, unknown>[]);
    expect(bySchedule).toMatchObject({ runs: 1, bytesScanned: 300, rowsWritten: 40 });
    const byQuery = foldStats((await statsQuery(db, { query: "top-pages" }).execute()) as Record<string, unknown>[]);
    expect(byQuery).toMatchObject({ runs: 4, bytesScanned: 360 });
  });

  test("filters on the name with an inlined literal", () => {
    const basin = createBasin({
      tables: [queryRuns],
      versions: manifest,
      sql: { query: async () => Promise.reject(new Error("not sent")) },
    });
    const sql = statsQuery(basin.db as unknown as Kysely<AnyTables>, "it's").compile().sql;
    expect(sql).toContain(`'it''s'`);
    expect(sql).not.toContain(`"kind" =`);
    expect(statsQuery(basin.db as unknown as Kysely<AnyTables>, { schedule: "sch-1" }).compile().sql).toContain(
      `"schedule_id" = 'sch-1'`,
    );
  });
});

describe("foldStats", () => {
  test("is all zeros and no last run for a query that never ran", () => {
    expect(foldStats([])).toEqual({
      runs: 0,
      failures: 0,
      refused: 0,
      skipped: 0,
      bytesScanned: 0,
      rowsWritten: 0,
      durationMs: 0,
      lastRanAt: null,
    });
  });

  test("reads counts Basin returns as strings or bigints", () => {
    expect(
      foldStats([{ outcome: "success", runs: "2", bytesScanned: 10n, durationMs: null, lastRanAt: "nope" }]),
    ).toEqual({
      runs: 2,
      failures: 0,
      refused: 0,
      skipped: 0,
      bytesScanned: 10,
      rowsWritten: 0,
      durationMs: 0,
      lastRanAt: null,
    });
  });
});

describe("queryRuns", () => {
  test("is an unguarded table in its own namespace, bounded on ranAt", () => {
    expect(queryRuns).toMatchObject({
      name: "queryRuns",
      namespace: "pithy_lakehouse",
      timeColumn: "ran_at",
      tenantColumn: undefined,
    });
  });

  test("validates a row as the insert path will", () => {
    const row = {
      runId: "run-1",
      queryName: null,
      kind: "adhoc",
      callerKind: "agent",
      callerId: "explorer",
      organizationId: null,
      outcome: "success",
      bytesScanned: 10,
      durationMs: 3,
      requestId: null,
      ranAt: new Date(),
      ...UNSCHEDULED,
    };
    expect(queryRuns.schema.safeParse(row).success).toBe(true);
    expect(queryRuns.schema.safeParse({ ...row, kind: "other" }).success).toBe(false);
  });
});
