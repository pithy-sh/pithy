// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { createDatabase } from "@pithy-sh/core/src/data/db";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { ledger } from "@pithy-sh/ledger/src/capability";
import { openLedger } from "@pithy-sh/ledger/src/ledger";
import { ledger_0001_accounts } from "@pithy-sh/ledger/src/migrations/0001_accounts";
import type { Kysely } from "kysely";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { multiplayer } from "../capability";
import { sessionIndex } from "../data/sessionStore";
import { resultStore } from "../data/store";
import { multiplayerDatabase } from "../data/tables";
import type { LedgerEffect } from "../game/effects";
import { type AbandonReason, type AbandonResult, type GameModel, registerGameModel } from "../game/model";
import { steppedClock } from "../test-utils/clock";
import { freshMultiplayerDatabase } from "../test-utils/database";
import type { MultiplayerSession } from "./durableObject";
import { USER_HEADER } from "./protocol";
import type { GameSnapshot, SessionMeta } from "./state";

const composed = [
  ledger({ currencies: [{ code: "chips", name: "Chips" }] }),
  leaderboard({ boards: [{ key: "wins", direction: "desc", aggregation: "sum" }] }),
  multiplayer({ games: [{ key: "ttt", kind: "connect-n", rules: { rows: 3, cols: 3, connect: 3 } }] }),
];
for (const capability of composed) capability.compose?.({ capabilities: composed });

const CUR = "chips";
const STEP = 15_000;

/** What a test makes the clockwork model do next. Reset before each one. */
const behavior: {
  onWake?: (state: Clockwork) => void;
  wakeEffects?: (session: string, state: Clockwork) => LedgerEffect[];
  nextWakeAt?: (state: Clockwork) => number | null;
  resolve?: () => void;
  onAbandon?: (session: string, state: Clockwork, reason: AbandonReason) => AbandonResult;
  seen: { now: number; at: number; draw: number; players: readonly string[] }[];
} = { seen: [] };

/** Ticks every {@link STEP}, counts what happens in order, and is over after `ticks` of them. */
const ClockworkState = z
  .object({
    at: z.number().describe("When the next tick is due."),
    ticks: z.number().describe("Ticks so far."),
    log: z.array(z.string()).describe("Everything that happened, in order."),
  })
  .describe("Clockwork state.");
type Clockwork = z.output<typeof ClockworkState>;
const base: GameModel<{ ticks: number }, Clockwork> = {
  kind: "test-clockwork",
  config: z.object({ ticks: z.number().describe("How many ticks end the match.") }).describe("Clockwork rules."),
  state: ClockworkState,
  init: (ctx) => ({ at: ctx.now + STEP, ticks: 0, log: [] }),
  apply: (ctx, state, playerId) => ({
    state: { ...state, log: [...state.log, `act:${playerId}`] },
    effects: [{ op: "hold", userId: playerId, currency: CUR, amount: 10, ref: stake(ctx.sessionId, playerId) }],
  }),
  isComplete: (ctx, state) => state.ticks >= ctx.config.ticks,
  resolve: (ctx) => {
    behavior.resolve?.();
    return { outcome: { scores: {}, winnerUserId: ctx.players[0] ?? null, draw: false } };
  },
  redact: (_ctx, state) => state,
  onJoin: (_ctx, state, playerId) => ({ state: { ...state, log: [...state.log, `join:${playerId}`] } }),
  onLeave: (ctx, state, playerId) => ({
    state: { ...state, log: [...state.log, `leave:${playerId}`] },
    effects: holding(state, playerId) ? [{ op: "release", ref: stake(ctx.sessionId, playerId) }] : [],
  }),
  nextWakeAt: (_ctx, state) => (behavior.nextWakeAt ? behavior.nextWakeAt(state) : state.at),
  onWake: (ctx, state) => {
    behavior.seen.push({ now: ctx.now, at: state.at, draw: ctx.random.next(), players: [...ctx.players] });
    behavior.onWake?.(state);
    const ticks = state.ticks + 1;
    return {
      state: { at: state.at + STEP, ticks, log: [...state.log, `tick:${ticks}`] },
      effects: behavior.wakeEffects?.(ctx.sessionId, state),
    };
  },
};
registerGameModel(base);
registerGameModel({
  ...base,
  kind: "test-staked",
  movesBalances: true,
  onAbandon: (ctx, state, reason) => behavior.onAbandon?.(ctx.sessionId, state, reason) ?? { kind: "nothing" },
} satisfies typeof base);
const { nextWakeAt: _n, onWake: _w, ...still } = base;
registerGameModel({ ...still, kind: "test-still", movesBalances: true });

/** Whether `player` has staked and not left, so a second leave has nothing to give back. */
const holding = (state: Clockwork, player: string) =>
  state.log.includes(`act:${player}`) && !state.log.includes(`leave:${player}`);
const stake = (session: string, player: string) => `${session}:${player}:stake`;

function game(over: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    key: "clockwork",
    kind: "test-clockwork",
    mode: "match",
    players: 2,
    turnTimeoutMs: null,
    leaderboard: null,
    rules: { ticks: 100 },
    ...over,
  };
}
const staked = (over: Partial<GameSnapshot> = {}) => game({ kind: "test-staked", ...over });

type Stub = DurableObjectStub<MultiplayerSession>;
const run = <T>(stub: Stub, call: (s: MultiplayerSession) => Promise<T>) => runInDurableObject(stub, call);
const meta = (stub: Stub) =>
  runInDurableObject(stub, async (_s, state) => (await state.storage.get("meta")) as SessionMeta);
const alarmAt = (stub: Stub) => runInDurableObject(stub, (_s, state) => state.storage.getAlarm());
const stateOf = (stub: Stub) =>
  runInDurableObject(stub, async (_s, state) => (await state.storage.get("modelState")) as Clockwork);
const phaseOf = async (stub: Stub) => (await meta(stub)).phase;
/** Point a stored session at another model, as a deploy that renamed or dropped its kind would. */
const rekind = (stub: Stub, kind: string) =>
  runInDurableObject(stub, async (_s, state) => {
    const stored = (await state.storage.get("meta")) as SessionMeta;
    await state.storage.put("meta", { ...stored, game: { ...stored.game, kind } });
  });
