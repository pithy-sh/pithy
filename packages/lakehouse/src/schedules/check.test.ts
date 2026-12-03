// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { pageViews, pageViewsDaily, sessions } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { queryRuns } from "../queries/runLog";
import { dailyPagesRecord } from "../testing/schedules";
import { checkScheduledQuery, effectiveCeiling, runValues, scheduleCeiling, scheduleTarget } from "./check";

const tables = [pageViews, pageViewsDaily, sessions, queryRuns];
const window = { from: "from", to: "to" };
const span = { start: new Date("2026-12-01T00:00:00.000Z"), end: new Date("2026-12-02T00:00:00.000Z") };

function refusal(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return error instanceof PithyError ? `${error.payload.code}: ${error.payload.message}` : String(error);
  }
  throw new Error("expected a refusal");
}

describe("scheduleTarget", () => {
  test("is a derived table the lakehouse declares, with a tenantField", () => {
    expect(scheduleTarget(tables, "pageViewsDaily")).toBe(pageViewsDaily);
  });

  test("refuses a table that is not derived, one the lakehouse lacks, and a derived one with no tenantField", () => {
    expect(refusal(() => scheduleTarget(tables, "pageViews"))).toMatch(
      /^lakehouse\/invalid_schedule: pageViews is not a derived table/,
    );
    expect(refusal(() => scheduleTarget(tables, "nope"))).toMatch(/nope is not a derived table/);
    const untenanted = { ...pageViewsDaily, name: "globalDaily", tenantColumn: undefined };
    expect(refusal(() => scheduleTarget([untenanted], "globalDaily"))).toMatch(/no tenantField/);
  });
});

describe("checkScheduledQuery", () => {
  test("accepts a rollup returning every column its target requires, with timestamp window parameters", () => {
    expect(() => checkScheduledQuery(dailyPagesRecord, pageViewsDaily, window)).not.toThrow();
  });

  test("refuses window parameters the query does not declare as caller-supplied timestamps", () => {
    expect(refusal(() => checkScheduledQuery(dailyPagesRecord, pageViewsDaily, { from: "since", to: "to" }))).toMatch(
      /must declare since as a timestamp/,
    );
    expect(
      refusal(() => checkScheduledQuery(dailyPagesRecord, pageViewsDaily, { from: "tenantId", to: "to" })),
    ).toMatch(/tenantId as a timestamp/);
    expect(refusal(() => checkScheduledQuery(dailyPagesRecord, pageViewsDaily, { from: "to", to: "to" }))).toMatch(
      /must differ/,
    );
  });

  test("refuses a query that binds no parameter to the organization", () => {
    const unbound = {
      ...dailyPagesRecord,
      parameters: { ...dailyPagesRecord.parameters, tenantId: { type: "string" as const, description: "The site." } },
    };
    expect(refusal(() => checkScheduledQuery(unbound, pageViewsDaily, window))).toMatch(
      /binds no parameter to the organization/,
    );
  });

  test("refuses a query that misses a column the target requires, or returns one it lacks", () => {
    const missing = {
      ...dailyPagesRecord,
      query: {
        ...dailyPagesRecord.query,
        select: dailyPagesRecord.query.select.filter((each) => each.as !== "sessions"),
      },
    };
    expect(refusal(() => checkScheduledQuery(missing, pageViewsDaily, window))).toMatch(/requires sessions/);
    const extra = {
      ...dailyPagesRecord,
      query: {
        ...dailyPagesRecord.query,
        select: [...dailyPagesRecord.query.select, { kind: "aggregate" as const, fn: "count" as const, as: "clicks" }],
      },
    };
    expect(refusal(() => checkScheduledQuery(extra, pageViewsDaily, window))).toMatch(/returns clicks/);
  });
});

describe("ceilings", () => {
  test("a schedule can lower the saved query's ceiling and never raise it", () => {
    expect(scheduleCeiling(dailyPagesRecord, 500)).toBe(500);
    expect(scheduleCeiling(dailyPagesRecord, undefined)).toBeNull();
    expect(refusal(() => scheduleCeiling(dailyPagesRecord, 2_000_000))).toMatch(/never raise it/);
    expect(scheduleCeiling({ ...dailyPagesRecord, maxBytesScanned: null }, 9_999_999)).toBe(9_999_999);
  });

  test("the ceiling in force is the lower of the two, or whichever is set", () => {
    expect(effectiveCeiling(dailyPagesRecord, 500)).toBe(500);
    expect(effectiveCeiling(dailyPagesRecord, null)).toBe(1_000_000);
    expect(effectiveCeiling({ ...dailyPagesRecord, maxBytesScanned: 100 }, 500)).toBe(100);
    expect(effectiveCeiling({ ...dailyPagesRecord, maxBytesScanned: null }, null)).toBeNull();
  });
});

describe("runValues", () => {
  const caller = { id: "user-1", organizationId: "org-1" };

  test("binds the window, and every caller-bound parameter from the schedule", () => {
    expect(runValues(dailyPagesRecord, window, {}, span, caller)).toEqual({
      tenantId: "org-1",
      from: span.start,
      to: span.end,
    });
  });

  test("refuses a stored value for a caller-bound parameter or for the window, so nothing a request set is used", () => {
    expect(refusal(() => runValues(dailyPagesRecord, window, { tenantId: "org-2" }, span, caller))).toMatch(
      /^lakehouse\/invalid_arguments: tenantId is bound from the caller/,
    );
    expect(refusal(() => runValues(dailyPagesRecord, window, { from: "2020-01-01T00:00:00Z" }, span, caller))).toMatch(
      /from is the window's/,
    );
  });
});
