// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import { z } from "zod";
import { MultiplayerInvalidTransitionError } from "../../error/errors";
import type {
  AbandonReason,
  AbandonResult,
  ApplyResult,
  GameContext,
  GameModel,
  ModelOutcome,
  ResolveResult,
} from "../model";

/**
 * The **timed-rounds** pattern — the base helper for a match played in rounds on the server's clock: each round
 * lasts a fixed time, every player acts as often as they like inside it, and the next round opens after a break
 * whether or not anybody acted. A quiz, a word sprint, a live auction.
 *
 * The helper owns the round clock, the break and the round count. A game built on it supplies its action, its
 * scoring and its view. Each round is scheduled from the planned end of the one before, so a late alarm adds no
 * drift, and a round that ends early moves everything after it up.
 *
 * It is for `mode: "match"`. A match wakes twice a round at most and hibernates in between. If the game also sets
 * `turnTimeoutMs`, make it longer than every round and break together, or the deadline ends the match first.
 */

/** How a timed match is laid out. */
export interface RoundTiming {
  /** How many rounds are played. */
  rounds: number;
  /** How long each round lasts, in ms. */
  roundMs: number;
  /** How long the break between two rounds lasts, in ms. Zero opens the next round at once. */
  breakMs: number;
}

/** Where a timed match stands. Every time is ms since the epoch. */
export interface RoundClock {
  /** `round`: players may act. `break`: they may not. `over`: the match is finished. */
  phase: "round" | "break" | "over";
  /** The round being played, from 1. During a break, the round that just ended. */
  round: number;
  /** How many rounds the match has. */
  rounds: number;
  /** When this phase started. */
  startsAt: number;
  /** When this phase is planned to end. Once the match is over, when it ended. */
  endsAt: number;
}

export interface TimedRoundsSpec<Config, Game, Action> {
  /** The game's `kind` — its registry key. */
  kind: string;
  /** The game's config schema (the `rules` block). */
  config: z.ZodType<Config>;
  /** The schema for the game's own state — the scores, the current question. Its type is what every hook below is given. */
  game: z.ZodType<Game>;
  /** The schema for one action — the body a player sends. */
  action: z.ZodType<Action>;
  /** The fewest / most players (defaults to 2 / no cap). */
  minPlayers?: number;
  maxPlayers?: number;
  /** Whether the game emits ledger effects. See {@link GameModel.movesBalances}. */
  movesBalances?: boolean;
  /** The round count and lengths, read from the game's rules. */
  timing: (config: Config) => RoundTiming;
  /** The game's state before the first round. May draw randomness. */
  start: (ctx: GameContext<Config>) => NoInfer<Game>;
  /** A round opens, the first included: deal it, reveal it. May draw randomness. `init` cannot settle effects, so this declares none. */
  onRoundStart?: (ctx: GameContext<Config>, game: NoInfer<Game>, clock: RoundClock) => NoInfer<Game>;
  /** One player's action, already parsed, inside an open round. Called any number of times per player. Throw a `PithyError` to refuse it. */
  act: (
    ctx: GameContext<Config>,
    game: NoInfer<Game>,
    playerId: string,
    action: NoInfer<Action>,
    clock: RoundClock,
  ) => ApplyResult<NoInfer<Game>>;
  /** A round has ended, on the clock or early: score it. May draw randomness. */
  onRoundEnd?: (ctx: GameContext<Config>, game: NoInfer<Game>, clock: RoundClock) => ApplyResult<NoInfer<Game>>;
  /** End the round early after an action, such as once everyone has answered. Omit to always play the clock out. */
  isRoundOver?: (ctx: GameContext<Config>, game: NoInfer<Game>, clock: RoundClock) => boolean;
  /** End the match early, after an action or a round, such as once nobody can catch the leader. Omit to play every round. */
  isMatchOver?: (ctx: GameContext<Config>, game: NoInfer<Game>, clock: RoundClock) => boolean;
  /** The outcome once the match is over, and optional ledger effects. */
  score: (ctx: GameContext<Config>, game: NoInfer<Game>) => ResolveResult | ModelOutcome;
  /**
   * What one player sees of the game. This is the hidden-state boundary: leave out what the viewer must not know,
   * and reveal it only when `revealed` is true. Required, because the game's state is likely to hold the answers.
   */
  view: (
    ctx: GameContext<Config>,
    game: NoInfer<Game>,
    viewerId: string,
    revealed: boolean,
    clock: RoundClock,
  ) => unknown;
  /** The schema of what {@link view} returns, described, so a client can type it. Omit it and it is published as unknown. */
  gameView?: z.ZodType;
  /** How to settle the match if it ends unfinished. See {@link GameModel.onAbandon}; a game that holds stakes needs it. */
  onAbandon?: (
    ctx: GameContext<Config>,
    game: NoInfer<Game>,
    reason: AbandonReason,
    clock: RoundClock,
  ) => AbandonResult;
}

/** The persisted state: the clock, and the game's own state beside it. */
type TimedState<Game> = Omit<RoundClock, "rounds"> & { game: Game };

/** The `rules`' timing, refused when it could not run a match. */
function checkedTiming(kind: string, timing: RoundTiming): RoundTiming {
  const whole = (value: number, least: number) => Number.isSafeInteger(value) && value >= least;
  if (whole(timing.rounds, 1) && whole(timing.roundMs, 1) && whole(timing.breakMs, 0)) return timing;
  throw new InternalError({
    message: `The ${kind} game's rounds cannot be scheduled.`,
    action: "Give it at least one round, a round of at least 1 ms, and a break of 0 ms or more, all whole numbers.",
    detail: `timing() returned ${JSON.stringify(timing)}.`,
  });
}

