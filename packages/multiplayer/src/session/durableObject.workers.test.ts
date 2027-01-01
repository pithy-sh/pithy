// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { LogRecord } from "@pithy-sh/core/src/logger/record";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { ledger } from "@pithy-sh/ledger/src/capability";
import type { MigrationProvider } from "kysely/migration";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { MULTIPLAYER_MIGRATION_ORDER, multiplayer } from "../capability";
import { resultStore } from "../data/store";
import { type GameModel, registerGameModel } from "../game/model";
import { MULTIPLAYER_MIGRATIONS } from "../migrations/chain";
import { steppedClock } from "../test-utils/clock";
import type { MultiplayerSession } from "./durableObject";
import type { GameSnapshot } from "./state";

// The composition an adopter's `createEntrypoint` performs at load: every capability's `compose` hook over
// the whole set. It is what hands the session its ledger and its leaderboard, which the session never imports;
// the Durable Object runs in this isolate, so it reads what this composed.
const composed = [
  ledger({ currencies: [{ code: "chips", name: "Chips" }] }),
  leaderboard({ boards: [{ key: "wins", direction: "desc", aggregation: "sum" }] }),
  multiplayer({ games: [{ key: "tic-tac-toe", kind: "connect-n", rules: { rows: 3, cols: 3, connect: 3 } }] }),
];
for (const capability of composed) capability.compose?.({ capabilities: composed });

function provider(): MigrationProvider {
  const registry = createMigrationRegistry([
    {
      database: "app",
      namespace: "multiplayer",
      order: MULTIPLAYER_MIGRATION_ORDER,
      migrations: MULTIPLAYER_MIGRATIONS,
    },
  ]);
  const found = registry.app;
  if (!found) throw new Error('expected a provider for database "app"');
  return found;
}

beforeEach(async () => {
  for (const t of [
    "pithy_multiplayer_results",
    "pithy_multiplayer_sessions",
    "pithy_multiplayer_void_keys",
    "pithy_migrations",
    "pithy_migrations_lock",
  ]) {
    await env.DB.exec(`DROP TABLE IF EXISTS ${t}`);
  }
  await runMigrations(env.DB, provider());
});

/** A commit-reveal battle snapshot: pick 3 offense/defense from 4. */
function battle(over: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    key: "battle",
    kind: "battle",
    mode: "match",
    players: 2,
    turnTimeoutMs: null,
    leaderboard: null,
    rules: {
      offense: {
        pick: 3,
        moves: [
          { name: "fire", power: 10 },
          { name: "ice", power: 8 },
          { name: "wind", power: 6 },
          { name: "stone", power: 4 },
        ],
      },
      defense: {
        pick: 3,
        moves: [
          { name: "guard-fire", blocks: "fire" },
          { name: "guard-ice", blocks: "ice" },
          { name: "guard-wind", blocks: "wind" },
          { name: "guard-stone", blocks: "stone" },
        ],
      },
    },
    ...over,
  };
}

/** A tic-tac-toe snapshot. */
function tictactoe(over: Partial<GameSnapshot> = {}): GameSnapshot {
  return {
    key: "ttt",
    kind: "connect-n",
    mode: "match",
    players: 2,
    turnTimeoutMs: null,
    leaderboard: null,
    rules: { rows: 3, cols: 3, connect: 3 },
    ...over,
  };
}

function newSession() {
  const id = env.SESSIONS.newUniqueId();
  return { id, stub: env.SESSIONS.get(id) };
}

/**
 * Capture the structured records the Worker logger emits while a test runs. The adapter's sink is one
 * JSON line per record through `console.log` — the Workers Logs ingest itself — so parsing those lines
 * back asserts on exactly what the dashboard would index. Anything that is not one of our records is
 * ignored rather than failing the parse.
 */
function capturedRecords(): { records: LogRecord[]; restore: () => void } {
  const records: LogRecord[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => {
    if (typeof line !== "string") return;
    let json: unknown;
    try {
      json = JSON.parse(line);
    } catch {
      return;
    }
    const parsed = LogRecord.safeParse(json);
    if (parsed.success) records.push(parsed.data);
  });
  return { records, restore: () => spy.mockRestore() };
}

type SimultaneousView = {
  phase: string;
  you: { submission: unknown; submitted: boolean };
  opponents: { userId: string; submitted: boolean; submission: unknown }[];
};

