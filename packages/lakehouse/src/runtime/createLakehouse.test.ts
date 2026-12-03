// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { gameEvents, manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET, ingestCommitted, querySuccess, sqlFailures } from "@pithy-sh/basin/src/testing/probe";
import { InternalError, PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, expectTypeOf, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
import { isBasinError, isBasinSqlError, partialInsertOf } from "../error/wrap";
import { EMPTY_LOCKFILE, type Lockfile, withLockEntry } from "../lock/lockfile";
import { createLakehouse } from "./createLakehouse";

const SQL_URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-02T00:00:00.000Z");
const now = () => new Date("2026-11-01T12:00:00.000Z");

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, gameEvents] });
const lock: Lockfile = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_prod_analytics",
  versions: manifest,
});

const view = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/pricing",
  pageType: "pricing",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T11:59:00.000Z"),
};

function failureOf(error: unknown): { code: string; escaped: boolean } {
  return {
    code: error instanceof PithyError ? error.payload.code : "not a PithyError",
    escaped: isBasinError(error) || isBasinSqlError(error),
  };
}

async function rejection(work: () => Promise<unknown>): Promise<unknown> {
  try {
    await work();
  } catch (error) {
    return error;
  }
  throw new Error("expected a rejection");
}

describe("createLakehouse", () => {
  test("types each table's insert input and query rows from its Zod object", () => {
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, { lock, token: async () => "t" });
    expectTypeOf<Parameters<typeof surface.pageViews.insert>[0][number]["page"]>().toEqualTypeOf<string>();
    const query = surface.gameEvents.query().select(["playerId", "mode"]);
    expectTypeOf<Awaited<ReturnType<typeof query.execute>>[number]>().toEqualTypeOf<{
      playerId: string;
      mode: string | null;
    }>();
  });

  test("reads through Basin SQL with the token, on the first query and not before", async () => {
    let asked = 0;
    const fake = fakeFetch({
      method: "POST",
      url: SQL_URL,
      reply: {
        json: {
          ...querySuccess,
          result: {
            ...querySuccess.result,
            schema: [{ name: "page", descriptor: { type: { name: "string" }, nullable: false } }],
            rows: [{ page: "/pricing" }],
          },
        },
      },
    });
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock,
      fetch: fake.fetch,
      token: async () => {
        asked += 1;
        return "runtime-token";
      },
    });
    const query = surface.pageViews
      .query()
      .select("page")
      .where("tenantId", "=", "site-1")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to);
    expect(asked).toBe(0);
    expect(await query.execute()).toEqual([{ page: "/pricing" }]);
    expect(await surface.execute(query)).toMatchObject({ rows: [{ page: "/pricing" }], bytesScanned: 14243 });
    expect(asked).toBe(1);
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer runtime-token");
    expect((fake.requests[0]?.body as { query: string } | undefined)?.query).toContain("page_views__11111111");
  });

  test("writes through the table's stream binding when the Worker has one, and sends no token", async () => {
    const sent: unknown[] = [];
    const surface = createLakehouse(
      { ENVIRONMENT: "prod", LAKEHOUSE_ANALYTICS_PAGE_VIEWS: { send: async (rows: unknown[]) => sent.push(...rows) } },
      analytics,
      {
        lock,
        now,
        token: async () => {
          throw new Error("a binding write reads no token");
        },
      },
    );
    expect(await surface.pageViews.insert([view])).toEqual({ committed: 1, late: [], early: [] });
    expect(sent).toEqual([
      expect.objectContaining({ tenant_id: "site-1", page: "/pricing", occurred_at: "2026-11-01T11:59:00.000Z" }),
    ]);
  });

  test("writes over HTTP with the runtime token when the Worker has no binding", async () => {
    const endpoint = "https://page_views__11111111-stream-id.ingest.cloudflare.com";
    const fake = fakeFetch({ method: "POST", url: endpoint, reply: { json: ingestCommitted(1) } });
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock,
      now,
      fetch: fake.fetch,
      token: async () => "runtime-token",
    });
    expect((await surface.pageViews.insert([view])).committed).toBe(1);
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer runtime-token");
  });

  test("a batch split over HTTP that fails part-way names the rows committed, unknown and not sent", async () => {
    const endpoint = "https://page_views__11111111-stream-id.ingest.cloudflare.com";
    let requests = 0;
    const fake = fakeFetch({
      method: "POST",
      url: endpoint,
      reply: (request) => {
        requests += 1;
        return requests === 2
          ? { status: 400, json: { success: false } }
          : { json: ingestCommitted((request.body as unknown[]).length) };
      },
    });
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock,
      now,
      fetch: fake.fetch,
      token: async () => "runtime-token",
    });
    const padding = "/".padEnd(1024 * 1024, "x");
    const rows = Array.from({ length: 10 }, (_, index) => ({ ...view, page: `${padding}${index}` }));
    const error = await rejection(() => surface.pageViews.insert(rows));
    expect(failureOf(error)).toEqual({ code: "core/upstream_failed", escaped: false });
    expect((error as PithyError).payload.detail).toContain("committed 3, unknown 0, not sent 7");
    expect(partialInsertOf<(typeof rows)[number]>(error)).toEqual({
      committed: rows.slice(0, 3),
      unknown: [],
      notSent: rows.slice(3),
    });
  });

  test("an environment the lockfile does not hold is lakehouse/not_synced, on reads and writes alike", async () => {
    const surface = createLakehouse({ ENVIRONMENT: "staging" }, analytics, { lock, token: async () => "t" });
    expect(failureOf(await rejection(() => surface.pageViews.insert([view])))).toEqual({
      code: "lakehouse/not_synced",
      escaped: false,
    });
    expect(failureOf(await rejection(async () => surface.db.selectFrom("pageViews").selectAll().execute()))).toEqual({
      code: "lakehouse/not_synced",
      escaped: false,
    });
  });

  test("a synced table with no rows yet reads as empty, not lakehouse/not_synced, and is not asked for again", async () => {
    const message = 'iceberg table not found "analytics.page_views__11111111"';
    const fake = fakeFetch({
      method: "POST",
      url: SQL_URL,
      reply: {
        status: 404,
        json: {
          ...sqlFailures.tableMissing.body,
          errors: [{ code: 40010, message }],
          messages: [`[40010] ${message}`],
        },
      },
    });
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock,
      fetch: fake.fetch,
      token: async () => "t",
    });
    const bounded = surface.pageViews
      .query()
      .where("tenantId", "=", "site-1")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to);
    expect(await bounded.select("page").execute()).toEqual([]);
    expect(await bounded.select((eb) => eb.fn.countAll<number>().as("views")).execute()).toEqual([{ views: 0 }]);
    expect(fake.requests).toHaveLength(1);
  });

  test("a table sync has not reached is lakehouse/not_synced, naming it", async () => {
    const partial = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
      accountId: ACCOUNT,
      bucket: BUCKET,
      prefix: "shop_prod_analytics",
      versions: { format: 1, tables: { pageViews: manifest.tables.pageViews } as typeof manifest.tables },
    });
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, { lock: partial, token: async () => "t" });
    const error = await rejection(() => surface.pageViews.insert([view]));
    expect(failureOf(error).code).toBe("lakehouse/not_synced");
    expect((error as PithyError).payload.detail).toMatch(/gameEvents/);
  });

  test("a table whose Zod object changed since the last sync refuses writes as lakehouse/not_synced, and sends nothing", async () => {
    const before = pageViews.fields.filter((field) => field.name !== "utm_source");
    const stale = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
      accountId: ACCOUNT,
      bucket: BUCKET,
      prefix: "shop_prod_analytics",
      versions: {
        format: 1,
        tables: {
          ...manifest.tables,
          pageViews: { namespace: "analytics", versions: [version("page_views__11111111", before)] },
        },
      },
    });
    const sent: unknown[] = [];
    const bound = createLakehouse(
      { ENVIRONMENT: "prod", LAKEHOUSE_ANALYTICS_PAGE_VIEWS: { send: async (rows: unknown[]) => sent.push(...rows) } },
      analytics,
      { lock: stale, now, token: async () => "t" },
    );
    const error = await rejection(() => bound.pageViews.insert([view]));
    expect(failureOf(error)).toEqual({ code: "lakehouse/not_synced", escaped: false });
    expect((error as PithyError).payload.message).toMatch(/pageViews/);
    expect(sent).toEqual([]);

    const fake = fakeFetch();
    const overHttp = createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock: stale,
      now,
      fetch: fake.fetch,
      token: async () => "t",
    });
    expect(failureOf(await rejection(() => overHttp.pageViews.insert([view])))).toEqual({
      code: "lakehouse/not_synced",
      escaped: false,
    });
    expect(fake.requests).toEqual([]);
  });

  test("a write with no binding and no readable token fails with the token reader's own error", async () => {
    const surface = createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock,
      now,
      token: async () => {
        throw new InternalError({ message: "The shared secrets accessor is not configured." });
      },
    });
    expect(failureOf(await rejection(() => surface.pageViews.insert([view])))).toEqual({
      code: "core/internal",
      escaped: false,
    });
  });
});

