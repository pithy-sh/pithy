// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "./basin";
import { type CatalogClient, createCatalogClient, partitioningProblem } from "./catalog/client";
import { createCatalogDeleter } from "./delete/catalog";
import { createDeletes } from "./delete/deletes";
import type { BasinError } from "./error";
import { createPipelinesClient, type PipelinesClient } from "./pipelines/client";
import { createSqlClient, type SqlClient } from "./sql/client";
import { sync } from "./sync/sync";
import { DAY, defineTable, HOUR, MINUTE, type Table } from "./table/define";
import { EMPTY_MANIFEST, schemaHash, type VersionManifest, versionTableName } from "./versions/manifest";

/**
 * The live suite, against a real Basin account. It runs only when `BASIN_LIVE_ACCOUNT_ID` and
 * `BASIN_LIVE_TOKEN` are set; the token needs Workers R2 Storage Write, Workers R2 Data Catalog Write, Workers R2 SQL
 * Read and Pipelines Write and Send. `BASIN_LIVE_PYTHON`, a Python with pyiceberg and pyarrow, adds the
 * three-day pruning check, which is skipped without it. Every resource it makes is named `pithy-global-basin-probe-*` (the bucket) or
 * `pithy_global_basin_probe_*`, and every one is deleted at the end, the bucket last.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const PYTHON = process.env.BASIN_LIVE_PYTHON;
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

const Event = z
  .object({
    id: z.string().describe("The event."),
    kind: z.string().nullable().describe("What happened."),
    n: z.int().nullable().describe("A count."),
    tags: z.array(z.string()).nullable().describe("Labels."),
    occurredAt: z.date().describe("When it happened."),
  })
  .describe("One probe event.");

const eventsV1 = defineTable({
  name: "pithyGlobalBasinProbeEvents",
  namespace: NAMESPACE,
  schema: Event,
  timeField: "occurredAt",
  stream: "fixed",
});
const eventsV2 = defineTable({
  name: "pithyGlobalBasinProbeEvents",
  namespace: NAMESPACE,
  schema: Event.extend({ mode: z.string().nullable().describe("Added in the second version.") }),
  timeField: "occurredAt",
  stream: "fixed",
  maintenance: { compaction: { targetSizeMb: 64 } },
});

const Day = z
  .object({ id: z.string().describe("The row."), occurredAt: z.date().describe("When.") })
  .describe("One row a day.");
const days = defineTable({
  name: "pithyGlobalBasinProbeDays",
  namespace: NAMESPACE,
  schema: Day,
  timeField: "occurredAt",
});

const Idle = z
  .object({
    id: z.string().describe("The row."),
    score: z.int().nullable().describe("A score."),
    occurredAt: z.date().describe("When."),
  })
  .describe("A table that never receives a row.");
const idle = defineTable({
  name: "pithyGlobalBasinProbeIdle",
  namespace: NAMESPACE,
  schema: Idle,
  timeField: "occurredAt",
});

/**
 * Writes three data files into a new table, one per ingest day, through the Iceberg REST catalog. Every
 * file also holds a row at the start of November 1 and one at the end of November 3, outside any one-day
 * window, so each file's `occurred_at` range spans all three days and only `__ingest_ts` can prune.
 */
