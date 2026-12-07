// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import type { BackfillScope } from "../iceberg/filter";
import { createCatalogWriter } from "../materialize/catalog";
import type { DayClear, TableWriter } from "../materialize/materialize";
import type { Fetch } from "../rest/http";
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
import { memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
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

    const limited = recordingWriter(
      () =>
        new BasinError("rate_limited", "a commit failed on every one of 5 attempts. Rate limit exceeded.", {
          status: 429,
          retryAfterMs: 1000,
        }),
    );
    const throttled = (await runBackfill(context(limited.writer), conversions, [conversion("e1", at(1, 9))]).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(throttled).toMatchObject({ kind: "rate_limited", retryable: true, status: 429, retryAfterMs: 1000 });
    expect(throttled.message).toMatch(/the commit for 2026-11-01 failed, retryable\. No day was committed\./);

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

  it("does not say a day was left uncommitted when its commit may have landed", async () => {
    const unseen = recordingWriter(
      () =>
        new BasinError("edge", "a commit failed on every one of 5 attempts, and may have landed.", {
          status: 500,
          mayHaveLanded: true,
        }),
    );
    const failure = (await runBackfill(
      context(unseen.writer),
      gameEvents,
      [{ playerId: "p1", score: 1, mode: null, occurredAt: at(1, 9) }],
      { append: true },
    ).catch((error: unknown) => error)) as BasinError;
    expect(failure).toMatchObject({ kind: "edge", retryable: true, status: 500, mayHaveLanded: true });
    expect(failure.message).not.toMatch(/No day was committed/);
    expect(failure.message).toMatch(
      /the commit for 2026-11-01 failed, retryable, and may have landed\. No earlier day was committed\. This table appends, so a rerun writes the committed days again: read 2026-11-01 to see whether it landed before you rerun it\./,
    );

    const keyed = recordingWriter(() => new BasinError("edge", "no answer.", { status: 500, mayHaveLanded: true }));
    const replaced = (await runBackfill(context(keyed.writer), conversions, [conversion("e1", at(1, 9))]).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(replaced.message).toMatch(
      /failed, retryable, and may have landed\. No earlier day was committed\. A rerun replaces what landed/,
    );
  });

  it("says an appended day may have landed when its commit got no answer and no load after it could look", async () => {
    const GAME_TABLE = "game_events__9c2d9999";
    const basin = memoryBasin();
    basin.createTable("analytics", GAME_TABLE, [
      { name: "mode", type: "string" },
      { name: "occurred_at", type: "timestamp", required: true },
      { name: "player_id", type: "string", required: true },
      { name: "score", type: "long" },
    ]);
    let committed = false;
    const fetch: Fetch = async (url, init) => {
      if (committed && init?.method === "GET" && url.includes("/tables/")) throw new TypeError("fetch failed");
      const answer = await basin.fetch(url, init);
      if (init?.method !== "POST") return answer;
      committed = true;
      throw new TypeError("fetch failed");
    };
    const writer = createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch,
      sleep: async () => {},
    });
    const games: VersionManifest = {
      ...manifest,
      tables: {
        ...manifest.tables,
        gameEvents: { namespace: "analytics", versions: [version(GAME_TABLE, gameEvents.fields)] },
      },
    };
    const failure = (await runBackfill(
      context(writer, games),
      gameEvents,
      [{ playerId: "p1", score: 1, mode: null, occurredAt: at(1, 9) }],
      { append: true },
    ).catch((error: unknown) => error)) as BasinError;
    expect(basin.commits).toEqual({ applied: 1, refused: 0 });
    expect(failure).toMatchObject({ kind: "network", retryable: true, mayHaveLanded: true });
    expect(failure.message).not.toMatch(/No day was committed/);
    expect(failure.message).toMatch(
      /the commit for 2026-11-01 failed, retryable, and may have landed\. No earlier day was committed\. This table appends, so a rerun writes the committed days again: read 2026-11-01 to see whether it landed before you rerun it\./,
    );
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

/**
 * A writer that answers each commit's share per day, as Basin's writers do for a scope of several days. Every written
 * key replaces one row, and every key cleared from an older version removes one, unless `outranks` names it.
 */
function groupingWriter(
  options: {
    readonly fail?: (scope: BackfillScope) => unknown;
    readonly failClear?: (scope: BackfillScope, dryRun: boolean) => unknown;
    readonly outranks?: (record: Readonly<Record<string, unknown>>) => boolean;
    /** Leave `days` out of what the write, the clear, or both answer, as a writer that reports only totals does. */
    readonly unreported?: "write" | "clear" | "both";
  } = {},
) {
  const calls: { scope: BackfillScope; records: readonly Record<string, unknown>[] }[] = [];
  const clears: {
    table: string;
    scope: BackfillScope;
    records: readonly Record<string, unknown>[];
    dryRun: boolean;
  }[] = [];
  const dayOf = (scope: BackfillScope, record: Readonly<Record<string, unknown>>) =>
    String(record[scope.timeColumn]).slice(0, 10);
  const perDay = <T extends string>(scope: BackfillScope, records: readonly Record<string, unknown>[], fields: T[]) => {
    const days = new Map<string, number>();
    for (const record of records) days.set(dayOf(scope, record), (days.get(dayOf(scope, record)) ?? 0) + 1);
    return [...days].map(([day, rows]) => ({ day, ...Object.fromEntries(fields.map((field) => [field, rows])) })) as ({
      day: string;
    } & Record<T, number>)[];
  };
  const writer: TableWriter = {
    async replaceWindow() {
      throw new Error("a backfill never replaces a window.");
    },
    async backfillDay(_namespace, _table, scope, records) {
      const failure = options.fail?.(scope);
      if (failure !== undefined) throw failure;
      calls.push({ scope, records });
      return {
        replacedRows: records.length,
        writtenRows: records.length,
        attempts: 3,
        ...(options.unreported === "write" || options.unreported === "both"
          ? {}
          : { days: perDay(scope, records, ["replacedRows", "writtenRows"]) }),
      };
    },
    async clearDay(_namespace, table, scope, records, clearOptions) {
      const dryRun = clearOptions?.dryRun === true;
      const failure = options.failClear?.(scope, dryRun);
      if (failure !== undefined) throw failure;
      clears.push({ table, scope, records, dryRun });
      const outranked = records.flatMap((record, index) => (options.outranks?.(record) === true ? [index] : []));
      const removed = records.filter((_, index) => !outranked.includes(index));
      return {
        clearedRows: removed.length,
        outranked,
        attempts: dryRun || removed.length === 0 ? 0 : 1,
        ...(options.unreported === "clear" || options.unreported === "both"
          ? {}
          : { days: perDay(scope, removed, ["clearedRows"]) }),
      };
    },
  };
  return { calls, clears, writer };
}

const span = (scope: BackfillScope) =>
  `${scope.from.toISOString().slice(0, 10)}..${scope.to.toISOString().slice(0, 10)}`;

describe("runBackfill with daysPerCommit", () => {
  it("refuses a daysPerCommit that is not a positive whole number, before any read or write", async () => {
    for (const daysPerCommit of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, "7" as unknown as number]) {
      const { calls, clears, writer } = groupingWriter();
      const failure = (await runBackfill(context(writer), conversions, [conversion("e1", at(1, 9))], {
        daysPerCommit,
        dryRun: true,
      }).catch((error: unknown) => error)) as BasinError;
      expect(failure).toMatchObject({ kind: "refused", retryable: false });
      expect(failure.message).toMatch(/daysPerCommit .* positive whole number of days\. Nothing was written\.$/);
      expect([...calls, ...clears]).toEqual([]);
    }
  });

  it("lands 30 consecutive days in 5 commits of up to 7, oldest first, each day reported with its own rows", async () => {
    const { calls, clears, writer } = groupingWriter();
    const rows = Array.from({ length: 30 }, (_, index) =>
      Array.from({ length: 1 + (index % 3) }, (_, copy) => conversion(`e${index}-${copy}`, at(index + 1, 9 + copy))),
    ).flat();
    const result = await runBackfill(context(writer), conversions, rows, { daysPerCommit: 7 });
    expect(calls.map((call) => span(call.scope))).toEqual([
      "2026-11-01..2026-11-08",
      "2026-11-08..2026-11-15",
      "2026-11-15..2026-11-22",
      "2026-11-22..2026-11-29",
      "2026-11-29..2026-12-01",
    ]);
    expect(clears.map((clear) => [clear.table, span(clear.scope)])).toEqual(
      calls.map((call) => ["conversions__c0de0001", span(call.scope)]),
    );
    expect(result.days).toHaveLength(30);
    expect(result.days.map((day) => [day.day, day.rows])).toEqual(
      Array.from({ length: 30 }, (_, index) => [`2026-11-${String(index + 1).padStart(2, "0")}`, 1 + (index % 3)]),
    );
    expect(result.days[0]).toEqual({
      day: "2026-11-01",
      rows: 1,
      replacedRows: 1,
      supersededRows: 0,
      attempts: 3,
      olderRows: 1,
      olderVersions: [{ tableName: "conversions__c0de0001", rows: 1, attempts: 1 }],
    });
    expect(result).toMatchObject({
      rowsWritten: rows.length,
      rowsReplaced: rows.length,
      olderRowsReplaced: rows.length,
    });
  });

  it("groups only consecutive days, so a day with no rows starts a new commit", async () => {
    const { calls, writer } = groupingWriter();
    const result = await runBackfill(
      context(writer),
      conversions,
      [conversion("e1", at(1, 9)), conversion("e2", at(2, 9)), conversion("e4", at(4, 9))],
      { daysPerCommit: 7 },
    );
    expect(calls.map((call) => span(call.scope))).toEqual(["2026-11-01..2026-11-03", "2026-11-04..2026-11-05"]);
    expect(result.days.map((day) => day.day)).toEqual(["2026-11-01", "2026-11-02", "2026-11-04"]);
  });

  it("commits each day on its own with the default of 1", async () => {
    const { calls, writer } = groupingWriter();
    await runBackfill(context(writer), conversions, [conversion("e1", at(1, 9)), conversion("e2", at(2, 9))]);
    expect(calls.map((call) => span(call.scope))).toEqual(["2026-11-01..2026-11-02", "2026-11-02..2026-11-03"]);
  });

  it("on a latest-wins table, writes no row of a group an older version outranks, and reports it on its own day", async () => {
    const { calls, clears, writer } = groupingWriter({ outranks: (record) => record.session_id === "s1" });
    const visit = (sessionId: string, day: number) => ({
      tenantId: "acme",
      sessionId,
      startedAt: at(day, 9),
      closedAt: at(day, 10),
      pageViews: 1,
      exitPage: null,
    });
    const result = await runBackfill(context(writer), sessions, [visit("s1", 1), visit("s2", 2)], { daysPerCommit: 2 });
    expect(calls.map((call) => [span(call.scope), call.scope.order, call.records.map((r) => r.session_id)])).toEqual([
      ["2026-11-01..2026-11-03", "closed_at", ["s2"]],
    ]);
    expect(clears.map((clear) => [clear.dryRun, clear.records.map((record) => record.session_id)])).toEqual([
      [true, ["s1", "s2"]],
      [false, ["s2"]],
    ]);
    expect(result).toMatchObject({
      rowsWritten: 1,
      rowsSuperseded: 1,
      days: [
        { day: "2026-11-01", rows: 0, supersededRows: 1, olderRows: 0, olderVersions: [] },
        { day: "2026-11-02", rows: 1, supersededRows: 0, olderRows: 1 },
      ],
    });
  });

  it("on a latest-wins table, calls no writer for a group an older version outranks entirely, and reports each day superseded", async () => {
    const { calls, clears, writer } = groupingWriter({ outranks: () => true });
    const visit = (sessionId: string, day: number) => ({
      tenantId: "acme",
      sessionId,
      startedAt: at(day, 9),
      closedAt: at(day, 10),
      pageViews: 1,
      exitPage: null,
    });
    const result = await runBackfill(context(writer), sessions, [visit("s1", 1), visit("s2", 2)], { daysPerCommit: 2 });
    expect(calls).toEqual([]);
    expect(clears.map((clear) => clear.dryRun)).toEqual([true]);
    expect(result).toMatchObject({
      rowsWritten: 0,
      rowsSuperseded: 2,
      days: [
        { day: "2026-11-01", rows: 0, supersededRows: 1, attempts: 0, olderVersions: [] },
        { day: "2026-11-02", rows: 0, supersededRows: 1, attempts: 0, olderVersions: [] },
      ],
    });
  });

  it("names the failed group's days when its commit fails, and reports the groups before it as landed", async () => {
    const { calls, writer } = groupingWriter({
      fail: (scope) =>
        scope.from.getTime() === at(3, 0).getTime() ? new BasinError("conflict", "moved.", { status: 409 }) : undefined,
    });
    const rows = [1, 2, 3, 4, 5].map((day) => conversion(`e${day}`, at(day, 9)));
    const failure = (await runBackfill(context(writer), conversions, rows, { daysPerCommit: 2 }).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(calls.map((call) => span(call.scope))).toEqual(["2026-11-01..2026-11-03"]);
    expect(failure).toMatchObject({ kind: "conflict", retryable: true, status: 409 });
    expect(failure.message).toBe(
      "backfill conversions: the commit for 2026-11-03 through 2026-11-04 failed, retryable. 2 of 5 days were committed, through 2026-11-02. A rerun replaces what landed, so it leaves one copy. moved.",
    );
  });

  it("names the group's days when an older version's clear or latest-wins read fails", async () => {
    const cleared = groupingWriter({
      failClear: (scope, dryRun) =>
        !dryRun && scope.from.getTime() === at(3, 0).getTime()
          ? new BasinError("edge", "edge 503.", { status: 503 })
          : undefined,
    });
    const rows = [1, 2, 3, 4].map((day) => conversion(`e${day}`, at(day, 9)));
    const clearFailure = (await runBackfill(context(cleared.writer), conversions, rows, { daysPerCommit: 2 }).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(clearFailure.message).toBe(
      "backfill conversions: clearing 2026-11-03 through 2026-11-04 from conversions__c0de0001 failed, retryable. 4 of 4 days were committed to conversions__c0de0002, through 2026-11-04, and conversions__c0de0001 still holds older copies of those days' keys, so a plain read counts them twice until a rerun succeeds. A rerun replaces what landed, so it leaves one copy. edge 503.",
    );

    const visit = (sessionId: string, day: number) => ({
      tenantId: "acme",
      sessionId,
      startedAt: at(day, 9),
      closedAt: at(day, 10),
      pageViews: 1,
      exitPage: null,
    });
    const probed = groupingWriter({
      failClear: (scope, dryRun) =>
        dryRun && scope.from.getTime() === at(3, 0).getTime()
          ? new BasinError("edge", "edge 503.", { status: 503 })
          : undefined,
    });
    const readFailure = (await runBackfill(
      context(probed.writer),
      sessions,
      [1, 2, 3].map((day) => visit(`s${day}`, day)),
      { daysPerCommit: 2 },
    ).catch((error: unknown) => error)) as BasinError;
    expect(readFailure.message).toBe(
      "backfill sessions: reading 2026-11-03 of sessions__5e550001 failed, retryable, before that day's commit. 2 of 3 days were committed to sessions__5e550002, through 2026-11-02. A rerun replaces what landed, so it leaves one copy. edge 503.",
    );
    const dry = groupingWriter({
      failClear: (scope) =>
        scope.from.getTime() === at(1, 0).getTime() ? new BasinError("edge", "edge 503.", { status: 503 }) : undefined,
    });
    const dryFailure = (await runBackfill(context(dry.writer), conversions, rows, {
      daysPerCommit: 2,
      dryRun: true,
    }).catch((error: unknown) => error)) as BasinError;
    expect(dryFailure.message).toBe(
      "backfill conversions: reading 2026-11-01 through 2026-11-02 of conversions__c0de0001 failed, retryable. A dry run commits nothing, so nothing landed. edge 503.",
    );
  });

  it("refuses a commit of several days its writer answered without each day's counts, after clearing the older versions", async () => {
    const { calls, clears, writer } = groupingWriter({ unreported: "write" });
    const rows = [1, 2, 3].map((day) => conversion(`e${day}`, at(day, 9)));
    const failure = (await runBackfill(context(writer), conversions, rows, { daysPerCommit: 2 }).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(calls.map((call) => span(call.scope))).toEqual(["2026-11-01..2026-11-03"]);
    expect(clears.map((clear) => [clear.dryRun, span(clear.scope)])).toEqual([[false, "2026-11-01..2026-11-03"]]);
    expect(failure).toMatchObject({ kind: "refused", retryable: false });
    expect(failure.message).toBe(
      "backfill conversions: the writer committed 2026-11-01 through 2026-11-02 to conversions__c0de0002 but did not report each day's counts, so the result cannot say what landed. A TableWriter must return days for a commit of several days, or pass daysPerCommit: 1. 2 of 3 days were committed, through 2026-11-02. A rerun replaces what landed, so it leaves one copy.",
    );
  });

  it("refuses a commit of several days whose older version's clear came back without each day's counts", async () => {
    const { writer } = groupingWriter({ unreported: "clear" });
    const rows = [1, 2].map((day) => conversion(`e${day}`, at(day, 9)));
    const failure = (await runBackfill(context(writer), conversions, rows, { daysPerCommit: 2 }).catch(
      (error: unknown) => error,
    )) as BasinError;
    expect(failure).toMatchObject({ kind: "refused", retryable: false });
    expect(failure.message).toBe(
      "backfill conversions: the writer cleared 2026-11-01 through 2026-11-02 from conversions__c0de0001 but did not report each day's counts, so the result cannot say what landed. A TableWriter must return days for a commit of several days, or pass daysPerCommit: 1. 2 of 2 days were committed, through 2026-11-02. A rerun replaces what landed, so it leaves one copy.",
    );

    const dry = groupingWriter({ unreported: "clear" });
    const dryFailure = (await runBackfill(context(dry.writer), conversions, rows, {
      daysPerCommit: 2,
      dryRun: true,
    }).catch((error: unknown) => error)) as BasinError;
    expect(dryFailure.message).toBe(
      "backfill conversions: the writer counted 2026-11-01 through 2026-11-02 of conversions__c0de0001 but did not report each day's counts, so the result cannot say what each day holds. A TableWriter must return days for a commit of several days, or pass daysPerCommit: 1. A dry run commits nothing, so nothing landed.",
    );
  });

  it("takes a writer that reports only totals when each commit holds one day", async () => {
    const { writer } = groupingWriter({ unreported: "both" });
    const rows = [1, 2].map((day) => conversion(`e${day}`, at(day, 9)));
    const result = await runBackfill(context(writer), conversions, rows);
    expect(result).toMatchObject({ rowsWritten: 2, rowsReplaced: 2, rowsSuperseded: 0, olderRowsReplaced: 2 });
  });

  it("on a dry run, groups the same way and reports the same per-day counts as one without groups", async () => {
    const rows = [1, 2, 3, 5].flatMap((day) => [conversion(`a${day}`, at(day, 9)), conversion(`b${day}`, at(day, 10))]);
    const single = groupingWriter();
    const grouped = groupingWriter();
    const perDay = await runBackfill(context(single.writer), conversions, rows, { dryRun: true });
    const inGroups = await runBackfill(context(grouped.writer), conversions, rows, { dryRun: true, daysPerCommit: 7 });
    expect(grouped.calls).toEqual([]);
    expect(grouped.clears.map((clear) => [span(clear.scope), clear.dryRun])).toEqual([
      ["2026-11-01..2026-11-04", true],
      ["2026-11-05..2026-11-06", true],
    ]);
    expect(inGroups.days).toEqual(perDay.days);
    expect(inGroups).toMatchObject({ dryRun: true, rowsWritten: 0, olderRowsReplaced: 8 });
    const oneVersionDry = await runBackfill(context(undefined, oneVersion), conversions, rows, {
      dryRun: true,
      daysPerCommit: 7,
    });
    expect(oneVersionDry.days).toEqual(
      (await runBackfill(context(undefined, oneVersion), conversions, rows, { dryRun: true })).days,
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
