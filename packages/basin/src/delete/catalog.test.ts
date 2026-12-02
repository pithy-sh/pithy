// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { visitsV1 as v1, version, visits } from "../testing/exampleTables";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
import type { VersionManifest } from "../versions/manifest";
import { createCatalogDeleter } from "./catalog";
import { createDeletes } from "./deletes";

const OLD = "visits__0000aaaa";
const NEW = "visits__1111bbbb";
const versions: VersionManifest = {
  format: 1,
  tables: {
    visits: { namespace: "analytics", versions: [version(OLD, v1.fields, false), version(NEW, visits.fields)] },
  },
};

const DAY_ONE = new Date("2026-11-01T12:00:00Z");
const DAY_TWO = new Date("2026-11-02T12:00:00Z");
const columns = [
  { name: "tenant_id", type: "string", required: true },
  { name: "visitor_id", type: "string", required: true },
  { name: "page", type: "string", required: true },
  { name: "occurred_at", type: "timestamp", required: true },
];

let basin: MemoryBasin;

function row(tenant: string, visitor: string, at: Date, extra: Record<string, unknown> = {}) {
  return { __ingest_ts: at, tenant_id: tenant, visitor_id: visitor, page: `/${visitor}`, occurred_at: at, ...extra };
}

async function seed() {
  basin.createTable("analytics", OLD, columns);
  basin.createTable("analytics", NEW, [...columns, { name: "referrer", type: "string" }]);
  await basin.append("analytics", OLD, [row("a", "v1", DAY_ONE), row("b", "v2", DAY_ONE)]);
  await basin.append("analytics", OLD, [row("a", "v1", DAY_TWO), row("b", "v3", DAY_TWO)]);
  await basin.append("analytics", NEW, [
    row("a", "v1", DAY_ONE, { referrer: null }),
    row("b", "v1", DAY_ONE, { referrer: "x" }),
  ]);
  await basin.append("analytics", NEW, [
    row("a", "v4", DAY_TWO, { referrer: null }),
    row("b", "v2", DAY_TWO, { referrer: null }),
  ]);
}

const deletes = () =>
  createDeletes({
    tables: [visits],
    versions,
    deleter: createCatalogDeleter({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: basin.fetch }),
  });

const left = async (table: string) =>
  (await basin.rows("analytics", table))
    .map((found) => `${found.tenant_id}:${found.visitor_id}:${(found.__ingest_ts as Date).toISOString().slice(0, 10)}`)
    .sort();

beforeEach(async () => {
  basin = memoryBasin();
  await seed();
});

describe("createCatalogDeleter under createDeletes, against Basin Catalog in memory", () => {
  it("purges tenant a from every version and leaves tenant b's rows intact in each", async () => {
    const before = { old: await left(OLD), new: await left(NEW) };
    const report = await deletes().purgeTenant("visits", "a");
    expect(report.deletedRows).toBe(4);
    expect(report.versions.map((found) => found.tableName)).toEqual([OLD, NEW]);
    expect(await left(OLD)).toEqual(before.old.filter((found) => found.startsWith("b:")));
    expect(await left(NEW)).toEqual(before.new.filter((found) => found.startsWith("b:")));
    expect((await left(OLD)).length + (await left(NEW)).length).toBe(4);
  });

  it("expires only the ingest days before the cutoff, in every version, as whole-file deletes", async () => {
    const report = await deletes().expire("visits", { before: new Date("2026-11-02T06:00:00Z") });
    expect(report.versions.map((found) => [found.deletedFiles, found.rewrittenFiles])).toEqual([
      [1, 0],
      [1, 0],
    ]);
    expect(await left(OLD)).toEqual(["a:v1:2026-11-02", "b:v3:2026-11-02"]);
    expect(await left(NEW)).toEqual(["a:v4:2026-11-02", "b:v2:2026-11-02"]);
  });

  it("expires one tenant's old days and keeps everyone else's", async () => {
    await deletes().expire("visits", { before: new Date("2026-11-02T06:00:00Z"), tenant: "b" });
    expect(await left(OLD)).toEqual(["a:v1:2026-11-01", "a:v1:2026-11-02", "b:v3:2026-11-02"]);
    expect(await left(NEW)).toEqual(["a:v1:2026-11-01", "a:v4:2026-11-02", "b:v2:2026-11-02"]);
  });

  it("erases one person's rows, in every tenant or in one", async () => {
    await deletes().erase("visits", { where: { visitorId: "v1" }, tenant: "b" });
    expect(await left(NEW)).not.toContain("b:v1:2026-11-01");
    expect(await left(OLD)).toContain("a:v1:2026-11-01");
    const report = await deletes().erase("visits", { where: { visitorId: "v1" } });
    expect(report.deletedRows).toBe(3);
    expect((await left(OLD)).concat(await left(NEW)).filter((found) => found.includes(":v1:"))).toEqual([]);
  });

  it("reports nothing removed and sends no commit when nothing matches", async () => {
    const report = await deletes().erase("visits", { where: { visitorId: "nobody" } });
    expect(report.deletedRows).toBe(0);
    expect(report.versions.every((found) => found.attempts === 0)).toBe(true);
    expect(basin.requests.some((request) => request.method === "POST")).toBe(false);
  });

  it("passes over a version with no table yet", async () => {
    basin = memoryBasin();
    basin.createTable("analytics", OLD, columns);
    await basin.append("analytics", OLD, [row("a", "v1", DAY_ONE)]);
    const report = await deletes().purgeTenant("visits", "a");
    expect(report.versions.map((found) => found.skipped)).toEqual([undefined, "no-table"]);
    expect(report.deletedRows).toBe(1);
  });
});
