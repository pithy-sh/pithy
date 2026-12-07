// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type { CatalogClientOptions } from "../catalog/client";
import { BasinError } from "../error";
import { createSnapshotReader } from "../health/catalog";
import { type HealthState, type SnapshotReader, type TableHealth, tableHealth } from "../health/health";
import { type SyncAction, type SyncOptions, type SyncResult, sync } from "../sync/sync";
import type { Table } from "../table/define";
import { formatDuration } from "../table/duration";
import { EMPTY_MANIFEST, parseManifest } from "../versions/manifest";

/** What the bin reads and writes, so a test can run it without a process. */
export interface BinIo {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  readonly out: (line: string) => void;
  readonly err: (line: string) => void;
  /** The sync to run. Tests pass one over a fake account. */
  readonly sync?: (options: SyncOptions) => Promise<SyncResult>;
  /** Loads the tables module. Defaults to a dynamic import. */
  readonly load?: (path: string) => Promise<Record<string, unknown>>;
  /** Builds where `basin health` reads snapshots. Defaults to Basin Catalog. Tests pass a fake, or the emulator's. */
  readonly snapshots?: (options: CatalogClientOptions) => SnapshotReader;
  /** The clock `basin health` measures each age on. */
  readonly now?: () => Date;
}

const SYNC_USAGE = `Usage: basin sync --tables <module> --versions <file> --bucket <bucket> --prefix <prefix> [--repair <table>]... [--keep-superseded] [--json]

Creates what is missing for every table the module exports, mints a version on a schema change, and writes the version manifest.

  --tables           A module exporting the tables defineTable() made.
  --versions         The manifest file. Read if it exists, written after.
  --bucket           The bucket holding Basin Catalog.
  --prefix           Starts every stream, sink and pipeline name, such as shop_prod.
  --repair <table>   Delete and recreate the newest version's pipeline and sink, with the current sink token. Repeat it
                     for more tables. Refused once the version's table exists, unless a repair cut short built it:
                     then it records the sink and pipeline that repair made.
  --keep-superseded  Keep a superseded version's stream, sink and pipeline. Sync again once writers have moved.
                     A stable-stream table's stream is never retired; this keeps the old pipeline and sink.
  --json             One JSON line on stdout.

Environment: CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (Pipelines Write and Send, Workers R2 Data Catalog Write, Workers R2 SQL Read, Workers R2 Storage Read), and BASIN_CATALOG_TOKEN for the sinks when it differs.
A sink keeps its token for life: give it an API token that never expires, never an OAuth login.`;

const HEALTH_USAGE = `Usage: basin health --tables <module> --versions <file> --bucket <bucket> [--json]

Reports when each table's sink last committed, from the snapshots of the table it writes, and flags a table older than its staleAfter. Compaction and backfill commits do not count. A derived table has no sink and is left out.

  --tables    A module exporting the tables defineTable() made.
  --versions  The manifest basin sync wrote. Read, never written.
  --bucket    The bucket holding Basin Catalog.
  --json      One JSON line on stdout.

When snapshot expiration has removed every sink commit, the oldest snapshot left bounds the last one: "before" that time, and at least that old.

Exits 0 when nothing is stale. Exits 1 when a table with a staleAfter is stale, or when the tables, the manifest or the catalog cannot be read: --json then prints ok: false. Exits 2 on a missing or unknown flag, or a missing environment variable. A table without a staleAfter is never stale.

Environment: CLOUDFLARE_ACCOUNT_ID, and BASIN_CATALOG_TOKEN or else CLOUDFLARE_API_TOKEN (Workers R2 Data Catalog Read).`;

/** Every command's usage, which `basin --help` prints. */
export const USAGE = `${SYNC_USAGE}\n\n${HEALTH_USAGE}`;

const VERBS: Record<SyncAction["action"], string> = {
  "create-stream": "Created stream",
  "create-sink": "Created sink",
  "create-pipeline": "Created pipeline",
  "create-table": "Created table",
  "mint-version": "Minted version",
  "restore-version": "Restored version",
  "retire-pipeline": "Retired the pipeline of",
  "retire-sink": "Retired the sink of",
  "retire-stream": "Retired the stream of",
  "drop-empty-version": "Dropped empty version",
  "set-maintenance": "Set maintenance on",
  "maintenance-waits-for-table": "Maintenance waits for the first rows of",
  "send-marker": "Sent a marker row to create",
  cutover: "Cut over to",
  "delete-pipeline": "Deleted pipeline",
  "delete-sink": "Deleted sink",
  "repair-version": "Repaired version",
};

