// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { createBasin } from "@pithy-sh/basin/src/basin";
import { sync } from "@pithy-sh/basin/src/sync/sync";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { sqliteBasin } from "@pithy-sh/basin/src/testing/sqlite";
import { versionHash } from "@pithy-sh/basin/src/versions/manifest";
import type { Kysely } from "kysely";
import { describe, expect, test } from "vitest";
import type { AnyTables } from "./compile";
import { QUERY_RUNS_NAMESPACE, QUERY_RUNS_TABLE } from "./names";
import { QueryRun, queryRuns } from "./runLog";
import { foldStats, statsQuery } from "./stats";

/** The run log as it was before every run carried an id: a typed stream per version. */
const beforeRunId = defineTable({
  name: QUERY_RUNS_TABLE,
  namespace: QUERY_RUNS_NAMESPACE,
  schema: QueryRun.omit({ runId: true }),
  timeField: "ranAt",
  stream: "fixed",
});

const sync$ = (
  account: ReturnType<typeof fakeAccount>,
  table: typeof queryRuns | typeof beforeRunId,
  versions?: Parameters<typeof sync>[0]["versions"],
) =>
  sync({
    accountId: ACCOUNT,
    bucket: BUCKET,
    token: "edit-token",
    prefix: "shop_prod",
    now: () => new Date("2026-12-02T00:00:00.000Z"),
    fetch: account.fetch,
    tables: [table],
    ...(versions === undefined ? {} : { versions }),
  });

const row = (outcome: string, ranAt: string, runId?: string) => ({
  ...(runId === undefined ? {} : { run_id: runId }),
  query_name: "top-pages",
  kind: "named",
  caller_kind: "person",
  caller_id: "user-1",
  organization_id: "org-1",
  outcome,
  bytes_scanned: 10,
  duration_ms: 1,
  request_id: null,
  ran_at: ranAt,
  schedule_id: null,
  window_start: null,
  window_end: null,
  rows_written: null,
  detail: null,
  __ingest_ts: ranAt,
});

describe("queryRuns", () => {
  test("records the system as a caller, and that takes no new version: its stream field stays a string", async () => {
    expect(QueryRun.shape.callerKind.parse("system")).toBe("system");
    const without = defineTable({
      name: QUERY_RUNS_TABLE,
      namespace: QUERY_RUNS_NAMESPACE,
      schema: QueryRun.extend({ callerKind: QueryRun.shape.callerKind.exclude(["system"]) }),
      timeField: "ranAt",
      stream: "fixed",
      dedupe: { key: ["runId", "ranAt", "callerId"], fixedPerKey: "ranAt" },
    });
    expect(await versionHash(queryRuns)).toBe(await versionHash(without));
  });

  test("keeps a typed stream per version, so a version that adds the run id syncs with no shape refusal", async () => {
    expect(queryRuns.stream).toBe("fixed");
    const account = fakeAccount();
    const first = await sync$(account, beforeRunId);
    account.land();
    const second = await sync$(account, queryRuns, first.versions);
    expect(second.actions.map((action) => action.action)).toContain("mint-version");
    const versions = second.versions.tables[QUERY_RUNS_TABLE]?.versions ?? [];
    expect(versions).toHaveLength(2);

    const [older, newer] = versions;
    const sqlite = sqliteBasin(second.versions, () => new DatabaseSync(":memory:"));
    sqlite.land(older?.tableName as string, [
      row("success", "2026-11-01T00:00:00.000Z"),
      row("failure", "2026-11-01T01:00:00.000Z"),
    ]);
    sqlite.land(newer?.tableName as string, [
      row("success", "2026-11-02T00:00:00.000Z", "run-1"),
      row("success", "2026-11-02T00:00:00.000Z", "run-1"),
    ]);
    const db = createBasin({ tables: [queryRuns], versions: second.versions, sql: sqlite.client })
      .db as unknown as Kysely<AnyTables>;
    const stats = foldStats((await statsQuery(db, "top-pages").execute()) as Record<string, unknown>[]);
    expect(stats).toMatchObject({ runs: 3, failures: 1, bytesScanned: 30 });
  });

  test("a stable stream would refuse that version: why the run log is pinned to typed streams", async () => {
    const stable = (schema: typeof QueryRun | ReturnType<typeof QueryRun.omit>) =>
      defineTable({ name: QUERY_RUNS_TABLE, namespace: QUERY_RUNS_NAMESPACE, schema, timeField: "ranAt" });
    const account = fakeAccount();
    const first = await sync$(account, stable(QueryRun.omit({ runId: true })) as typeof beforeRunId);
    account.land();
    await expect(sync$(account, stable(QueryRun) as typeof queryRuns, first.versions)).rejects.toThrow(
      /adds the required field runId/,
    );
  });
});
