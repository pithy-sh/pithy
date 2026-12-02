// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { type FakeAccount, fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import type { CommandDef } from "citty";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import type { ResolvedWorker } from "../project/workerScope";
import { readWranglerConfig } from "../project/wrangler";
import { expectConforms } from "../test-utils/payloadContract";
import command, { applyStreamBindings, composedLakehouses } from "./lakehouse";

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
    if (!specifier.endsWith("/provision/clients")) return module;
    return {
      basinClients: () => ({
        pipelines: createPipelinesClient({ accountId: ACCOUNT, token: "operator", fetch: state.account?.fetch }),
        catalog: () =>
          createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: state.account?.fetch }),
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
  const entry = (command.subCommands as Record<string, CommandDef>)[name];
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
    expect(payload.lakehouses[0]?.actions).toHaveLength(4);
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
    expect([...state.tokens.values()]).toEqual([["Workers R2 Data Catalog Write", "Workers R2 Storage Write"]]);

    const lockBytes = await readFile(join(dir, "lakehouse.lock.json"), "utf8");
    const calls = state.calls.length;
    const second = await run("sync", { env: "prod", json: true, "keep-superseded": false }, dir);
    expect((JSON.parse(second.stdout) as typeof payload).lakehouses[0]?.actions).toEqual([]);
    expect(await readFile(join(dir, "lakehouse.lock.json"), "utf8")).toBe(lockBytes);
    expect(state.calls).toHaveLength(calls);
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
