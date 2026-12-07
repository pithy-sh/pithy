// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it } from "vitest";
import { createCatalogClient } from "../catalog/client";
import { BasinError } from "../error";
import type { Fetch } from "../rest/http";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
import { stageBackfill } from "./backfill";
import { basinIcebergCatalog, commitWithRetry, type IcebergCatalog, isCommitConflict } from "./commit";
import { stageRowDelete } from "./rowDelete";

const NS = "analytics";
const TABLE = "page_views__a1b2c3d4";
const AT = new Date("2026-11-02T12:00:00Z");
const DAY = new Date("2026-11-02T00:00:00Z");
const row = (tenant: string, n: number) => ({ __ingest_ts: AT, tenant_id: tenant, n: BigInt(n) });

let basin: MemoryBasin;
let catalog: IcebergCatalog;
let slept: number[];
const sleep = async (ms: number) => {
  slept.push(ms);
};

const purge = (tenant: string, attempts?: number, through: IcebergCatalog = catalog) =>
  commitWithRetry({
    catalog: through,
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

/**
 * What a fault does to one request: answer in Basin's place, send no answer, or let Basin apply it and then answer
 * 500, send no answer, or answer 200 with a body that cannot be read.
 */
type Fault = Response | "no answer" | "applied, then 500" | "applied, then no answer" | "applied, then unreadable";

/**
 * Basin Catalog and R2 in memory, through the real catalog client, with a fault for each request `fault` picks.
 * Every other request reaches Basin as it is.
 */
function faulty(fault: (method: string, url: string) => Fault | undefined): IcebergCatalog {
  const fetch: Fetch = async (url, init) => {
    const picked = fault(init?.method ?? "GET", url);
    if (picked === undefined) return basin.fetch(url, init);
    if (picked === "no answer") throw new TypeError("fetch failed");
    if (picked === "applied, then 500") {
      await basin.fetch(url, init);
      return new Response("<html>500 Internal Server Error</html>", { status: 500 });
    }
    if (picked === "applied, then no answer") {
      await basin.fetch(url, init);
      throw new TypeError("fetch failed");
    }
    if (picked === "applied, then unreadable") {
      await basin.fetch(url, init);
      const body = new ReadableStream({ start: (controller) => controller.error(new Error("connection reset")) });
      return new Response(body, { status: 200 });
    }
    return picked;
  };
  return basinIcebergCatalog(createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch }), fetch);
}

/** A fault for the first `times` requests that match, and none after. */
function first(times: number, matches: (method: string, url: string) => boolean, make: () => Fault) {
  let left = times;
  return (method: string, url: string): Fault | undefined => {
    if (left === 0 || !matches(method, url)) return undefined;
    left -= 1;
    return make();
  };
}

const isCommit = (method: string) => method === "POST";
const isConfig = (method: string, url: string) => method === "GET" && url.includes("/config?");
const isTableLoad = (method: string, url: string) => method === "GET" && url.includes("/tables/");
const isManifestRead = (method: string, url: string) => method === "GET" && url.endsWith(".avro");
const rateLimited = (retryAfter?: string) =>
  new Response(JSON.stringify({ error: { message: "Rate limit exceeded: too many commits to this table or view" } }), {
    status: 429,
    headers: retryAfter === undefined ? {} : { "retry-after": retryAfter },
  });
const failedEdge = () => new Response("<html>500 Internal Server Error</html>", { status: 500 });

