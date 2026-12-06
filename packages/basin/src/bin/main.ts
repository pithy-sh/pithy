// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { BasinError } from "../error";
import { type SyncAction, type SyncOptions, type SyncResult, sync } from "../sync/sync";
import type { Table } from "../table/define";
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
}

export const USAGE = `Usage: basin sync --tables <module> --versions <file> --bucket <bucket> --prefix <prefix> [--keep-superseded] [--json]

Creates what is missing for every table the module exports, mints a version on a schema change, and writes the version manifest.

  --tables           A module exporting the tables defineTable() made.
  --versions         The manifest file. Read if it exists, written after.
  --bucket           The bucket holding Basin Catalog.
  --prefix           Starts every stream, sink and pipeline name, such as shop_prod.
  --keep-superseded  Keep a superseded version's stream, sink and pipeline. Sync again once writers have moved.
                     A stable-stream table's stream is never retired; this keeps the old pipeline and sink.
  --json             One JSON line on stdout.

Environment: CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (Pipelines Write and Send, Workers R2 Data Catalog Write, Workers R2 SQL Read, Workers R2 Storage Read), and BASIN_CATALOG_TOKEN for the sinks when it differs.
A sink keeps its token for life: give it an API token that never expires, never an OAuth login.`;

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
};

function isTable(value: unknown): value is Table {
  return typeof value === "object" && value !== null && (value as { kind?: unknown }).kind === "basin-table";
}

/** The manifest at `path`, or an empty one when there is no file yet. A file that will not open is an error. */
async function readManifest(path: string) {
  if (!existsSync(path)) return EMPTY_MANIFEST;
  return parseManifest(JSON.parse(await readFile(path, "utf8")) as unknown);
}

/** Run `basin <args>`, returning the exit code. */
export async function main(args: readonly string[], io: BinIo): Promise<number> {
  let parsed: ReturnType<typeof parse>;
  const parse = () =>
    parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        tables: { type: "string" },
        versions: { type: "string" },
        bucket: { type: "string" },
        prefix: { type: "string" },
        "keep-superseded": { type: "boolean" },
        json: { type: "boolean" },
        help: { type: "boolean" },
      },
    });
  try {
    parsed = parse();
  } catch (error) {
    io.err(`${(error as Error).message}\n\n${USAGE}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help === true) {
    io.out(USAGE);
    return 0;
  }
  if (positionals[0] !== "sync" || positionals.length !== 1) {
    io.err(USAGE);
    return 2;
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
    io.err(`Missing ${named.join(", ")}.\n\n${USAGE}`);
    return 2;
  }

  try {
    const modulePath = resolve(io.cwd, values.tables as string);
    const loaded = await (
      io.load ?? ((path: string) => import(pathToFileURL(path).href) as Promise<Record<string, unknown>>)
    )(modulePath);
    const tables = Object.values(loaded).filter(isTable);
    if (tables.length === 0)
      throw new BasinError("invalid_table", `${values.tables} exports no table. Export what defineTable() returns.`);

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
