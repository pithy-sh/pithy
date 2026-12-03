// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { type Command, commandName, pithyCommand, workerDirOf } from "@pithy-sh/core/src/cli/command";
import { PreconditionFailedError } from "@pithy-sh/core/src/error/pithyError";
import { resolveWorkersFor } from "../project/composeFor";
import type { ResolvedWorker } from "../project/workerScope";
import { readOptionalWranglerConfig, writeWranglerConfig } from "../project/wrangler";

/**
 * **icebird's `hysnappy` alias, for a Worker composing a lakehouse that runs saved queries on a schedule.**
 *
 * A scheduled run writes its derived table through `@pithy-sh/basin`'s catalog writer, which reads Parquet with icebird,
 * and icebird's `hyparquet-compressors` compiles `hysnappy`'s WebAssembly the moment it loads. workerd refuses to
 * compile WebAssembly from bytes, so the Worker fails on its first scheduled run. Aliased to the stand-in basin ships,
 * hyparquet decodes Snappy in JavaScript instead. `pithy worker sync` writes the alias at the top level of the
 * Worker's `wrangler.jsonc`, which every environment inherits, and takes it out once no lakehouse there schedules;
 * `pithy doctor` and `pithy deploy` refuse a Worker that needs it and lacks it.
 */

/** The module icebird loads, which a Worker bundle aliases away. */
export const SNAPPY_MODULE = "hysnappy";

/** The stand-in `@pithy-sh/basin` ships for it. */
export const SNAPPY_STAND_IN = "@pithy-sh/basin/src/iceberg/snappyWorker";

/** Whether a capability set composes a lakehouse that declares `schedules: true`. */
export function composesSchedulingLakehouse(capabilities: readonly Capability[]): boolean {
  return capabilities.some((capability) => {
    if (capability.name !== "lakehouse") return false;
    const lakehouses = (capability as { lakehouseConfig?: { lakehouses?: readonly { schedules?: unknown }[] } })
      .lakehouseConfig?.lakehouses;
    return (lakehouses ?? []).some((definition) => definition.schedules === true);
  });
}

/** What one reconcile did to a Worker's `wrangler.jsonc`. */
export type SnappyAliasRun = "written" | "removed" | "unchanged";

interface AliasedConfig {
  alias?: Record<string, unknown>;
}

/**
 * Bring a Worker's `hysnappy` alias in line: written when `needed`, taken out when not and it is the stand-in. An
 * alias the adopter pointed elsewhere is theirs, and stays. A Worker with no `wrangler.jsonc` has nothing to write.
 */
export async function reconcileSnappyAlias(options: {
  readonly workerDir: string;
  readonly needed: boolean;
}): Promise<SnappyAliasRun> {
  const config = (await readOptionalWranglerConfig(options.workerDir)) as AliasedConfig | null;
  if (config === null) return "unchanged";
  const current = config.alias?.[SNAPPY_MODULE];
  if (options.needed) {
    if (current !== undefined) return "unchanged";
    config.alias = { ...(config.alias ?? {}), [SNAPPY_MODULE]: SNAPPY_STAND_IN };
    await writeWranglerConfig(options.workerDir, config);
    return "written";
  }
  if (current !== SNAPPY_STAND_IN || config.alias === undefined) return "unchanged";
  const { [SNAPPY_MODULE]: _removed, ...rest } = config.alias;
  if (Object.keys(rest).length === 0) delete config.alias;
  else config.alias = rest;
  await writeWranglerConfig(options.workerDir, config);
  return "removed";
}

/** A Worker that composes a scheduling lakehouse and whose `wrangler.jsonc` does not alias `hysnappy`. */
export interface MissingSnappyAlias {
  readonly worker: string;
  readonly dir: string;
}

/** The Workers that need the alias and lack it, in discovery order. */
export async function missingSnappyAliases(workers: readonly ResolvedWorker[]): Promise<MissingSnappyAlias[]> {
  const missing: MissingSnappyAlias[] = [];
  for (const worker of workers) {
    if (!composesSchedulingLakehouse(worker.capabilities)) continue;
    const config = (await readOptionalWranglerConfig(worker.dir)) as AliasedConfig | null;
    if (config?.alias?.[SNAPPY_MODULE] === undefined) missing.push({ worker: worker.name, dir: worker.dir });
  }
  return missing;
}

/** The command that writes one Worker's alias. */
export function snappyAliasFix(missing: MissingSnappyAlias): Command {
  return pithyCommand("worker sync", { flags: { "--worker": workerDirOf({ dir: missing.dir }) } });
}

/** One sentence per Worker missing the alias. */
export function describeMissingSnappyAlias(missing: MissingSnappyAlias): string {
  return `${missing.worker} composes a lakehouse with schedules: true and does not alias hysnappy, so its first scheduled run fails to load icebird. Run \`${snappyAliasFix(missing)}\`.`;
}

/** Whether every Worker that needs the alias has it: what `pithy doctor` reports. */
export interface SnappyAliasCheck {
  readonly state: "ok" | "missing" | "not-composed" | "could-not-check";
  readonly missing: readonly MissingSnappyAlias[];
}

/** The doctor check, over each Worker's composition for `dev`. */
export async function checkSnappyAliases(
  projectDir: string,
  resolve: (projectDir: string) => Promise<readonly ResolvedWorker[]> = (dir) =>
    resolveWorkersFor("dev", { projectDir: dir }),
): Promise<SnappyAliasCheck> {
  const workers = await resolve(projectDir);
  if (!workers.some((worker) => composesSchedulingLakehouse(worker.capabilities))) {
    return { state: "not-composed", missing: [] };
  }
  const missing = await missingSnappyAliases(workers);
  return missing.length === 0 ? { state: "ok", missing } : { state: "missing", missing };
}

/** The remedy line under the findings. */
export const SNAPPY_ALIAS_ACTION = `${commandName("worker sync")} writes the alias into each Worker's wrangler.jsonc.`;

/**
 * Refuse a deploy that would ship a Worker whose scheduled runs cannot load icebird. A project whose Workers will not
 * compose is the other gates' to report, so it passes here.
 */
export async function assertSnappyAliasesDeployable(
  projectDir: string,
  environment: string,
  resolve: (projectDir: string) => Promise<readonly ResolvedWorker[]> = (dir) =>
    resolveWorkersFor(environment, { projectDir: dir }),
): Promise<void> {
  const workers = await resolve(projectDir).catch(() => null);
  if (workers === null) return;
  const [first, ...rest] = await missingSnappyAliases(workers);
  if (first === undefined) return;
  const names = [first, ...rest].map((each) => each.worker).join(", ");
  throw new PreconditionFailedError({
    message: `${names} ${rest.length === 0 ? "composes" : "compose"} a lakehouse with schedules: true and ${rest.length === 0 ? "does" : "do"} not alias hysnappy, so ${rest.length === 0 ? "its" : "their"} scheduled runs would fail to load icebird.`,
    action: `Run \`${snappyAliasFix(first)}\`${rest.length === 0 ? "" : " for each"}, then deploy.`,
  });
}
