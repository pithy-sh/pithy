// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { createCutoverProbe } from "@pithy-sh/basin/src/sync/cutover";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { dailyPageRollup, manifest, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { type FakeAccount, fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { type FakeFetch, fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { LOCAL_BYTES } from "@pithy-sh/lakehouse/src/define/expiration";
import { defineLakehouse, type LakehouseDefinition } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { startLocalLakehouses } from "@pithy-sh/lakehouse/src/local/service";
import { EMPTY_LOCKFILE, renderLockfile, withLockEntry } from "@pithy-sh/lakehouse/src/lock/lockfile";
import { systemScheduleId } from "@pithy-sh/lakehouse/src/schedules/system";
import { ROLLUP_JOB, rollupLakehouse } from "@pithy-sh/lakehouse/src/testing/systemJobs";
import type { CommandDef } from "citty";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { assertLakehousesDeployable, composedLakehouses } from "../lakehouse/project";
import type { ResolvedWorker } from "../project/workerScope";
import { readWranglerConfig } from "../project/wrangler";
import { expectConforms } from "../test-utils/payloadContract";
import command, { applyStreamBindings, deleteSummary, syncSummary } from "./lakehouse";

const Span = z
  .object({
    service: z.string().describe("The service."),
    occurredAt: z.date().describe("When it started."),
  })
  .describe("One span.");
const spans = defineTable({ name: "spans", namespace: "telemetry", schema: Span, timeField: "occurredAt" });
const telemetry = defineLakehouse({ name: "telemetry", tables: [spans] });

const state = vi.hoisted(() => ({
  workers: [] as unknown[],
  account: undefined as FakeAccount | undefined,
  buckets: new Set<string>(),
  tokens: new Map<string, string[]>(),
  calls: [] as string[],
  sql: undefined as FakeFetch | undefined,
}));

// The local lakehouse runs on the workspace's own DuckDB; a temporary project has none installed.
vi.mock("../lakehouse/duckdb", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lakehouse/duckdb")>()),
  requireDuckdb: async () => {},
}));

vi.mock("../cloudflare/commandCredentials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../cloudflare/commandCredentials")>()),
  commandCredentials: () => ({ accountId: ACCOUNT, apiToken: "operator" }),
}));

vi.mock("../cloudflare/clients", () => ({
  cloudflareClients: async () => ({
    r2Provisioner: () => ({
      findBucketByName: async (name: string) => (state.buckets.has(name) ? { name } : null),
      createBucket: async (name: string) => {
        state.calls.push(`create bucket ${name}`);
        state.buckets.add(name);
        return { name };
      },
    }),
    accountTokens: () => ({
      findTokenByName: async (name: string) => (state.tokens.has(name) ? { id: "t", name } : null),
      rollToken: async (name: string, permissions: { permissionGroupNames: string[] }[]) => {
        state.calls.push(`mint ${name}`);
        state.tokens.set(
          name,
          permissions.flatMap((permission) => permission.permissionGroupNames),
        );
        return { id: "t", value: `value-of-${name}`, name };
      },
      deleteTokensByName: async (name: string) => {
        state.calls.push(`delete token ${name}`);
        return 1;
      },
    }),
  }),
}));

vi.mock("../project/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/config")>()),
  loadProject: async () => ({ name: "shop" }),
  projectCloudflareAccount: async () => null,
}));

vi.mock("../project/workerScope", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/workerScope")>()),
  resolveWorkers: async () => state.workers,
}));

// The package as installed, with its Basin clients pointed at the fake account rather than the network.
vi.mock("../project/kitResolve", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/kitResolve")>()),
  kitImport: async (_dir: string, specifier: string) => {
    const module = (await import(/* @vite-ignore */ specifier)) as Record<string, unknown>;
    if (specifier.endsWith("/ops/target")) {
      const real = module as typeof import("@pithy-sh/lakehouse/src/ops/target");
      return {
        basinTarget: (options: Parameters<typeof real.basinTarget>[0]) =>
          real.basinTarget({ ...options, fetch: state.sql?.fetch }),
      };
    }
    if (!specifier.endsWith("/provision/clients")) return module;
    return {
      basinClients: () => ({
        pipelines: createPipelinesClient({ accountId: ACCOUNT, token: "operator", fetch: state.account?.fetch }),
        catalog: () =>
          createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: state.account?.fetch }),
        cutover: () =>
          createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: state.account?.fetch }),
      }),
    };
  },
}));

