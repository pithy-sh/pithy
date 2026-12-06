// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { signRequest } from "icebird/src/sigv4.js";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "./basin";
import { type CatalogClient, createCatalogClient } from "./catalog/client";
import { BasinError } from "./error";
import { createCatalogWriter } from "./materialize/catalog";
import { createPipelinesClient, type PipelinesClient } from "./pipelines/client";
import { createSqlClient, type SqlClient } from "./sql/client";
import { sync } from "./sync/sync";
import { defineTable, MINUTE, type Table } from "./table/define";
import { BACKFILL_COLUMN, MARKER_COLUMN } from "./table/naming";
import { EMPTY_MANIFEST, type VersionManifest } from "./versions/manifest";
import { encodeRow, validateRows } from "./write/insert";

/**
 * The live stable-stream suite, against a real Basin account, run only when `BASIN_LIVE_ACCOUNT_ID` and
 * `BASIN_LIVE_TOKEN` are set. It round-trips every field type a stable stream carries through the generated pipeline,
 * sends bad and bare rows and checks the pipeline keeps writing, then cuts over to a second version while a writer
 * keeps sending, and reads every row exactly once, then backfills a past day into the newest version and reads it
 * back beside them, once each. It also deploys a throwaway Worker with a stream binding to a stable
 * table's stream, and writes through it with `insert()`: the wrapped row lands and a bare one is dropped. Every resource
 * is named `pithy-global-basin-probe-*` (the bucket and the Worker) or `pithy_global_basin_probe_*`, and every one is
 * deleted at the end, the bucket last.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const live = ACCOUNT !== undefined && TOKEN !== undefined;

const run = randomBytes(3).toString("hex");
const BUCKET = `pithy-global-basin-probe-${run}`;
const NAMESPACE = `pithy_global_basin_probe_${run}`;
const PREFIX = `pithy_global_basin_probe_${run}`;
const WORKER = `pithy-global-basin-probe-${run}`;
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

/** R2's S3 API, signed with the token's own S3 credentials: its id, and the SHA-256 of its value. */
async function s3(method: string, path: string): Promise<{ status: number; text: string }> {
  const verified = (await cloudflare("GET", "/tokens/verify")).json as { result?: { id?: string } };
  const url = `https://${ACCOUNT}.r2.cloudflarestorage.com${path}`;
  const headers = await signRequest(method, url, undefined, {
    accessKeyId: verified.result?.id as string,
    secretAccessKey: createHash("sha256")
      .update(TOKEN as string)
      .digest("hex"),
    region: "auto",
    service: "s3",
  });
  const response = await fetch(url, { method, headers });
  return { status: response.status, text: await response.text() };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function until<T>(what: string, attempt: () => Promise<T | undefined>, timeoutMs = 8 * MINUTE): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await attempt().catch((error: unknown) => {
      if (error instanceof BasinError && error.kind === "not_found") return undefined;
      throw error;
    });
    if (value !== undefined) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}.`);
    await sleep(10_000);
  }
}

const common = {
  id: z.string().describe("The row."),
  small: z.int32().describe("An int32."),
  big: z.int().describe("An int64."),
  ratio: z.float32().describe("A float32."),
  score: z.number().describe("A float64."),
  ok: z.boolean().describe("A boolean."),
  occurredAt: z.date().describe("When."),
  seenAt: z.date().nullable().describe("A nullable timestamp."),
  raw: z.json().nullable().describe("A json value."),
  sizes: z.array(z.int()).nullable().describe("A nullable list of int64."),
  weights: z.array(z.number()).describe("A list of float64."),
  flags: z.array(z.boolean()).describe("A list of booleans."),
  geo: z
    .object({
      city: z.string().describe("A string in a struct."),
      lat: z.number().describe("A float64 in a struct."),
      at: z.date().nullable().describe("A timestamp in a struct."),
      inner: z
        .object({ depth: z.int32().describe("An int32 two structs deep.") })
        .nullable()
        .describe("A struct."),
      codes: z.array(z.int()).describe("A list in a struct."),
    })
    .nullable()
    .describe("A nullable struct."),
};
const Wide = z
  .discriminatedUnion("kind", [
    z.object({ ...common, kind: z.literal("view").describe("A view."), page: z.string().describe("The page.") }),
    z.object({
      ...common,
      kind: z.literal("click").describe("A click."),
      element: z.string().describe("Required in the click variant only."),
      page: z.string().describe("The page."),
    }),
  ])
  .describe("Every field type a stable stream carries.");
const wideV1 = defineTable({
  name: "pithyGlobalBasinProbeWide",
  namespace: NAMESPACE,
  schema: Wide,
  timeField: "occurredAt",
});

const Tick = z
  .object({
    id: z.string().describe("The tick."),
    writer: z.string().describe("Which writer sent it."),
    occurredAt: z.date().describe("When it was sent."),
  })
  .describe("One row a steady writer sends.");
const ticksV1 = defineTable({
  name: "pithyGlobalBasinProbeTicks",
  namespace: NAMESPACE,
  schema: Tick,
  timeField: "occurredAt",
});
const ticksV2 = defineTable({
  name: "pithyGlobalBasinProbeTicks",
  namespace: NAMESPACE,
  schema: Tick.extend({ region: z.string().nullable().describe("Added nullable in the second version.") }),
  timeField: "occurredAt",
});

const Bound = z
  .object({
    id: z.string().describe("The row."),
    note: z.string().describe("What sent it."),
    occurredAt: z.date().describe("When the Worker sent it."),
  })
  .describe("One row a Worker sends through its stream binding.");
const boundV1 = defineTable({
  name: "pithyGlobalBasinProbeBound",
  namespace: NAMESPACE,
  schema: Bound,
  timeField: "occurredAt",
  stream: "stable",
});

/**
 * Bundle a Worker that writes through its `STREAM` binding: the posted `wrapped` row through `@pithy-sh/basin`'s own
 * `insert()`, and the posted `bare` row encoded the same way but sent as is, with no `{ value }` around it. The entry is
 * written under this package's `node_modules/.cache` so `zod` resolves to the copy the package itself imports.
 */
function bundleWorker(manifest: VersionManifest, secret: string): string {
  const pkg = fileURLToPath(new URL("..", import.meta.url));
  const src = join(pkg, "src");
  const dir = join(pkg, "node_modules", ".cache", `basin-live-${run}`);
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(
      join(dir, "entry.ts"),
      `import { z } from "zod";
