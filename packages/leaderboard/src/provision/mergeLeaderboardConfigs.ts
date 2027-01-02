// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import {
  familyPrefix,
  type LeaderboardBoard,
  LeaderboardConfig,
  type LeaderboardFamily,
  materializeSchedule,
} from "../config/config";

/** One Worker's leaderboard config, and the `apps/` directory it came from. */
export interface LeaderboardSource {
  worker: string;
  config: LeaderboardConfig;
}

/** The fields the rank worker acts on. Two Workers that disagree on one would have it delete what the other keeps. */
const PASS_FIELDS = ["direction", "window", "retain", "retainDays"] as const;

/** What one source says, kept with its Worker so a disagreement can name both. */
type Said<T> = { worker: string; value: T };

function refuse(message: string, action: string): never {
  throw new ValidationError({
    message,
    action,
    detail: "Workers sharing a database share one rank worker, and it holds one rule per board.",
  });
}

/** Add each entry under its key. The first declaration stands, and a later one must give the same rules. */
function collect<T extends Pick<LeaderboardBoard, (typeof PASS_FIELDS)[number]>>(
  sources: readonly LeaderboardSource[],
  entriesOf: (config: LeaderboardConfig) => readonly T[],
  keyOf: (entry: T) => string,
): T[] {
  const found = new Map<string, Said<T>>();
  for (const { worker, config } of sources) {
    for (const value of entriesOf(config)) {
      const key = keyOf(value);
      const first = found.get(key);
      if (first === undefined) {
        found.set(key, { worker, value });
        continue;
      }
      const differs = PASS_FIELDS.filter((field) => first.value[field] !== value[field]);
      if (differs.length > 0) {
        refuse(
          `${first.worker} and ${worker} share a database and give the board ${key} a different ${differs.join(" and ")}.`,
          `Give ${key} the same ${differs.join(" and ")} in both, or list DB in one Worker's ownBindings.`,
        );
      }
    }
  }
  return [...found.values()].map((one) => one.value);
}

/** The one `materialize` schedule the sources set, or undefined when every one ranks live. */
function scheduleOf(sources: readonly LeaderboardSource[]): string | undefined {
  let first: Said<string> | undefined;
  for (const { worker, config } of sources) {
    const value = materializeSchedule(config);
    if (value === undefined) continue;
    first ??= { worker, value };
    if (first.value !== value) {
      refuse(
        `${first.worker} and ${worker} share a database and set different materialize schedules.`,
        "Give both the same rank: { materialize }, or list DB in one Worker's ownBindings.",
      );
    }
  }
  return first?.value;
}

/**
 * **The one board set a rank worker runs for every Worker sharing its database.** Every board and family of each, on
 * the `materialize` schedule any of them sets. A board two of them rank or keep differently is refused, because a
 * window pruned by one's limit is gone for the other.
 */
export function mergeLeaderboardConfigs(
  sources: readonly [LeaderboardSource, ...LeaderboardSource[]],
): LeaderboardConfig {
  const [{ config: first }] = sources;
  if (sources.length === 1) return first;
  const materialize = scheduleOf(sources);
  const merged = LeaderboardConfig.safeParse({
    ...first,
    boards: collect(
      sources,
      (config) => config.boards,
      (board) => board.key,
    ),
    families: collect<LeaderboardFamily>(sources, (config) => config.families, familyPrefix),
    rank: materialize === undefined ? "live" : { materialize },
  });
  if (merged.success) return merged.data;
  return refuse(
    `The leaderboards sharing a database do not fit together. ${merged.error.issues.map((issue) => issue.message).join(" ")}`,
    "Rename the board or family, or list DB in one Worker's ownBindings.",
  );
}
