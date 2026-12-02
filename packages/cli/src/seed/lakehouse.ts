// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import type { LakehouseSeedGroup } from "@pithy-sh/core/src/seed/seed";
import { capabilityLoadError } from "../capabilities/loadFailure";
import { credentialsMissing } from "../cloudflare/commandCredentials";
import { type CloudflareAccountSelection, cloudflareEnv } from "../cloudflare/config";
import { kitImport } from "../project/kitResolve";
import type { SeedPlanLakehouseEntry } from "./plan";

type LakehouseSeedModule = typeof import("@pithy-sh/lakehouse/src/seed/write");
type LakehouseCapabilityModule = typeof import("@pithy-sh/lakehouse/src/capability");

/** Write one lakehouse seed group through a Worker's composition. */
export type LakehouseSeeder = (
  capabilities: readonly Capability[],
  group: LakehouseSeedGroup,
) => Promise<SeedPlanLakehouseEntry>;

/**
 * The default seeder: `@pithy-sh/lakehouse`'s writer, loaded from the project's own install, validating every row
 * against the table's Zod object from the Worker's own `lakehouse()` and posting it to the environment's newest
 * version over HTTP ingest. The account's credential is read only when there is something to post, so a seed of an
 * environment with nothing synced needs none.
 */
export function lakehouseSeeder(options: {
  readonly projectDir: string;
  readonly env: string;
  readonly account: CloudflareAccountSelection | null;
}): LakehouseSeeder {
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
      token: async () => {
        const token = cloudflareEnv({ account: options.account }).CLOUDFLARE_API_TOKEN ?? "";
        if (token === "") throw credentialsMissing();
        return token;
      },
    });
  };
}
