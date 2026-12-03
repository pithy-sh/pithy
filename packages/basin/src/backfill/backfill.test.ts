// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import type { BackfillScope } from "../iceberg/filter";
import type { TableWriter } from "../materialize/materialize";
import { DAY, defineTable, HOUR } from "../table/define";
import {
  conversions,
  gameEvents,
  manifest,
  pageViews,
  pageViewsDaily,
  sessions,
  version,
} from "../testing/exampleTables";
import type { VersionManifest } from "../versions/manifest";
import { type BackfillContext, rowFromJson, runBackfill } from "./backfill";

const NOW = new Date("2026-12-02T12:00:00.000Z");
const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const at = (day: number, hour: number) => new Date(NOV_1.getTime() + (day - 1) * DAY + hour * HOUR);

const conversion = (eventId: string, occurredAt: Date, goal = "signup") => ({
  eventId,
  tenantId: "acme",
  sessionId: "s1",
  goal,
  revenue: null,
  occurredAt,
});

/** A writer recording each day it was asked to write. */
function recordingWriter(fail?: (scope: BackfillScope) => unknown) {
  const calls: {
    namespace: string;
    table: string;
    scope: BackfillScope;
    records: readonly Record<string, unknown>[];
  }[] = [];
  const writer: TableWriter = {
    async replaceWindow() {
      throw new Error("a backfill never replaces a window.");
    },
    async backfillDay(namespace, table, scope, records) {
      const failure = fail?.(scope);
      if (failure !== undefined) throw failure;
      calls.push({ namespace, table, scope, records });
      return { replacedRows: 1, writtenRows: records.length, attempts: 2 };
    },
  };
  return { calls, writer };
}

function context(writer?: TableWriter, versions: VersionManifest = manifest): BackfillContext {
  return { versions, writer, now: () => NOW };
}

