// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeAll, describe, expect, test } from "vitest";
import { z } from "zod";
import type { GameContext } from "../model";
import { createRngState, type RngState, randomSource } from "../random";
import { type RoundClock, type TimedRoundsSpec, timedRounds } from "./timedRounds";

const Rules = z
  .object({
    rounds: z.number().describe("Rounds."),
    roundMs: z.number().describe("Round length."),
    breakMs: z.number().describe("Break length."),
  })
  .describe("Rules.");
type Rules = z.output<typeof Rules>;
const Taps = z
  .object({
    taps: z.record(z.string(), z.number()).describe("Taps per player."),
    log: z.array(z.string()).describe("What happened."),
  })
  .describe("Tap state.");
type Taps = z.output<typeof Taps>;
const Tap = z.object({ tap: z.literal(true).describe("Tap.") }).describe("One tap.");
type Tap = z.output<typeof Tap>;
const TAP = { tap: true };
const RULES: Rules = { rounds: 3, roundMs: 15_000, breakMs: 3_000 };
const T0 = 1_000_000;

let seed: RngState;
beforeAll(async () => {
  seed = await createRngState();
});

function tapping(over: Partial<TimedRoundsSpec<Rules, Taps, Tap>> = {}) {
  return timedRounds<Rules, Taps, Tap>({
    kind: "test-taps",
    config: Rules,
    game: Taps,
    action: Tap,
    timing: (rules) => rules,
    start: () => ({ taps: {}, log: [] }),
    onRoundStart: (_ctx, game, clock) => ({
      ...game,
      log: [...game.log, `start:${clock.round}@${clock.startsAt - T0}`],
    }),
    act: (_ctx, game, player) => ({
      state: { ...game, taps: { ...game.taps, [player]: (game.taps[player] ?? 0) + 1 } },
    }),
    onRoundEnd: (_ctx, game, clock) => ({
      state: { ...game, log: [...game.log, `end:${clock.round}@${clock.endsAt - T0}`] },
    }),
    score: (ctx, game) => ({ scores: game.taps, winnerUserId: ctx.players[0] ?? null, draw: false }),
    view: (_ctx, game, viewer, revealed) => ({ yours: game.taps[viewer] ?? 0, all: revealed ? game.taps : null }),
    ...over,
  });
}
type Model = ReturnType<typeof tapping>;
type State = ReturnType<Model["init"]>;

const at = (ms: number, config = RULES): GameContext<Rules> => ({
  sessionId: "s",
  config,
  players: ["ada", "bo"],
  now: T0 + ms,
  random: randomSource(seed),
});

/** Run the clock out as the session does: one wake per due moment, each `late` ms after it was due. */
function playOut(model: Model, late = 0, config = RULES): { state: State; wakes: number } {
  let state = model.init(at(0, config));
  let wakes = 0;
  for (let due = model.nextWakeAt?.(at(0, config), state); due != null; wakes++) {
    const ctx = at(due - T0 + late, config);
    state = (model.onWake as NonNullable<Model["onWake"]>)(ctx, state).state;
    due = model.nextWakeAt?.(ctx, state);
  }
  return { state, wakes };
}
const PLANNED = ["start:1@0", "end:1@15000", "start:2@18000", "end:2@33000", "start:3@36000", "end:3@51000"];

describe("timedRounds on the clock", () => {
  test("plays every round and break out with nobody acting, then is over", () => {
    const model = tapping();
    const { state, wakes } = playOut(model);
    expect(state.game.log).toEqual(PLANNED);
    expect(wakes).toBe(5);
    expect(model.isComplete(at(51_000), state)).toBe(true);
    expect(model.resolve(at(51_000), state).outcome.winnerUserId).toBe("ada");
  });

  test.each([1, 2_500, 40_000, 500_000])("alarms %d ms late add no drift", (late) => {
    expect(playOut(tapping(), late).state.game.log).toEqual(PLANNED);
  });

  test("with no break, the next round opens as the last one ends", () => {
    const { state } = playOut(tapping(), 0, { rounds: 2, roundMs: 10, breakMs: 0 });
    expect(state.game.log).toEqual(["start:1@0", "end:1@10", "start:2@10", "end:2@20"]);
  });

  test("a wake with nothing due changes nothing", () => {
    const model = tapping();
    const state = model.init(at(0));
    expect(model.onWake?.(at(14_999), state).state).toBe(state);
  });

  test("a match that could never run is refused", () => {
    for (const bad of [{ rounds: 0 }, { roundMs: 0 }, { breakMs: -1 }, { roundMs: 1.5 }]) {
      const config = { ...RULES, ...bad };
      expect(() => tapping().init(at(0, config))).toThrow(/cannot be scheduled/);
    }
  });
});

