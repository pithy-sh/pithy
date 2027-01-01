// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { z } from "zod";
import type { LedgerEffect } from "./effects";
import type { RandomSource } from "./random";

/**
 * The game-model seam — the one contract that keeps the session infrastructure generic.
 *
 * A `MultiplayerSession` Durable Object knows nothing about any particular game: membership, the lifecycle,
 * hidden state, the alarm-driven deadline, the durable D1 result, the leaderboard publish, and the CLI DO
 * wiring are all game-agnostic. Everything a specific game *is* — how a move validates, how state advances,
 * when it ends, who wins, and what each player is allowed to see — lives behind a {@link GameModel}, looked
 * up by `kind` from the {@link resolveModel registry}. The two built-ins ({@link commitRevealModel} and
 * {@link sequentialModel}) are the two fundamental turn-based shapes — simultaneous and sequential — and an
 * adopter registers their own with {@link registerGameModel}.
 *
 * The seam is code, not data: a model's *logic* is imported into the worker bundle, while only its *state*
 * (a serializable, Zod-validated blob) lives in DO storage. That is what lets the DO — which is constructed
 * by the runtime and cannot be handed a closure — delegate to a model it never imported directly.
 */

/** The resolved result of a game, in the model-neutral shape the session records and publishes. */
export interface ModelOutcome {
  /** Each player's final score, keyed by user id. */
  scores: Record<string, number>;
  /** The winning player's user id, or null on a draw. */
  winnerUserId: string | null;
  /** Whether the game ended level. */
  draw: boolean;
}

/** What `apply` returns: the next state, and any ledger effects the DO should settle (a bet's hold). */
export interface ApplyResult<State> {
  /** The next game state. */
  state: State;
  /** Ledger operations this transition implies — placed a bet, settled a round. Omit for a game with no wagering. */
  effects?: readonly LedgerEffect[];
}

/** Wrap a bare next-state as an {@link ApplyResult} — the shape a non-wagering model returns. */
export function nextState<State>(state: State, effects?: readonly LedgerEffect[]): ApplyResult<State> {
  return effects ? { state, effects } : { state };
}

/** What `resolve` returns: the final outcome, and any ledger effects the terminal result implies (payouts). */
export interface ResolveResult {
  /** The final outcome — scores, a winner, or a draw. */
  outcome: ModelOutcome;
  /** Ledger operations the result implies — capture losing stakes, pay the winner. Omit for a game with no wagering. */
  effects?: readonly LedgerEffect[];
}

/**
 * Why an active match is ending unfinished: its deadline passed, a wake kept failing, or a management client (or the
 * purge of a player's account) closed it.
 */
export type AbandonReason = "deadline" | "failed-wake" | "operator";

/** How {@link GameModel.onAbandon} settles a match that ends unfinished. */
export type AbandonResult =
  | {
      /**
       * A player let the clock run out, and another wins for it. Valid only for the `deadline` reason: nobody
       * forfeits because a wake failed or an operator closed the match, so for those the session refuses it, logs an
       * error and settles nothing. The match is recorded as `resolved` and publishes to the leaderboard.
       */
      kind: "forfeit";
      /** Who abandoned the match. The session knows only that time ran out; the model knows whose move it was. */
      forfeitedBy: readonly string[];
      /** The result. It names a winner who is playing and did not forfeit, and is never a draw. */
      outcome: ModelOutcome;
      /** How the stakes are paid. */
      effects?: readonly LedgerEffect[];
    }
  | {
      /** Every stake goes back to its owner. The match is recorded as `abandoned`, with no winner. */
      kind: "refund";
      /** One `release` per open hold. Nothing else is accepted, so a refund can never pay one player from another. */
      effects: readonly Extract<LedgerEffect, { op: "release" }>[];
    }
  | {
      /** No stake is held. The match is recorded as `abandoned` and no ledger changes. */
      kind: "nothing";
    };

