// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { type MemoryBasin, memoryBasin } from "@pithy-sh/basin/src/testing/memoryBasin";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse, type LakehouseDefinition } from "@pithy-sh/lakehouse/src/define/lakehouse";
import type { CommandDef } from "citty";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import command from "../commands/lakehouse";
import type { ResolvedWorker } from "../project/workerScope";
import { expectConforms } from "../test-utils/payloadContract";
import { backfillPlan, lakehouseHolding, parseNdjson, renderBackfill } from "./backfill";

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
const TABLE = "signups__5160a001";

const state = vi.hoisted(() => ({
  workers: [] as unknown[],
  basin: undefined as MemoryBasin | undefined,
  credentials: true,
}));

vi.mock("../cloudflare/commandCredentials", async (importOriginal) => {
  const real = await importOriginal<typeof import("../cloudflare/commandCredentials")>();
  return {
    ...real,
    commandCredentials: () => {
      if (!state.credentials) throw real.credentialsMissing();
      return { accountId: ACCOUNT, apiToken: "ci-system-token" };
    },
  };
});

vi.mock("../project/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/config")>()),
  loadProject: async () => ({ name: "shop" }),
  projectCloudflareAccount: async () => null,
}));

vi.mock("../project/workerScope", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/workerScope")>()),
  resolveWorkers: async () => state.workers,
}));

// The package as installed, with Basin Catalog and R2 answered in memory rather than over the network.
vi.mock("../project/kitResolve", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/kitResolve")>()),
  kitImport: async (_dir: string, specifier: string) => {
    const module = (await import(/* @vite-ignore */ specifier)) as Record<string, unknown>;
    if (!specifier.endsWith("/provision/backfill")) return module;
    const real = module as typeof import("@pithy-sh/lakehouse/src/provision/backfill");
    return {
      backfillLakehouseTable: (options: Parameters<typeof real.backfillLakehouseTable>[0]) =>
        real.backfillLakehouseTable({
          ...options,
          fetch: state.basin?.fetch,
          now: () => new Date("2026-12-02T12:00:00Z"),
        }),
    };
  },
}));

function worker(dir: string): ResolvedWorker {
  return {
    name: "api",
    dir,
    config: {},
    capabilities: [lakehouse({ lakehouses: [growth] })],
    target: {},
  } as unknown as ResolvedWorker;
}

const ROWS = [
  { eventId: "e1", plan: "pro", occurredAt: "2026-11-01T09:00:00.000Z" },
  { eventId: "e2", plan: "team", occurredAt: "2026-11-03T09:00:00.000Z" },
  { eventId: "e3", plan: "pro", occurredAt: "2026-11-03T10:00:00.000Z" },
];

async function fixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-backfill-"));
  await writeFile(join(dir, "rows.ndjson"), `${ROWS.map((row) => JSON.stringify(row)).join("\n")}\n`);
  const version = {
    schemaHash: "5160a001".padEnd(64, "0"),
    tableName: TABLE,
    fields: [...signups.fields],
    streamName: "s",
    streamId: "s-id",
    endpoint: "https://s-id.ingest.cloudflare.com",
    sinkId: "k",
    pipelineId: "p",
    createdAt: "2026-12-01T00:00:00.000Z",
  };
  await writeFile(
    join(dir, "lakehouse.lock.json"),
    JSON.stringify({
      format: 1,
      environments: {
        prod: {
          growth: {
            accountId: ACCOUNT,
            bucket: BUCKET,
            prefix: "shop_prod_growth",
            versions: { format: 1, tables: { signups: { namespace: "growth", versions: [version] } } },
          },
        },
      },
    }),
  );
  return dir;
}