describe("timedRounds actions", () => {
  test("a player acts any number of times in a round", () => {
    const model = tapping();
    let state = model.init(at(0));
    for (const ms of [0, 1, 1, 14_999]) state = model.apply(at(ms), state, "ada", TAP).state;
    state = model.apply(at(500), state, "bo", TAP).state;
    expect(state.game.taps).toEqual({ ada: 4, bo: 1 });
    expect(state).toMatchObject({ phase: "round", round: 1 });
  });

  test("an action in a break, or once the round's time is up, is refused", () => {
    const model = tapping();
    const open = model.init(at(0));
    expect(() => model.apply(at(15_000), open, "ada", TAP)).toThrow(/No round is open/);
    const paused = model.onWake?.(at(15_000), open).state as State;
    expect(paused.phase).toBe("break");
    expect(() => model.apply(at(16_000), paused, "ada", TAP)).toThrow(/No round is open/);
  });

  test("a round that ends early moves the next one up", () => {
    const model = tapping({ isRoundOver: (ctx, game) => ctx.players.every((player) => game.taps[player]) });
    let state = model.init(at(0));
    state = model.apply(at(1_000), state, "ada", TAP).state;
    expect(state.phase).toBe("round");
    state = model.apply(at(4_000), state, "bo", TAP).state;
    expect(state).toMatchObject({ phase: "break", startsAt: T0 + 4_000, endsAt: T0 + 7_000 });
    state = model.onWake?.(at(7_000), state).state as State;
    expect(state).toMatchObject({ phase: "round", round: 2, endsAt: T0 + 22_000 });
  });

  test("the last round ending early ends the match", () => {
    const model = tapping({ isRoundOver: () => true });
    const state = model.apply(at(5), model.init(at(0, { ...RULES, rounds: 1 })), "ada", TAP).state;
    expect(model.isComplete(at(5), { ...state })).toBe(false);
    const one = { ...RULES, rounds: 1 };
    const only = model.apply(at(5, one), model.init(at(0, one)), "ada", TAP).state;
    expect(only).toMatchObject({ phase: "over", endsAt: T0 + 5 });
    expect(model.nextWakeAt?.(at(5, one), only)).toBeNull();
  });

  test("isMatchOver ends the match inside a round, and after one", () => {
    const inside = tapping({ isMatchOver: (_ctx, game) => (game.taps.ada ?? 0) >= 2 });
    let state = inside.apply(at(1), inside.init(at(0)), "ada", TAP).state;
    expect(state.phase).toBe("round");
    state = inside.apply(at(2), state, "ada", TAP).state;
    expect(state.phase).toBe("over");
    expect(state.game.log.at(-1)).toBe("end:1@2");

    const after = tapping({ isMatchOver: (_ctx, game) => game.log.some((entry) => entry.startsWith("end:2")) });
    expect(playOut(after).state).toMatchObject({ phase: "over", round: 2 });
  });

  test("an action's effects and the round's it ends both settle, in order", () => {
    const release = (ref: string) => ({ op: "release", ref }) as const;
    const model = tapping({
      act: (_ctx, game) => ({ state: game, effects: [release("act")] }),
      onRoundEnd: (_ctx, game) => ({ state: game, effects: [release("end")] }),
      isRoundOver: () => true,
    });
    expect(model.apply(at(1), model.init(at(0)), "ada", TAP).effects).toEqual([release("act"), release("end")]);
  });
});

describe("timedRounds at its edges", () => {
  test("the game schema alone types every hook, so an empty start does not narrow it", () => {
    const model = timedRounds({
      kind: "test-inferred",
      config: Rules,
      game: z.object({ taps: z.record(z.string(), z.number()).describe("Taps.") }).describe("Game."),
      action: Tap,
      timing: (rules) => rules,
      start: () => ({ taps: {} }),
      act: (_ctx, game, player) => ({ state: { taps: { ...game.taps, [player]: (game.taps[player] ?? 0) + 1 } } }),
      score: (_ctx, game) => ({ scores: game.taps, winnerUserId: null, draw: true }),
      view: (_ctx, game) => game,
    });
    expect(model.apply(at(1), model.init(at(0)), "ada", TAP).state.game.taps.ada).toBe(1);
  });

  test("its view hides what the game hides, carries the clock, and matches its schema", () => {
    const model = tapping({
      gameView: z
        .object({
          yours: z.number().describe("Your taps."),
          all: z.record(z.string(), z.number()).nullable().describe("Everyone's, once over."),
        })
        .describe("Taps."),
    });
    const state = model.apply(at(5), model.init(at(0)), "bo", TAP).state;
    const seen = model.redact(at(9), state, "ada", false);
    expect(seen).toEqual({
      phase: "round",
      round: 1,
      rounds: 3,
      startsAt: T0,
      endsAt: T0 + 15_000,
      serverNow: T0 + 9,
      game: { yours: 0, all: null },
    });
    expect(model.view?.parse(seen)).toEqual(seen);
    expect(model.state.parse(state)).toEqual(state);
  });

  test("onAbandon reaches the game with its clock, and is absent when the game has none", () => {
    const asked: [string, RoundClock["round"]][] = [];
    const model = tapping({
      onAbandon: (_ctx, _game, reason, clock) => {
        asked.push([reason, clock.round]);
        return { kind: "nothing" };
      },
    });
    expect(model.onAbandon?.(at(1), model.init(at(0)), "deadline")).toEqual({ kind: "nothing" });
    expect(asked).toEqual([["deadline", 1]]);
    expect("onAbandon" in tapping()).toBe(false);
  });
});
