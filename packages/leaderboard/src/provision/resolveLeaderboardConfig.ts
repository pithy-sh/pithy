// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import type { FeatureIdentity } from "@pithy-sh/core/src/naming/feature";
import { hostWorkflowsFor, resolveWorkflowHost, type WorkflowHostTemplate } from "@pithy-sh/core/src/workflow/host";
import type { LeaderboardConfig } from "../config/config";
import { LEADERBOARD_CAPABILITY, rankWorkflowRegistry } from "../rank/specs";

/** What one Cloudflare Worker variable holds. The upload of a larger one is refused. */
export const MAX_LEADERBOARD_CONFIG_BYTES = 5 * 1024;

/** The resolved ids and per-environment values for one rank worker's deploy. */
export interface LeaderboardConfigParams {
  /** The project name, which leads the worker's and its Workflow's names. */
  project: string;
  /** The target environment: `dev`, a declared one, or `feature`. */
  env: string;
  /** The feature this worker serves, when it serves one. Its names are then the feature's. */
  feature?: FeatureIdentity;
  /** The `apps/<owner>` Worker whose own rank worker this is, when that Worker owns the database it ranks. */
  owner?: string;
  /** The id of the database the leaderboard tables live in. */
  appDatabaseId: string;
  /** The app's resolved leaderboard config, which the worker parses back on every run. */
  leaderboardConfig: LeaderboardConfig;
}

/**
 * The config as the worker's variable. An `allow` hook is a function and drops out: it refuses a submission, and
 * the rank worker takes none.
 */
function configVar(config: LeaderboardConfig): string {
  const serialized = JSON.stringify(config);
  const bytes = new TextEncoder().encode(serialized).length;
  if (bytes > MAX_LEADERBOARD_CONFIG_BYTES) {
    throw new ValidationError({
      message: `The leaderboard config is ${bytes} bytes; a Cloudflare Worker variable holds ${MAX_LEADERBOARD_CONFIG_BYTES}.`,
      action: "Replace boards that share a shape with one entry in leaderboard({ families }).",
      detail: "The rank worker reads the board set from LEADERBOARD_CONFIG.",
    });
  }
  return serialized;
}

/**
 * Fill the rank worker's committed `wrangler.jsonc` for one environment. The Workflow and the cron come from
 * `rank/specs.ts`, never from the template's own block. Pure: the caller parses the template and writes the result.
 */
export function resolveLeaderboardConfig(
  template: WorkflowHostTemplate,
  params: LeaderboardConfigParams,
): WorkflowHostTemplate {
  const parts = {
    project: params.project,
    capability: LEADERBOARD_CAPABILITY,
    env: params.env,
    ...(params.feature ? { feature: params.feature } : {}),
    ...(params.owner !== undefined ? { owner: params.owner } : {}),
  };
  const derived = hostWorkflowsFor(rankWorkflowRegistry(params.leaderboardConfig), parts);
  const resolved = resolveWorkflowHost(template, {
    ...parts,
    databaseIds: { DB: params.appDatabaseId },
    workflows: derived.workflows,
    vars: { LEADERBOARD_CONFIG: configVar(params.leaderboardConfig) },
  });
  resolved.triggers = { crons: derived.crons };
  return resolved;
}
