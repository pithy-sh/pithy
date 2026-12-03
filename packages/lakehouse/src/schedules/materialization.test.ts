// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createBasin } from "@pithy-sh/basin/src/basin";
import { BasinError } from "@pithy-sh/basin/src/error";
import type { TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { SqlClient } from "@pithy-sh/basin/src/sql/client";
import { manifest, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { describe, expect, test } from "vitest";
import { dailyPagesRecord } from "../testing/schedules";
import { runValues } from "./check";
import { materializationName, scheduledMaterialization } from "./materialization";

const span = { start: new Date("2026-12-01T00:00:00.000Z"), end: new Date("2026-12-02T00:00:00.000Z") };
const values = runValues(dailyPagesRecord, { from: "from", to: "to" }, {}, span, {
  id: "user-1",
  organizationId: "org-1",
});

const TIMESTAMP = { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: true };
const columns = [
  { name: "tenant_id", descriptor: { type: { name: "string" }, nullable: false } },
  { name: "page", descriptor: { type: { name: "string" }, nullable: false } },
  { name: "day", descriptor: TIMESTAMP },
  { name: "views", descriptor: { type: { name: "int64" }, nullable: false } },
  { name: "sessions", descriptor: { type: { name: "int64" }, nullable: false } },
];

function world(rows: readonly Record<string, unknown>[]) {
  const sent: string[] = [];
  const sql: SqlClient = {
    async query(statement) {
      sent.push(statement);
      return {
        requestId: "r",
        columns,
        rows: [...rows],
        metrics: { bytes_scanned: 777 },
        bytesScanned: 777,
        durationMs: 1,
        cached: false,
      };
    },
  };
  const writes: { table: string; scope: unknown; records: readonly unknown[] }[] = [];
  const writer: TableWriter = {
    async replaceWindow(_namespace, table, scope, records) {
      writes.push({ table, scope, records });
      return { replacedRows: 0, writtenRows: records.length, attempts: 1 };
    },
    backfillDay: async () => Promise.reject(new Error("a scheduled run backfills nothing")),
    clearDay: async () => Promise.reject(new Error("a scheduled run clears no backfilled day")),
  };
  const basin = createBasin({ tables: [pageViews, pageViewsDaily], versions: manifest, sql, writer });
  return { basin, sent, writes };
}

const row = (tenant: string) => ({
  tenant_id: tenant,
  page: "/pricing",
  day: "2026-12-01T00:00:00.000000Z",
  views: 3,
  sessions: 2,
});

describe("materializationName", () => {
  test("is the saved query's name as one camelCase word", () => {
    expect(materializationName("daily-pages")).toBe("scheduledDailyPages");
    expect(materializationName("top-10-pages")).toBe("scheduledTop10Pages");
  });
});

describe("scheduledMaterialization", () => {
  test("runs the saved query for the window, bound to the schedule's organization, and replaces that tenant's rows", async () => {
    const { basin, sent, writes } = world([row("org-1")]);
    const materialization = scheduledMaterialization({
      record: dailyPagesRecord,
      source: pageViews,
      values,
      window: span,
      tenant: "org-1",
    });
    const result = await basin.materialize(materialization, { into: pageViewsDaily, params: {} });
    expect(result).toMatchObject({ rowsWritten: 1, bytesScanned: 777 });
    expect(sent[0]).toContain(`"tenant_id" = 'org-1'`);
    expect(sent[0]).toContain(`"occurred_at" >= TIMESTAMP '2026-12-01T00:00:00.000Z'`);
    expect(sent[0]).toContain(`TIMESTAMP '2026-12-01T00:00:00.000Z' as "day"`);
    expect(writes[0]).toMatchObject({
      table: "page_views_daily__dddd0001",
      scope: { timeColumn: "day", from: span.start, to: span.end, equals: { tenant_id: "org-1" } },
    });
  });

  test("a row of another tenant is refused before anything is written", async () => {
    const { basin, writes } = world([row("org-2")]);
    const materialization = scheduledMaterialization({
      record: dailyPagesRecord,
      source: pageViews,
      values,
      window: span,
      tenant: "org-1",
    });
    const thrown = await basin.materialize(materialization, { into: pageViewsDaily, params: {} }).catch((e) => e);
    expect(thrown).toBeInstanceOf(BasinError);
    expect((thrown as BasinError).retryable).toBe(false);
    expect(writes).toEqual([]);
  });
});
