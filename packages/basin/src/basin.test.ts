// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { sql } from "kysely";
import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { createBasin } from "./basin";
import type { QueryEvent } from "./read/driver";
import { defineTable } from "./table/define";
import { conversions, gameEvents, interactions, manifest, pageViews, sessions, version } from "./testing/exampleTables";
import { fakeFetch } from "./testing/fakeFetch";
import { ACCOUNT, BUCKET, querySuccess, sqlFailures } from "./testing/probe";
import { sqliteBasin } from "./testing/sqlite";
import type { VersionManifest } from "./versions/manifest";

const never = (): never => {
  throw new Error("Not run.");
};

const URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-02T00:00:00.000Z");

function rows(result: Record<string, unknown>[], schema: readonly unknown[] = querySuccess.result.schema) {
  return { ...querySuccess, result: { ...querySuccess.result, schema, rows: result } };
}

function basin(fake: ReturnType<typeof fakeFetch>, extra: { cache?: Parameters<typeof createBasin>[0]["sql"] } = {}) {
  return createBasin({
    tables: [pageViews, interactions, gameEvents],
    versions: manifest,
    sql: extra.cache ?? {
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "read-token",
      fetch: fake.fetch,
      sleep: async () => {},
    },
    ingest: { token: "send-token", fetch: fake.fetch },
  });
}

