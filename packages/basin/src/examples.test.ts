// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, it } from "vitest";
import { createBasin } from "./basin";
import { BasinError } from "./error";
import { createCatalogWriter } from "./materialize/catalog";
import { DAY, HOUR, MINUTE } from "./table/define";
import {
  conversions,
  dailyPageRollup,
  gameEvents,
  interactions,
  manifest,
  pageViews,
  pageViewsDaily,
  sessions,
} from "./testing/exampleTables";
import { fakeFetch } from "./testing/fakeFetch";
import { memoryBasin } from "./testing/memoryBasin";
import { ACCOUNT, BUCKET, querySuccess } from "./testing/probe";
import { sqliteBasin } from "./testing/sqlite";

/** The README's examples, compiled and run against a fake Basin. */

const URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-02T00:00:00.000Z");
const count = (text: string, part: string) => text.split(part).length - 1;

function setup(rows: Record<string, unknown>[] = []) {
  const fake = fakeFetch({
    method: "POST",
    url: URL,
    reply: { json: { ...querySuccess, result: { ...querySuccess.result, schema: [], rows } } },
  });
  const basin = createBasin({
    tables: [pageViews, interactions, gameEvents],
    versions: manifest,
    sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: fake.fetch },
  });
  const sent = () => (fake.requests.at(-1)?.body as { query: string } | undefined)?.query ?? "";
  return { basin, sent };
}