async function run(args: Record<string, unknown>, cwd: string) {
  const entry = (command.subCommands as Record<string, CommandDef>).backfill;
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

const base = { table: "signups", file: "rows.ndjson", env: "prod", append: false, "dry-run": false };

beforeEach(() => {
  state.credentials = true;
  state.basin = memoryBasin();
  state.basin.createTable("growth", TABLE, [
    { name: "event_id", type: "string", required: true },
    { name: "occurred_at", type: "timestamp", required: true },
    { name: "plan", type: "string", required: true },
  ]);
});

describe("backfillPlan", () => {
  test("lists each day as rows written into the newest version, and notes what a dry run cannot count", () => {
    const plan = backfillPlan({
      lakehouse: "growth",
      bucket: BUCKET,
      table: "signups",
      version: TABLE,
      dryRun: true,
      rowsWritten: 0,
      rowsReplaced: 0,
      rowsSuperseded: 0,
      olderRowsReplaced: 0,
      duplicates: 0,
      days: [
        {
          day: "2026-11-01",
          rows: 4,
          replacedRows: 0,
          supersededRows: 0,
          attempts: 0,
          olderRows: 0,
          olderVersions: [],
        },
      ],
    });
    expect(plan).toMatchObject({ files: [], resources: [], migrations: [], secrets: [] });
    expect(plan.data).toEqual([{ store: "lakehouse", target: `${TABLE}, 2026-11-01`, count: 4, action: "write" }]);
    expect(plan.notes).toHaveLength(1);
  });

  test("notes each older version's day a run would clear, and the rows that would go", () => {
    const plan = backfillPlan({
      lakehouse: "growth",
      bucket: BUCKET,
      table: "signups",
      version: TABLE,
      dryRun: true,
      rowsWritten: 0,
      rowsReplaced: 0,
      rowsSuperseded: 0,
      olderRowsReplaced: 2,
      duplicates: 0,
      days: [
        {
          day: "2026-11-01",
          rows: 4,
          replacedRows: 0,
          supersededRows: 0,
          attempts: 0,
          olderRows: 2,
          olderVersions: [{ tableName: "signups__5160a000", rows: 2, attempts: 0 }],
        },
      ],
    });
    expect(plan.notes.slice(1)).toEqual([
      "signups__5160a000, 2026-11-01: 2 row(s) under a written key would go, so every read sees one copy.",
    ]);
  });
});

describe("lakehouseHolding", () => {
  const other = defineLakehouse({ name: "other", tables: [signups] });
  const composed = (...definitions: LakehouseDefinition[]) =>
    new Map(definitions.map((definition) => [definition.name, { definition }])) as unknown as Parameters<
      typeof lakehouseHolding
    >[0];

  test("narrows to the named lakehouse when two declare the table", () => {
    expect(lakehouseHolding(composed(growth, other), "signups", "other")).toBe(other);
    expect(lakehouseHolding(composed(growth, other), "signups", "growth")).toBe(growth);
  });

  test("refuses two lakehouses declaring the table when none is named, and a name that declares none", () => {
    expect(() => lakehouseHolding(composed(growth, other), "signups", undefined)).toThrow(
      /growth and other both declare a table signups/,
    );
    expect(() => lakehouseHolding(composed(growth), "signups", "other")).toThrow(
      /No lakehouse named other declares a table signups/,
    );
  });
});

describe("renderBackfill", () => {
  const report = {
    lakehouse: "growth",
    bucket: BUCKET,
    table: "signups",
    version: TABLE,
    dryRun: false,
    rowsWritten: 3,
    rowsReplaced: 2,
    rowsSuperseded: 1,
    olderRowsReplaced: 1,
    duplicates: 2,
    days: [
      { day: "2026-11-01", rows: 1, replacedRows: 0, supersededRows: 0, attempts: 1, olderRows: 0, olderVersions: [] },
      {
        day: "2026-11-03",
        rows: 2,
        replacedRows: 2,
        supersededRows: 1,
        attempts: 1,
        olderRows: 1,
        olderVersions: [{ tableName: "signups__5160a000", rows: 1, attempts: 1 }],
      },
    ],
  };

  test("names what each day replaced, kept out and replaced in older versions, the repeated keys, and ends a real run with Done.", () => {
    expect(renderBackfill(report)).toBe(
      [
        `growth.signups → ${TABLE}: 3 row(s) over 2 day(s).`,
        "  2026-11-01  1 row(s).",
        "  2026-11-03  2 row(s), 2 replaced, 1 kept out by a newer copy, 1 replaced in older versions.",
        "2 repeated key(s) kept once.",
        "Done.",
        "",
      ].join("\n"),
    );
  });

  test("on a dry run names the older versions' rows a run would replace", () => {
    expect(renderBackfill({ ...report, dryRun: true })).toContain(", 1 to replace in older versions.");
  });

  test("leaves out the replaced and repeated-key notes when there are none", () => {
    const text = renderBackfill({ ...report, duplicates: 0, days: [{ ...report.days[0], rows: 3 }] } as typeof report);
    expect(text).not.toContain("replaced");
    expect(text).not.toContain("repeated");
    expect(text.endsWith("Done.\n")).toBe(true);
  });
});

describe("parseNdjson", () => {
  test("reads one object per line, skips blank lines, and refuses a line that is not JSON by its number", () => {
    expect(parseNdjson('{"a":1}\r\n\n{"a":2}\n', "rows.ndjson")).toEqual([{ a: 1 }, { a: 2 }]);
    expect(() => parseNdjson('{"a":1}\nnope\n', "rows.ndjson")).toThrow(/Line 2 of rows\.ndjson is not JSON/);
  });
});

describe("pithy lakehouse backfill", () => {
  test("with --json, commits each day through Basin Catalog with the CLI's own credential, ci-system in CI", async () => {
    const dir = await fixture();
    state.workers = [worker(dir)];
    const done = await run({ ...base, json: true }, dir);
    expect(done.exitCode).toBeUndefined();
    await expectConforms("lakehouse backfill", done.stdout);
    expect(JSON.parse(done.stdout)).toMatchObject({
      command: "lakehouse backfill",
      env: "prod",
      lakehouse: "growth",
      bucket: BUCKET,
      table: "signups",
      version: TABLE,
      dryRun: false,
      rowsWritten: 3,
      rowsSuperseded: 0,
      days: [
        { day: "2026-11-01", rows: 1, replacedRows: 0, supersededRows: 0, attempts: 1 },
        { day: "2026-11-03", rows: 2, replacedRows: 0, supersededRows: 0, attempts: 1 },
      ],
    });
    const catalogCalls = (state.basin?.requests ?? []).filter((request) =>
      request.url.startsWith("https://catalog.cloudflarestorage.com/"),
    );
    expect(catalogCalls.length).toBeGreaterThan(0);
    expect(catalogCalls.every((request) => request.headers.authorization === "Bearer ci-system-token")).toBe(true);
    expect(await state.basin?.rows("growth", TABLE)).toHaveLength(3);

    const again = await run({ ...base, json: true }, dir);
    expect(JSON.parse(again.stdout)).toMatchObject({ rowsWritten: 3, rowsReplaced: 3 });
    expect(await state.basin?.rows("growth", TABLE)).toHaveLength(3);
  });

  test("--dry-run reports rows per day and the version, and writes nothing", async () => {
    const dir = await fixture();
    state.workers = [worker(dir)];
    const json = await run({ ...base, "dry-run": true, json: true }, dir);
    await expectConforms("lakehouse backfill", json.stdout);
    expect(JSON.parse(json.stdout)).toMatchObject({
      dryRun: true,
      version: TABLE,
      rowsWritten: 0,
      days: [
        { day: "2026-11-01", rows: 1 },
        { day: "2026-11-03", rows: 2 },
      ],
    });
    expect(JSON.parse(json.stdout).plan.data).toEqual([
      { store: "lakehouse", target: `${TABLE}, 2026-11-01`, count: 1, action: "write" },
      { store: "lakehouse", target: `${TABLE}, 2026-11-03`, count: 2, action: "write" },
    ]);
    const human = await run({ ...base, "dry-run": true, json: false }, dir);
    expect(human.stdout).toContain(`growth.signups → ${TABLE}: 3 row(s) over 2 day(s).`);
    expect(human.stdout).toContain("  2026-11-03  2 row(s).");
    expect(human.stdout).toContain("Dry run. Nothing written.\n");
    expect(state.basin?.requests).toEqual([]);
  });

  test("--dry-run makes the refusal the real run makes when no Cloudflare credential is found", async () => {
    const dir = await fixture();
    state.workers = [worker(dir)];
    state.credentials = false;
    const dry = await run({ ...base, "dry-run": true, json: true }, dir);
    expect(dry.exitCode).toBe(3);
    expect(dry.stdout).toBe("");
    const real = await run({ ...base, json: true }, dir);
    expect(real.exitCode).toBe(3);
    expect(state.basin?.requests).toEqual([]);
  });

  test("refuses a table no lakehouse declares, a file that is not there, and a row the table refuses", async () => {
    const dir = await fixture();
    state.workers = [worker(dir)];
    const missing = await run({ ...base, table: "nope", json: true }, dir);
    expect(missing.exitCode).toBe(2);
    expect(missing.stderr).toContain("No lakehouse declares a table nope");
    const unread = await run({ ...base, file: "none.ndjson", json: true }, dir);
    expect(unread.exitCode).toBe(2);
    await writeFile(
      join(dir, "bad.ndjson"),
      `${JSON.stringify({ eventId: "e1", plan: 3, occurredAt: "2026-11-01T09:00:00Z" })}\n`,
    );
    const bad = await run({ ...base, file: "bad.ndjson", json: true }, dir);
    expect(bad.exitCode).toBe(2);
    expect(bad.stderr).toContain("invalid_row");
    expect(state.basin?.requests).toEqual([]);
  });
});