describe("createBasin", () => {
  it("types each table and variant, camelCase, with ingestTs", () => {
    const db = basin(fakeFetch()).db;
    const query = db.selectFrom("clickInteractions").select(["element", "ingestTs"]);
    expectTypeOf<Awaited<ReturnType<typeof query.execute>>[number]>().toEqualTypeOf<{
      element: string;
      ingestTs: Date;
    }>();
    const base = db.selectFrom("interactions").select(["element", "file"]);
    expectTypeOf<Awaited<ReturnType<typeof base.execute>>[number]>().toEqualTypeOf<{
      element: string | null;
      file: string | null;
    }>();
  });

  it("types a deduped twin beside a table with a dedupe key, and none beside one without", () => {
    const db = createBasin({
      tables: [conversions, sessions],
      versions: manifest,
      sql: { query: async () => never() },
    }).db;
    const twin = db.selectFrom("conversionsDeduped").select(["eventId", "revenue"]);
    expectTypeOf<Awaited<ReturnType<typeof twin.execute>>[number]>().toEqualTypeOf<{
      eventId: string;
      revenue: number | null;
    }>();
    // @ts-expect-error a latest-wins table has no deduped twin
    db.selectFrom("sessionsDeduped");
  });

  it("reads select * over a stable-stream version as the row, its ingest time as ingestTs and no marker", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: rows(
          [{ player_id: "p1", __ingest_ts: "2026-11-01T01:00:00.000000Z" }],
          [
            { name: "player_id", descriptor: { type: { name: "string" }, nullable: false } },
            {
              name: "__ingest_ts",
              descriptor: { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: false },
            },
          ],
        ),
      },
    });
    const stable = createBasin({
      tables: [gameEvents],
      versions: {
        format: 1,
        tables: {
          gameEvents: {
            namespace: "analytics",
            versions: [{ ...version("game_events__9c2d9999", gameEvents.fields), stream: "stable", cutoverAt: null }],
          },
        },
      },
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch, sleep: async () => {} },
    });
    const found = await stable.db.selectFrom("gameEvents").selectAll().execute();
    expect(found).toEqual([{ playerId: "p1", ingestTs: new Date("2026-11-01T01:00:00.000Z") }]);
    expect((fake.requests[0]?.body as { query: string } | undefined)?.query).toContain(`"__basin_marker" is NULL`);
  });

  it("runs a query with values inlined and no parameters, returning camelCase rows with dates", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: rows(
          [{ player_id: "p1", ingest_ts: "2026-11-01T01:00:00.000000Z" }],
          [
            { name: "player_id", descriptor: { type: { name: "string" }, nullable: false } },
            {
              name: "ingest_ts",
              descriptor: { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: false },
            },
          ],
        ),
      },
    });
    const result = await basin(fake).execute(
      basin(fake).db.selectFrom("gameEvents").select(["playerId", "ingestTs"]).where("playerId", "=", "it's").limit(5),
    );
    expect(result.rows).toEqual([{ playerId: "p1", ingestTs: new Date("2026-11-01T01:00:00.000Z") }]);
    expect(result.bytesScanned).toBe(14243);
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    const body = fake.requests[0]?.body as { query: string };
    expect(Object.keys(body)).toEqual(["warehouse", "query"]);
    expect(body.query).toContain(`"player_id" = 'it''s'`);
    expect(body.query).not.toMatch(/\$\d/);
  });

  it("decodes every value to its Zod type: dates inside lists and structs, struct keys camelCase, json parsed and left as written", async () => {
    const visits = defineTable({
      name: "visits",
      namespace: "analytics",
      timeField: "occurredAt",
      stream: "fixed",
      schema: z
        .object({
          id: z.string().describe("The visit."),
          seenAt: z.array(z.date()).describe("Each time it was seen."),
          meta: z.json().describe("Whatever the client sent."),
          firstHit: z
            .object({ hitAt: z.date().describe("When."), pagePath: z.string().describe("Where.") })
            .describe("The first hit."),
          occurredAt: z.date().describe("When it began."),
        })
        .describe("One visit."),
    });
    const descriptor = (name: string) => ({ type: { name }, nullable: false });
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: rows(
          [
            {
              seen_at: ["2026-01-01T00:00:00.000000Z"],
              meta: '{"utm_source":"mail","n":1}',
              first_hit: { hit_at: "2026-01-02T00:00:00.000000Z", page_path: "/a" },
            },
          ],
          [
            { name: "seen_at", descriptor: descriptor("list") },
            { name: "meta", descriptor: descriptor("string") },
            { name: "first_hit", descriptor: descriptor("struct") },
          ],
        ),
      },
    });
    const db = createBasin({
      tables: [visits],
      versions: {
        format: 1,
        tables: { visits: { namespace: "analytics", versions: [version("visits__11111111", visits.fields)] } },
      },
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch },
    }).db;
    const decoded = {
      seenAt: [new Date("2026-01-01T00:00:00.000Z")],
      meta: { utm_source: "mail", n: 1 },
      firstHit: { hitAt: new Date("2026-01-02T00:00:00.000Z"), pagePath: "/a" },
    };
    const [row] = await db.selectFrom("visits").select(["seenAt", "meta", "firstHit"]).execute();
    expect(row).toEqual(decoded);
    const [nested] = await db
      .selectFrom(db.selectFrom("visits").select(["seenAt", "meta", "firstHit"]).as("v"))
      .select(["seenAt", "meta", "firstHit"])
      .execute();
    expect(nested).toEqual(decoded);
  });

  it("decodes a struct by the column it was selected from, under an alias and when two tables give its name different types", async () => {
    const visits = defineTable({
      name: "visits",
      namespace: "analytics",
      timeField: "occurredAt",
      schema: z
        .object({
          id: z.string().describe("The visit."),
          ctx: z
            .object({ userAgent: z.string().describe("The browser."), seenAt: z.date().describe("When.") })
            .describe("Where the visit came from."),
          occurredAt: z.date().describe("When it began."),
        })
        .describe("One visit."),
    });
    const clicks = defineTable({
      name: "clicks",
      namespace: "analytics",
      timeField: "occurredAt",
      schema: z
        .object({
          id: z.string().describe("The click."),
          ctx: z.object({ pageTitle: z.string().describe("The page.") }).describe("Where the click landed."),
          occurredAt: z.date().describe("When it happened."),
        })
        .describe("One click."),
    });
    const descriptor = (name: string) => ({ type: { name }, nullable: false });
    const ctx = { user_agent: "x", seen_at: "2026-01-02T00:00:00.000000Z" };
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: rows(
          [{ ctx, c2: ctx, raw: { page_title: "t" } }],
          [
            { name: "ctx", descriptor: descriptor("struct") },
            { name: "c2", descriptor: descriptor("struct") },
            { name: "raw", descriptor: descriptor("struct") },
          ],
        ),
      },
    });
    const db = createBasin({
      tables: [visits, clicks],
      versions: {
        format: 1,
        tables: {
          visits: { namespace: "analytics", versions: [version("visits__11111111", visits.fields)] },
          clicks: { namespace: "analytics", versions: [version("clicks__11111111", clicks.fields)] },
        },
      },
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch },
    }).db;
    const [row] = await db
      .selectFrom("visits as v")
      .select(["ctx", "v.ctx as c2", sql<{ pageTitle: string }>`named_struct('page_title', 't')`.as("raw")])
      .execute();
    const decoded = { userAgent: "x", seenAt: new Date("2026-01-02T00:00:00.000Z") };
    expect(row).toEqual({ ctx: decoded, c2: decoded, raw: { pageTitle: "t" } });
  });

  it("decodes a struct read from a subquery by its name, plain, qualified or aliased to itself", async () => {
    const visits = defineTable({
      name: "visits",
      namespace: "analytics",
      timeField: "occurredAt",
      schema: z
        .object({
          id: z.string().describe("The visit."),
          ctx: z
            .object({ userAgent: z.string().describe("The browser."), seenAt: z.date().describe("When.") })
            .describe("Where the visit came from."),
          occurredAt: z.date().describe("When it began."),
        })
        .describe("One visit."),
    });
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: rows(
          [{ ctx: { user_agent: "x", seen_at: "2026-01-02T00:00:00.000000Z" } }],
          [{ name: "ctx", descriptor: { type: { name: "struct" }, nullable: false } }],
        ),
      },
    });
    const db = createBasin({
      tables: [visits],
      versions: {
        format: 1,
        tables: { visits: { namespace: "analytics", versions: [version("visits__11111111", visits.fields)] } },
      },
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch },
    }).db;
    const inner = db.selectFrom("visits").select("ctx").where("occurredAt", ">", new Date(0)).as("s");
    const decoded = { userAgent: "x", seenAt: new Date("2026-01-02T00:00:00.000Z") };
    for (const query of [
      db.selectFrom(inner).select("ctx"),
      db.selectFrom(inner).select("s.ctx"),
      db.selectFrom(inner).select("ctx as ctx"),
      db.selectFrom(inner).select("s.ctx as ctx"),
    ]) {
      expect(await query.execute()).toEqual([{ ctx: decoded }]);
    }
  });

  it("never decodes a subquery column renamed to another column's name by that column's type", async () => {
    const visits = defineTable({
      name: "visits",
      namespace: "analytics",
      timeField: "occurredAt",
      schema: z
        .object({
          id: z.string().describe("The visit."),
          ctx: z
            .object({ userAgent: z.string().describe("The browser."), seenAt: z.date().describe("When.") })
            .describe("Where the visit came from."),
          meta: z
            .object({ pageTitle: z.string().describe("The page."), loadedAt: z.date().describe("When.") })
            .describe("What was loaded."),
          occurredAt: z.date().describe("When it began."),
        })
        .describe("One visit."),
    });
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: rows(
          [{ ctx: { page_title: "t", loaded_at: "2026-01-02T00:00:00.000000Z" } }],
          [{ name: "ctx", descriptor: { type: { name: "struct" }, nullable: false } }],
        ),
      },
    });
    const db = createBasin({
      tables: [visits],
      versions: {
        format: 1,
        tables: { visits: { namespace: "analytics", versions: [version("visits__11111111", visits.fields)] } },
      },
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch },
    }).db;
    const inner = db.selectFrom("visits").select("meta").where("occurredAt", ">", new Date(0)).as("s");
    for (const query of [db.selectFrom(inner).select("s.meta as ctx"), db.selectFrom(inner).select("meta as ctx")]) {
      expect(await query.execute()).toEqual([{ ctx: { pageTitle: "t", loadedAt: "2026-01-02T00:00:00.000000Z" } }]);
    }
  });

  it("reports each query's cost to onQuery: its SQL, bytes scanned, duration, request id, and whether it was cached", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: rows([]) } });
    const events: QueryEvent[] = [];
    const db = createBasin({
      tables: [gameEvents],
      versions: manifest,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch },
      onQuery: (event) => events.push(event),
    }).db;
    await db.selectFrom("gameEvents").select("playerId").execute();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      sql: (fake.requests[0]?.body as { query: string } | undefined)?.query,
      requestId: querySuccess.result.request_id,
      bytesScanned: 14243,
      cached: false,
    });
    expect(events[0]).not.toHaveProperty("answeredLocally");
    expect(events[0]?.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("refuses, before sending, a query on a guarded table with no tenant filter or time bound", async () => {
    const fake = fakeFetch();
    const db = basin(fake).db;
    await expect(
      db.selectFrom("pageViews").select("page").where("occurredAt", ">=", from).where("occurredAt", "<", to).execute(),
    ).rejects.toBeInstanceOf(BasinSqlError);
    await expect(
      db.selectFrom("clickInteractions").select("element").where("tenantId", "=", "acme").execute(),
    ).rejects.toMatchObject({
      missing: ["lower time bound", "upper time bound"],
    });
    expect(fake.requests).toEqual([]);
  });

  it("refuses SQL Basin does not run, before sending", async () => {
    const fake = fakeFetch();
    await expect(basin(fake).db.selectFrom("gameEvents").select("playerId").fetch(5).execute()).rejects.toBeInstanceOf(
      BasinSqlError,
    );
    expect(fake.requests).toEqual([]);
  });

  it("runs the query again without a version whose table Basin reports missing", async () => {
    let call = 0;
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: () => {
        call += 1;
        return call === 1
          ? {
              status: 404,
              json: {
                ...sqlFailures.tableMissing.body,
                errors: [{ code: 40010, message: 'iceberg table not found "analytics.game_events__9c2d9999"' }],
              },
            }
          : { json: rows([]) };
      },
    });
    const b = basin(fake);
    await b.db.selectFrom("gameEvents").select("playerId").execute();
    const second = (fake.requests[1]?.body as { query: string } | undefined)?.query;
    expect((fake.requests[0]?.body as { query: string } | undefined)?.query).toContain("union all");
    expect(second).toBe(
      `select "player_id" from (select cast(null as string) as "mode", "game_events"."occurred_at", "game_events"."player_id", "game_events"."score", "game_events"."__ingest_ts" from "analytics"."game_events__a3f1aaaa" as "game_events") as "game_events"`,
    );
    await b.db.selectFrom("gameEvents").select("playerId").execute();
    expect((fake.requests[2]?.body as { query: string } | undefined)?.query).toBe(second);
  });

  it("reads a latest-wins table through its projection when one older version is all that exists yet", async () => {
    const Before = z
      .object({ itemId: z.string().describe("The item."), at: z.date().describe("When it was written.") })
      .describe("An item.");
    const After = Before.extend({ rev: z.int().describe("Its revision.") }).describe("An item.");
    const before = defineTable({ name: "items", namespace: "catalog", schema: Before, timeField: "at" });
    const items = defineTable({
      name: "items",
      namespace: "catalog",
      schema: After,
      timeField: "at",
      latestWins: { key: "itemId", orderBy: "rev", fixedPerKey: "at" },
    });
    const older = version("items__00000001", before.fields, false);
    const versions = {
      format: 1 as const,
      tables: { items: { namespace: "catalog", versions: [older, version("items__00000002", items.fields)] } },
    };
    const engine = sqliteBasin(
      { format: 1, tables: { items: { namespace: "catalog", versions: [older] } } },
      () => new DatabaseSync(":memory:"),
    );
    engine.land("items__00000001", [{ item_id: "i1", at: from, __ingest_ts: from }]);
    const b = createBasin({ tables: [items], versions, sql: engine.client });
    const read = () => b.db.selectFrom("items").select(["itemId", "rev"]).execute();
    expect(await read()).toEqual([{ itemId: "i1", rev: null }]);
    expect(await read()).toEqual([{ itemId: "i1", rev: null }]);
    expect(engine.queries.at(-1)).not.toContain("items__00000002");
  });

  it("keeps one tenant's row when another tenant ingests a later row under the same dedupe key", async () => {
    const engine = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    const b = createBasin({ tables: [conversions], versions: manifest, sql: engine.client });
    const row = { event_id: "e1", session_id: "s1", goal: "signup", revenue: null, occurred_at: from };
    engine.land("conversions__c0de0002", [
      { ...row, tenant_id: "acme", __ingest_ts: new Date("2026-11-01T00:00:01.000Z") },
      { ...row, tenant_id: "globex", __ingest_ts: new Date("2026-11-01T00:00:02.000Z") },
    ]);
    const signups = (tenant: string) =>
      b.db
        .selectFrom("conversionsDeduped")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("tenantId", "=", tenant)
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .execute();
    expect(await signups("acme")).toEqual([{ n: 1 }]);
    expect(await signups("globex")).toEqual([{ n: 1 }]);
  });

  it("does not hide a missing table that is not a version", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { status: 404, json: sqlFailures.tableMissing.body } });
    await expect(basin(fake).db.selectFrom("gameEvents").select("playerId").execute()).rejects.toMatchObject({
      kind: "not_found",
    });
    expect(fake.requests).toHaveLength(1);
  });

  it("retries 80001 through the typed surface", async () => {
    let call = 0;
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: () => {
        call += 1;
        return call === 1 ? { status: 502, json: sqlFailures.edge.body } : { json: rows([]) };
      },
    });
    await basin(fake).db.selectFrom("gameEvents").select("playerId").execute();
    expect(fake.requests).toHaveLength(2);
  });

  it("inserts into the newest version through HTTP ingest", async () => {
    const endpoint = manifest.tables.gameEvents?.versions.at(-1)?.endpoint as string;
    const fake = fakeFetch({
      method: "POST",
      url: endpoint,
      reply: { json: { success: true, result: { committed: 1 } } },
    });
    const result = await basin(fake).insert("gameEvents", [
      { playerId: "p1", score: 3, mode: "ranked", occurredAt: new Date() },
    ]);
    expect(result.committed).toBe(1);
    expect(fake.requests[0]?.url).toBe(endpoint);
  });
});