describe("README examples", () => {
  it("A: page views for one tenant and one day, guarded and pruned by ingest day", async () => {
    const { basin, sent } = setup([{ page: "/", views: 3 }]);
    const top = await basin.db
      .selectFrom("pageViews")
      .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy("page")
      .orderBy("views", "desc")
      .limit(10)
      .execute();
    expect(top).toEqual([{ page: "/", views: 3 }]);
    expect(sent()).toContain(`"page_views"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`);
    expect(sent()).toContain(`"page_views"."__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`);
    await expect(
      basin.db
        .selectFrom("pageViews")
        .select("page")
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to)
        .execute(),
    ).rejects.toMatchObject({
      missing: ["tenant"],
    });
  });

  it("B: a funnel across variants through a correlated EXISTS, guarded on both sides, with no GROUP BY in the subquery", async () => {
    const { basin, sent } = setup([{ sessions: 4 }]);
    const tenant = "acme";
    const [funnel] = await basin.db
      .selectFrom("pageViewInteractions as view")
      .select((eb) => eb.fn.count<number>("view.sessionId").distinct().as("sessions"))
      .where("view.tenantId", "=", tenant)
      .where("view.occurredAt", ">=", from)
      .where("view.occurredAt", "<", to)
      .where("view.pageType", "=", "pricing")
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom("clickInteractions as click")
            .select("click.sessionId")
            .whereRef("click.sessionId", "=", "view.sessionId")
            .where("click.tenantId", "=", tenant)
            .where("click.occurredAt", ">=", from)
            .where("click.occurredAt", "<", to)
            .where("click.element", "=", "#signup"),
        ),
      )
      .execute();
    expect(funnel?.sessions).toBe(4);
    expect(sent()).toContain(`"view"."event_type" = 'pageView'`);
    expect(sent()).toContain(`"click"."event_type" = 'click'`);
    expect(sent()).not.toMatch(/group by|having/);
  });

  it("C: a session table where the latest row wins and late re-closes arrive, each visit counted once", async () => {
    const engine = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    const basin = createBasin({ tables: [sessions], versions: manifest, sql: engine.client });
    const visit = (sessionId: string, closedAt: string, pageViews: number) => ({
      tenant_id: "acme",
      session_id: sessionId,
      started_at: new Date("2026-11-01T09:00:00.000Z"),
      closed_at: new Date(closedAt),
      page_views: pageViews,
      exit_page: null,
      __ingest_ts: new Date(closedAt),
    });
    engine.land("sessions__5e550002", [
      visit("s1", "2026-11-01T09:20:00.000Z", 4),
      visit("s2", "2026-11-01T09:30:00.000Z", 2),
      visit("s1", "2026-11-01T10:40:00.000Z", 5),
    ]);
    const [visits] = await basin.db
      .selectFrom("sessions")
      .select([(eb) => eb.fn.countAll<number>().as("visits"), (eb) => eb.fn.sum<number>("pageViews").as("views")])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .execute();
    expect(visits).toEqual({ visits: 2, views: 7 });
    const sent = engine.queries.at(-1) ?? "";
    expect(count(sent, "qualify row_number() over (")).toBe(1);
    expect(count(sent, `"sessions"."started_at" >= TIMESTAMP '2026-10-31T22:00:00.000Z'`)).toBe(2);
  });

  it("E: a retried insert absorbed by the dedupe key", async () => {
    const engine = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    const basin = createBasin({ tables: [conversions], versions: manifest, sql: engine.client });
    const signup = {
      event_id: "01JD7Q",
      tenant_id: "acme",
      session_id: "s1",
      goal: "signup",
      revenue: null,
      occurred_at: new Date("2026-11-01T09:05:00.000Z"),
    };
    engine.land("conversions__c0de0002", [
      { ...signup, __ingest_ts: new Date("2026-11-01T09:05:01.000Z") },
      { ...signup, __ingest_ts: new Date("2026-11-01T09:05:09.000Z") },
    ]);
    const [signups] = await basin.db
      .selectFrom("conversionsDeduped")
      .select((eb) => eb.fn.countAll<number>().as("signups"))
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .where("goal", "=", "signup")
      .execute();
    expect(signups).toEqual({ signups: 1 });
  });

  it("F: schema evolution reads both versions, NULL for the added column, every predicate in each branch", async () => {
    const { basin, sent } = setup();
    await basin.db
      .selectFrom("gameEvents")
      .select(["playerId", "score", "mode"])
      .where("playerId", "=", "p1")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .execute();
    expect(count(sent(), " union all ")).toBe(1);
    expect(sent()).toContain(`cast(null as string) as "mode"`);
    expect(count(sent(), `"player_id" = 'p1'`)).toBe(2);
    expect(count(sent(), `"game_events"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`)).toBe(2);
  });

  it("G: aggregate in Basin, then hydrate from another store", async () => {
    const { basin } = setup([
      { page: "/pricing", sessions: 9 },
      { page: "/", sessions: 5 },
    ]);
    const top = await basin.db
      .selectFrom("pageViews")
      .select(["page", (eb) => eb.fn.count<number>("sessionId").distinct().as("sessions")])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy("page")
      .orderBy("sessions", "desc")
      .limit(10)
      .execute();
    const titles = new Map([
      ["/pricing", "Pricing"],
      ["/", "Home"],
    ]);
    expect(top.map((row) => ({ ...row, title: titles.get(row.page) ?? row.page }))).toEqual([
      { page: "/pricing", sessions: 9, title: "Pricing" },
      { page: "/", sessions: 5, title: "Home" },
    ]);
  });

  it("I: a daily per-tenant, per-page rollup from a Cron Trigger, safe to rerun", async () => {
    const catalog = memoryBasin();
    catalog.createTable(
      "analytics",
      "page_views_daily__dddd0001",
      [
        { name: "day", type: "timestamp", required: true },
        { name: "page", type: "string", required: true },
        { name: "sessions", type: "long", required: true },
        { name: "tenant_id", type: "string", required: true },
        { name: "views", type: "long", required: true },
      ],
      { partitionOn: "day" },
    );
    const timestamp = { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: true };
    const sql = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: {
          ...querySuccess,
          result: {
            ...querySuccess.result,
            schema: [{ name: "day", descriptor: timestamp }],
            rows: [
              { tenant_id: "acme", page: "/", day: "2026-11-01T00:00:00.000000Z", views: 4, sessions: 3 },
              { tenant_id: "acme", page: "/", day: "2026-11-02T00:00:00.000000Z", views: 1, sessions: 1 },
            ],
          },
        },
      },
    });
    const scheduledTime = Date.parse("2026-11-02T00:15:00.000Z");
    const logged: unknown[] = [];

    const scheduled = async () => {
      const basin = createBasin({
        tables: [pageViews, pageViewsDaily],
        versions: manifest,
        sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token", fetch: sql.fetch },
        writer: createCatalogWriter({ accountId: ACCOUNT, bucket: BUCKET, token: "write-token", fetch: catalog.fetch }),
      });
      const today = new Date(Math.floor(scheduledTime / DAY) * DAY);
      const from = new Date(today.getTime() - DAY);
      const to = new Date(today.getTime() + DAY);
      for (const tenantId of ["acme"]) {
        try {
          const { rowsWritten, bytesScanned, durationMs } = await basin.materialize(dailyPageRollup, {
            into: pageViewsDaily,
            params: { tenantId, from, to },
          });
          logged.push({ tenantId, rowsWritten, bytesScanned, durationMs: typeof durationMs });
        } catch (error) {
          if (error instanceof BasinError && error.retryable) logged.push(error.message);
          else throw error;
        }
      }
    };

    await scheduled();
    await scheduled();
    expect(logged).toEqual([
      { tenantId: "acme", rowsWritten: 2, bytesScanned: 14243, durationMs: "number" },
      { tenantId: "acme", rowsWritten: 2, bytesScanned: 14243, durationMs: "number" },
    ]);
    const query = (sql.requests[0]?.body as { query: string } | undefined)?.query ?? "";
    expect(query).toContain(`"tenant_id" = 'acme'`);
    expect(query).toContain(`"occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`);
    expect(query).toContain(`"occurred_at" < TIMESTAMP '2026-11-03T00:00:00.000Z'`);
    const rows = await catalog.rows("analytics", "page_views_daily__dddd0001");
    expect(rows.map((row) => `${(row.day as Date).toISOString().slice(0, 10)}:${row.views}`).sort()).toEqual([
      "2026-11-01:4",
      "2026-11-02:1",
    ]);
  });

  it("K: backfilling history into its own days, one past day read bounded on its time field, a rerun leaving one copy", async () => {
    const catalog = memoryBasin();
    catalog.createTable("analytics", "conversions__c0de0002", [
      { name: "event_id", type: "string", required: true },
      { name: "goal", type: "string", required: true },
      { name: "occurred_at", type: "timestamp", required: true },
      { name: "revenue", type: "double" },
      { name: "session_id", type: "string", required: true },
      { name: "tenant_id", type: "string", required: true },
    ]);
    const now = new Date("2026-12-02T12:00:00.000Z");
    await catalog.append("analytics", "conversions__c0de0002", [
      {
        __ingest_ts: now,
        event_id: "live",
        goal: "signup",
        occurred_at: now,
        revenue: null,
        session_id: "s0",
        tenant_id: "acme",
      },
    ]);
    const conversion = (eventId: string, occurredAt: string) => ({
      eventId,
      tenantId: "acme",
      sessionId: "s1",
      goal: "signup",
      revenue: null,
      occurredAt: new Date(occurredAt),
    });
    const history = [
      conversion("e1", "2026-11-01T09:00:00.000Z"),
      conversion("e2", "2026-11-02T14:00:00.000Z"),
      conversion("e3", "2026-11-02T23:30:00.000Z"),
      conversion("e4", "2026-11-03T08:00:00.000Z"),
    ];
    const writer = createCatalogWriter({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "write-token",
      fetch: catalog.fetch,
    });
    const backfiller = createBasin({
      tables: [conversions],
      versions: manifest,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "read-token" },
      writer,
      now: () => now,
    });

    const { days } = await backfiller.backfill("conversions", history);
    expect(days.map(({ day, rows }) => ({ day, rows }))).toEqual([
      { day: "2026-11-01", rows: 1 },
      { day: "2026-11-02", rows: 2 },
      { day: "2026-11-03", rows: 1 },
    ]);
    await backfiller.backfill("conversions", history);

    const stored = await catalog.rows("analytics", "conversions__c0de0002");
    expect(stored).toHaveLength(history.length + 1);
    const engine = sqliteBasin(manifest, () => new DatabaseSync(":memory:"));
    engine.land("conversions__c0de0002", stored);
    const basin = createBasin({ tables: [conversions], versions: manifest, sql: engine.client });
    const day = await basin.db
      .selectFrom("conversions")
      .select("eventId")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", new Date("2026-11-02T00:00:00.000Z"))
      .where("occurredAt", "<", new Date("2026-11-03T00:00:00.000Z"))
      .orderBy("eventId")
      .execute();
    expect(day.map((row) => row.eventId)).toEqual(["e2", "e3"]);
    expect(engine.queries.at(-1)).toContain(`"__ingest_ts" < TIMESTAMP '2026-11-03T01:00:00.000Z'`);
  });

  it("J: a cron job closes quiet sessions for every tenant in one time-bounded query, refused without the opt-in or a time bound", async () => {
    const timestamp = { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: false };
    const sqlFetch = fakeFetch({
      method: "POST",
      url: URL,
      reply: {
        json: {
          ...querySuccess,
          result: {
            ...querySuccess.result,
            schema: [
              { name: "started_at", descriptor: timestamp },
              { name: "closed_at", descriptor: timestamp },
            ],
            rows: [
              {
                tenant_id: "acme",
                session_id: "s1",
                started_at: "2026-11-01T10:00:00.000000Z",
                closed_at: "2026-11-01T10:20:00.000000Z",
                page_views: 4,
              },
              {
                tenant_id: "globex",
                session_id: "s7",
                started_at: "2026-11-01T10:05:00.000000Z",
                closed_at: "2026-11-01T10:10:00.000000Z",
                page_views: 1,
              },
            ],
          },
        },
      },
    });
    const sent: (readonly Record<string, unknown>[])[] = [];
    const logged: unknown[] = [];
    const env = {
      CLOUDFLARE_ACCOUNT_ID: ACCOUNT,
      BASIN_SQL_TOKEN: "read-token",
      SESSIONS_STREAM: {
        send: async (records: readonly Record<string, unknown>[]) => {
          sent.push(records);
        },
      },
    };
    const controller = { scheduledTime: Date.parse("2026-11-01T11:00:00.000Z") };
    const make = () =>
      createBasin({
        tables: [pageViews, sessions],
        versions: manifest,
        sql: {
          accountId: env.CLOUDFLARE_ACCOUNT_ID,
          bucket: BUCKET,
          token: env.BASIN_SQL_TOKEN,
          fetch: sqlFetch.fetch,
        },
        ingest: { bindings: { sessions: env.SESSIONS_STREAM } },
        systemJobs: { "session-closure": { tenants: "all" } },
        onQuery: ({ systemJob, bytesScanned }) => logged.push({ systemJob, bytesScanned }),
        now: () => new Date(controller.scheduledTime),
      });

    const basin = make();
    const now = controller.scheduledTime;
    const quiet = await basin.db
      .selectFrom("pageViews")
      .select((eb) => [
        "tenantId",
        "sessionId",
        eb.fn.min<Date>("occurredAt").as("startedAt"),
        eb.fn.max<Date>("occurredAt").as("closedAt"),
        eb.fn.countAll<number>().as("pageViews"),
      ])
      .where("occurredAt", ">=", new Date(now - 2 * HOUR))
      .where("occurredAt", "<", new Date(now))
      .groupBy(["tenantId", "sessionId"])
      .having((eb) => eb.fn.max("occurredAt"), "<", new Date(now - 30 * MINUTE))
      .$systemJob("session-closure")
      .execute();
    await basin.insert(
      "sessions",
      quiet.map((session) => ({ ...session, exitPage: null })),
    );

    expect(sqlFetch.requests).toHaveLength(1);
    const query = (sqlFetch.requests[0]?.body as { query: string } | undefined)?.query ?? "";
    expect(query).not.toContain(`"tenant_id" =`);
    expect(query).toContain(`"occurred_at" >= TIMESTAMP '2026-11-01T09:00:00.000Z'`);
    expect(query).toContain(`"occurred_at" < TIMESTAMP '2026-11-01T11:00:00.000Z'`);
    expect(query).toContain(`"page_views"."__ingest_ts" >= TIMESTAMP '2026-11-01T08:55:00.000Z'`);
    expect(logged).toEqual([{ systemJob: "session-closure", bytesScanned: 14243 }]);
    expect(sent.flat()).toEqual([
      expect.objectContaining({ tenant_id: "acme", session_id: "s1", page_views: 4, exit_page: null }),
      expect.objectContaining({ tenant_id: "globex", session_id: "s7", page_views: 1, exit_page: null }),
    ]);

    const without = await basin.db
      .selectFrom("pageViews")
      .select("sessionId")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .execute()
      .catch((error: unknown) => error);
    expect(without).toBeInstanceOf(BasinSqlError);
    expect((without as BasinSqlError).message).toContain(".$systemJob(name)");
    const unbounded = await basin.db
      .selectFrom("pageViews")
      .select("sessionId")
      .$systemJob("session-closure")
      .execute()
      .catch((error: unknown) => error);
    expect(unbounded).toBeInstanceOf(BasinSqlError);
    expect((unbounded as BasinSqlError).missing).toEqual(["lower time bound", "upper time bound"]);
    expect((unbounded as BasinSqlError).message).toContain("under system job session-closure");
    expect(sqlFetch.requests).toHaveLength(1);
  });
});
