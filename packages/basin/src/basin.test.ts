// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { sql } from "kysely";
import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { createBasin } from "./basin";
import type { QueryEvent } from "./read/driver";
import { defineTable } from "./table/define";
import { gameEvents, interactions, manifest, pageViews, version } from "./testing/exampleTables";
import { fakeFetch } from "./testing/fakeFetch";
import { ACCOUNT, BUCKET, querySuccess, sqlFailures } from "./testing/probe";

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
