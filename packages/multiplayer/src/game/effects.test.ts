// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { applyLedgerEffects, type LedgerEffect } from "./effects";

/**
 * The ledger reaches a session from the composition, never through an import. What that leaves to test
 * here is the absent case: a game that moves no balance needs no ledger, and one that does refuses without one
 * rather than playing for stakes nobody recorded. The settlement itself runs against the real ledger in
 * `wager.workers.test.ts`.
 */
const d1 = {} as D1Database;
const HOLD: LedgerEffect = { op: "hold", userId: "alice", currency: "chips", amount: 10, ref: "s1:alice:stake" };

describe("applyLedgerEffects", () => {
  test("a game that moves no balance needs no ledger", async () => {
    await expect(applyLedgerEffects(d1, [], undefined)).resolves.toBeUndefined();
  });

  test("a game that moves a balance, with no ledger composed, refuses and names the fix", async () => {
    const refusal = await applyLedgerEffects(d1, [HOLD], undefined).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(PithyError);
    expect((refusal as PithyError).payload.action).toContain("ledger(...)");
  });

  test("settles through the ledger it was handed", async () => {
    const calls: string[] = [];
    const ledger = new Proxy(
      {},
      {
        get:
          (_target, op: string) =>
          async (...args: unknown[]) =>
            void calls.push(`${op}:${String(args[0])}`),
      },
    );
    await applyLedgerEffects(d1, [HOLD], { openLedger: () => ledger as never });
    expect(calls).toEqual(["hold:alice"]);
  });

  describe("a release whose hold is gone", () => {
    const RELEASE: LedgerEffect = { op: "release", ref: "s1:ada:bet" };
    /** A ledger whose `release` throws `failure`, and records every other call. */
    function failingRelease(failure: unknown, calls: string[] = []) {
      return {
        openLedger: () =>
          ({
            release: async () => {
              throw failure;
            },
            hold: async (userId: string) => void calls.push(`hold:${userId}`),
          }) as never,
      };
    }
    const missing = () =>
      new PithyError({ code: "ledger/hold_not_found", status: 404, message: "That hold does not exist." });

    test("fails by default: a move that releases a hold it never took is a bug, not a settlement", async () => {
      await expect(applyLedgerEffects(d1, [RELEASE], failingRelease(missing()))).rejects.toThrow(/does not exist/);
    });

    test("is settled when settling a seat out, and the effects after it still run", async () => {
      const calls: string[] = [];
      await applyLedgerEffects(d1, [RELEASE, HOLD], failingRelease(missing(), calls), { settlingOut: true });
      expect(calls).toEqual(["hold:alice"]);
    });

    const notOpen = () =>
      new PithyError({ code: "ledger/hold_not_open", status: 409, message: "That hold is not open." });

    test("so is a release of a hold already resolved, and only when settling out", async () => {
      await expect(applyLedgerEffects(d1, [RELEASE], failingRelease(notOpen()))).rejects.toThrow(/not open/);
      await applyLedgerEffects(d1, [RELEASE], failingRelease(notOpen()), { settlingOut: true });
    });

    test("anything else a release throws still fails, settling out or not", async () => {
      const outage = new Error("D1 is down");
      await expect(applyLedgerEffects(d1, [RELEASE], failingRelease(outage), { settlingOut: true })).rejects.toBe(
        outage,
      );
    });
  });

  describe("a replay of effects that half landed", () => {
    const CAPTURE: LedgerEffect = { op: "capture", ref: "s1:bo:stake" };
    const PAYOUT: LedgerEffect = { op: "credit", userId: "ada", currency: "chips", amount: 5, ref: "s1:payout" };
    /** A ledger that resolves each hold once, as the real one does, and fails a credit `outages` times. */
    function ledger(outages: number) {
      const resolved = new Set<string>();
      const credits: string[] = [];
      const capture = async (ref: string) => {
        if (resolved.has(ref)) {
          throw new PithyError({ code: "ledger/hold_not_open", status: 409, message: "That hold is not open." });
        }
        resolved.add(ref);
      };
      const credit = async (_user: string, _currency: string, _amount: number, ref: string) => {
        if (outages-- > 0) throw new Error("D1 is down");
        credits.push(ref);
      };
      return { credits, resolved, peer: { openLedger: () => ({ capture, credit }) as never } };
    }

    test("the holds an attempt resolved are remembered, so its replay pays out", async () => {
      const { peer, credits } = ledger(1);
      const resolvedHolds = new Set<string>();
      await expect(applyLedgerEffects(d1, [CAPTURE, PAYOUT], peer, { resolvedHolds })).rejects.toThrow(/down/);
      expect([...resolvedHolds]).toEqual([CAPTURE.ref]);
      await applyLedgerEffects(d1, [CAPTURE, PAYOUT], peer, { resolvedHolds });
      expect(credits).toEqual(["s1:payout"]);
    });

    test("a hold no attempt resolved is still refused, and is not remembered", async () => {
      const { peer, credits, resolved } = ledger(0);
      resolved.add(CAPTURE.ref);
      const resolvedHolds = new Set<string>();
      for (let attempt = 0; attempt < 2; attempt++) {
        await expect(applyLedgerEffects(d1, [CAPTURE, PAYOUT], peer, { resolvedHolds })).rejects.toThrow(/not open/);
      }
      expect(credits).toEqual([]);
    });
  });
});