function isTable(value: unknown): value is Table {
  return typeof value === "object" && value !== null && (value as { kind?: unknown }).kind === "basin-table";
}

/** The tables a module exports. One that exports none is an error. */
async function loadTables(path: string, io: BinIo): Promise<Table[]> {
  const loaded = await (
    io.load ?? ((modulePath: string) => import(pathToFileURL(modulePath).href) as Promise<Record<string, unknown>>)
  )(resolve(io.cwd, path));
  const tables = Object.values(loaded).filter(isTable);
  if (tables.length === 0)
    throw new BasinError("invalid_table", `${path} exports no table. Export what defineTable() returns.`);
  return tables;
}

/** The manifest at `path`, or an empty one when there is no file yet. A file that will not open is an error. */
async function readManifest(path: string) {
  if (!existsSync(path)) return EMPTY_MANIFEST;
  return parseManifest(JSON.parse(await readFile(path, "utf8")) as unknown);
}

/** Each `basin` command, run with the arguments after its name. */
const COMMANDS: Readonly<Record<string, (args: readonly string[], io: BinIo) => Promise<number>>> = {
  sync: runSync,
  health: runHealth,
};

/** Run `basin <command> <args>`, returning the exit code. */
export async function main(args: readonly string[], io: BinIo): Promise<number> {
  const [name, ...rest] = args;
  const command = name === undefined ? undefined : COMMANDS[name];
  if (command === undefined) {
    if (args.includes("--help")) {
      io.out(USAGE);
      return 0;
    }
    io.err(USAGE);
    return 2;
  }
  return command(rest, io);
}

