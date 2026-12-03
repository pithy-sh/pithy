// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import { BasinError } from "../error";
import { missingTableOf } from "../read/missing";
import { createSqlClient } from "../sql/client";
import { defineTable } from "../table/define";
import { gameEvents, pageViews } from "../testing/exampleTables";
import { type BasinEmulator, startBasinEmulator } from "./emulator";

let root: string;
let running: BasinEmulator | undefined;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "basin-emulator-"));
});

afterEach(async () => {
  await running?.close();
  running = undefined;
  rmSync(root, { recursive: true, force: true });
});

/** Every file under `dir`, relative to it. */
function files(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
}

async function start(options: Parameters<typeof startBasinEmulator>[0]) {
  running = await startBasinEmulator(options);
  return running;
}

/** The clock rows are ingested by, so a query bounded on 2026-12-01 reaches their ingest day. */
const clock = () => new Date("2026-12-01T10:05:00.000Z");
const from = new Date("2026-12-01T00:00:00.000Z");
const to = new Date("2026-12-02T00:00:00.000Z");
const row = (page: string) => ({
  tenantId: "acme",
  sessionId: "s1",
  page,
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-12-01T10:00:00.000Z"),
});

async function writeAndRead(emulator: BasinEmulator) {
  const versions = await emulator.sync([pageViews]);
  const basin = createBasin({
    tables: [pageViews],
    versions,
    sql: emulator.sql,
    ingest: { token: emulator.token },
    now: clock,
  });
  await basin.insert("pageViews", [row("/a"), row("/a"), row("/b")]);
  return basin.db
    .selectFrom("pageViews")
    .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
    .where("tenantId", "=", "acme")
    .where("occurredAt", ">=", from)
    .where("occurredAt", "<", to)
    .groupBy("page")
    .orderBy("page")
    .execute();
}

describe("where the emulator keeps its state", () => {
  it("writes under <projectRoot>/.wrangler/state/v3/basin/ with no state option, and nowhere else", async () => {
    const emulator = await start({ projectRoot: root, now: clock });
    expect(emulator.path).toBe(join(root, ".wrangler", "state", "v3", "basin"));
    expect(await writeAndRead(emulator)).toEqual([
      { page: "/a", views: 2 },
      { page: "/b", views: 1 },
    ]);
    await emulator.close();
    const written = files(root);
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((file) => file.startsWith(join(".wrangler", "state", "v3", "basin") + sep))).toBe(true);
  });

  it("writes under <persistTo>/v3/basin/ given a persistTo, and nowhere else", async () => {
    const emulator = await start({ projectRoot: root, persistTo: "persisted", now: clock });
    expect(emulator.path).toBe(join(root, "persisted", "v3", "basin"));
    await writeAndRead(emulator);
    await emulator.close();
    const written = files(root);
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((file) => file.startsWith(join("persisted", "v3", "basin") + sep))).toBe(true);
  });

  it("writes in an explicit path, over both, and nowhere else", async () => {
    const emulator = await start({
      projectRoot: root,
      persistTo: "persisted",
      path: join(root, "explicit"),
      now: clock,
    });
    expect(emulator.path).toBe(join(root, "explicit"));
    await writeAndRead(emulator);
    await emulator.close();
    const written = files(root);
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((file) => file.startsWith(`explicit${sep}`))).toBe(true);
  });

  it("makes a throwaway directory on request, and removes it on close", async () => {
    const emulator = await start({ ephemeral: true, now: clock });
    const path = emulator.path;
    expect(existsSync(path)).toBe(true);
    await writeAndRead(emulator);
    await emulator.close();
    expect(existsSync(path)).toBe(false);
  });
});

