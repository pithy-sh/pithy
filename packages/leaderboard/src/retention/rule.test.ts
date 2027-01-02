// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { LeaderboardConfig } from "../config/config";
import { retentionRules } from "./rule";

const DAILY = "0 0 * * *";

describe("retentionRules", () => {
  test("says one line per board and family the worker prunes, and nothing for the rest", () => {
    const config = LeaderboardConfig.parse({
      boards: [
        { key: "daily-points", direction: "desc", window: DAILY, retain: 7 },
        { key: "last-week", direction: "desc", window: DAILY, retain: 1 },
        { key: "today", direction: "desc", window: DAILY, retain: 0 },
        { key: "quarter", direction: "desc", window: DAILY, retainDays: 90 },
        { key: "yesterday", direction: "desc", window: DAILY, retainDays: 1 },
        { key: "keeps-all", direction: "desc", window: DAILY },
        { key: "all-time", direction: "desc" },
      ],
      families: [
        { pattern: "level/:levelId", direction: "asc", window: DAILY, retain: 4 },
        { pattern: "map/:mapId", direction: "asc" },
      ],
    });
    expect(retentionRules(config)).toEqual([
      "daily-points keeps 7 windows",
      "last-week keeps 1 window",
      "today keeps no closed windows",
      "quarter keeps 90 days",
      "yesterday keeps 1 day",
      "level/:levelId keeps 4 windows",
    ]);
  });
});
