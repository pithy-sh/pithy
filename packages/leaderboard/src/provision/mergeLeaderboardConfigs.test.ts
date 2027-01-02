// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { LeaderboardConfig, type LeaderboardConfigInput } from "../config/config";
import { type LeaderboardSource, mergeLeaderboardConfigs } from "./mergeLeaderboardConfigs";

const DAILY = { key: "daily", direction: "desc", window: "0 0 * * *" } as const;
const LEVEL = { pattern: "level/:levelId", direction: "asc", window: "0 0 * * *", retainDays: 30 } as const;

const source = (worker: string, input: LeaderboardConfigInput): LeaderboardSource => ({
  worker,
  config: LeaderboardConfig.parse(input),
});

describe("mergeLeaderboardConfigs", () => {
  test("one Worker's config is its own, unchanged", () => {
    const api = source("api", { boards: [DAILY] });
    expect(mergeLeaderboardConfigs([api])).toBe(api.config);
  });

  test("holds every board and family once, and the one materialize schedule", () => {
    const merged = mergeLeaderboardConfigs([
      source("api", { boards: [{ ...DAILY, retain: 7 }], families: [LEVEL] }),
      source("web", {
        boards: [
          { ...DAILY, retain: 7, max: 10 },
          { ...DAILY, key: "weekly" },
        ],
        families: [{ ...LEVEL, pattern: "level/:id" }],
        rank: { materialize: "0 * * * *" },
      }),
    ]);
    expect(merged.boards.map((board) => [board.key, board.retain])).toEqual([
      ["daily", 7],
      ["weekly", undefined],
    ]);
    expect(merged.families.map((family) => family.pattern)).toEqual(["level/:levelId"]);
    expect(merged.rank).toEqual({ materialize: "0 * * * *" });
  });

  test.each([
    ["a limit only one sets", { ...DAILY, retain: 7 }, DAILY, /api and web .* daily a different retain\./],
    ["two limits", { ...DAILY, retain: 7 }, { ...DAILY, retain: 3 }, /different retain\./],
    ["two windows", DAILY, { ...DAILY, window: "0 0 * * 1" }, /different window\./],
  ])("refuses a board with %s, naming both Workers", (_name, api, web, message) => {
    expect(() => mergeLeaderboardConfigs([source("api", { boards: [api] }), source("web", { boards: [web] })])).toThrow(
      message,
    );
  });

  test("refuses two families on one prefix with different limits", () => {
    const api = source("api", { boards: [], families: [LEVEL] });
    const web = source("web", { boards: [], families: [{ ...LEVEL, retainDays: 90 }] });
    expect(() => mergeLeaderboardConfigs([api, web])).toThrow(/level a different retainDays\./);
  });

  test("refuses two materialize schedules", () => {
    const api = source("api", { boards: [DAILY], rank: { materialize: "0 * * * *" } });
    const web = source("web", { boards: [DAILY], rank: { materialize: "*/5 * * * *" } });
    expect(() => mergeLeaderboardConfigs([api, web])).toThrow(/different materialize schedules/);
  });

  test("refuses a board key another Worker's family takes as its prefix", () => {
    const api = source("api", { boards: [{ ...DAILY, key: "level" }] });
    const web = source("web", { boards: [], families: [LEVEL] });
    expect(() => mergeLeaderboardConfigs([api, web])).toThrow(/do not fit together.*level/);
  });
});