describe("startBasinEmulator", () => {
  it("keeps tables and versions across a restart on the same state", async () => {
    const first = await start({ path: root, now: clock });
    await writeAndRead(first);
    const versions = first.versions;
    await first.close();
    const second = await start({ path: root, now: clock });
    expect(second.versions.tables.pageViews?.versions[0]?.tableName).toBe(
      versions.tables.pageViews?.versions[0]?.tableName,
    );
    const basin = createBasin({ tables: [pageViews], versions: second.versions, sql: second.sql });
    const rows = await basin.db
      .selectFrom("pageViews")
      .select((eb) => eb.fn.countAll<number>().as("views"))
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .execute();
    expect(rows).toEqual([{ views: 3 }]);
  });

  it("reads across two versions after a schema change, an added column NULL in the older one", async () => {
    const V1 = z
      .object({
        playerId: z.string().describe("The player."),
        occurredAt: z.date().describe("When."),
      })
      .describe("A game event.");
    const V2 = V1.extend({ mode: z.string().nullable().describe("The mode.") }).describe("A game event.");
    const emulator = await start({ path: root, now: clock });
    const one = defineTable({ name: "gameEvents", namespace: "games", schema: V1, timeField: "occurredAt" });
    const at = new Date("2026-12-01T10:00:00.000Z");
    await emulator.sync([one]);
    await emulator.stream("gameEvents").send([{ value: { player_id: "p1", occurred_at: at.toISOString() } }]);
    const two = defineTable({ name: "gameEvents", namespace: "games", schema: V2, timeField: "occurredAt" });
    const versions = await emulator.sync([two]);
    expect(versions.tables.gameEvents?.versions).toHaveLength(2);
    await emulator
      .stream("gameEvents")
      .send([{ value: { player_id: "p1", mode: "ranked", occurred_at: at.toISOString() } }]);
    const basin = createBasin({ tables: [two], versions, sql: emulator.sql });
    const rows = await basin.db
      .selectFrom("gameEvents")
      .select(["playerId", "mode"])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .orderBy("mode")
      .execute();
    expect(rows).toEqual([
      { playerId: "p1", mode: "ranked" },
      { playerId: "p1", mode: null },
    ]);
  });

  it("answers a version with no rows yet as Basin's table not found, which the client reads as an empty table", async () => {
    const emulator = await start({ path: root, now: clock });
    const versions = await emulator.sync([pageViews, gameEvents]);
    const views = versions.tables.pageViews?.versions[0]?.tableName as string;
    const games = versions.tables.gameEvents?.versions[0]?.tableName as string;
    const raw = createSqlClient(emulator.sql);
    const refused = await raw.query(`select * from "analytics"."${games}"`).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(BasinError);
    expect((refused as BasinError).code).toBe(40010);
    expect(missingTableOf(refused)).toBe(games);

    const sent: string[] = [];
    const basin = createBasin({
      tables: [pageViews, gameEvents],
      versions,
      sql: {
        query: (text, options) => {
          sent.push(text);
          return raw.query(text, options);
        },
      },
      ingest: { token: emulator.token },
      now: clock,
    });
    await basin.insert("pageViews", [row("/a")]);
    const bounded = basin.db
      .selectFrom("pageViews")
      .where("pageViews.tenantId", "=", "acme")
      .where("pageViews.occurredAt", ">=", from)
      .where("pageViews.occurredAt", "<", to);
    const joined = await bounded
      .innerJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId")
      .select(["pageViews.page", "gameEvents.score"])
      .execute();
    expect(joined).toEqual([]);
    expect(
      await basin.db
        .selectFrom("gameEvents")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .execute(),
    ).toEqual([{ n: 0 }]);
    const played = await bounded
      .select("page")
      .where((eb) =>
        eb.not(
          eb.exists(
            eb.selectFrom("gameEvents").select("playerId").whereRef("gameEvents.playerId", "=", "pageViews.sessionId"),
          ),
        ),
      )
      .execute();
    expect(played).toEqual([{ page: "/a" }]);
    expect(sent.filter((text) => text.includes(games))).toHaveLength(1);
    expect(sent.every((text) => text.includes(views) || text.includes(games))).toBe(true);
  });

  it("runs NOT IN (subquery) against a required column, which the client and Basin both allow", async () => {
    const emulator = await start({ path: root, now: clock });
    const versions = await emulator.sync([pageViews]);
    const basin = createBasin({
      tables: [pageViews],
      versions,
      sql: emulator.sql,
      ingest: { token: emulator.token },
      now: clock,
    });
    await basin.insert("pageViews", [row("/a"), { ...row("/b"), sessionId: "s2" }]);
    const rows = await basin.db
      .selectFrom("pageViews")
      .select("page")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .where("sessionId", "not in", (eb) =>
        eb
          .selectFrom("pageViews as seen")
          .select("seen.sessionId")
          .where("seen.tenantId", "=", "acme")
          .where("seen.occurredAt", ">=", from)
          .where("seen.occurredAt", "<", to)
          .where("seen.page", "=", "/a"),
      )
      .execute();
    expect(rows).toEqual([{ page: "/b" }]);
  });

  it("gives a stream binding that writes to a table's newest version, and refuses a table it does not know", async () => {
    const emulator = await start({ path: root, now: clock });
    await emulator.sync([pageViews]);
    const basin = createBasin({
      tables: [pageViews],
      versions: emulator.versions,
      sql: emulator.sql,
      ingest: { bindings: { pageViews: emulator.stream("pageViews") } },
    });
    expect((await basin.insert("pageViews", [row("/a")])).committed).toBe(1);
    expect(() => emulator.stream("nothing")).toThrow(BasinError);
  });

  describe("a binding made before a schema-change sync", () => {
    const Event = z
      .object({
        tenantId: z.string().describe("The tenant."),
        eventId: z.string().describe("The event."),
        value: z.number().describe("The value."),
        occurredAt: z.date().describe("When it happened."),
      })
      .describe("One event.");
    const Noted = Event.extend({ note: z.string().nullable().describe("A note.") }).describe("One event.");
    const events = (schema: typeof Event | typeof Noted, stream?: "fixed") =>
      defineTable({
        name: "events",
        namespace: "analytics",
        schema,
        timeField: "occurredAt",
        tenantField: "tenantId",
        dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
        ...(stream === undefined ? {} : { stream }),
      });
    const event = (eventId: string, value: number) => ({
      tenantId: "t1",
      eventId,
      value,
      occurredAt: new Date("2026-12-01T10:00:00.000Z"),
    });
    const physical = (emulator: BasinEmulator, table: string) =>
      emulator
        .kysely<Record<string, { event_id: string | null }>>()
        .selectFrom(`analytics.${table}`)
        .select("event_id")
        .where("event_id", "is not", null)
        .orderBy("event_id")
        .execute();

    it("writes the newest version on a stable stream, the new field stored", async () => {
      const emulator = await start({ path: root, now: clock });
      const v1 = events(Event);
      const v2 = events(Noted);
      await emulator.sync([v1]);
      const binding = emulator.stream("events");
      const before = createBasin({
        tables: [v1],
        versions: emulator.versions,
        sql: emulator.sql,
        ingest: { bindings: { events: binding } },
        now: clock,
      });
      await before.insert("events", [event("old", 1)]);
      const m2 = await emulator.sync([v2]);
      const b = createBasin({
        tables: [v2],
        versions: m2,
        sql: emulator.sql,
        ingest: { bindings: { events: binding } },
        now: clock,
      });
      await b.insert("events", [{ ...event("new", 2), note: "hello" }]);

      const rows = await b.db
        .selectFrom("eventsDeduped")
        .select(["eventId", "note"])
        .where("tenantId", "=", "t1")
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .orderBy("eventId")
        .execute();
      expect(rows).toEqual([
        { eventId: "new", note: "hello" },
        { eventId: "old", note: null },
      ]);
      const [older, newer] = m2.tables.events?.versions ?? [];
      expect(await physical(emulator, older?.tableName as string)).toEqual([{ event_id: "old" }]);
      expect(await physical(emulator, newer?.tableName as string)).toEqual([{ event_id: "new" }]);
    });

    it("stays on the version it was made for on a fixed stream, as a Worker's binding to that stream does", async () => {
      const emulator = await start({ path: root, now: clock });
      const v1 = events(Event, "fixed");
      const v2 = events(Noted, "fixed");
      const first = await emulator.sync([v1]);
      const binding = emulator.stream("events");
      await binding.send([{ tenant_id: "t1", event_id: "old", value: 1, occurred_at: "2026-12-01T10:00:00.000Z" }]);
      const second = await emulator.sync([v2]);
      const [older, newer] = second.tables.events?.versions ?? [];
      expect(newer?.streamId).not.toBe(first.tables.events?.versions[0]?.streamId);
      await binding.send([{ tenant_id: "t1", event_id: "pinned", value: 2, occurred_at: "2026-12-01T10:00:00.000Z" }]);
      const b = createBasin({
        tables: [v2],
        versions: second,
        sql: emulator.sql,
        ingest: { bindings: { events: emulator.stream("events") } },
        now: clock,
      });
      await b.insert("events", [{ ...event("moved", 3), note: "hello" }]);

      expect(await physical(emulator, older?.tableName as string)).toEqual([
        { event_id: "old" },
        { event_id: "pinned" },
      ]);
      expect(await physical(emulator, newer?.tableName as string)).toEqual([{ event_id: "moved" }]);
    });

    it("stays on the last version it followed once a sync to a fixed stream retires the stable stream", async () => {
      const emulator = await start({ path: root, now: clock });
      const Tagged = Noted.extend({ tag: z.string().nullable().describe("A tag.") }).describe("One event.");
      const wire = (eventId: string) => ({
        value: { tenant_id: "t1", event_id: eventId, value: 1, occurred_at: "2026-12-01T10:00:00.000Z" },
      });
      await emulator.sync([events(Event)]);
      const binding = emulator.stream("events");
      const silent = emulator.stream("events");
      await binding.send([wire("one")]);
      await emulator.sync([events(Noted)]);
      await binding.send([wire("two")]);
      const third = await emulator.sync([
        defineTable({
          name: "events",
          namespace: "analytics",
          schema: Tagged,
          timeField: "occurredAt",
          tenantField: "tenantId",
          dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
          stream: "fixed",
        }),
      ]);
      const [first, second] = third.tables.events?.versions ?? [];
      expect(second?.streamId).toBeNull();
      await binding.send([wire("three")]);
      await silent.send([wire("four")]);

      expect(await physical(emulator, first?.tableName as string)).toEqual([{ event_id: "one" }]);
      expect(await physical(emulator, second?.tableName as string)).toEqual([
        { event_id: "four" },
        { event_id: "three" },
        { event_id: "two" },
      ]);
    });
  });

  it("follows the stable-stream model: one stream for life, { value } on the wire, a bare row dropped, marker rows never read", async () => {
    const emulator = await start({ path: root, now: clock });
    const first = await emulator.sync([pageViews]);
    const stream = first.tables.pageViews?.versions[0];
    expect(stream?.stream).toBe("stable");
    const basin = createBasin({
      tables: [pageViews],
      versions: first,
      sql: emulator.sql,
      ingest: { token: emulator.token },
    });
    await basin.insert("pageViews", [row("/a")]);
    const raw = async (records: unknown[]) =>
      fetch(stream?.endpoint as string, {
        method: "POST",
        headers: { authorization: `Bearer ${emulator.token}`, "content-type": "application/json" },
        body: JSON.stringify(records),
      });
    expect(
      (
        await raw([
          {
            tenant_id: "acme",
            session_id: "s2",
            page: "/bare",
            page_type: "x",
            occurred_at: "2026-12-01T10:00:00.000Z",
          },
        ])
      ).status,
    ).toBe(200);
    expect((await raw([{ value: { __basin_marker: "m-1" } }])).status).toBe(200);

    const Wider = pageViews.schema.extend({ campaign: z.string().nullable().describe("The campaign.") });
    const wider = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: Wider,
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    const second = await emulator.sync([wider]);
    const [older, newer] = second.tables.pageViews?.versions ?? [];
    expect(newer?.streamId).toBe(stream?.streamId);
    expect(newer?.endpoint).toBe(stream?.endpoint);
    expect(older?.pipelineId).toBeNull();
    const after = createBasin({
      tables: [wider],
      versions: second,
      sql: emulator.sql,
      ingest: { token: emulator.token },
    });
    await after.insert("pageViews", [{ ...row("/b"), campaign: "launch" }]);

    const rows = await after.db
      .selectFrom("pageViews")
      .selectAll()
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .orderBy("page")
      .execute();
    expect(rows.map((found) => [found.page, found.campaign])).toEqual([
      ["/a", null],
      ["/b", "launch"],
    ]);
    expect(rows.every((found) => !Object.keys(found).some((key) => key.toLowerCase().includes("marker")))).toBe(true);
    const table = older?.tableName as string;
    const physical = await emulator
      .kysely<Record<string, { page: string | null; __basin_marker: string | null }>>()
      .selectFrom(`analytics.${table}`)
      .select(["page", "__basin_marker"])
      .orderBy("page")
      .execute();
    expect(physical).toEqual([
      { page: "/a", __basin_marker: null },
      { page: null, __basin_marker: "m-1" },
    ]);
  });

  it("gives the local Kysely leg over the same tables", async () => {
    const emulator = await start({ path: root, now: clock });
    await writeAndRead(emulator);
    const table = emulator.versions.tables.pageViews?.versions[0]?.tableName as string;
    const db = emulator.kysely<Record<string, { page: string }>>();
    const rows = await db.selectFrom(`analytics.${table}`).select("page").orderBy("page").execute();
    expect(rows.map((found) => found.page)).toEqual(["/a", "/a", "/b"]);
  });

  it("listens on loopback only, and gives connection details a vitest globalSetup can hand to a Worker", async () => {
    const emulator = await start({ path: root, accountId: "acct", bucket: "events", token: "t0k3n" });
    expect(emulator.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(emulator.sql).toEqual({ accountId: "acct", bucket: "events", token: "t0k3n", endpoint: emulator.origin });
    expect(JSON.parse(JSON.stringify(emulator.sql))).toEqual(emulator.sql);
  });

  it("makes a token of its own when given none", async () => {
    const emulator = await start({ path: root, now: clock });
    expect(emulator.token).toMatch(/^[0-9a-f]{32,}$/);
  });

  it("refuses a bucket name R2 would refuse", async () => {
    await expect(startBasinEmulator({ path: root, bucket: "No/Way" })).rejects.toThrow(BasinError);
  });
});
