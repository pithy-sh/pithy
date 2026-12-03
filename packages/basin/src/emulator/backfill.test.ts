// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { createBasin } from "../basin";
import { DAY, defineTable } from "../table/define";
import { Conversion, conversions, sessions } from "../testing/exampleTables";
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
