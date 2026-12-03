// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createBasin } from "@pithy-sh/basin/src/basin";
import { type BasinEmulator, startBasinEmulator } from "@pithy-sh/basin/src/emulator/emulator";
import { createSqlClient } from "@pithy-sh/basin/src/sql/client";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { dailyPageRollup, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { afterEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { LOCAL_BYTES, UNRECORDED_BYTES } from "../define/expiration";
import { defineLakehouse } from "../define/lakehouse";
import { checkMaterialize, type LakehouseTarget, reviveParams, runDelete, runMaterialize, tenantValue } from "./run";

const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");

const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily],
  materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
});

let running: BasinEmulator | undefined;
afterEach(async () => {
  await running?.close();
  running = undefined;
});

const view = (tenantId: string, sessionId: string, page: string) => ({
  tenantId,
  sessionId,
  page,
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T10:00:00.000Z"),
});

/** A local target over an ephemeral emulator holding three page views for two tenants. */
async function target(): Promise<LakehouseTarget> {
  const emulator = await startBasinEmulator({ ephemeral: true, now: () => new Date("2026-11-01T12:00:00.000Z") });
  running = emulator;
  const versions = await emulator.sync(analytics.tables);
  const sql = createSqlClient(emulator.sql);
  const basin = createBasin({
    tables: analytics.tables,
    versions,
    sql,
    writer: emulator.writer,
    ingest: { token: emulator.token },
  });
  await basin.insert("pageViews", [view("acme", "s1", "/"), view("acme", "s2", "/"), view("other", "s3", "/")]);
  return { basin, bucket: emulator.bucket, versions, writer: emulator.writer, deleter: emulator.deleter, sql };
}

async function codeOf(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : `not a PithyError: ${String(error)}`;
  }
  return "resolved";
}

describe("runMaterialize", () => {
  test("runs a declared materialization by name, its dates read from JSON", async () => {
    const local = await target();
    const result = await runMaterialize(local, analytics, "dailyPageRollup", {
      tenantId: "acme",
      from: NOV_1.toISOString(),
      to: NOV_2.toISOString(),
    });
    expect(result).toMatchObject({
      lakehouse: "analytics",
      materialization: "dailyPageRollup",
      into: "pageViewsDaily",
      rowsWritten: 1,
      rowsReplaced: 0,
    });
    const rows = await local.basin.execute(
      local.basin.db
        .selectFrom("pageViewsDaily")
        .select(["page", "views"])
        .where("tenantId", "=", "acme")
        .where("day", ">=", NOV_1)
        .where("day", "<", NOV_2),
    );
    expect(rows.rows).toEqual([{ page: "/", views: 2 }]);
  });

  test("refuses parameters its Zod object refuses before any query runs", async () => {
    const queries: string[] = [];
    const local = await target();
    const watched: LakehouseTarget = {
      ...local,
      sql: {
        query: async (sql, options) => {
          queries.push(sql);
          return local.sql.query(sql, options);
        },
      },
    };
    expect(await codeOf(() => runMaterialize(watched, analytics, "dailyPageRollup", { tenantId: "" }))).toBe(
      "validation/invalid_input",
    );
    expect(await codeOf(() => runMaterialize(watched, analytics, "dailyPageRollup", "not an object"))).toBe(
      "validation/invalid_input",
    );
    expect(queries).toEqual([]);
  });

  test("refuses a name the lakehouse does not declare, naming the ones it does", async () => {
    const local = await target();
    await expect(runMaterialize(local, analytics, "weekly", {})).rejects.toMatchObject({
      payload: { code: "lakehouse/invalid_config", action: expect.stringContaining("dailyPageRollup") },
    });
  });
});

