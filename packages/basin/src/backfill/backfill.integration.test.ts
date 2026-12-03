// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import { type CatalogClient, createCatalogClient } from "../catalog/client";
import { BasinError } from "../error";
import { createCatalogWriter } from "../materialize/catalog";
import { createPipelinesClient, type PipelinesClient } from "../pipelines/client";
import { createSqlClient, type SqlClient } from "../sql/client";
import { sync } from "../sync/sync";
import { DAY, defineTable, HOUR, MINUTE } from "../table/define";
import { deleteLiveBucket } from "../testing/liveBucket";
import { EMPTY_MANIFEST, type VersionManifest } from "../versions/manifest";

/**
 * Backfill against a real Basin account, into a table its sink is writing, then again after a schema change, into
 * a day its first version holds. It runs only when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set; the
 * token needs Workers R2 Storage Write, Workers R2 Data Catalog Write, Workers R2 SQL Read and Pipelines Write and Send. Every resource it makes is named
 * `pithy-global-basin-probe-*` (the bucket) or `pithy_global_basin_probe_*`, and every one is deleted at the
 * end, the bucket last, with any incomplete multipart upload a sink left aborted first.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const live = ACCOUNT !== undefined && TOKEN !== undefined;

const run = randomBytes(3).toString("hex");
const BUCKET = `pithy-global-basin-probe-${run}`;
const NAMESPACE = `pithy_global_basin_probe_${run}`;
const PREFIX = `pithy_global_basin_probe_${run}`;
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;

async function cloudflare(method: string, path: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${TOKEN}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  return { status: response.status, json: text === "" ? null : (JSON.parse(text) as unknown) };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until<T>(what: string, attempt: () => Promise<T | undefined>, timeoutMs = 6 * MINUTE): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await attempt();
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await sleep(10_000);
  }
}

const History = z
  .object({
    tenantId: z.string().describe("The site."),
    eventId: z.string().describe("The client's id for the event."),
    page: z.string().describe("The path."),
    occurredAt: z.date().describe("When it happened."),
  })
  .describe("One event.");

const history = defineTable({
  name: "pithyGlobalBasinProbeHistory",
  namespace: NAMESPACE,
  schema: History,
  timeField: "occurredAt",
  tenantField: "tenantId",
  dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
});

/** The table's second version, which added `note`. */
const historyV2 = defineTable({
  name: "pithyGlobalBasinProbeHistory",
  namespace: NAMESPACE,
  schema: History.extend({ note: z.string().nullable().describe("A note. Added in the second version.") }),
  timeField: "occurredAt",
  tenantField: "tenantId",
  dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
});

