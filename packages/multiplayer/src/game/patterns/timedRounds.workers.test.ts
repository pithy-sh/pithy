// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { z } from "zod";
import { resultStore } from "../../data/store";
import type { MultiplayerSession } from "../../session/durableObject";
import { USER_HEADER } from "../../session/protocol";
import type { GameSnapshot } from "../../session/state";
import { steppedClock } from "../../test-utils/clock";
import { freshMultiplayerDatabase } from "../../test-utils/database";
import { registerGameModel } from "../model";
import { timedRounds } from "./timedRounds";

/** A quiz whose question is drawn as each round opens, and hidden from nobody. */
const Quiz = z.object({ questions: z.array(z.number()).describe("The questions so far.") }).describe("Quiz state.");
const quiz = timedRounds({
  kind: "test-quiz",
  config: z.object({}).describe("No rules."),
  game: Quiz,
  action: z.object({}).describe("An answer."),
  timing: () => ({ rounds: 5, roundMs: 15_000, breakMs: 3_000 }),
  start: () => ({ questions: [] }),
  onRoundStart: (ctx, game) => ({ questions: [...game.questions, ctx.random.int(1, 1_000_000)] }),
  act: (_ctx, game) => ({ state: game }),
  score: () => ({ scores: { ada: 0, bo: 0 }, winnerUserId: null, draw: true }),
  view: (_ctx, game) => game,
});
registerGameModel(quiz);

const snapshot: GameSnapshot = {
  key: "quiz",
  kind: "test-quiz",
  mode: "match",
  players: 2,
  turnTimeoutMs: null,
  leaderboard: null,
  rules: {},
};

interface Seen {
  phase: string;
  state: { phase: string; round: number; startsAt: number; endsAt: number; game: z.output<typeof Quiz> };
}

beforeEach(() => freshMultiplayerDatabase(env.DB));
afterEach(() => void vi.useRealTimers());

test("a whole timed match plays with nobody acting, and every connected player sees each round", async () => {
  const clock = steppedClock();
  const start = clock.now();
  const stub = env.SESSIONS.get(env.SESSIONS.newUniqueId());
  const run = <T>(call: (s: MultiplayerSession) => Promise<T>) => runInDurableObject(stub, call);
  await run((s) => s.create(snapshot, "ada"));
  await run((s) => s.join("bo"));

  const frames: Record<string, Seen[]> = { ada: [], bo: [] };
  for (const player of ["ada", "bo"]) {
    const response = await stub.fetch("https://do/socket", {
      headers: { upgrade: "websocket", [USER_HEADER]: player },
    });
    response.webSocket?.addEventListener("message", (event) => {
      frames[player]?.push(JSON.parse(event.data as string) as Seen);
    });
    response.webSocket?.accept();
  }

  let wakes = 0;
  for (;;) {
    const at = await runInDurableObject(stub, (_s, state) => state.storage.getAlarm());
    if (at === null) break;
    // Every alarm is late, by a different amount.
    clock.advance(Math.max(0, at - clock.now()) + 100 * wakes);
    await runDurableObjectAlarm(stub);
    wakes++;
  }

  // Five rounds and four breaks end once each.
  expect(wakes).toBe(9);
  await vi.waitFor(() => expect(frames.bo?.at(-1)?.phase).toBe("resolved"));
  for (const player of ["ada", "bo"]) {
    const seen = frames[player] ?? [];
    expect(seen.map(({ state }) => `${state.phase}:${state.round}@${state.startsAt - start}`)).toEqual([
      "round:1@0",
      "break:1@15000",
      "round:2@18000",
      "break:2@33000",
      "round:3@36000",
      "break:3@51000",
      "round:4@54000",
      "break:4@69000",
      "round:5@72000",
      "over:5@72000",
    ]);
    expect(seen.at(-1)?.state.endsAt).toBe(start + 87_000);
    expect(new Set(seen.at(-1)?.state.game.questions).size).toBe(5);
  }
  expect(await resultStore(env.DB).get(stub.id.toString())).toMatchObject({ status: "resolved", draw: true });
});