describe("no BasinError or BasinSqlError escapes the surface", () => {
  const surfaceWith = (fake: ReturnType<typeof fakeFetch>) =>
    createLakehouse({ ENVIRONMENT: "prod" }, analytics, {
      lock,
      now,
      fetch: fake.fetch,
      token: async () => "runtime-token",
    });

  test("a row its Zod object refuses is lakehouse/invalid_row, and nothing is sent", async () => {
    const fake = fakeFetch();
    const error = await rejection(() =>
      surfaceWith(fake).pageViews.insert([{ ...view, page: 7 as unknown as string }]),
    );
    expect(failureOf(error)).toEqual({ code: "lakehouse/invalid_row", escaped: false });
    expect(fake.requests).toEqual([]);
  });

  test("a query the guard refuses is lakehouse/query_refused, from the builder and from execute", async () => {
    const surface = surfaceWith(fakeFetch());
    const unguarded = surface.pageViews.query().select("page");
    expect(failureOf(await rejection(() => unguarded.execute()))).toEqual({
      code: "lakehouse/query_refused",
      escaped: false,
    });
    expect(failureOf(await rejection(() => surface.execute(unguarded)))).toEqual({
      code: "lakehouse/query_refused",
      escaped: false,
    });
    expect(
      failureOf(await rejection(async () => surface.db.selectFrom("pageViews").select("page").executeTakeFirst())),
    ).toEqual({ code: "lakehouse/query_refused", escaped: false });
  });

  test("a system job the Basin does not declare is lakehouse/query_refused, not a sync to run", async () => {
    const fake = fakeFetch();
    const query = surfaceWith(fake)
      .db.selectFrom("pageViews")
      .select("sessionId")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .$systemJob("session-closure");
    const error = await rejection(() => query.execute());
    expect(failureOf(error)).toEqual({
      code: "lakehouse/query_refused",
      escaped: false,
    });
    // The lakehouse builds its Basin with no systemJobs, so the refusal must not advise declaring one.
    const detail = error instanceof PithyError ? String(error.payload.detail) : "";
    expect(detail).toContain("It declares none.");
    expect(detail).not.toContain("createBasin");
    expect(fake.requests).toEqual([]);
  });

  test("Basin's own refusal is lakehouse/query_refused, and its edge failure is core/upstream_failed", async () => {
    for (const [failure, code] of [
      [sqlFailures.namedWindow, "lakehouse/query_refused"],
      [sqlFailures.unknownColumn, "lakehouse/query_refused"],
      [sqlFailures.edge, "core/upstream_failed"],
    ] as const) {
      const fake = fakeFetch({ method: "POST", url: SQL_URL, reply: { status: failure.status, json: failure.body } });
      const query = surfaceWith(fake)
        .gameEvents.query()
        .select("playerId")
        .where("occurredAt", ">=", from)
        .where("occurredAt", "<", to);
      expect(failureOf(await rejection(() => query.execute())), code).toEqual({ code, escaped: false });
    }
  });

  test("a refused token is core/upstream_failed, and the operator is told which grant is missing", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: SQL_URL,
      reply: {
        status: 403,
        json: {
          result: null,
          success: false,
          errors: [{ code: 10000, message: "Authentication error" }],
          messages: [],
        },
      },
    });
    const query = surfaceWith(fake)
      .gameEvents.query()
      .select("playerId")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to);
    const error = await rejection(() => query.execute());
    expect(failureOf(error)).toEqual({ code: "core/upstream_failed", escaped: false });
    expect((error as PithyError).payload.action).toMatch(/token rotate runtime/);
  });
});