async function runSync(args: readonly string[], io: BinIo): Promise<number> {
  let parsed: ReturnType<typeof parse>;
  const parse = () =>
    parseArgs({
      args: [...args],
      options: {
        tables: { type: "string" },
        versions: { type: "string" },
        bucket: { type: "string" },
        prefix: { type: "string" },
        repair: { type: "string", multiple: true },
        "keep-superseded": { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean" },
      },
    });
  try {
    parsed = parse();
  } catch (error) {
    io.err(`${(error as Error).message}\n\n${SYNC_USAGE}`);
    return 2;
  }
  const { values } = parsed;
  if (values.help === true) {
    io.out(SYNC_USAGE);
    return 0;
  }
  const missing = (["tables", "versions", "bucket", "prefix"] as const).filter((name) => values[name] === undefined);
  const account = io.env.CLOUDFLARE_ACCOUNT_ID;
  const token = io.env.CLOUDFLARE_API_TOKEN;
  if (missing.length > 0 || account === undefined || token === undefined) {
    const named = [
      ...missing.map((name) => `--${name}`),
      ...(account === undefined ? ["CLOUDFLARE_ACCOUNT_ID"] : []),
      ...(token === undefined ? ["CLOUDFLARE_API_TOKEN"] : []),
    ];
    io.err(`Missing ${named.join(", ")}.\n\n${SYNC_USAGE}`);
    return 2;
  }

  try {
    const tables = await loadTables(values.tables as string, io);
    const versionsPath = resolve(io.cwd, values.versions as string);
    const catalogToken = io.env.BASIN_CATALOG_TOKEN;
    const result = await (io.sync ?? sync)({
      tables,
      versions: await readManifest(versionsPath),
      accountId: account,
      bucket: values.bucket as string,
      token,
      ...(catalogToken === undefined ? {} : { catalogToken }),
      prefix: values.prefix as string,
      retire: values["keep-superseded"] !== true,
      ...(values.repair === undefined ? {} : { repair: values.repair }),
    });
    const temporary = `${versionsPath}.tmp`;
    await writeFile(temporary, `${JSON.stringify(result.versions, null, 2)}\n`);
    await rename(temporary, versionsPath);

    if (values.json === true) {
      io.out(JSON.stringify({ ok: true, versions: values.versions, actions: result.actions }));
    } else {
      for (const action of result.actions) io.out(`${VERBS[action.action]} ${action.name}.`);
      io.out(result.actions.length === 0 ? "Nothing to do." : "Done.");
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (values.json === true)
      io.out(
        JSON.stringify({ ok: false, error: { kind: error instanceof BasinError ? error.kind : "unknown", message } }),
      );
    else io.err(message);
    return 1;
  }
}

const STATES: Record<HealthState, string> = {
  fresh: "fresh",
  stale: "stale",
  "no-table": "no table yet",
  "no-append": "no sink commit yet",
};

/** Rows as columns two spaces apart, the last column unpadded. */
function columns(rows: readonly (readonly string[])[]): string[] {
  const widths = (rows[0] ?? []).map((_, index) => Math.max(...rows.map((row) => (row[index] ?? "").length)));
  return rows.map((row) =>
    row
      .map((cell, index) => (index === row.length - 1 ? cell : cell.padEnd(widths[index] ?? 0)))
      .join("  ")
      .trimEnd(),
  );
}

function healthLines(report: readonly TableHealth[]): string[] {
  const dash = (value: string | undefined) => value ?? "-";
  const rows = report.map((entry) => {
    const bounded = entry.lastAppendBefore !== undefined;
    const last = bounded ? `before ${entry.lastAppendBefore?.toISOString()}` : entry.lastAppendAt?.toISOString();
    const age = entry.ageMs === undefined ? undefined : `${formatDuration(entry.ageMs)}${bounded ? "+" : ""}`;
    return [
      entry.name,
      dash(last),
      dash(age),
      dash(entry.staleAfterMs === undefined ? undefined : formatDuration(entry.staleAfterMs)),
      bounded && entry.state === "no-append" ? "no sink commit left" : STATES[entry.state],
    ];
  });
  return columns([["Table", "Last sink commit", "Age", "Stale after", "State"], ...rows]);
}

async function runHealth(args: readonly string[], io: BinIo): Promise<number> {
  let parsed: ReturnType<typeof parse>;
  const parse = () =>
    parseArgs({
      args: [...args],
      options: {
        tables: { type: "string" },
        versions: { type: "string" },
        bucket: { type: "string" },
        json: { type: "boolean" },
        help: { type: "boolean" },
      },
    });
  try {
    parsed = parse();
  } catch (error) {
    io.err(`${(error as Error).message}\n\n${HEALTH_USAGE}`);
    return 2;
  }
  const { values } = parsed;
  if (values.help === true) {
    io.out(HEALTH_USAGE);
    return 0;
  }
  const missing = (["tables", "versions", "bucket"] as const).filter((name) => values[name] === undefined);
  const account = io.env.CLOUDFLARE_ACCOUNT_ID;
  const token = io.env.BASIN_CATALOG_TOKEN ?? io.env.CLOUDFLARE_API_TOKEN;
  if (missing.length > 0 || account === undefined || token === undefined) {
    const named = [
      ...missing.map((name) => `--${name}`),
      ...(account === undefined ? ["CLOUDFLARE_ACCOUNT_ID"] : []),
      ...(token === undefined ? ["CLOUDFLARE_API_TOKEN"] : []),
    ];
    io.err(`Missing ${named.join(", ")}.\n\n${HEALTH_USAGE}`);
    return 2;
  }

  try {
    const tables = await loadTables(values.tables as string, io);
    const versionsPath = resolve(io.cwd, values.versions as string);
    if (!existsSync(versionsPath))
      throw new BasinError(
        "refused",
        `${values.versions} does not exist. Run basin sync first: it writes the manifest.`,
      );
    const report = await tableHealth({
      tables,
      versions: await readManifest(versionsPath),
      snapshots: (io.snapshots ?? createSnapshotReader)({ accountId: account, bucket: values.bucket as string, token }),
      ...(io.now === undefined ? {} : { now: io.now }),
    });
    const stale = report.filter((entry) => entry.stale).map((entry) => entry.name);
    if (values.json === true) {
      io.out(JSON.stringify({ ok: true, stale, tables: report }));
    } else {
      for (const line of healthLines(report)) io.out(line);
      io.out(stale.length === 0 ? "Nothing stale." : `Stale: ${stale.join(", ")}.`);
    }
    return stale.length === 0 ? 0 : 1;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (values.json === true)
      io.out(
        JSON.stringify({ ok: false, error: { kind: error instanceof BasinError ? error.kind : "unknown", message } }),
      );
    else io.err(message);
    return 1;
  }
}