/** What a model gets on every call: its validated config, the roster in join/turn order, a clock, and RNG. */
export interface GameContext<Config> {
  /** The session's id (the DO id, hex). Use it to build stable, idempotent ledger-effect refs. */
  sessionId: string;
  /** The game's model-specific config (the `rules` block), already validated by {@link GameModel.config}. */
  config: Config;
  /** The session's members, in join order — also the turn order for sequential games. */
  players: readonly string[];
  /** The current time as ms-epoch, supplied by the DO (never read from a clock inside a model). */
  now: number;
  /**
   * Server-authoritative, provably-fair randomness — the seeded stream the DO advances and persists. Draw
   * from it only in the transitions the DO commits: `init`, `apply`, `onWake`, `onJoin` and `onLeave`. `resolve`,
   * `redact`, `isComplete`, `nextWakeAt` and `onAbandon` must stay pure, or a replay would diverge. A model with no chance (tic-tac-toe) simply never touches it.
   */
  random: RandomSource;
}

/**
 * One game model — a pluggable implementation of a game's rules over the shared session lifecycle.
 *
 * `Config` is the model's declarative config (the game's `rules` block); `State` is the authoritative game
 * state the DO persists between actions. Both are Zod-validated: `config` at assembly, `state` on every
 * read from DO storage (defense in depth against a corrupt blob).
 */
