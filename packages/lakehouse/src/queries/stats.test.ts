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
import { queryRuns } from "./runLog";
import { foldStats, statsQuery } from "./stats";

const manifest: VersionManifest = {
  format: 1,
  tables: {
    queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
  },
};

function run(queryName: string | null, outcome: "success" | "failure", bytes: number, ranAt: string) {
  return {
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
      bytesScanned: 1500,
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

  test("filters on the name with an inlined literal", () => {
    const basin = createBasin({
      tables: [queryRuns],
      versions: manifest,
      sql: { query: async () => Promise.reject(new Error("not sent")) },
    });
    const sql = statsQuery(basin.db as unknown as Kysely<AnyTables>, "it's").compile().sql;
    expect(sql).toContain(`'it''s'`);
    expect(sql).toContain(`"kind" = 'named'`);
  });
});

describe("foldStats", () => {
  test("is all zeros and no last run for a query that never ran", () => {
    expect(foldStats([])).toEqual({ runs: 0, failures: 0, bytesScanned: 0, durationMs: 0, lastRanAt: null });
  });

  test("reads counts Basin returns as strings or bigints", () => {
    expect(
      foldStats([{ outcome: "success", runs: "2", bytesScanned: 10n, durationMs: null, lastRanAt: "nope" }]),
    ).toEqual({ runs: 2, failures: 0, bytesScanned: 10, durationMs: 0, lastRanAt: null });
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
    };
    expect(queryRuns.schema.safeParse(row).success).toBe(true);
    expect(queryRuns.schema.safeParse({ ...row, kind: "other" }).success).toBe(false);
  });
});
