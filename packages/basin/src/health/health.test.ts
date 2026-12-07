// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { stageBackfill } from "../iceberg/backfill";
import { BACKFILL_SUMMARY, IcebergSnapshot } from "../iceberg/snapshot";
import { DAY, defineTable, HOUR, MINUTE } from "../table/define";
import { memoryBasin } from "../testing/memoryBasin";
import type { TableVersion, VersionManifest } from "../versions/manifest";
import { newestSinkAppend, type SnapshotReader, tableHealth } from "./health";

const NOW = new Date("2026-12-02T12:00:00.000Z");
const at = (msBefore: number) => NOW.getTime() - msBefore;

const snapshot = (timestampMs: number, operation: string, summary: Record<string, string> = {}): IcebergSnapshot => ({
  "snapshot-id": timestampMs,
  "timestamp-ms": timestampMs,
  summary: { operation, ...summary },
});

describe("newestSinkAppend", () => {
  it("is the newest append's time", () => {
    expect(newestSinkAppend([snapshot(at(3 * HOUR), "append"), snapshot(at(HOUR), "append")])).toBe(at(HOUR));
  });

  it("skips compaction, so a table whose newest snapshot is a replace still reports the sink's last append", () => {
    expect(newestSinkAppend([snapshot(at(5 * HOUR), "append"), snapshot(at(MINUTE), "replace")])).toBe(at(5 * HOUR));
  });

  it("skips a backfill's commits, append or overwrite, and any other overwrite or delete", () => {
    const sink = snapshot(at(4 * HOUR), "append");
    expect(
      newestSinkAppend([
        sink,
        snapshot(at(3 * HOUR), "append", { [BACKFILL_SUMMARY]: "true" }),
        snapshot(at(2 * HOUR), "overwrite", { [BACKFILL_SUMMARY]: "true" }),
        snapshot(at(HOUR), "overwrite"),
        snapshot(at(MINUTE), "delete"),
      ]),
    ).toBe(at(4 * HOUR));
  });

  it("is undefined with no sink append, and skips a snapshot without a time or a summary", () => {
    expect(newestSinkAppend([])).toBeUndefined();
    expect(newestSinkAppend([snapshot(at(MINUTE), "replace")])).toBeUndefined();
    expect(newestSinkAppend([{ "snapshot-id": 1, summary: { operation: "append" } }, { "snapshot-id": 2 }])).toBe(
      undefined,
    );
  });

  it("tells a backfill's real commit from a sink's append", async () => {
    const basin = memoryBasin();
    basin.createTable("analytics", "events__c0de0001", [
      { name: "id", type: "string", required: true },
      { name: "occurred_at", type: "timestamp", required: true },
    ]);
    const landedAt = new Date(at(6 * HOUR));
    await basin.append("analytics", "events__c0de0001", [{ __ingest_ts: landedAt, id: "sink", occurred_at: landedAt }]);
    const sinkAt = Number(basin.metadata("analytics", "events__c0de0001").snapshots?.[0]?.["timestamp-ms"]);
    const from = new Date("2026-11-01T00:00:00.000Z");
    const staged = await stageBackfill({
      metadata: basin.metadata("analytics", "events__c0de0001"),
      storage: basin.storage,
      scope: { timeColumn: "occurred_at", from, to: new Date(from.getTime() + DAY), key: undefined },
      records: [{ id: "history", occurred_at: "2026-11-01T09:00:00.000Z" }],
      now: () => NOW,
    });
    expect(await basin.commit("analytics", "events__c0de0001", staged?.staged as never)).toBe(true);
    const snapshots = basin.metadata("analytics", "events__c0de0001").snapshots ?? [];
    expect(snapshots).toHaveLength(2);
    expect(newestSinkAppend(IcebergSnapshot.array().parse(snapshots))).toBe(sinkAt);
  });
});

const Event = z
  .object({ id: z.string().describe("The event."), occurredAt: z.date().describe("When it happened.") })
  .describe("One event.");
const watched = defineTable({
  name: "orders",
  namespace: "shop",
  schema: Event,
  timeField: "occurredAt",
  staleAfter: "2h",
});
const quiet = defineTable({ name: "audits", namespace: "shop", schema: Event, timeField: "occurredAt" });
const fixed = defineTable({
  name: "clicks",
  namespace: "shop",
  schema: Event,
  timeField: "occurredAt",
  stream: "fixed",
  staleAfter: "30m",
});
const rollup = defineTable({ name: "daily", namespace: "shop", schema: Event, timeField: "occurredAt", derived: true });

const version = (tableName: string): TableVersion => ({
  schemaHash: "0".repeat(64),
  tableName,
  fields: [],
  streamName: null,
  streamId: null,
  endpoint: null,
  sinkId: null,
  pipelineId: null,
  createdAt: "2026-11-01T00:00:00.000Z",
});

const versions: VersionManifest = {
  format: 1,
  tables: {
    orders: { namespace: "shop", versions: [version("orders__00000001"), version("orders__00000002")] },
    audits: { namespace: "shop", versions: [version("audits__00000001")] },
    clicks: { namespace: "shop", versions: [version("clicks__00000001")] },
    daily: { namespace: "shop", versions: [version("daily__00000001")] },
  },
};

