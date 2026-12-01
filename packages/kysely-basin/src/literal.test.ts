// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinSqlError } from "./error";
import { basinLiteral } from "./literal";

describe("basinLiteral", () => {
  it.each([
    ["a string", "acme", "'acme'"],
    ["a string with a quote, doubled", "o'brien", "'o''brien'"],
    ["a string that tries to break out", "x'; drop table t; --", "'x''; drop table t; --'"],
    ["a backslash, kept as itself", "a\\b", "'a\\b'"],
    ["a positive integer", 42, "42"],
    ["a float", 1.5, "1.5"],
    ["a negative number, parenthesized so it cannot form a comment", -5, "(-5)"],
    ["a bigint", 9007199254740993n, "9007199254740993"],
    ["a negative bigint", -3n, "(-3)"],
    ["true", true, "TRUE"],
    ["false", false, "FALSE"],
    ["null", null, "NULL"],
    ["undefined", undefined, "NULL"],
    ["a date, as a UTC timestamp", new Date("2026-11-01T00:00:00.000Z"), "TIMESTAMP '2026-11-01T00:00:00.000Z'"],
  ])("renders %s", (_label, value, sql) => {
    expect(basinLiteral(value)).toBe(sql);
  });

  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
  ])("refuses %s, which has no SQL literal", (_label, value) => {
    expect(() => basinLiteral(value)).toThrow(BasinSqlError);
  });

  it("refuses an invalid date", () => {
    expect(() => basinLiteral(new Date("nope"))).toThrow(/invalid date/);
  });

  it("refuses an array and points at inList", () => {
    expect(() => basinLiteral([1, 2])).toThrow(/inList/);
  });

  it("refuses an object", () => {
    expect(() => basinLiteral({ a: 1 })).toThrow(BasinSqlError);
  });
});