describe("commitWithRetry when Basin rate-limits or fails", () => {
  it("retries a rate-limited commit on the fresh snapshot, waiting Retry-After, and removes the refused attempt's files", async () => {
    const committed = await purge("a", undefined, faulty(first(1, isCommit, () => rateLimited("1"))));
    expect(committed.attempts).toBe(2);
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(await tenants()).toEqual(["b2"]);
    expect(slept).toEqual([1000]);
    const loads = basin.requests.flatMap((request, at) => (isTableLoad(request.method, request.url) ? [at] : []));
    const refusedWrites = basin.requests
      .slice(loads[0], loads[1])
      .filter((request) => request.method === "PUT")
      .map((request) => request.url.split("/").slice(3).join("/"));
    expect(refusedWrites.length).toBeGreaterThan(0);
    for (const path of refusedWrites) expect(basin.objects.has(path)).toBe(false);
  });

  it("waits the doubling backoff when it is longer than Retry-After", async () => {
    const committed = await purge("a", undefined, faulty(first(2, isCommit, () => rateLimited("0"))));
    expect(committed.attempts).toBe(3);
    expect(slept).toEqual([250, 500]);
  });

  it("retries an edge failure while staging, loading the table and reading its manifests afresh", async () => {
    const committed = await purge("a", undefined, faulty(first(1, isTableLoad, failedEdge)));
    expect(committed.attempts).toBe(2);
    const read = await purge("b", undefined, faulty(first(1, isManifestRead, failedEdge)));
    expect(read.attempts).toBe(2);
    expect(await tenants()).toEqual([]);
    expect(slept).toEqual([250, 250]);
  });

  it("retries a rate limit while staging, waiting Retry-After", async () => {
    const committed = await purge("a", undefined, faulty(first(1, isManifestRead, () => rateLimited("2"))));
    expect(committed.attempts).toBe(2);
    expect(slept).toEqual([2000]);
  });

  it("retries an edge failure of the commit on the fresh snapshot, when that commit did not land", async () => {
    const committed = await purge("a", undefined, faulty(first(1, isCommit, failedEdge)));
    expect(committed).toEqual({ result: { deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1 }, attempts: 2 });
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(await tenants()).toEqual(["b2"]);
  });

  it("sends no second commit when the first landed and Basin answered 500, so an append lands once", async () => {
    const appended = await commitWithRetry({
      catalog: faulty(first(1, isCommit, () => "applied, then 500")),
      namespace: NS,
      table: TABLE,
      sleep,
      stage: async ({ metadata, storage }) => {
        const staged = await stageBackfill({
          metadata,
          storage,
          scope: { timeColumn: "__ingest_ts", from: DAY, to: new Date(DAY.getTime() + 86_400_000), key: undefined },
          records: [row("c", 7)],
        });
        return staged === undefined ? undefined : { staged: staged.staged, result: staged.counts };
      },
    });
    expect(appended).toEqual({
      result: { replacedRows: 0, writtenRows: 1, deletedFiles: 0, rewrittenFiles: 0 },
      attempts: 1,
    });
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(await tenants()).toEqual(["a1", "a3", "b2", "c7"]);
    expect(slept).toEqual([250]);
  });

  it("finds a commit that landed late, after its 500, once a later attempt is refused for it", async () => {
    let held: { url: string; init: RequestInit | undefined } | undefined;
    let posts = 0;
    const fetch: Fetch = async (url, init) => {
      if (init?.method !== "POST") return basin.fetch(url, init);
      posts += 1;
      if (posts === 1) {
        held = { url, init };
        return failedEdge();
      }
      if (held !== undefined) {
        await basin.fetch(held.url, held.init);
        held = undefined;
      }
      return basin.fetch(url, init);
    };
    const late = basinIcebergCatalog(
      createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch }),
      fetch,
    );
    const committed = await purge("a", undefined, late);
    expect(committed).toEqual({ result: { deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1 }, attempts: 1 });
    expect(posts).toBe(2);
    expect(basin.commits).toEqual({ applied: 1, refused: 1 });
    expect(await tenants()).toEqual(["b2"]);
    expect(slept).toEqual([250, 500]);
  });

  it("keeps the kind after its last attempt, naming the attempts, and keeps what Basin said", async () => {
    const error = await purge(
      "a",
      3,
      faulty(() => rateLimited("0")),
    ).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect(error).toMatchObject({ kind: "rate_limited", status: 429, retryAfterMs: 0, retryable: true });
    expect((error as BasinError).message).toContain(`${NS}.${TABLE}`);
    expect((error as BasinError).message).toContain("3 attempts");
    expect((error as BasinError).message).toContain("Rate limit exceeded");
    expect(slept).toEqual([250, 500]);
    const edge = await purge(
      "a",
      2,
      faulty((method, url) => (isTableLoad(method, url) ? failedEdge() : undefined)),
    ).catch((thrown: unknown) => thrown);
    expect(edge).toMatchObject({ kind: "edge", status: 500, retryable: true });
    expect((edge as BasinError).message).toContain("2 attempts");
  });

  it("looks once more after its last attempt, so a commit that landed on it is returned, not thrown", async () => {
    let posts = 0;
    const lastLands = faulty((method) => {
      if (!isCommit(method)) return undefined;
      posts += 1;
      return posts < 5 ? rateLimited("0") : "applied, then 500";
    });
    const committed = await purge("a", undefined, lastLands);
    expect(committed).toEqual({ result: { deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1 }, attempts: 5 });
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(await tenants()).toEqual(["b2"]);
    expect(slept).toEqual([250, 500, 1000, 2000, 4000]);
  });

  it("says a commit may have landed when no load after its 500 could look for it", async () => {
    let loads = 0;
    let posts = 0;
    const unseen = faulty((method, url) => {
      if (isTableLoad(method, url)) {
        loads += 1;
        return loads > 1 ? failedEdge() : undefined;
      }
      if (!isCommit(method)) return undefined;
      posts += 1;
      return posts === 1 ? "applied, then 500" : undefined;
    });
    const error = await purge("a", undefined, unseen).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ kind: "edge", status: 500, retryable: true, mayHaveLanded: true });
    expect((error as BasinError).message).toContain("may have landed");
    expect(posts).toBe(1);
    expect(loads).toBe(6);
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
  });

  it("sends the catalog config again when its first GET failed, so a retry can load the table", async () => {
    const committed = await purge("a", undefined, faulty(first(1, isConfig, failedEdge)));
    expect(committed.attempts).toBe(2);
    expect(await tenants()).toEqual(["b2"]);
    expect(slept).toEqual([250]);
  });

  it("says a commit may have landed when it moved under every later attempt and no load after its 500 could look", async () => {
    let loads = 0;
    let n = 100;
    basin.beforeCommit = async () => {
      n += 1;
      await basin.append(NS, TABLE, [row("b", n)]);
    };
    const moving = faulty((method, url) => {
      if (isTableLoad(method, url)) {
        loads += 1;
        return loads > 5 ? failedEdge() : undefined;
      }
      return isCommit(method) && loads === 1 ? failedEdge() : undefined;
    });
    const error = await purge("a", undefined, moving).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect(error).toMatchObject({ kind: "conflict", status: 409, mayHaveLanded: true });
    expect((error as BasinError).message).toContain("may have landed");
    expect(loads).toBe(6);
    expect(basin.commits).toEqual({ applied: 0, refused: 4 });
  });

  it("says a commit may have landed when a load after its 500 got no answer", async () => {
    let loads = 0;
    const unseen = faulty((method, url) => {
      if (isTableLoad(method, url)) {
        loads += 1;
        return loads > 1 ? "no answer" : undefined;
      }
      return isCommit(method) ? "applied, then 500" : undefined;
    });
    const error = await purge("a", undefined, unseen).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ kind: "network", mayHaveLanded: true });
    expect((error as BasinError).message).toContain("may have landed");
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
  });

  it("says nothing landed when no commit was sent", async () => {
    const error = await purge(
      "a",
      2,
      faulty((method, url) => (isTableLoad(method, url) ? failedEdge() : undefined)),
    ).catch((thrown: unknown) => thrown);
    expect(error).toMatchObject({ kind: "edge", mayHaveLanded: false });
    expect((error as BasinError).message).not.toContain("may have landed");
    expect(slept).toEqual([250]);
  });

  it.each([
    ["rejected", 400],
    ["auth", 403],
    ["not_found", 404],
  ])("throws a %s failure on the first attempt", async (kind, status) => {
    const answer = () => new Response(JSON.stringify({ error: { message: "no" } }), { status });
    await expect(purge("a", undefined, faulty(first(1, isCommit, answer)))).rejects.toMatchObject({ kind, status });
    expect(basin.commits).toEqual({ applied: 0, refused: 0 });
    expect(slept).toEqual([]);
  });

  it("throws a refused stage on the first attempt", async () => {
    const refusal = new BasinError("refused", "no");
    await expect(
      commitWithRetry({ catalog, namespace: NS, table: TABLE, sleep, stage: async () => Promise.reject(refusal) }),
    ).rejects.toBe(refusal);
    expect(slept).toEqual([]);
  });
});

