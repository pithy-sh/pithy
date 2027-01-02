// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { workflowKey } from "@pithy-sh/core/src/workflow/naming";
import type { WorkflowRegistry, WorkflowSpecMap } from "@pithy-sh/core/src/workflow/spec";
import { type LeaderboardConfig, materializeSchedule } from "../config/config";
import { RankPassContinuation } from "./worker";

/** The capability name, which leads the rank worker's dispatch key and every name it deploys under. */
export const LEADERBOARD_CAPABILITY = "leaderboard";

/** The rank worker's one job. Its Workflow deploys as `<project>-<env>-leaderboard-rank`. */
export const RANK_JOB = "rank";

/** When the worker runs for retention alone: hourly, a bounded delete per board that sets a limit. */
export const RETENTION_SCHEDULE = "0 * * * *";

/**
 * The rank worker's job, at the schedule this config asks for: `materialize` when it is set, hourly otherwise.
 *
 * Not on the capability's `workflows`. The worker fires its own cron and nothing else starts a pass, so an app
 * Worker needs no binding to it, and a declared job would give every one of them a required one.
 */
export function rankWorkflowRegistry(config: LeaderboardConfig): WorkflowRegistry {
  const workflows = {
    [RANK_JOB]: {
      binding: "RANK_REFRESH",
      className: "RankRefreshWorkflow",
      params: RankPassContinuation.optional().describe("Nothing from a cron fire, or the pass a run continues."),
      schedule: materializeSchedule(config) ?? RETENTION_SCHEDULE,
    },
  } satisfies WorkflowSpecMap;
  return Object.fromEntries(
    Object.entries(workflows).map(([job, spec]) => {
      const key = workflowKey(LEADERBOARD_CAPABILITY, job);
      return [key, { key, capability: LEADERBOARD_CAPABILITY, job, spec }];
    }),
  );
}
