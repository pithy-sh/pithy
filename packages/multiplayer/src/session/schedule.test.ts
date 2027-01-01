// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { MAX_WAKE_RETRIES, nextAlarmAt, plannedWake, retryDelay } from "./schedule";

describe("plannedWake", () => {
  test("null is never, and a fractional time rounds up so the wake is never early", () => {
    expect(plannedWake(null)).toBeNull();
    expect(plannedWake(1000)).toBe(1000);
    expect(plannedWake(1000.2)).toBe(1001);
  });

  test.each([Number.NaN, Number.POSITIVE_INFINITY, -1, 0, 9e15, undefined, "1000"])("refuses %s", (value) => {
    expect(() => plannedWake(value as number)).toThrow(/wake/);
  });
});

describe("retryDelay", () => {
  test("grows with each failure, and is capped", () => {
    const delays = Array.from({ length: MAX_WAKE_RETRIES }, (_, i) => retryDelay(i + 1));
    expect(MAX_WAKE_RETRIES).toBe(5);
    for (let i = 1; i < delays.length; i++) expect(delays[i]).toBeGreaterThan(delays[i - 1] as number);
    expect(retryDelay(6)).toBeGreaterThan(delays.at(-1) as number);
    expect(retryDelay(500)).toBe(retryDelay(6));
  });
});

describe("nextAlarmAt", () => {
  const base = { phase: "active", deadline: null } as const;
  const retry = { failures: 1, now: 10, retryAt: 900, resolvedHolds: [] };

  test("the earlier of the wake and the deadline", () => {
    expect(nextAlarmAt({ ...base, deadline: 500, wakeAt: 200 })).toBe(200);
    expect(nextAlarmAt({ ...base, deadline: 100, wakeAt: 200 })).toBe(100);
    expect(nextAlarmAt({ ...base, deadline: 500 })).toBe(500);
    expect(nextAlarmAt({ ...base, wakeAt: 200 })).toBe(200);
    expect(nextAlarmAt(base)).toBeNull();
  });

  test("a failed wake waits out its retry, even past the deadline", () => {
    expect(nextAlarmAt({ ...base, deadline: 500, wakeAt: 200, wakeRetry: retry })).toBe(900);
  });

  test("an ending session waits only for its next attempt, and an ended one for nothing", () => {
    const ending = { ...retry, kind: "abandon", retryAt: 700, settledSeats: [] } as const;
    expect(nextAlarmAt({ ...base, deadline: 500, wakeAt: 200, ending: { ...ending, settledSeats: [] } })).toBe(700);
    expect(nextAlarmAt({ phase: "resolved", deadline: 500, wakeAt: 200 })).toBeNull();
  });
});