function worker(name: string, dir: string, capabilities: unknown[]): ResolvedWorker {
  return { name, dir, config: {}, capabilities, target: {} } as unknown as ResolvedWorker;
}

async function fixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-lakehouse-"));
  await writeFile(
    join(dir, "wrangler.jsonc"),
    JSON.stringify({
      name: "api",
      pipelines: [{ binding: "OTHER", stream: "keep-me" }],
      env: { staging: {}, prod: {} },
    }),
  );
  return dir;
}

async function run(name: string, args: Record<string, unknown>, cwd: string) {
  const entry = name
    .split(" ")
    .reduce<CommandDef | undefined>(
      (at, part) => (at?.subCommands as Record<string, CommandDef> | undefined)?.[part],
      command as CommandDef,
    );
  const out: string[] = [];
  const err: string[] = [];
  let exitCode: number | undefined;
  const spies = [
    vi.spyOn(process, "cwd").mockReturnValue(cwd),
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => {
      out.push(String(chunk));
      return true;
    }),
    vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
      err.push(String(chunk));
      return true;
    }),
    vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
      exitCode = code;
      throw new Error("exited");
    }) as never),
  ];
  try {
    await entry?.run?.({ args, rawArgs: [] } as never);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "exited") throw error;
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
  return { stdout: out.join(""), stderr: err.join(""), exitCode };
}

beforeEach(() => {
  state.account = fakeAccount();
  state.buckets.clear();
  state.tokens.clear();
  state.calls.length = 0;
  state.sql = undefined;
});

