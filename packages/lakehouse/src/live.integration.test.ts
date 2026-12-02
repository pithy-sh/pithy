// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { sync as basinSync } from "@pithy-sh/basin/src/sync/sync";
import { defineTable, MINUTE } from "@pithy-sh/basin/src/table/define";
import { CloudflareAccountTokensManager } from "@pithy-sh/cloudflare/src/tokens/accountTokensManager";
import type { PermissionKey } from "@pithy-sh/cloudflare/src/tokens/permissions";
import { permissionsForKeys } from "@pithy-sh/cloudflare/src/tokens/profiles";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineLakehouse } from "./define/lakehouse";
import { isBasinError } from "./error/wrap";
import { EMPTY_LOCKFILE, type Lockfile, lockEntry, withLockEntry } from "./lock/lockfile";
import { type LakehouseSyncSeams, syncLakehouse, teardownLakehouse } from "./provision/sync";
import { createLakehouse } from "./runtime/createLakehouse";
import { LAKEHOUSE_RUNTIME_PERMISSIONS, LAKEHOUSE_WRITER_PERMISSIONS } from "./secret/registry";

/**
 * The live suite: the capability's own sync, write and read against a real Basin account, each with the token the
 * product would hold. It runs only when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set; the token needs R2
 * Storage Edit, Basin Catalog Edit, Basin SQL Read, Basin Pipelines Edit and Send, and Account API Tokens Edit, since
 * the suite mints the sink's token from the writer set and the surface's from the runtime set, as sync and
 * provisioning do. A token that cannot mint fails the suite rather than skipping the proof. Every resource it makes is
 * named `pithy-global-basin-probe-*` (the bucket and the tokens) or `pithy_global_basin_probe_*`, so the seams pin the
 * bucket, prefix and token names the product would derive. Everything is deleted at the end, the bucket last.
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

const tokens = new CloudflareAccountTokensManager({ accountId: ACCOUNT as string, apiToken: TOKEN as string });
/** Every token this run minted, by the probe name it was minted under. */
const mintedTokens = new Set<string>();

/** Mint an account token under a name unique to this run, carrying exactly these permission keys. */
async function mintProbeToken(
  label: string,
  permissions: readonly PermissionKey[],
): Promise<{ id: string; value: string }> {
  const name = `pithy-global-basin-probe-${run}-${label}`;
  mintedTokens.add(name);
  const minted = await tokens.rollToken(name, permissionsForKeys([...permissions], ACCOUNT as string));
  return { id: minted.id, value: minted.value };
}

/** Retry work a freshly minted token may be refused for while it propagates. */
async function onceTokenPropagates<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await work();
    } catch (error) {
      if (attempt >= 11 || !(error instanceof PithyError && error.payload.code === "core/upstream_failed")) throw error;
      await sleep(5_000);
    }
  }
}

const Span = z
  .object({
    service: z.string().describe("The service."),
    durationMs: z.int().describe("How long it took."),
    occurredAt: z.date().describe("When it started."),
  })
  .describe("One span.");
const spans = defineTable({
  name: "pithyGlobalBasinProbeSpans",
  namespace: NAMESPACE,
  schema: Span,
  timeField: "occurredAt",
});
const telemetry = defineLakehouse({ name: "telemetry", tables: [spans] });

/** The product names a token by its sink; this run names it by its order, under the probe prefix. */
const labels = new Map<string, string>();
function probeLabel(name: string): string {
  if (!labels.has(name)) labels.set(name, `writer-${labels.size}`);
  return labels.get(name) as string;
}
function probeTokenName(name: string): string {
  return `pithy-global-basin-probe-${run}-${probeLabel(name)}`;
}

