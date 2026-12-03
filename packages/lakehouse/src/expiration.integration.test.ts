// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { sync as basinSync } from "@pithy-sh/basin/src/sync/sync";
import { defineTable, MINUTE } from "@pithy-sh/basin/src/table/define";
import { deleteLiveBucket } from "@pithy-sh/basin/src/testing/liveBucket";
import { CloudflareAccountTokensManager } from "@pithy-sh/cloudflare/src/tokens/accountTokensManager";
import type { PermissionKey } from "@pithy-sh/cloudflare/src/tokens/permissions";
import { permissionsForKeys } from "@pithy-sh/cloudflare/src/tokens/profiles";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineLakehouse } from "./define/lakehouse";
import { EMPTY_LOCKFILE, type Lockfile, lockEntry, withLockEntry } from "./lock/lockfile";
import { runDelete } from "./ops/run";
import { basinTarget } from "./ops/target";
import { type LakehouseSyncSeams, syncLakehouse, teardownLakehouse } from "./provision/sync";
import { createLakehouse } from "./runtime/createLakehouse";
import { LAKEHOUSE_RUNTIME_PERMISSIONS } from "./secret/registry";

/**
 * The live proof that an erase physically removes bytes: `pithy lakehouse sync` turns snapshot expiration on for the
 * catalog and the table, rows land, an erase removes every one of them, and the data files that held them are gone
 * from R2 once Basin's maintenance expires the snapshots that referenced them. The table expires snapshots after one
 * minute, so the wait is Basin's maintenance cadence, about an hour, and the suite allows ninety minutes.
 *
 * It runs only when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set, with the token the lakehouse live suite
 * needs. Every resource it makes is named `pithy-global-basin-probe-*` or `pithy_global_basin_probe_*`, the bucket
 * holds nothing but this suite's table, and everything is deleted at the end, incomplete multipart uploads and the
 * bucket last.
 */

const ACCOUNT = process.env.BASIN_LIVE_ACCOUNT_ID;
const TOKEN = process.env.BASIN_LIVE_TOKEN;
const live = ACCOUNT !== undefined && TOKEN !== undefined;

const run = randomBytes(3).toString("hex");
const BUCKET = `pithy-global-basin-probe-${run}`;
const NAMESPACE = `pithy_global_basin_probe_${run}`;
const PREFIX = `pithy_global_basin_probe_${run}`;
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;
const EXPIRY_WAIT = 90 * MINUTE;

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

