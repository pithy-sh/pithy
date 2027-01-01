// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { vi } from "vitest";

/**
 * A clock a test moves by hand, for a session whose alarm the test fires by hand. Only `Date` is faked. It starts a
 * day ahead of the real one, so an alarm set against it never fires on its own.
 */
export function steppedClock(): { now(): number; advance(ms: number): number } {
  let at = Math.ceil(Date.now()) + 86_400_000;
  vi.useFakeTimers({ toFake: ["Date"], now: at });
  return {
    now: () => at,
    advance(ms) {
      at += ms;
      vi.setSystemTime(at);
      return at;
    },
  };
}