describe("commitWithRetry when a commit gets no answer", () => {
  it("looks at the table and throws the failure when the commit did not land, keeping its files", async () => {
    const objects = basin.objects.size;
    const error = await purge("a", undefined, faulty(first(1, isCommit, () => "no answer"))).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toMatchObject({ kind: "network", mayHaveLanded: false });
    expect((error as BasinError).message).not.toContain("may have landed");
    expect(basin.commits).toEqual({ applied: 0, refused: 0 });
    expect(basin.requests.filter((request) => isTableLoad(request.method, request.url))).toHaveLength(2);
    expect(basin.objects.size).toBeGreaterThan(objects);
    expect(slept).toEqual([250]);
  });

  it.each([
    ["no answer", "applied, then no answer"],
    ["a 200 whose body could not be read", "applied, then unreadable"],
  ] as const)("returns a commit that landed with %s, sending it once", async (_, fault) => {
    const committed = await purge("a", undefined, faulty(first(1, isCommit, () => fault)));
    expect(committed).toEqual({ result: { deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1 }, attempts: 1 });
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(await tenants()).toEqual(["b2"]);
  });

  it("says a commit with no answer may have landed when no load after it could look", async () => {
    let loads = 0;
    const unseen = faulty((method, url) => {
      if (isTableLoad(method, url)) {
        loads += 1;
        return loads > 1 ? failedEdge() : undefined;
      }
      return isCommit(method) ? "applied, then no answer" : undefined;
    });
    const error = await purge("a", undefined, unseen).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(BasinError);
    expect(error).toMatchObject({ kind: "network", mayHaveLanded: true });
    expect((error as BasinError).message).toContain(`${NS}.${TABLE}`);
    expect((error as BasinError).message).toContain("may have landed");
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
  });

  it("throws a network failure while staging at once, as it is", async () => {
    const error = await purge("a", undefined, faulty(first(1, isManifestRead, () => "no answer"))).catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toMatchObject({ kind: "network", mayHaveLanded: false });
    expect(basin.requests.filter((request) => isTableLoad(request.method, request.url))).toHaveLength(1);
    expect(slept).toEqual([]);
  });
});

describe("isCommitConflict", () => {
  it("is a BasinError with status 409, and nothing else", () => {
    expect(isCommitConflict(new BasinError("rejected", "x", { status: 409 }))).toBe(true);
    expect(isCommitConflict(new BasinError("rejected", "x", { status: 400 }))).toBe(false);
    expect(isCommitConflict(new Error("409"))).toBe(false);
  });
});
