// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env, introspectWorkflowInstance } from "cloudflare:test";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import { beforeEach, describe, expect, test } from "vitest";
import { assertBoardDefinition } from "../board/registry";
import { LEADERBOARD_MIGRATION_ORDER } from "../capability";
import { LeaderboardConfig, resolveBoard } from "../config/config";
import { leaderboardDatabase } from "../data/tables";
import { entryStore } from "../entry/store";
import { LEADERBOARD_MIGRATIONS } from "../migrations/all";
import { resolveLeaderboardConfig } from "../provision/resolveLeaderboardConfig";
import { windowKeyAt } from "../window/schedule";
import { rankRuns } from "./rankWorker.fixture.test";

const NOW = new Date("2026-07-16T12:00:00.000Z");
const DAILY = "0 0 * * *";
const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  for (const t of [
    "pithy_leaderboard_stale_windows",
    "pithy_leaderboard_moderations",
    "pithy_leaderboard_contributions",
    "pithy_leaderboard_entries",
    "pithy_leaderboard_boards",
    "pithy_leaderboard_locks",
    "pithy_migrations",
    "pithy_migrations_lock",
  ]) {
    await env.DB.exec(`DROP TABLE IF EXISTS ${t}`);
  }
  const registry = createMigrationRegistry([
    {
      database: "app",
      namespace: "leaderboard",
      order: LEADERBOARD_MIGRATION_ORDER,
      migrations: LEADERBOARD_MIGRATIONS,
    },
  ]);
  if (!registry.app) throw new Error('expected a provider for database "app"');
  await runMigrations(env.DB, registry.app);
  rankRuns.holds = new Map();
  rankRuns.payloads.length = 0;
});

/** The windows one board still holds, newest first. */
async function windowsOf(board: string): Promise<string[]> {
  const { results } = await env.DB.prepare(
    "SELECT DISTINCT window_key FROM pithy_leaderboard_entries WHERE board_id = ? ORDER BY window_key DESC",
  )
    .bind(board)
    .all<{ window_key: string }>();
  return results.map((row) => row.window_key);
}

describe("the config a deploy stamps", () => {
  test("makes the next run delete a closed window past its limit and keep one inside it", async () => {
    const config = LeaderboardConfig.parse({
      boards: [
        { key: "daily-points", direction: "desc", window: DAILY, retain: 2 },
        { key: "keeps-all", direction: "desc", window: DAILY },
      ],
      families: [{ pattern: "level/:levelId", direction: "asc", window: DAILY, retainDays: 1, allow: () => true }],
    });
    // Resolved as a deploy resolves it: what the run parses is the var the deployed worker carries.
    const deployed = resolveLeaderboardConfig(
      {
        name: "template",
        main: "./worker.entry.ts",
        d1_databases: [{ binding: "DB", database_name: "db", database_id: "db" }],
        workflows: [],
      },
      { project: "acme", env: "prod", appDatabaseId: "db", leaderboardConfig: config },
    );
    rankRuns.config = deployed.vars?.LEADERBOARD_CONFIG as string;

    const db = leaderboardDatabase(env.DB);
    const days = [0, 1, 2, 3, 4].map((back) => new Date(NOW.getTime() - back * DAY_MS));
    const keys = days.map((day) => windowKeyAt(DAILY, day));
    for (const key of ["daily-points", "keeps-all", "level/a"]) {
      const board = resolveBoard(config, key);
      if (!board) throw new Error(`expected ${key} to resolve`);
      await assertBoardDefinition(db, board, NOW);
      for (const day of days) await entryStore(db).submit(board, windowKeyAt(DAILY, day), "u1", 10, day, true);
    }

    await using run = await introspectWorkflowInstance(env.RANK_REFRESH, "first-run");
    await run.modify(async (m) => {
      await m.mockStepResult({ name: "refresh-context" }, { holder: "first-run", nowMs: NOW.getTime() });
    });
    await env.RANK_REFRESH.create({ id: "first-run" });
    await run.waitForStatus("complete");

    expect(await windowsOf("daily-points")).toEqual(keys.slice(0, 3));
    expect(await windowsOf("level/a")).toEqual(keys.slice(0, 2));
    expect(await windowsOf("keeps-all")).toEqual(keys);
  });
});
