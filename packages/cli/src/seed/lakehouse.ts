// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { isContinuousIntegration } from "@pithy-sh/core/src/env/ci";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import type { LakehouseSeedGroup } from "@pithy-sh/core/src/seed/seed";
import { capabilityLoadError } from "../capabilities/loadFailure";
import { credentialsMissing } from "../cloudflare/commandCredentials";
import { type CloudflareAccountSelection, cloudflareEnv } from "../cloudflare/config";
import { type LocalLakehouseDeps, type OpenLocalLakehouse, openLocalLakehouse } from "../lakehouse/local";
import { kitImport } from "../project/kitResolve";
import type { SeedPlanLakehouseEntry } from "./plan";

type LakehouseSeedModule = typeof import("@pithy-sh/lakehouse/src/seed/write");
type LakehouseCapabilityModule = typeof import("@pithy-sh/lakehouse/src/capability");

/** Write one lakehouse seed group through a Worker's composition. `close` releases what the seeder opened. */
export type LakehouseSeeder = ((
  capabilities: readonly Capability[],
  group: LakehouseSeedGroup,
) => Promise<SeedPlanLakehouseEntry>) & { readonly close?: () => Promise<void> };

/**
 * The default seeder: `@pithy-sh/lakehouse`'s writer, loaded from the project's own install, validating every row
 * against the table's Zod object from the Worker's own `lakehouse()`, then posting the newer rows to the environment's
 * newest version over HTTP ingest and backfilling the ones older than `maxLateness` into their own days through Basin
 * Catalog, both with the account's credential. In `dev` both go to the local lakehouse instead ({@link localSeeder}).
 * The credential is read only when there is something to write, so a seed of an environment with nothing synced needs
 * none.
 */
export function lakehouseSeeder(options: {
  readonly projectDir: string;
  readonly env: string;
  readonly account: CloudflareAccountSelection | null;
  /** How the local lakehouses are found and opened in `dev`. */
  readonly local?: LocalLakehouseDeps;
}): LakehouseSeeder {
  if (options.env === LOCAL_ENVIRONMENT) return localSeeder(options.projectDir, options.local ?? {});
  let loaded: Promise<LakehouseSeedModule & LakehouseCapabilityModule> | undefined;
  const load = () => {
    loaded ??= Promise.all([
      kitImport<LakehouseSeedModule>(options.projectDir, "@pithy-sh/lakehouse/src/seed/write"),
      kitImport<LakehouseCapabilityModule>(options.projectDir, "@pithy-sh/lakehouse/src/capability"),
    ]).then(
      ([write, capability]) => ({ ...write, ...capability }),
      async (error: unknown) => {
        throw await capabilityLoadError("lakehouse", "@pithy-sh/lakehouse", error, options.projectDir);
      },
    );
    return loaded;
  };
  return async (capabilities, group) => {
    const module = await load();
    const capability = capabilities.find(module.isLakehouseCapability);
    if (capability === undefined) {
      throw new ValidationError({
        message: `Seed targets the ${group.lakehouse} lakehouse, and this Worker composes no lakehouse().`,
        action: "Compose lakehouse() in this Worker's pithy.config.ts, or move the seed set to a Worker that does.",
      });
    }
    return module.writeLakehouseSeed(group, {
      capability,
      env: options.env,
      credential: isContinuousIntegration() ? "ci" : "session",
      token: async () => {
        const token = cloudflareEnv({ account: options.account }).CLOUDFLARE_API_TOKEN ?? "";
        if (token === "") throw credentialsMissing();
        return token;
      },
    });
  };
}

/**
 * The `dev` seeder: rows go to the local lakehouse, never to an account. When `.dev-state.json` names a live
 * `pithy dev`, each group is posted to its service; otherwise the store is opened here, the group's lakehouse synced,
 * the rows written, and the store closed by {@link LakehouseSeeder.close}, so the seed never contends with a session
 * for the DuckDB file.
 */
function localSeeder(projectDir: string, deps: LocalLakehouseDeps): LakehouseSeeder {
  let opened: Promise<OpenLocalLakehouse> | undefined;
  const seeder = async (capabilities: readonly Capability[], group: LakehouseSeedGroup) => {
    opened ??= openLocalLakehouse(projectDir, deps);
    const local = await opened;
    const capability = capabilities.find(local.module.isLakehouseCapability);
    if (capability === undefined) {
      throw new ValidationError({
        message: `Seed targets the ${group.lakehouse} lakehouse, and this Worker composes no lakehouse().`,
        action: "Compose lakehouse() in this Worker's pithy.config.ts, or move the seed set to a Worker that does.",
      });
    }
    const definition = capability.lakehouseConfig.lakehouses.find((one) => one.name === group.lakehouse);
    if (definition !== undefined && !local.live) await local.client.sync([definition]);
    const write = await kitImport<LakehouseSeedModule>(projectDir, "@pithy-sh/lakehouse/src/seed/write");
    return write.writeLakehouseSeed(group, {
      capability,
      env: LOCAL_ENVIRONMENT,
      token: async () => {
        throw credentialsMissing();
      },
      local: local.dev,
    });
  };
  return Object.assign(seeder, {
    close: async () => {
      if (opened !== undefined) await (await opened).close();
    },
  });
}