describe("composedLakehouses", () => {
  test("joins one lakehouse across the Workers that compose it", () => {
    const found = composedLakehouses([
      worker("api", "/a", [lakehouse({ lakehouses: [telemetry] })]),
      worker("jobs", "/b", [lakehouse({ lakehouses: [telemetry] })]),
      worker("web", "/c", []),
    ]);
    expect([...found.keys()]).toEqual(["telemetry"]);
    expect(found.get("telemetry")?.workers.map((one) => one.name)).toEqual(["api", "jobs"]);
  });

  test("refuses one lakehouse two Workers declare with different tables", () => {
    const other = defineLakehouse({
      name: "telemetry",
      tables: [defineTable({ name: "logs", namespace: "telemetry", schema: Span, timeField: "occurredAt" })],
    });
    expect(() =>
      composedLakehouses([
        worker("api", "/a", [lakehouse({ lakehouses: [telemetry] })]),
        worker("jobs", "/b", [lakehouse({ lakehouses: [other] })]),
      ]),
    ).toThrow(/different tables/);
  });

  test("carries the jobs a lakehouse() declared, and refuses two Workers declaring different jobs", () => {
    const jobs = { "close-spans": { tables: ["spans"], tenants: "all" as const } };
    const found = composedLakehouses([
      worker("api", "/a", [lakehouse({ lakehouses: [telemetry], systemJobs: jobs })]),
      worker("jobs", "/b", [lakehouse({ lakehouses: [telemetry], systemJobs: jobs })]),
    ]);
    expect(found.get("telemetry")?.definition.systemJobs).toEqual({
      "close-spans": { tables: ["spans"], tenants: "all" },
    });
    expect(() =>
      composedLakehouses([
        worker("api", "/a", [lakehouse({ lakehouses: [telemetry], systemJobs: jobs })]),
        worker("jobs", "/b", [lakehouse({ lakehouses: [telemetry] })]),
      ]),
    ).toThrow(/different system jobs/);
  });

  test("refuses two Workers that tick one lakehouse with different schedules declared in code, and joins ones that agree", () => {
    const systemJobs = { [ROLLUP_JOB]: { tables: ["pageViews"], tenants: "all" as const } };
    const queries = { lakehouse: "analytics", authorPower: "analytics:author" };
    const daily = {
      "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily" as const, at: "02:15" } },
    };
    const ticking = (schedules?: typeof daily) =>
      lakehouse({
        lakehouses: [rollupLakehouse],
        queries,
        systemJobs,
        ...(schedules === undefined ? {} : { schedules }),
      });
    expect(
      composedLakehouses([worker("api", "/a", [ticking(daily)]), worker("jobs", "/b", [ticking(daily)])])
        .get("analytics")
        ?.workers.map((one) => one.name),
    ).toEqual(["api", "jobs"]);
    expect(() =>
      composedLakehouses([worker("api", "/a", [ticking(daily)]), worker("jobs", "/b", [ticking()])]),
    ).toThrow(/api and jobs run the analytics lakehouse's schedules with different lakehouse\(\{ schedules \}\)/);
    const later = {
      "daily-pages-all": { materialization: "allTenantsPages", cadence: { every: "daily" as const, at: "03:00" } },
    };
    expect(() =>
      composedLakehouses([worker("api", "/a", [ticking(daily)]), worker("jobs", "/b", [ticking(later)])]),
    ).toThrow(/different lakehouse\(\{ schedules \}\)/);
    expect(() =>
      composedLakehouses([
        worker("api", "/a", [ticking(daily)]),
        worker("web", "/b", [lakehouse({ lakehouses: [rollupLakehouse], systemJobs })]),
      ]),
    ).not.toThrow();
  });

  test("deploy refuses two Workers that tick one lakehouse with different schedules declared in code", async () => {
    const systemJobs = { [ROLLUP_JOB]: { tables: ["pageViews"], tenants: "all" as const } };
    const queries = { lakehouse: "analytics", authorPower: "analytics:author" };
    const ticking = (at?: string) =>
      lakehouse({
        lakehouses: [rollupLakehouse],
        queries,
        systemJobs,
        schedules: {
          "daily-pages": {
            materialization: "allTenantsPages",
            cadence: at === undefined ? { every: "daily" as const } : { every: "daily" as const, at },
          },
        },
      });
    await expect(
      assertLakehousesDeployable("/project", "staging", async () => [
        worker("api", "/a", [ticking()]),
        worker("jobs", "/b", [ticking("06:00")]),
      ]),
    ).rejects.toThrow(
      /api and jobs run the analytics lakehouse's schedules with different lakehouse\(\{ schedules \}\)/,
    );
    await expect(
      assertLakehousesDeployable("/project", "staging", async () => [
        worker("api", "/a", [ticking("06:00")]),
        worker("jobs", "/b", [ticking("06:00")]),
      ]),
    ).resolves.toBeUndefined();
  });

  test("deploys two Workers on one database that tick different lakehouses under one schedule name, since each lakehouse's schedule is its own row", async () => {
    const systemJobs = { [ROLLUP_JOB]: { tables: ["pageViews"], tenants: "all" as const } };
    const other = { ...rollupLakehouse, name: "other" };
    const ticking = (definition: LakehouseDefinition, at: string) =>
      lakehouse({
        lakehouses: [definition],
        queries: { lakehouse: definition.name, authorPower: `${definition.name}:author` },
        systemJobs,
        schedules: { "daily-pages": { materialization: "allTenantsPages", cadence: { every: "daily" as const, at } } },
      });
    const api = ticking(rollupLakehouse, "02:15");
    const jobs = ticking(other, "06:00");
    await expect(
      assertLakehousesDeployable("/project", "staging", async () => [
        worker("api", "/a", [api]),
        worker("jobs", "/b", [jobs]),
      ]),
    ).resolves.toBeUndefined();
    const ids = await Promise.all(
      [api, jobs].flatMap((capability) =>
        (capability.lakehouseSchedules?.systemSchedules ?? []).map((schedule) =>
          systemScheduleId(schedule.lakehouse, schedule.name),
        ),
      ),
    );
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("applyStreamBindings", () => {
  const table = { table: "spans", binding: "LAKEHOUSE_TELEMETRY_SPANS", stream: "s2", tableName: "spans__b" };

  test("points the binding at the newest stream, keeps every other entry, and reports no change on a rerun", () => {
    const config = {
      pipelines: [
        { binding: "OTHER", stream: "keep" },
        { binding: "LAKEHOUSE_TELEMETRY_SPANS", stream: "s1" },
      ],
      env: { prod: {} as Record<string, unknown> },
    };
    expect(applyStreamBindings(config, "dev", [table])).toBe(true);
    expect(config.pipelines).toEqual([
      { binding: "OTHER", stream: "keep" },
      { binding: "LAKEHOUSE_TELEMETRY_SPANS", stream: "s2" },
    ]);
    expect(applyStreamBindings(config, "dev", [table])).toBe(false);
    expect(applyStreamBindings(config, "prod", [table])).toBe(true);
    expect(config.env.prod.pipelines).toEqual([{ binding: "LAKEHOUSE_TELEMETRY_SPANS", stream: "s2" }]);
  });
});

describe("pithy lakehouse sync", () => {
  test("non-interactively with --json: builds the table, writes the lockfile and the binding, then a rerun does nothing", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [telemetry] })])];

    const first = await run("sync", { env: "prod", json: true, "keep-superseded": false }, dir);
    expect(first.exitCode).toBeUndefined();
    await expectConforms("lakehouse sync", first.stdout);
    const payload = JSON.parse(first.stdout) as {
      command: string;
      lakehouses: {
        lakehouse: string;
        bucket: string;
        actions: unknown[];
        tables: { binding: string; stream: string }[];
      }[];
    };
    expect(payload.command).toBe("lakehouse sync");
    expect(payload.lakehouses[0]).toMatchObject({ lakehouse: "telemetry", bucket: "shop-prod-lakehouse-telemetry" });
    expect(payload.lakehouses[0]?.actions).toHaveLength(6);
    expect(payload.lakehouses[0]).toMatchObject({ snapshotExpirationEnabled: true });
    const stream = payload.lakehouses[0]?.tables[0]?.stream;

    const lock = JSON.parse(await readFile(join(dir, "lakehouse.lock.json"), "utf8")) as {
      environments: Record<string, Record<string, { bucket: string }>>;
    };
    expect(lock.environments.prod?.telemetry?.bucket).toBe("shop-prod-lakehouse-telemetry");
    const config = (await readWranglerConfig(dir)) as {
      pipelines: unknown[];
      env: Record<string, { pipelines?: unknown[] }>;
    };
    expect(config.env.prod?.pipelines).toEqual([{ binding: "LAKEHOUSE_TELEMETRY_SPANS", stream }]);
    expect(config.pipelines).toEqual([{ binding: "OTHER", stream: "keep-me" }]);
    expect([...state.tokens.values()]).toEqual([
      ["Workers R2 Data Catalog Write", "Workers R2 Storage Write"],
      ["Workers R2 Data Catalog Write", "Workers R2 Storage Write"],
    ]);

    const lockBytes = await readFile(join(dir, "lakehouse.lock.json"), "utf8");
    const calls = state.calls.length;
    const second = await run("sync", { env: "prod", json: true, "keep-superseded": false }, dir);
    expect((JSON.parse(second.stdout) as typeof payload).lakehouses[0]).toMatchObject({
      snapshotExpirationEnabled: false,
      actions: [{ action: "maintenance-waits-for-table" }],
    });
    expect(await readFile(join(dir, "lakehouse.lock.json"), "utf8")).toBe(lockBytes);
    expect(state.calls).toHaveLength(calls);
  });

  test("writes a stable-stream table's binding once: a later version leaves wrangler.jsonc unchanged", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [telemetry] })])];
    const first = await run("sync", { env: "prod", json: true, "keep-superseded": false }, dir);
    expect(first.exitCode).toBeUndefined();
    const wrangler = await readFile(join(dir, "wrangler.jsonc"), "utf8");
    state.account?.land();

    const wider = defineLakehouse({
      name: "telemetry",
      tables: [
        defineTable({
          name: "spans",
          namespace: "telemetry",
          schema: Span.extend({ route: z.string().nullable().describe("The route.") }),
          timeField: "occurredAt",
        }),
      ],
    });
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [wider] })])];
    const second = await run("sync", { env: "prod", json: true, "keep-superseded": false }, dir);
    expect(second.exitCode).toBeUndefined();
    const actions = (JSON.parse(second.stdout) as { lakehouses: { actions: { action: string }[] }[] }).lakehouses[0]
      ?.actions;
    expect(actions?.map((action) => action.action)).toContain("mint-version");
    expect(await readFile(join(dir, "wrangler.jsonc"), "utf8")).toBe(wrangler);
  });

  test("a project composing no lakehouse is refused with the add command named", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [])];
    const refused = await run("sync", { env: "prod", json: true }, dir);
    expect(refused.exitCode).toBe(3);
    expect(refused.stderr).toContain("add lakehouse");
  });
});