describe("latest wins and dedupe, run on a SQL engine", () => {
  const at = (time: string) => new Date(`2026-11-01T${time}:00.000Z`);
  const OLD = "sessions__5e550001";
  const NEW = "sessions__5e550002";

  function engine() {
    const stand = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    const db = createBasin({ tables: [sessions, conversions], versions: manifest, sql: stand.client });
    return { ...stand, db: db.db };
  }

  /** One copy of a session aggregate, closed at `closed` and ingested a minute later. */
  const copy = (sessionId: string, closed: string, pageViews: number, extra: Record<string, unknown> = {}) => ({
    tenant_id: "acme",
    session_id: sessionId,
    started_at: at("10:00"),
    closed_at: at(closed),
    page_views: pageViews,
    __ingest_ts: new Date(at(closed).getTime() + 60_000),
    ...extra,
  });

  const read = (stand: ReturnType<typeof engine>) =>
    stand.db
      .selectFrom("sessions")
      .select(["sessionId", "pageViews", "exitPage"])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .orderBy("sessionId")
      .execute();

  it("three writes of one key, then a read, returns the newest row", async () => {
    const stand = engine();
    stand.land(NEW, [copy("s1", "10:10", 1), copy("s1", "10:20", 2), copy("s1", "10:30", 3)]);
    expect(await read(stand)).toEqual([{ sessionId: "s1", pageViews: 3, exitPage: null }]);
  });

  it("a late re-close replaces the earlier row in reads", async () => {
    const stand = engine();
    stand.land(NEW, [copy("s1", "10:30", 3, { exit_page: "/pricing" })]);
    expect(await read(stand)).toEqual([{ sessionId: "s1", pageViews: 3, exitPage: "/pricing" }]);
    stand.land(NEW, [copy("s1", "11:45", 4, { exit_page: "/thanks" })]);
    expect(await read(stand)).toEqual([{ sessionId: "s1", pageViews: 4, exitPage: "/thanks" }]);
  });

  it("an aggregate over a latest-wins table counts each key once", async () => {
    const stand = engine();
    stand.land(NEW, [
      copy("s1", "10:10", 1),
      copy("s1", "10:20", 2),
      copy("s2", "10:15", 5),
      copy("s2", "11:30", 6),
      copy("s3", "10:05", 1),
    ]);
    const [totals] = await stand.db
      .selectFrom("sessions")
      .select([(eb) => eb.fn.countAll<number>().as("visits"), (eb) => eb.fn.sum<number>("pageViews").as("views")])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .execute();
    expect(totals).toEqual({ visits: 3, views: 9 });
  });

  it("counts the same event inserted twice, as a simulated retry, once when the dedupe read is on", async () => {
    const stand = engine();
    const event = {
      event_id: "e1",
      tenant_id: "acme",
      session_id: "s1",
      goal: "signup",
      revenue: null,
      occurred_at: at("10:00"),
    };
    stand.land("conversions__c0de0002", [
      { ...event, __ingest_ts: at("10:01") },
      { ...event, __ingest_ts: at("10:03") },
    ]);
    const every = await stand.db
      .selectFrom("conversions")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .executeTakeFirstOrThrow();
    const once = await stand.db
      .selectFrom("conversionsDeduped")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .executeTakeFirstOrThrow();
    expect([every, once]).toEqual([{ n: 2 }, { n: 1 }]);
  });

  it("counts a key with an older copy in v1 and a newer one in v2 once, reading the newer, in the latest-wins read", async () => {
    const stand = engine();
    stand.land(OLD, [copy("s1", "10:30", 2)]);
    stand.land(NEW, [copy("s1", "11:00", 5, { exit_page: "/thanks" })]);
    expect(await read(stand)).toEqual([{ sessionId: "s1", pageViews: 5, exitPage: "/thanks" }]);
    expect(stand.queries.at(-1)?.split("qualify ").length).toBe(2);
  });

  it("counts an event with a copy in v1 and its retry in v2 once, reading the newer, in the dedupe read", async () => {
    const stand = engine();
    const event = { event_id: "e1", tenant_id: "acme", session_id: "s1", goal: "purchase", occurred_at: at("10:00") };
    stand.land("conversions__c0de0001", [{ ...event, __ingest_ts: at("10:01") }]);
    stand.land("conversions__c0de0002", [{ ...event, revenue: 9.5, __ingest_ts: at("10:04") }]);
    const found = await stand.db
      .selectFrom("conversionsDeduped")
      .select(["eventId", "revenue"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .execute();
    expect(found).toEqual([{ eventId: "e1", revenue: 9.5 }]);
    expect(stand.queries.at(-1)?.split("qualify ").length).toBe(2);
  });

  it("returns nothing for a key when a filter matches only its older copy, in either version", async () => {
    const stand = engine();
    stand.land(OLD, [copy("s1", "10:30", 2)]);
    stand.land(NEW, [copy("s1", "11:00", 5), copy("s2", "10:10", 2), copy("s2", "10:40", 7)]);
    const twoViews = await stand.db
      .selectFrom("sessions")
      .select("sessionId")
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .where("pageViews", "=", 2)
      .execute();
    expect(twoViews).toEqual([]);
    const conversions = await stand.db
      .selectFrom("conversionsDeduped")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .where("revenue", "is", null)
      .execute();
    expect(conversions).toEqual([]);
  });

  it("keeps every copy of a key whose fixed time sits at the window's edge, ingested up to twice maxLateness past it, so the newest still wins", async () => {
    const stand = engine();
    const edge = { started_at: new Date("2026-11-01T23:50:00.000Z") };
    stand.land(NEW, [
      copy("late", "23:55", 1, { ...edge, __ingest_ts: new Date("2026-11-01T23:56:00.000Z") }),
      copy("late", "23:59", 4, { ...edge, __ingest_ts: new Date("2026-11-02T03:00:00.000Z") }),
    ]);
    expect(await read(stand)).toEqual([{ sessionId: "late", pageViews: 4, exitPage: null }]);
  });
});

describe("system jobs", () => {
  const at = (time: string) => new Date(`2026-11-01T${time}:00.000Z`);
  const view = (tenant: string, page: string, time: string) => ({
    tenant_id: tenant,
    session_id: `${tenant}-s`,
    page,
    page_type: "doc",
    referrer_host: null,
    utm_source: null,
    occurred_at: at(time),
    __ingest_ts: at(time),
  });

  function engine(events: QueryEvent[] = []) {
    const stand = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    const b = createBasin({
      tables: [pageViews, sessions, conversions],
      versions: manifest,
      sql: stand.client,
      systemJobs: { "session-closure": { tenants: "all" }, "site-export": { tenants: "listed", maxTenants: 2 } },
      onQuery: (event) => events.push(event),
    });
    return { ...stand, basin: b, db: b.db };
  }

  const views = (db: ReturnType<typeof engine>["db"]) =>
    db
      .selectFrom("pageViews")
      .select(["tenantId", "page"])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .orderBy("tenantId");

  it("reads every tenant in one time-bounded query under an all job, and reports the job to onQuery", async () => {
    const events: QueryEvent[] = [];
    const stand = engine(events);
    stand.land("page_views__11111111", [view("acme", "/", "10:00"), view("globex", "/pricing", "11:00")]);
    const rows = await views(stand.db).$systemJob("session-closure").execute();
    expect(rows).toEqual([
      { tenantId: "acme", page: "/" },
      { tenantId: "globex", page: "/pricing" },
    ]);
    expect(stand.queries).toHaveLength(1);
    expect(stand.queries[0]).not.toContain(`"tenant_id" =`);
    await views(stand.db).where("tenantId", "=", "acme").execute();
    expect(events.map((event) => event.systemJob)).toEqual(["session-closure", undefined]);
    expect(events[1]).not.toHaveProperty("systemJob");
  });

  it("reads a listed job's tenants, and refuses an empty list, a list over its cap and no tenant filter", async () => {
    const stand = engine();
    stand.land("page_views__11111111", [
      view("acme", "/", "10:00"),
      view("globex", "/pricing", "11:00"),
      view("initech", "/docs", "12:00"),
    ]);
    const job = () => views(stand.db).$systemJob("site-export");
    expect(await job().where("tenantId", "in", ["acme", "initech"]).execute()).toEqual([
      { tenantId: "acme", page: "/" },
      { tenantId: "initech", page: "/docs" },
    ]);
    for (const query of [
      job().where("tenantId", "in", []),
      job().where("tenantId", "in", ["acme", "globex", "initech"]),
      job(),
    ]) {
      await expect(query.execute()).rejects.toMatchObject({ missing: ["tenant"] });
    }
    expect(stand.queries).toHaveLength(1);
  });

  it("refuses a system-job read without both time bounds, before sending", async () => {
    const stand = engine();
    await expect(
      stand.db
        .selectFrom("pageViews")
        .select("page")
        .where("occurredAt", ">=", from)
        .$systemJob("session-closure")
        .execute(),
    ).rejects.toMatchObject({ missing: ["upper time bound"] });
    await expect(
      stand.db.selectFrom("pageViews").select("page").$systemJob("session-closure").execute(),
    ).rejects.toMatchObject({ missing: ["lower time bound", "upper time bound"] });
    expect(stand.queries).toEqual([]);
  });

  it("emits the derived ingest bound in every version branch of a system-job read", () => {
    const twoVersions = {
      ...manifest,
      tables: {
        ...manifest.tables,
        pageViews: {
          namespace: "analytics",
          versions: [
            version(
              "page_views__11111111",
              pageViews.fields.filter((field) => field.name !== "utm_source"),
              false,
            ),
            version("page_views__22222222", pageViews.fields),
          ],
        },
      },
    };
    const db = createBasin({
      tables: [pageViews],
      versions: twoVersions,
      sql: { query: async () => never() },
      systemJobs: { "session-closure": { tenants: "all" } },
    }).db;
    const { sql: text } = db
      .selectFrom("pageViews")
      .select("page")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .$systemJob("session-closure")
      .compile();
    const branches = text.split(" union all ");
    expect(branches).toHaveLength(2);
    for (const branch of branches) {
      expect(branch).toContain(`"page_views"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`);
      expect(branch).toContain(`"page_views"."__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`);
    }
    expect(text).not.toContain(`"tenant_id" =`);
  });

  it("keeps the newest row per tenant and key in a latest-wins read across tenants, over both versions", async () => {
    const stand = engine();
    const copy = (tenant: string, closed: string, pageViews: number, extra: Record<string, unknown> = {}) => ({
      tenant_id: tenant,
      session_id: "s1",
      started_at: at("10:00"),
      closed_at: at(closed),
      page_views: pageViews,
      __ingest_ts: new Date(at(closed).getTime() + 60_000),
      ...extra,
    });
    stand.land("sessions__5e550001", [copy("acme", "10:10", 1), copy("globex", "11:50", 9)]);
    stand.land("sessions__5e550002", [
      copy("acme", "10:30", 3, { exit_page: "/pricing" }),
      copy("globex", "10:20", 2, { exit_page: "/old" }),
    ]);
    const rows = await stand.db
      .selectFrom("sessions")
      .select(["tenantId", "sessionId", "pageViews", "exitPage"])
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .orderBy("tenantId")
      .$systemJob("session-closure")
      .execute();
    expect(rows).toEqual([
      { tenantId: "acme", sessionId: "s1", pageViews: 3, exitPage: "/pricing" },
      { tenantId: "globex", sessionId: "s1", pageViews: 9, exitPage: null },
    ]);
    expect(stand.queries[0]).toContain(`partition by "sessions"."tenant_id", "sessions"."session_id"`);
  });

  it("keeps one row per tenant and event in a deduped read across tenants", async () => {
    const stand = engine();
    const row = { event_id: "e1", session_id: "s1", goal: "signup", occurred_at: from };
    stand.land("conversions__c0de0001", [
      { ...row, tenant_id: "acme", __ingest_ts: new Date("2026-11-01T00:00:01.000Z") },
      { ...row, tenant_id: "globex", __ingest_ts: new Date("2026-11-01T00:00:01.000Z") },
    ]);
    stand.land("conversions__c0de0002", [
      { ...row, tenant_id: "acme", revenue: 10, __ingest_ts: new Date("2026-11-01T00:00:02.000Z") },
      { ...row, tenant_id: "globex", revenue: 20, __ingest_ts: new Date("2026-11-01T00:00:03.000Z") },
    ]);
    const rows = await stand.db
      .selectFrom("conversionsDeduped")
      .select(["tenantId", "eventId", "revenue"])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .orderBy("tenantId")
      .$systemJob("session-closure")
      .execute();
    expect(rows).toEqual([
      { tenantId: "acme", eventId: "e1", revenue: 10 },
      { tenantId: "globex", eventId: "e1", revenue: 20 },
    ]);
  });

  it("refuses an ordinary query with an IN list or no tenant filter, naming .$systemJob()", async () => {
    const stand = engine();
    for (const query of [views(stand.db), views(stand.db).where("tenantId", "in", ["acme"])]) {
      const refusal = await query.execute().catch((error: unknown) => error);
      expect(refusal).toBeInstanceOf(BasinSqlError);
      expect((refusal as BasinSqlError).message).toContain(".$systemJob(name)");
    }
    expect(stand.queries).toEqual([]);
  });

  it("refuses an undeclared job, and every cross-tenant read on a Basin with no systemJobs", async () => {
    const stand = engine();
    await expect(views(stand.db).$systemJob("everything").execute()).rejects.toThrow(
      '"everything" is not a system job this Basin declares',
    );
    const none = createBasin({ tables: [pageViews], versions: manifest, sql: stand.client }).db;
    await expect(views(none).$systemJob("session-closure").execute()).rejects.toThrow("It declares none.");
    await expect(views(none).execute()).rejects.toBeInstanceOf(BasinSqlError);
    expect(stand.queries).toEqual([]);
  });

  it("refuses a malformed systemJobs declaration", () => {
    expect(() =>
      createBasin({
        tables: [pageViews],
        versions: manifest,
        sql: { query: async () => never() },
        systemJobs: { "session-closure": { tenants: "all", maxTenants: 10 } as never },
      }),
    ).toThrow(/systemJobs is refused/);
  });

  it("relaxes only the tables a job names, and holds every other table to tenantId = ?", async () => {
    const stand = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    const { db } = createBasin({
      tables: [pageViews, sessions],
      versions: manifest,
      sql: stand.client,
      systemJobs: { "daily-rollup": { tables: ["pageViews"], tenants: "all" } },
    });
    stand.land("page_views__11111111", [view("acme", "/", "10:00"), view("globex", "/pricing", "11:00")]);
    expect(await views(db).$systemJob("daily-rollup").execute()).toHaveLength(2);
    const sessionsRead = db
      .selectFrom("sessions")
      .select("sessionId")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .$systemJob("daily-rollup");
    const refusal = await sessionsRead.execute().catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(BasinSqlError);
    expect((refusal as BasinSqlError).missing).toEqual(["tenant"]);
    expect((refusal as BasinSqlError).message).toContain("system job daily-rollup does not cover sessions");
    expect(stand.queries).toHaveLength(1);
  });

  it("refuses a job naming a table this Basin does not hold", () => {
    expect(() =>
      createBasin({
        tables: [pageViews],
        versions: manifest,
        sql: { query: async () => never() },
        systemJobs: { "daily-rollup": { tables: ["sessions"], tenants: "all" } },
      }),
    ).toThrow(/daily-rollup names sessions, which this Basin does not hold/);
  });
});

describe("createBasin backfill", () => {
  const now = new Date("2026-12-02T12:00:00.000Z");
  const row = {
    eventId: "e1",
    tenantId: "acme",
    sessionId: "s1",
    goal: "signup",
    revenue: null,
    occurredAt: new Date("2026-11-01T09:00:00.000Z"),
  };

  it("types its rows by the table, and runs through the writer with the Basin's clock", async () => {
    const days: string[] = [];
    const basin = createBasin({
      tables: [conversions],
      versions: manifest,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "t" },
      now: () => now,
      writer: {
        async replaceWindow() {
          throw new Error("not a window.");
        },
        async backfillDay(_namespace, table, scope, records) {
          days.push(`${table}:${scope.from.toISOString().slice(0, 10)}`);
          return { replacedRows: 0, writtenRows: records.length, attempts: 1 };
        },
        async clearDay(_namespace, table, scope) {
          days.push(`clear ${table}:${scope.from.toISOString().slice(0, 10)}`);
          return { clearedRows: 0, outranked: [], attempts: 0 };
        },
      },
    });
    expectTypeOf(basin.backfill<"conversions">)
      .parameter(1)
      .toEqualTypeOf<readonly z.input<typeof conversions.schema>[]>();
    const result = await basin.backfill("conversions", [row]);
    expect(days).toEqual(["conversions__c0de0002:2026-11-01", "clear conversions__c0de0001:2026-11-01"]);
    expect(result).toMatchObject({ rowsWritten: 1, version: "conversions__c0de0002" });
    await expect(basin.backfill("conversions", [{ ...row, occurredAt: now }])).rejects.toThrow(/live path/);
  });

  it("refuses a table it was not given, and a run with no writer", async () => {
    const basin = createBasin({
      tables: [conversions],
      versions: manifest,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "t" },
    });
    await expect(basin.backfill("nope" as "conversions", [])).rejects.toThrow(/not a table this Basin was given/);
    await expect(basin.backfill("conversions", [row])).rejects.toThrow(/no writer was given/);
  });
});

