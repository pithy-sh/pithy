// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import type { LedgerEffect } from "../game/effects";
import type { AbandonResult } from "../game/model";
import { judgeAbandonment } from "./abandonment";

const PLAYERS = ["ada", "bo"];
const capture: LedgerEffect = { op: "capture", ref: "s:bo" };
const forfeit: AbandonResult = {
  kind: "forfeit",
  forfeitedBy: ["bo"],
  outcome: { scores: { ada: 1, bo: 0 }, winnerUserId: "ada", draw: false },
  effects: [capture],
};

describe("judgeAbandonment", () => {
  test("a forfeit on the deadline stands, with its outcome and effects", () => {
    expect(judgeAbandonment(forfeit, "deadline", PLAYERS)).toEqual({
      outcome: forfeit.outcome,
      effects: [capture],
      refused: null,
    });
  });

  test.each(["failed-wake", "operator"] as const)("a forfeit for %s is refused, and settles nothing", (reason) => {
    const judged = judgeAbandonment(forfeit, reason, PLAYERS);
    expect(judged).toMatchObject({ outcome: null, effects: [] });
    expect(judged.refused).toMatch(/forfeit/);
  });

  test.each([
    ["no winner", { ...forfeit, outcome: { ...forfeit.outcome, winnerUserId: null } }],
    ["a draw", { ...forfeit, outcome: { ...forfeit.outcome, draw: true } }],
    ["a winner who is not playing", { ...forfeit, outcome: { ...forfeit.outcome, winnerUserId: "mallory" } }],
    ["a winner who forfeited", { ...forfeit, forfeitedBy: ["ada"] }],
    ["nobody forfeiting", { ...forfeit, forfeitedBy: [] }],
    ["a stranger forfeiting", { ...forfeit, forfeitedBy: ["mallory"] }],
  ])("a forfeit with %s is refused", (_name, result) => {
    expect(judgeAbandonment(result as AbandonResult, "deadline", PLAYERS)).toMatchObject({
      outcome: null,
      effects: [],
      refused: expect.any(String),
    });
  });

  test("a refund releases, for any reason", () => {
    const effects = [{ op: "release", ref: "s:ada" }] as const;
    for (const reason of ["deadline", "failed-wake", "operator"] as const) {
      expect(judgeAbandonment({ kind: "refund", effects }, reason, PLAYERS)).toEqual({
        outcome: null,
        effects,
        refused: null,
      });
    }
  });

  test("a refund that does anything but release is refused whole", () => {
    const sneaky = { kind: "refund", effects: [{ op: "release", ref: "s:ada" }, capture] } as unknown as AbandonResult;
    expect(judgeAbandonment(sneaky, "deadline", PLAYERS)).toMatchObject({ effects: [], refused: expect.any(String) });
  });

  test("nothing to settle settles nothing, and an unknown answer is refused", () => {
    expect(judgeAbandonment({ kind: "nothing" }, "operator", PLAYERS)).toEqual({
      outcome: null,
      effects: [],
      refused: null,
    });
    expect(judgeAbandonment(undefined as unknown as AbandonResult, "operator", PLAYERS).refused).toBeTruthy();
  });
});
