// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { createCatalogClient } from "../catalog/client";
import { BasinError } from "../error";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
import { basinIcebergCatalog, commitWithRetry, type IcebergCatalog, isCommitConflict } from "./commit";
import { stageRowDelete } from "./rowDelete";

const NS = "analytics";
const TABLE = "page_views__a1b2c3d4";
const AT = new Date("2026-11-02T12:00:00Z");
const row = (tenant: string, n: number) => ({ __ingest_ts: AT, tenant_id: tenant, n: BigInt(n) });

let basin: MemoryBasin;
let catalog: IcebergCatalog;
let slept: number[];
const sleep = async (ms: number) => {
  slept.push(ms);
};

const purge = (tenant: string, attempts?: number) =>
  commitWithRetry({
    catalog,
    namespace: NS,
    table: TABLE,
    ...(attempts === undefined ? {} : { attempts }),
    sleep,
    stage: async ({ metadata, storage }) => {
      const staged = await stageRowDelete({ metadata, storage, filter: { equals: { tenant_id: tenant } } });
      return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
    },
  });

const tenants = async () => (await basin.rows(NS, TABLE)).map((found) => `${found.tenant_id}${found.n}`).sort();

beforeEach(async () => {
  basin = memoryBasin();
  slept = [];
  catalog = basinIcebergCatalog(
    createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: basin.fetch }),
    basin.fetch,
  );
  basin.createTable(NS, TABLE, [
    { name: "tenant_id", type: "string", required: true },
    { name: "n", type: "long" },
  ]);
  await basin.append(NS, TABLE, [row("a", 1), row("b", 2), row("a", 3)]);
});

describe("commitWithRetry", () => {
  it("commits through Basin Catalog's REST endpoint, writing the files through R2", async () => {
    const committed = await purge("a");
    expect(committed).toEqual({ result: { deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1 }, attempts: 1 });
    expect(await tenants()).toEqual(["b2"]);
    expect(basin.requests.some((request) => request.method === "PUT" && request.url.endsWith(".parquet"))).toBe(true);
    expect(slept).toEqual([]);
  });

  it("asserts a sink's snapshot id past 2^53 exactly, so the commit lands", async () => {
    await basin.append(NS, TABLE, [row("a", 4)], { snapshotId: 2n ** 62n + 5n });
    expect(basin.metadata(NS, TABLE)["current-snapshot-id"]).toBe(2n ** 62n + 5n);
    expect((await purge("a")).attempts).toBe(1);
    expect(await tenants()).toEqual(["b2"]);
  });

  it("retries on the fresh snapshot when a sink's commit lands first, and removes the refused attempt's files", async () => {
    let raced = false;
    basin.beforeCommit = async () => {
      if (raced) return;
      raced = true;
      await basin.append(NS, TABLE, [row("a", 5), row("b", 6)]);
    };
    const committed = await purge("a");
    expect(committed.attempts).toBe(2);
    expect(basin.commits).toEqual({ applied: 1, refused: 1 });
    expect(await tenants()).toEqual(["b2", "b6"]);
    expect(slept).toEqual([250]);
    const firstCommit = basin.requests.findIndex((request) => request.method === "POST");
    const refusedWrites = basin.requests
      .slice(0, firstCommit)
      .filter((request) => request.method === "PUT")
      .map((request) => request.url.split("/").slice(3).join("/"));
    expect(refusedWrites.length).toBeGreaterThan(0);
    for (const path of refusedWrites) expect(basin.objects.has(path)).toBe(false);
  });

  it("gives up with a conflict BasinError after its set number of attempts, doubling the wait between them", async () => {
    let n = 100;
    basin.beforeCommit = async () => {
      n += 1;
      await basin.append(NS, TABLE, [row("b", n)]);
    };
    const error = await purge("a", 3).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect(error).toMatchObject({ kind: "conflict", status: 409 });
    expect((error as BasinError).message).toContain(`${NS}.${TABLE}`);
    expect(basin.commits).toEqual({ applied: 0, refused: 3 });
    expect(slept).toEqual([250, 500]);
    expect(await tenants()).toContain("a1");
  });

  it("stages nothing and commits nothing when there is nothing to delete", async () => {
    expect(await purge("nobody")).toEqual({ result: undefined, attempts: 1 });
    expect(basin.commits).toEqual({ applied: 0, refused: 0 });
  });

  it("throws any other failure at once, keeping the attempt's files since the commit may have landed", async () => {
    const refused = new BasinError("auth", "Commit failed: forbidden", { status: 403 });
    const failing: IcebergCatalog = { load: catalog.load, commit: async () => Promise.reject(refused) };
    const objects = basin.objects.size;
    await expect(
      commitWithRetry({
        catalog: failing,
        namespace: NS,
        table: TABLE,
        sleep,
        stage: async ({ metadata, storage }) => {
          const staged = await stageRowDelete({ metadata, storage, filter: { equals: { tenant_id: "a" } } });
          return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
        },
      }),
    ).rejects.toBe(refused);
    expect(basin.objects.size).toBeGreaterThan(objects);
    expect(slept).toEqual([]);
  });

  it("refuses a number of attempts below one", async () => {
    await expect(purge("a", 0)).rejects.toMatchObject({ kind: "refused" });
  });
});

describe("isCommitConflict", () => {
  it("is a BasinError with status 409, and nothing else", () => {
    expect(isCommitConflict(new BasinError("rejected", "x", { status: 409 }))).toBe(true);
    expect(isCommitConflict(new BasinError("rejected", "x", { status: 400 }))).toBe(false);
    expect(isCommitConflict(new Error("409"))).toBe(false);
  });
});
