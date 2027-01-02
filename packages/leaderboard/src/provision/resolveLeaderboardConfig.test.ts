// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { WorkflowHostTemplate } from "@pithy-sh/core/src/workflow/host";
import { describe, expect, test } from "vitest";
import { LeaderboardConfig, type LeaderboardConfigInput } from "../config/config";
import { MAX_LEADERBOARD_CONFIG_BYTES, resolveLeaderboardConfig } from "./resolveLeaderboardConfig";

/** The template's shape, with a stale Workflow and cron planted so a resolution that trusted them shows. */
function template(): WorkflowHostTemplate {
  return {
    name: "pithy-leaderboard-rank",
    main: "./worker.entry.ts",
    compatibility_date: "2026-06-01",
    workers_dev: false,
    d1_databases: [{ binding: "DB", database_name: "<filled>", database_id: "<filled>" }],
    workflows: [{ binding: "STALE", name: "stale-name", class_name: "StaleClass" }],
    triggers: { crons: ["@stale"] },
    vars: { LEADERBOARD_CONFIG: "<filled>", ENVIRONMENT: "<filled>" },
  };
}

const DAILY: LeaderboardConfigInput = {
  boards: [{ key: "daily-points", direction: "desc", window: "0 0 * * *", retain: 7 }],
};

const resolve = (input: LeaderboardConfigInput, extra: Record<string, unknown> = {}): WorkflowHostTemplate =>
  resolveLeaderboardConfig(template(), {
    project: "acme",
    env: "staging",
    appDatabaseId: "app-db-id",
    leaderboardConfig: LeaderboardConfig.parse(input),
    ...extra,
  });

describe("resolveLeaderboardConfig", () => {
  test("names the worker and its Workflow for the project and environment, and binds the app database", () => {
    const config = resolve(DAILY);
    expect(config.name).toBe("acme-staging-leaderboard");
    expect(config.workflows).toEqual([
      { binding: "RANK_REFRESH", name: "acme-staging-leaderboard-rank", class_name: "RankRefreshWorkflow" },
    ]);
    expect(config.d1_databases?.map((entry) => entry.database_id)).toEqual(["app-db-id"]);
    expect(config.vars?.ENVIRONMENT).toBe("staging");
  });

  test("a Worker's own host and a feature's host take their own names", () => {
    expect(resolve(DAILY, { owner: "two" }).name).toBe("acme-staging-two---leaderboard");
    const feature = resolve(DAILY, { env: "feature", feature: { project: "acme", issue: "12", slug: "ranks" } });
    expect(feature.name).toBe("acme-f12-ranks--leaderboard");
    expect(feature.workflows?.[0]?.name).toBe("acme-f12-ranks--leaderboard-rank");
  });

  test("the cron is hourly when only retention needs the worker", () => {
    expect(resolve(DAILY).triggers).toEqual({ crons: ["0 * * * *"] });
  });

  test("the cron is the materialize schedule when one is set", () => {
    expect(resolve({ ...DAILY, rank: { materialize: "*/15 * * * *" } }).triggers).toEqual({
      crons: ["*/15 * * * *"],
    });
  });

  test("the stamped config parses back to the app's, an allow hook aside", () => {
    const input: LeaderboardConfigInput = {
      ...DAILY,
      families: [
        {
          pattern: "level/:levelId",
          direction: "asc",
          window: "0 0 * * *",
          retainDays: 30,
          tiers: [{ key: "gold", from: 10 }],
          allow: () => true,
        },
      ],
      rank: { materialize: "0 * * * *" },
    };
    const config = LeaderboardConfig.parse(input);
    const stamped = resolve(input).vars?.LEADERBOARD_CONFIG as string;
    const { allow: _allow, ...family } = config.families[0] as (typeof config.families)[number];
    expect(LeaderboardConfig.parse(JSON.parse(stamped))).toEqual({ ...config, families: [family] });
  });

  test("a config too large for a Worker variable is refused, naming the size and the way out", () => {
    const boards = Array.from({ length: 80 }, (_, i) => ({
      key: `board-${i}`,
      direction: "desc" as const,
      window: "0 0 * * *",
      retain: 7,
    }));
    expect(() => resolve({ boards })).toThrow(new RegExp(`${MAX_LEADERBOARD_CONFIG_BYTES}`));
  });
});
