// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DurableObject } from "cloudflare:workers";
import type { D1Database } from "@cloudflare/workers-types";
import { clientError } from "@pithy-sh/core/src/error/client";
import {
  fromZodError,
  InternalError,
  messageOf,
  PithyError,
  ValidationError,
} from "@pithy-sh/core/src/error/pithyError";
import { negotiateSubprotocol, SUBPROTOCOL_HEADER } from "@pithy-sh/core/src/http/subprotocol";
import type { Logger } from "@pithy-sh/core/src/logger/logger";
import { createWorkerLogger } from "@pithy-sh/core/src/logger/worker";
import type { MultiplayerResult } from "../data/result";
import { sessionIndex } from "../data/sessionStore";
import { resultStore } from "../data/store";
import { multiplayerDatabase } from "../data/tables";
import "../game/builtins";
import {
  MultiplayerGameNotFoundError,
  MultiplayerInvalidTransitionError,
  MultiplayerNotAMemberError,
  MultiplayerSessionFullError,
  MultiplayerSessionNotFoundError,
} from "../error/errors";
import { applyLedgerEffects, holdsResolvedBy, type LedgerEffect } from "../game/effects";
import { type GameContext, type GameModel, type ResolveResult, resolveModel } from "../game/model";
import { createRngState, type RandomSource, randomSource } from "../game/random";
import { type AbandonJudgment, judgeAbandonment } from "./abandonment";
import { ClientFrame, encodeErrorFrame, encodeStateFrame, MULTIPLAYER_SOCKET_VERSIONS } from "./frames";
import { multiplayerPeers } from "./peers";
import { OPERATOR_CLOSE_SOCKET_REASON, RPC_ERROR_PREFIX, USER_HEADER } from "./protocol";
import { MAX_WAKE_RETRIES, nextAlarmAt, plannedWake, retryDelay } from "./schedule";
import {
  everJoined,
  type GameSnapshot,
  isTerminal,
  type SessionEnding,
  SessionMeta,
  SocketAttachment,
  type WakeRetry,
} from "./state";
import type { SessionInspection, SessionOutcome, SessionView } from "./view";

/** The Worker env a session DO reads — the app `DB` database it writes its terminal result to. */
export interface MultiplayerSessionEnv {
  DB: D1Database;
}

const META_KEY = "meta";
const OUTCOME_KEY = "outcome";
const MODEL_STATE_KEY = "modelState";
/** Where an operator close records its idempotency key — one per session, because a session closes once. */
const OPERATOR_CLOSE_KEY = "operatorClose";

/** What a management client's close left in storage: the key it was sent with, and when. */
interface OperatorCloseRecord {
  idempotencyKey: string;
  at: number;
  /** The close finished with nobody to tell, after the request that asked for it failed. Cleared by its retry. */
  unanswered?: true;
}

/**
 * How long after an ending starts the alarm takes it over, in case the object is lost before the attempt records
 * that it failed.
 */
const ENDING_GRACE_MS = 30_000;

/** What a management client's close answers: the session as it now stands, and whether this call closed it. */
export interface OperatorCloseOutcome {
  session: SessionInspection;
  replayed: boolean;
}

/**
 * Any failure as a `PithyError`, so the log record carries a typed payload — code, message, and the cause text in
 * `detail` — instead of a stringified throw. A `PithyError` keeps its own code; anything else, such as a bare D1
 * error, has no meaningful public code, so it becomes `core/internal` (CLAUDE.md §Errors).
 */
function asPithyError(error: unknown, message: string): PithyError {
  if (error instanceof PithyError) return error;
  return new InternalError({ message, detail: messageOf(error) }, { cause: error });
}

/**
 * The game's model could not say how a match ends: it is not registered, its stored state no longer reads, or its
 * own code threw. Raised before anything settles, and no retry changes it until a deploy does.
 */
class ModelFault extends InternalError {
  constructor(cause: unknown) {
    super({ message: "The game's model could not end the match.", detail: messageOf(cause) }, { cause });
  }
}

/** Whether an ending failed for a reason only a deploy or an operator can change, rather than on an outage. */
function needsOperator(error: unknown): boolean {
  return error instanceof ModelFault || (error instanceof PithyError && error.payload.code.startsWith("ledger/"));
}

/**
 * One error, as a frame on a player's socket. Every error the socket sends is built here, and the payload
 * goes through core's `clientError` — the same projection the HTTP codec encodes through, because a socket
 * carries the error to the same browser an HTTP body would. `action` and `detail` are an operator's, and
 * this transport has no operator on the other end of it.
 *
 * A `PithyError` is required rather than a loose shape on purpose: the frame cannot be hand-written, so
 * there is no second definition of what a client may read.
 */
function errorFrame(error: PithyError): string {
  return encodeErrorFrame(clientError(error.payload));
}

/** A socket's attachment, read through its schema; null for a socket that carries none or a corrupt one. */
function attachmentOf(ws: WebSocket): SocketAttachment | null {
  const parsed = SocketAttachment.safeParse(ws.deserializeAttachment());
  return parsed.success ? parsed.data : null;
}

/**
 * One authoritative game session — Pithy's first Durable Object, and entirely game-agnostic.
 *
 * The session owns everything a relay cannot: membership bound to an authenticated user id (never
 * client-asserted), a lifecycle, hidden per-player state, alarm-driven wakes and a deadline, a durable D1 result, and
 * a one-way leaderboard publish. What a *game* is — how a move validates, how state advances, when it ends,
 * who wins, and what each player may see — lives entirely behind a {@link GameModel} resolved from the
 * registry by the game's `kind`. Swapping `commit-reveal` for `sequential`, or an adopter's own model,
 * changes nothing in this object.
 *
 * Platform discipline (the acceptance criteria): the WebSocket Hibernation API only (never `ws.accept()`);
 * no timers (the game's wakes and the match deadline share one alarm, at an absolute ms-epoch time); in-memory state reset on wake (every
 * handler reads storage fresh); and idempotent terminal transitions (a retry re-reads a terminal phase and
 * no-ops; the D1 write is a no-op on conflict).
 */
export class MultiplayerSession extends DurableObject<MultiplayerSessionEnv> {
  /**
   * The session's own logger. `c.var.log` belongs to a `fetch` — a DO method called over RPC, and an alarm
   * that fires with no caller at all, have no request to take one from — so the object builds its own, the
   * way the support inbound handler does. The name scopes every record to this capability.
   */
  private readonly log: Logger = createWorkerLogger({ name: "multiplayer:session" });

  /**
   * The tail of the transitions queued on this object. Every transition — a create, a join, an action, a leave, a
   * close, a management client's close, the alarm — starts only once the one before it has settled.
   * Input gates hold across storage calls and nothing else, and a transition also awaits D1 — the index row, the
   * result, the ledger — so without this two joins could each read one roster, each take its last seat, and each be
   * told they got in. In memory only, which is enough: an object hibernates idle, with nothing queued.
   */
  private transitions: Promise<unknown> = Promise.resolve();