/** Build a {@link GameModel} for a game of timed rounds from its {@link TimedRoundsSpec}. */
export function timedRounds<Config, Game, Action>(
  spec: TimedRoundsSpec<Config, Game, Action>,
): GameModel<Config, TimedState<Game>> {
  const clockFields = {
    phase: z
      .enum(["round", "break", "over"])
      .describe("`round` while players may act, `break` between rounds, `over` once the match is finished."),
    round: z.number().int().describe("The round being played, from 1. During a break, the round that just ended."),
    startsAt: z.number().int().describe("When this phase started, in ms since the epoch."),
    endsAt: z
      .number()
      .int()
      .describe("When this phase is planned to end, in ms since the epoch. Once over, when the match ended."),
  };
  const state = z
    .object({ ...clockFields, game: spec.game.describe("The game's own state.") })
    .describe(`The ${spec.kind} match's state: the round clock, and the game beside it.`);
  const view = z
    .object({
      ...clockFields,
      rounds: z.number().int().describe("How many rounds the match has."),
      serverNow: z
        .number()
        .int()
        .describe(
          "The server's clock when this view was made, in ms since the epoch. Count down from `endsAt - serverNow`: a device's own clock may be wrong.",
        ),
      game: (spec.gameView ?? z.unknown()).describe("The game, as the viewer may see it."),
    })
    .describe(`What one player sees of a ${spec.kind} match: the round clock, and their view of the game.`);

  const timingOf = (ctx: GameContext<Config>) => checkedTiming(spec.kind, spec.timing(ctx.config));
  const clockOf = (ctx: GameContext<Config>, { phase, round, startsAt, endsAt }: TimedState<Game>): RoundClock => ({
    phase,
    round,
    rounds: timingOf(ctx).rounds,
    startsAt,
    endsAt,
  });

  /** Open `round` at `startsAt`. */
  function open(ctx: GameContext<Config>, game: Game, round: number, startsAt: number): TimedState<Game> {
    const opened: TimedState<Game> = {
      phase: "round",
      round,
      startsAt,
      endsAt: startsAt + timingOf(ctx).roundMs,
      game,
    };
    return spec.onRoundStart ? { ...opened, game: spec.onRoundStart(ctx, game, clockOf(ctx, opened)) } : opened;
  }

  /** Close the open round at `at`, and go on to whatever follows it. */
  function close(
    ctx: GameContext<Config>,
    current: TimedState<Game>,
    at: number,
    matchOver: boolean,
  ): ApplyResult<TimedState<Game>> {
    const { rounds, breakMs } = timingOf(ctx);
    const ended = { ...current, endsAt: at };
    const scored = spec.onRoundEnd?.(ctx, ended.game, clockOf(ctx, ended)) ?? { state: ended.game };
    const game = scored.state;
    const clock = clockOf(ctx, ended);
    const over = matchOver || current.round >= rounds || spec.isMatchOver?.(ctx, game, clock) === true;
    let next: TimedState<Game>;
    if (over) next = { ...ended, phase: "over", game };
    else if (breakMs > 0) next = { phase: "break", round: current.round, startsAt: at, endsAt: at + breakMs, game };
    else next = open(ctx, game, current.round + 1, at);
    return { state: next, effects: scored.effects };
  }

  return {
    kind: spec.kind,
    config: spec.config,
    state,
    action: spec.action,
    view,
    minPlayers: spec.minPlayers,
    maxPlayers: spec.maxPlayers,
    movesBalances: spec.movesBalances,

    init: (ctx) => open(ctx, spec.start(ctx), 1, ctx.now),

    apply(ctx, current, playerId, rawAction) {
      if (current.phase !== "round" || ctx.now >= current.endsAt) {
        throw new MultiplayerInvalidTransitionError({
          message: "No round is open. Wait for the next one.",
          detail: `${playerId} acted in ${spec.kind} at ${ctx.now}, in phase ${current.phase} ending ${current.endsAt}.`,
        });
      }
      const clock = clockOf(ctx, current);
      const acted = spec.act(ctx, current.game, playerId, spec.action.parse(rawAction), clock);
      const moved = { ...current, game: acted.state };
      const matchOver = spec.isMatchOver?.(ctx, acted.state, clock) === true;
      if (!matchOver && !spec.isRoundOver?.(ctx, acted.state, clock)) return { state: moved, effects: acted.effects };
      const closed = close(ctx, moved, ctx.now, matchOver);
      return { state: closed.state, effects: [...(acted.effects ?? []), ...(closed.effects ?? [])] };
    },

    nextWakeAt: (_ctx, current) => (current.phase === "over" ? null : current.endsAt),

    onWake(ctx, current) {
      if (current.phase === "over" || ctx.now < current.endsAt) return { state: current };
      if (current.phase === "round") return close(ctx, current, current.endsAt, false);
      return { state: open(ctx, current.game, current.round + 1, current.endsAt) };
    },

    isComplete: (_ctx, current) => current.phase === "over",

    resolve(ctx, current) {
      const result = spec.score(ctx, current.game);
      return "outcome" in result ? result : { outcome: result };
    },

    ...(spec.onAbandon
      ? {
          onAbandon: (ctx: GameContext<Config>, current: TimedState<Game>, reason: AbandonReason) =>
            (spec.onAbandon as NonNullable<typeof spec.onAbandon>)(ctx, current.game, reason, clockOf(ctx, current)),
        }
      : {}),

    redact(ctx, current, viewerId, revealed) {
      const clock = clockOf(ctx, current);
      return { ...clock, serverNow: ctx.now, game: spec.view(ctx, current.game, viewerId, revealed, clock) };
    },
  };
}