function reader(tables: Record<string, readonly IcebergSnapshot[]>): SnapshotReader & { read: string[] } {
  const read: string[] = [];
  return {
    read,
    async snapshots(namespace, table) {
      read.push(`${namespace}.${table}`);
      return tables[table];
    },
  };
}

describe("tableHealth", () => {
  it("reads the newest version's table, and reports its last sink append, age and staleAfter", async () => {
    const snapshots = reader({
      orders__00000001: [snapshot(at(MINUTE), "append")],
      orders__00000002: [snapshot(at(3 * HOUR), "append"), snapshot(at(MINUTE), "replace")],
    });
    const [orders] = await tableHealth({ tables: [watched], versions, snapshots, now: () => NOW });
    expect(snapshots.read).toEqual(["shop.orders__00000002"]);
    expect(orders).toEqual({
      name: "orders",
      namespace: "shop",
      tableName: "orders__00000002",
      state: "stale",
      lastAppendAt: new Date(at(3 * HOUR)),
      ageMs: 3 * HOUR,
      staleAfterMs: 2 * HOUR,
      stale: true,
    });
  });

  it("is fresh within staleAfter, and never stale without one, however old", async () => {
    const snapshots = reader({
      orders__00000002: [snapshot(at(2 * HOUR), "append")],
      audits__00000001: [snapshot(at(30 * DAY), "append")],
    });
    const report = await tableHealth({ tables: [watched, quiet], versions, snapshots, now: () => NOW });
    expect(report.map(({ name, state, stale, ageMs }) => ({ name, state, stale, ageMs }))).toEqual([
      { name: "orders", state: "fresh", stale: false, ageMs: 2 * HOUR },
      { name: "audits", state: "fresh", stale: false, ageMs: 30 * DAY },
    ]);
    expect(report[1]?.staleAfterMs).toBeUndefined();
  });

  it("says when there is no table yet, or a table with no snapshot yet, rather than an age", async () => {
    const snapshots = reader({ clicks__00000001: [] });
    const report = await tableHealth({ tables: [watched, fixed], versions, snapshots, now: () => NOW });
    expect(
      report.map(({ name, state, stale, ageMs, lastAppendAt, lastAppendBefore }) => ({
        name,
        state,
        stale,
        ageMs,
        lastAppendAt,
        lastAppendBefore,
      })),
    ).toEqual([
      {
        name: "orders",
        state: "no-table",
        stale: false,
        ageMs: undefined,
        lastAppendAt: undefined,
        lastAppendBefore: undefined,
      },
      {
        name: "clicks",
        state: "no-append",
        stale: false,
        ageMs: undefined,
        lastAppendAt: undefined,
        lastAppendBefore: undefined,
      },
    ]);
  });

  it("flags a table whose sink appends were all expired, from the age of its oldest snapshot", async () => {
    const snapshots = reader({ orders__00000002: [snapshot(at(DAY), "replace"), snapshot(at(HOUR), "delete")] });
    const [orders] = await tableHealth({ tables: [watched], versions, snapshots, now: () => NOW });
    expect(orders).toEqual({
      name: "orders",
      namespace: "shop",
      tableName: "orders__00000002",
      state: "stale",
      lastAppendAt: undefined,
      lastAppendBefore: new Date(at(DAY)),
      ageMs: DAY,
      staleAfterMs: 2 * HOUR,
      stale: true,
    });
  });

  it("reports expired appends within staleAfter, or without one, as no-append with the bound, never stale", async () => {
    const snapshots = reader({
      orders__00000002: [snapshot(at(HOUR), "replace")],
      audits__00000001: [snapshot(at(30 * DAY), "replace")],
    });
    const report = await tableHealth({ tables: [watched, quiet], versions, snapshots, now: () => NOW });
    expect(
      report.map(({ name, state, stale, ageMs, lastAppendBefore }) => ({
        name,
        state,
        stale,
        ageMs,
        lastAppendBefore,
      })),
    ).toEqual([
      { name: "orders", state: "no-append", stale: false, ageMs: HOUR, lastAppendBefore: new Date(at(HOUR)) },
      { name: "audits", state: "no-append", stale: false, ageMs: 30 * DAY, lastAppendBefore: new Date(at(30 * DAY)) },
    ]);
  });

  it("reports a table the manifest does not hold as having no table, and reads nothing for it", async () => {
    const snapshots = reader({});
    const [orders] = await tableHealth({
      tables: [watched],
      versions: { format: 1, tables: {} },
      snapshots,
      now: () => NOW,
    });
    expect(orders).toMatchObject({ name: "orders", tableName: undefined, state: "no-table", stale: false });
    expect(snapshots.read).toEqual([]);
  });

  it("leaves out a derived table, which has no sink", async () => {
    const snapshots = reader({});
    const report = await tableHealth({ tables: [rollup, quiet], versions, snapshots, now: () => NOW });
    expect(report.map((entry) => entry.name)).toEqual(["audits"]);
    expect(snapshots.read).toEqual(["shop.audits__00000001"]);
  });

  it("reads an append from the future as age 0", async () => {
    const snapshots = reader({ orders__00000002: [snapshot(NOW.getTime() + MINUTE, "append")] });
    const [orders] = await tableHealth({ tables: [watched], versions, snapshots, now: () => NOW });
    expect(orders).toMatchObject({ ageMs: 0, state: "fresh" });
  });
});
