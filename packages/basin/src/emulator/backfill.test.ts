// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import type { Table } from "../table/define";
import { DAY, defineTable } from "../table/define";
import { Conversion, conversions, Session, sessions } from "../testing/exampleTables";
import type { VersionManifest } from "../versions/manifest";
import { type BasinEmulator, startBasinEmulator } from "./emulator";

const NOW = new Date("2026-12-02T12:00:00.000Z");
const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const at = (day: number, hour: number) => new Date(NOV_1.getTime() + (day - 1) * DAY + hour * 3_600_000);

const conversion = (eventId: string, occurredAt: Date, goal = "signup") => ({
  eventId,
  tenantId: "acme",
  sessionId: "s1",
  goal,
  revenue: null,
  occurredAt,
});

let running: BasinEmulator | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

async function started() {
  const emulator = await startBasinEmulator({ ephemeral: true, now: () => NOW });
  running = emulator;
  return emulator;
}

const history = [
  conversion("e1", at(1, 9)),
  conversion("e2", at(1, 22)),
  conversion("e3", at(2, 3)),
  conversion("e4", at(3, 12)),
  conversion("e5", at(3, 23)),
];

describe("backfill on the local Basin", () => {
  it("stores each row's own time as __ingest_ts, so a read of one past day, bounded on the time field, returns exactly its rows", async () => {
    const emulator = await started();
    const versions = await emulator.sync([conversions]);
    const basin = createBasin({
      tables: [conversions],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOW,
    });
    await basin.insert("conversions", [conversion("live", NOW)]);
    const result = await basin.backfill("conversions", history);
    expect(result.days.map((day) => [day.day, day.rows])).toEqual([
      ["2026-11-01", 2],
      ["2026-11-02", 1],
      ["2026-11-03", 2],
    ]);

    const dayTwo = await basin.db
      .selectFrom("conversions")
      .select(["eventId", "occurredAt", "ingestTs"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", at(2, 0))
      .where("occurredAt", "<", at(3, 0))
      .execute();
    expect(dayTwo).toEqual([{ eventId: "e3", occurredAt: at(2, 3), ingestTs: at(2, 3) }]);

    const dayOne = await basin.db
      .selectFrom("conversions")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", at(1, 0))
      .where("occurredAt", "<", at(2, 0))
      .orderBy("eventId")
      .execute();
    expect(dayOne.map((row) => row.eventId)).toEqual(["e1", "e2"]);
  });

  it("leaves one copy per key on a rerun, in plain and deduped reads alike", async () => {
    const emulator = await started();
    const versions = await emulator.sync([conversions]);
    const basin = createBasin({
      tables: [conversions],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOW,
    });
    await basin.insert("conversions", [conversion("live", NOW)]);
    await basin.backfill("conversions", history);
    const rerun = await basin.backfill("conversions", history);
    expect(rerun.rowsReplaced).toBe(history.length);

    const count = async (table: "conversions" | "conversionsDeduped") =>
      (
        await basin.db
          .selectFrom(table)
          .select((eb) => eb.fn.countAll<number>().as("rows"))
          .where("tenantId", "=", "acme")
          .where("occurredAt", ">=", at(1, 0))
          .where("occurredAt", "<", at(4, 0))
          .execute()
      )[0]?.rows;
    expect(Number(await count("conversions"))).toBe(history.length);
    expect(Number(await count("conversionsDeduped"))).toBe(history.length);
  });

  it("on a latest-wins table, never replaces a copy the live path wrote that a read keeps over the backfilled one", async () => {
    let clock = new Date("2026-11-01T10:30:00.000Z");
    const emulator = await startBasinEmulator({ ephemeral: true, now: () => clock });
    running = emulator;
    const versions = await emulator.sync([sessions]);
    const basin = createBasin({
      tables: [sessions],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => clock,
    });
    const visit = (closedAt: string, pageViews: number) => ({
      tenantId: "acme",
      sessionId: "s1",
      startedAt: new Date("2026-11-01T10:00:00.000Z"),
      closedAt: new Date(closedAt),
      pageViews,
      exitPage: null,
    });
    await basin.insert("sessions", [visit("2026-11-01T10:30:00.000Z", 9)]);
    clock = NOW;
    const read = async () =>
      basin.db
        .selectFrom("sessions")
        .select(["closedAt", "pageViews"])
        .where("tenantId", "=", "acme")
        .where("startedAt", ">=", NOV_1)
        .where("startedAt", "<", at(2, 0))
        .execute();

    const stale = await basin.backfill("sessions", [visit("2026-11-01T10:05:00.000Z", 2)]);
    expect(stale).toMatchObject({ rowsWritten: 0, rowsReplaced: 0, rowsSuperseded: 1 });
    expect(await read()).toEqual([{ closedAt: new Date("2026-11-01T10:30:00.000Z"), pageViews: 9 }]);

    const newer = await basin.backfill("sessions", [visit("2026-11-01T11:00:00.000Z", 12)]);
    expect(newer).toMatchObject({ rowsWritten: 1, rowsReplaced: 1, rowsSuperseded: 0 });
    expect(await read()).toEqual([{ closedAt: new Date("2026-11-01T11:00:00.000Z"), pageViews: 12 }]);
  });

  it("writes the newest version, and the read union serves it beside an older version's rows", async () => {
    const emulator = await started();
    const older = defineTable({
      name: "conversions",
      namespace: "analytics",
      schema: Conversion.omit({ revenue: true }),
      timeField: "occurredAt",
      tenantField: "tenantId",
      dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
    });
    const first = await emulator.sync([older]);
    const before = createBasin({
      tables: [older],
      versions: first,
      sql: emulator.sql,
      ingest: { token: emulator.token },
    });
    await before.insert("conversions", [
      { eventId: "old", tenantId: "acme", sessionId: "s0", goal: "signup", occurredAt: NOW },
    ]);

    const versions = await emulator.sync([conversions]);
    const tables = versions.tables.conversions?.versions.map((version) => version.tableName) ?? [];
    expect(tables).toHaveLength(2);
    const basin = createBasin({
      tables: [conversions],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOW,
    });
    await basin.insert("conversions", [conversion("live", NOW)]);
    const result = await basin.backfill("conversions", [{ ...conversion("e1", at(1, 9)), revenue: 12.5 }]);
    expect(result.version).toBe(tables[1]);

    const read = await basin.db
      .selectFrom("conversions")
      .select(["eventId", "revenue"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", at(1, 0))
      .where("occurredAt", "<", new Date(NOW.getTime() + 60_000))
      .orderBy("eventId")
      .execute();
    expect(read).toEqual([
      { eventId: "e1", revenue: 12.5 },
      { eventId: "live", revenue: null },
      { eventId: "old", revenue: null },
    ]);
  });

  it("on a stable table after a cutover, serves rows backfilled older than the cutover from the newest version, in plain and deduped reads", async () => {
    let clock = new Date("2026-12-02T09:00:00.000Z");
    const emulator = await startBasinEmulator({ ephemeral: true, now: () => clock });
    running = emulator;
    const older = defineTable({
      name: "conversions",
      namespace: "analytics",
      schema: Conversion.omit({ revenue: true }),
      timeField: "occurredAt",
      tenantField: "tenantId",
      dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
    });
    const first = await emulator.sync([older]);
    await createBasin({
      tables: [older],
      versions: first,
      sql: emulator.sql,
      ingest: { token: emulator.token },
    }).insert("conversions", [
      { eventId: "old", tenantId: "acme", sessionId: "s0", goal: "signup", occurredAt: clock },
    ]);
    const synced = await emulator.sync([conversions]);
    const cutover = new Date("2026-12-02T10:00:00.000Z");
    clock = NOW;
    const entry = synced.tables.conversions;
    if (entry === undefined) throw new Error("conversions was not synced");
    expect(entry.versions.map((version) => version.stream)).toEqual(["stable", "stable"]);
    // The emulator cuts over at once; a cutover time is what Basin records once the marker has landed in both tables.
    const versions = {
      ...synced,
      tables: {
        ...synced.tables,
        conversions: {
          ...entry,
          versions: entry.versions.map((version, index) =>
            index === 1 ? { ...version, cutoverAt: cutover.toISOString() } : version,
          ),
        },
      },
    };
    const basin = createBasin({
      tables: [conversions],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOW,
    });
    await basin.insert("conversions", [conversion("live", NOW)]);
    await basin.backfill("conversions", [
      { ...conversion("e1", at(1, 9)), revenue: 12.5 },
      conversion("e2", at(3, 12)),
    ]);
    await basin.backfill("conversions", [{ ...conversion("e1", at(1, 9)), revenue: 12.5 }]);

    for (const table of ["conversions", "conversionsDeduped"] as const) {
      const read = await basin.db
        .selectFrom(table)
        .select(["eventId", "revenue"])
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", at(1, 0))
        .where("occurredAt", "<", new Date(NOW.getTime() + 60_000))
        .orderBy("eventId")
        .execute();
      expect(read).toEqual([
        { eventId: "e1", revenue: 12.5 },
        { eventId: "e2", revenue: null },
        { eventId: "live", revenue: null },
        { eventId: "old", revenue: null },
      ]);
    }
    const pastDay = await basin.db
      .selectFrom("conversions")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", at(3, 0))
      .where("occurredAt", "<", at(4, 0))
      .execute();
    expect(pastDay).toEqual([{ eventId: "e2" }]);
  });

  it("refuses a version whose table the sink has not made yet", async () => {
    const emulator = await started();
    const versions = await emulator.sync([conversions]);
    const basin = createBasin({
      tables: [conversions],
      versions,
      sql: emulator.sql,
      writer: emulator.writer,
      now: () => NOW,
    });
    await expect(basin.backfill("conversions", history)).rejects.toThrow(/has no table yet\. Its sink makes it/);
  });

  it("with backfillMakesTables, makes the table a version has none of yet, and a past-window read sees the rows", async () => {
    const emulator = await startBasinEmulator({ ephemeral: true, now: () => NOW, backfillMakesTables: true });
    running = emulator;
    const versions = await emulator.sync([conversions]);
    const basin = createBasin({
      tables: [conversions],
      versions,
      sql: emulator.sql,
      writer: emulator.writer,
      now: () => NOW,
    });
    expect((await basin.backfill("conversions", history)).rowsWritten).toBe(history.length);
    const dayTwo = await basin.db
      .selectFrom("conversions")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", at(2, 0))
      .where("occurredAt", "<", at(3, 0))
      .execute();
    expect(dayTwo).toEqual([{ eventId: "e3" }]);
  });
});

describe("a backfill rerun across versions on the local Basin", () => {
  const Event = z
    .object({
      eventId: z.string().describe("The client's id for the event."),
      tenantId: z.string().describe("The site."),
      value: z.int().describe("What it counted."),
      occurredAt: z.date().describe("When it happened."),
    })
    .describe("One event.");
  const eventsV1 = defineTable({
    name: "events",
    namespace: "analytics",
    schema: Event,
    timeField: "occurredAt",
    tenantField: "tenantId",
    dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
  });
  const events = defineTable({
    name: "events",
    namespace: "analytics",
    schema: Event.extend({ note: z.string().nullable().describe("A note. Added in the second version.") }),
    timeField: "occurredAt",
    tenantField: "tenantId",
    dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
  });
  const dayBack = (back: number, hour: number) =>
    new Date(Math.floor(NOW.getTime() / DAY) * DAY - back * DAY + hour * 3_600_000);

  /** The manifest with the newest version taking over at `cutover`, as Basin records once its marker has landed. */
  const cutOver = (synced: VersionManifest, name: string, cutover: Date): VersionManifest => {
    const entry = synced.tables[name];
    if (entry === undefined) throw new Error(`${name} was not synced`);
    return {
      ...synced,
      tables: {
        ...synced.tables,
        [name]: {
          ...entry,
          versions: entry.versions.map((version, index) =>
            index === entry.versions.length - 1 ? { ...version, cutoverAt: cutover.toISOString() } : version,
          ),
        },
      },
    };
  };

  /** A day backfilled into the first version, then a second version synced and cut over to, its sink live. */
  async function splitAt<A extends Table, B extends Table>(
    first: A,
    second: B,
    firstRows: readonly unknown[],
    liveRow: unknown,
  ) {
    let clock = new Date(NOW.getTime() - 2 * 3_600_000);
    const emulator = await startBasinEmulator({ ephemeral: true, now: () => clock, backfillMakesTables: true });
    running = emulator;
    const v1 = await emulator.sync([first]);
    const before = createBasin({
      tables: [first],
      versions: v1,
      sql: emulator.sql,
      writer: emulator.writer,
      now: () => NOW,
    });
    await before.backfill(first.name as never, firstRows as never);
    const synced = await emulator.sync([second]);
    clock = NOW;
    const versions = cutOver(synced, second.name, new Date(NOW.getTime() - 3_600_000));
    const basin = createBasin({
      tables: [second],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => NOW,
    });
    await basin.insert(second.name as never, [liveRow] as never);
    const tables = versions.tables[second.name]?.versions.map((version) => version.tableName) ?? [];
    return { basin, tables };
  }

  it("replaces the day in every version, so a plain read of the day returns one copy per key, the newest values", async () => {
    const { basin, tables } = await splitAt(
      eventsV1,
      events,
      [
        { eventId: "e1", tenantId: "acme", value: 90, occurredAt: dayBack(9, 9) },
        { eventId: "e2", tenantId: "acme", value: 91, occurredAt: dayBack(9, 10) },
      ],
      { eventId: "live", tenantId: "acme", value: 1, note: null, occurredAt: NOW },
    );
    const rerun = await basin.backfill("events", [
      { eventId: "e1", tenantId: "acme", value: 1090, note: null, occurredAt: dayBack(9, 9) },
      { eventId: "e2", tenantId: "acme", value: 1091, note: null, occurredAt: dayBack(9, 10) },
    ]);
    expect(rerun).toMatchObject({
      version: tables[1],
      rowsWritten: 2,
      olderRowsReplaced: 2,
      days: [{ rows: 2, olderRows: 2, olderVersions: [{ tableName: tables[0], rows: 2, attempts: 1 }] }],
    });
    for (const table of ["events", "eventsDeduped"] as const) {
      const day = await basin.db
        .selectFrom(table)
        .select(["eventId", "value"])
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", dayBack(9, 0))
        .where("occurredAt", "<", dayBack(8, 0))
        .orderBy("eventId")
        .execute();
      expect(day).toEqual([
        { eventId: "e1", value: 1090 },
        { eventId: "e2", value: 1091 },
      ]);
    }
    const [total] = await basin.db
      .selectFrom("events")
      .select((eb) => eb.fn.sum<number>("value").as("total"))
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", dayBack(9, 0))
      .where("occurredAt", "<", dayBack(8, 0))
      .execute();
    expect(Number(total?.total)).toBe(2181);
    const live = await basin.db
      .selectFrom("events")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", new Date(NOW.getTime() - 60_000))
      .where("occurredAt", "<", new Date(NOW.getTime() + 60_000))
      .execute();
    expect(live).toEqual([{ eventId: "live" }]);
  });

  it("on today's ingest day, replaces an older version's stream-landed copy of a written key, and leaves every other live row", async () => {
    const today = (hour: number) => dayBack(0, hour);
    let clock = today(5);
    const emulator = await startBasinEmulator({ ephemeral: true, now: () => clock });
    running = emulator;
    const v1 = await emulator.sync([eventsV1]);
    const before = createBasin({
      tables: [eventsV1],
      versions: v1,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => clock,
    });
    await before.insert("events", [
      { eventId: "k", tenantId: "acme", value: 1, occurredAt: today(5) },
      { eventId: "kept", tenantId: "acme", value: 2, occurredAt: today(5) },
    ]);
    clock = today(6);
    const versions = cutOver(await emulator.sync([events]), "events", today(6));
    clock = today(12);
    const basin = createBasin({
      tables: [events],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      writer: emulator.writer,
      now: () => clock,
    });
    await basin.insert("events", [{ eventId: "live", tenantId: "acme", value: 3, note: null, occurredAt: today(12) }]);
    const tables = versions.tables.events?.versions.map((version) => version.tableName) ?? [];
    const result = await basin.backfill("events", [
      { eventId: "k", tenantId: "acme", value: 10, note: null, occurredAt: today(5) },
    ]);
    expect(result).toMatchObject({
      days: [
        { day: today(0).toISOString().slice(0, 10), olderRows: 1, olderVersions: [{ tableName: tables[0], rows: 1 }] },
      ],
    });
    const day = await basin.db
      .selectFrom("events")
      .select(["eventId", "value"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", today(0))
      .where("occurredAt", "<", today(24))
      .orderBy("eventId")
      .execute();
    expect(day).toEqual([
      { eventId: "k", value: 10 },
      { eventId: "kept", value: 2 },
      { eventId: "live", value: 3 },
    ]);
  });

  it("on a dry run reports the older version's rows a rerun would remove, and removes none", async () => {
    const { basin, tables } = await splitAt(
      eventsV1,
      events,
      [
        { eventId: "e1", tenantId: "acme", value: 90, occurredAt: dayBack(9, 9) },
        { eventId: "e2", tenantId: "acme", value: 91, occurredAt: dayBack(9, 10) },
      ],
      { eventId: "live", tenantId: "acme", value: 1, note: null, occurredAt: NOW },
    );
    const dry = await basin.backfill(
      "events",
      [{ eventId: "e1", tenantId: "acme", value: 1090, note: null, occurredAt: dayBack(9, 9) }],
      { dryRun: true },
    );
    expect(dry).toMatchObject({
      dryRun: true,
      rowsWritten: 0,
      olderRowsReplaced: 1,
      days: [{ rows: 1, olderRows: 1, olderVersions: [{ tableName: tables[0], rows: 1, attempts: 0 }] }],
    });
    const day = await basin.db
      .selectFrom("events")
      .select(["eventId", "value"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", dayBack(9, 0))
      .where("occurredAt", "<", dayBack(8, 0))
      .orderBy("eventId")
      .execute();
    expect(day).toEqual([
      { eventId: "e1", value: 90 },
      { eventId: "e2", value: 91 },
    ]);
  });

  it("with days grouped in one commit, a rerun leaves one copy of each key across every version, as a per-day rerun does", async () => {
    const firstRows = [9, 8, 7].flatMap((back) => [
      { eventId: `a${back}`, tenantId: "acme", value: back, occurredAt: dayBack(back, 9) },
      { eventId: `b${back}`, tenantId: "acme", value: back, occurredAt: dayBack(back, 10) },
    ]);
    const { basin, tables } = await splitAt(eventsV1, events, firstRows, {
      eventId: "live",
      tenantId: "acme",
      value: 1,
      note: null,
      occurredAt: NOW,
    });
    const rerunRows = firstRows.map((row) => ({ ...row, value: row.value + 1000, note: null }));
    const rerun = await basin.backfill("events", rerunRows, { daysPerCommit: 3 });
    expect(rerun.days).toEqual(
      [9, 8, 7].map((back) => ({
        day: dayBack(back, 0).toISOString().slice(0, 10),
        rows: 2,
        replacedRows: 0,
        supersededRows: 0,
        attempts: 1,
        olderRows: 2,
        olderVersions: [{ tableName: tables[0], rows: 2, attempts: 1 }],
      })),
    );
    const again = await basin.backfill("events", rerunRows, { daysPerCommit: 3 });
    expect(again).toMatchObject({ rowsWritten: 6, rowsReplaced: 6, olderRowsReplaced: 0 });
    for (const table of ["events", "eventsDeduped"] as const) {
      const read = await basin.db
        .selectFrom(table)
        .select(["eventId", "value"])
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", dayBack(9, 0))
        .where("occurredAt", "<", dayBack(6, 0))
        .orderBy("eventId")
        .execute();
      expect(read).toEqual(
        rerunRows
          .map((row) => ({ eventId: row.eventId, value: row.value }))
          .sort((x, y) => (x.eventId < y.eventId ? -1 : 1)),
      );
    }
  });

  it("on a latest-wins table with days grouped in one commit, keeps the row a read would keep", async () => {
    const visitV1 = (sessionId: string, back: number, closedHour: number, pageViews: number) => ({
      tenantId: "acme",
      sessionId,
      startedAt: dayBack(back, 9),
      closedAt: dayBack(back, closedHour),
      pageViews,
    });
    const sessionsV1 = defineTable({
      name: "sessions",
      namespace: "analytics",
      schema: Session.omit({ exitPage: true }),
      timeField: "startedAt",
      tenantField: "tenantId",
      maxLateness: sessions.maxLateness,
      latestWins: { key: ["tenantId", "sessionId"], orderBy: "closedAt", fixedPerKey: "startedAt" },
    });
    const { basin, tables } = await splitAt(sessionsV1, sessions, [visitV1("s1", 9, 11, 5), visitV1("s2", 8, 13, 8)], {
      ...visitV1("live", 0, 0, 1),
      startedAt: NOW,
      closedAt: NOW,
      exitPage: null,
    });
    const rerun = await basin.backfill(
      "sessions",
      [
        { ...visitV1("s1", 9, 12, 7), exitPage: "/done" },
        { ...visitV1("s2", 8, 12, 6), exitPage: "/stale" },
      ],
      { daysPerCommit: 2 },
    );
    expect(rerun).toMatchObject({
      rowsWritten: 1,
      rowsSuperseded: 1,
      olderRowsReplaced: 1,
      days: [
        { rows: 1, supersededRows: 0, olderRows: 1, olderVersions: [{ tableName: tables[0], rows: 1 }] },
        { rows: 0, supersededRows: 1, olderRows: 0, olderVersions: [] },
      ],
    });
    const read = await basin.db
      .selectFrom("sessions")
      .select(["sessionId", "pageViews", "exitPage"])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", dayBack(9, 0))
      .where("startedAt", "<", dayBack(7, 0))
      .orderBy("sessionId")
      .execute();
    expect(read).toEqual([
      { sessionId: "s1", pageViews: 7, exitPage: "/done" },
      { sessionId: "s2", pageViews: 8, exitPage: null },
    ]);
  });

  it("on a latest-wins table, keeps the newest copy across the split, and writes none an older version outranks", async () => {
    const visitV1 = (sessionId: string, closedHour: number, pageViews: number) => ({
      tenantId: "acme",
      sessionId,
      startedAt: dayBack(9, 9),
      closedAt: dayBack(9, closedHour),
      pageViews,
    });
    const sessionsV1 = defineTable({
      name: "sessions",
      namespace: "analytics",
      schema: Session.omit({ exitPage: true }),
      timeField: "startedAt",
      tenantField: "tenantId",
      maxLateness: sessions.maxLateness,
      latestWins: { key: ["tenantId", "sessionId"], orderBy: "closedAt", fixedPerKey: "startedAt" },
    });
    const { basin, tables } = await splitAt(sessionsV1, sessions, [visitV1("s1", 11, 5), visitV1("s2", 13, 8)], {
      ...visitV1("live", 0, 1),
      startedAt: NOW,
      closedAt: NOW,
      exitPage: null,
    });
    const rerun = await basin.backfill("sessions", [
      { ...visitV1("s1", 12, 7), exitPage: "/done" },
      { ...visitV1("s2", 12, 6), exitPage: "/stale" },
    ]);
    expect(rerun).toMatchObject({
      rowsWritten: 1,
      rowsSuperseded: 1,
      olderRowsReplaced: 1,
      days: [{ olderVersions: [{ tableName: tables[0], rows: 1 }] }],
    });
    const read = await basin.db
      .selectFrom("sessions")
      .select(["sessionId", "pageViews", "exitPage"])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", dayBack(9, 0))
      .where("startedAt", "<", dayBack(8, 0))
      .orderBy("sessionId")
      .execute();
    expect(read).toEqual([
      { sessionId: "s1", pageViews: 7, exitPage: "/done" },
      { sessionId: "s2", pageViews: 8, exitPage: null },
    ]);
  });
});
