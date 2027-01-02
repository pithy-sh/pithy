// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { LeaderboardBoard, LeaderboardConfig } from "../config/config";

/** What one board or family keeps, or nothing when it sets no limit. `name` is its key or its pattern. */
function retentionRule(name: string, board: Pick<LeaderboardBoard, "retain" | "retainDays">): string[] {
  const { retain, retainDays } = board;
  if (retain === 0) return [`${name} keeps no closed windows`];
  if (retain !== undefined) return [`${name} keeps ${retain} ${retain === 1 ? "window" : "windows"}`];
  if (retainDays !== undefined) return [`${name} keeps ${retainDays} ${retainDays === 1 ? "day" : "days"}`];
  return [];
}

/**
 * One line per board and family the rank worker prunes, such as `daily-points keeps 7 windows`. `pithy deploy`
 * prints them when it creates the worker, because its first run deletes every closed window past these limits.
 */
export function retentionRules(config: LeaderboardConfig): string[] {
  return [
    ...config.boards.flatMap((board) => retentionRule(board.key, board)),
    ...config.families.flatMap((family) => retentionRule(family.pattern, family)),
  ];
}
