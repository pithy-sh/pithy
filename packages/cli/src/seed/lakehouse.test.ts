// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { manifest, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { memoryBasin } from "@pithy-sh/basin/src/testing/memoryBasin";
import { ACCOUNT, BUCKET, ingestCommitted } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { startLocalLakehouses } from "@pithy-sh/lakehouse/src/local/service";
import { EMPTY_LOCKFILE, withLockEntry } from "@pithy-sh/lakehouse/src/lock/lockfile";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { DevState } from "../dev/state";
import type { LocalLakehouseDeps } from "../lakehouse/local";
import type { LakehouseModule } from "../lakehouse/project";
import { lakehouseSeeder } from "./lakehouse";

vi.mock("../project/kitResolve", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/kitResolve")>()),
  kitImport: async (_dir: string, specifier: string) => import(/* @vite-ignore */ specifier),
}));

afterEach(() => vi.unstubAllGlobals());

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const lock = withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_staging_analytics",
  versions: manifest,
});
const row = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/",
  pageType: "home",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date(),
};
const account = { kind: "explicit", accountId: ACCOUNT, apiToken: "ci-token" } as never;

/** The payload a run refused with. A run that succeeds fails the test. */
async function refusal(work: Promise<unknown>): Promise<PithyError["payload"]> {
  try {
    await work;
  } catch (error) {
    return (error as PithyError).payload;
  }
  throw new Error("expected the run to be refused");
}

describe("lakehouseSeeder", () => {
  test("writes a group through the Worker's lakehouse() with the account's token", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      seen.push(`${url} ${new Headers(init.headers).get("authorization")}`);
      return Response.json(ingestCommitted(1));
    });
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "ci-token");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", ACCOUNT);
    const seed = lakehouseSeeder({ projectDir: "/project", env: "staging", account: null });
    const result = await seed([lakehouse({ lakehouses: [analytics], lock })], {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [row],
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 1, backfilled: 0 });
    expect(seen).toEqual(["https://page_views__11111111-stream-id.ingest.cloudflare.com Bearer ci-token"]);
    vi.unstubAllEnvs();
  });

  test("a stream that refuses the credential in CI names ci-system's rotate, never a sign-in or the runtime token", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ success: false, errors: [{ code: 10000, message: "Authentication error" }] }, { status: 403 }),
    );
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "ci-token");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", ACCOUNT);
    const group = { lakehouse: "analytics", table: "pageViews", rows: [row] };
    const capabilities = [lakehouse({ lakehouses: [analytics], lock })];
    const failure = async () =>
      refusal(lakehouseSeeder({ projectDir: "/project", env: "staging", account: null })(capabilities, group));
    vi.stubEnv("CI", "");
    expect((await failure()).action).toContain("cloudflare connect");
    vi.stubEnv("CI", "true");
    const inCi = await failure();
    expect(inCi.code).toBe("core/upstream_failed");
    expect(inCi.action).toContain("ci-system");
    expect(inCi.action).not.toContain("cloudflare connect");
    expect(inCi.action).not.toContain("token rotate runtime");
    vi.unstubAllEnvs();
  });

  test("backfills a row older than maxLateness into its own day through Basin Catalog, with the account's token", async () => {
    const basin = memoryBasin();
    basin.createTable("analytics", "page_views__11111111", [
      { name: "occurred_at", type: "timestamp", required: true },
      { name: "page", type: "string", required: true },
      { name: "page_type", type: "string", required: true },
      { name: "referrer_host", type: "string", required: false },
      { name: "session_id", type: "string", required: true },
      { name: "tenant_id", type: "string", required: true },
      { name: "utm_source", type: "string", required: false },
    ]);
    vi.stubGlobal("fetch", basin.fetch);
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "ci-token");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", ACCOUNT);
    const seed = lakehouseSeeder({ projectDir: "/project", env: "staging", account: null });
    const past = new Date(Date.now() - 3 * 86_400_000);
    const result = await seed([lakehouse({ lakehouses: [analytics], lock })], {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [{ ...row, occurredAt: past }],
    });
    vi.unstubAllEnvs();
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 1, backfilled: 1 });
    const stored = await basin.rows("analytics", "page_views__11111111");
    expect(stored.map((one) => (one.__ingest_ts as Date).toISOString())).toEqual([past.toISOString()]);
    expect(
      basin.requests
        .filter((request) => request.url.startsWith("https://catalog.cloudflarestorage.com/"))
        .every((request) => request.headers.authorization === "Bearer ci-token"),
    ).toBe(true);
  });

  test("an environment with nothing synced is skipped, and asks for no credential", async () => {
    const seed = lakehouseSeeder({ projectDir: "/project", env: "prod", account });
    const result = await seed([lakehouse({ lakehouses: [analytics], lock })], {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [row],
    });
    expect(result.skipped).toBe("not_synced");
  });

  test("a Worker composing no lakehouse is refused", async () => {
    const seed = lakehouseSeeder({ projectDir: "/project", env: "staging", account });
    await expect(seed([], { lakehouse: "analytics", table: "pageViews", rows: [] })).rejects.toBeInstanceOf(PithyError);
  });
});