import { createBasin } from ${JSON.stringify(join(src, "basin.ts"))};
import { defineTable } from ${JSON.stringify(join(src, "table/define.ts"))};
import { encodeRow, validateRows } from ${JSON.stringify(join(src, "write/insert.ts"))};
const table = defineTable({
  name: "pithyGlobalBasinProbeBound",
  namespace: ${JSON.stringify(NAMESPACE)},
  schema: z
    .object({
      id: z.string().describe("The row."),
      note: z.string().describe("What sent it."),
      occurredAt: z.date().describe("When the Worker sent it."),
    })
    .describe("One row a Worker sends through its stream binding."),
  timeField: "occurredAt",
  stream: "stable",
});
const versions = ${JSON.stringify(manifest)};
interface Env { STREAM: { send(records: readonly Record<string, unknown>[]): Promise<void> } }
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.headers.get("x-probe") !== ${JSON.stringify(secret)}) return new Response("no", { status: 403 });
    const body = (await request.json()) as { wrapped: { id: string; note: string }; bare: { id: string; note: string } };
    const basin = createBasin({
      tables: [table],
      versions,
      sql: { accountId: "unused", bucket: "unused", token: "unused" },
      ingest: { bindings: { pithyGlobalBasinProbeBound: env.STREAM } },
    });
    const inserted = await basin.insert("pithyGlobalBasinProbeBound", [{ ...body.wrapped, occurredAt: new Date() }]);
    const [bare] = validateRows(table, [{ ...body.bare, occurredAt: new Date() }]).map((row) => encodeRow(table, row));
    await env.STREAM.send([bare as Record<string, unknown>]);
    return Response.json({ committed: inserted.committed, bare });
  },
};
`,
    );
    execFileSync(
      "bun",
      ["build", join(dir, "entry.ts"), "--target=browser", "--format=esm", "--outfile", join(dir, "worker.mjs")],
      {
        stdio: "pipe",
      },
    );
    return readFileSync(join(dir, "worker.mjs"), "utf8");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function deployWorker(code: string, streamId: string): Promise<void> {
  const form = new FormData();
  const metadata = {
    main_module: "worker.mjs",
    compatibility_date: "2026-06-01",
    bindings: [{ type: "pipelines", name: "STREAM", pipeline: streamId }],
  };
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("worker.mjs", new Blob([code], { type: "application/javascript+module" }), "worker.mjs");
  const response = await fetch(`${API}/workers/scripts/${WORKER}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${TOKEN}` },
    body: form,
  });
  const text = await response.text();
  expect(response.status, text).toBe(200);
  const subdomain = await cloudflare("POST", `/workers/scripts/${WORKER}/subdomain`, {
    enabled: true,
    previews_enabled: false,
  });
  expect(subdomain.status, JSON.stringify(subdomain.json)).toBe(200);
}

describe.skipIf(!live)("live Basin, stable streams", () => {
  let pipelines: PipelinesClient;
  let catalog: CatalogClient;
  let sqlClient: SqlClient;
  let versions: VersionManifest = EMPTY_MANIFEST;

  const syncOptions = (tables: readonly Table[], manifest: VersionManifest) => ({
    tables,
    versions: manifest,
    accountId: ACCOUNT as string,
    bucket: BUCKET,
    token: TOKEN as string,
    prefix: PREFIX,
  });
  const basinFor = <const T extends readonly Table[]>(tables: T, manifest: VersionManifest) =>
    createBasin({ tables, versions: manifest, sql: sqlClient, ingest: { token: TOKEN as string } });
  const raw = async (endpoint: string, records: unknown[]) => {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify(records),
    });
    await response.text();
    return response.status;
  };

  afterAll(async () => {
    if (!live) return;
    await cloudflare("DELETE", `/workers/scripts/${WORKER}?force=true`);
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
    // A deleted sink can leave an incomplete multipart upload, some time after the delete, and R2 refuses to delete a
    // bucket that holds one.
    await until("the bucket to be deleted", async () => {
      const uploads = await s3("GET", `/${BUCKET}?uploads`);
      expect(uploads.status, uploads.text).toBe(200);
      for (const [upload] of uploads.text.matchAll(/<Upload>.*?<\/Upload>/gs)) {
        const key = /<Key>(.*?)<\/Key>/s.exec(upload)?.[1] as string;
        const uploadId = /<UploadId>(.*?)<\/UploadId>/s.exec(upload)?.[1] as string;
        const aborted = await s3("DELETE", `/${BUCKET}/${key}?uploadId=${encodeURIComponent(uploadId)}`);
        expect(aborted.status, aborted.text).toBe(204);
      }
      await cloudflare("DELETE", `/r2/buckets/${BUCKET}`);
      return (await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status === 404 ? true : undefined;
    });
    const left = [
      ...(await pipelines.listStreams()),
      ...(await pipelines.listSinks()),
      ...(await pipelines.listPipelines()),
    ].filter((item) => owned(item.name));
    expect(left).toEqual([]);
    expect((await cloudflare("GET", `/workers/scripts/${WORKER}/settings`)).status).toBe(404);
  });

  it("makes a bucket with Basin Catalog on it", async () => {
    expect((await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status).toBe(200);
    pipelines = createPipelinesClient({ accountId: ACCOUNT as string, token: TOKEN as string });
    catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    sqlClient = createSqlClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
    await catalog.enable();
    expect((await catalog.get()).status).toBe("active");
  });

  it("round-trips every field type through a schema-less stream and the generated pipeline, and one bad row does not fail it", async () => {
    const result = await sync(syncOptions([wideV1], EMPTY_MANIFEST));
    versions = result.versions;
    const version = versions.tables.pithyGlobalBasinProbeWide?.versions[0];
    expect(version?.stream).toBe("stable");
    const stream = (await pipelines.listStreams()).find((item) => item.id === version?.streamId);
    expect(stream?.schema?.fields).toEqual([{ name: "value", type: "json", required: true }]);

    const now = Date.now();
    const base = {
      small: -7,
      big: 9_007_199_254_740_991,
      ratio: 1.5,
      score: 0.1,
      ok: true,
      occurredAt: new Date(now),
      seenAt: new Date("2026-12-01T10:00:00.123Z"),
      raw: { a: [1, "x", null], Camel: true },
      sizes: [1, 2],
      weights: [0.5, -2.25],
      flags: [true, false],
      geo: { city: "Lisbon", lat: 38.72, at: new Date("2026-12-01T09:00:00.000Z"), inner: { depth: 2 }, codes: [3, 4] },
    };
    const view = { ...base, id: "wide-view", kind: "view" as const, page: "/" };
    const click = { ...base, id: "wide-click", kind: "click" as const, element: "#signup", page: "/pricing" };
    const empty = {
      ...base,
      id: "wide-nulls",
      kind: "view" as const,
      page: "/",
      seenAt: null,
      raw: null,
      sizes: null,
      geo: null,
    };
    const basin = basinFor([wideV1], versions);
    expect((await basin.insert("pithyGlobalBasinProbeWide", [view, click, empty])).committed).toBe(3);

    const endpoint = version?.endpoint as string;
    const [encodedView] = validateRows(wideV1, [view]).map((row) => encodeRow(wideV1, row));
    expect(await raw(endpoint, [{ value: { ...encodedView, id: "bad-seen", seen_at: "not a time" } }])).toBe(200);
    expect(await raw(endpoint, [{ value: { ...encodedView, id: "bad-big", big: "abc" } }])).toBe(200);
    expect(await raw(endpoint, [{ value: { ...encodedView, id: "click-no-element", kind: "click" } }])).toBe(200);
    expect(await raw(endpoint, [{ ...encodedView, id: "bare" }])).toBe(200);
    const after = { ...view, id: "after-bad" };
    expect((await basin.insert("pithyGlobalBasinProbeWide", [after])).committed).toBe(1);

    const rows = await until("every row the pipeline keeps to land", async () => {
      const found = await basin.db.selectFrom("pithyGlobalBasinProbeWide").selectAll().orderBy("id").execute();
      return found.some((row) => row.id === "after-bad") && found.length >= 5 ? found : undefined;
    });
    expect(rows.map((row) => row.id)).toEqual(["after-bad", "bad-seen", "wide-click", "wide-nulls", "wide-view"]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const { ingestTs: _ingest, ...readView } = byId.get("wide-view") as Record<string, unknown>;
    expect(readView).toEqual({ ...view, element: null });
    expect(byId.get("wide-click")).toMatchObject({ element: "#signup", kind: "click" });
    expect(byId.get("wide-nulls")).toMatchObject({ seenAt: null, raw: null, sizes: null, geo: null });
    expect(byId.get("bad-seen")).toMatchObject({ seenAt: null, small: -7 });
    const pipeline = (await pipelines.listPipelines()).find((item) => item.id === version?.pipelineId);
    expect(pipeline?.status).toBe("running");
  });

  it("writes through a real Worker stream binding: a { value } row lands, and a bare row is dropped", async () => {
    const result = await sync(syncOptions([boundV1], versions));
    versions = result.versions;
    const version = versions.tables.pithyGlobalBasinProbeBound?.versions[0];
    expect(version?.stream).toBe("stable");
    const stream = (await pipelines.listStreams()).find((item) => item.id === version?.streamId);
    expect(stream?.schema?.fields).toEqual([{ name: "value", type: "json", required: true }]);

    const secret = randomBytes(16).toString("hex");
    await deployWorker(bundleWorker(versions, secret), version?.streamId as string);
    const subdomain = (await cloudflare("GET", "/workers/subdomain")).json as { result: { subdomain: string } };
    const url = `https://${WORKER}.${subdomain.result.subdomain}.workers.dev/`;
    const reply = await until(
      "the Worker to answer on workers.dev",
      async () => {
        const response = await fetch(url, {
          method: "POST",
          headers: { "x-probe": secret, "content-type": "application/json" },
          body: JSON.stringify({
            wrapped: { id: "bound-wrapped", note: "insert() over the binding" },
            bare: { id: "bound-bare", note: "binding.send() with no { value }" },
          }),
        }).catch(() => undefined);
        if (response === undefined) return undefined;
        const text = await response.text();
        if (response.status === 404 || response.status >= 520) return undefined;
        expect(response.status, text).toBe(200);
        return JSON.parse(text) as { committed: number; bare: Record<string, unknown> };
      },
      3 * MINUTE,
    );
    expect(reply.committed).toBe(1);
    expect(reply.bare).toMatchObject({ id: "bound-bare" });
    console.log(JSON.stringify({ worker: WORKER, stream: version?.streamId, reply }));

    const basin = basinFor([boundV1], versions);
    const rows = await until("the wrapped row to land", async () => {
      const found = await basin.db.selectFrom("pithyGlobalBasinProbeBound").selectAll().execute();
      return found.length > 0 ? found : undefined;
    });
    // One more roll, so a bare row the pipeline had kept would have landed too.
    await sleep(2 * MINUTE);
    const settled = await basin.db.selectFrom("pithyGlobalBasinProbeBound").selectAll().orderBy("id").execute();
    console.log(JSON.stringify({ first: rows.map((row) => row.id), settled: settled.map((row) => row.id) }));
    expect(settled.map((row) => row.id)).toEqual(["bound-wrapped"]);
    expect(settled[0]).toMatchObject({ note: "insert() over the binding" });
    const physical = (
      await sqlClient.query(`SELECT "id" FROM "${NAMESPACE}"."${version?.tableName as string}"`)
    ).rows.map((row) => (row as { id: string | null }).id);
    expect(physical).not.toContain("bound-bare");
    const pipeline = (await pipelines.listPipelines()).find((item) => item.id === version?.pipelineId);
    expect(pipeline?.status).toBe("running");
  });

  it("cuts over to a second version while a writer keeps sending: the stream id holds and every row is read exactly once", async () => {
    const first = await sync(syncOptions([ticksV1], versions));
    versions = first.versions;
    const v1 = versions.tables.pithyGlobalBasinProbeTicks?.versions[0];
    const writer = basinFor([ticksV1], versions);
    const sent: string[] = [];
    let writing = true;
    const steady = (async () => {
      for (let n = 0; writing; n += 1) {
        const batch = Array.from({ length: 4 }, (_, i) => ({
          id: `tick-${n}-${i}`,
          writer: "v1-shape",
          occurredAt: new Date(),
        }));
        await writer.insert("pithyGlobalBasinProbeTicks", batch);
        sent.push(...batch.map((row) => row.id));
        await sleep(500);
      }
    })();
    await until("the first version's table to exist", async () =>
      (await catalog.tableExists(NAMESPACE, v1?.tableName as string)) ? true : undefined,
    );

    const second = await sync(syncOptions([ticksV2], versions));
    versions = second.versions;
    const [older, newer] = versions.tables.pithyGlobalBasinProbeTicks?.versions ?? [];
    expect(second.actions.map((action) => action.action)).toEqual([
      "create-sink",
      "create-pipeline",
      "cutover",
      "mint-version",
      "retire-pipeline",
      "retire-sink",
    ]);
    expect(newer?.streamId).toBe(v1?.streamId);
    expect(newer?.cutoverAt).toEqual(expect.any(String));
    await sleep(45_000);
    writing = false;
    await steady;

    const reader = basinFor([ticksV2], versions);
    const read = await until("every tick to be read", async () => {
      const found = await reader.db.selectFrom("pithyGlobalBasinProbeTicks").select(["id", "region"]).execute();
      return found.length >= sent.length ? found : undefined;
    });
    const ids = read.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.sort()).toEqual([...sent].sort());
    expect(read.every((row) => row.region === null)).toBe(true);

    const physical = async (table: string) =>
      (
        await sqlClient.query(
          `SELECT count(*) AS n, count("${MARKER_COLUMN}") AS markers FROM "${NAMESPACE}"."${table}"`,
        )
      ).rows[0] as { n: number; markers: number };
    const inOlder = await physical(older?.tableName as string);
    const inNewer = await physical(newer?.tableName as string);
    console.log(
      JSON.stringify({
        cutoverAt: newer?.cutoverAt,
        sent: sent.length,
        read: ids.length,
        olderRows: Number(inOlder.n),
        newerRows: Number(inNewer.n),
        overlap: Number(inOlder.n) + Number(inNewer.n) - Number(inOlder.markers) - Number(inNewer.markers) - ids.length,
      }),
    );
    expect(Number(inOlder.markers)).toBe(2);
    expect(Number(inNewer.markers)).toBe(1);
    const text = reader.db.selectFrom("pithyGlobalBasinProbeTicks").selectAll().compile().sql;
    expect(text).toContain(`"__basin_marker" is NULL`);
    const all = await reader.db.selectFrom("pithyGlobalBasinProbeTicks").selectAll().execute();
    expect(all.every((row) => !Object.keys(row).some((key) => key.toLowerCase().includes("marker")))).toBe(true);

    // A backfill after the cutover writes the newest version, at times long before its T, and a read still sees it.
    const day = new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000 - 3 * 86_400_000);
    const history = [0, 1, 2].map((i) => ({
      id: `past-${i}`,
      writer: "backfill",
      occurredAt: new Date(day.getTime() + (9 + i) * 3_600_000),
      region: "eu",
    }));
    const backfiller = createBasin({
      tables: [ticksV2],
      versions,
      sql: sqlClient,
      writer: createCatalogWriter({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string }),
    });
    const filled = await backfiller.backfill("pithyGlobalBasinProbeTicks", history, { append: true });
    expect(filled).toMatchObject({ version: newer?.tableName, rowsWritten: 3 });
    const pastDay = await backfiller.db
      .selectFrom("pithyGlobalBasinProbeTicks")
      .select(["id", "region"])
      .where("occurredAt", ">=", day)
      .where("occurredAt", "<", new Date(day.getTime() + 86_400_000))
      .orderBy("id")
      .execute();
    expect(pastDay).toEqual(history.map((row) => ({ id: row.id, region: "eu" })));
    const everything = await backfiller.db.selectFrom("pithyGlobalBasinProbeTicks").selectAll().execute();
    const everyId = everything.map((row) => row.id);
    expect(new Set(everyId).size).toBe(everyId.length);
    expect(everyId.sort()).toEqual([...sent, ...history.map((row) => row.id)].sort());
    expect(everything.every((row) => !Object.keys(row).some((key) => key.toLowerCase().includes("basin")))).toBe(true);
    const flagged = (
      await sqlClient.query(
        `SELECT count("${BACKFILL_COLUMN}") AS backfilled, count("${MARKER_COLUMN}") AS markers FROM "${NAMESPACE}"."${newer?.tableName}"`,
      )
    ).rows[0] as { backfilled: number; markers: number };
    expect({ backfilled: Number(flagged.backfilled), markers: Number(flagged.markers) }).toEqual({
      backfilled: 3,
      markers: 1,
    });
  }, 1_800_000);
});