const book = () => openLedger(env.DB);
const result = (id: string) => resultStore(env.DB).get(id);

/** An active session: a match with both seats filled, or a table with two seated. */
async function play(snapshot: GameSnapshot) {
  const stub = env.SESSIONS.get(env.SESSIONS.newUniqueId()) as Stub;
  await run(stub, (s) => s.create(snapshot, "ada"));
  await run(stub, (s) => s.join("bo"));
  return { id: stub.id.toString(), stub };
}

/** Advance to whenever the alarm is armed for, and fire it. */
async function fire(stub: Stub): Promise<number> {
  const at = await alarmAt(stub);
  if (at === null) throw new Error("no alarm is armed");
  if (at > clock.now()) clock.advance(at - clock.now());
  await runDurableObjectAlarm(stub);
  return at;
}

/** Everything the session logged at `error`, by message. */
function errors(): { messages(): string[] } {
  const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
  return {
    messages: () =>
      spy.mock.calls.flatMap(([line]) => {
        try {
          const record = JSON.parse(String(line)) as { level?: string; msg?: string };
          return record.level === "error" && record.msg ? [record.msg] : [];
        } catch {
          return [];
        }
      }),
  };
}

let clock: ReturnType<typeof steppedClock>;
beforeEach(async () => {
  for (const key of ["onWake", "wakeEffects", "nextWakeAt", "resolve", "onAbandon"] as const) delete behavior[key];
  behavior.seen = [];
  for (const table of ["accounts", "transactions", "holds"]) {
    await env.DB.exec(`DROP TABLE IF EXISTS pithy_ledger_${table}`);
  }
  await freshMultiplayerDatabase(env.DB);
  await ledger_0001_accounts.up(createDatabase(env.DB, {}) as unknown as Kysely<unknown>);
  for (const player of ["ada", "bo", "cy"]) await book().credit(player, CUR, 100, `seed-${player}`);
  clock = steppedClock();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("waking", () => {
  test.each(["match", "table"] as const)(
    "a %s is armed for its first wake, and re-armed after each one",
    async (mode) => {
      const start = clock.now();
      const { stub } = await play(game({ mode }));
      for (let tick = 1; tick <= 3; tick++) {
        expect(await alarmAt(stub)).toBe(start + tick * STEP);
        await fire(stub);
        expect((await stateOf(stub)).ticks).toBe(tick);
      }
    },
  );

  test("a table with one player seated is already keeping time", async () => {
    const stub = env.SESSIONS.get(env.SESSIONS.newUniqueId()) as Stub;
    await run(stub, (s) => s.create(game({ mode: "table" }), "ada"));
    expect(await alarmAt(stub)).toBe(clock.now() + STEP);
  });

  test("the alarm follows the state after an action, a join and a leave", async () => {
    const { stub } = await play(game({ mode: "table", players: 4 }));
    const wanted = clock.now() + 1_000_000;
    behavior.nextWakeAt = (state) => wanted + state.log.length;
    await run(stub, (s) => s.action("ada", {}));
    expect(await alarmAt(stub)).toBe(wanted + 2);
    await run(stub, (s) => s.join("cy"));
    expect(await alarmAt(stub)).toBe(wanted + 3);
    await run(stub, (s) => s.leave("bo"));
    expect(await alarmAt(stub)).toBe(wanted + 4);
    behavior.nextWakeAt = () => null;
    await run(stub, (s) => s.join("dee"));
    expect(await alarmAt(stub)).toBeNull();
  });

  test("the alarm is the earlier of the wake and the deadline, and a wake never abandons the match", async () => {
    const start = clock.now();
    const { stub } = await play(game({ turnTimeoutMs: STEP + 5_000 }));
    expect(await fire(stub)).toBe(start + STEP);
    expect(await phaseOf(stub)).toBe("active");
    expect(await fire(stub)).toBe(start + STEP + 5_000);
    expect(await phaseOf(stub)).toBe("abandoned");
  });

  test("with a wake and the deadline both due, the wake runs first and can finish the match", async () => {
    const { id, stub } = await play(game({ turnTimeoutMs: STEP, rules: { ticks: 1 } }));
    await fire(stub);
    expect(behavior.seen).toHaveLength(1);
    expect(await result(id)).toMatchObject({ status: "resolved", winnerUserId: "ada" });
  });

  test("overdue wakes run in order, before the action, join or leave that finds them", async () => {
    const { stub } = await play(game({ mode: "table", players: 4 }));
    clock.advance(2 * STEP);
    await run(stub, (s) => s.action("ada", {}));
    clock.advance(STEP);
    await run(stub, (s) => s.join("cy"));
    clock.advance(STEP);
    await run(stub, (s) => s.leave("bo"));
    expect((await stateOf(stub)).log).toEqual([
      "join:bo",
      "tick:1",
      "tick:2",
      "act:ada",
      "tick:3",
      "join:cy",
      "tick:4",
      "leave:bo",
    ]);
  });

  test("an alarm that fires while an action is settling waits for it, and loses nothing", async () => {
    const { stub } = await play(game());
    clock.advance(STEP - 1);
    await run(stub, async (s) => {
      let alarm: Promise<void> | undefined;
      behavior.nextWakeAt = (state) => {
        // Asked inside the action, just before its hold is awaited.
        if (!alarm) {
          clock.advance(1);
          alarm = s.alarm();
        }
        return state.at;
      };
      await s.action("ada", {});
      await alarm;
    });
    expect((await stateOf(stub)).log).toEqual(["act:ada", "tick:1"]);
    expect((await meta(stub)).rng.cursor).toBe(1);
  });

  test("a join or a leave the index cannot record still saves its schedule with its state", async () => {
    for (const change of ["join", "leave"] as const) {
      const { stub } = await play(game({ mode: "table", players: 4 }));
      await run(stub, (s) => s.action("bo", {}));
      const act = (s: MultiplayerSession) => (change === "join" ? s.join("cy") : s.leave("bo"));
      const wanted = clock.now() + 5_000;
      behavior.nextWakeAt = (state) => (state.at > wanted ? wanted : state.at + STEP);
      await env.DB.exec(
        "CREATE TRIGGER outage BEFORE INSERT ON pithy_multiplayer_sessions BEGIN SELECT RAISE(ABORT, 'outage'); END",
      );
      await expect(run(stub, act)).rejects.toThrow(/outage/);
      await env.DB.exec("DROP TRIGGER outage");
      expect((await stateOf(stub)).log.at(-1)).toMatch(change);
      expect((await meta(stub)).members).toEqual(["ada", "bo"]);
      expect((await meta(stub)).wakeAt).toBe(wanted);
      expect(await alarmAt(stub)).toBe(wanted);
      delete behavior.nextWakeAt;
      await run(stub, act);
      expect((await meta(stub)).members).toEqual(change === "join" ? ["ada", "bo", "cy"] : ["ada"]);
      // The first round's bo still sits at a table with his bet on it; the second's has left.
      expect((await book().balance("bo", CUR)).held).toBe(10);
    }
  });

  test("a session whose model stopped keeping time clears its schedule and plays on", async () => {
    const { stub } = await play(game());
    await rekind(stub, "test-still");
    await fire(stub);
    expect(await meta(stub)).toMatchObject({ phase: "active", wakeAt: null });
    expect((await meta(stub)).wakeRetry).toBeUndefined();
    expect(await alarmAt(stub)).toBeNull();
  });

  test("a table is never ended by isComplete", async () => {
    const { stub } = await play(game({ mode: "table", rules: { ticks: 1 } }));
    await fire(stub);
    await fire(stub);
    expect(await phaseOf(stub)).toBe("active");
    expect((await stateOf(stub)).ticks).toBe(2);
  });

  test("an action that finds the match already over is told so", async () => {
    const { stub } = await play(game({ rules: { ticks: 1 } }));
    clock.advance(STEP);
    await expect(run(stub, (s) => s.action("ada", {}))).rejects.toThrow(/over \(resolved\)/);
    expect((await book().balance("ada", CUR)).held).toBe(0);
  });

  test("an early or repeated alarm changes nothing and leaves the alarm armed", async () => {
    const { stub } = await play(game({ turnTimeoutMs: 10 * STEP }));
    const before = { meta: await meta(stub), state: await stateOf(stub), alarm: await alarmAt(stub) };
    clock.advance(STEP - 1);
    await runDurableObjectAlarm(stub);
    await run(stub, (s) => s.alarm());
    expect({ meta: await meta(stub), state: await stateOf(stub), alarm: await alarmAt(stub) }).toEqual(before);
    expect(behavior.seen).toEqual([]);
  });

  test("a wake draws from the session's stream and never repeats it", async () => {
    const { stub } = await play(game());
    await fire(stub);
    await fire(stub);
    expect(behavior.seen[0]?.draw).not.toBe(behavior.seen[1]?.draw);
    expect((await meta(stub)).rng.cursor).toBe(2);
  });

  test("a wake's effects settle, and every socket hears about it", async () => {
    const { id, stub } = await play(game());
    const response = await stub.fetch("https://do/socket", { headers: { upgrade: "websocket", [USER_HEADER]: "bo" } });
    const frames: { state: Clockwork }[] = [];
    response.webSocket?.addEventListener("message", (event) => {
      frames.push(JSON.parse(event.data as string) as { state: Clockwork });
    });
    response.webSocket?.accept();
    behavior.wakeEffects = () => [{ op: "hold", userId: "ada", currency: CUR, amount: 30, ref: `${id}:ante` }];
    await fire(stub);
    await vi.waitFor(() => expect(frames.at(-1)?.state.ticks).toBe(1));
    expect((await book().balance("ada", CUR)).held).toBe(30);
  });

  test("an ended session has no alarm, however it ended", async () => {
    const won = await play(game({ rules: { ticks: 1 }, turnTimeoutMs: 10 * STEP }));
    await fire(won.stub);
    const closed = await play(game({ mode: "table" }));
    await run(closed.stub, (s) => s.close("ada"));
    const emptied = await play(game({ mode: "table" }));
    await run(emptied.stub, (s) => s.leave("ada"));
    await run(emptied.stub, (s) => s.leave("bo"));
    const operated = await play(game());
    await run(operated.stub, (s) => s.closeByOperator("k", "why"));
    for (const { stub } of [won, closed, emptied, operated]) {
      expect(await phaseOf(stub)).toMatch(/resolved|abandoned/);
      expect(await alarmAt(stub)).toBeNull();
    }
  });

  test("a model that keeps no time arms the deadline alone, and a table nothing", async () => {
    const match = await play(game({ kind: "test-still", turnTimeoutMs: 60_000 }));
    const deadline = clock.now() + 60_000;
    clock.advance(1_000);
    await run(match.stub, (s) => s.action("ada", {}));
    expect(await alarmAt(match.stub)).toBe(deadline);
    const table = await play(game({ kind: "test-still", mode: "table" }));
    await run(table.stub, (s) => s.action("bo", {}));
    expect(await alarmAt(table.stub)).toBeNull();
  });

  test("a session stored before models could wake still plays, and still meets its deadline", async () => {
    const { stub } = await play(game({ turnTimeoutMs: 60_000 }));
    await runInDurableObject(stub, async (_s, state) => {
      const { wakeAt: _wakeAt, ...old } = (await state.storage.get("meta")) as SessionMeta;
      await state.storage.put("meta", old);
      await state.storage.setAlarm(old.deadline as number);
    });
    clock.advance(STEP);
    await runDurableObjectAlarm(stub);
    expect(behavior.seen).toEqual([]);
    await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
  });
});

describe("a wake that fails", () => {
  const broken = () => {
    behavior.onWake = () => {
      throw new Error("the model is broken");
    };
  };

  test("saves nothing, logs, and is retried with growing delays and the first attempt's clock", async () => {
    const logged = errors();
    const { stub } = await play(game());
    const before = await stateOf(stub);
    broken();
    let last = await fire(stub);
    const waits: number[] = [];
    for (let retry = 1; retry <= 5; retry++) {
      const at = await alarmAt(stub);
      waits.push((at as number) - last);
      expect(await stateOf(stub)).toEqual(before);
      if (retry < 5) last = await fire(stub);
    }
    expect([...waits].sort((a, b) => a - b)).toEqual(waits);
    expect(new Set(waits).size).toBe(5);
    expect(logged.messages().filter((m) => m === "game wake failed")).toHaveLength(5);
    expect(new Set(behavior.seen.map((seen) => `${seen.now}:${seen.draw}`)).size).toBe(1);

    delete behavior.onWake;
    await fire(stub);
    // The retry lands on the first tick, and every tick that fell due while it was failing follows it.
    const seen = behavior.seen.slice(5);
    expect(seen[0]).toMatchObject({ now: behavior.seen[0]?.now, draw: behavior.seen[0]?.draw });
    expect(seen.map(({ at }) => at)).toEqual(seen.map((_, i) => before.at + i * STEP));
    expect((await meta(stub)).wakeRetry).toBeUndefined();
  });

  test("holds off actions, joins and leaves until it succeeds, without spending its retries", async () => {
    errors();
    const { stub } = await play(game({ mode: "table", players: 4 }));
    broken();
    clock.advance(STEP);
    for (const act of [
      (s: MultiplayerSession) => s.action("ada", {}),
      (s: MultiplayerSession) => s.join("cy"),
      (s: MultiplayerSession) => s.leave("bo"),
    ]) {
      await expect(run(stub, act)).rejects.toThrow(/catching up/);
    }
    expect(behavior.seen).toHaveLength(1);
    delete behavior.onWake;
    await fire(stub);
    await run(stub, (s) => s.action("ada", {}));
    expect((await stateOf(stub)).log).toEqual(["join:bo", "tick:1", "act:ada"]);
  });

  test("abandons the match after five retries", async () => {
    errors();
    const { id, stub } = await play(game());
    broken();
    for (let attempt = 0; attempt < 6; attempt++) {
      expect(await phaseOf(stub)).toBe("active");
      await fire(stub);
    }
    expect(behavior.seen).toHaveLength(6);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(await alarmAt(stub)).toBeNull();
    expect(await result(id)).toMatchObject({ status: "abandoned", winnerUserId: null });
  });

  test("settles a table's seats out before abandoning it", async () => {
    errors();
    const { stub } = await play(game({ mode: "table" }));
    await run(stub, (s) => s.action("ada", {}));
    expect((await book().balance("ada", CUR)).held).toBe(10);
    broken();
    for (let attempt = 0; attempt < 6; attempt++) await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect((await stateOf(stub)).log).toEqual(["join:bo", "act:ada", "leave:ada", "leave:bo"]);
    expect((await book().balance("ada", CUR)).held).toBe(0);
  });

  test.each([
    ["the time just handled", (at: number) => at],
    ["an earlier time", (at: number) => at - 1],
    ["no time at all", () => Number.NaN],
  ])("counts as failed when it leaves the next wake at %s", async (_name, next) => {
    errors();
    const { stub } = await play(game());
    const due = (await meta(stub)).wakeAt as number;
    behavior.nextWakeAt = () => next(due);
    await fire(stub);
    expect(await meta(stub)).toMatchObject({ wakeAt: due, wakeRetry: { failures: 1 } });
    expect((await stateOf(stub)).ticks).toBe(0);
  });

  test("replays effects that half landed, and pays out once", async () => {
    errors();
    const { id, stub } = await play(game());
    await run(stub, (s) => s.action("bo", {}));
    behavior.wakeEffects = () => [
      { op: "capture", ref: stake(id, "bo") },
      { op: "credit", userId: "ada", currency: CUR, amount: 10, ref: `${id}:payout` },
    ];
    // The capture lands and the credit does not: its entry is refused by a trigger until the outage ends.
    await env.DB.exec(
      "CREATE TRIGGER outage BEFORE INSERT ON pithy_ledger_transactions WHEN NEW.kind = 'credit' BEGIN SELECT RAISE(ABORT, 'outage'); END",
    );
    await fire(stub);
    expect(await book().balance("bo", CUR)).toMatchObject({ balance: 90, held: 0 });
    expect((await stateOf(stub)).ticks).toBe(0);
    await env.DB.exec("DROP TRIGGER outage");
    await fire(stub);
    expect((await stateOf(stub)).ticks).toBe(1);
    expect((await book().balance("ada", CUR)).balance).toBe(110);
    expect((await book().balance("bo", CUR)).balance).toBe(90);
  });

  test("remembers what it is about to settle before it settles it, so an object lost half way replays", async () => {
    const { id, stub } = await play(game());
    await run(stub, (s) => s.action("bo", {}));
    behavior.wakeEffects = () => [
      { op: "capture", ref: stake(id, "bo") },
      { op: "credit", userId: "ada", currency: CUR, amount: 10, ref: `${id}:payout` },
    ];
    const due = clock.advance(STEP);
    const stored = await runInDurableObject(stub, async (s: MultiplayerSession, state) => {
      const puts: SessionMeta[] = [];
      const put = state.storage.put.bind(state.storage);
      vi.spyOn(state.storage, "put").mockImplementation((async (key: unknown, value: unknown) => {
        if (key === "meta") puts.push(structuredClone(value) as SessionMeta);
        return (put as (...args: unknown[]) => Promise<void>)(key, value);
      }) as typeof state.storage.put);
      const before = (await state.storage.get("meta")) as SessionMeta;
      const game = (await state.storage.get("modelState")) as Clockwork;
      await s.alarm();
      // The object was lost after the ledger moved and before anything else was stored.
      await put({ meta: puts[0] ?? before, modelState: game });
      return puts[0];
    });
    expect(stored?.wakeRetry).toMatchObject({ failures: 0, now: due, resolvedHolds: [stake(id, "bo")] });
    await run(stub, (s) => s.alarm());
    expect((await stateOf(stub)).ticks).toBe(1);
    expect((await book().balance("ada", CUR)).balance).toBe(110);
    expect((await book().balance("bo", CUR)).balance).toBe(90);
  });

  test.each(["match", "table"] as const)("releases what it placed when a %s is abandoned over it", async (mode) => {
    errors();
    const { id, stub } = await play(game({ mode }));
    behavior.wakeEffects = () => [
      { op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` },
      { op: "hold", userId: "bo", currency: CUR, amount: 1_000, ref: `${id}:ante:bo` },
    ];
    await fire(stub);
    expect((await book().balance("ada", CUR)).held).toBe(10);
    for (let attempt = 0; attempt < 5; attempt++) await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(await book().balance("ada", CUR)).toMatchObject({ balance: 100, held: 0 });
  });

  test("releases what it placed when an operator closes the match during its retries", async () => {
    errors();
    const { id, stub } = await play(game());
    behavior.wakeEffects = () => [
      { op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` },
      { op: "hold", userId: "bo", currency: CUR, amount: 1_000, ref: `${id}:ante:bo` },
    ];
    await fire(stub);
    await run(stub, (s) => s.closeByOperator("k1", "why"));
    expect(await phaseOf(stub)).toBe("abandoned");
    expect((await book().balance("ada", CUR)).held).toBe(0);
  });

  test("a player cannot close a table out from under a half-paid wake", async () => {
    errors();
    const { id, stub } = await play(game({ mode: "table" }));
    await run(stub, (s) => s.action("bo", {}));
    behavior.wakeEffects = () => [
      { op: "credit", userId: "ada", currency: CUR, amount: 10, ref: `${id}:payout` },
      { op: "capture", ref: stake(id, "bo") },
    ];
    await env.DB.exec(
      "CREATE TRIGGER outage BEFORE INSERT ON pithy_ledger_transactions WHEN NEW.kind = 'capture' BEGIN SELECT RAISE(ABORT, 'outage'); END",
    );
    await fire(stub);
    await expect(run(stub, (s) => s.close("bo"))).rejects.toThrow(/catching up/);
    await env.DB.exec("DROP TRIGGER outage");
    await fire(stub);
    // The capture landed, so this state should no longer hand the stake back on the way out.
    expect((await book().balance("ada", CUR)).balance).toBe(110);
    expect(await book().balance("bo", CUR)).toMatchObject({ balance: 90, held: 0 });
  });

  test("an operator's close finishes a half-paid wake first, and goes through even when it cannot", async () => {
    const logged = errors();
    const halfPaid = async () => {
      const session = await play(staked());
      await run(session.stub, (s) => s.action("bo", {}));
      behavior.wakeEffects = (sessionId) => [
        { op: "capture", ref: stake(sessionId, "bo") },
        { op: "credit", userId: "ada", currency: CUR, amount: 10, ref: `${sessionId}:payout` },
      ];
      await env.DB.exec(
        "CREATE TRIGGER outage BEFORE INSERT ON pithy_ledger_transactions WHEN NEW.kind = 'credit' BEGIN SELECT RAISE(ABORT, 'outage'); END",
      );
      await fire(session.stub);
      return session;
    };
    const mended = await halfPaid();
    await env.DB.exec("DROP TRIGGER outage");
    await run(mended.stub, (s) => s.closeByOperator("k1", "why"));
    expect(await phaseOf(mended.stub)).toBe("abandoned");
    expect((await book().balance("ada", CUR)).balance).toBe(110);
    expect(logged.messages()).not.toContain("session ended over a half-settled wake");

    const broken = await halfPaid();
    await run(broken.stub, (s) => s.closeByOperator("k2", "why"));
    expect(await phaseOf(broken.stub)).toBe("abandoned");
    expect(logged.messages()).toContain("session ended over a half-settled wake");
    await env.DB.exec("DROP TRIGGER outage");
  });

  test("an operator's close is still theirs when the wake has one retry left", async () => {
    errors();
    const { id, stub } = await play(game());
    behavior.wakeEffects = () => [
      { op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` },
      { op: "hold", userId: "bo", currency: CUR, amount: 1_000, ref: `${id}:ante:bo` },
    ];
    for (let attempt = 0; attempt < 5; attempt++) await fire(stub);
    expect((await meta(stub)).wakeRetry?.failures).toBe(5);
    const closed = await run(stub, (s) => s.closeByOperator("k1", "Maintenance."));
    expect(closed).toMatchObject({ replayed: false, session: { phase: "abandoned" } });
    expect(closed.session.outcome?.closedReason).toBe("Maintenance.");
    expect(await result(id)).toBeUndefined();
    expect(await book().balance("ada", CUR)).toMatchObject({ balance: 100, held: 0 });
    expect((await run(stub, (s) => s.closeByOperator("k1", "Maintenance."))).replayed).toBe(true);
  });

  test("a result the model cannot compute refuses the action, and fails the wake, before anything settles", async () => {
    errors();
    behavior.resolve = () => {
      throw new Error("no result");
    };
    const { id, stub } = await play(game({ rules: { ticks: 0 } }));
    behavior.wakeEffects = () => [{ op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` }];
    const before = await stateOf(stub);
    await expect(run(stub, (s) => s.action("ada", {}))).rejects.toThrow();
    expect((await meta(stub)).ending).toBeUndefined();
    expect(await stateOf(stub)).toEqual(before);
    expect((await book().balance("ada", CUR)).held).toBe(0);

    await fire(stub);
    const stored = await meta(stub);
    expect(stored.wakeRetry?.failures).toBe(1);
    expect(stored.ending).toBeUndefined();
    expect(await stateOf(stub)).toEqual(before);
    expect((await book().balance("ada", CUR)).held).toBe(0);
  });

  test("a model that stops keeping time during the retries gives back what the failed wake placed", async () => {
    const logged = errors();
    const { id, stub } = await play(game());
    await run(stub, (s) => s.action("bo", {}));
    behavior.wakeEffects = () => [
      { op: "capture", ref: stake(id, "bo") },
      { op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` },
      { op: "hold", userId: "bo", currency: CUR, amount: 1_000, ref: `${id}:ante:bo` },
    ];
    await fire(stub);
    expect((await book().balance("ada", CUR)).held).toBe(10);
    await rekind(stub, "test-still");
    await fire(stub);
    expect(await phaseOf(stub)).toBe("active");
    expect((await meta(stub)).wakeRetry).toBeUndefined();
    expect((await book().balance("ada", CUR)).held).toBe(0);
    expect(logged.messages()).toContain("half-settled wake dropped");
  });

  /** A wake that failed `failures` times after placing ada's ante, in a session whose model then stops keeping time. */
  async function stoppedOver(failures: number, extra: (session: string) => LedgerEffect[] = () => []) {
    const { id, stub } = await play(game());
    behavior.wakeEffects = () => [
      { op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` },
      ...extra(id),
      { op: "hold", userId: "bo", currency: CUR, amount: 1_000, ref: `${id}:ante:bo` },
    ];
    for (let attempt = 0; attempt < failures; attempt++) await fire(stub);
    await rekind(stub, "test-still");
    return stub;
  }
  const releaseOutage = () =>
    env.DB.exec("CREATE TRIGGER outage BEFORE UPDATE ON pithy_ledger_holds BEGIN SELECT RAISE(ABORT, 'outage'); END");

  test("a model that stops keeping time over a hold its wake placed and captured says so", async () => {
    const logged = errors();
    const stub = await stoppedOver(1, (id) => [{ op: "capture", ref: `${id}:ante:ada` }]);
    await fire(stub);
    expect((await meta(stub)).wakeRetry).toBeUndefined();
    expect((await book().balance("ada", CUR)).balance).toBe(90);
    expect(logged.messages()).toContain("half-settled wake dropped");
  });

  test("an outage while giving a stopped wake's holds back never abandons the match, and is retried", async () => {
    errors();
    const stub = await stoppedOver(5);
    await releaseOutage();
    for (let attempt = 0; attempt < 3; attempt++) await fire(stub);
    expect(await phaseOf(stub)).toBe("active");
    await env.DB.exec("DROP TRIGGER outage");
    await fire(stub);
    expect((await meta(stub)).wakeRetry).toBeUndefined();
    expect(await phaseOf(stub)).toBe("active");
    expect(await book().balance("ada", CUR)).toMatchObject({ balance: 100, held: 0 });
  });

  test("giving a stopped wake's holds back is never logged as a half-settled wake", async () => {
    const logged = errors();
    const stub = await stoppedOver(1);
    await releaseOutage();
    await fire(stub);
    await expect(run(stub, (s) => s.closeByOperator("k1", "why"))).rejects.toThrow();
    await env.DB.exec("DROP TRIGGER outage");
    await run(stub, (s) => s.closeByOperator("k1", "why"));
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(await book().balance("ada", CUR)).toMatchObject({ balance: 100, held: 0 });
    expect(logged.messages()).not.toContain("session ended over a half-settled wake");
  });

  test("a wake that wagers with no ledger composed leaves nothing to give back, so the session can still end", async () => {
    errors();
    const alone = composed.slice(1);
    for (const capability of alone) capability.compose?.({ capabilities: alone });
    try {
      const { id, stub } = await play(game());
      behavior.wakeEffects = () => [{ op: "hold", userId: "ada", currency: CUR, amount: 10, ref: `${id}:ante:ada` }];
      await fire(stub);
      expect((await meta(stub)).wakeRetry).toMatchObject({ failures: 1 });
      expect((await meta(stub)).wakeRetry?.placedHolds).toBeUndefined();
      await run(stub, (s) => s.closeByOperator("k1", "why"));
      expect(await phaseOf(stub)).toBe("abandoned");
    } finally {
      for (const capability of composed) capability.compose?.({ capabilities: composed });
    }
  });

  test("never pays for a hold that somebody else already resolved, however often it retries", async () => {
    errors();
    const { id, stub } = await play(game());
    await run(stub, (s) => s.action("bo", {}));
    await book().release(stake(id, "bo"));
    behavior.wakeEffects = () => [
      { op: "capture", ref: stake(id, "bo") },
      { op: "credit", userId: "ada", currency: CUR, amount: 10, ref: `${id}:payout` },
    ];
    for (let attempt = 0; attempt < 6; attempt++) await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect((await book().balance("ada", CUR)).balance).toBe(100);
  });
});

describe("abandoning a match", () => {
  /** Both players stake 10; `bo` walked away, so `ada` takes the pot. */
  const forfeit = (session: string): AbandonResult => ({
    kind: "forfeit",
    forfeitedBy: ["bo"],
    outcome: { scores: { ada: 1, bo: 0 }, winnerUserId: "ada", draw: false },
    effects: [
      { op: "release", ref: stake(session, "ada") },
      { op: "capture", ref: stake(session, "bo") },
      { op: "credit", userId: "ada", currency: CUR, amount: 10, ref: `${session}:pot` },
    ],
  });
  const refund = (session: string): AbandonResult => ({
    kind: "refund",
    effects: [
      { op: "release", ref: stake(session, "ada") },
      { op: "release", ref: stake(session, "bo") },
    ],
  });
  async function stakes(over: Partial<GameSnapshot> = {}) {
    const session = await play(staked({ turnTimeoutMs: 1_000, ...over }));
    await run(session.stub, (s) => s.action("ada", {}));
    await run(session.stub, (s) => s.action("bo", {}));
    return session;
  }
  const balances = async () => ({ ada: await book().balance("ada", CUR), bo: await book().balance("bo", CUR) });
  const money = (balance: number, held = 0) => ({ balance, held, available: balance - held });
  const fail = async (table: string) =>
    env.DB.exec(`CREATE TRIGGER outage BEFORE INSERT ON ${table} BEGIN SELECT RAISE(ABORT, 'outage'); END`);

  test("a forfeit on the deadline is a resolved result with its winner, published to the leaderboard", async () => {
    const published = errors();
    behavior.onAbandon = (session) => forfeit(session);
    const { id, stub } = await stakes({
      leaderboard: { board: "wins", direction: "desc", aggregation: "sum", points: { win: 3, draw: 1, loss: 0 } },
    });
    await fire(stub);
    expect(await phaseOf(stub)).toBe("resolved");
    expect(await result(id)).toMatchObject({ status: "resolved", winnerUserId: "ada", scores: { ada: 1, bo: 0 } });
    expect(await balances()).toEqual({ ada: money(110), bo: money(90) });
    // No board table exists here, so the publish failing is the proof it was asked for.
    expect(published.messages()).toEqual(["leaderboard publish failed"]);
  });

  test("an ending is stored, and armed to be finished, before it settles, so an object lost half way pays once", async () => {
    behavior.onAbandon = (session) => forfeit(session);
    const { id, stub } = await stakes();
    const due = clock.advance(1_000);
    const lost = await runInDurableObject(stub, async (s: MultiplayerSession, state) => {
      const puts: { meta: SessionMeta; alarm: number | null }[] = [];
      const put = state.storage.put.bind(state.storage);
      const spy = vi.spyOn(state.storage, "put").mockImplementation((async (key: unknown, value: unknown) => {
        if (key === "meta") {
          puts.push({ meta: structuredClone(value) as SessionMeta, alarm: await state.storage.getAlarm() });
        }
        return (put as (...args: unknown[]) => Promise<void>)(key, value);
      }) as typeof state.storage.put);
      await s.alarm();
      spy.mockRestore();
      // The object was lost after the ledger moved and before the session turned terminal.
      const first = puts[0];
      if (!first || first.alarm === null) throw new Error("nothing was stored and armed before settling");
      await state.storage.delete("outcome");
      await state.storage.put("meta", first.meta);
      await state.storage.setAlarm(first.alarm);
      return first;
    });
    expect(lost.meta.ending).toMatchObject({ failures: 0, retryAt: due + 30_000 });
    expect(lost.alarm).toBe(due + 30_000);
    await fire(stub);
    expect(await phaseOf(stub)).toBe("resolved");
    expect(await result(id)).toMatchObject({ status: "resolved", winnerUserId: "ada" });
    expect(await balances()).toEqual({ ada: money(110), bo: money(90) });
  });

  test("a refund releases every stake and records no winner", async () => {
    const reasons: AbandonReason[] = [];
    behavior.onAbandon = (session, _state, reason) => {
      reasons.push(reason);
      return refund(session);
    };
    const { id, stub } = await stakes();
    await fire(stub);
    expect(reasons).toEqual(["deadline"]);
    expect(await result(id)).toMatchObject({ status: "abandoned", winnerUserId: null, scores: null });
    expect(await balances()).toEqual({ ada: money(100), bo: money(100) });
  });

  test("nothing to settle changes no ledger", async () => {
    const logged = errors();
    const { stub } = await stakes();
    await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(await balances()).toEqual({ ada: money(100, 10), bo: money(100, 10) });
    expect(logged.messages()).toEqual([]);
  });

  test("an operator's close refunds, and records no result", async () => {
    behavior.onAbandon = (session, _state, reason) => (reason === "operator" ? refund(session) : { kind: "nothing" });
    const { id, stub } = await stakes();
    const closed = await run(stub, (s) => s.closeByOperator("k1", "Maintenance."));
    expect(closed).toMatchObject({ replayed: false, session: { phase: "abandoned" } });
    expect(closed.session.outcome?.closedReason).toBe("Maintenance.");
    expect(await result(id)).toBeUndefined();
    expect(await balances()).toEqual({ ada: money(100), bo: money(100) });
    expect((await run(stub, (s) => s.closeByOperator("k1", "Maintenance."))).replayed).toBe(true);
  });

  test("a failed wake refunds", async () => {
    errors();
    behavior.onAbandon = (session, _state, reason) =>
      reason === "failed-wake" ? refund(session) : { kind: "nothing" };
    const { stub } = await stakes({ turnTimeoutMs: null });
    behavior.onWake = () => {
      throw new Error("broken");
    };
    for (let attempt = 0; attempt < 6; attempt++) await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(await balances()).toEqual({ ada: money(100), bo: money(100) });
  });

  test("a forfeit is refused for an operator's close or a failed wake, and nobody is paid", async () => {
    const logged = errors();
    behavior.onAbandon = (session) => forfeit(session);
    const closed = await stakes();
    await run(closed.stub, (s) => s.closeByOperator("k1", "why"));
    expect(await phaseOf(closed.stub)).toBe("abandoned");
    expect(await balances()).toEqual({ ada: money(100, 10), bo: money(100, 10) });
    expect(logged.messages()).toEqual(["abandoned match settled nothing"]);

    const failed = await stakes({ turnTimeoutMs: null });
    behavior.onWake = () => {
      throw new Error("broken");
    };
    for (let attempt = 0; attempt < 6; attempt++) await fire(failed.stub);
    expect(await phaseOf(failed.stub)).toBe("abandoned");
    expect(await result(failed.id)).toMatchObject({ status: "abandoned", winnerUserId: null });
    expect(await balances()).toEqual({ ada: money(100, 20), bo: money(100, 20) });
  });

  test("a model with no onAbandon ends as it always did, and says the stakes may be held", async () => {
    const logged = errors();
    const { id, stub } = await play(game({ kind: "test-still", turnTimeoutMs: 1_000 }));
    await run(stub, (s) => s.action("ada", {}));
    await fire(stub);
    expect(await result(id)).toMatchObject({ status: "abandoned" });
    expect((await book().balance("ada", CUR)).held).toBe(10);
    expect(logged.messages()).toEqual(["abandoned match settled nothing"]);

    const quiet = await play(game({ turnTimeoutMs: 1_000 }));
    await fire(quiet.stub);
    expect(logged.messages()).toHaveLength(1);
  });

  test("a match still waiting for players is closed without asking its model", async () => {
    const asked = vi.fn();
    behavior.onAbandon = () => {
      asked();
      return { kind: "nothing" };
    };
    const stub = env.SESSIONS.get(env.SESSIONS.newUniqueId()) as Stub;
    await run(stub, (s) => s.create(staked(), "ada"));
    await run(stub, (s) => s.closeByOperator("k1", "why"));
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(asked).not.toHaveBeenCalled();
  });

  test("an operator can close a match whose model is no longer registered", async () => {
    errors();
    const { stub } = await play(game());
    await rekind(stub, "gone");
    expect((await run(stub, (s) => s.closeByOperator("k1", "why"))).session.phase).toBe("abandoned");
  });

  const corrupt = (stub: Stub) => runInDurableObject(stub, (_s, state) => state.storage.put("modelState", { at: "?" }));
  test.each([
    ["is no longer registered", "test-still", (stub: Stub) => rekind(stub, "gone")],
    ["cannot read its state", "test-still", corrupt],
    ["has an onAbandon and cannot read its state", "test-staked", corrupt],
    [
      "throws from onAbandon",
      "test-staked",
      async () => {
        behavior.onAbandon = () => {
          throw new Error("broken");
        };
      },
    ],
  ])("an operator can close a match whose model %s, before its deadline or after", async (_name, kind, spoil) => {
    const logged = errors();
    for (const late of [false, true]) {
      const { stub } = await play(game({ kind, turnTimeoutMs: 1_000 }));
      await spoil(stub);
      if (late) {
        await fire(stub);
        await fire(stub);
        expect(await phaseOf(stub)).toBe("active");
      }
      await run(stub, (s) => s.closeByOperator("k1", "why"));
      expect(await phaseOf(stub)).toBe("abandoned");
      expect(await alarmAt(stub)).toBeNull();
      expect(logged.messages()).toContain("abandoned match settled nothing");
    }
  });

  test("an operator's close does not replace an ending that only an outage holds up", async () => {
    errors();
    behavior.onAbandon = (session) => forfeit(session);
    const { stub } = await stakes();
    await fail("pithy_multiplayer_results");
    await fire(stub);
    await expect(run(stub, (s) => s.closeByOperator("k1", "why"))).rejects.toThrow(/outage/);
    expect((await meta(stub)).ending?.reason).toBe("deadline");
    await env.DB.exec("DROP TRIGGER outage");
  });

  test.each(["close", "alarm"] as const)(
    "a table whose ending failed is finished by the %s, each seat once",
    async (by) => {
      errors();
      const { stub } = await play(game({ mode: "table" }));
      await run(stub, (s) => s.action("ada", {}));
      await run(stub, (s) => s.action("bo", {}));
      // Ada's seat settles and bo's release does not.
      await env.DB.exec(
        "CREATE TRIGGER outage BEFORE INSERT ON pithy_ledger_transactions WHEN NEW.kind = 'release' AND NEW.user_id = 'bo' BEGIN SELECT RAISE(ABORT, 'outage'); END",
      );
      await expect(run(stub, (s) => s.close("ada"))).rejects.toThrow(/outage/);
      expect((await meta(stub)).ending?.settledSeats).toEqual(["ada"]);
      await env.DB.exec("DROP TRIGGER outage");
      if (by === "close") await run(stub, (s) => s.close("bo"));
      else await fire(stub);
      expect((await stateOf(stub)).log).toEqual(["join:bo", "act:ada", "act:bo", "leave:ada", "leave:bo"]);
      expect(await phaseOf(stub)).toBe("resolved");
      expect(await alarmAt(stub)).toBeNull();
      for (const player of ["ada", "bo"]) expect((await book().balance(player, CUR)).held).toBe(0);
    },
  );

  test("a deadline whose result cannot be written is retried, and settles once", async () => {
    errors();
    behavior.onAbandon = (session) => forfeit(session);
    const { id, stub } = await stakes();
    await fail("pithy_multiplayer_results");
    await fire(stub);
    expect(await phaseOf(stub)).toBe("active");
    expect(await sessionIndex(multiplayerDatabase(env.DB)).get(id)).toBeDefined();
    // The stakes are paid. Nobody may play on, or close it into a refund.
    await expect(run(stub, (s) => s.action("ada", {}))).rejects.toThrow(/ending/);
    await fire(stub);
    await env.DB.exec("DROP TRIGGER outage");
    await expect(run(stub, (s) => s.closeByOperator("k1", "why"))).rejects.toThrow(/not in flight/);
    expect(await phaseOf(stub)).toBe("resolved");
    expect(await result(id)).toMatchObject({ status: "resolved", winnerUserId: "ada" });
    expect(await balances()).toEqual({ ada: money(110), bo: money(90) });
  });

  test("an ending is retried for as long as it takes", async () => {
    errors();
    const { stub } = await stakes();
    await fail("pithy_multiplayer_results");
    for (let attempt = 0; attempt < 12; attempt++) await fire(stub);
    expect(await phaseOf(stub)).toBe("active");
    await env.DB.exec("DROP TRIGGER outage");
    await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
  });

  test("an operator's close that fails is finished by the alarm, and its retry is answered as the close", async () => {
    errors();
    behavior.onAbandon = (session) => refund(session);
    const { stub } = await stakes();
    await env.DB.exec(
      "CREATE TRIGGER outage BEFORE DELETE ON pithy_multiplayer_sessions BEGIN SELECT RAISE(ABORT, 'outage'); END",
    );
    await expect(run(stub, (s) => s.closeByOperator("k1", "why"))).rejects.toThrow(/outage/);
    await env.DB.exec("DROP TRIGGER outage");
    await fire(stub);
    expect(await phaseOf(stub)).toBe("abandoned");
    expect(await balances()).toEqual({ ada: money(100), bo: money(100) });
    expect((await run(stub, (s) => s.closeByOperator("k1", "why"))).replayed).toBe(false);
    expect((await run(stub, (s) => s.closeByOperator("k1", "why"))).replayed).toBe(true);
  });

  test("an operator's close replaces an ending the ledger refuses", async () => {
    errors();
    behavior.onAbandon = (session, _state, reason) => (reason === "deadline" ? forfeit(session) : refund(session));
    const { stub } = await stakes();
    // A purge erases bo's ledger rows before the match ends, so the forfeit has nothing to capture.
    await env.DB.exec("DELETE FROM pithy_ledger_holds WHERE user_id = 'bo'");
    await fire(stub);
    await fire(stub);
    expect(await phaseOf(stub)).toBe("active");
    await run(stub, (s) => s.closeByOperator("k1", "A player's account was erased."));
    expect(await phaseOf(stub)).toBe("abandoned");
    expect((await balances()).ada).toEqual(money(100));
  });

  test("a game completed before its deadline resolves, and its model is not asked about abandoning", async () => {
    const asked = vi.fn();
    behavior.onAbandon = () => {
      asked();
      return { kind: "nothing" };
    };
    const { id, stub } = await play(staked({ turnTimeoutMs: 1_000 }));
    await runInDurableObject(stub, async (_s, state) => {
      const stored = (await state.storage.get("modelState")) as Clockwork;
      await state.storage.put("modelState", { ...stored, ticks: 100 });
    });
    await fire(stub);
    expect(await result(id)).toMatchObject({ status: "resolved", winnerUserId: "ada" });
    expect(asked).not.toHaveBeenCalled();
  });
});
