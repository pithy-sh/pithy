// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { memoryBasin } from "@pithy-sh/basin/src/testing/memoryBasin";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import type { TableVersion } from "@pithy-sh/basin/src/versions/manifest";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { backfillLakehouseTable } from "./backfill";

const Signup = z
  .object({
    eventId: z.string().describe("The client's id for the event."),
    plan: z.string().describe("The plan chosen."),
    occurredAt: z.date().describe("When it happened."),
  })
  .describe("One signup.");
const signups = defineTable({
  name: "signups",
  namespace: "growth",
  schema: Signup,
  timeField: "occurredAt",
  dedupe: { key: "eventId" },
});
const growth = defineLakehouse({ name: "growth", tables: [signups] });
const TABLE = "signups__5160a001";
const NOW = new Date("2026-12-02T12:00:00.000Z");

const version: TableVersion = {
  schemaHash: "5160a001".padEnd(64, "0"),
  tableName: TABLE,
  fields: [...signups.fields],
  streamName: "s",
  streamId: "s-id",
  endpoint: "https://s-id.ingest.cloudflare.com",
  sinkId: "k",
  pipelineId: "p",
  createdAt: "2026-12-01T00:00:00.000Z",
};
const lock = withLockEntry(EMPTY_LOCKFILE, "staging", "growth", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_staging_growth",
  versions: { format: 1, tables: { signups: { namespace: "growth", versions: [version] } } },
});

const rows = [
  { eventId: "e1", plan: "pro", occurredAt: "2026-11-01T09:00:00.000Z" },
  { eventId: "e2", plan: "team", occurredAt: "2026-11-03T09:00:00.000Z" },
];

function catalog() {
  const basin = memoryBasin();
  basin.createTable("growth", TABLE, [
    { name: "event_id", type: "string", required: true },
    { name: "occurred_at", type: "timestamp", required: true },
    { name: "plan", type: "string", required: true },
  ]);
  return basin;
}

const options = (fetch: Fetch | undefined, extra: Partial<Parameters<typeof backfillLakehouseTable>[0]> = {}) => ({
  env: "staging",
  credentials: { accountId: ACCOUNT, apiToken: "ci-system" },
  definition: growth,
  lock,
  table: "signups",
  rows,
  now: () => NOW,
  ...(fetch === undefined ? {} : { fetch }),
  ...extra,
});

describe("backfillLakehouseTable", () => {
  test("revives each JSON row, then commits each day through Basin Catalog into the environment's newest version", async () => {
    const basin = catalog();
    const report = await backfillLakehouseTable(options(basin.fetch));
    expect(report).toEqual({
      lakehouse: "growth",
      bucket: BUCKET,
      table: "signups",
      version: TABLE,
      dryRun: false,
      rowsWritten: 2,
      rowsReplaced: 0,
      rowsSuperseded: 0,
      olderRowsReplaced: 0,
      duplicates: 0,
      days: [
        {
          day: "2026-11-01",
          rows: 1,
          replacedRows: 0,
          supersededRows: 0,
          attempts: 1,
          olderRows: 0,
          olderVersions: [],
        },
        {
          day: "2026-11-03",
          rows: 1,
          replacedRows: 0,
          supersededRows: 0,
          attempts: 1,
          olderRows: 0,
          olderVersions: [],
        },
      ],
    });
    const stored = await basin.rows("growth", TABLE);
    expect(stored.map((row) => `${row.event_id}@${(row.__ingest_ts as Date).toISOString()}`).sort()).toEqual([
      "e1@2026-11-01T09:00:00.000Z",
      "e2@2026-11-03T09:00:00.000Z",
    ]);
    expect(basin.requests.every((request) => request.headers.authorization !== undefined)).toBe(true);
  });

  test("on a dry run reports each day and the version, and sends nothing", async () => {
    const basin = catalog();
    const report = await backfillLakehouseTable(options(basin.fetch, { dryRun: true }));
    expect(report).toMatchObject({ dryRun: true, rowsWritten: 0, version: TABLE });
    expect(report.days.map((day) => day.rows)).toEqual([1, 1]);
    expect(basin.requests).toEqual([]);
  });

  test("clears each day's keys from an older version, and a dry run counts them through Basin Catalog, committing nothing", async () => {
    const OLDER = "signups__5160a000";
    const basin = catalog();
    basin.createTable("growth", OLDER, [
      { name: "event_id", type: "string", required: true },
      { name: "occurred_at", type: "timestamp", required: true },
    ]);
    const at = new Date("2026-11-01T09:00:00.000Z");
    await basin.append("growth", OLDER, [{ __ingest_ts: at, event_id: "e1", occurred_at: at }]);
    const older: TableVersion = {
      ...version,
      schemaHash: "5160a000".padEnd(64, "0"),
      tableName: OLDER,
      fields: signups.fields.filter((field) => field.name !== "plan"),
    };
    const twoVersions = withLockEntry(EMPTY_LOCKFILE, "staging", "growth", {
      accountId: ACCOUNT,
      bucket: BUCKET,
      prefix: "shop_staging_growth",
      versions: { format: 1, tables: { signups: { namespace: "growth", versions: [older, version] } } },
    });

    const dry = await backfillLakehouseTable(options(basin.fetch, { dryRun: true, lock: twoVersions }));
    expect(dry).toMatchObject({
      dryRun: true,
      rowsWritten: 0,
      olderRowsReplaced: 1,
      days: [
        { day: "2026-11-01", olderRows: 1, olderVersions: [{ tableName: OLDER, rows: 1, attempts: 0 }] },
        { olderRows: 0 },
      ],
    });
    expect(basin.requests.filter((request) => request.method === "POST")).toEqual([]);
    expect(await basin.rows("growth", OLDER)).toHaveLength(1);

    const run = await backfillLakehouseTable(options(basin.fetch, { lock: twoVersions }));
    expect(run).toMatchObject({ rowsWritten: 2, olderRowsReplaced: 1 });
    expect(await basin.rows("growth", OLDER)).toEqual([]);
  });

  test("refuses a table the lakehouse does not declare, an environment sync has not reached, and a bad row", async () => {
    await expect(backfillLakehouseTable(options(undefined, { table: "nope" }))).rejects.toMatchObject({
      payload: { code: "lakehouse/invalid_config" },
    });
    await expect(backfillLakehouseTable(options(undefined, { env: "prod" }))).rejects.toMatchObject({
      payload: { code: "lakehouse/not_synced" },
    });
    const refused = await backfillLakehouseTable(
      options(undefined, { dryRun: true, rows: [{ eventId: "e1", plan: 3, occurredAt: "2026-11-01T09:00:00.000Z" }] }),
    ).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.code).toBe("lakehouse/invalid_row");
  });
});