describe("runBackfill", () => {
  it("commits each UTC day on its own, oldest first, into the newest version, each row's time as its own", async () => {
    const { calls, writer } = recordingWriter();
    const result = await runBackfill(context(writer), conversions, [
      conversion("e3", at(3, 9)),
      conversion("e1", at(1, 23)),
      conversion("e2", at(2, 0)),
      conversion("e1b", at(1, 1)),
    ]);
    expect(calls.map((call) => [call.table, call.scope.from.toISOString(), call.records.length])).toEqual([
      ["conversions__c0de0002", "2026-11-01T00:00:00.000Z", 2],
      ["conversions__c0de0002", "2026-11-02T00:00:00.000Z", 1],
      ["conversions__c0de0002", "2026-11-03T00:00:00.000Z", 1],
    ]);
    expect(calls[0]?.scope).toEqual({
      timeColumn: "occurred_at",
      from: new Date("2026-11-01T00:00:00.000Z"),
      to: new Date("2026-11-02T00:00:00.000Z"),
      key: ["tenant_id", "event_id"],
    });
    expect(calls[0]?.records[0]).toMatchObject({ event_id: "e1", occurred_at: "2026-11-01T23:00:00.000Z" });
    expect(result).toMatchObject({
      table: "conversions",
      version: "conversions__c0de0002",
      dryRun: false,
      rowsWritten: 4,
      rowsReplaced: 3,
      duplicates: 0,
      days: [
        { day: "2026-11-01", rows: 2, replacedRows: 1, attempts: 2 },
        { day: "2026-11-02", rows: 1, replacedRows: 1, attempts: 2 },
        { day: "2026-11-03", rows: 1, replacedRows: 1, attempts: 2 },
      ],
    });
  });

  it("names a latest-wins table's key, tenant leading, and keeps its newest copy of a key within the batch", async () => {
    const { calls, writer } = recordingWriter();
    const visit = (closedAt: Date, pageViews: number) => ({
      tenantId: "acme",
      sessionId: "s1",
      startedAt: at(1, 9),
      closedAt,
      pageViews,
      exitPage: null,
    });
    const result = await runBackfill(context(writer), sessions, [
      visit(at(1, 11), 5),
      visit(at(1, 10), 3),
      visit(at(1, 11), 6),
    ]);
    expect(calls[0]?.scope.key).toEqual(["tenant_id", "session_id"]);
    expect(calls[0]?.records.map((record) => record.page_views)).toEqual([6]);
    expect(result.duplicates).toBe(2);
  });

  it("keeps the last copy of a dedupe key within the batch", async () => {
    const { calls, writer } = recordingWriter();
    await runBackfill(context(writer), conversions, [
      conversion("e1", at(1, 9), "first"),
      conversion("e1", at(1, 9), "second"),
    ]);
    expect(calls[0]?.records.map((record) => record.goal)).toEqual(["second"]);
  });

  it("keeps one copy of a key across the whole batch, even when its rows fall on two days", async () => {
    const { calls, writer } = recordingWriter();
    const result = await runBackfill(context(writer), conversions, [
      conversion("e1", new Date(at(2, 0).getTime() - 60_000), "first"),
      conversion("e1", new Date(at(2, 0).getTime() + 60_000), "second"),
    ]);
    expect(calls.map((call) => [call.scope.from.toISOString(), call.records.map((record) => record.goal)])).toEqual([
      ["2026-11-02T00:00:00.000Z", ["second"]],
    ]);
    expect(result).toMatchObject({ rowsWritten: 1, duplicates: 1, days: [{ day: "2026-11-02", rows: 1 }] });
  });

  it("names a latest-wins table's order column to each day, and reports the rows a newer copy already in the day kept out", async () => {
    const calls: BackfillScope[] = [];
    const writer: TableWriter = {
      async replaceWindow() {
        throw new Error("a backfill never replaces a window.");
      },
      async backfillDay(_namespace, _table, scope, records) {
        calls.push(scope);
        return { replacedRows: 0, writtenRows: records.length - 1, attempts: 1 };
      },
    };
    const visit = (sessionId: string) => ({
      tenantId: "acme",
      sessionId,
      startedAt: at(1, 9),
      closedAt: at(1, 10),
      pageViews: 1,
      exitPage: null,
    });
    const result = await runBackfill(context(writer), sessions, [visit("s1"), visit("s2")]);
    expect(calls[0]?.order).toBe("closed_at");
    expect(result).toMatchObject({
      rowsWritten: 1,
      rowsSuperseded: 1,
      days: [{ day: "2026-11-01", rows: 1, supersededRows: 1 }],
    });
    const { calls: dedupeCalls, writer: dedupeWriter } = recordingWriter();
    await runBackfill(context(dedupeWriter), conversions, [conversion("e1", at(1, 9))]);
    expect(dedupeCalls[0]?.scope.order).toBeUndefined();
  });

  it("refuses a rejected row before any commit", async () => {
    const { calls, writer } = recordingWriter();
    const failure = await runBackfill(context(writer), conversions, [
      conversion("e1", at(1, 9)),
      { ...conversion("e2", at(2, 9)), goal: 7 },
    ]).catch((error: unknown) => error);
    expect(failure).toMatchObject({ kind: "invalid_row", retryable: false });
    expect(String((failure as Error).message)).toMatch(/Row 1 of conversions .*goal.*\.\.? Nothing was written\.$/);
    expect(String((failure as Error).message)).not.toContain("Nothing was sent");
    expect(calls).toEqual([]);
  });

  it("refuses a row newer than now - maxLateness, which belongs on the live path, before any commit", async () => {
    const { calls, writer } = recordingWriter();
    const recent = new Date(NOW.getTime() - 30 * 60_000);
    await expect(
      runBackfill(context(writer), conversions, [conversion("e1", at(1, 9)), conversion("e2", recent)]),
    ).rejects.toThrow(/row 1 .* within maxLateness of now\. It belongs on the live path/);
    expect(calls).toEqual([]);
    const justPast = new Date(NOW.getTime() - HOUR - 1);
    await expect(runBackfill(context(writer), conversions, [conversion("e3", justPast)])).resolves.toMatchObject({
      rowsWritten: 1,
    });
  });

  it("refuses a table with no key unless append is passed, and appends with it", async () => {
    const { calls, writer } = recordingWriter();
    const event = { playerId: "p1", score: 1, mode: null, occurredAt: at(1, 9) };
    await expect(runBackfill(context(writer), gameEvents, [event])).rejects.toThrow(
      /no latest-wins or dedupe key, so a rerun would write every row again\. .*append: true/,
    );
    expect(calls).toEqual([]);
    const result = await runBackfill(context(writer), gameEvents, [event, event], { append: true });
    expect(calls[0]?.scope.key).toBeUndefined();
    expect(calls[0]?.records).toHaveLength(2);
    expect(result).toMatchObject({ rowsWritten: 2, duplicates: 0, version: "game_events__9c2d9999" });
  });

  it("reports rows per day and the version on a dry run, and writes nothing, needing no writer", async () => {
    const result = await runBackfill(context(), conversions, [conversion("e1", at(1, 9)), conversion("e2", at(3, 9))], {
      dryRun: true,
    });
    expect(result).toMatchObject({
      dryRun: true,
      version: "conversions__c0de0002",
      rowsWritten: 0,
      days: [
        { day: "2026-11-01", rows: 1, replacedRows: 0, attempts: 0 },
        { day: "2026-11-03", rows: 1, replacedRows: 0, attempts: 0 },
      ],
    });
  });

  it("refuses a derived table, one missing from the manifest, a stale newest version, and a run with no writer", async () => {
    await expect(runBackfill(context(), pageViewsDaily, [])).rejects.toThrow(/derived/);
    const lost = defineTable({
      name: "lost",
      namespace: "analytics",
      schema: z.object({ occurredAt: z.date().describe("When.") }).describe("A row."),
      timeField: "occurredAt",
    });
    await expect(runBackfill(context(), lost, [], { append: true })).rejects.toThrow(/not in the version manifest/);
    const stale: VersionManifest = {
      format: 1,
      tables: {
        pageViews: {
          namespace: "analytics",
          versions: [
            version(
              "page_views__11111111",
              pageViews.fields.filter((field) => field.name !== "utm_source"),
            ),
          ],
        },
      },
    };
    await expect(runBackfill(context(undefined, stale), pageViews, [], { append: true })).rejects.toThrow(
      /predates a change to its Zod object\. Run sync\(\) first/,
    );
    await expect(runBackfill(context(), conversions, [conversion("e1", at(1, 9))])).rejects.toThrow(
      /no writer was given/,
    );
  });

  it("says what landed when a day fails, and whether a rerun can succeed", async () => {
    const { writer } = recordingWriter((scope) =>
      scope.from.getTime() === at(2, 0).getTime() ? new BasinError("conflict", "moved.", { status: 409 }) : undefined,
    );
    const failure = (await runBackfill(context(writer), conversions, [
      conversion("e1", at(1, 9)),
      conversion("e2", at(2, 9)),
    ]).catch((error: unknown) => error)) as BasinError;
    expect(failure.kind).toBe("conflict");
    expect(failure.retryable).toBe(true);
    expect(failure.message).toMatch(
      /the commit for 2026-11-02 failed, retryable\. 1 of 2 days were committed, through 2026-11-01\. A rerun replaces what landed/,
    );

    const append = recordingWriter(() => new BasinError("auth", "no.", { status: 403 }));
    const appended = (await runBackfill(
      context(append.writer),
      gameEvents,
      [{ playerId: "p1", score: 1, mode: null, occurredAt: at(1, 9) }],
      { append: true },
    ).catch((error: unknown) => error)) as BasinError;
    expect(appended).toMatchObject({ kind: "auth", retryable: false });
    expect(appended.message).toMatch(/final\. No day was committed\. This table appends/);
  });

  it("refuses a newest version whose table the sink has not made yet, naming the way out", async () => {
    const { writer } = recordingWriter(() => new BasinError("not_found", "Table does not exist", { status: 404 }));
    await expect(runBackfill(context(writer), conversions, [conversion("e1", at(1, 9))])).rejects.toThrow(
      /conversions__c0de0002 has no table yet\. Its sink makes it with its first rows/,
    );
  });
});