describe("createBasin health", () => {
  const now = new Date("2026-12-02T12:00:00.000Z");

  it("reports each sink-fed table from the snapshots of the version its sink writes, on the Basin's clock", async () => {
    const read: string[] = [];
    const basin = createBasin({
      tables: [conversions, pageViews],
      versions: manifest,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "t" },
      now: () => now,
      snapshots: {
        async snapshots(namespace, table) {
          read.push(`${namespace}.${table}`);
          if (table !== "conversions__c0de0002") return undefined;
          return [{ "snapshot-id": 1, "timestamp-ms": now.getTime() - 90_000, summary: { operation: "append" } }];
        },
      },
    });
    const report = await basin.health();
    expect(read).toEqual(["analytics.conversions__c0de0002", "analytics.page_views__11111111"]);
    expect(report.map(({ name, state, ageMs }) => ({ name, state, ageMs }))).toEqual([
      { name: "conversions", state: "fresh", ageMs: 90_000 },
      { name: "pageViews", state: "no-table", ageMs: undefined },
    ]);
  });

  it("refuses a run with no snapshot reader", async () => {
    const basin = createBasin({
      tables: [conversions],
      versions: manifest,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "t" },
    });
    await expect(basin.health()).rejects.toThrow(
      "health() reads each table's snapshots, and no snapshot reader was given. Pass createBasin({ snapshots: createSnapshotReader(…) }), or emulator.snapshots locally.",
    );
  });
});

