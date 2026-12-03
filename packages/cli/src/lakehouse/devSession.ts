// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, watch } from "node:fs";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { messageOf } from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { localDevStateRoot } from "../devSecrets/store";
import { resolveWorkersFor } from "../project/composeFor";
import { requireDuckdb } from "./duckdb";
import { composedLakehouses, loadLakehouseService } from "./project";

type LakehouseDefinition = import("@pithy-sh/lakehouse/src/define/lakehouse").LakehouseDefinition;
type LakehouseServiceModule = typeof import("@pithy-sh/lakehouse/src/local/service");
type LocalSyncReport = import("@pithy-sh/lakehouse/src/local/client").LocalSyncReport;

/** The local lakehouses one `pithy dev` session runs. */
export interface DevLakehouse {
  /** What every Worker is handed as `PITHY_LAKEHOUSE_ORIGIN`. */
  readonly devVar: string;
  /** The lakehouses it serves, by name. */
  readonly lakehouses: readonly string[];
  /** Stop watching, stop serving, and close every DuckDB file. */
  close(): Promise<void>;
}

/** The lakehouses the project composes for `dev`, and the Workers whose definitions to watch. */
export interface ComposedForDev {
  readonly definitions: readonly LakehouseDefinition[];
  readonly workerDirs: readonly string[];
}

/** Watch paths and call back on a change. Answers a function that stops watching. */
export type WatchPaths = (paths: readonly string[], onChange: (file: string) => void) => () => void;

/** Everything {@link startDevLakehouse} reaches, each defaulted to the real one. */
export interface DevLakehouseOptions {
  readonly projectDir: string;
  /** Say one line to whoever is reading the session. */
  readonly emit: (line: string) => void;
  readonly composed?: (projectDir: string) => Promise<ComposedForDev>;
  readonly requireDuckdb?: (projectDir: string) => Promise<void>;
  readonly service?: (projectDir: string) => Promise<LakehouseServiceModule>;
  readonly watch?: WatchPaths;
  /** Sync the local tables from the definitions as they are on disk now, and answer what it did. */
  readonly resync?: (projectDir: string) => Promise<readonly LocalSyncReport[]>;
  /** How long a burst of saves is waited out before one sync. */
  readonly debounceMs?: number;
}

/**
 * The lakehouses every Worker composes for `dev`, and the directories of the Workers composing one. A config that
 * will not load composes none here: wrangler reports it when that Worker starts, and a session is not refused for it.
 */
async function composedDefault(projectDir: string): Promise<ComposedForDev> {
  const workers = await resolveWorkersFor(LOCAL_ENVIRONMENT, { projectDir }).catch(() => []);
  const found = composedLakehouses(workers);
  return {
    definitions: [...found.values()].map((one) => one.definition),
    workerDirs: [...new Set([...found.values()].flatMap((one) => one.workers.map((worker) => worker.dir)))],
  };
}

/**
 * The files a lakehouse definition lives in, as far as a session can know: each composing Worker's `src/` and its
 * `pithy.config.ts`. A path that does not exist is left out.
 */
export function definitionPaths(workerDirs: readonly string[]): string[] {
  return workerDirs
    .flatMap((dir) => [join(dir, "src"), join(dir, "pithy.config.ts")])
    .filter((path) => existsSync(path));
}

/** Whether a changed file can hold a definition: TypeScript or JavaScript, outside an install or wrangler's state. */
export function holdsDefinition(file: string): boolean {
  return /\.(?:[cm]?ts|[cm]?js|tsx|jsx)$/.test(file) && !/(?:^|[/\\])(?:node_modules|\.wrangler)[/\\]/.test(file);
}

const watchDefault: WatchPaths = (paths, onChange) => {
  const watchers = paths.map((path) =>
    watch(path, { recursive: true }, (_event, file) => onChange(file === null ? path : join(path, String(file)))),
  );
  return () => {
    for (const watcher of watchers) watcher.close();
  };
};

/**
 * Sync in a worker thread: a definition is a module this process imported at startup and cannot import again, and a
 * thread's module graph is its own, so it loads every config anew and posts the tables to this session's service
 * through `.dev-state.json`, as `pithy lakehouse sync --env dev` does. The thread posts `{ reports }` or `{ error }`;
 * `script` is the thread's module, `resyncWorker` beside this one by default.
 */
export function resyncInThread(
  projectDir: string,
  script: URL = new URL("./resyncWorker.js", import.meta.url),
): Promise<readonly LocalSyncReport[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(script, { workerData: { projectDir } });
    worker.once("message", (message: { reports?: LocalSyncReport[]; error?: string }) => {
      if (message.error !== undefined) reject(new Error(message.error));
      else resolve(message.reports ?? []);
      void worker.terminate();
    });
    worker.once("error", reject);
  });
}

/** The lines a sync is reported in: each table it minted a version of. Nothing when nothing changed. */
export function syncLines(reports: readonly LocalSyncReport[]): string[] {
  return reports.flatMap((report) =>
    report.tables
      .filter((table) => table.minted)
      .map((table) => `Lakehouse ${report.lakehouse}: ${table.table} is now ${table.tableName}, locally.`),
  );
}

/**
 * Start the project's local lakehouses in the `pithy dev` supervisor, or answer `null` when no Worker composes one.
 *
 * It refuses, naming the install command, when the DuckDB packages are missing. It keeps every DuckDB file under the
 * store wrangler is handed as `--persist-to`, syncs every lakehouse before any Worker starts, and syncs again after
 * a save to a composing Worker's `src/` or `pithy.config.ts`. It writes no lockfile: `lakehouse.lock.json` holds real
 * environments only.
 */
export async function startDevLakehouse(options: DevLakehouseOptions): Promise<DevLakehouse | null> {
  const { projectDir, emit } = options;
  const { definitions, workerDirs } = await (options.composed ?? composedDefault)(projectDir);
  if (definitions.length === 0) return null;
  await (options.requireDuckdb ?? requireDuckdb)(projectDir);
  const { startLocalLakehouses } = await (options.service ?? loadLakehouseService)(projectDir);
  const service = await startLocalLakehouses({ persistTo: localDevStateRoot(projectDir) });
  try {
    for (const line of syncLines(await service.sync(definitions))) emit(line);
  } catch (error) {
    await service.close();
    throw error;
  }
  emit(`Lakehouse ${definitions.map((one) => one.name).join(", ")}: local, at ${service.path}.`);

  const resync = options.resync ?? ((dir: string) => resyncInThread(dir));
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> = Promise.resolve();
  let closed = false;
  const syncNow = () => {
    running = running.then(async () => {
      if (closed) return;
      try {
        for (const line of syncLines(await resync(projectDir))) emit(line);
      } catch (error) {
        emit(`Lakehouse not synced. ${messageOf(error)}`);
      }
    });
  };
  const stop = (options.watch ?? watchDefault)(definitionPaths(workerDirs), (file) => {
    if (closed || !holdsDefinition(file)) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(syncNow, options.debounceMs ?? 300);
  });

  return {
    devVar: service.devVar,
    lakehouses: definitions.map((one) => one.name),
    async close() {
      if (closed) return;
      closed = true;
      if (timer !== undefined) clearTimeout(timer);
      stop();
      await running;
      await service.close();
    },
  };
}
