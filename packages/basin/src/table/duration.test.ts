// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { DAY, HOUR, MINUTE } from "./define";
import { formatDuration, parseDuration } from "./duration";

describe("parseDuration", () => {
  it("reads a whole number and d, h, m or s as ms", () => {
    expect(parseDuration("90s")).toBe(90_000);
    expect(parseDuration("30m")).toBe(30 * MINUTE);
    expect(parseDuration("2h")).toBe(2 * HOUR);
    expect(parseDuration("1d")).toBe(DAY);
  });

  it("answers undefined for anything else, zero included", () => {
    for (const text of ["", "0m", "2", "h", "1.5h", "2 h", "1w", "-1h", "2H", " 2h", "2h30m"]) {
      expect(parseDuration(text)).toBeUndefined();
    }
  });
});

describe("formatDuration", () => {
  it("names the two largest units, dropping a zero second unit", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(45_000)).toBe("45s");
    expect(formatDuration(30 * MINUTE)).toBe("30m");
    expect(formatDuration(2 * HOUR)).toBe("2h");
    expect(formatDuration(3 * HOUR + 12 * MINUTE + 5_000)).toBe("3h 12m");
    expect(formatDuration(DAY + 3 * HOUR)).toBe("1d 3h");
    expect(formatDuration(5 * MINUTE + 999)).toBe("5m");
  });
});