export interface GameModel<Config = unknown, State = unknown> {
  /** The discriminator that matches a game config's `kind`. Unique per registered model. */
  kind: string;
  /** Validates and types the game's model-specific `rules` block. */
  config: z.ZodType<Config>;
  /** Validates and types the persisted game state — round-tripped through DO storage. */
  state: z.ZodType<State>;
  /** The fewest players this model supports (roster size). Defaults to 2 when omitted. */
  minPlayers?: number;
  /** The most players this model supports, or undefined for no upper bound. */
  maxPlayers?: number;
  /**
   * Whether this model moves balances — emits ledger effects (a bet's hold, a round's payouts). Declared, so a
   * Worker that configures such a game without `@pithy-sh/ledger` composed beside it is refused at assembly,
   * naming the game, rather than rejecting the first bet. `wageringTable` sets it. A model that
   * emits effects without declaring it is still refused, loudly, at the first effect — never settled silently.
   */
  movesBalances?: boolean;
  /**
   * The shape of one player's action — the body of `POST /sessions/:id/action` and the `payload` of a socket
   * `action` frame. Optional, so a model written before it existed still loads. When declared, the session
   * checks every incoming action against it before {@link apply} runs and answers a malformed one with
   * `validation/invalid_input`. `apply` still receives the action as it was sent, never the parsed output:
   * `apply` parses its own input, and a schema with a transform has an output that is not valid input
   * again. It is published as the game's
   * `<gameKey>.action` schema in the Worker's AsyncAPI document, which is how a client in any engine learns
   * what to send: describe it like any other Zod object, every field and the object itself.
   */
  action?: z.ZodType;
  /**
   * The shape {@link redact} returns — what one player sees of the game, in a session view's `state`.
   * Optional, so a model written before it existed still loads. Never parsed on the way out: `redact` is the
   * authority on what a player may see, and this only tells a client how to read it. Published as the game's
   * `<gameKey>.view` schema, so describe every field and the object itself.
   */
  view?: z.ZodType;
  /** The initial game state, built when the roster fills and play begins. */
  init(ctx: GameContext<Config>): State;
  /**
   * Validate and apply one player's action, returning the next state (and any ledger effects it implies —
   * a placed bet's hold, a settled round's payouts). Throws a `PithyError` (`multiplayer/invalid_move` or
   * `multiplayer/invalid_transition`) when the action is illegal. A rejected action — or one whose effects
   * the ledger cannot settle (a hold a player cannot cover) — is never persisted. May return a bare `State`
   * for a game with no wagering.
   */
  apply(ctx: GameContext<Config>, state: State, playerId: string, action: unknown): ApplyResult<State>;
  /** Whether the game has reached a terminal position (all committed, someone won, the board is full…). */
  isComplete(ctx: GameContext<Config>, state: State): boolean;
  /**
   * The outcome once {@link isComplete} holds — scores, a winner, or a draw — and any ledger effects the
   * terminal result implies (final payouts).
   */
  resolve(ctx: GameContext<Config>, state: State): ResolveResult;
  /**
   * The model-specific view one player is allowed to see. This is the hidden-state boundary: redact an
   * opponent's secret information here, and reveal it only when `revealed` is true (the session is
   * terminal). A fully-open game (a visible board) returns the same view to everyone.
   */
  redact(ctx: GameContext<Config>, state: State, viewerId: string, revealed: boolean): unknown;
  /**
   * Table mode only: a player took a seat mid-session. Optional — react to the seating (a buy-in, dealing
   * them in next round) and declare any ledger effects. `ctx.players` already includes the joiner. Omit for
   * a match-mode game, or a table game that needs no per-join bookkeeping.
   */
  onJoin?(ctx: GameContext<Config>, state: State, playerId: string): ApplyResult<State>;
  /**
   * Table mode only: a player left their seat mid-session. Optional — settle them out (release their open
   * holds, cash out) and declare ledger effects. `ctx.players` already excludes the leaver. Omit if leaving
   * needs no bookkeeping.
   */
  onLeave?(ctx: GameContext<Config>, state: State, playerId: string): ApplyResult<State>;
  /**
   * When the session should next wake this game, in ms since the epoch, or null for never. Pure, and declared
   * together with {@link onWake}. Optional: a model with neither runs only when a player acts.
   *
   * Asked after every change to the state: `init`, `apply`, `onJoin`, `onLeave` and `onWake`. The session arms one
   * alarm at the earlier of this and the match deadline, in match and table modes, and hibernates until it fires.
   * This is a schedule, not a tick loop: each wake is a billed request.
   */
  nextWakeAt?(ctx: GameContext<Config>, state: State): number | null;
  /**
   * The time {@link nextWakeAt} named has come. Advance the state as `apply` does, with no player behind it: draw
   * randomness, declare ledger effects. In a match, {@link isComplete} is then asked as it is after an action.
   *
   * - **Judge the time by `ctx.now`.** A wake can run late. Return the state unchanged when nothing is due.
   * - **Move the schedule on.** Afterwards {@link nextWakeAt} must be null or later than the time just handled, or
   *   the wake counts as failed. Handle one due moment per wake; overdue ones run in order, one call each, and all
   *   of them run before a player's action, join or leave is applied.
   * - **Build ledger refs from `ctx.sessionId` and the state**, never from `ctx.now`. A wake that fails saves no
   *   state and runs again with the same state, random stream and `ctx.now`, so the same refs settle once.
   *
   * - **Declare a `capture` before the `credit` it pays for.** If the wake is given up on half way, a stake is then
   *   never paid out without being collected. A hold the wake placed is released.
   *
   * A failed wake is retried five times with growing delays, and no action, join or leave is accepted meanwhile.
   * After that the session is abandoned: a match through {@link onAbandon}, a table through {@link onLeave}.
   */
  onWake?(ctx: GameContext<Config>, state: State): ApplyResult<State>;
  /**
   * Match mode only: the active match is ending unfinished, for `reason`. Say how to settle it. Pure, and optional:
   * without it the match ends and no ledger changes.
   *
   * **A match that holds stakes needs this.** A ledger hold never expires, so a stake nobody releases stays held.
   * The effects settle before the session turns terminal, and are replayed with the same refs if that fails.
   * A dropped connection is not abandonment and never reaches here. A table settles each seat through
   * {@link onLeave} instead.
   */
  onAbandon?(ctx: GameContext<Config>, state: State, reason: AbandonReason): AbandonResult;
}

/** The registry: game `kind` → its model. Populated with the built-ins and any {@link registerGameModel} adds. */
const registry = new Map<string, GameModel>();

/**
 * Register a game model, making its `kind` resolvable by every session. Called at module load — the worker
 * entry and the DO share one isolate, so a model registered when the worker imports is present by the time
 * the DO handles a request. Re-registering the same `kind` replaces it (last write wins), which is what
 * lets an adopter override a built-in.
 */
export function registerGameModel(model: GameModel): void {
  registry.set(model.kind, model);
}

/** The model for a `kind`, or undefined if none is registered. */
export function resolveModel(kind: string): GameModel | undefined {
  return registry.get(kind);
}

/** Every registered model's `kind`, for config validation and error messages. */
export function registeredKinds(): string[] {
  return [...registry.keys()];
}

/** The fewest / most players a model allows, with the shared default of 2 and no upper bound. */
export function playerBounds(model: GameModel): { min: number; max: number } {
  return { min: model.minPlayers ?? 2, max: model.maxPlayers ?? Number.POSITIVE_INFINITY };
}
