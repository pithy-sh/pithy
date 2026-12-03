// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import {
  CadenceInput,
  cadenceOf,
  dueWindows,
  latestDueStart,
  MAX_CATCH_UP,
  offsetMinutes,
  runInstanceId,
  SETTLE_MINUTES,
  tickInstanceId,
} from "./cadence";

const at = (iso: string) => new Date(iso);

describe("CadenceInput", () => {
  test("takes daily at a time, hourly at minutes and weekly on a day", () => {
    expect(CadenceInput.parse({ every: "daily", at: "02:15" })).toEqual({ every: "daily", at: "02:15" });
    expect(CadenceInput.parse({ every: "hourly" })).toEqual({ every: "hourly", at: "00:00" });
    expect(CadenceInput.parse({ every: "weekly", at: "06:00", on: "monday" }).on).toBe("monday");
  });

  test("refuses a weekly schedule with no day, a day on any other, an hour on an hourly one, and a bad clock", () => {
    for (const bad of [
      { every: "weekly" },
      { every: "daily", on: "monday" },
      { every: "hourly", at: "01:15" },
      { every: "daily", at: "24:00" },
      { every: "daily", at: "2:15" },
      { every: "monthly" },
    ]) {
      expect(CadenceInput.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("offsetMinutes and cadenceOf", () => {
  test("store the offset into the period, and read it back as it was named", () => {
    const cases = [
      { every: "hourly", at: "00:45" },
      { every: "daily", at: "02:15" },
      { every: "weekly", at: "06:30", on: "wednesday" },
    ] as const;
    expect(cases.map((each) => offsetMinutes(CadenceInput.parse(each)))).toEqual([45, 135, 2 * 1440 + 390]);
    for (const each of cases) {
      const parsed = CadenceInput.parse(each);
      expect(cadenceOf(parsed.every, offsetMinutes(parsed))).toEqual(parsed);
    }
  });
});

describe("latestDueStart", () => {
  test("daily covers yesterday, due from the offset today", () => {
    expect(latestDueStart("daily", 135, at("2026-12-02T10:00:00Z"))).toEqual(at("2026-12-01T00:00:00Z"));
    expect(latestDueStart("daily", 135, at("2026-12-02T02:15:00Z"))).toEqual(at("2026-12-01T00:00:00Z"));
    expect(latestDueStart("daily", 135, at("2026-12-02T02:14:59Z"))).toEqual(at("2026-11-30T00:00:00Z"));
  });

  test("a window at the default offset waits for its last rows to be visible before it is due", () => {
    expect(SETTLE_MINUTES * 60_000).toBeGreaterThan(130_000);
    expect(latestDueStart("hourly", 0, at("2026-12-02T11:00:05Z"))).toEqual(at("2026-12-02T09:00:00Z"));
    expect(latestDueStart("hourly", 0, at("2026-12-02T11:15:00Z"))).toEqual(at("2026-12-02T10:00:00Z"));
    expect(latestDueStart("daily", 0, at("2026-12-02T00:00:00Z"))).toEqual(at("2026-11-30T00:00:00Z"));
    expect(latestDueStart("daily", 0, at("2026-12-02T00:15:00Z"))).toEqual(at("2026-12-01T00:00:00Z"));
    expect(latestDueStart("weekly", 0, at("2026-11-30T00:00:00Z"))).toEqual(at("2026-11-16T00:00:00Z"));
    expect(
      dueWindows({
        cadence: "hourly",
        offset: 0,
        nextStart: at("2026-12-02T10:00:00Z"),
        now: at("2026-12-02T11:00:05Z"),
      }).run,
    ).toEqual([]);
  });

  test("an offset past the settle delay is kept as it was named", () => {
    expect(latestDueStart("hourly", SETTLE_MINUTES, at("2026-12-02T10:05:00Z"))).toEqual(at("2026-12-02T09:00:00Z"));
    expect(latestDueStart("hourly", 1, at("2026-12-02T10:01:00Z"))).toEqual(at("2026-12-02T08:00:00Z"));
  });

  test("hourly covers the hour before, and weekly the Monday-to-Sunday week before", () => {
    expect(latestDueStart("hourly", 15, at("2026-12-02T10:20:00Z"))).toEqual(at("2026-12-02T09:00:00Z"));
    expect(latestDueStart("hourly", 15, at("2026-12-02T10:10:00Z"))).toEqual(at("2026-12-02T08:00:00Z"));
    // 2026-12-02 is a Wednesday; the week before began Monday 2026-11-23.
    expect(latestDueStart("weekly", 360, at("2026-12-02T10:00:00Z"))).toEqual(at("2026-11-23T00:00:00Z"));
    expect(latestDueStart("weekly", 360, at("2026-11-30T05:59:00Z"))).toEqual(at("2026-11-16T00:00:00Z"));
  });
});

describe("dueWindows", () => {
  test("runs yesterday's UTC day once it is due, and moves the next window to today", () => {
    const due = dueWindows({
      cadence: "daily",
      offset: 135,
      nextStart: at("2026-12-01T00:00:00Z"),
      now: at("2026-12-02T02:30:00Z"),
    });
    expect(due.run).toEqual([{ start: at("2026-12-01T00:00:00Z"), end: at("2026-12-02T00:00:00Z") }]);
    expect(due.skipped).toBeNull();
    expect(due.next).toEqual(at("2026-12-02T00:00:00Z"));
  });

  test("runs nothing before the window is due, and moves nothing", () => {
    const due = dueWindows({
      cadence: "daily",
      offset: 135,
      nextStart: at("2026-12-01T00:00:00Z"),
      now: at("2026-12-02T01:00:00Z"),
    });
    expect(due).toEqual({ run: [], skipped: null, next: at("2026-12-01T00:00:00Z") });
  });

  test("runs missed periods oldest first, up to seven, and skips the older ones as one span", () => {
    const due = dueWindows({
      cadence: "daily",
      offset: 0,
      nextStart: at("2026-11-20T00:00:00Z"),
      now: at("2026-12-02T00:15:00Z"),
    });
    expect(due.run).toHaveLength(MAX_CATCH_UP);
    expect(due.run[0]?.start).toEqual(at("2026-11-25T00:00:00Z"));
    expect(due.run.at(-1)?.start).toEqual(at("2026-12-01T00:00:00Z"));
    expect(due.run.map((window) => window.start.getTime())).toEqual(
      [...due.run.map((window) => window.start.getTime())].sort((a, b) => a - b),
    );
    expect(due.skipped).toEqual({ start: at("2026-11-20T00:00:00Z"), end: at("2026-11-25T00:00:00Z"), periods: 5 });
    expect(due.next).toEqual(at("2026-12-02T00:00:00Z"));
  });

  test("seven missed periods run with nothing skipped", () => {
    const due = dueWindows({
      cadence: "hourly",
      offset: 0,
      nextStart: at("2026-12-02T03:00:00Z"),
      now: at("2026-12-02T10:15:00Z"),
    });
    expect(due.run).toHaveLength(7);
    expect(due.skipped).toBeNull();
  });
});

describe("instance ids", () => {
  test("name one run per claim on a schedule's window, and one tick per firing, inside Cloudflare's rule", () => {
    const window = { start: at("2026-12-01T00:00:00Z"), end: at("2026-12-02T00:00:00Z") };
    const id = runInstanceId("0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d", window, 0);
    expect(id).toBe("lakehouse-run-0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d-20261201T0000-0");
    expect(runInstanceId("0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d", window, 1)).not.toBe(id);
    expect(id).toMatch(/^[A-Za-z0-9_-]{1,100}$/);
    expect(runInstanceId("0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d", window, Number.MAX_SAFE_INTEGER)).toMatch(
      /^[A-Za-z0-9_-]{1,100}$/,
    );
    expect(tickInstanceId(at("2026-12-02T02:15:00Z"))).toBe("lakehouse-tick-20261202T0215");
  });
});