describe("commit-reveal, end to end (the flagship example)", () => {
  test("two players secretly pick, neither sees the other, the server resolves and writes D1", async () => {
    const { id, stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(battle(), "alice"));
    const joined = await runInDurableObject(stub, (s: MultiplayerSession) => s.join("bob"));
    expect(joined.phase).toBe("active");

    const aliceCommit = { offense: ["fire", "ice", "wind"], defense: ["guard-stone", "guard-fire", "guard-ice"] };
    const afterAlice = await runInDurableObject(stub, (s: MultiplayerSession) => s.action("alice", aliceCommit));
    const aliceState = afterAlice.state as SimultaneousView;
    expect(aliceState.you.submission).toEqual(aliceCommit);
    expect(aliceState.opponents[0]?.submission).toBeNull(); // bob's moves hidden
    expect(afterAlice.phase).toBe("active");

    // Bob sees that alice has committed but not what.
    const bobView = await runInDurableObject(stub, (s: MultiplayerSession) => s.view("bob"));
    expect((bobView.state as SimultaneousView).opponents[0]?.submitted).toBe(true);
    expect((bobView.state as SimultaneousView).opponents[0]?.submission).toBeNull();

    const bobCommit = { offense: ["fire", "ice", "stone"], defense: ["guard-fire", "guard-ice", "guard-wind"] };
    const afterBob = await runInDurableObject(stub, (s: MultiplayerSession) => s.action("bob", bobCommit));
    expect(afterBob.phase).toBe("resolved");
    expect(afterBob.outcome?.scores).toEqual({ alice: 0, bob: 0 }); // mutual full block → draw
    expect(afterBob.outcome?.draw).toBe(true);

    // The reveal: alice now sees bob's commit.
    const aliceAfter = await runInDurableObject(stub, (s: MultiplayerSession) => s.view("alice"));
    expect((aliceAfter.state as SimultaneousView).opponents[0]?.submission).toEqual(bobCommit);

    const stored = await resultStore(env.DB).get(id.toString());
    expect(stored?.status).toBe("resolved");
    expect(stored?.players).toEqual(["alice", "bob"]);
    expect(stored?.draw).toBe(true);
  });

  test("a non-member cannot act; a full session cannot be joined; committing twice is rejected", async () => {
    const { stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(battle(), "alice"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("bob"));
    const commit = { offense: ["fire", "ice", "wind"], defense: ["guard-fire", "guard-ice", "guard-wind"] };

    await expect(runInDurableObject(stub, (s: MultiplayerSession) => s.action("mallory", commit))).rejects.toThrow(
      /multiplayer\/not_a_member/,
    );
    await expect(runInDurableObject(stub, (s: MultiplayerSession) => s.join("carol"))).rejects.toThrow(
      /multiplayer\/session_full/,
    );
    await runInDurableObject(stub, (s: MultiplayerSession) => s.action("alice", commit));
    await expect(runInDurableObject(stub, (s: MultiplayerSession) => s.action("alice", commit))).rejects.toThrow(
      /multiplayer\/invalid_transition/,
    );
  });
});

type GridView = { turn: string; yourTurn: boolean; game: { board: (string | null)[][]; moves: number } };

describe("sequential (tic-tac-toe), end to end", () => {
  test("players take turns on a visible board and a line of three wins, recorded in D1", async () => {
    const { id, stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(tictactoe(), "x"));
    const joined = await runInDurableObject(stub, (s: MultiplayerSession) => s.join("o"));
    expect(joined.phase).toBe("active");
    // The board is open — both see it, x moves first.
    expect((joined.state as GridView).turn).toBe("x");

    const move = (player: string, row: number, col: number) =>
      runInDurableObject(stub, (s: MultiplayerSession) => s.action(player, { row, col }));
    await move("x", 0, 0);
    await move("o", 1, 0);
    await move("x", 0, 1);
    await move("o", 1, 1);
    const win = await move("x", 0, 2); // x completes the top row
    expect(win.phase).toBe("resolved");
    expect(win.outcome?.winnerUserId).toBe("x");
    expect(win.outcome?.draw).toBe(false);

    const stored = await resultStore(env.DB).get(id.toString());
    expect(stored?.winnerUserId).toBe("x");
  });

  test("moving out of turn and onto a taken cell are rejected", async () => {
    const { stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(tictactoe(), "x"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("o"));
    // o tries to move first — not their turn.
    await expect(
      runInDurableObject(stub, (s: MultiplayerSession) => s.action("o", { row: 0, col: 0 })),
    ).rejects.toThrow(/multiplayer\/invalid_transition/);
    await runInDurableObject(stub, (s: MultiplayerSession) => s.action("x", { row: 0, col: 0 }));
    // o claims a taken cell.
    await expect(
      runInDurableObject(stub, (s: MultiplayerSession) => s.action("o", { row: 0, col: 0 })),
    ).rejects.toThrow(/multiplayer\/invalid_move/);
  });
});

/**
 * A model whose action schema transforms: a tally arrives as a numeric string and parses to a number. The
 * output is not valid input again, so a session that handed `apply` the parsed output would refuse every
 * legal action when `apply` parses its own input, as every built-in pattern does.
 */
const TallyAction = z
  .object({ add: z.string().regex(/^\d+$/).transform(Number).describe("How much to add, as digits.") })
  .describe("One tally action.");
type TallyState = { total: number };
const tallyModel: GameModel<Record<string, never>, TallyState> = {
  kind: "test-tally",
  config: z.object({}).describe("No rules."),
  state: z.object({ total: z.number().describe("The running total.") }).describe("Tally state."),
  action: TallyAction,
  init: () => ({ total: 0 }),
  apply: (_ctx, state, _playerId, action) => ({ state: { total: state.total + TallyAction.parse(action).add } }),
  isComplete: (_ctx, state) => state.total >= 5,
  resolve: () => ({ outcome: { scores: {}, winnerUserId: null, draw: true } }),
  redact: (_ctx, state) => state,
};
registerGameModel(tallyModel);

function tally(): GameSnapshot {
  return {
    key: "tally",
    kind: "test-tally",
    mode: "match",
    players: 2,
    turnTimeoutMs: null,
    leaderboard: null,
    rules: {},
  };
}

describe("the declared action schema is a gate, not a rewrite", () => {
  test("apply gets the payload as sent, so a schema with a transform still applies", async () => {
    const { stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(tally(), "a"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("b"));
    const once = await runInDurableObject(stub, (s: MultiplayerSession) => s.action("a", { add: "2" }));
    expect((once.state as TallyState).total).toBe(2);
    const done = await runInDurableObject(stub, (s: MultiplayerSession) => s.action("b", { add: "3" }));
    expect(done.phase).toBe("resolved");
  });

  test("a payload the schema refuses is validation/invalid_input and never reaches apply", async () => {
    const { stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(tally(), "a"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("b"));
    await expect(runInDurableObject(stub, (s: MultiplayerSession) => s.action("a", { add: 2 }))).rejects.toThrow(
      /validation\/invalid_input/,
    );
  });
});

describe("the action deadline alarm (game-agnostic)", () => {
  afterEach(() => void vi.useRealTimers());

  test("a session whose deadline passes with the game unfinished is abandoned", async () => {
    const clock = steppedClock();
    const { id, stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(battle({ turnTimeoutMs: 1000 }), "alice"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("bob"));
    await runInDurableObject(stub, (s: MultiplayerSession) =>
      s.action("alice", { offense: ["fire", "ice", "wind"], defense: ["guard-fire", "guard-ice", "guard-wind"] }),
    );

    clock.advance(1000);
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    const view = await runInDurableObject(stub, (s: MultiplayerSession) => s.view("alice"));
    expect(view.phase).toBe("abandoned");
    const stored = await resultStore(env.DB).get(id.toString());
    expect(stored?.status).toBe("abandoned");
  });

  test("the alarm is idempotent — a resolved session is not clobbered", async () => {
    const { stub } = newSession();
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(tictactoe({ turnTimeoutMs: 1000 }), "x"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("o"));
    const move = (p: string, r: number, c: number) =>
      runInDurableObject(stub, (s: MultiplayerSession) => s.action(p, { row: r, col: c }));
    await move("x", 0, 0);
    await move("o", 1, 0);
    await move("x", 0, 1);
    await move("o", 1, 1);
    await move("x", 0, 2); // x wins
    await runInDurableObject(stub, (s: MultiplayerSession) => s.alarm());
    const view = await runInDurableObject(stub, (s: MultiplayerSession) => s.view("x"));
    expect(view.phase).toBe("resolved");
    expect(view.outcome?.winnerUserId).toBe("x");
  });
});

describe("provably-fair randomness", () => {
  test("the seed hash is committed from the start and the seed is revealed only when terminal", async () => {
    const { stub } = newSession();
    const created = await runInDurableObject(stub, (s: MultiplayerSession) => s.create(tictactoe(), "x"));
    // Commitment present up front; the seed itself is withheld while live.
    expect(created.fairness.seedHash).toMatch(/^[0-9a-f]{64}$/);
    expect(created.fairness.seed).toBeNull();

    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("o"));
    const move = (p: string, r: number, c: number) =>
      runInDurableObject(stub, (s: MultiplayerSession) => s.action(p, { row: r, col: c }));
    await move("x", 0, 0);
    await move("o", 1, 0);
    await move("x", 0, 1);
    await move("o", 1, 1);
    const done = await move("x", 0, 2); // x wins → terminal

    // Now the seed is revealed and verifiably matches the commitment.
    expect(done.fairness.seed).toMatch(/^[0-9a-f]{32}$/);
    const seedBytes = Uint8Array.from((done.fairness.seed?.match(/../g) ?? []).map((h) => Number.parseInt(h, 16)));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", seedBytes));
    expect([...digest].map((b) => b.toString(16).padStart(2, "0")).join("")).toBe(done.fairness.seedHash);
  });
});

describe("leaderboard publish is best-effort", () => {
  test("a failing publish (no leaderboard table) still resolves and records the result", async () => {
    const { id, stub } = newSession();
    const game = battle({
      leaderboard: { board: "wins", direction: "desc", aggregation: "sum", points: { win: 3, draw: 1, loss: 0 } },
    });
    await runInDurableObject(stub, (s: MultiplayerSession) => s.create(game, "alice"));
    await runInDurableObject(stub, (s: MultiplayerSession) => s.join("bob"));
    await runInDurableObject(stub, (s: MultiplayerSession) =>
      s.action("alice", { offense: ["fire", "ice", "wind"], defense: ["guard-fire", "guard-ice", "guard-wind"] }),
    );
    const done = await runInDurableObject(stub, (s: MultiplayerSession) =>
      s.action("bob", { offense: ["ice", "wind", "stone"], defense: ["guard-ice", "guard-wind", "guard-stone"] }),
    );
    expect(done.phase).toBe("resolved");
    const stored = await resultStore(env.DB).get(id.toString());
    expect(stored?.status).toBe("resolved");
  });

  test("the swallowed failure is still visible: one structured error record, payload and all", async () => {
    const { id, stub } = newSession();
    const game = battle({
      leaderboard: { board: "wins", direction: "desc", aggregation: "sum", points: { win: 3, draw: 1, loss: 0 } },
    });
    // The Worker adapter's sink is `console.log(serializeRecord(record))` — that line IS the Workers Logs
    // ingest, so reading it back is reading what the dashboard would index.
    const emitted = capturedRecords();
    try {
      await runInDurableObject(stub, (s: MultiplayerSession) => s.create(game, "alice"));
      await runInDurableObject(stub, (s: MultiplayerSession) => s.join("bob"));
      await runInDurableObject(stub, (s: MultiplayerSession) =>
        s.action("alice", { offense: ["fire", "ice", "wind"], defense: ["guard-fire", "guard-ice", "guard-wind"] }),
      );
      await runInDurableObject(stub, (s: MultiplayerSession) =>
        s.action("bob", { offense: ["ice", "wind", "stone"], defense: ["guard-ice", "guard-wind", "guard-stone"] }),
      );
    } finally {
      emitted.restore();
    }

    const record = emitted.records.find((r) => r.name === "multiplayer:session");
    expect(record).toBeDefined();
    expect(record?.level).toBe("error");
    expect(record?.msg).toBe("leaderboard publish failed");
    expect(record?.fields).toMatchObject({ session: id.toString(), board: "wins" });
    // The throw is a bare D1 error, so it rides the reserved `error` field as a wrapped PithyError — the
    // cause text survives in `detail` rather than being stringified into the message.
    expect(record?.error?.code).toBe("core/internal");
    expect(record?.error?.detail).toMatch(/no such table/);
  });
});