  /** Run `transition` after every transition queued before it, whether that one succeeded or threw. */
  private serially<T>(transition: () => Promise<T>): Promise<T> {
    const next = this.transitions.then(transition, transition);
    this.transitions = next.catch(() => undefined);
    return next;
  }

  /** The DO's own id is the session id — stable, unguessable, and the D1 result's natural key. */
  private get sessionId(): string {
    return this.ctx.id.toString();
  }

  private async loadMeta(): Promise<SessionMeta | undefined> {
    const raw = await this.ctx.storage.get(META_KEY);
    return raw === undefined ? undefined : SessionMeta.parse(raw);
  }

  private async loadOutcome(): Promise<SessionOutcome | null> {
    const raw = await this.ctx.storage.get(OUTCOME_KEY);
    return raw === undefined ? null : (raw as SessionOutcome);
  }

  /** Resolve the game's model, or fail if its `kind` isn't registered (a stored game whose model was removed). */
  private model(meta: SessionMeta): GameModel {
    const model = resolveModel(meta.game.kind);
    if (!model) {
      throw new MultiplayerGameNotFoundError({
        detail: `Session ${this.sessionId}: no model for kind "${meta.game.kind}".`,
      });
    }
    return model;
  }

  /**
   * The context a model gets — its validated config, the roster, the clock, and a seeded RNG — plus the
   * `rng` handle the DO reads back to persist the advanced cursor. A model that draws randomness advances
   * the cursor; the caller stores `meta.rng.cursor = rng.spent()` so the stream never repeats.
   */
  private makeContext(
    meta: SessionMeta,
    model: GameModel,
    now: number = Date.now(),
  ): { ctx: GameContext<unknown>; rng: RandomSource & { spent(): number } } {
    const rng = randomSource(meta.rng);
    const ctx: GameContext<unknown> = {
      sessionId: this.sessionId,
      config: model.config.parse(meta.game.rules),
      players: meta.members,
      now,
      random: rng,
    };
    return { ctx, rng };
  }

  /** The persisted model state, validated on read, or undefined before play begins. */
  private async loadModelState(model: GameModel): Promise<unknown> {
    const raw = await this.ctx.storage.get(MODEL_STATE_KEY);
    return raw === undefined ? undefined : model.state.parse(raw);
  }

  /** When `model` wants waking next from `state`, or null for a model that does not keep time. */
  private nextWake(model: GameModel, ctx: GameContext<unknown>, state: unknown): number | null {
    if (!model.nextWakeAt || !model.onWake) return null;
    return plannedWake(model.nextWakeAt(ctx, state));
  }

  /** Store the session's metadata, with the game's state when it moved, and set the alarm to match. */
  private async commit(meta: SessionMeta, moved?: { state: unknown }): Promise<void> {
    await this.ctx.storage.put({ [META_KEY]: meta, ...(moved ? { [MODEL_STATE_KEY]: moved.state } : {}) });
    await this.arm(meta);
  }

