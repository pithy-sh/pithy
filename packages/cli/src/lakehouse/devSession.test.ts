// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { PreconditionFailedError } from "@pithy-sh/core/src/error/pithyError";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import type { LocalSyncReport } from "@pithy-sh/lakehouse/src/local/client";
import { afterEach, describe, expect, test } from "vitest";
import { localDevStateRoot } from "../devSecrets/store";
import {
  type DevLakehouseOptions,
  definitionPaths,
  holdsDefinition,
  resyncInThread,
  startDevLakehouse,
  syncLines,
  type WatchPaths,
} from "./devSession";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

async function project(): Promise<{ dir: string; worker: string }> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-dev-lakehouse-"));
  dirs.push(dir);
  const worker = join(dir, "apps", "api");
  await mkdir(join(worker, "src"), { recursive: true });
  await writeFile(join(worker, "pithy.config.ts"), "export default {};\n");
  return { dir, worker };
}

/** A watcher the test fires by hand. */
function handWatch() {
  const watched: string[] = [];
  let fire: (file: string) => void = () => {};
  let stopped = false;
  const watch: WatchPaths = (paths, onChange) => {
    watched.push(...paths);
    fire = onChange;
    return () => {
      stopped = true;
    };
  };
  return { watch, watched, fire: (file: string) => fire(file), stopped: () => stopped };
}

const minted = (table: string, tableName: string): LocalSyncReport[] => [
  { lakehouse: "analytics", bucket: "lakehouse-analytics", tables: [{ table, tableName, minted: true }] },
];

function options(dir: string, worker: string, extra: Partial<DevLakehouseOptions> = {}): DevLakehouseOptions {
  return {
    projectDir: dir,
    emit: () => {},
    composed: async () => ({ definitions: [analytics], workerDirs: [worker] }),
    requireDuckdb: async () => {},
    service: () => import("@pithy-sh/lakehouse/src/local/service"),
    debounceMs: 1,
    ...extra,
  };
}

describe("startDevLakehouse", () => {
  test("starts nothing when no Worker composes a lakehouse", async () => {
    const { dir, worker } = await project();
    expect(
      await startDevLakehouse(options(dir, worker, { composed: async () => ({ definitions: [], workerDirs: [] }) })),
    ).toBeNull();
  });

  test("refuses before starting anything when DuckDB is missing", async () => {
    const { dir, worker } = await project();
    const refusal = new PreconditionFailedError({ message: "no duckdb", action: "Run `bun add --dev …`." });
    await expect(
      startDevLakehouse(
        options(dir, worker, {
          requireDuckdb: async () => {
            throw refusal;
          },
        }),
      ),
    ).rejects.toBe(refusal);
    expect(existsSync(join(localDevStateRoot(dir), "v3", "basin"))).toBe(false);
  });

  test("syncs on start under the project's store, writes no lockfile, and hands out a dev var", async () => {
    const { dir, worker } = await project();
    const lines: string[] = [];
    const session = await startDevLakehouse(
      options(dir, worker, { emit: (line) => lines.push(line), watch: handWatch().watch }),
    );
    try {
      expect(session?.lakehouses).toEqual(["analytics"]);
      expect(session?.devVar).toMatch(/^http:\/\/pithy:[0-9a-f]+@127\.0\.0\.1:\d+$/);
      expect(existsSync(join(dir, ".wrangler", "state", "v3", "basin", "lakehouse-analytics.duckdb"))).toBe(true);
      expect(existsSync(join(dir, "lakehouse.lock.json"))).toBe(false);
      expect(lines[0]).toMatch(/^Lakehouse analytics: pageViews is now page_views__[0-9a-f]{8}, locally\.$/);
      expect(lines.at(-1)).toMatch(/^Lakehouse analytics: local, at .*v3\/basin\.$/);
    } finally {
      await session?.close();
    }
  });

  test("syncs again after a definition changes, and says which table it minted", async () => {
    const { dir, worker } = await project();
    const hand = handWatch();
    const lines: string[] = [];
    let resynced = 0;
    const session = await startDevLakehouse(
      options(dir, worker, {
        emit: (line) => lines.push(line),
        watch: hand.watch,
        resync: async () => {
          resynced += 1;
          return minted("pageViews", "page_views__0badf00d");
        },
      }),
    );
    try {
      expect(hand.watched).toEqual([join(worker, "src"), join(worker, "pithy.config.ts")]);
      hand.fire(join(worker, "src", "lakehouse.ts"));
      hand.fire(join(worker, "src", "lakehouse.ts"));
      hand.fire(join(worker, "src", "node_modules", "x", "index.js"));
      hand.fire(join(worker, "src", "notes.md"));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(resynced).toBe(1);
      expect(lines).toContain("Lakehouse analytics: pageViews is now page_views__0badf00d, locally.");
    } finally {
      await session?.close();
    }
    expect(hand.stopped()).toBe(true);
  });

  test("a failed resync is reported and the session keeps running", async () => {
    const { dir, worker } = await project();
    const hand = handWatch();
    const lines: string[] = [];
    const session = await startDevLakehouse(
      options(dir, worker, {
        emit: (line) => lines.push(line),
        watch: hand.watch,
        resync: async () => {
          throw new Error("pithy.config.ts does not load.");
        },
      }),
    );
    try {
      hand.fire(join(worker, "pithy.config.ts"));
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(lines.at(-1)).toBe("Lakehouse not synced. pithy.config.ts does not load.");
    } finally {
      await session?.close();
    }
  });
});