describe("lakehouseSeeder in dev", () => {
  const dirs: string[] = [];
  afterEach(async () => {
    for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
  });

  async function project(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "pithy-seed-lakehouse-"));
    dirs.push(dir);
    return dir;
  }

  const module = async () =>
    Object.assign(
      {},
      await import("@pithy-sh/lakehouse/src/runtime/devOrigin"),
      await import("@pithy-sh/lakehouse/src/local/client"),
      await import("@pithy-sh/lakehouse/src/capability"),
    ) as unknown as LakehouseModule;

  function deps(state: DevState | null, opened: string[]): LocalLakehouseDeps {
    return {
      readState: async () => state,
      isAlive: () => true,
      lakehouse: module,
      requireDuckdb: async () => {},
      service: async () => {
        opened.push("store");
        return import("@pithy-sh/lakehouse/src/local/service");
      },
    };
  }

  /** The rows the project's local store holds for site-1, read through a fresh store over the same files. */
  async function rowsIn(dir: string): Promise<number> {
    const service = await startLocalLakehouses({ persistTo: join(dir, ".wrangler", "state") });
    try {
      await service.sync([analytics]);
      const { localServiceClient } = await import("@pithy-sh/lakehouse/src/local/client");
      const target = await localServiceClient({ origin: service.origin, token: service.token }).target(analytics);
      const { countingDeleter } = await import("@pithy-sh/lakehouse/src/ops/countingDeleter");
      const table = target.versions.tables.pageViews?.versions.at(-1)?.tableName as string;
      return (await countingDeleter(target.sql).deleteRows("analytics", table, { equals: { tenant_id: "site-1" } }))
        .deletedRows;
    } finally {
      await service.close();
    }
  }

  test("with no pithy dev running, opens the store itself, syncs, writes and closes it", async () => {
    const dir = await project();
    const opened: string[] = [];
    const seed = lakehouseSeeder({ projectDir: dir, env: "dev", account: null, local: deps(null, opened) });
    const result = await seed([lakehouse({ lakehouses: [analytics] })], {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [row, { ...row, sessionId: "s2" }],
    });
    await seed.close?.();
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2, backfilled: 0 });
    expect(opened).toEqual(["store"]);
    expect(existsSync(join(dir, ".wrangler", "state", "v3", "basin", "lakehouse-analytics.duckdb"))).toBe(true);
    expect(existsSync(join(dir, "lakehouse.lock.json"))).toBe(false);
    expect(await rowsIn(dir)).toBe(2);
  });

  test("backfills a row older than maxLateness into the local store, and appends it again on a rerun into a table with no key", async () => {
    const dir = await project();
    const old = { ...row, sessionId: "old", occurredAt: new Date(Date.now() - 3 * 24 * 3_600_000) };
    const run = async () => {
      const seed = lakehouseSeeder({ projectDir: dir, env: "dev", account: null, local: deps(null, []) });
      try {
        return await seed([lakehouse({ lakehouses: [analytics] })], {
          lakehouse: "analytics",
          table: "pageViews",
          rows: [old, row],
        });
      } finally {
        await seed.close?.();
      }
    };
    expect(await run()).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2, backfilled: 1 });
    expect(await run()).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2, backfilled: 1 });
    expect(await rowsIn(dir)).toBe(4);
  });

  test("with pithy dev running, posts the rows to its emulator and never opens the store", async () => {
    const dir = await project();
    const session = await startLocalLakehouses({ persistTo: join(dir, ".wrangler", "state") });
    try {
      await session.sync([analytics]);
      const opened: string[] = [];
      const live: DevState = {
        pid: 1,
        startedAt: "2026-12-02T00:00:00.000Z",
        childPids: [],
        workers: {},
        lakehouse: session.devVar,
      };
      const seed = lakehouseSeeder({ projectDir: dir, env: "dev", account: null, local: deps(live, opened) });
      const result = await seed([lakehouse({ lakehouses: [analytics] })], {
        lakehouse: "analytics",
        table: "pageViews",
        rows: [row],
      });
      await seed.close?.();
      expect(result.written).toBe(1);
      expect(opened).toEqual([]);
      const { localServiceClient } = await import("@pithy-sh/lakehouse/src/local/client");
      const target = await localServiceClient({ origin: session.origin, token: session.token }).target(analytics);
      const { countingDeleter } = await import("@pithy-sh/lakehouse/src/ops/countingDeleter");
      const table = target.versions.tables.pageViews?.versions.at(-1)?.tableName as string;
      expect(
        (await countingDeleter(target.sql).deleteRows("analytics", table, { equals: { tenant_id: "site-1" } }))
          .deletedRows,
      ).toBe(1);
    } finally {
      await session.close();
    }
  });
});