describe("rowFromJson", () => {
  it("turns every ISO timestamp the table holds into a Date, nested ones too, and leaves the rest", () => {
    const Nested = defineTable({
      name: "nested",
      namespace: "analytics",
      schema: z
        .object({
          occurredAt: z.date().describe("When."),
          seen: z.array(z.date()).describe("Each sighting."),
          visit: z
            .object({ startedAt: z.date().describe("Start."), page: z.string().describe("Path.") })
            .describe("A visit."),
          note: z.string().describe("A note."),
        })
        .describe("A row."),
      timeField: "occurredAt",
      stream: "fixed",
    });
    const row = rowFromJson(Nested, {
      occurredAt: "2026-11-01T09:00:00.000Z",
      seen: ["2026-11-01T10:00:00.000Z"],
      visit: { startedAt: "2026-11-01T08:00:00.000Z", page: "/" },
      note: "2026-11-01T09:00:00.000Z",
    });
    expect(row).toEqual({
      occurredAt: new Date("2026-11-01T09:00:00.000Z"),
      seen: [new Date("2026-11-01T10:00:00.000Z")],
      visit: { startedAt: new Date("2026-11-01T08:00:00.000Z"), page: "/" },
      note: "2026-11-01T09:00:00.000Z",
    });
    expect(Nested.schema.safeParse(row).success).toBe(true);
    expect(rowFromJson(Nested, "not a row")).toBe("not a row");
  });
});
