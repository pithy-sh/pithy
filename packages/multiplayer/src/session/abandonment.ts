// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { LedgerEffect } from "../game/effects";
import type { AbandonReason, AbandonResult, ModelOutcome } from "../game/model";

/** What the session does with a model's answer to `onAbandon`. */
export interface AbandonJudgment {
  /** The forfeit's result, or null when the match ends with no winner. */
  outcome: ModelOutcome | null;
  /** What to settle. */
  effects: readonly LedgerEffect[];
  /** Why the answer was refused, for the log, or null when it stands. A refused answer settles nothing. */
  refused: string | null;
}

/** What is wrong with a forfeit, or null. */
function forfeitFault(
  result: Extract<AbandonResult, { kind: "forfeit" }>,
  reason: AbandonReason,
  players: readonly string[],
): string | null {
  if (reason !== "deadline")
    return `A forfeit is valid only when the deadline passed, and this match ended by ${reason}.`;
  const { winnerUserId, draw } = result.outcome;
  if (winnerUserId === null || draw) return "A forfeit names a winner and is never a draw.";
  if (!players.includes(winnerUserId)) return "A forfeit's winner must be playing.";
  if (result.forfeitedBy.length === 0) return "A forfeit names who forfeited.";
  if (!result.forfeitedBy.every((player) => players.includes(player))) return "Only a player can forfeit.";
  if (result.forfeitedBy.includes(winnerUserId)) return "A player who forfeited cannot win.";
  return null;
}

/**
 * Hold a model's `onAbandon` answer to the rules that protect a player's stake: one player is paid another's only by
 * a forfeit, a forfeit needs the deadline, and a refund does nothing but release.
 */
export function judgeAbandonment(
  result: AbandonResult,
  reason: AbandonReason,
  players: readonly string[],
): AbandonJudgment {
  const refuse = (refused: string): AbandonJudgment => ({ outcome: null, effects: [], refused });
  switch (result?.kind) {
    case "forfeit": {
      const fault = forfeitFault(result, reason, players);
      return fault ? refuse(fault) : { outcome: result.outcome, effects: result.effects ?? [], refused: null };
    }
    case "refund":
      if (result.effects.some((effect) => effect.op !== "release")) {
        return refuse("A refund may only release holds.");
      }
      return { outcome: null, effects: result.effects, refused: null };
    case "nothing":
      return { outcome: null, effects: [], refused: null };
    default:
      return refuse("onAbandon must answer with a forfeit, a refund or nothing.");
  }
}
