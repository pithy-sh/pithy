// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { PreconditionFailedError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { capabilityLoadError } from "../capabilities/loadFailure";
import { kitImport } from "../project/kitResolve";
import type { ResolvedWorker } from "../project/workerScope";

type LakehouseCapabilityModule = typeof import("@pithy-sh/lakehouse/src/capability");
type LakehouseSyncModule = typeof import("@pithy-sh/lakehouse/src/provision/sync");
type LakehouseClientsModule = typeof import("@pithy-sh/lakehouse/src/provision/clients");
type LakehouseLockModule = typeof import("@pithy-sh/lakehouse/src/lock/lockfile");
type LakehouseDefineModule = typeof import("@pithy-sh/lakehouse/src/define/lakehouse");
type LakehouseRunModule = typeof import("@pithy-sh/lakehouse/src/ops/run");
type LakehouseTargetModule = typeof import("@pithy-sh/lakehouse/src/ops/target");
type LakehouseFeatureModule = typeof import("@pithy-sh/lakehouse/src/provision/feature");
type LakehouseDevOriginModule = typeof import("@pithy-sh/lakehouse/src/runtime/devOrigin");
type LakehouseClientModule = typeof import("@pithy-sh/lakehouse/src/local/client");
type LakehouseServiceModule = typeof import("@pithy-sh/lakehouse/src/local/service");
type LakehouseDefinition = import("@pithy-sh/lakehouse/src/define/lakehouse").LakehouseDefinition;
type LakehouseCapability = import("@pithy-sh/lakehouse/src/capability").LakehouseCapability;

/** Everything `pithy lakehouse` loads out of the optional package, in one guarded import. */
export type LakehouseModule = LakehouseCapabilityModule &
  LakehouseSyncModule &
  LakehouseClientsModule &
  LakehouseLockModule &
  LakehouseDefineModule &
  LakehouseRunModule &
  LakehouseTargetModule &
  LakehouseFeatureModule &
  LakehouseDevOriginModule &
  LakehouseClientModule;

/**
 * Load `@pithy-sh/lakehouse` from the project's own install. The one place the optional dependency is resolved, so a
 * project that has not added lakehouse gets one clear instruction instead of a module error.
 */
export async function loadLakehouse(projectDir: string): Promise<LakehouseModule> {
  try {
    const modules = await Promise.all([
      kitImport<LakehouseCapabilityModule>(projectDir, "@pithy-sh/lakehouse/src/capability"),
      kitImport<LakehouseSyncModule>(projectDir, "@pithy-sh/lakehouse/src/provision/sync"),
      kitImport<LakehouseClientsModule>(projectDir, "@pithy-sh/lakehouse/src/provision/clients"),
      kitImport<LakehouseLockModule>(projectDir, "@pithy-sh/lakehouse/src/lock/lockfile"),
      kitImport<LakehouseDefineModule>(projectDir, "@pithy-sh/lakehouse/src/define/lakehouse"),
      kitImport<LakehouseRunModule>(projectDir, "@pithy-sh/lakehouse/src/ops/run"),
      kitImport<LakehouseTargetModule>(projectDir, "@pithy-sh/lakehouse/src/ops/target"),
      kitImport<LakehouseFeatureModule>(projectDir, "@pithy-sh/lakehouse/src/provision/feature"),
      kitImport<LakehouseDevOriginModule>(projectDir, "@pithy-sh/lakehouse/src/runtime/devOrigin"),
      kitImport<LakehouseClientModule>(projectDir, "@pithy-sh/lakehouse/src/local/client"),
    ]);
    return Object.assign({}, ...modules) as LakehouseModule;
  } catch (error) {
    throw await capabilityLoadError("lakehouse", "@pithy-sh/lakehouse", error, projectDir);
  }
}

/** One lakehouse the project composes: its definition, and every Worker that composes it. */
export interface ComposedLakehouse {
  readonly definition: LakehouseDefinition;
  readonly workers: readonly ResolvedWorker[];
}

function isLakehouse(capability: Capability): capability is LakehouseCapability {
  return capability.name === "lakehouse" && "lakehouseConfig" in capability;
}

/**
 * Every lakehouse composed in the project, by name, with the Workers that compose it. Two Workers naming one lakehouse
 * share it, as two Workers binding one `DB` share a database, so they must declare the same tables: a lakehouse
 * declared differently by two Workers is refused rather than synced as whichever came first.
 */
export function composedLakehouses(workers: readonly ResolvedWorker[]): Map<string, ComposedLakehouse> {
  const found = new Map<string, ComposedLakehouse>();
  for (const worker of workers) {
    for (const capability of worker.capabilities.filter(isLakehouse)) {
      for (const definition of capability.lakehouseConfig.lakehouses) {
        const seen = found.get(definition.name);
        if (seen === undefined) {
          found.set(definition.name, { definition, workers: [worker] });
          continue;
        }
        const tables = (one: LakehouseDefinition) => one.tables.map((table) => `${table.name}:${table.namespace}`);
        if (JSON.stringify(tables(seen.definition)) !== JSON.stringify(tables(definition))) {
          throw new ValidationError({
            message: `${seen.workers[0]?.name} and ${worker.name} declare the ${definition.name} lakehouse with different tables.`,
            action: "Declare the lakehouse once, in a module both Workers import.",
          });
        }
        found.set(definition.name, { definition: seen.definition, workers: [...seen.workers, worker] });
      }
    }
  }
  return found;
}

/**
 * Load the local lakehouse service out of the project's install. It loads `@pithy-sh/basin`'s emulator and through
 * it DuckDB's native module, so it is loaded alone, and only once `requireDuckdb` has passed.
 */
export async function loadLakehouseService(projectDir: string): Promise<LakehouseServiceModule> {
  try {
    return await kitImport<LakehouseServiceModule>(projectDir, "@pithy-sh/lakehouse/src/local/service");
  } catch (error) {
    throw await capabilityLoadError("lakehouse", "@pithy-sh/lakehouse", error, projectDir);
  }
}

/** The composed lakehouses, refusing a project whose Workers compose none. */
export function requireComposed(lakehouses: Map<string, ComposedLakehouse>): Map<string, ComposedLakehouse> {
  if (lakehouses.size === 0) {
    throw new PreconditionFailedError({
      message: "No Worker composes a lakehouse.",
      action: `Run ${commandName("add")} lakehouse, then declare a lakehouse with defineLakehouse().`,
    });
  }
  return lakehouses;
}

/**
 * The one lakehouse a command acts on: the one `--lakehouse` names, or the project's only one. Several and no flag is
 * refused, naming each, since guessing would run against the wrong bucket.
 */
export function chooseLakehouse(
  lakehouses: Map<string, ComposedLakehouse>,
  named: string | undefined,
): ComposedLakehouse {
  const composed = requireComposed(lakehouses);
  if (named !== undefined) {
    const found = composed.get(named);
    if (found === undefined) {
      throw new ValidationError({
        message: `No Worker composes a lakehouse named ${named}.`,
        action: `Pass --lakehouse one of: ${[...composed.keys()].join(", ")}.`,
      });
    }
    return found;
  }
  if (composed.size > 1) {
    throw new ValidationError({
      message: `The project composes ${composed.size} lakehouses.`,
      action: `Pass --lakehouse one of: ${[...composed.keys()].join(", ")}.`,
    });
  }
  return [...composed.values()][0] as ComposedLakehouse;
}
