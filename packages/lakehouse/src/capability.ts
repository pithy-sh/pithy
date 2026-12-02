// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Capability, defineCapability } from "@pithy-sh/core/src/capability/capability";
import type { LakehouseFactory } from "@pithy-sh/core/src/capability/lakehouse";
import { LakehouseConfig } from "./config/config";
import { type LakehouseDefinition, streamBindingName } from "./define/lakehouse";
import { LakehouseInvalidConfigError } from "./error/errors";
import { EMPTY_LOCKFILE, type Lockfile, parseLockfile } from "./lock/lockfile";
import { createLakehouse, type Lakehouse } from "./runtime/createLakehouse";
import {
  LAKEHOUSE_CI_PERMISSIONS,
  LAKEHOUSE_RUNTIME_PERMISSIONS,
  lakehouseSecretsRegistry,
  readRuntimeToken,
} from "./secret/registry";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.generated";

/** The capability's name, and the domain of its error codes. */
export const LAKEHOUSE_CAPABILITY = "lakehouse";

/** Each lakehouse's factory, keyed by its name: what `c.var.lakehouse` is typed from. */
export type LakehouseFactoriesOf<L extends readonly LakehouseDefinition[]> = {
  readonly [D in L[number] as D["name"]]: LakehouseFactory<Lakehouse<D["tables"]>>;
};

/** The lakehouse capability, with its lakehouses and parsed lockfile attached for the CLI. */
export type LakehouseCapability<L extends readonly LakehouseDefinition[] = readonly LakehouseDefinition[]> =
  Capability & {
    readonly lakehouses: LakehouseFactoriesOf<L>;
    readonly lakehouseConfig: { readonly lakehouses: L; readonly lock: Lockfile };
  };

/** How `lakehouse()` is configured. */
export interface LakehouseOptions<L extends readonly LakehouseDefinition[]> {
  /** The lakehouses this Worker reads and writes, each from `defineLakehouse()`. */
  readonly lakehouses?: L;
  /** The committed `lakehouse.lock.json`. `pithy lakehouse sync` writes it. */
  readonly lock?: unknown;
}

/**
 * The lakehouse capability: event and telemetry tables on Cloudflare Basin, each declared once as a Zod object.
 *
 * It serves each lakehouse on `c.var.lakehouse.<name>`, one surface per table: typed inserts into the newest version
 * through the Worker's stream binding, and typed queries over every version through Basin SQL. Queries and HTTP writes
 * use the application's one `runtime` token, read through `@pithy-sh/secrets` on the first call that needs it, so the
 * secrets capability is required and this capability adds Basin SQL Read, R2 Read and Pipelines Send to that token.
 * `pithy lakehouse sync` builds each table's stream, sink and pipeline, writes the stream bindings, and records every
 * version in the lockfile the Worker reads here.
 */
export function lakehouse<const L extends readonly LakehouseDefinition[] = readonly []>(
  options: LakehouseOptions<L> = {},
): LakehouseCapability<L> {
  const config = LakehouseConfig.parse(options);
  const definitions = config.lakehouses as unknown as L;
  const lock = config.lock === undefined ? EMPTY_LOCKFILE : parseLockfile(config.lock);

  const factories: Record<string, LakehouseFactory> = {};
  const bindings = new Map<string, string>();
  for (const definition of definitions) {
    if (definition.name in factories) {
      throw new LakehouseInvalidConfigError({
        message: `Two lakehouses are named ${definition.name}. Each name is one key on c.var.lakehouse.`,
      });
    }
    for (const table of definition.tables) {
      const binding = streamBindingName(definition.name, table.name);
      const owner = bindings.get(binding);
      if (owner !== undefined) {
        throw new LakehouseInvalidConfigError({
          message: `${owner} and ${definition.name}.${table.name} would both write through the stream binding ${binding}. Rename one of the tables or lakehouses.`,
        });
      }
      bindings.set(binding, `${definition.name}.${table.name}`);
    }
    factories[definition.name] = (env) =>
      createLakehouse(env, definition, { lock, token: () => readRuntimeToken(env) });
  }

  const capability = defineCapability({
    name: LAKEHOUSE_CAPABILITY,
    version: PACKAGE_VERSION,
    package: PACKAGE_NAME,
    config: LakehouseConfig,
    dependsOn: ["secrets"],
    secretRegistry: lakehouseSecretsRegistry,
    runtimePermissions: LAKEHOUSE_RUNTIME_PERMISSIONS,
    ciPermissions: LAKEHOUSE_CI_PERMISSIONS,
    lakehouses: factories,
    requiredBindings: [],
  });
  return Object.assign(capability, {
    lakehouses: factories as LakehouseFactoriesOf<L>,
    lakehouseConfig: { lakehouses: definitions, lock },
  });
}

/** Whether a composed capability is the lakehouse capability. */
export function isLakehouseCapability(capability: Capability): capability is LakehouseCapability {
  return capability.name === LAKEHOUSE_CAPABILITY && "lakehouseConfig" in capability;
}