describe("pithy lakehouse teardown", () => {
  test("refuses a non-dev environment without the phrase, and removes the write path with it", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [telemetry] })])];
    await run("sync", { env: "prod", json: true }, dir);

    const refused = await run("teardown", { env: "prod", json: true }, dir);
    expect(refused.exitCode).toBe(5);

    const done = await run(
      "teardown",
      { env: "prod", json: true, "confirm-reset": "yes, i really want to reset prod" },
      dir,
    );
    expect(done.exitCode).toBeUndefined();
    await expectConforms("lakehouse teardown", done.stdout);
    expect((JSON.parse(done.stdout) as { lakehouses: { deleted: string[] }[] }).lakehouses[0]?.deleted).toHaveLength(3);
    const config = (await readWranglerConfig(dir)) as { env: Record<string, { pipelines?: unknown[] }> };
    expect(config.env.prod?.pipelines).toEqual([]);
    expect(JSON.parse(await readFile(join(dir, "lakehouse.lock.json"), "utf8"))).toEqual({
      environments: {},
      format: 1,
    });
  });
});

const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily],
  materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
});

/** Today's UTC day and the next: rows ingested now land in today's ingest day, which a window on today reads. */
const NOV_1 = new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000);
const NOV_2 = new Date(NOV_1.getTime() + 86_400_000);