const THREE_DAYS = `
import os, sys, datetime
import pyarrow as pa
from pyiceberg.catalog import load_catalog
from pyiceberg.schema import Schema
from pyiceberg.types import NestedField, StringType, TimestampType
from pyiceberg.partitioning import PartitionSpec, PartitionField
from pyiceberg.transforms import DayTransform
uri, warehouse, namespace, table = sys.argv[1:5]
token = os.environ["BASIN_LIVE_TOKEN"]
catalog = load_catalog("basin", type="rest", uri=uri, warehouse=warehouse, token=token)
schema = Schema(
    NestedField(1, "__ingest_ts", TimestampType(), required=True),
    NestedField(2, "id", StringType(), required=True),
    NestedField(3, "occurred_at", TimestampType(), required=True),
)
spec = PartitionSpec(PartitionField(source_id=1, field_id=1000, transform=DayTransform(), name="__ingest_ts_day"))
t = catalog.create_table((namespace, table), schema=schema, partition_spec=spec)
arrow = pa.schema([pa.field("__ingest_ts", pa.timestamp("us"), nullable=False), pa.field("id", pa.string(), nullable=False), pa.field("occurred_at", pa.timestamp("us"), nullable=False)])
lo = datetime.datetime(2026, 11, 1, 0, 0, 0)
hi = datetime.datetime(2026, 11, 3, 23, 0, 0)
for day in (1, 2, 3):
    at = datetime.datetime(2026, 11, day, 12, 0, 0)
    rows = [{"__ingest_ts": at, "id": f"d{day}-{i}", "occurred_at": at} for i in range(10)]
    rows += [{"__ingest_ts": at, "id": f"d{day}-lo", "occurred_at": lo}, {"__ingest_ts": at, "id": f"d{day}-hi", "occurred_at": hi}]
    t.append(pa.Table.from_pylist(rows, schema=arrow))
print(len(t.inspect.files()))
`;