describe("a table with no rows yet", () => {
  const when = new Date("2026-11-01T10:00:00.000Z");
  /** Both tables synced, and only page views' table created, as a sink creates one with its first rows. */
  function fresh(onQuery?: (event: QueryEvent) => void) {
    const engine = sqliteBasin(
      { format: 1, tables: { pageViews: manifest.tables.pageViews } as typeof manifest.tables },
      () => new DatabaseSync(":memory:"),
    );
    engine.land("page_views__11111111", [
      {
        tenant_id: "acme",
        session_id: "s1",
        page: "/pricing",
        page_type: "pricing",
        referrer_host: null,
        utm_source: null,
        occurred_at: when,
        __ingest_ts: when,
      },
    ]);
    const b = createBasin({
      tables: [pageViews, gameEvents, sessions, conversions],
      versions: manifest,
      sql: engine.client,
      systemJobs: { "site-export": { tenants: "all" } },
      ...(onQuery === undefined ? {} : { onQuery }),
    });
    return { engine, b };
  }
  const views = (b: ReturnType<typeof fresh>["b"]) =>
    b.db
      .selectFrom("pageViews")
      .where("pageViews.tenantId", "=", "acme")
      .where("pageViews.occurredAt", ">=", from)
      .where("pageViews.occurredAt", "<", to);
  const countGames = (b: ReturnType<typeof fresh>["b"]) =>
    b.db.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n"));

  it("joins as an empty table, and counts 0, with no error", async () => {
    const { b } = fresh();
    const joined = await views(b)
      .innerJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId")
      .select(["pageViews.page", "gameEvents.score"])
      .execute();
    expect(joined).toEqual([]);
    expect(await countGames(b).execute()).toEqual([{ n: 0 }]);
    const kept = await views(b)
      .leftJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId")
      .select(["pageViews.page", "gameEvents.score"])
      .execute();
    expect(kept).toEqual([{ page: "/pricing", score: null }]);
  });

  it("reads EXISTS on it as false", async () => {
    const { b } = fresh();
    const found = await views(b)
      .select("page")
      .where((eb) =>
        eb.exists(
          eb.selectFrom("gameEvents").select("playerId").whereRef("gameEvents.playerId", "=", "pageViews.sessionId"),
        ),
      )
      .execute();
    expect(found).toEqual([]);
    const notFound = await views(b)
      .select("page")
      .where((eb) =>
        eb.not(
          eb.exists(
            eb.selectFrom("gameEvents").select("playerId").whereRef("gameEvents.playerId", "=", "pageViews.sessionId"),
          ),
        ),
      )
      .execute();
    expect(notFound).toEqual([{ page: "/pricing" }]);
  });

  it("answers a bare EXISTS on it false and NOT EXISTS true, with no request", async () => {
    const { engine, b } = fresh();
    await countGames(b).execute();
    const sent = engine.queries.length;
    const games = b.db.selectFrom("gameEvents").select("playerId");
    expect(await b.db.selectNoFrom((eb) => eb.exists(games).as("found")).execute()).toEqual([{ found: false }]);
    expect(await b.db.selectNoFrom((eb) => eb.not(eb.exists(games)).as("missing")).execute()).toEqual([
      { missing: true },
    ]);
    expect(engine.queries).toHaveLength(sent);
  });

  it("reports a query answered without Basin to onQuery once, with nothing scanned and answeredLocally set", async () => {
    const events: QueryEvent[] = [];
    const { b } = fresh((event) => events.push(event));
    await views(b).select("page").execute();
    expect(events).toHaveLength(1);
    expect(events[0]).not.toHaveProperty("answeredLocally");

    expect(await countGames(b).execute()).toEqual([{ n: 0 }]);
    const compiled = countGames(b).compile();
    expect(await countGames(b).execute()).toEqual([{ n: 0 }]);
    const local = { sql: compiled.sql, requestId: "", bytesScanned: 0, durationMs: 0, cached: false };
    expect(events.slice(1)).toEqual([
      { ...local, answeredLocally: true },
      { ...local, answeredLocally: true },
    ]);

    await b.db
      .selectFrom("conversions")
      .select(["tenantId", "goal"])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .$systemJob("site-export")
      .execute();
    expect(events.at(-1)).toMatchObject({ bytesScanned: 0, answeredLocally: true, systemJob: "site-export" });
  });

  it("asks Basin once per version, then sends nothing for it, answering a query that reads only it with no request", async () => {
    const { engine, b } = fresh();
    expect(await countGames(b).execute()).toEqual([{ n: 0 }]);
    const learned = engine.queries.length;
    expect(learned).toBe(2);

    const result = await b.execute(countGames(b));
    expect(result).toEqual({ rows: [{ n: 0 }], bytesScanned: 0, durationMs: 0, requestId: "", cached: false });
    expect(await b.db.selectFrom("gameEvents").selectAll().execute()).toEqual([]);
    expect(engine.queries).toHaveLength(learned);

    await views(b).innerJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId").select("page").execute();
    expect(engine.queries).toHaveLength(learned + 1);
    expect(engine.queries.at(-1)).toContain("page_views__11111111");
    expect(engine.queries.at(-1)).not.toContain("game_events__");
  });

  it("answers parallel reads of it, each with no error, while Basin is still saying it is missing", async () => {
    const { engine } = fresh();
    const delayed = {
      query: async (...args: Parameters<typeof engine.client.query>) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        return engine.client.query(...args);
      },
    };
    const b = createBasin({ tables: [pageViews, gameEvents], versions: manifest, sql: delayed });
    const count = () =>
      b.db
        .selectFrom("gameEvents")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .execute();
    const results = await Promise.all([count(), count(), b.db.selectFrom("gameEvents").selectAll().execute()]);
    expect(results).toEqual([[{ n: 0 }], [{ n: 0 }], []]);
  });

  it("refuses a query its guard refuses on a table with rows, before anything is sent", async () => {
    const { engine, b } = fresh();
    await b.db
      .selectFrom("sessions")
      .select("sessionId")
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .execute();
    const sent = engine.queries.length;
    await expect(b.db.selectFrom("sessions").select("sessionId").execute()).rejects.toBeInstanceOf(BasinSqlError);
    await expect(
      b.db.selectFrom("sessions").select("sessionId").where("tenantId", "=", "acme").execute(),
    ).rejects.toMatchObject({ missing: ["lower time bound", "upper time bound"] });
    await expect(b.db.selectFrom("gameEvents").select("playerId").fetch(5).execute()).rejects.toBeInstanceOf(
      BasinSqlError,
    );
    expect(engine.queries).toHaveLength(sent);
  });

  it("reads a latest-wins table, a deduped twin and a system job's read as empty", async () => {
    const { b } = fresh();
    expect(
      await b.db
        .selectFrom("sessions")
        .select(["sessionId", "pageViews"])
        .where("tenantId", "=", "acme")
        .where("startedAt", ">=", from)
        .where("startedAt", "<", to)
        .execute(),
    ).toEqual([]);
    expect(
      await b.db
        .selectFrom("conversionsDeduped")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .execute(),
    ).toEqual([{ n: 0 }]);
    expect(
      await b.db
        .selectFrom("conversions")
        .select(["tenantId", "goal"])
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .$systemJob("site-export")
        .execute(),
    ).toEqual([]);
  });
});

