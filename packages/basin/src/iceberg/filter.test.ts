// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { dayInRange, dayLabel, epochDay, inScope, partitionDay, rowMatches, sameValue, scopeDays } from "./filter";

describe("sameValue", () => {
  it("compares strings, booleans and floats exactly", () => {
    expect(sameValue("a", "a")).toBe(true);
    expect(sameValue("a", "A")).toBe(false);
    expect(sameValue(true, true)).toBe(true);
    expect(sameValue(1.5, 1.5)).toBe(true);
    expect(sameValue(null, "a")).toBe(false);
    expect(sameValue(undefined, "a")).toBe(false);
  });

  it("matches an int64 read as a bigint against a whole number, and the reverse", () => {
    expect(sameValue(7n, 7)).toBe(true);
    expect(sameValue(7, 7n)).toBe(true);
    expect(sameValue(9007199254740993n, 9007199254740993n)).toBe(true);
    expect(sameValue(7n, 7.5)).toBe(false);
    expect(sameValue("7", 7n)).toBe(false);
  });
});

describe("rowMatches", () => {
  it("needs every named column to match", () => {
    const row = { tenant_id: "acme", visitor_id: "v1", n: 3n };
    expect(rowMatches(row, { equals: { tenant_id: "acme", visitor_id: "v1" } })).toBe(true);
    expect(rowMatches(row, { equals: { tenant_id: "acme", visitor_id: "v2" } })).toBe(false);
    expect(rowMatches(row, { equals: { n: 3 } })).toBe(true);
    expect(rowMatches(row, { equals: { missing: "x" } })).toBe(false);
  });

  it("matches every row when it names no column", () => {
    expect(rowMatches({ a: 1 }, { equals: {} })).toBe(true);
  });
});

describe("epochDay and partitionDay", () => {
  it("reads a moment as its UTC day", () => {
    expect(epochDay(new Date("1970-01-02T00:00:00Z"))).toBe(1);
    expect(epochDay(new Date("2026-11-02T23:59:59.999Z"))).toBe(20759);
  });

  it("reads a day partition decoded as a number, a bigint or a date", () => {
    expect(partitionDay(20759)).toBe(20759);
    expect(partitionDay(20759n)).toBe(20759);
    expect(partitionDay(new Date("2026-11-02T00:00:00Z"))).toBe(20759);
    expect(partitionDay("2026-11-02")).toBeUndefined();
    expect(partitionDay(null)).toBeUndefined();
  });
});

describe("dayLabel and scopeDays", () => {
  const scope = (from: string, to: string) => ({
    timeColumn: "t",
    from: new Date(from),
    to: new Date(to),
    key: undefined,
  });

  it("names a moment's UTC day", () => {
    expect(dayLabel(new Date("2026-11-02T23:59:59.999Z"))).toBe("2026-11-02");
    expect(dayLabel(new Date("2026-11-03T00:00:00Z"))).toBe("2026-11-03");
  });

  it("reads the first and last UTC day a scope covers, its end excluded", () => {
    expect(scopeDays(scope("2026-11-02T00:00:00Z", "2026-11-03T00:00:00Z"))).toEqual({ first: 20759, last: 20759 });
    expect(scopeDays(scope("2026-11-02T00:00:00Z", "2026-11-09T00:00:00Z"))).toEqual({ first: 20759, last: 20765 });
  });

  it("refuses a scope that ends where it starts or before", () => {
    expect(() => scopeDays(scope("2026-11-02T00:00:00Z", "2026-11-02T00:00:00Z"))).toThrow(/ends after it starts/);
  });
});

describe("dayInRange", () => {
  const before = new Date("2026-11-03T10:00:00Z");

  it("takes only the days wholly before the cutoff's day", () => {
    expect(dayInRange(epochDay(new Date("2026-11-02T00:00:00Z")), { equals: {}, ingestBefore: before })).toBe(true);
    expect(dayInRange(epochDay(new Date("2026-11-03T00:00:00Z")), { equals: {}, ingestBefore: before })).toBe(false);
    expect(dayInRange(undefined, { equals: {}, ingestBefore: before })).toBe(false);
  });

  it("takes every day when the filter has no ingest bound", () => {
    expect(dayInRange(undefined, { equals: {} })).toBe(true);
  });
});

describe("inScope", () => {
  const NOV_1 = new Date("2026-11-01T00:00:00Z");
  const NOV_2 = new Date("2026-11-02T00:00:00Z");
  const window = { timeColumn: "day", from: NOV_1, to: NOV_2, equals: { tenant_id: "a" } };

  it("takes the window half-open, and every named column", () => {
    expect(inScope({ day: NOV_1, tenant_id: "a" }, window)).toBe(true);
    expect(inScope({ day: NOV_2, tenant_id: "a" }, window)).toBe(false);
    expect(inScope({ day: NOV_1, tenant_id: "b" }, window)).toBe(false);
    expect(inScope({ day: "2026-11-01", tenant_id: "a" }, window)).toBe(false);
  });
});