/** Every Parquet data file in the bucket, which holds this suite's one table and nothing else. */
async function dataFiles(): Promise<Set<string>> {
  const keys = new Set<string>();
  let cursor: string | undefined;
  do {
    const query = `per_page=1000${cursor === undefined ? "" : `&cursor=${encodeURIComponent(cursor)}`}`;
    const listed = (await cloudflare("GET", `/r2/buckets/${BUCKET}/objects?${query}`)).json as {
      result?: { key: string }[];
      result_info?: { cursor?: string; is_truncated?: boolean };
    } | null;
    for (const object of listed?.result ?? []) if (object.key.endsWith(".parquet")) keys.add(object.key);
    cursor = listed?.result_info?.is_truncated === true ? listed.result_info.cursor : undefined;
  } while (cursor !== undefined);
  return keys;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const tokens = new CloudflareAccountTokensManager({ accountId: ACCOUNT as string, apiToken: TOKEN as string });
const mintedTokens = new Set<string>();

async function mintProbeToken(
  label: string,
  permissions: readonly PermissionKey[],
): Promise<{ id: string; value: string }> {
  const name = `pithy-global-basin-probe-${run}-${label}`;
  mintedTokens.add(name);
  const minted = await tokens.rollToken(name, permissionsForKeys([...permissions], ACCOUNT as string));
  return { id: minted.id, value: minted.value };
}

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

const Visit = z
  .object({
    visitorId: z.string().describe("Who visited."),
    occurredAt: z.date().describe("When."),
  })
  .describe("One visit.");
const visits = defineTable({
  name: "pithyGlobalBasinProbeVisits",
  namespace: NAMESPACE,
  schema: Visit,
  timeField: "occurredAt",
  maintenance: { snapshotExpiration: { maxSnapshotAge: "1m", minSnapshotsToKeep: 1 } },
});
const site = defineLakehouse({ name: "site", tables: [visits] });

const labels = new Map<string, string>();
function probeLabel(name: string): string {
  if (!labels.has(name)) labels.set(name, `writer-${labels.size}`);
  return labels.get(name) as string;
}
function probeTokenName(name: string): string {
  return `pithy-global-basin-probe-${run}-${probeLabel(name)}`;
}

describe.skipIf(!live)("live snapshot expiration", () => {
  const pipelines = createPipelinesClient({ accountId: ACCOUNT as string, token: TOKEN as string });
  const catalog = createCatalogClient({ accountId: ACCOUNT as string, bucket: BUCKET, token: TOKEN as string });
  const seams: LakehouseSyncSeams = {
    ensureBucket: async () => (await cloudflare("POST", "/r2/buckets", { name: BUCKET })).status === 200,
    catalog: () => catalog,
    pipelines,
    tokenId: async (name) => (await tokens.findTokenByName(probeTokenName(name)))?.id ?? null,
    mintToken: async (name, permissions) => mintProbeToken(probeLabel(name), permissions),
    deleteToken: async (name) => {
      await tokens.deleteTokensByName(probeTokenName(name));
    },
    sync: (options) => basinSync({ ...options, bucket: BUCKET, prefix: PREFIX }),
  };
  const sync = (lock: Lockfile) =>
    syncLakehouse({
      project: "pithy",
      env: "prod",
      accountId: ACCOUNT as string,
      token: TOKEN as string,
      definition: site,
      lock,
      seams,
    });
  let lock: Lockfile = EMPTY_LOCKFILE;

  afterAll(async () => {
    if (!live) return;
    await teardownLakehouse({ project: "pithy", env: "prod", lakehouse: "site", lock, seams }).catch(() => undefined);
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
    await deleteLiveBucket({ accountId: ACCOUNT as string, token: TOKEN as string, bucket: BUCKET });
    expect((await cloudflare("GET", `/r2/buckets/${BUCKET}`)).status).toBe(404);
  }, EXPIRY_WAIT);

  it(
    "an erased row's data file is gone from R2 once maintenance expires the snapshots that held it",
    async () => {
      const first = await sync(lock);
      lock = first.lock;
      expect(first.report.snapshotExpirationEnabled).toBe(true);
      expect((await catalog.get()).maintenance_config?.snapshot_expiration?.state).toBe("enabled");

      const entry = lockEntry(lock, "prod", "site");
      if (entry === undefined) throw new Error("sync wrote no lock entry");
      const pinned = withLockEntry(lock, "prod", "site", { ...entry, bucket: BUCKET });
      const runtime = (await mintProbeToken("runtime", LAKEHOUSE_RUNTIME_PERMISSIONS)).value;
      const surface = createLakehouse({ ENVIRONMENT: "prod" }, site, { lock: pinned, token: async () => runtime });
      const now = new Date();
      const written = await onceTokenPropagates(() =>
        surface.pithyGlobalBasinProbeVisits.insert([
          { visitorId: "erase-me", occurredAt: now },
          { visitorId: "erase-me", occurredAt: now },
        ]),
      );
      expect(written.committed).toBe(2);

      const from = new Date(now.getTime() - 10 * MINUTE);
      const to = new Date(now.getTime() + 10 * MINUTE);
      const count = async () =>
        (
          (await surface.pithyGlobalBasinProbeVisits
            .query()
            .select((eb) => eb.fn.countAll<number>().as("rows"))
            .where("occurredAt", ">=", from)
            .where("occurredAt", "<", to)
            .execute()
            .catch(() => [{ rows: 0 }])) as { rows: number }[]
        )[0]?.rows ?? 0;
      const landBy = Date.now() + 8 * MINUTE;
      while ((await count()) < 2 && Date.now() < landBy) await sleep(15_000);
      expect(await count()).toBe(2);

      const applied = await sync(lock);
      lock = applied.lock;
      expect(applied.report.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
      const newest = lockEntry(lock, "prod", "site")?.versions.tables.pithyGlobalBasinProbeVisits?.versions.at(-1);
      if (newest === undefined) throw new Error("no version");
      const tableMaintenance = await catalog.getTableMaintenance(NAMESPACE, newest.tableName);
      expect(tableMaintenance.snapshot_expiration).toMatchObject({
        state: "enabled",
        max_snapshot_age: "1m",
        min_snapshots_to_keep: 1,
      });

      const held = await dataFiles();
      expect(held.size).toBeGreaterThan(0);
      const synced = lockEntry(lock, "prod", "site");
      if (synced === undefined) throw new Error("no lock entry");
      const erased = await runDelete(
        basinTarget({ definition: site, entry: { ...synced, bucket: BUCKET }, token: TOKEN as string }),
        site,
        { operation: "erase", table: "pithyGlobalBasinProbeVisits", where: { visitorId: "erase-me" } },
        { dryRun: false },
      );
      expect(erased.deletedRows).toBe(2);
      expect(erased.snapshotExpiration).toEqual({ maxSnapshotAge: "1m", minSnapshotsToKeep: 1 });
      expect(erased.bytes).toMatch(/The bytes leave R2 within about 1 minute,/);
      expect(await count()).toBe(0);

      // Every file that held the erased rows is referenced only by snapshots older than the erase's.
      const goneBy = Date.now() + EXPIRY_WAIT - 10 * MINUTE;
      let left = [...held];
      while (left.length > 0 && Date.now() < goneBy) {
        await sleep(60_000);
        const present = await dataFiles();
        left = left.filter((key) => present.has(key));
      }
      expect(left).toEqual([]);
    },
    EXPIRY_WAIT,
  );
});