  /** Point the one alarm at whatever the session waits for next, writing only when that changed. */
  private async arm(meta: SessionMeta): Promise<void> {
    const at = nextAlarmAt(meta);
    const armed = await this.ctx.storage.getAlarm();
    if (at === armed) return;
    if (at === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(at);
  }

  /**
   * Settle a wake's or an ending's effects so that a retry can repeat them. `attempt` is the record on `meta` the
   * retry will read. It is stored before the first effect, naming every hold that may be resolved, so an object lost
   * half way replays rather than fails; afterwards it names the ones that were.
   */
  private async settle(
    meta: SessionMeta,
    attempt: WakeRetry,
    effects: readonly LedgerEffect[],
    options: { settlingOut?: boolean } = {},
  ): Promise<void> {
    if (effects.length === 0) return;
    const { ledger } = multiplayerPeers();
    // Refused here, before the record names a hold that was never placed and that nothing could release.
    if (ledger === undefined) return applyLedgerEffects(this.env.DB, effects, ledger);
    const resolvedHolds = new Set(attempt.resolvedHolds);
    attempt.resolvedHolds = [...new Set([...attempt.resolvedHolds, ...holdsResolvedBy(effects)])];
    const placed = effects.flatMap((effect) => (effect.op === "hold" ? [effect.ref] : []));
    if (placed.length > 0) attempt.placedHolds = [...new Set([...(attempt.placedHolds ?? []), ...placed])];
    await this.ctx.storage.put(META_KEY, meta);
    try {
      await applyLedgerEffects(this.env.DB, effects, ledger, { ...options, resolvedHolds });
    } finally {
      attempt.resolvedHolds = [...resolvedHolds];
    }
  }

  /** The redacted view for one player — the only shape that ever leaves the object. */
  private async snapshot(userId: string): Promise<SessionView> {
    const meta = await this.loadMeta();
    if (!meta) throw new MultiplayerSessionNotFoundError({ detail: `Session ${this.sessionId} has no metadata.` });
    const model = this.model(meta);
    const outcome = await this.loadOutcome();
    const modelState = await this.loadModelState(model);
    const terminal = isTerminal(meta.phase);
    const state =
      modelState === undefined ? null : model.redact(this.makeContext(meta, model).ctx, modelState, userId, terminal);
    return {
      sessionId: meta.sessionId,
      gameKey: meta.game.key,
      kind: meta.game.kind,
      phase: meta.phase,
      players: meta.members,
      outcome,
      state,
      // Commit always; reveal the seed only once terminal, so a player can verify every draw after the fact.
      fairness: { seedHash: meta.rng.seedHash, seed: terminal ? meta.rng.seed : null },
    };
  }

  /**
   * The session's metadata, for a caller it admits — and a `not_a_member` 403 for anyone else, judged before
   * anything else about the session is said. The view, an action and a close admit a current member; the
   * result and a leave, with `former`, admit anyone who ever joined. Every RPC and socket frame that names a
   * player goes through here, so a session answers one way however it is asked. The socket upgrade judges
   * the same roster in `fetch`, where the answer is a plain response rather than a thrown error.
   */
  private async memberMeta(userId: string, verb: string, options: { former?: boolean } = {}): Promise<SessionMeta> {
    const meta = await this.loadMeta();
    if (!meta) throw new MultiplayerSessionNotFoundError({ detail: `${verb}: session ${this.sessionId} not found.` });
    const admitted = options.former ? everJoined(meta) : meta.members;
    if (!admitted.includes(userId)) {
      throw new MultiplayerNotAMemberError({
        action: options.former
          ? "Only a player who joined this session can do this."
          : "Only a current member of this session can do this.",
        detail: `${verb}: ${userId} is not ${options.former ? "a player in" : "a member of"} ${this.sessionId}.`,
      });
    }
    return meta;
  }

  /**
   * What a player who already left is answered with: the session's identity and phase, and nothing live.
   * A repeated leave stays idempotent without becoming a way to watch a table the player has left.
   * The outcome stays null even once the session has ended: a former player reads how it ended from `/result`.
   */
  private departedView(meta: SessionMeta): SessionView {
    return {
      sessionId: meta.sessionId,
      gameKey: meta.game.key,
      kind: meta.game.kind,
      phase: meta.phase,
      players: [],
      outcome: null,
      state: null,
      fairness: { seedHash: meta.rng.seedHash, seed: null },
    };
  }

  // --- RPC surface: the authenticated Hono handler calls these, passing the AuthContext user id ---

  /**
   * Run an RPC method body, converting a thrown `PithyError` into a bare Error whose message carries the
   * JSON payload (behind {@link RPC_ERROR_PREFIX}) so it survives the RPC boundary. The route revives it;
   * the WebSocket handler calls the internal `apply*` methods directly and keeps the real `PithyError`.
   */
  private async guard<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof PithyError) throw new Error(RPC_ERROR_PREFIX + JSON.stringify(error.payload));
      throw error;
    }
  }

  /** Create the session (RPC entry). */
  async create(game: GameSnapshot, creatorUserId: string): Promise<SessionView> {
    return this.guard(() => this.serially(() => this.applyCreate(game, creatorUserId)));
  }

  /** Join the session (RPC entry). */
  async join(userId: string): Promise<SessionView> {
    return this.guard(() => this.serially(() => this.applyJoin(userId)));
  }

  /** Take a game action (RPC entry) — a commit, a move, whatever the game's model defines. */
  async action(userId: string, payload: unknown): Promise<SessionView> {
    return this.guard(() => this.serially(() => this.applyAction(userId, payload)));
  }

  /** Leave a table seat (RPC entry, table mode). */
  async leave(userId: string): Promise<SessionView> {
    return this.guard(() => this.serially(() => this.applyLeave(userId)));
  }

  /** Close a table (RPC entry, table mode). */
  async close(userId: string): Promise<SessionView> {
    return this.guard(() => this.serially(() => this.applyClose(userId)));
  }

  /** The redacted view for the authenticated player, who must be a current member (RPC entry). */
  async view(userId: string): Promise<SessionView> {
    return this.guard(() => this.applyView(userId));
  }

  /**
   * The durable result once the session is terminal, or null while it is still live (RPC entry). Read only
   * by someone who ever joined: the result row names the members at the end, so a player who left a table
   * is admitted by the session's own record instead.
   */
  async result(userId: string): Promise<MultiplayerResult | null> {
    return this.guard(async () => {
      await this.memberMeta(userId, "Result", { former: true });
      return (await resultStore(this.env.DB).get(this.sessionId)) ?? null;
    });
  }

  /**
   * The user ids with a live (hibernatable) WebSocket right now — read from each socket's attachment, not
   * memory, so it is correct across hibernation. Presence, and the seam a test uses to prove the Hibernation
   * API is in play.
   */
  connectedUserIds(): string[] {
    return this.ctx
      .getWebSockets()
      .map((ws) => attachmentOf(ws)?.userId)
      .filter((id): id is string => Boolean(id));
  }

  /** The live view, for a current member only. */
  private async applyView(userId: string): Promise<SessionView> {
    await this.memberMeta(userId, "View");
    return this.snapshot(userId);
  }

  /** Create the session. Called once, by the authenticated creator, who becomes its first member. */
  private async applyCreate(game: GameSnapshot, creatorUserId: string): Promise<SessionView> {
    const now = Date.now();
    if (await this.loadMeta()) {
      throw new MultiplayerInvalidTransitionError({ detail: `Session ${this.sessionId} already exists.` });
    }
    const meta: SessionMeta = {
      sessionId: this.sessionId,
      game,
      // A table opens for play immediately (the creator takes the first seat); a match waits for its roster.
      phase: game.mode === "table" ? "active" : "open",
      members: [creatorUserId],
      joined: [creatorUserId],
      createdAt: now,
      deadline: null,
      // Mint the provably-fair seed now and commit its hash, before any player can act.
      rng: await createRngState(),
    };
    let dealt: { state: unknown } | undefined;
    if (game.mode === "table") {
      // Initialize the table's model state now, with the creator seated.
      const model = this.model(meta);
      const { ctx, rng } = this.makeContext(meta, model, now);
      dealt = { state: model.init(ctx) };
      meta.rng.cursor = rng.spent();
      meta.wakeAt = this.nextWake(model, ctx, dealt.state);
    }
    // Indexed first, so a session the index cannot record is never created: it would be in flight and unlisted.
    await this.index(meta);
    await this.commit(meta, dealt);
    return this.snapshot(creatorUserId);
  }

  /**
   * Join as the authenticated player. Idempotent for an existing member. When the roster fills, the model's
   * initial state is built, the phase advances to `active`, and the alarm is armed for the game's first wake or
   * its `turnTimeoutMs` deadline, whichever is sooner.
   */
  private async applyJoin(userId: string): Promise<SessionView> {
    const meta = await this.loadMeta();
    if (!meta) throw new MultiplayerSessionNotFoundError({ detail: `Join: session ${this.sessionId} not found.` });
    if (meta.members.includes(userId)) return this.snapshot(userId);
    const now = Date.now();
    await this.runDueWakes(meta, now);
    if (isTerminal(meta.phase)) {
      throw new MultiplayerInvalidTransitionError({ detail: `Join: session ${this.sessionId} is ${meta.phase}.` });
    }
    if (meta.members.length >= meta.game.players) {
      throw new MultiplayerSessionFullError({
        detail: `Join: session ${this.sessionId} already has ${meta.game.players} ${meta.game.mode === "table" ? "seats" : "players"}.`,
      });
    }

    this.requireCaughtUp(meta, now);

    const before = { members: [...meta.members], joined: meta.joined };
    meta.members.push(userId);
    meta.joined = everJoined(meta);
    let dealt: { state: unknown } | undefined;
    if (meta.game.mode === "table") {
      // A table is already active; the player takes an open seat and the model deals them in.
      const model = this.model(meta);
      const { ctx, rng } = this.makeContext(meta, model, now);
      let state = await this.loadModelState(model);
      let effects: readonly LedgerEffect[] = [];
      if (model.onJoin) {
        const seated = model.onJoin(ctx, state, userId);
        state = seated.state;
        effects = seated.effects ?? [];
      }
      const wakeAt = this.nextWake(model, ctx, state);
      await applyLedgerEffects(this.env.DB, effects, multiplayerPeers().ledger);
      meta.wakeAt = wakeAt;
      meta.rng.cursor = rng.spent();
      // What settled is saved at once, with its schedule. The roster follows when the index has it.
      if (model.onJoin) await this.commit({ ...meta, ...before }, { state });
    } else if (meta.members.length === meta.game.players) {
      // A match's roster just filled — start play.
      const model = this.model(meta);
      const { ctx, rng } = this.makeContext(meta, model, now);
      dealt = { state: model.init(ctx) };
      meta.rng.cursor = rng.spent(); // persist any randomness init drew (a shuffle, an opening roll)
      meta.wakeAt = this.nextWake(model, ctx, dealt.state);
      meta.phase = "active";
      if (meta.game.turnTimeoutMs !== null) meta.deadline = now + meta.game.turnTimeoutMs;
    }
    await this.index(meta);
    await this.commit(meta, dealt);
    await this.broadcast();
    return this.snapshot(userId);
  }

  /**
   * Apply the authenticated player's action. Legal only while `active` and only for a member; the game's
   * model validates the action itself (an illegal move never persists). When the model reports the game
   * complete, the session resolves. Wakes already due run first, so the action meets the game as it stands now.
   */
  private async applyAction(userId: string, payload: unknown): Promise<SessionView> {
    const meta = await this.memberMeta(userId, "Action");
    const now = Date.now();
    await this.runDueWakes(meta, now);
    if (meta.phase !== "active") {
      const reason = meta.phase === "open" ? "still waiting for players" : `over (${meta.phase})`;
      throw new MultiplayerInvalidTransitionError({
        message: `You can't act — the session is ${reason}.`,
        detail: `Action: session ${this.sessionId} is in phase ${meta.phase}.`,
      });
    }

    this.requireCaughtUp(meta, now);

    const model = this.model(meta);
    const { ctx, rng } = this.makeContext(meta, model, now);
    const state = await this.loadModelState(model);
    // A model that declares its action's shape has every action checked against it first, so a malformed one
    // is the caller's `validation/invalid_input` — judged after membership and phase, like a validator after
    // its guards. The check is a gate and nothing more: `apply` gets the payload as it was sent, never the
    // parsed output. Every `apply` parses its own input, and a schema with a transform produces an output
    // that is not valid input again, so handing it the output would refuse a legal move.
    if (model.action) {
      const parsed = model.action.safeParse(payload);
      if (!parsed.success) {
        throw fromZodError(parsed.error, {
          message: "That action is not one this game accepts.",
          detail: `Action: ${userId} sent a malformed ${meta.game.kind} action to ${this.sessionId}.`,
        });
      }
    }
    const { state: next, effects } = model.apply(ctx, state, userId, payload);

    // A match ends when the model reports the game complete. A table never ends on a completed round — the
    // model loops rounds internally and settles each via effects; the table ends only on close or empty.
    const complete = meta.game.mode === "match" && model.isComplete(ctx, next);
    // A result the model cannot compute refuses the action here, before anything has settled.
    if (complete) model.resolve(ctx, next);
    const wakeAt = complete ? null : this.nextWake(model, ctx, next);

    // Settle the action's ledger effects (a bet's hold) BEFORE committing the new state: a hold the player
    // cannot cover throws here, so the action is rejected and the game state never advances.
    await applyLedgerEffects(this.env.DB, effects ?? [], multiplayerPeers().ledger);
    meta.rng.cursor = rng.spent(); // persist any randomness the action drew (a dice roll, a card draw)
    meta.wakeAt = wakeAt;
    if (complete) {
      await this.endNow(meta, { kind: "resolve" }, now, { state: next });
    } else {
      await this.commit(meta, { state: next });
      await this.broadcast();
    }
    return this.snapshot(userId);
  }

  /**
   * Leave a table seat (table mode only). The model settles the leaver out (releasing their open holds via
   * effects) and their sockets close; when the last player leaves, the table closes. A player who already
   * left gets the departed view, never the live one, and anyone who never joined a `not_a_member` 403.
   */
  private async applyLeave(userId: string): Promise<SessionView> {
    const meta = await this.memberMeta(userId, "Leave", { former: true });
    if (meta.game.mode !== "table") {
      throw new MultiplayerInvalidTransitionError({
        message: "You can only leave a table.",
        detail: `Leave on a ${meta.game.mode} session.`,
      });
    }
    if (!meta.members.includes(userId)) return this.departedView(meta);
    const now = Date.now();
    await this.runDueWakes(meta, now);
    if (isTerminal(meta.phase)) return this.snapshot(userId);
    this.requireCaughtUp(meta, now);

    // Record everyone before the leaver drops out of `members`: a session from before the record existed
    // has none, and this is the last moment it can still name them.
    meta.joined = everJoined(meta);
    const before = { members: meta.members };
    meta.members = meta.members.filter((member) => member !== userId);
    const model = this.model(meta);
    const { ctx, rng } = this.makeContext(meta, model, now); // ctx.players already excludes the leaver
    let state = await this.loadModelState(model);
    let effects: readonly LedgerEffect[] = [];
    if (model.onLeave) {
      const settled = model.onLeave(ctx, state, userId);
      state = settled.state;
      effects = settled.effects ?? [];
    }
    const emptied = meta.members.length === 0;
    const wakeAt = emptied ? null : this.nextWake(model, ctx, state);
    await applyLedgerEffects(this.env.DB, effects, multiplayerPeers().ledger);
    meta.rng.cursor = rng.spent();
    meta.wakeAt = wakeAt;

    if (emptied) {
      await this.endNow(meta, { kind: "close" }, now, { state });
    } else {
      // What settled is saved at once, with its schedule. The roster follows when the index has it.
      if (model.onLeave) await this.commit({ ...meta, ...before }, { state });
      await this.index(meta);
      await this.commit(meta);
    }
    // The leaver is no longer a member, so their sockets go with the seat; broadcast skips them regardless.
    for (const ws of this.ctx.getWebSockets(userId)) {
      try {
        ws.close(1000, "You left the table.");
      } catch {
        // Already closing — ignore.
      }
    }
    await this.broadcast();
    return this.snapshot(userId);
  }

  /** Close a table (table mode only), ending the session. Idempotent once terminal. */
  private async applyClose(userId: string): Promise<SessionView> {
    const meta = await this.memberMeta(userId, "Close");
    if (meta.game.mode !== "table") {
      throw new MultiplayerInvalidTransitionError({
        message: "You can only close a table.",
        detail: `Close on a ${meta.game.mode} session.`,
      });
    }
    if (isTerminal(meta.phase)) return this.snapshot(userId);
    // A bet still open on the table is released, as each player leaving would release theirs, never held forever.
    // A table already ending finishes the ending it has, and one with a due wake settles that before anyone is refunded.
    const now = Date.now();
    await this.runDueWakes(meta, now);
    if (isTerminal(meta.phase)) return this.snapshot(userId);
    if (!meta.ending) this.requireCaughtUp(meta, now);
    const failed = meta.ending
      ? await this.attemptEnding(meta, meta.ending)
      : await this.end(meta, { kind: "close" }, now);
    if (failed) throw failed.failure;
    return this.snapshot(userId);
  }

  // --- The index of sessions in flight ---

  /** Write this live session's row in the index: its game, phase and players as they stand. */
  private async index(meta: SessionMeta): Promise<void> {
    if (isTerminal(meta.phase)) return;
    await sessionIndex(multiplayerDatabase(this.env.DB)).put({
      sessionId: meta.sessionId,
      gameKey: meta.game.key,
      phase: meta.phase === "open" ? "open" : "active",
      players: meta.members,
      openedAt: new Date(meta.createdAt),
    });
  }

  // --- The management surface: what a control-plane route reads and acts through ---

  /** The session as a management client reads it (RPC entry). Never the game's state. */
  async inspect(): Promise<SessionInspection> {
    return this.guard(() => this.applyInspect());
  }

  /**
   * Close a session in flight on a management client's word (RPC entry). It records no result. Idempotent by the
   * key: a retry with the key that closed it answers `replayed: true` and changes nothing.
   */
  async closeByOperator(idempotencyKey: string, reason: string): Promise<OperatorCloseOutcome> {
    return this.guard(() => this.serially(() => this.applyOperatorClose(idempotencyKey, reason)));
  }

  private async applyInspect(): Promise<SessionInspection> {
    const meta = await this.loadMeta();
    if (!meta) throw new MultiplayerSessionNotFoundError({ detail: `Inspect: session ${this.sessionId} not found.` });
    const connected = new Set(this.connectedUserIds());
    return {
      sessionId: meta.sessionId,
      gameKey: meta.game.key,
      kind: meta.game.kind,
      mode: meta.game.mode,
      phase: meta.phase,
      players: meta.members,
      joined: everJoined(meta),
      connected: meta.members.filter((member) => connected.has(member)),
      openedAt: new Date(meta.createdAt).toISOString(),
      deadline: meta.deadline === null ? null : new Date(meta.deadline).toISOString(),
      outcome: await this.loadOutcome(),
    };
  }

  /**
   * End the session with no result. A table settles each seated player out first, exactly as their leaving would,
   * and an active match settles through its model's `onAbandon`, so a stake is released rather than held forever.
   * Then the session leaves the index and turns `abandoned`, its last state frame carries the reason to every
   * member, and their sockets close.
   *
   * A close that fails half way is finished by the alarm, and the first retry with its key is answered as the close
   * it asked for. A session already ending some other way finishes that ending first, and the close replaces it only when
   * the ledger refuses it or the model cannot decide it, which no retry would change. A wake waiting for its retry
   * gets one more attempt, so a payment it half made is finished rather than refunded over.
   */
  private async applyOperatorClose(idempotencyKey: string, reason: string): Promise<OperatorCloseOutcome> {
    const meta = await this.loadMeta();
    if (!meta) throw new MultiplayerSessionNotFoundError({ detail: `Close: session ${this.sessionId} not found.` });
    const recorded = (await this.ctx.storage.get(OPERATOR_CLOSE_KEY)) as OperatorCloseRecord | undefined;
    if (recorded?.idempotencyKey === idempotencyKey) {
      if (recorded.unanswered) await this.answered(recorded);
      return { session: await this.applyInspect(), replayed: recorded.unanswered !== true };
    }
    if (meta.wakeRetry && !meta.ending) await this.wake(meta, Date.now(), { closing: true });
    if (meta.ending && meta.ending.reason !== "operator") {
      const failed = await this.attemptEnding(meta, meta.ending);
      if (failed && !needsOperator(failed.failure)) throw failed.failure;
    }
    if (isTerminal(meta.phase)) {
      throw new MultiplayerInvalidTransitionError({
        message: "That session is not in flight.",
        detail: `Operator close: session ${this.sessionId} is already ${meta.phase}.`,
      });
    }

    const now = Date.now();
    await this.endNow(meta, { kind: "abandon", reason: "operator", operator: { idempotencyKey, reason } }, now);
    await this.answered({ idempotencyKey, at: now });
    return { session: await this.applyInspect(), replayed: false };
  }

  /** Record that a management client has been told its close happened, so its key is a replay from here on. */
  private async answered({ idempotencyKey, at }: OperatorCloseRecord): Promise<void> {
    await this.ctx.storage.put(OPERATOR_CLOSE_KEY, { idempotencyKey, at } satisfies OperatorCloseRecord);
  }

  // --- Endings: decided once, recorded, then attempted until they finish ---

  /**
   * End the session. The decision is stored before anything settles, and from then on the session accepts nothing
   * else, so a failure part way can never leave play running over a stake already paid. Returns what
   * {@link attemptEnding} does; the alarm finishes an ending that failed.
   */
  private async end(
    meta: SessionMeta,
    how: Pick<SessionEnding, "kind" | "reason" | "operator">,
    now: number,
    moved?: { state: unknown },
  ): Promise<{ failure: unknown } | null> {
    // An ending this one replaces may have settled something already; its record says what.
    const before = meta.ending ?? meta.wakeRetry;
    const ending: SessionEnding = {
      ...how,
      failures: 0,
      now: meta.ending?.now ?? now,
      retryAt: now + ENDING_GRACE_MS,
      resolvedHolds: before?.resolvedHolds ?? [],
      placedHolds: before?.placedHolds,
      settledSeats: meta.ending?.settledSeats ?? [],
    };
    if (!meta.ending && meta.wakeRetry) {
      this.halfSettled(meta, "session ended over a half-settled wake", meta.wakeRetry.resolvedHolds);
    }
    meta.ending = ending;
    await this.commit(meta, moved);
    return this.attemptEnding(meta, ending);
  }

  /** Put a wake that settled some of its payments, and never will the rest, in front of an operator. */
  private halfSettled(meta: SessionMeta, message: string, resolvedHolds: readonly string[]): void {
    if (resolvedHolds.length === 0) return;
    this.log.error(message, {
      session: meta.sessionId,
      game: meta.game.key,
      error: new InternalError({
        message: "A wake settled some of its payments, and the rest will never settle.",
        action: "Compare the session's ledger entries with the game's rules, and correct the balances by hand.",
        detail: `Holds it may have released or captured: ${resolvedHolds.join(", ")}.`,
      }),
    });
  }

  /** {@link end}, for a caller who is waiting on the answer: a failed attempt is theirs to hear about. */
  private async endNow(...args: Parameters<MultiplayerSession["end"]>): Promise<void> {
    const failed = await this.end(...args);
    if (failed) throw failed.failure;
  }

  /**
   * One attempt at a recorded ending: settle it, write its result, drop it from the index, and only then turn the
   * session terminal. Each step is idempotent, so a transient failure leaves a live session that the next attempt
   * ends the same way, never a terminal one with no result or still listed as in flight.
   *
   * A failure is logged, stored with when to retry, and returned. This throws only when the object's own storage
   * failed, so nothing was recorded and the platform's alarm retry is what is left.
   */
  private async attemptEnding(meta: SessionMeta, ending: SessionEnding): Promise<{ failure: unknown } | null> {
    let outcome: SessionOutcome;
    try {
      outcome = await this.settleEnding(meta, ending);
      if (ending.reason !== "operator") await this.writeResult(meta, outcome);
      await sessionIndex(multiplayerDatabase(this.env.DB)).remove(meta.sessionId);
    } catch (error) {
      ending.failures += 1;
      ending.retryAt = Date.now() + retryDelay(ending.failures);
      await this.commit(meta);
      this.log.error("session ending failed", {
        session: meta.sessionId,
        ending: ending.reason ?? ending.kind,
        failures: ending.failures,
        error: asPithyError(error, "The session could not be ended."),
      });
      return { failure: error };
    }

    meta.phase = outcome.status;
    meta.deadline = null;
    meta.wakeAt = null;
    delete meta.wakeRetry;
    delete meta.ending;
    await this.ctx.storage.put({
      [META_KEY]: meta,
      [OUTCOME_KEY]: outcome,
      ...(ending.operator
        ? {
            [OPERATOR_CLOSE_KEY]: {
              idempotencyKey: ending.operator.idempotencyKey,
              at: ending.now,
              unanswered: true,
            } satisfies OperatorCloseRecord,
          }
        : {}),
    });
    await this.ctx.storage.deleteAlarm();
    // Best-effort, and last: a leaderboard publish must never fail the action that resolved the game, the
    // same way the audit-emit seam is non-fatal by contract (CLAUDE.md §Security).
    await this.publishResult(meta, outcome);
    await this.broadcast();
    if (!ending.operator) return null;
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, OPERATOR_CLOSE_SOCKET_REASON);
      } catch {
        // Already closing — ignore.
      }
    }
    return null;
  }

  /** Settle what an ending owes, and say how the session ended. */
  private async settleEnding(meta: SessionMeta, ending: SessionEnding): Promise<SessionOutcome> {
    const unscored = { scores: null, winnerUserId: null, draw: false, resolvedAt: ending.now };
    if (meta.game.mode === "table") {
      await this.settleOut(meta, ending);
    } else if (meta.phase === "active") {
      const result = await this.settleMatch(meta, ending);
      if (result) {
        await this.settle(meta, ending, result.effects ?? []);
        return { status: "resolved", ...result.outcome, resolvedAt: ending.now };
      }
    }
    // A hold placed by a wake that never succeeded is in no state the model has seen, so only this can release it.
    const orphaned = (ending.placedHolds ?? []).map((ref): LedgerEffect => ({ op: "release", ref }));
    await this.settle(meta, ending, orphaned, { settlingOut: true });
    if (ending.kind === "close") return { status: "resolved", ...unscored };
    return {
      status: "abandoned",
      ...unscored,
      ...(ending.operator ? { closedReason: ending.operator.reason } : {}),
    };
  }

  /**
   * How an active match ends: with the result returned here, still to be settled, or abandoned with nothing left to
   * settle. A match abandoned by its model's word is refunded here. An answer the rules refuse settles nothing, and
   * says so in the log.
   */
  private async settleMatch(meta: SessionMeta, ending: SessionEnding): Promise<ResolveResult | null> {
    const { reason } = ending;
    const registered = resolveModel(meta.game.kind);
    // Only the deadline has to read the state of a match nobody can settle: the game may be complete.
    if (reason === "operator" || (reason === "failed-wake" && registered)) {
      if (!registered?.onAbandon) {
        this.unsettled(meta, reason, registered);
        return null;
      }
    }
    let decided: ResolveResult | AbandonJudgment | null;
    try {
      decided = await this.decideMatch(meta, ending);
    } catch (error) {
      const fault = new ModelFault(error);
      if (reason !== "operator") throw fault;
      // An operator's close is the last resort for a match its model cannot end, so it goes through.
      this.stakesMayBeHeld(meta, reason, fault.payload.detail ?? "The model failed.");
      return null;
    }
    if (decided === null) return null;
    if (!("refused" in decided)) return decided;
    const { outcome, effects, refused } = decided;
    if (refused !== null) this.stakesMayBeHeld(meta, reason ?? ending.kind, refused);
    if (outcome) return { outcome, effects };
    await this.settle(meta, ending, effects, { settlingOut: true });
    return null;
  }

  /** Ask the model how the match ends. Settles nothing, so whatever this throws is the model's failure. */
  private async decideMatch(
    meta: SessionMeta,
    { kind, reason, now }: SessionEnding,
  ): Promise<ResolveResult | AbandonJudgment | null> {
    const model = this.model(meta);
    const { ctx } = this.makeContext(meta, model, now);
    const state = await this.loadModelState(model);
    // On the deadline, the final action may have raced it and won — resolve rather than abandon.
    if (kind === "resolve" || (reason === "deadline" && model.isComplete(ctx, state))) return model.resolve(ctx, state);
    if (reason === undefined) return null;
    if (model.onAbandon) return judgeAbandonment(model.onAbandon(ctx, state, reason), reason, meta.members);
    this.unsettled(meta, reason, model);
    return null;
  }

  /** A match is ending with no `onAbandon` to settle it, which matters when its model moves balances. */
  private unsettled(meta: SessionMeta, reason: string, model: GameModel | undefined): void {
    if (!model) this.stakesMayBeHeld(meta, reason, `No model is registered for "${meta.game.kind}".`);
    else if (model.movesBalances) this.stakesMayBeHeld(meta, reason, `Model "${model.kind}" declares no onAbandon.`);
  }

  /** Put an abandoned match whose stakes nothing settled in front of an operator, the only one who can now. */
  private stakesMayBeHeld(meta: SessionMeta, reason: string, detail: string): void {
    this.log.error("abandoned match settled nothing", {
      session: meta.sessionId,
      game: meta.game.key,
      reason,
      error: new InternalError({
        message: "A match was abandoned and its stakes may still be held.",
        action: "Release the match's open holds, and settle them from the game model's onAbandon.",
        detail,
      }),
    });
  }

  /**
   * Settle every seated player out of a table, as each one leaving would — releasing what they still hold. The
   * roster stays as it was for the record and the players' last frame: settling out is not leaving. Each settled
   * seat is recorded with the state it left, so a retry goes on from the next one.
   */
  private async settleOut(meta: SessionMeta, ending: SessionEnding): Promise<void> {
    const model = this.model(meta);
    if (!model.onLeave) return;
    for (const userId of meta.members) {
      if (ending.settledSeats.includes(userId)) continue;
      const seated = meta.members.filter((member) => member !== userId && !ending.settledSeats.includes(member));
      const { ctx, rng } = this.makeContext({ ...meta, members: seated }, model, ending.now);
      const settled = model.onLeave(ctx, await this.loadModelState(model), userId);
      // A seat whose hold a purge already erased is settled as it stands: the session is ending either way.
      await this.settle(meta, ending, settled.effects ?? [], { settlingOut: true });
      meta.rng.cursor = rng.spent();
      ending.settledSeats = [...ending.settledSeats, userId];
      await this.ctx.storage.put({ [META_KEY]: meta, [MODEL_STATE_KEY]: settled.state });
    }
  }

  /** Write the terminal result to D1 — idempotent on sessionId, so a retry never duplicates it. */
  private async writeResult(meta: SessionMeta, outcome: SessionOutcome): Promise<void> {
    await resultStore(this.env.DB).write({
      id: 0,
      sessionId: meta.sessionId,
      gameKey: meta.game.key,
      status: outcome.status,
      players: meta.members,
      scores: outcome.scores,
      winnerUserId: outcome.winnerUserId,
      draw: outcome.draw,
      createdAt: new Date(meta.createdAt),
      resolvedAt: new Date(outcome.resolvedAt),
    });
  }

  /**
   * Publish a resolved result to the leaderboard, one-way and best-effort — only when the game configured a
   * board. Through the surface the composition handed over, so `@pithy-sh/leaderboard` stays an optional peer
   * nothing here imports.
   */
  private async publishResult(meta: SessionMeta, outcome: SessionOutcome): Promise<void> {
    const leaderboard = meta.game.leaderboard;
    if (!leaderboard || outcome.status !== "resolved" || outcome.scores === null) return;
    try {
      const { publishResultToLeaderboard } = await import("../publish/leaderboard");
      await publishResultToLeaderboard(
        this.env.DB,
        leaderboard,
        {
          members: meta.members,
          winnerUserId: outcome.winnerUserId,
          draw: outcome.draw,
          at: new Date(outcome.resolvedAt),
          resultId: meta.sessionId,
        },
        multiplayerPeers().leaderboard,
      );
    } catch (error) {
      // A board misconfigured (or no leaderboard composed) must not fail a resolved session. The result is
      // already durable in D1; only the leaderboard entry is lost. Lost, and never retried — so this is a
      // failure someone has to see and fix, not a degraded path that heals itself. It logs at `error`, and
      // this record is the only trace it ever happened.
      this.log.error("leaderboard publish failed", {
        session: meta.sessionId,
        board: leaderboard.board,
        error: asPithyError(error, "The leaderboard publish failed."),
      });
    }
  }

  // --- The alarm: one persisted schedule, shared by the game's wakes, the deadline and every retry ---

  override async alarm(): Promise<void> {
    await this.serially(() => this.onAlarm());
  }

  /**
   * Do whatever is due, in order: finish an ending, run the game's wakes, then judge the deadline. An alarm can
   * arrive early, late or twice, so each is judged by the clock, and one with nothing due only re-arms. Nothing
   * that fails here is thrown: the platform gives up on an alarm that keeps throwing, and a session must not be
   * forgotten with a stake in it. A failure is stored with its next attempt instead.
   */
  private async onAlarm(): Promise<void> {
    const meta = await this.loadMeta();
    if (!meta || isTerminal(meta.phase)) return;
    const now = Date.now();
    await this.runDueWakes(meta, now);
    if (isTerminal(meta.phase)) return;
    if (meta.ending) {
      const { operator } = meta.ending;
      if (meta.ending.retryAt <= now && (await this.attemptEnding(meta, meta.ending)) === null && operator) {
        this.log.warn("operator close finished after its request failed", {
          session: meta.sessionId,
          idempotencyKey: operator.idempotencyKey,
          note: "It is audited when the close is sent again with its key.",
        });
      }
    } else if (!this.wakeDue(meta, now) && meta.deadline !== null && meta.deadline <= now) {
      await this.end(meta, { kind: "abandon", reason: "deadline" }, now);
    }
    await this.arm(meta);
  }

  /** Whether the game has a wake due at `now`. */
  private wakeDue(meta: SessionMeta, now: number): boolean {
    return meta.phase === "active" && !meta.ending && typeof meta.wakeAt === "number" && meta.wakeAt <= now;
  }

  /**
   * Refuse to change a session that is not where the clock says it should be: one whose due wake is failing, or whose
   * ending has not finished. Both are retried on the alarm, so the player's remedy is to wait.
   */
  private requireCaughtUp(meta: SessionMeta, now: number): void {
    if (!meta.ending && !this.wakeDue(meta, now)) return;
    throw new MultiplayerInvalidTransitionError({
      message: meta.ending ? "This session is ending." : "The game is catching up. Try again in a moment.",
      detail: `Session ${this.sessionId} ${meta.ending ? "has an unfinished ending" : "has a failed wake"} waiting for its retry.`,
    });
  }

  /**
   * Run every wake due at `now`, in order, inside the caller's transition. Stops at one that fails or is waiting to be
   * retried. Each success moves `wakeAt` strictly later, so this ends. Updates `meta`, which may come back terminal.
   */
  private async runDueWakes(meta: SessionMeta, now: number): Promise<void> {
    while (this.wakeDue(meta, now)) {
      if (meta.wakeRetry && meta.wakeRetry.retryAt > now) return;
      await this.wake(meta, now);
    }
  }

  /**
   * One wake. Everything the model decides is computed before anything settles, its effects settle before its state is
   * saved, and a failure anywhere saves no state. A retry gets the first attempt's clock, the same state and the same
   * random stream, so it declares the same effects. `closing` is an operator's close making one more attempt: a failure
   * is recorded and never abandons the session, because the close is about to end it.
   */
  private async wake(meta: SessionMeta, now: number, { closing = false } = {}): Promise<void> {
    const wakeAt = meta.wakeAt ?? now;
    const attempt: WakeRetry = meta.wakeRetry ?? { failures: 0, now, retryAt: now, resolvedHolds: [] };
    const registered = resolveModel(meta.game.kind);
    if (registered && !registered.onWake) return this.stopWaking(meta, attempt);
    let next: { state: unknown; cursor: number; wakeAt: number | null; complete: boolean };
    try {
      const model = this.model(meta);
      if (!model.onWake) throw new InternalError({ message: "This game does not keep time." });
      const { ctx, rng } = this.makeContext(meta, model, attempt.now);
      const { state, effects } = model.onWake(ctx, await this.loadModelState(model));
      const complete = meta.game.mode === "match" && model.isComplete(ctx, state);
      if (complete) model.resolve(ctx, state);
      const following = complete ? null : this.nextWake(model, ctx, state);
      if (following !== null && following <= wakeAt) {
        throw new InternalError({
          message: "The game's wake did not move its schedule on.",
          detail: `Model "${model.kind}" handled the wake at ${wakeAt} and asked for the next at ${following}.`,
        });
      }
      next = { state, cursor: rng.spent(), wakeAt: following, complete };
      meta.wakeRetry = attempt;
      await this.settle(meta, attempt, effects ?? []);
    } catch (error) {
      await this.wakeFailed(meta, attempt, error, { mayAbandon: !closing });
      return;
    }

    meta.rng.cursor = next.cursor;
    meta.wakeAt = next.wakeAt;
    delete meta.wakeRetry;
    if (next.complete) {
      await this.end(meta, { kind: "resolve" }, attempt.now, { state: next.state });
      return;
    }
    await this.commit(meta, { state: next.state });
    await this.broadcast();
  }

  /**
   * The model this session was scheduled by has stopped keeping time, so a wake that failed will never be replayed.
   * Give back the holds it placed, which nothing else knows of, and clear the schedule. The match itself is sound, so
   * a ledger that is down delays this and never abandons it.
   */
  private async stopWaking(meta: SessionMeta, attempt: WakeRetry): Promise<void> {
    const releases = (attempt.placedHolds ?? []).map((ref): LedgerEffect => ({ op: "release", ref }));
    try {
      await applyLedgerEffects(this.env.DB, releases, multiplayerPeers().ledger, { settlingOut: true });
    } catch (error) {
      await this.wakeFailed(meta, attempt, error, { mayAbandon: false });
      return;
    }
    this.halfSettled(meta, "half-settled wake dropped", attempt.resolvedHolds);
    meta.wakeAt = null;
    delete meta.wakeRetry;
    await this.commit(meta);
  }

  /** Record a failed wake and when to retry it, or abandon the session once its retries are spent and it `mayAbandon`. */
  private async wakeFailed(
    meta: SessionMeta,
    attempt: WakeRetry,
    error: unknown,
    { mayAbandon }: { mayAbandon: boolean },
  ): Promise<void> {
    attempt.failures += 1;
    meta.wakeRetry = attempt;
    const spent = mayAbandon && attempt.failures > MAX_WAKE_RETRIES;
    this.log.error("game wake failed", {
      session: meta.sessionId,
      game: meta.game.key,
      failures: attempt.failures,
      abandoning: spent,
      error: asPithyError(error, "The game's wake failed."),
    });
    const now = Date.now();
    if (spent) {
      await this.end(meta, { kind: "abandon", reason: "failed-wake" }, now);
      return;
    }
    attempt.retryAt = now + retryDelay(attempt.failures);
    await this.commit(meta);
  }

  // --- WebSocket surface: hibernation-safe live play ---

  /**
   * Accept a member's WebSocket via the Hibernation API. The upgrade is forwarded by the authenticated Hono
   * handler, which sets {@link USER_HEADER} to the AuthContext user id — the DO trusts that server-set header
   * and never a client-supplied id. The identity and the negotiated subprotocol are stashed with
   * `serializeAttachment` so they survive hibernation.
   *
   * The subprotocol is negotiated before anything else is judged: an offer this socket does not serve is a
   * 400 with the ordinary JSON error body, and a chosen one is echoed on the 101 — a browser drops a socket
   * whose answer does not name a protocol it offered.
   */
  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get("upgrade") !== "websocket") {
      return new Response("Expected a WebSocket upgrade.", { status: 426 });
    }
    let protocol: string | null;
    try {
      protocol = negotiateSubprotocol(request.headers.get(SUBPROTOCOL_HEADER), MULTIPLAYER_SOCKET_VERSIONS);
    } catch (error) {
      if (!(error instanceof PithyError)) throw error;
      return Response.json({ error: clientError(error.payload) }, { status: error.payload.status });
    }
    const userId = request.headers.get(USER_HEADER);
    if (!userId) return new Response("Missing authenticated user.", { status: 401 });

    const meta = await this.loadMeta();
    if (!meta) return new Response("No such session.", { status: 404 });
    if (!meta.members.includes(userId)) return new Response("Not a member of this session.", { status: 403 });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    // Hibernation API — never `server.accept()`, which would pin the object in memory.
    this.ctx.acceptWebSocket(server, [userId]);
    // Tiny attachment, well under the 16,384-byte ceiling — the reconnection/resume identity and its version.
    server.serializeAttachment({ userId, sessionId: this.sessionId, protocol } satisfies SocketAttachment);
    server.send(encodeStateFrame(await this.snapshot(userId), protocol));
    return new Response(null, {
      status: 101,
      webSocket: client,
      ...(protocol === null ? {} : { headers: { [SUBPROTOCOL_HEADER]: protocol } }),
    });
  }

  /**
   * One frame from a member, parsed with {@link ClientFrame}. Anything that is not JSON is answered with a
   * `validation/invalid_input` error frame on every version, and the socket stays open. A frame that is JSON
   * but not one {@link ClientFrame} accepts depends on the version: a `pithy.multiplayer.v1` socket gets the
   * same error frame, and an unversioned one hears nothing, exactly as before versions existed.
   */
  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const attachment = attachmentOf(ws);
    if (!attachment) {
      ws.send(errorFrame(new MultiplayerNotAMemberError({ message: "Unidentified socket." })));
      return;
    }
    const { userId, protocol } = attachment;
    let raw: unknown;
    try {
      raw = JSON.parse(typeof message === "string" ? message : new TextDecoder().decode(message));
    } catch (error) {
      ws.send(errorFrame(new ValidationError({ message: "Message must be JSON.", detail: messageOf(error) })));
      return;
    }
    const parsed = ClientFrame.safeParse(raw);
    if (!parsed.success) {
      // The unversioned protocol ignored a frame whose `type` it did not know, or that had none, and a client
      // written against it may lean on that. `ClientFrame` refuses nothing else: an `action` frame's payload
      // is any value and its other keys are dropped, so this is that case and only that one.
      if (protocol === null) return;
      ws.send(
        errorFrame(
          fromZodError(parsed.error, {
            message: "That frame is not one this socket accepts.",
            detail: `Socket frame from ${userId} on ${this.sessionId} failed ClientFrame.`,
          }),
        ),
      );
      return;
    }
    const frame = parsed.data;

    try {
      if (frame.type === "action") {
        // Call the internal method directly — no RPC boundary here, so it throws a real PithyError.
        await this.serially(() => this.applyAction(userId, frame.payload));
      } else {
        ws.send(encodeStateFrame(await this.applyView(userId), protocol));
      }
    } catch (error) {
      ws.send(
        errorFrame(
          error instanceof PithyError
            ? error
            : new InternalError({ message: "Something went wrong.", detail: messageOf(error) }, { cause: error }),
        ),
      );
    }
  }

  override async webSocketClose(ws: WebSocket): Promise<void> {
    // The attachment is lost on close; a reconnecting player re-upgrades and gets a fresh snapshot. Nothing
    // authoritative lives on the socket, so there is nothing to persist here.
    try {
      ws.close();
    } catch {
      // Already closing — ignore.
    }
  }

  /**
   * Push each connected member their own redacted view — after any state change. A socket whose user is no
   * longer a member gets nothing: leaving closes it, and this holds even when the close did not land.
   */
  private async broadcast(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;
    const members = (await this.loadMeta())?.members ?? [];
    for (const ws of sockets) {
      const attachment = attachmentOf(ws);
      if (!attachment || !members.includes(attachment.userId)) continue;
      try {
        ws.send(encodeStateFrame(await this.snapshot(attachment.userId), attachment.protocol));
      } catch {
        // A dead socket — skip it; the next message or reconnect will resync.
      }
    }
  }
}
