// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { rm } from "node:fs/promises";
import { join } from "node:path";
import { type DevState, devStatePath, readDevState } from "../dev/state";
import { localDevStateRoot } from "../devSecrets/store";
import { requireDuckdb } from "./duckdb";
import { type LakehouseModule, loadLakehouse, loadLakehouseService } from "./project";

type LakehouseDefinition = import("@pithy-sh/lakehouse/src/define/lakehouse").LakehouseDefinition;
type LocalServiceClient = import("@pithy-sh/lakehouse/src/local/client").LocalServiceClient;
type LakehouseServiceModule = typeof import("@pithy-sh/lakehouse/src/local/service");
type DevOrigin = import("@pithy-sh/lakehouse/src/runtime/devOrigin").DevOrigin;

/** What finding and opening a project's local lakehouse reads, every one defaulted to the real one. */
export interface LocalLakehouseDeps {
  readonly readState?: (path: string) => Promise<DevState | null>;
  readonly isAlive?: (pid: number) => boolean;
  readonly lakehouse?: (projectDir: string) => Promise<LakehouseModule>;
  readonly service?: (projectDir: string) => Promise<LakehouseServiceModule>;
  readonly requireDuckdb?: (projectDir: string) => Promise<void>;
  /** Whether a store opened here is synced before `work` runs. Default true; a sync is the work for `lakehouse sync`. */
  readonly presync?: boolean;
}

function isAliveDefault(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The directory every local lakehouse's DuckDB files live in: `<root>/.wrangler/state/v3/basin`. */
export function localLakehousePath(projectDir: string): string {
  return join(localDevStateRoot(projectDir), "v3", "basin");
}

/**
 * The dev var a running `pithy dev` session published, when `.dev-state.json` names a supervisor that is alive and a
 * local lakehouse it serves. `null` when there is no session, it serves none, or the file is stale.
 */
export async function liveLakehouse(projectDir: string, deps: LocalLakehouseDeps = {}): Promise<string | null> {
  const state = await (deps.readState ?? readDevState)(devStatePath(projectDir));
  if (state?.lakehouse === undefined) return null;
  return (deps.isAlive ?? isAliveDefault)(state.pid) ? state.lakehouse : null;
}

/** The project's local lakehouses, open for one command: through a running session, or a store opened here. */
export interface OpenLocalLakehouse {
  readonly dev: DevOrigin;
  readonly client: LocalServiceClient;
  readonly module: LakehouseModule;
  /** Whether a running `pithy dev` session serves it. */
  readonly live: boolean;
  /** Close the store when this command opened it. A session's is left running. */
  close(): Promise<void>;
}

/**
 * Open the project's local lakehouses. A running `pithy dev` session holds the DuckDB files open, so with one live
 * every call goes through its service. Without one, the store is opened here, under the project's local wrangler
 * state, and closed when the command is done, so no session ever contends with this command for the files.
 */
export async function openLocalLakehouse(
  projectDir: string,
  deps: LocalLakehouseDeps = {},
): Promise<OpenLocalLakehouse> {
  const module = await (deps.lakehouse ?? loadLakehouse)(projectDir);
  const live = await liveLakehouse(projectDir, deps);
  if (live !== null) {
    const dev = module.parseDevOrigin(live);
    return { dev, client: module.localServiceClient(dev), module, live: true, close: async () => {} };
  }
  await (deps.requireDuckdb ?? requireDuckdb)(projectDir);
  const { startLocalLakehouses } = await (deps.service ?? loadLakehouseService)(projectDir);
  const service = await startLocalLakehouses({ persistTo: localDevStateRoot(projectDir) });
  const dev = { origin: service.origin, token: service.token };
  return { dev, client: module.localServiceClient(dev), module, live: false, close: () => service.close() };
}

/**
 * Run `work` against the project's local lakehouses, opened by {@link openLocalLakehouse}. A store opened here is
 * synced with every lakehouse given before `work` runs, and closed after it.
 */
export async function withLocalLakehouse<T>(
  projectDir: string,
  definitions: readonly LakehouseDefinition[],
  work: (client: LocalServiceClient, module: LakehouseModule) => Promise<T>,
  deps: LocalLakehouseDeps = {},
): Promise<T> {
  const local = await openLocalLakehouse(projectDir, deps);
  try {
    if (!local.live && deps.presync !== false) await local.client.sync(definitions);
    return await work(local.client, local.module);
  } finally {
    await local.close();
  }
}

/**
 * Empty every local lakehouse table, as a reset of the project's local wrangler state empties its local D1. A running
 * session empties its own files and syncs again, so its Workers keep a store to read; with none, the directory goes.
 * Answers which it did.
 */
export async function clearLocalLakehouse(
  projectDir: string,
  deps: LocalLakehouseDeps = {},
): Promise<"reset" | "removed"> {
  const live = await liveLakehouse(projectDir, deps);
  if (live !== null) {
    const module = await (deps.lakehouse ?? loadLakehouse)(projectDir);
    await module.localServiceClient(module.parseDevOrigin(live)).reset();
    return "reset";
  }
  await rm(localLakehousePath(projectDir), { recursive: true, force: true });
  return "removed";
}