describe.skipIf(!live)("live Basin", () => {
  let pipelines: PipelinesClient;
  let catalog: CatalogClient;
  let sqlClient: SqlClient;
  let versions: VersionManifest = EMPTY_MANIFEST;
  const sent = { v1: 0, v2: 0 };

  const basinFor = <const T extends readonly Table[]>(tables: T, manifest: VersionManifest) =>
    createBasin({ tables, versions: manifest, sql: sqlClient, ingest: { token: TOKEN as string } });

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
    for (let round = 0; round < 20; round += 1) {
      const listed = (await cloudflare("GET", `/r2/buckets/${BUCKET}/objects?per_page=1000`)).json as {
        result?: { key: string }[];
      } | null;
      const objects = listed?.result ?? [];
      if (objects.length === 0) break;
      for (const object of objects)
        await cloudflare("DELETE", `/r2/buckets/${BUCKET}/objects/${encodeURIComponent(object.key)}`);
    }
    await cloudflare("DELETE", `/r2/buckets/${BUCKET}`);
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
    const left = [
      ...(await pipelines.listStreams()),
      ...(await pipelines.listSinks()),
      ...(await pipelines.listPipelines()),
    ].filter((item) => owned(item.name));
    expect(left).toEqual([]);
  });

  it("verifies the token and makes a bucket with Basin Catalog on it", async () => {
    expect((await cloudflare("GET", "/tokens/verify")).status).toBe(200);
    expect((await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status).toBe(200);
    pipelines = createPipelinesClient({ accountId: ACCOUNT as string, token: TOKEN as string });
    catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    sqlClient = createSqlClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    await catalog.enable();
    await catalog.storeCredential(TOKEN as string);
    expect((await catalog.get()).status).toBe("active");
  });

  it("syncs a table: stream, sink and pipeline, with the list type the Zod array maps to", async () => {
    const result = await sync({
      tables: [eventsV1],
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    expect(result.actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "mint-version",
    ]);
    versions = result.versions;
    const stream = (await pipelines.listStreams()).find(
      (item) => item.name === versions.tables.pithyGlobalBasinProbeEvents?.versions[0]?.streamName,
    );
    expect(stream?.schema?.fields.find((field) => field.name === "tags")).toMatchObject({ type: "list" });
  });

  it("inserts rows over HTTP ingest, returning the late and the early, and reads them back typed", async () => {
    const now = Date.now();
    const rows = Array.from({ length: 18 }, (_, i) => ({
      id: `v1-${i}`,
      kind: i % 2 === 0 ? "click" : null,
      n: i,
      tags: ["a", `t${i}`],
      occurredAt: new Date(now - i * 1000),
    }));
    const late = { id: "v1-late", kind: "late", n: null, tags: null, occurredAt: new Date(now - 3 * HOUR) };
    const early = { id: "v1-early", kind: "early", n: null, tags: null, occurredAt: new Date(now + 10 * MINUTE) };
    const basin = basinFor([eventsV1], versions);
    const result = await basin.insert("pithyGlobalBasinProbeEvents", [...rows, late, early]);
    expect(result.committed).toBe(20);
    expect(result.late).toEqual([late]);
    expect(result.early).toEqual([early]);
    sent.v1 = 20;

    const count = await until("v1 rows to be queryable", async () => {
      const [row] = await basin.db
        .selectFrom("pithyGlobalBasinProbeEvents")
        .select((eb) => eb.fn.countAll<number>().as("rows"))
        .execute();
      return Number(row?.rows) === sent.v1 ? sent.v1 : undefined;
    });
    expect(count).toBe(20);

    const windowed = await basin.execute(
      basin.db
        .selectFrom("pithyGlobalBasinProbeEvents")
        .select(["id", "tags", "occurredAt", "ingestTs"])
        .where("occurredAt", ">=", new Date(now - HOUR))
        .where("occurredAt", "<", new Date(now + MINUTE))
        .orderBy("id")
        .limit(100),
    );
    expect(windowed.rows.map((row) => row.id)).not.toContain("v1-late");
    expect(windowed.rows.map((row) => row.id)).not.toContain("v1-early");
    expect(windowed.rows).toHaveLength(18);
    expect(windowed.rows[0]?.occurredAt).toBeInstanceOf(Date);
    expect(windowed.rows[0]?.ingestTs).toBeInstanceOf(Date);
    expect(windowed.rows.find((row) => row.id === "v1-3")?.tags).toEqual(["a", "t3"]);
    expect(windowed.bytesScanned).toBeGreaterThan(0);
    expect(windowed.durationMs).toBeGreaterThan(0);

    const byIngest = await basin.db
      .selectFrom("pithyGlobalBasinProbeEvents")
      .select("id")
      .where("ingestTs", ">=", new Date(now - HOUR))
      .execute();
    expect(byIngest.map((row) => row.id)).toEqual(expect.arrayContaining(["v1-late", "v1-early"]));
  });

  it("reads a synced table with no rows yet as empty: a join of it is empty, a count of it 0, an EXISTS on it false", async () => {
    const synced = await sync({
      tables: [idle],
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    const idleTable = synced.versions.tables.pithyGlobalBasinProbeIdle?.versions[0]?.tableName as string;
    const sentSql: string[] = [];
    const basin = createBasin({
      tables: [eventsV1, idle],
      versions: { format: 1, tables: { ...versions.tables, ...synced.versions.tables } },
      sql: {
        query: (text, options) => {
          sentSql.push(text);
          return sqlClient.query(text, options);
        },
      },
    });
    const joined = await basin.db
      .selectFrom("pithyGlobalBasinProbeEvents as events")
      .innerJoin("pithyGlobalBasinProbeIdle as idle", "idle.id", "events.id")
      .select(["events.id", "idle.score"])
      .execute();
    expect(joined).toEqual([]);
    expect(sentSql.filter((text) => text.includes(idleTable))).toHaveLength(1);
    expect(sentSql.at(-1)).toContain("where false");

    const counted = await basin.execute(
      basin.db.selectFrom("pithyGlobalBasinProbeIdle").select((eb) => eb.fn.countAll<number>().as("n")),
    );
    expect(counted.rows).toEqual([{ n: 0 }]);
    expect(counted.requestId).toBe("");

    const withoutIdle = await basin.db
      .selectFrom("pithyGlobalBasinProbeEvents as events")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where((eb) =>
        eb.not(
          eb.exists(
            eb.selectFrom("pithyGlobalBasinProbeIdle as idle").select("idle.id").whereRef("idle.id", "=", "events.id"),
          ),
        ),
      )
      .execute();
    expect(Number(withoutIdle[0]?.n)).toBe(sent.v1);
    expect(sentSql.filter((text) => text.includes(idleTable))).toHaveLength(1);
  });

  it("classifies Basin's own failures on prefix and status", async () => {
    const table = `${NAMESPACE}.${versions.tables.pithyGlobalBasinProbeEvents?.versions[0]?.tableName}`;
    const kinds = async (text: string) => (await sqlClient.query(text).catch((error: unknown) => error)) as BasinError;
    expect((await kinds(`SELEC id FROM ${table}`)).kind).toBe("query");
    expect((await kinds(`SELECT sum(n) OVER w FROM ${table} WINDOW w AS (ORDER BY n)`)).kind).toBe("guard");
    expect((await kinds(`SELECT nosuch FROM ${table} LIMIT 1`)).kind).toBe("query");
    expect((await kinds(`SELECT id FROM ${NAMESPACE}.nosuch LIMIT 1`)).kind).toBe("not_found");
  });

  it("checks the sink's table is partitioned day(__ingest_ts), and refuses to change it", async () => {
    const tableName = versions.tables.pithyGlobalBasinProbeEvents?.versions[0]?.tableName as string;
    expect(partitioningProblem(await catalog.loadTable(NAMESPACE, tableName))).toBeUndefined();
    await expect(
      catalog.commitTable(NAMESPACE, tableName, { requirements: [], updates: [{ action: "add-spec" }] }),
    ).rejects.toMatchObject({ kind: "refused" });
  });

  it("mints a second version on a schema change, reads across both with NULL for the new column, and retires the old write path", async () => {
    const result = await sync({
      tables: [eventsV2],
      versions,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    expect(result.actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "mint-version",
      "retire-pipeline",
      "retire-sink",
      "retire-stream",
      "maintenance-waits-for-table",
    ]);
    versions = result.versions;
    expect(versions.tables.pithyGlobalBasinProbeEvents?.versions).toHaveLength(2);
    const basin = basinFor([eventsV2], versions);

    const before = await basin.db.selectFrom("pithyGlobalBasinProbeEvents").select(["id", "mode"]).execute();
    expect(before).toHaveLength(sent.v1);

    const now = Date.now();
    const inserted = await basin.insert(
      "pithyGlobalBasinProbeEvents",
      Array.from({ length: 5 }, (_, i) => ({
        id: `v2-${i}`,
        kind: "view",
        n: i,
        tags: null,
        mode: "ranked",
        occurredAt: new Date(now - i * 1000),
      })),
    );
    expect(inserted.committed).toBe(5);
    sent.v2 = 5;

    const rows = await until("v2 rows to be queryable through the union", async () => {
      const found = await basin.db
        .selectFrom("pithyGlobalBasinProbeEvents")
        .select(["id", "mode"])
        .where("occurredAt", ">=", new Date(now - HOUR))
        .where("occurredAt", "<", new Date(now + MINUTE))
        .execute();
      return found.filter((row) => row.id.startsWith("v2-")).length === sent.v2 ? found : undefined;
    });
    expect(rows.filter((row) => row.id.startsWith("v1-")).every((row) => row.mode === null)).toBe(true);
    expect(rows.filter((row) => row.id.startsWith("v2-")).every((row) => row.mode === "ranked")).toBe(true);
    const ranked = await basin.db
      .selectFrom("pithyGlobalBasinProbeEvents")
      .select("id")
      .where("mode", "=", "ranked")
      .orderBy("id")
      .execute();
    expect(ranked.map((row) => row.id)).toEqual(["v2-0", "v2-1", "v2-2", "v2-3", "v2-4"]);
    const compiled = basin.db
      .selectFrom("pithyGlobalBasinProbeEvents")
      .select("id")
      .where("occurredAt", ">=", new Date(now - HOUR))
      .compile().sql;
    expect(compiled).toContain(" union all ");
  });

  it("keeps the newest copy of a key across both versions, with one QUALIFY over the union, latest wins and deduped", async () => {
    const latest = defineTable({
      name: "pithyGlobalBasinProbeEvents",
      namespace: NAMESPACE,
      schema: eventsV2.schema,
      timeField: "occurredAt",
      stream: "fixed",
      latestWins: { key: "id", orderBy: "occurredAt" },
    });
    const deduped = defineTable({
      name: "pithyGlobalBasinProbeEvents",
      namespace: NAMESPACE,
      schema: eventsV2.schema,
      timeField: "occurredAt",
      stream: "fixed",
      dedupe: { key: "id" },
    });
    const writer = basinFor([eventsV2], versions);
    const inserted = await writer.insert("pithyGlobalBasinProbeEvents", [
      { id: "v1-3", kind: "again", n: 99, tags: null, mode: "ranked", occurredAt: new Date() },
    ]);
    expect(inserted.committed).toBe(1);
    await until("the second copy of v1-3 to be queryable", async () => {
      const copies = await writer.db
        .selectFrom("pithyGlobalBasinProbeEvents")
        .select("id")
        .where("id", "=", "v1-3")
        .execute();
      return copies.length === 2 ? copies : undefined;
    });

    const newest = basinFor([latest], versions);
    const query = newest.db
      .selectFrom("pithyGlobalBasinProbeEvents")
      .select(["id", "n", "mode"])
      .where("id", "=", "v1-3");
    const text = query.compile().sql;
    expect(text.split("qualify ").length).toBe(2);
    expect(text.indexOf("qualify ")).toBeGreaterThan(text.indexOf(" union all "));
    expect(await query.execute()).toEqual([{ id: "v1-3", n: 99, mode: "ranked" }]);
    const olderOnly = await newest.db
      .selectFrom("pithyGlobalBasinProbeEvents")
      .select("id")
      .where("id", "=", "v1-3")
      .where("n", "=", 3)
      .execute();
    expect(olderOnly).toEqual([]);
    const [all] = await newest.db
      .selectFrom("pithyGlobalBasinProbeEvents")
      .select((eb) => eb.fn.countAll<number>().as("rows"))
      .execute();
    expect(Number(all?.rows)).toBe(sent.v1 + sent.v2);

    const once = basinFor([deduped], versions);
    const counted = await once.db
      .selectFrom("pithyGlobalBasinProbeEventsDeduped")
      .select([(eb) => eb.fn.countAll<number>().as("rows"), (eb) => eb.fn.max("n").as("n")])
      .where("id", "=", "v1-3")
      .execute();
    expect(counted.map((row) => ({ rows: Number(row.rows), n: Number(row.n) }))).toEqual([{ rows: 1, n: 99 }]);
  });

  it("re-syncs: maintenance alone updates settings and mints nothing, and an unchanged run does nothing", async () => {
    const first = await sync({
      tables: [eventsV2],
      versions,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    expect(first.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
    expect(first.versions).toEqual(versions);
    const second = await sync({
      tables: [eventsV2],
      versions,
      accountId: ACCOUNT as string,
      bucket: BUCKET,
      token: TOKEN as string,
      prefix: PREFIX,
    });
    expect(second.actions).toEqual([]);
  });

  it("deletes from a sink-fed table, a row delete then a partition drop, and the pipeline keeps writing", async () => {
    const basin = basinFor([eventsV2], versions);
    const deletes = createDeletes({
      tables: [eventsV2],
      versions,
      deleter: createCatalogDeleter({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string }),
    });
    const ids = async () =>
      (await basin.db.selectFrom("pithyGlobalBasinProbeEvents").select("id").execute()).map((row) => row.id).sort();
    const before = await ids();
    expect(before).toContain("v2-0");

    const erased = await deletes.erase("pithyGlobalBasinProbeEvents", { where: { id: "v2-0" } });
    expect(erased.deletedRows).toBe(1);
    expect(erased.versions.map((version) => version.deletedRows)).toEqual([0, 1]);
    expect(await ids()).toEqual(before.filter((id) => id !== "v2-0"));

    const dropped = await deletes.expire("pithyGlobalBasinProbeEvents", { before: new Date(Date.now() + DAY) });
    expect(dropped.deletedRows).toBe(before.length - 1);
    expect(dropped.versions.every((version) => version.rewrittenFiles === 0)).toBe(true);
    expect(await ids()).toEqual([]);

    const now = Date.now();
    const inserted = await basin.insert(
      "pithyGlobalBasinProbeEvents",
      Array.from({ length: 3 }, (_, i) => ({
        id: `after-${i}`,
        kind: "view",
        n: i,
        tags: null,
        mode: "ranked",
        occurredAt: new Date(now - i * 1000),
      })),
    );
    expect(inserted.committed).toBe(3);
    const landed = await until("rows sent after the deletes to be queryable", async () => {
      const found = await ids();
      return found.length === 3 ? found : undefined;
    });
    expect(landed).toEqual(["after-0", "after-1", "after-2"]);
    const pipelineId = versions.tables.pithyGlobalBasinProbeEvents?.versions.at(-1)?.pipelineId;
    const pipeline = (await pipelines.listPipelines()).find((item) => item.id === pipelineId);
    expect(pipeline?.status).not.toBe("failed");
  });

  it.skipIf(PYTHON === undefined)(
    "prunes a one-day query to that day's files on a table holding three days",
    async () => {
      const tableName = versionTableName(days.tableName, await schemaHash(days.fields));
      const made = spawnSync(
        PYTHON as string,
        [
          "-I",
          "-c",
          THREE_DAYS,
          `https://catalog.cloudflarestorage.com/${ACCOUNT}/${BUCKET}`,
          `${ACCOUNT}_${BUCKET}`,
          NAMESPACE,
          tableName,
        ],
        { encoding: "utf8" },
      );
      expect(made.status, made.stderr).toBe(0);
      expect(made.stdout.trim()).toBe("3");

      const manifest: VersionManifest = {
        format: 1,
        tables: {
          pithyGlobalBasinProbeDays: {
            namespace: NAMESPACE,
            versions: [
              {
                schemaHash: await schemaHash(days.fields),
                tableName,
                fields: [...days.fields],
                streamName: null,
                streamId: null,
                endpoint: null,
                sinkId: null,
                pipelineId: null,
                createdAt: new Date().toISOString(),
              },
            ],
          },
        },
      };
      const basin = basinFor([days], manifest);
      const files = (rows: readonly { plan?: unknown }[]) => {
        const text = String(rows[0]?.plan);
        return {
          text,
          files: [...text.matchAll(/"files":\s*(\d+)/g)].reduce((sum, match) => sum + Number(match[1]), 0),
        };
      };
      const all = files(await basin.db.selectFrom("pithyGlobalBasinProbeDays").select("id").explain("json"));
      const oneDay = files(
        await basin.db
          .selectFrom("pithyGlobalBasinProbeDays")
          .select("id")
          .where("occurredAt", ">=", new Date("2026-11-02T00:00:00.000Z"))
          .where("occurredAt", "<", new Date(Date.parse("2026-11-02T00:00:00.000Z") + DAY))
          .explain("json"),
      );
      const timeOnly = files(
        (
          await sqlClient.query(
            `EXPLAIN FORMAT JSON SELECT id FROM "${NAMESPACE}"."${tableName}" WHERE occurred_at >= TIMESTAMP '2026-11-02T00:00:00.000Z' AND occurred_at < TIMESTAMP '2026-11-03T00:00:00.000Z'`,
          )
        ).rows,
      );
      expect(all.files).toBe(3);
      expect(timeOnly.files, timeOnly.text).toBe(3);
      expect(oneDay.text).toContain("__ingest_ts");
      expect(oneDay.files, oneDay.text).toBe(1);
      const counted = await basin.db
        .selectFrom("pithyGlobalBasinProbeDays")
        .select((eb) => eb.fn.countAll<number>().as("rows"))
        .where("occurredAt", ">=", new Date("2026-11-02T00:00:00.000Z"))
        .where("occurredAt", "<", new Date("2026-11-03T00:00:00.000Z"))
        .execute();
      expect(Number(counted[0]?.rows)).toBe(10);
    },
  );
});
