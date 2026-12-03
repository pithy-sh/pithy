// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { StreamField } from "../pipelines/client";
import { explainSuccess } from "../testing/probe";
import { basinPlan } from "./explain";
import { QueryRefused } from "./failure";
import { BasinStore } from "./store";
import { basinRow } from "./values";

const fields: StreamField[] = [
  { name: "page", type: "string", required: true },
  { name: "views", type: "int64", required: false },
  { name: "occurred_at", type: "timestamp", required: true },
];
const target = { namespace: "analytics", table: "page_views__abcd1234", fields };
const empty = { namespace: "analytics", table: "page_views__eeee0000", fields };
const at = new Date("2026-12-01T12:00:00.000Z");

let dir: string;
let store: BasinStore;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "basin-explain-"));
  store = await BasinStore.open(join(dir, "local.duckdb"));
  const rows = Array.from({ length: 100 }, (_, n) => ({
    page: `/page-${String(n).padStart(3, "0")}`,
    views: n,
    occurred_at: "2026-12-01T11:00:00.000Z",
  }));
  await store.append(target, rows, at);
  await store.createTable(empty);
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Every node carrying a numeric `bytes` and `rows_estimate`, as the lakehouse's estimate reads a plan. */
function scans(value: unknown, found: Record<string, unknown>[] = []): Record<string, unknown>[] {
  if (Array.isArray(value)) for (const item of value) scans(item, found);
  else if (typeof value === "object" && value !== null) {
    const node = value as Record<string, unknown>;
    if (typeof node.bytes === "number" && typeof node.rows_estimate === "number") found.push(node);
    for (const child of Object.values(node)) scans(child, found);
  }
  return found;
}

async function plan(sql: string): Promise<{ columns: string[]; rows: Record<string, unknown>[]; plan: unknown }> {
  const read = await store.read(sql);
  const rows = read.rows.map(basinRow);
  return {
    columns: read.columns.map((column) => column.name),
    rows,
    plan: JSON.parse(String(rows[0]?.plan)) as unknown,
  };
}

describe("BasinStore explain format json", () => {
  it("answers one row with a JSON plan column, as Basin does", async () => {
    const answered = await plan('explain format json select "page" from "analytics"."page_views__abcd1234"');
    expect(answered.columns).toEqual(explainSuccess.result.schema.map((column) => column.name));
    expect(answered.rows).toHaveLength(1);
    expect(typeof answered.rows[0]?.plan).toBe("string");
  });

  it("names each scan a DataSourceExec over its table, with DuckDB's row estimate and bytes from the row width", async () => {
    const answered = await plan('explain format json select "page", "views" from "analytics"."page_views__abcd1234"');
    const found = scans(answered.plan);
    expect(found).toHaveLength(1);
    const [scan] = found;
    expect(scan?.name).toBe("DataSourceExec");
    expect(scan?.table).toBe("analytics.page_views__abcd1234");
    expect(scan?.rows_estimate).toBe(100);
    // `/page-000` is nine bytes as text, and `views` is a BIGINT's eight.
    expect(scan?.bytes).toBe(100 * (9 + 8));
  });

  it("reads fewer bytes for fewer columns", async () => {
    const narrow = scans(
      (await plan('explain format json select "views" from "analytics"."page_views__abcd1234"')).plan,
    );
    expect(narrow[0]?.bytes).toBe(100 * 8);
  });

  it("carries a scan for each table a union reads", async () => {
    const answered = await plan(
      'explain format json select "page" from "analytics"."page_views__abcd1234" union all select "page" from "analytics"."page_views__abcd1234"',
    );
    expect(scans(answered.plan)).toHaveLength(2);
  });

  it("estimates no rows and no bytes for a table with no rows", async () => {
    const answered = await plan('explain format json select "page" from "analytics"."page_views__eeee0000"');
    expect(scans(answered.plan)).toMatchObject([{ name: "DataSourceExec", rows_estimate: 0, bytes: 0 }]);
  });

  it("answers a scan of no rows and no bytes when DuckDB proves the query reads no table", async () => {
    const answered = await plan(
      'explain format json select "page" from "analytics"."page_views__abcd1234" where false',
    );
    expect(scans(answered.plan)).toEqual([{ name: "DataSourceExec", rows_estimate: 0, bytes: 0 }]);
  });

  it("answers a pruned plan, DuckDB's EMPTY_RESULT with no scan, as a scan of no rows and no bytes", async () => {
    const plan = await basinPlan([{ name: "PROJECTION", children: [{ name: "EMPTY_RESULT" }] }], async () => 8);
    expect(scans(plan)).toEqual([{ name: "DataSourceExec", rows_estimate: 0, bytes: 0 }]);
  });

  it("answers a plan it does not recognize with no scan node, so a cap cannot read it as free", async () => {
    const renamed = [{ name: "TABLE_SCAN", extra_info: { Table: "memory.analytics.t", "Estimated Cardinality": "5" } }];
    expect(scans(await basinPlan(renamed, async () => 8))).toEqual([]);
    expect(scans(await basinPlan([], async () => 8))).toEqual([]);
    expect(scans(await basinPlan([{ name: "SEQ_SCAN", extra_info: {} }], async () => 8))).toEqual([]);
  });

  it("refuses to explain a statement that is not a read", async () => {
    const thrown = await store
      .read('explain format json delete from "analytics"."page_views__abcd1234"')
      .catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(QueryRefused);
    expect((thrown as QueryRefused).failure.code).toBe(40003);
  });

  it("refuses to explain two statements", async () => {
    const thrown = await store.read("explain format json select 1; select 2").catch((error: unknown) => error);
    expect(thrown).toBeInstanceOf(QueryRefused);
  });

  it("answers a missing table as Basin's 404", async () => {
    const thrown = await store
      .read('explain format json select "page" from "analytics"."nope"')
      .catch((error: unknown) => error);
    expect((thrown as QueryRefused).failure.status).toBe(404);
  });
});