const view = (tenantId: string, sessionId: string) => ({
  tenantId,
  sessionId,
  page: "/",
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date(),
});

/** A project composing `analytics`, with three page views in its local store and no `pithy dev` running. */
async function localProject(): Promise<string> {
  const dir = await fixture();
  state.workers = [worker("api", dir, [lakehouse({ lakehouses: [analytics] })])];
  const service = await startLocalLakehouses({ persistTo: join(dir, ".wrangler", "state") });
  try {
    await service.sync([analytics]);
    const { localServiceClient } = await import("@pithy-sh/lakehouse/src/local/client");
    const target = await localServiceClient({ origin: service.origin, token: service.token }).target(analytics);
    await target.basin.insert("pageViews", [view("acme", "s1"), view("acme", "s2"), view("other", "s3")]);
  } finally {
    await service.close();
  }
  return dir;
}

describe("pithy lakehouse sync --env dev", () => {
  test("syncs the local tables into the project's store, and writes no lockfile and no binding", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [telemetry] })])];
    const wrangler = await readFile(join(dir, "wrangler.jsonc"), "utf8");

    const first = await run("sync", { env: "dev", json: true }, dir);
    expect(first.exitCode).toBeUndefined();
    await expectConforms("lakehouse sync", first.stdout);
    const payload = JSON.parse(first.stdout) as {
      lockfile: string | null;
      lakehouses: unknown[];
      local: { lakehouse: string; bucket: string; tables: { table: string; minted: boolean }[] }[];
    };
    expect(payload.lockfile).toBeNull();
    expect(payload.lakehouses).toEqual([]);
    expect(payload.local).toEqual([
      {
        lakehouse: "telemetry",
        bucket: "lakehouse-telemetry",
        tables: [expect.objectContaining({ table: "spans", minted: true })],
      },
    ]);
    expect(existsSync(join(dir, ".wrangler", "state", "v3", "basin", "lakehouse-telemetry.duckdb"))).toBe(true);
    expect(existsSync(join(dir, "lakehouse.lock.json"))).toBe(false);
    expect(await readFile(join(dir, "wrangler.jsonc"), "utf8")).toBe(wrangler);
    expect(state.calls).toEqual([]);

    const second = await run("sync", { env: "dev", json: true }, dir);
    expect((JSON.parse(second.stdout) as typeof payload).local[0]?.tables[0]?.minted).toBe(false);
    expect(existsSync(join(dir, "lakehouse.lock.json"))).toBe(false);
  });
});