describe("definitionPaths and holdsDefinition", () => {
  test("watch each composing Worker's src and config, and only source files outside an install", async () => {
    const { worker } = await project();
    expect(definitionPaths([worker, join(worker, "missing")])).toEqual([
      join(worker, "src"),
      join(worker, "pithy.config.ts"),
    ]);
    expect(holdsDefinition("/p/apps/api/src/lakehouse.ts")).toBe(true);
    expect(holdsDefinition("/p/apps/api/pithy.config.ts")).toBe(true);
    expect(holdsDefinition("/p/apps/api/src/node_modules/x.js")).toBe(false);
    expect(holdsDefinition("/p/apps/api/.wrangler/tmp/x.ts")).toBe(false);
    expect(holdsDefinition("/p/apps/api/src/readme.md")).toBe(false);
  });

  test("syncLines names each minted table and nothing else", () => {
    expect(
      syncLines([{ lakehouse: "a", bucket: "b", tables: [{ table: "t", tableName: "t__1", minted: false }] }]),
    ).toEqual([]);
  });
});

describe("resyncInThread", () => {
  const run = promisify(execFile);

  async function thread(body: string): Promise<URL> {
    const dir = await mkdtemp(join(tmpdir(), "pithy-resync-thread-"));
    dirs.push(dir);
    const file = join(dir, "worker.mjs");
    await writeFile(file, `import { parentPort } from "node:worker_threads";\n${body}\n`);
    return pathToFileURL(file);
  }

  test("answers the reports a thread posts", async () => {
    const reports: LocalSyncReport[] = [
      {
        lakehouse: "analytics",
        bucket: "lakehouse-analytics",
        tables: [{ table: "t", tableName: "t__1", minted: true }],
      },
    ];
    const script = await thread(`parentPort.postMessage({ reports: ${JSON.stringify(reports)} });`);
    expect(await resyncInThread("/p", script)).toEqual(reports);
  });

  test("rejects with the message a thread posts as its error", async () => {
    const script = await thread(`parentPort.postMessage({ error: "The lakehouse would not load." });`);
    await expect(resyncInThread("/p", script)).rejects.toThrow("The lakehouse would not load.");
  });

  test("runs the real resync thread from its default script, and reports a project it cannot sync", async () => {
    const { dir } = await project();
    const script = join(dir, "resync.ts");
    await writeFile(
      script,
      [
        `import { resyncInThread } from ${JSON.stringify(join(import.meta.dirname, "devSession.ts"))};`,
        `resyncInThread(${JSON.stringify(dir)}).then(`,
        "  (reports) => console.log(JSON.stringify({ reports })),",
        "  (error) => console.log(JSON.stringify({ error: error.message })),",
        ");",
      ].join("\n"),
    );
    const { stdout } = await run("bun", [script], { cwd: dir });
    expect(JSON.parse(stdout.trim().split("\n").at(-1) ?? "{}")).toEqual({ error: "No pithy.config.ts here." });
  });
});