describe("runDelete", () => {
  test("a dry run counts what a purge would remove and removes nothing", async () => {
    const local = await target();
    const planned = await runDelete(
      local,
      analytics,
      { operation: "purge", table: "pageViews", tenant: "acme" },
      { dryRun: true },
    );
    expect(planned).toMatchObject({ lakehouse: "analytics", table: "pageViews", dryRun: true, deletedRows: 2 });
    const again = await runDelete(
      local,
      analytics,
      { operation: "purge", table: "pageViews", tenant: "acme" },
      { dryRun: true },
    );
    expect(again.deletedRows).toBe(2);
  });

  test("purges a tenant, expires by ingest day, and erases by field", async () => {
    const local = await target();
    const purged = await runDelete(
      local,
      analytics,
      { operation: "purge", table: "pageViews", tenant: "acme" },
      { dryRun: false },
    );
    expect(purged).toMatchObject({ dryRun: false, deletedRows: 2 });
    const erased = await runDelete(
      local,
      analytics,
      { operation: "erase", table: "pageViews", where: { sessionId: "s3" } },
      { dryRun: false },
    );
    expect(erased.deletedRows).toBe(1);
    const expired = await runDelete(
      local,
      analytics,
      { operation: "expire", table: "pageViews", before: "2026-11-03T00:00:00.000Z" },
      { dryRun: false },
    );
    expect(expired.deletedRows).toBe(0);
  });

  test("says the erased bytes leave R2 within the age sync applied, and that they stay when the table keeps snapshots", async () => {
    const local = await target();
    const erased = await runDelete(
      { ...local, snapshotExpiration: { pageViews: { maxSnapshotAge: "7d", minSnapshotsToKeep: 1 } } },
      analytics,
      { operation: "erase", table: "pageViews", where: { sessionId: "s3" } },
      { dryRun: false },
    );
    expect(erased.snapshotExpiration).toEqual({ maxSnapshotAge: "7d", minSnapshotsToKeep: 1 });
    expect(erased.bytes).toBe(
      "The bytes leave R2 within about 7 days, the table's snapshot age, plus the wait for Basin's catalog maintenance, which runs each table on a 1 hour schedule and can start later, to expire the snapshots that still hold them.",
    );

    const keeping = defineLakehouse({
      name: "analytics",
      tables: [{ ...pageViews, maintenance: { snapshotExpiration: false } }, pageViewsDaily],
    });
    const kept = await runDelete(
      { ...local, snapshotExpiration: { pageViews: null } },
      keeping,
      { operation: "erase", table: "pageViews", where: { sessionId: "s2" } },
      { dryRun: false },
    );
    expect(kept.deletedRows).toBe(1);
    expect(kept.snapshotExpiration).toBeNull();
    expect(kept.bytes).toBe(
      "The bytes stay in R2: the table keeps every snapshot, and the older ones still hold them.",
    );
  });

  test("claims no age the lockfile does not record as applied to every version of the table", async () => {
    const local = await target();
    const unrecorded = await runDelete(
      local,
      analytics,
      { operation: "erase", table: "pageViews", where: { sessionId: "s3" } },
      { dryRun: false },
    );
    expect(unrecorded.deletedRows).toBe(1);
    expect(unrecorded.snapshotExpiration).toBeUndefined();
    expect(unrecorded.bytes).toBe(UNRECORDED_BYTES);
    expect(unrecorded.bytes).not.toMatch(/leave R2/);

    const otherTable = await runDelete(
      { ...local, snapshotExpiration: { pageViewsDaily: { maxSnapshotAge: "7d", minSnapshotsToKeep: 1 } } },
      analytics,
      { operation: "erase", table: "pageViews", where: { sessionId: "s2" } },
      { dryRun: false },
    );
    expect(otherTable.bytes).toBe(UNRECORDED_BYTES);

    const applied = await runDelete(
      { ...local, snapshotExpiration: { pageViews: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } } },
      analytics,
      { operation: "erase", table: "pageViews", where: { sessionId: "s1" } },
      { dryRun: true },
    );
    expect(applied.bytes).toMatch(/^The bytes leave R2 within about 1 day,/);
  });

  test("a delete on the local emulator says no R2 holds the bytes, and points at no sync", async () => {
    const local = await target();
    const deleted = await runDelete(
      { ...local, local: true },
      analytics,
      { operation: "erase", table: "pageViews", where: { sessionId: "s3" } },
      { dryRun: false },
    );
    expect(deleted.deletedRows).toBe(1);
    expect(deleted.snapshotExpiration).toBeUndefined();
    expect(deleted.bytes).toBe(LOCAL_BYTES);
    expect(deleted.bytes).not.toMatch(/lakehouse sync/);
  });

  test("a dry-run expire counts the rows in ingest days before the bound's day", async () => {
    const local = await target();
    const planned = await runDelete(
      local,
      analytics,
      { operation: "expire", table: "pageViews", before: "2026-11-02T00:00:00.000Z" },
      { dryRun: true },
    );
    expect(planned.deletedRows).toBe(3);
    const none = await runDelete(
      local,
      analytics,
      { operation: "expire", table: "pageViews", before: "2026-11-01T23:00:00.000Z" },
      { dryRun: true },
    );
    expect(none.deletedRows).toBe(0);
  });

  test("refuses a table the lakehouse does not hold, and a date that is not one", async () => {
    const local = await target();
    expect(
      await codeOf(() =>
        runDelete(local, analytics, { operation: "purge", table: "nothing", tenant: "acme" }, { dryRun: true }),
      ),
    ).toBe("lakehouse/invalid_config");
    expect(
      await codeOf(() =>
        runDelete(local, analytics, { operation: "expire", table: "pageViews", before: "soon" }, { dryRun: true }),
      ),
    ).toBe("validation/invalid_input");
  });
});

describe("reviveParams", () => {
  test("turns an ISO string into a Date only where the Zod object takes a date", () => {
    expect(
      reviveParams(dailyPageRollup.params, { tenantId: "2026-11-01", from: "2026-11-01T00:00:00Z", to: 3 }),
    ).toEqual({ tenantId: "2026-11-01", from: new Date("2026-11-01T00:00:00Z"), to: 3 });
    expect(reviveParams(dailyPageRollup.params, ["not", "an", "object"])).toEqual(["not", "an", "object"]);
  });
});

describe("checkMaterialize", () => {
  test("answers the declared materialization and its parameters with their dates read", () => {
    const checked = checkMaterialize(analytics, "dailyPageRollup", {
      tenantId: "acme",
      from: "2026-11-01",
      to: "2026-11-02",
    });
    expect(checked.declared.into).toBe(pageViewsDaily);
    expect(checked.params).toEqual({ tenantId: "acme", from: new Date("2026-11-01"), to: new Date("2026-11-02") });
    expect(() => checkMaterialize(analytics, "dailyPageRollup", { tenantId: "acme" })).toThrow(PithyError);
  });
});

describe("tenantValue", () => {
  test("reads the command line's string as the tenant column takes it", () => {
    expect(tenantValue(analytics, "pageViews", "acme")).toBe("acme");
    expect(tenantValue(analytics, "nothing", "7")).toBe("7");
    const Scored = z
      .object({
        orgId: z.int().describe("The organization."),
        live: z.boolean().describe("Whether it was live."),
        at: z.date().describe("When."),
      })
      .describe("A scored row.");
    const byOrg = defineLakehouse({
      name: "scores",
      tables: [defineTable({ name: "scores", namespace: "s", schema: Scored, timeField: "at", tenantField: "orgId" })],
    });
    expect(tenantValue(byOrg, "scores", "42")).toBe(42);
    expect(tenantValue(byOrg, "scores", "forty")).toBe("forty");
  });
});
