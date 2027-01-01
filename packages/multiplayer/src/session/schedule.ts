// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import { isTerminal, type SessionMeta } from "./state";

/**
 * When a session's one alarm should fire, as pure functions. A Durable Object has a single alarm, and a session has
 * up to four things to wait for: the game's next wake, a failed wake's retry, the match deadline, and the next
 * attempt at an ending that failed.
 */

/** How many times a failed wake is retried before the session is abandoned. */
export const MAX_WAKE_RETRIES = 5;

/** The wait before each retry, by how many attempts have failed. The last one repeats. */
const RETRY_DELAYS_MS = [1_000, 5_000, 15_000, 60_000, 300_000, 3_600_000] as const;

/** How long to wait after the `failures`th failed attempt. */
export function retryDelay(failures: number): number {
  return RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length) - 1] ?? RETRY_DELAYS_MS[0];
}

/** The latest time a `Date` can hold. */
const MAX_TIME = 8.64e15;

/** What a model's `nextWakeAt` answered, as a time the alarm can be set to. Anything but a real time is refused. */
export function plannedWake(at: number | null): number | null {
  if (at === null) return null;
  if (typeof at !== "number" || !(at > 0 && at <= MAX_TIME)) {
    throw new InternalError({
      message: "The game asked to wake at a time that does not exist.",
      detail: `nextWakeAt returned ${String(at)}; it must be a time in ms since the epoch, or null for never.`,
    });
  }
  return Math.ceil(at);
}

/** When the session's alarm should fire next, or null when it waits for nobody but a player. */
export function nextAlarmAt(
  meta: Pick<SessionMeta, "phase" | "deadline" | "wakeAt" | "wakeRetry" | "ending">,
): number | null {
  if (isTerminal(meta.phase)) return null;
  if (meta.ending) return meta.ending.retryAt;
  // A due wake runs before the deadline is judged, so a failing one holds the deadline off until it settles.
  if (meta.wakeRetry) return meta.wakeRetry.retryAt;
  const wakeAt = meta.wakeAt ?? null;
  if (wakeAt === null) return meta.deadline;
  return meta.deadline === null ? wakeAt : Math.min(wakeAt, meta.deadline);
}