describe("pithy lakehouse backfill --env dev", () => {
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

  test("writes each row into its own day of the local store with no credential, a past-window read finds it, and a rerun replaces it", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [growth] })])];
    const day = (back: number) => new Date(NOV_1.getTime() - back * 86_400_000);
    const rows = [
      { eventId: "e1", plan: "pro", occurredAt: new Date(day(5).getTime() + 9 * 3_600_000).toISOString() },
      { eventId: "e2", plan: "team", occurredAt: new Date(day(3).getTime() + 9 * 3_600_000).toISOString() },
    ];
    await writeFile(join(dir, "rows.ndjson"), `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
    const args = { table: "signups", file: "rows.ndjson", env: "dev", append: false, "dry-run": false, json: true };

    const first = await run("backfill", args, dir);
    expect(first.stderr).toBe("");
    expect(first.exitCode).toBeUndefined();
    await expectConforms("lakehouse backfill", first.stdout);
    expect(JSON.parse(first.stdout)).toMatchObject({
      env: "dev",
      lakehouse: "growth",
      bucket: "lakehouse-growth",
      rowsWritten: 2,
      rowsReplaced: 0,
      days: [{ day: day(5).toISOString().slice(0, 10) }, { day: day(3).toISOString().slice(0, 10) }],
    });
    expect(state.calls).toEqual([]);
    expect(existsSync(join(dir, "lakehouse.lock.json"))).toBe(false);

    const again = await run("backfill", args, dir);
    expect(JSON.parse(again.stdout)).toMatchObject({ rowsWritten: 2, rowsReplaced: 2 });

    const service = await startLocalLakehouses({ persistTo: join(dir, ".wrangler", "state") });
    try {
      await service.sync([growth]);
      const { localServiceClient } = await import("@pithy-sh/lakehouse/src/local/client");
      const target = await localServiceClient({ origin: service.origin, token: service.token }).target(growth);
      const found = await target.basin.db
        .selectFrom("signups")
        .select("eventId")
        .where("occurredAt", ">=", day(5))
        .where("occurredAt", "<", day(4))
        .execute();
      expect(found).toEqual([{ eventId: "e1" }]);
    } finally {
      await service.close();
    }
  });
});

describe("pithy lakehouse materialize", () => {
  test("runs a declared materialization against the local store, non-interactively with --json", async () => {
    const dir = await localProject();
    const params = JSON.stringify({ tenantId: "acme", from: NOV_1.toISOString(), to: NOV_2.toISOString() });
    const ran = await run("materialize", { name: "dailyPageRollup", params, env: "dev", json: true }, dir);
    expect(ran.exitCode).toBeUndefined();
    await expectConforms("lakehouse materialize", ran.stdout);
    expect(JSON.parse(ran.stdout)).toMatchObject({
      command: "lakehouse materialize",
      env: "dev",
      lakehouse: "analytics",
      materialization: "dailyPageRollup",
      into: "pageViewsDaily",
      rowsWritten: 1,
      rowsReplaced: 0,
    });
    const again = await run("materialize", { name: "dailyPageRollup", params, env: "dev", json: true }, dir);
    expect(JSON.parse(again.stdout)).toMatchObject({ rowsWritten: 1, rowsReplaced: 1 });
  });

  test("refuses parameters its Zod object refuses before any query, against Basin too", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [analytics] })])];
    await writeFile(
      join(dir, "lakehouse.lock.json"),
      renderLockfile(
        withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
          accountId: ACCOUNT,
          bucket: BUCKET,
          prefix: "shop_staging_analytics",
          versions: manifest,
        }),
      ),
    );
    state.sql = fakeFetch();
    const refused = await run(
      "materialize",
      { name: "dailyPageRollup", params: '{"tenantId":""}', env: "staging", json: true },
      dir,
    );
    expect(refused.exitCode).toBe(2);
    expect(refused.stderr).toContain("validation/invalid_input");
    expect(state.sql.requests).toEqual([]);

    const notJson = await run("materialize", { name: "dailyPageRollup", params: "{", env: "staging", json: true }, dir);
    expect(notJson.exitCode).toBe(2);
    expect(state.sql.requests).toEqual([]);
  });

  test("refuses an environment the lakehouse was never synced in, naming the sync", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [analytics] })])];
    const refused = await run(
      "materialize",
      {
        name: "dailyPageRollup",
        params: JSON.stringify({ tenantId: "a", from: NOV_1, to: NOV_2 }),
        env: "prod",
        json: true,
      },
      dir,
    );
    expect(refused.exitCode).toBe(3);
    expect(refused.stderr).toContain("lakehouse sync --env prod");
  });
});

describe("syncSummary", () => {
  const report = {
    lakehouse: "telemetry",
    bucket: "shop-prod-lakehouse-telemetry",
    snapshotExpirationEnabled: false,
    actions: [] as { action: string }[],
  };

  test("counts what changed, not a table waiting for its first rows", () => {
    expect(syncSummary({ ...report, actions: [{ action: "maintenance-waits-for-table" }] })).toEqual([
      "telemetry: shop-prod-lakehouse-telemetry, unchanged.",
    ]);
    expect(syncSummary({ ...report, actions: [{ action: "set-maintenance" }] })).toEqual([
      "telemetry: shop-prod-lakehouse-telemetry, 1 change(s).",
    ]);
  });

  test("says when this run turned snapshot expiration on", () => {
    expect(syncSummary({ ...report, snapshotExpirationEnabled: true })).toEqual([
      "telemetry: shop-prod-lakehouse-telemetry, unchanged.",
      "  Snapshot expiration on. Erased rows leave R2 after each table's age, once Basin's maintenance runs, unless the table keeps every snapshot.",
    ]);
  });
});

describe("deleteSummary", () => {
  const result = {
    lakehouse: "analytics",
    table: "pageViews",
    deletedRows: 2,
    versions: [{ tableName: "page_views__0000aaaa", deletedRows: 2 }],
    bytes: "The bytes stay in R2: the table keeps every snapshot, and the older ones still hold them.",
  };

  test("a real delete on Basin says where the bytes go, even when they stay", () => {
    expect(deleteSummary(result, { dryRun: false, local: false })).toEqual([
      "analytics.pageViews: 2 row(s) deleted.",
      "  page_views__0000aaaa: 2.",
      "Reads stop returning them now. The bytes stay in R2: the table keeps every snapshot, and the older ones still hold them.",
    ]);
  });

  test("a dry run and a local delete leave R2 out", () => {
    expect(deleteSummary(result, { dryRun: true, local: false })).toEqual([
      "analytics.pageViews: 2 row(s) would delete.",
      "  page_views__0000aaaa: 2.",
    ]);
    expect(deleteSummary(result, { dryRun: false, local: true })).toHaveLength(2);
  });
});

describe("pithy lakehouse delete", () => {
  test("without --confirm-delete exits 5 and deletes nothing, --dry-run counts, and a confirmed run deletes", async () => {
    const dir = await localProject();
    const purge = { operation: "purge", table: "pageViews", tenant: "acme", env: "dev", json: true };

    const refused = await run("delete", purge, dir);
    expect(refused.exitCode).toBe(5);
    expect(refused.stderr).toContain("--confirm-delete");

    const planned = await run("delete", { ...purge, "dry-run": true }, dir);
    expect(planned.exitCode).toBeUndefined();
    await expectConforms("lakehouse delete", planned.stdout);
    const plan = JSON.parse(planned.stdout) as {
      dryRun: boolean;
      deletedRows: number;
      versions: { deletedRows: number }[];
      plan: { data: unknown[]; notes: string[] };
    };
    expect(plan).toMatchObject({ dryRun: true, deletedRows: 2 });
    expect(plan.versions.map((version) => version.deletedRows)).toEqual([2]);
    expect(plan.plan.data).toEqual([]);
    expect(plan.plan.notes).toHaveLength(1);

    const replanned = await run("delete", { ...purge, "dry-run": true }, dir);
    expect(JSON.parse(replanned.stdout)).toMatchObject({ deletedRows: 2 });

    const done = await run("delete", { ...purge, "confirm-delete": true }, dir);
    expect(done.exitCode).toBeUndefined();
    expect(JSON.parse(done.stdout)).toMatchObject({ dryRun: false, deletedRows: 2 });
    expect(JSON.parse(done.stdout)).not.toHaveProperty("plan");
    const after = await run("delete", { ...purge, "dry-run": true }, dir);
    expect(JSON.parse(after.stdout)).toMatchObject({ deletedRows: 0 });
  });

  test("expire and erase run locally and answer in the same shape", async () => {
    const dir = await localProject();
    const expired = await run(
      "delete",
      { operation: "expire", table: "pageViews", before: "2999-01-01", env: "dev", json: true, "dry-run": true },
      dir,
    );
    await expectConforms("lakehouse delete", expired.stdout);
    expect(JSON.parse(expired.stdout)).toMatchObject({ deletedRows: 3 });

    const erased = await run(
      "delete",
      {
        operation: "erase",
        table: "pageViews",
        where: '{"sessionId":"s3"}',
        env: "dev",
        json: true,
        "confirm-delete": true,
      },
      dir,
    );
    await expectConforms("lakehouse delete", erased.stdout);
    expect(JSON.parse(erased.stdout)).toMatchObject({
      deletedRows: 1,
      dryRun: false,
      bytes: LOCAL_BYTES,
    });
    expect(JSON.parse(erased.stdout)).not.toHaveProperty("snapshotExpiration");

    const bad = await run(
      "delete",
      { operation: "erase", table: "pageViews", where: "[]", env: "dev", json: true, "confirm-delete": true },
      dir,
    );
    expect(bad.exitCode).toBe(2);

    const missing = await run("delete", { operation: "expire", table: "pageViews", env: "dev", json: true }, dir);
    expect(missing.exitCode).toBe(2);
    expect(missing.stderr).toContain("--before");
    const unknown = await run("delete", { operation: "truncate", table: "pageViews", env: "dev", json: true }, dir);
    expect(unknown.exitCode).toBe(2);
  });

  test("a dry run against Basin counts through Basin SQL with the CLI's credential, and commits nothing", async () => {
    const dir = await fixture();
    state.workers = [worker("api", dir, [lakehouse({ lakehouses: [analytics] })])];
    await writeFile(
      join(dir, "lakehouse.lock.json"),
      renderLockfile(
        withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
          accountId: ACCOUNT,
          bucket: BUCKET,
          prefix: "shop_staging_analytics",
          versions: manifest,
        }),
      ),
    );
    state.sql = fakeFetch({
      method: "POST",
      url: `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`,
      reply: {
        json: {
          result: {
            request_id: "r",
            schema: [{ name: "matched", descriptor: { type: { name: "int64" }, nullable: false } }],
            rows: [{ matched: 5 }],
            metrics: { r2_requests_count: 0, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
          },
          success: true,
          errors: [],
          messages: [],
        },
      },
    });
    const planned = await run(
      "delete",
      { operation: "purge", table: "pageViews", tenant: "site-1", env: "staging", json: true, "dry-run": true },
      dir,
    );
    expect(planned.exitCode).toBeUndefined();
    expect(JSON.parse(planned.stdout)).toMatchObject({ dryRun: true, deletedRows: 5 });
    expect(state.sql.requests.every((request) => request.headers.authorization === "Bearer operator")).toBe(true);
    expect(state.sql.requests.every((request) => request.method === "POST")).toBe(true);
  });
});