describe("a stable-stream table at its first version", () => {
  it("leaves out the marker row sync() sent to create the table, in a read and a count", async () => {
    const first = {
      ...version("game_events__9c2d9999", gameEvents.fields),
      stream: "stable" as const,
      cutoverAt: null,
    };
    const versions: VersionManifest = {
      format: 1,
      tables: { gameEvents: { namespace: "analytics", versions: [first] } },
    };
    const engine = sqliteBasin(versions, () => new DatabaseSync(":memory:"));
    const at = new Date("2026-11-01T09:00:00.000Z");
    const marked = new Date("2026-11-01T08:00:00.000Z");
    engine.land("game_events__9c2d9999", [
      {
        player_id: null,
        score: null,
        occurred_at: null,
        mode: null,
        __ingest_ts: marked,
        __basin_marker: "game_events__9c2d9999:m",
      },
      { player_id: "p1", score: 1, occurred_at: at, mode: null, __ingest_ts: at, __basin_marker: null },
    ]);
    const b = createBasin({ tables: [gameEvents], versions, sql: engine.client });

    const all = await b.db.selectFrom("gameEvents").selectAll().execute();
    expect(all.map((event) => event.playerId)).toEqual(["p1"]);
    expect(all.every((event) => !("__basin_marker" in event))).toBe(true);
    const [counted] = await b.db
      .selectFrom("gameEvents")
      .select((eb) => eb.fn.countAll<number>().as("n"))
      .execute();
    expect(Number(counted?.n)).toBe(1);
  });
});

