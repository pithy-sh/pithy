// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import type { RowFilter } from "../iceberg/filter";
import { defineTable } from "../table/define";
import { gameEvents, manifest, PageView, pageViews, pageViewsDaily, version } from "../testing/exampleTables";
import type { VersionManifest } from "../versions/manifest";
import { createDeletes, type DeleteOutcome, type RowDeleter } from "./deletes";

interface Call {
  readonly namespace: string;
  readonly table: string;
  readonly filter: RowFilter;
}

function recording(answer: (call: Call) => DeleteOutcome | Error = () => outcome(1)) {
  const calls: Call[] = [];
  const deleter: RowDeleter = {
    async deleteRows(namespace, table, filter) {
      const call = { namespace, table, filter };
      calls.push(call);
      const result = answer(call);
      if (result instanceof Error) throw result;
      return result;
    },
  };
  return { calls, deleter };
}

const outcome = (deletedRows: number): DeleteOutcome => ({
  deletedRows,
  deletedFiles: 0,
  rewrittenFiles: 1,
  attempts: 1,
});

describe("createDeletes", () => {
  it("purges a tenant from every version of a table, by its tenant column", async () => {
    const { calls, deleter } = recording();
    const tenantGames = { ...gameEvents, tenantColumn: "player_id" };
    const deletes = createDeletes({ tables: [pageViews, tenantGames], versions: manifest, deleter });
    const report = await deletes.purgeTenant("gameEvents", "p1");
    expect(calls).toEqual([
      { namespace: "analytics", table: "game_events__a3f1aaaa", filter: { equals: { player_id: "p1" } } },
      { namespace: "analytics", table: "game_events__9c2d9999", filter: { equals: { player_id: "p1" } } },
    ]);
    expect(report).toEqual({
      table: "gameEvents",
      deletedRows: 2,
      versions: [
        { tableName: "game_events__a3f1aaaa", ...outcome(1) },
        { tableName: "game_events__9c2d9999", ...outcome(1) },
      ],
    });
  });

  it("purges and erases a derived table, and refuses to expire it, which has no ingest days", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [pageViewsDaily], versions: manifest, deleter });
    await deletes.purgeTenant("pageViewsDaily", "acme");
    await deletes.erase("pageViewsDaily", { where: { page: "/old" }, tenant: "acme" });
    expect(calls.map((call) => call.filter)).toEqual([
      { equals: { tenant_id: "acme" } },
      { equals: { page: "/old", tenant_id: "acme" } },
    ]);
    await expect(deletes.expire("pageViewsDaily", { before: new Date() })).rejects.toThrow(
      /pageViewsDaily is derived, partitioned by its time field, not by ingest day/,
    );
    expect(calls).toHaveLength(2);
  });

  it("expires by ingest day, for every tenant or for one", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [pageViews], versions: manifest, deleter });
    const before = new Date("2026-11-01T00:00:00Z");
    await deletes.expire("pageViews", { before });
    await deletes.expire("pageViews", { before, tenant: "acme" });
    expect(calls.map((call) => call.filter)).toEqual([
      { equals: {}, ingestBefore: before },
      { equals: { tenant_id: "acme" }, ingestBefore: before },
    ]);
  });

  it("erases by fields, mapped to their columns, within a tenant when one is given", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [pageViews], versions: manifest, deleter });
    await deletes.erase("pageViews", { where: { sessionId: "s1" }, tenant: "acme" });
    expect(calls[0]?.filter).toEqual({ equals: { session_id: "s1", tenant_id: "acme" } });
  });

  it("passes over a version that lacks a column the delete matches on, since none of its rows can match", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [gameEvents], versions: manifest, deleter });
    const report = await deletes.erase("gameEvents", { where: { mode: "ranked" } });
    expect(calls.map((call) => call.table)).toEqual(["game_events__9c2d9999"]);
    expect(report.versions[0]).toEqual({
      tableName: "game_events__a3f1aaaa",
      deletedRows: 0,
      deletedFiles: 0,
      rewrittenFiles: 0,
      attempts: 0,
      skipped: "no-column",
    });
  });

  it("passes over a version whose table a sink has not made yet", async () => {
    const { deleter } = recording((call) =>
      call.table === "game_events__9c2d9999"
        ? new BasinError("not_found", "Load failed: no table", { status: 404 })
        : outcome(3),
    );
    const deletes = createDeletes({ tables: [gameEvents], versions: manifest, deleter });
    const report = await deletes.erase("gameEvents", { where: { playerId: "p1" } });
    expect(report.deletedRows).toBe(3);
    expect(report.versions[1]).toMatchObject({ tableName: "game_events__9c2d9999", skipped: "no-table" });
  });

  it("erases by a field a later version dropped, from the versions that still hold it", async () => {
    const { calls, deleter } = recording();
    const sessionless = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView.omit({ sessionId: true }),
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    const versions: VersionManifest = {
      format: 1,
      tables: {
        pageViews: {
          namespace: "analytics",
          versions: [
            version("page_views__11111111", pageViews.fields, false),
            version("page_views__55555555", sessionless.fields),
          ],
        },
      },
    };
    const deletes = createDeletes({ tables: [sessionless], versions, deleter });
    const report = await deletes.erase("pageViews", { where: { sessionId: "s1" }, tenant: "acme" });
    expect(calls).toEqual([
      {
        namespace: "analytics",
        table: "page_views__11111111",
        filter: { equals: { session_id: "s1", tenant_id: "acme" } },
      },
    ]);
    expect(report.versions[1]).toMatchObject({ tableName: "page_views__55555555", skipped: "no-column" });
    await expect(deletes.erase("pageViews", { where: { nosuch: "x" } })).rejects.toMatchObject({ kind: "refused" });
  });

  it("refuses a tenant named both in where and as tenant, since only one of them could be sent", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [pageViews], versions: manifest, deleter });
    await expect(
      deletes.erase("pageViews", { where: { tenantId: "other", sessionId: "s1" }, tenant: "acme" }),
    ).rejects.toMatchObject({ kind: "refused" });
    await expect(deletes.erase("pageViews", { where: { tenantId: "acme" }, tenant: "acme" })).rejects.toMatchObject({
      kind: "refused",
    });
    expect(calls).toEqual([]);
    await deletes.erase("pageViews", { where: { tenantId: "acme", sessionId: "s1" } });
    expect(calls[0]?.filter).toEqual({ equals: { tenant_id: "acme", session_id: "s1" } });
  });

  it("refuses a value its column's type cannot hold, which would otherwise match nothing", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [pageViews, gameEvents], versions: manifest, deleter });
    await expect(deletes.purgeTenant("pageViews", 5)).rejects.toMatchObject({ kind: "refused" });
    await expect(deletes.purgeTenant("pageViews", 5n)).rejects.toMatchObject({ kind: "refused" });
    await expect(deletes.erase("gameEvents", { where: { score: "5" } })).rejects.toMatchObject({ kind: "refused" });
    await expect(deletes.erase("gameEvents", { where: { score: 1.5 } })).rejects.toMatchObject({ kind: "refused" });
    await expect(deletes.erase("gameEvents", { where: { playerId: true } })).rejects.toMatchObject({
      kind: "refused",
    });
    await expect(
      deletes.erase("pageViews", { where: { occurredAt: "2026-11-01T00:00:00.000Z" } }),
    ).rejects.toMatchObject({ kind: "refused" });
    expect(calls).toEqual([]);
    await deletes.erase("gameEvents", { where: { score: 5 } });
    await deletes.erase("gameEvents", { where: { score: 5n } });
    expect(calls.map((call) => call.filter)).toEqual([
      { equals: { score: 5 } },
      { equals: { score: 5 } },
      { equals: { score: 5n } },
      { equals: { score: 5n } },
    ]);
  });

  it("erases by a field whose type changed between versions, from each version whose type holds the value", async () => {
    const { calls, deleter } = recording();
    const numbered = pageViews.fields.map((field) =>
      field.name === "session_id" ? { ...field, type: "int64" as const } : field,
    );
    const versions: VersionManifest = {
      format: 1,
      tables: {
        pageViews: {
          namespace: "analytics",
          versions: [
            version("page_views__11111111", numbered, false),
            version("page_views__55555555", pageViews.fields),
          ],
        },
      },
    };
    const deletes = createDeletes({ tables: [pageViews], versions, deleter });
    const byString = await deletes.erase("pageViews", { where: { sessionId: "s1" } });
    expect(byString.versions[0]).toMatchObject({ tableName: "page_views__11111111", skipped: "column-type" });
    const byNumber = await deletes.erase("pageViews", { where: { sessionId: 42 } });
    expect(byNumber.versions[1]).toEqual({
      tableName: "page_views__55555555",
      deletedRows: 0,
      deletedFiles: 0,
      rewrittenFiles: 0,
      attempts: 0,
      skipped: "column-type",
    });
    expect(calls).toEqual([
      { namespace: "analytics", table: "page_views__55555555", filter: { equals: { session_id: "s1" } } },
      { namespace: "analytics", table: "page_views__11111111", filter: { equals: { session_id: 42 } } },
    ]);
    await expect(deletes.erase("pageViews", { where: { sessionId: true } })).rejects.toMatchObject({
      kind: "refused",
    });
    expect(calls).toHaveLength(2);
  });

  it("throws any other failure", async () => {
    const refused = new BasinError("conflict", "kept moving");
    const { deleter } = recording(() => refused);
    const deletes = createDeletes({ tables: [pageViews], versions: manifest, deleter });
    await expect(deletes.purgeTenant("pageViews", "acme")).rejects.toBe(refused);
  });

  it("refuses what it cannot delete by, before sending anything", async () => {
    const { calls, deleter } = recording();
    const deletes = createDeletes({ tables: [pageViews, gameEvents], versions: manifest, deleter });
    const refused = async (promise: () => Promise<unknown>) => {
      const error = await promise().catch((thrown: unknown) => thrown);
      expect(error).toMatchObject({ kind: "refused" });
    };
    await refused(() => deletes.purgeTenant("gameEvents", "p1"));
    await refused(() => deletes.erase("pageViews", { where: {} }));
    await refused(() => deletes.erase("pageViews", { where: { nosuch: "x" } }));
    await refused(() => deletes.erase("pageViews", { where: { sessionId: null as unknown as string } }));
    await refused(() => deletes.erase("pageViews", { where: { sessionId: Number.NaN } }));
    await refused(() => deletes.expire("pageViews", { before: new Date("nope") }));
    await refused(() => deletes.purgeTenant("nosuch" as "pageViews", "a"));
    expect(calls).toEqual([]);
  });
});
