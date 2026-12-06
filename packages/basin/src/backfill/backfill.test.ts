// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import type { BackfillScope } from "../iceberg/filter";
import type { DayClear, TableWriter } from "../materialize/materialize";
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

/** What an older version's clear answers, by table. */
type Clearing = (table: string, records: readonly Record<string, unknown>[], dryRun: boolean) => DayClear;

/** A writer recording each day it was asked to write, and each older version's day it was asked to clear. */
function recordingWriter(
  fail?: (scope: BackfillScope) => unknown,
  clearing: Clearing = () => ({ clearedRows: 0, outranked: [], attempts: 0 }),
) {
  const calls: {
    namespace: string;
    table: string;
    scope: BackfillScope;
    records: readonly Record<string, unknown>[];
  }[] = [];
  const clears: {
    table: string;
    scope: BackfillScope;
    records: readonly Record<string, unknown>[];
    dryRun: boolean;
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
    async clearDay(_namespace, table, scope, records, options) {
      const dryRun = options?.dryRun === true;
      clears.push({ table, scope, records, dryRun });
      return clearing(table, records, dryRun);
    },
  };
  return { calls, clears, writer };
}

/** The manifest with conversions at one version only. */
const oneVersion: VersionManifest = {
  ...manifest,
  tables: {
    ...manifest.tables,
    conversions: { namespace: "analytics", versions: [version("conversions__c0de0002", conversions.fields)] },
  },
};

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
      async clearDay() {
        return { clearedRows: 0, outranked: [], attempts: 0 };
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

  it("reports rows per day and the version on a dry run, and writes nothing, needing no writer for a table at one version", async () => {
    const result = await runBackfill(
      context(undefined, oneVersion),
      conversions,
      [conversion("e1", at(1, 9)), conversion("e2", at(3, 9))],
      { dryRun: true },
    );
    expect(result).toMatchObject({
      dryRun: true,
      version: "conversions__c0de0002",
      rowsWritten: 0,
      olderRowsReplaced: 0,
      days: [
        { day: "2026-11-01", rows: 1, replacedRows: 0, attempts: 0, olderRows: 0, olderVersions: [] },
        { day: "2026-11-03", rows: 1, replacedRows: 0, attempts: 0, olderRows: 0, olderVersions: [] },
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

  it("refuses at once, before any read or commit, a newest version whose table does not exist yet", async () => {
    const { calls, clears, writer } = recordingWriter();
    const asked: string[] = [];
    const missing: TableWriter = {
      ...writer,
      async tableExists(namespace, table) {
        asked.push(`${namespace}.${table}`);
        return false;
      },
    };
    const failure = (await runBackfill(context(missing), conversions, [conversion("e1", at(1, 9))]).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(failure).toBeInstanceOf(BasinError);
    expect(failure).toMatchObject({ kind: "refused", retryable: false, cause: { kind: "not_found" } });
    expect(failure.message).toMatch(
      /^backfill conversions: conversions__c0de0002 has no table yet\. It appears after its sink's first commit, and a fixed stream's sink commits only live rows: insert\(\) one, wait for it to land, then backfill\. Nothing was written\.$/,
    );
    expect(asked).toEqual(["analytics.conversions__c0de0002"]);
    expect(calls).toEqual([]);
    expect(clears).toEqual([]);
  });

  it("asks nothing on a dry run of a table with one version, which sends no request, and refuses a bad row before it asks", async () => {
    const asked: string[] = [];
    const missing: TableWriter = {
      ...recordingWriter().writer,
      async tableExists(_namespace, table) {
        asked.push(table);
        return false;
      },
    };
    const dry = await runBackfill(context(missing, oneVersion), conversions, [conversion("e1", at(1, 9))], {
      dryRun: true,
    });
    expect(dry.days).toHaveLength(1);
    await expect(
      runBackfill(context(missing), conversions, [{ ...conversion("e1", at(1, 9)), goal: 3 }]),
    ).rejects.toMatchObject({ kind: "invalid_row" });
    expect(asked).toEqual([]);
  });

  it("refuses a dry run that reads an older version, before any read, when the newest version's table does not exist yet", async () => {
    const { calls, clears, writer } = recordingWriter();
    const asked: string[] = [];
    const missing: TableWriter = {
      ...writer,
      async tableExists(_namespace, table) {
        asked.push(table);
        return false;
      },
    };
    const failure = (await runBackfill(context(missing), conversions, [conversion("e1", at(1, 9))], {
      dryRun: true,
    }).catch((error: unknown) => error)) as BasinError;
    expect(failure).toBeInstanceOf(BasinError);
    expect(failure).toMatchObject({ kind: "refused", cause: { kind: "not_found" } });
    expect(failure.message).toMatch(/conversions__c0de0002 has no table yet\./);
    expect(asked).toEqual(["conversions__c0de0002"]);
    expect(calls).toEqual([]);
    expect(clears).toEqual([]);
  });

  it("names the marker sync() sends when it mints a stable-stream version, and a live row for a version that has none, when its table does not exist yet", async () => {
    const { writer } = recordingWriter();
    const stable: VersionManifest = {
      ...oneVersion,
      tables: {
        ...oneVersion.tables,
        conversions: {
          namespace: "analytics",
          versions: [{ ...version("conversions__c0de0002", conversions.fields), stream: "stable", cutoverAt: null }],
        },
      },
    };
    const failure = (await runBackfill(context({ ...writer, tableExists: async () => false }, stable), conversions, [
      conversion("e1", at(1, 9)),
    ]).catch((error: unknown) => error)) as BasinError;
    expect(failure.message).toMatch(
      /^backfill conversions: conversions__c0de0002 has no table yet\. It appears after its sink's first commit\. sync\(\) sends a marker row through the stream when it mints a version: if it did, wait for that commit, then backfill\. A version without one, such as one minted before sync\(\) sent markers, never gets one from a rerun: insert\(\) one live row, wait for it to land, then backfill\. Nothing was written\.$/,
    );
  });

  it("goes ahead when the newest version's table exists", async () => {
    const { calls, writer } = recordingWriter();
    const result = await runBackfill(context({ ...writer, tableExists: async () => true }), conversions, [
      conversion("e1", at(1, 9)),
    ]);
    expect(result.rowsWritten).toBe(1);
    expect(calls).toHaveLength(1);
  });
});

describe("runBackfill across versions", () => {
  it("clears each day's written keys from every older version after the newest commit, and reports what went", async () => {
    const { calls, clears, writer } = recordingWriter(undefined, (_table, records) => ({
      clearedRows: records.length,
      outranked: [],
      attempts: 1,
    }));
    const result = await runBackfill(context(writer), conversions, [
      conversion("e1", at(1, 9)),
      conversion("e2", at(1, 10)),
      conversion("e3", at(2, 9)),
    ]);
    expect(
      clears.map((clear) => [clear.table, clear.scope.from.toISOString(), clear.records.length, clear.dryRun]),
    ).toEqual([
      ["conversions__c0de0001", "2026-11-01T00:00:00.000Z", 2, false],
      ["conversions__c0de0001", "2026-11-02T00:00:00.000Z", 1, false],
    ]);
    expect(clears[0]?.scope).toEqual(calls[0]?.scope);
    expect(clears[0]?.records).toEqual(calls[0]?.records);
    expect(result).toMatchObject({
      rowsWritten: 3,
      olderRowsReplaced: 3,
      days: [
        {
          day: "2026-11-01",
          olderRows: 2,
          olderVersions: [{ tableName: "conversions__c0de0001", rows: 2, attempts: 1 }],
        },
        {
          day: "2026-11-02",
          olderRows: 1,
          olderVersions: [{ tableName: "conversions__c0de0001", rows: 1, attempts: 1 }],
        },
      ],
    });
  });

  it("changes nothing for a day no older version holds: no older version is listed, and a table at one version sends no clear", async () => {
    const { clears, writer } = recordingWriter();
    const result = await runBackfill(context(writer), conversions, [conversion("e1", at(1, 9))]);
    expect(clears).toHaveLength(1);
    expect(result.days).toEqual([
      { day: "2026-11-01", rows: 1, replacedRows: 1, supersededRows: 0, attempts: 2, olderRows: 0, olderVersions: [] },
    ]);
    const single = recordingWriter();
    await runBackfill(context(single.writer, oneVersion), conversions, [conversion("e1", at(1, 9))]);
    expect(single.clears).toEqual([]);
  });

  it("sends no clear on an append, to a version lacking a key column, or to one sharing the newest's table, and passes over one with no table", async () => {
    const append = recordingWriter();
    await runBackfill(
      context(append.writer),
      gameEvents,
      [{ playerId: "p1", score: 1, mode: null, occurredAt: at(1, 9) }],
      {
        append: true,
      },
    );
    expect(append.clears).toEqual([]);

    const versions: VersionManifest = {
      ...manifest,
      tables: {
        ...manifest.tables,
        conversions: {
          namespace: "analytics",
          versions: [
            version(
              "conversions__0ld00001",
              conversions.fields.filter((field) => field.name !== "event_id"),
              false,
            ),
            version("conversions__0ld00002", conversions.fields, false),
            version("conversions__c0de0002", conversions.fields, false),
            version("conversions__c0de0002", conversions.fields),
          ],
        },
      },
    };
    const missing = recordingWriter(undefined, () => {
      throw new BasinError("not_found", "Table does not exist", { status: 404 });
    });
    const result = await runBackfill(context(missing.writer, versions), conversions, [conversion("e1", at(1, 9))]);
    expect(missing.clears.map((clear) => clear.table)).toEqual(["conversions__0ld00002"]);
    expect(result).toMatchObject({ rowsWritten: 1, olderRowsReplaced: 0, days: [{ olderVersions: [] }] });
  });

  it("on a latest-wins table, writes no row an older version holds a copy of that a read keeps, and clears none of its key", async () => {
    const { calls, clears, writer } = recordingWriter(undefined, (_table, records, dryRun) =>
      dryRun
        ? {
            clearedRows: 0,
            outranked: records.flatMap((record, index) => (record.session_id === "s1" ? [index] : [])),
            attempts: 0,
          }
        : { clearedRows: records.length, outranked: [], attempts: 1 },
    );
    const visit = (sessionId: string) => ({
      tenantId: "acme",
      sessionId,
      startedAt: at(1, 9),
      closedAt: at(1, 10),
      pageViews: 1,
      exitPage: null,
    });
    const result = await runBackfill(context(writer), sessions, [visit("s1"), visit("s2")]);
    expect(clears.map((clear) => [clear.dryRun, clear.records.map((record) => record.session_id)])).toEqual([
      [true, ["s1", "s2"]],
      [false, ["s2"]],
    ]);
    expect(calls[0]?.records.map((record) => record.session_id)).toEqual(["s2"]);
    expect(result).toMatchObject({
      rowsWritten: 1,
      rowsSuperseded: 1,
      olderRowsReplaced: 1,
      days: [{ rows: 1, supersededRows: 1, olderRows: 1 }],
    });

    const beaten = recordingWriter(undefined, (_table, records) => ({
      clearedRows: 0,
      outranked: records.map((_, index) => index),
      attempts: 0,
    }));
    const none = await runBackfill(context(beaten.writer), sessions, [visit("s1")]);
    expect(beaten.calls).toEqual([]);
    expect(beaten.clears.map((clear) => clear.dryRun)).toEqual([true]);
    expect(none).toMatchObject({ rowsWritten: 0, rowsSuperseded: 1, days: [{ rows: 0, attempts: 0, olderRows: 0 }] });
  });

  it("on a dry run counts what each older version would lose, commits nothing, and needs the writer to read them", async () => {
    const { calls, clears, writer } = recordingWriter(undefined, (_table, records) => ({
      clearedRows: records.length,
      outranked: [],
      attempts: 0,
    }));
    const result = await runBackfill(
      context(writer),
      conversions,
      [conversion("e1", at(1, 9)), conversion("e2", at(1, 10))],
      {
        dryRun: true,
      },
    );
    expect(calls).toEqual([]);
    expect(clears.map((clear) => clear.dryRun)).toEqual([true]);
    expect(result).toMatchObject({
      dryRun: true,
      rowsWritten: 0,
      olderRowsReplaced: 2,
      days: [{ rows: 2, olderRows: 2, olderVersions: [{ tableName: "conversions__c0de0001", rows: 2, attempts: 0 }] }],
    });
    await expect(runBackfill(context(), conversions, [conversion("e1", at(1, 9))], { dryRun: true })).rejects.toThrow(
      /no writer was given, and a dry run reads what each older version holds/,
    );
  });

  it("says the newest holds the day and the older version still holds old copies when a clear fails after the commit", async () => {
    const { writer } = recordingWriter(undefined, () => {
      throw new BasinError("conflict", "moved.", { status: 409 });
    });
    const failure = (await runBackfill(context(writer), conversions, [conversion("e1", at(1, 9))]).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(failure).toMatchObject({ kind: "conflict", retryable: true, status: 409 });
    expect(failure.message).toMatch(
      /clearing 2026-11-01 from conversions__c0de0001 failed, retryable\. 1 of 1 days were committed to conversions__c0de0002, through 2026-11-01, and conversions__c0de0001 still holds older copies .* counts them twice until a rerun succeeds\. A rerun replaces what landed/,
    );

    const dry = recordingWriter(undefined, () => {
      throw new BasinError("auth", "no.", { status: 403 });
    });
    const dryFailure = (await runBackfill(context(dry.writer), conversions, [conversion("e1", at(1, 9))], {
      dryRun: true,
    }).catch((error: unknown) => error)) as BasinError;
    expect(dryFailure).toMatchObject({ kind: "auth", retryable: false });
    expect(dryFailure.message).toMatch(
      /^backfill conversions: reading 2026-11-01 of conversions__c0de0001 failed, final\. A dry run commits nothing, so nothing landed\. no\.$/,
    );
  });

  it("names the older version, and claims no commit, when a dry run's read of a later day fails", async () => {
    let reads = 0;
    const { calls, writer } = recordingWriter(undefined, (_table, records) => {
      reads += 1;
      if (reads === 2) throw new BasinError("edge", "edge 503.", { status: 503 });
      return { clearedRows: records.length, outranked: [], attempts: 0 };
    });
    const failure = (await runBackfill(
      context(writer),
      conversions,
      [conversion("e1", at(1, 9)), conversion("e2", at(2, 9))],
      { dryRun: true },
    ).catch((error: unknown) => error)) as BasinError;
    expect(calls).toEqual([]);
    expect(failure).toMatchObject({ kind: "edge", retryable: true, status: 503 });
    expect(failure.message).toBe(
      "backfill conversions: reading 2026-11-02 of conversions__c0de0001 failed, retryable. A dry run commits nothing, so nothing landed. edge 503.",
    );
  });

  it("names the older version a latest-wins read failed on, before the day's commit, and the days that did commit", async () => {
    let probes = 0;
    const { calls, writer } = recordingWriter(undefined, (_table, records, dryRun) => {
      if (dryRun) {
        probes += 1;
        if (probes === 2) throw new BasinError("edge", "edge 503.", { status: 503 });
      }
      return { clearedRows: dryRun ? 0 : records.length, outranked: [], attempts: 1 };
    });
    const visit = (sessionId: string, startedAt: Date) => ({
      tenantId: "acme",
      sessionId,
      startedAt,
      closedAt: new Date(startedAt.getTime() + HOUR),
      pageViews: 1,
      exitPage: null,
    });
    const failure = (await runBackfill(context(writer), sessions, [visit("s1", at(1, 9)), visit("s2", at(2, 9))]).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(calls.map((call) => call.scope.from.toISOString())).toEqual(["2026-11-01T00:00:00.000Z"]);
    expect(failure).toMatchObject({ kind: "edge", retryable: true, status: 503 });
    expect(failure.message).toBe(
      "backfill sessions: reading 2026-11-02 of sessions__5e550001 failed, retryable, before that day's commit. 1 of 2 days were committed to sessions__5e550002, through 2026-11-01. A rerun replaces what landed, so it leaves one copy. edge 503.",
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