describe.skipIf(!live)("live lakehouse", () => {
  const pipelines = createPipelinesClient({ accountId: ACCOUNT as string, token: TOKEN as string });
  const catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
  const seams: LakehouseSyncSeams = {
    ensureBucket: async () => (await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status === 200,
    catalog: () => catalog,
    pipelines,
    tokenId: async (name) => (await tokens.findTokenByName(probeTokenName(name)))?.id ?? null,
    mintToken: async (name, permissions) => {
      expect(permissions).toEqual(LAKEHOUSE_WRITER_PERMISSIONS);
      return mintProbeToken(probeLabel(name), permissions);
    },
    deleteToken: async (name) => {
      await tokens.deleteTokensByName(probeTokenName(name));
    },
    sync: (options) => basinSync({ ...options, bucket: BUCKET, prefix: PREFIX }),
  };
  let lock: Lockfile = EMPTY_LOCKFILE;

  afterAll(async () => {
    if (!live) return;
    await teardownLakehouse({ project: "pithy", env: "prod", lakehouse: "telemetry", lock, seams }).catch(
      () => undefined,
    );
    for (const name of mintedTokens) await tokens.deleteTokensByName(name).catch(() => undefined);
    const owned = (name: string) => name.startsWith(PREFIX);
    for (const pipeline of (await pipelines.listPipelines()).filter((item) => owned(item.name)))
      await pipelines.deletePipeline(pipeline.id);
    for (const sink of (await pipelines.listSinks()).filter((item) => owned(item.name)))
      await pipelines.deleteSink(sink.id);
    for (const stream of (await pipelines.listStreams()).filter((item) => owned(item.name)))
      await pipelines.deleteStream(stream.id);
    for (const table of await catalog.listTables(NAMESPACE).catch(() => [] as string[]))
      await catalog.dropTable(NAMESPACE, table);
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
  });

  it("syncs with a writer-set sink token, writes and reads with a runtime-set token, and a token with no R2 cannot read", async () => {
    const first = await syncLakehouse({
      project: "pithy",
      env: "prod",
      accountId: ACCOUNT as string,
      token: TOKEN as string,
      definition: telemetry,
      lock,
      seams,
    });
    lock = first.lock;
    expect(first.report.actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "mint-version",
    ]);
    const again = await syncLakehouse({
      project: "pithy",
      env: "prod",
      accountId: ACCOUNT as string,
      token: TOKEN as string,
      definition: telemetry,
      lock,
      seams,
    });
    expect(again.report.actions).toEqual([]);

    const entry = lockEntry(lock, "prod", "telemetry");
    if (entry === undefined) throw new Error("sync wrote no lock entry");
    const pinned = withLockEntry(lock, "prod", "telemetry", { ...entry, bucket: BUCKET });
    const runtime = (await mintProbeToken("runtime", LAKEHOUSE_RUNTIME_PERMISSIONS)).value;
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, telemetry, {
      lock: pinned,
      token: async () => runtime,
    });
    const now = new Date();
    const written = await onceTokenPropagates(() =>
      surface.pithyGlobalBasinProbeSpans.insert([
        { service: "api", durationMs: 12, occurredAt: now },
        { service: "api", durationMs: 30, occurredAt: now },
        { service: "jobs", durationMs: 7, occurredAt: now },
      ]),
    );
    expect(written.committed).toBe(3);

    const from = new Date(now.getTime() - 10 * MINUTE);
    const to = new Date(now.getTime() + 10 * MINUTE);
    const deadline = Date.now() + 8 * MINUTE;
    let rows: { service: string; calls: number }[] = [];
    while (rows.length < 2 && Date.now() < deadline) {
      await sleep(15_000);
      // A sink creates its table with the first rows, so until they land the read is lakehouse/not_synced.
      rows = (await surface.pithyGlobalBasinProbeSpans
        .query()
        .select(["service", (eb) => eb.fn.countAll<number>().as("calls")])
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .groupBy("service")
        .orderBy("service")
        .execute()
        .catch((error: unknown) => {
          if (error instanceof PithyError && error.payload.code === "lakehouse/not_synced") return [];
          throw error;
        })) as { service: string; calls: number }[];
    }
    expect(rows).toEqual([
      { service: "api", calls: 2 },
      { service: "jobs", calls: 1 },
    ]);

    // R2 Read is the narrowest storage level that works: the runtime set without it cannot read the table.
    const noStorage = (
      await mintProbeToken(
        "no-r2",
        LAKEHOUSE_RUNTIME_PERMISSIONS.filter((key) => !key.startsWith("r2:")),
      )
    ).value;
    const unread = createLakehouse({ ENVIRONMENT: "prod" }, telemetry, { lock: pinned, token: async () => noStorage });
    // The token is live, so the refusal below is its missing R2 level and not a token still propagating.
    const sent = await onceTokenPropagates(() =>
      unread.pithyGlobalBasinProbeSpans.insert([{ service: "api", durationMs: 1, occurredAt: now }]),
    );
    expect(sent.committed).toBe(1);
    const refused = await unread.pithyGlobalBasinProbeSpans
      .query()
      .select("service")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .execute()
      .then(
        () => undefined,
        (error: unknown) => error,
      );
    // Basin refusing the token, not a transient failure or a table not yet synced: the same query, the same table and
    // the runtime set with R2 Read succeeded above, so the token's missing R2 level is the only difference.
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.code).toBe("core/upstream_failed");
    const cause = (refused as PithyError).cause;
    expect(isBasinError(cause) ? cause.kind : cause).toBe("auth");
  });
});