describe.skipIf(!live)("live backfill", () => {
  let pipelines: PipelinesClient;
  let catalog: CatalogClient;
  let sqlClient: SqlClient;
  let versions: VersionManifest = EMPTY_MANIFEST;

  const basin = () =>
    createBasin({
      tables: [history],
      versions,
      sql: sqlClient,
      ingest: { token: TOKEN as string },
      writer: createCatalogWriter({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string }),
    });
  const ids = async (from: Date, to: Date) =>
    (
      await basin()
        .db.selectFrom("pithyGlobalBasinProbeHistory")
        .select("eventId")
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .orderBy("eventId")
        .execute()
    ).map((row) => row.eventId);

  afterAll(async () => {
    if (!live) return;
    const owned = (name: string) => name.startsWith(PREFIX);
    for (const pipeline of (await pipelines.listPipelines()).filter((item) => owned(item.name)))
      await pipelines.deletePipeline(pipeline.id);
    for (const sink of (await pipelines.listSinks()).filter((item) => owned(item.name)))
      await pipelines.deleteSink(sink.id);
    for (const stream of (await pipelines.listStreams()).filter((item) => owned(item.name)))
      await pipelines.deleteStream(stream.id);
    const tables = await catalog.listTables(NAMESPACE).catch(() => [] as string[]);
    for (const table of tables) await catalog.dropTable(NAMESPACE, table);
    await catalog.dropNamespace(NAMESPACE).catch(() => undefined);
    await cloudflare("POST", `/r2-catalog/${BUCKET}/disable`);
    await deleteLiveBucket({ accountId: ACCOUNT as string, token: TOKEN as string, bucket: BUCKET });
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
    const left = [
      ...(await pipelines.listStreams()),
      ...(await pipelines.listSinks()),
      ...(await pipelines.listPipelines()),
    ].filter((item) => owned(item.name));
    expect(left).toEqual([]);
  });

  it("makes a bucket with Basin Catalog, syncs a table, and lets its sink make the table", async () => {
    expect((await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status).toBe(200);
    pipelines = createPipelinesClient({ accountId: ACCOUNT as string, token: TOKEN as string });
    catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    sqlClient = createSqlClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    await catalog.enable();
    await catalog.storeCredential(TOKEN as string);
    const synced = await sync({
      tables: [history],
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    versions = synced.versions;
    const now = new Date();
    await basin().insert("pithyGlobalBasinProbeHistory", [
      { tenantId: "acme", eventId: "live-0", page: "/", occurredAt: now },
    ]);
    await until("the sink to make the table", async () => {
      try {
        const found = await ids(new Date(now.getTime() - HOUR), new Date(now.getTime() + MINUTE));
        return found.includes("live-0") ? found : undefined;
      } catch (error) {
        if (error instanceof BasinError && error.kind === "not_found") return undefined;
        throw error;
      }
    });
  });

  it("backfills three past days while the sink writes, reads one past day exactly, and a rerun leaves one copy", async () => {
    const today = Math.floor(Date.now() / DAY) * DAY;
    const day = (back: number, hour: number) => new Date(today - back * DAY + hour * HOUR);
    const rows = [
      { tenantId: "acme", eventId: "h1", page: "/a", occurredAt: day(10, 9) },
      { tenantId: "acme", eventId: "h2", page: "/b", occurredAt: day(9, 1) },
      { tenantId: "acme", eventId: "h3", page: "/c", occurredAt: day(9, 23) },
      { tenantId: "acme", eventId: "h4", page: "/d", occurredAt: day(8, 12) },
    ];

    let writing = true;
    let sent = 0;
    const sink = (async () => {
      while (writing) {
        sent += 1;
        await basin().insert("pithyGlobalBasinProbeHistory", [
          { tenantId: "acme", eventId: `live-${sent}`, page: "/", occurredAt: new Date() },
        ]);
        await sleep(15_000);
      }
    })();
    try {
      const first = await basin().backfill("pithyGlobalBasinProbeHistory", rows);
      expect(first.days.map((entry) => [entry.day, entry.rows])).toEqual([
        [day(10, 0).toISOString().slice(0, 10), 1],
        [day(9, 0).toISOString().slice(0, 10), 2],
        [day(8, 0).toISOString().slice(0, 10), 1],
      ]);
      expect(await ids(day(9, 0), day(8, 0))).toEqual(["h2", "h3"]);
      const second = await basin().backfill("pithyGlobalBasinProbeHistory", rows);
      expect(second.rowsReplaced).toBe(rows.length);
      expect(await ids(day(10, 0), day(7, 0))).toEqual(["h1", "h2", "h3", "h4"]);
      const [deduped] = await basin()
        .db.selectFrom("pithyGlobalBasinProbeHistoryDeduped")
        .select((eb) => eb.fn.countAll<number>().as("rows"))
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", day(10, 0))
        .where("occurredAt", "<", day(7, 0))
        .execute();
      expect(Number(deduped?.rows)).toBe(rows.length);
    } finally {
      writing = false;
      await sink;
    }

    const now = Date.now();
    await basin().insert("pithyGlobalBasinProbeHistory", [
      { tenantId: "acme", eventId: "after", page: "/", occurredAt: new Date(now) },
    ]);
    const landed = await until("rows sent during and after the backfill to land", async () => {
      const found = await ids(new Date(now - HOUR), new Date(now + MINUTE));
      return found.includes("after") && found.filter((id) => id.startsWith("live-")).length >= sent + 1
        ? found
        : undefined;
    });
    expect(landed.filter((id) => id.startsWith("live-"))).toHaveLength(sent + 1);
    const pipelineId = versions.tables.pithyGlobalBasinProbeHistory?.versions.at(-1)?.pipelineId;
    const pipeline = (await pipelines.listPipelines()).find((item) => item.id === pipelineId);
    expect(pipeline?.status).not.toBe("failed");
  });

  it("after a schema change, a rerun of a day the first version holds replaces it there: a plain read returns one copy per key, the newest values", async () => {
    const today = Math.floor(Date.now() / DAY) * DAY;
    const day = (back: number, hour: number) => new Date(today - back * DAY + hour * HOUR);
    const synced = await sync({
      tables: [historyV2],
      versions,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    versions = synced.versions;
    const [older, newer] = versions.tables.pithyGlobalBasinProbeHistory?.versions ?? [];
    expect(newer?.tableName).not.toBe(older?.tableName);
    const v2 = () =>
      createBasin({
        tables: [historyV2],
        versions,
        sql: sqlClient,
        ingest: { token: TOKEN as string },
        writer: createCatalogWriter({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string }),
      });
    await v2().insert("pithyGlobalBasinProbeHistory", [
      { tenantId: "acme", eventId: "live-v2", page: "/", note: null, occurredAt: new Date() },
    ]);
    await until("the second version's sink to make its table", async () =>
      (await catalog.tableExists(NAMESPACE, newer?.tableName as string)) ? true : undefined,
    );

    const rerun = [
      { tenantId: "acme", eventId: "h2", page: "/b2", note: "rerun", occurredAt: day(9, 1) },
      { tenantId: "acme", eventId: "h3", page: "/c2", note: "rerun", occurredAt: day(9, 23) },
    ];
    const dry = await v2().backfill("pithyGlobalBasinProbeHistory", rerun, { dryRun: true });
    expect(dry).toMatchObject({
      dryRun: true,
      olderRowsReplaced: 2,
      days: [{ olderRows: 2, olderVersions: [{ tableName: older?.tableName, rows: 2, attempts: 0 }] }],
    });
    const done = await v2().backfill("pithyGlobalBasinProbeHistory", rerun);
    expect(done).toMatchObject({ version: newer?.tableName, rowsWritten: 2, olderRowsReplaced: 2 });

    for (const table of ["pithyGlobalBasinProbeHistory", "pithyGlobalBasinProbeHistoryDeduped"] as const) {
      const read = await v2()
        .db.selectFrom(table)
        .select(["eventId", "page"])
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", day(9, 0))
        .where("occurredAt", "<", day(8, 0))
        .orderBy("eventId")
        .execute();
      expect(read).toEqual([
        { eventId: "h2", page: "/b2" },
        { eventId: "h3", page: "/c2" },
      ]);
    }
    const around = await v2()
      .db.selectFrom("pithyGlobalBasinProbeHistory")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", day(10, 0))
      .where("occurredAt", "<", day(7, 0))
      .orderBy("eventId")
      .execute();
    expect(around.map((row) => row.eventId)).toEqual(["h1", "h2", "h3", "h4"]);
    const again = await v2().backfill("pithyGlobalBasinProbeHistory", rerun, { dryRun: true });
    expect(again.olderRowsReplaced).toBe(0);
  }, 1_800_000);
});