describe("a stable-stream table just after a cutover", () => {
  const T = new Date("2026-11-01T12:00:00.000Z");
  const before = new Date("2026-11-01T11:00:00.000Z");
  const after = new Date("2026-11-01T13:00:00.000Z");
  const older = {
    ...version(
      "game_events__a3f1aaaa",
      gameEvents.fields.filter((field) => field.name !== "mode"),
    ),
    stream: "stable" as const,
    cutoverAt: null,
  };
  const newer = {
    ...version("game_events__9c2d9999", gameEvents.fields),
    stream: "stable" as const,
    cutoverAt: T.toISOString(),
  };
  const row = (playerId: string, at: Date) => ({
    player_id: playerId,
    score: 1,
    occurred_at: at,
    __ingest_ts: at,
    __basin_marker: null,
  });

  it("reads the rows the version before received from T on, while the new version's table is missing and while that is remembered", async () => {
    const engine = sqliteBasin(
      { format: 1, tables: { gameEvents: { namespace: "analytics", versions: [older] } } },
      () => new DatabaseSync(":memory:"),
    );
    engine.land("game_events__a3f1aaaa", [row("p1", before), row("p2", after)]);
    const b = createBasin({
      tables: [gameEvents],
      versions: { format: 1, tables: { gameEvents: { namespace: "analytics", versions: [older, newer] } } },
      sql: engine.client,
    });
    const read = () =>
      b.db
        .selectFrom("gameEvents")
        .select("playerId")
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .orderBy("playerId")
        .execute();

    expect(await read()).toEqual([{ playerId: "p1" }, { playerId: "p2" }]);
    const learned = engine.queries.length;
    expect(await read()).toEqual([{ playerId: "p1" }, { playerId: "p2" }]);
    expect(engine.queries).toHaveLength(learned + 1);
    expect(engine.queries.at(-1)).not.toContain("game_events__9c2d9999");
    expect(engine.queries.at(-1)).toContain(`"__basin_marker" is NULL`);
  });
  it("reads backfilled rows older than T from the version after the cutover, once each, beside the overlap and never a marker", async () => {
    const engine = sqliteBasin(
      { format: 1, tables: { gameEvents: { namespace: "analytics", versions: [older, newer] } } },
      () => new DatabaseSync(":memory:"),
    );
    const later = new Date("2026-11-01T15:00:00.000Z");
    const past = new Date("2026-10-15T09:00:00.000Z");
    const late = new Date("2026-11-01T11:30:00.000Z");
    const backfilled = (playerId: string, at: Date) => ({ ...row(playerId, at), mode: null, __basin_backfill: true });
    engine.land("game_events__a3f1aaaa", [row("p1", before), row("p2", after)]);
    engine.land("game_events__9c2d9999", [
      { ...row("p1", before), mode: null },
      { ...row("", T), player_id: null, score: null, occurred_at: null, mode: null, __basin_marker: "m1" },
      { ...row("p2", after), mode: null },
      { ...row("p3", later), mode: null },
      backfilled("b1", past),
      backfilled("b2", late),
    ]);
    const b = createBasin({
      tables: [gameEvents],
      versions: { format: 1, tables: { gameEvents: { namespace: "analytics", versions: [older, newer] } } },
      sql: engine.client,
    });

    const all = await b.db
      .selectFrom("gameEvents")
      .selectAll()
      .where("occurredAt", ">=", new Date("2026-10-15T00:00:00.000Z"))
      .where("occurredAt", "<", to)
      .orderBy("playerId")
      .execute();
    expect(all.map((event) => event.playerId)).toEqual(["b1", "b2", "p1", "p2", "p3"]);
    expect(all.every((event) => !("__basin_marker" in event) && !("__basin_backfill" in event))).toBe(true);

    const pastDay = await b.db
      .selectFrom("gameEvents")
      .select("playerId")
      .where("occurredAt", ">=", new Date("2026-10-15T00:00:00.000Z"))
      .where("occurredAt", "<", new Date("2026-10-16T00:00:00.000Z"))
      .execute();
    expect(pastDay).toEqual([{ playerId: "b1" }]);
  });
});
