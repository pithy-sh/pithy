// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { startLocalLakehouses } from "@pithy-sh/lakehouse/src/local/service";
import { afterEach, describe, expect, test } from "vitest";
import type { DevState } from "../dev/state";
import {
  clearLocalLakehouse,
  type LocalLakehouseDeps,
  liveLakehouse,
  localLakehousePath,
  withLocalLakehouse,
} from "./local";
import type { LakehouseModule } from "./project";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });

/** The workspace's own lakehouse modules, standing in for the project's install. */
async function workspaceLakehouse(): Promise<LakehouseModule> {
  const modules = await Promise.all([
    import("@pithy-sh/lakehouse/src/runtime/devOrigin"),
    import("@pithy-sh/lakehouse/src/local/client"),
    import("@pithy-sh/lakehouse/src/ops/run"),
  ]);
  return Object.assign({}, ...modules) as LakehouseModule;
}

const view = (sessionId: string) => ({
  tenantId: "acme",
  sessionId,
  page: "/",
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date(),
});

const dirs: string[] = [];
const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function project(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-local-lakehouse-"));
  dirs.push(dir);
  return dir;
}

function deps(state: DevState | null, alive = true): LocalLakehouseDeps {
  return {
    readState: async () => state,
    isAlive: () => alive,
    lakehouse: workspaceLakehouse,
    service: () => import("@pithy-sh/lakehouse/src/local/service"),
    requireDuckdb: async () => {},
  };
}

const session = (lakehouse?: string): DevState => ({
  pid: 4242,
  startedAt: "2026-12-02T00:00:00.000Z",
  childPids: [],
  workers: {},
  ...(lakehouse === undefined ? {} : { lakehouse }),
});

/** A `pithy dev` session's service over the project's store, as the supervisor runs it. */
async function devSession(dir: string) {
  const service = await startLocalLakehouses({ persistTo: join(dir, ".wrangler", "state") });
  closers.push(() => service.close());
  await service.sync([analytics]);
  return service;
}

describe("liveLakehouse", () => {
  test("answers the published var only for a live session that serves a lakehouse", async () => {
    const dir = await project();
    expect(await liveLakehouse(dir, deps(null))).toBeNull();
    expect(await liveLakehouse(dir, deps(session()))).toBeNull();
    expect(await liveLakehouse(dir, deps(session("http://pithy:t@127.0.0.1:1"), false))).toBeNull();
    expect(await liveLakehouse(dir, deps(session("http://pithy:t@127.0.0.1:1")))).toBe("http://pithy:t@127.0.0.1:1");
  });
});

describe("withLocalLakehouse", () => {
  test("with no session, opens the store itself, syncs, works and closes it", async () => {
    const dir = await project();
    const result = await withLocalLakehouse(
      dir,
      [analytics],
      async (client, module) => {
        const target = await client.target(analytics);
        await target.basin.insert("pageViews", [view("s1")]);
        return module.runDelete(
          target,
          analytics,
          { operation: "purge", table: "pageViews", tenant: "acme" },
          { dryRun: true },
        );
      },
      deps(null),
    );
    expect(result.deletedRows).toBe(1);
    expect(existsSync(join(localLakehousePath(dir), "lakehouse-analytics.duckdb"))).toBe(true);
    const again = await devSession(dir);
    expect(again.versions("analytics")?.tables.pageViews).toBeDefined();
  });

  test("with a live session, works through its service and never opens the files", async () => {
    const dir = await project();
    const service = await devSession(dir);
    const result = await withLocalLakehouse(
      dir,
      [analytics],
      async (client, module) => {
        const target = await client.target(analytics);
        await target.basin.insert("pageViews", [view("s1"), view("s2")]);
        return module.runDelete(
          target,
          analytics,
          { operation: "purge", table: "pageViews", tenant: "acme" },
          { dryRun: true },
        );
      },
      {
        ...deps(session(service.devVar)),
        requireDuckdb: async () => {
          throw new Error("opened the store beside a live session");
        },
      },
    );
    expect(result.deletedRows).toBe(2);
  });
});

describe("clearLocalLakehouse", () => {
  test("with no session, removes the directory", async () => {
    const dir = await project();
    const service = await devSession(dir);
    await service.close();
    expect(existsSync(localLakehousePath(dir))).toBe(true);
    expect(await clearLocalLakehouse(dir, deps(null))).toBe("removed");
    expect(existsSync(localLakehousePath(dir))).toBe(false);
  });

  test("with a live session, empties its tables through it and leaves it a store to read", async () => {
    const dir = await project();
    const service = await devSession(dir);
    const client = (await workspaceLakehouse()).localServiceClient({ origin: service.origin, token: service.token });
    await (await client.target(analytics)).basin.insert("pageViews", [view("s1")]);
    expect(await clearLocalLakehouse(dir, deps(session(service.devVar)))).toBe("reset");
    const module = await workspaceLakehouse();
    const purge = { operation: "purge", table: "pageViews", tenant: "acme" } as const;
    expect(
      (await module.runDelete(await client.target(analytics), analytics, purge, { dryRun: true })).deletedRows,
    ).toBe(0);
    expect(existsSync(join(localLakehousePath(dir), "lakehouse-analytics.duckdb"))).toBe(true);
  });
});
