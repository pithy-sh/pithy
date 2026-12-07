// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { fakeFetch } from "../testing/fakeFetch";
import { ACCOUNT, BUCKET, explainSuccess, querySuccess, sqlFailures } from "../testing/probe";
import { createSqlClient, type QueryCache, type SqlResult } from "./client";

const URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const noSleep = async () => {};

function client(
  fetch: ReturnType<typeof fakeFetch>["fetch"],
  extra: Partial<Parameters<typeof createSqlClient>[0]> = {},
) {
  return createSqlClient({ accountId: ACCOUNT, bucket: BUCKET, token: "sql-token", fetch, sleep: noSleep, ...extra });
}

async function failure(promise: Promise<unknown>): Promise<BasinError> {
  const thrown = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(BasinError);
  return thrown as BasinError;
}

describe("createSqlClient", () => {
  it("posts { warehouse, query } and nothing else: no bind parameters", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: querySuccess } });
    await client(fake.fetch).query("SELECT id FROM probe.events WHERE batch = 'A' LIMIT 10");
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]?.body).toEqual({
      warehouse: `${ACCOUNT}_${BUCKET}`,
      query: "SELECT id FROM probe.events WHERE batch = 'A' LIMIT 10",
    });
    expect(Object.keys(fake.requests[0]?.body as object)).toEqual(["warehouse", "query"]);
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer sql-token");
  });

  it("returns rows with bytes scanned and duration", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: querySuccess } });
    let clock = 1000;
    const result = await client(fake.fetch, { now: () => (clock += 25) }).query("SELECT 1 FROM t LIMIT 1");
    expect(result.rows).toEqual([{ id: "A-0000", ts: "2026-12-02T00:36:19.000000Z" }]);
    expect(result.bytesScanned).toBe(14243);
    expect(result.durationMs).toBe(25);
    expect(result.requestId).toBe("dqe-prod-01M8T376GRCDK89KF0E1WCWQGJ");
    expect(result.cached).toBe(false);
  });

  it("parses an EXPLAIN result's bare-string descriptor", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: explainSuccess } });
    const result = await client(fake.fetch).query("EXPLAIN FORMAT JSON SELECT id FROM probe.events");
    expect(result.columns[0]?.descriptor).toBe("Utf8");
    expect(result.bytesScanned).toBe(0);
  });

  it("throws each recorded failure classified on its prefix and status, keeping the SQL", async () => {
    const cases = [
      [sqlFailures.parser, "query"],
      [sqlFailures.namedWindow, "guard"],
      [sqlFailures.unknownColumn, "query"],
      [sqlFailures.noTable, "guard"],
      [sqlFailures.tableMissing, "not_found"],
      [sqlFailures.namespaceMissing, "not_found"],
      [sqlFailures.placeholder, "query"],
    ] as const;
    for (const [recorded, kind] of cases) {
      const fake = fakeFetch({ method: "POST", url: URL, reply: { status: recorded.status, json: recorded.body } });
      const error = await failure(client(fake.fetch).query("SELECT x FROM t LIMIT 1"));
      expect(error.kind, recorded.body.errors[0].message).toBe(kind);
      expect(error.code).toBe(recorded.body.errors[0].code);
      expect(error.sql).toBe("SELECT x FROM t LIMIT 1");
      expect(fake.requests).toHaveLength(1);
    }
  });

  it("retries 80001 with doubling backoff, then succeeds", async () => {
    let calls = 0;
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: () => {
        calls += 1;
        return calls < 3 ? { status: sqlFailures.edge.status, json: sqlFailures.edge.body } : { json: querySuccess };
      },
    });
    const waits: number[] = [];
    const result = await client(fake.fetch, { sleep: async (ms) => void waits.push(ms) }).query(
      "SELECT id FROM t LIMIT 1",
    );
    expect(result.rows).toHaveLength(1);
    expect(fake.requests).toHaveLength(3);
    expect(waits).toEqual([250, 500]);
  });

  it("retries 80001 even under a 4xx status, and gives up after the last attempt", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { status: 400, json: sqlFailures.edge.body } });
    const error = await failure(client(fake.fetch, { retry: { attempts: 3 } }).query("SELECT id FROM t LIMIT 1"));
    expect(error.kind).toBe("edge");
    expect(fake.requests).toHaveLength(3);
  });

  it("retries a 5xx whose body is an edge HTML page, not JSON, as an edge failure", async () => {
    let calls = 0;
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: () => {
        calls += 1;
        return calls === 1 ? { status: 502, text: "<html>502 Bad Gateway</html>" } : { json: querySuccess };
      },
    });
    const result = await client(fake.fetch).query("SELECT id FROM t LIMIT 1");
    expect(result.rows).toHaveLength(1);
    expect(fake.requests).toHaveLength(2);
    const always = fakeFetch({ method: "POST", url: URL, reply: { status: 503, text: "<html>503</html>" } });
    const error = await failure(client(always.fetch, { retry: { attempts: 2 } }).query("SELECT id FROM t LIMIT 1"));
    expect(error.kind).toBe("edge");
    expect(error.status).toBe(503);
    expect(always.requests).toHaveLength(2);
  });

  it("retries a request that got no answer, then succeeds", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: querySuccess } });
    let calls = 0;
    const flaky: typeof fake.fetch = async (input, init) => {
      calls += 1;
      if (calls < 3) throw new TypeError("fetch failed");
      return fake.fetch(input, init);
    };
    const waits: number[] = [];
    const result = await client(flaky, { sleep: async (ms) => void waits.push(ms) }).query("SELECT id FROM t LIMIT 1");
    expect(result.rows).toHaveLength(1);
    expect(calls).toBe(3);
    expect(waits).toEqual([250, 500]);
  });

  it("never retries a query Basin refused", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { status: 400, json: sqlFailures.parser.body } });
    await failure(client(fake.fetch).query("SELEC id FROM t"));
    expect(fake.requests).toHaveLength(1);
  });

  it("never retries a rate limit: a query's retries are edge failures and no answer only", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: { status: 429, json: { ...sqlFailures.parser.body, errors: [{ code: 10000, message: "Rate limited" }] } },
    });
    expect(await failure(client(fake.fetch).query("SELECT id FROM t LIMIT 1"))).toMatchObject({ kind: "rate_limited" });
    expect(fake.requests).toHaveLength(1);
  });

  it("carries a rate limit's Retry-After, with the SQL, whether or not the body is an envelope", async () => {
    const bodies = [
      JSON.stringify({ ...sqlFailures.parser.body, errors: [{ code: 10000, message: "Rate limited" }] }),
      "<html/>",
    ];
    for (const body of bodies) {
      const fetch = async () => new Response(body, { status: 429, headers: { "retry-after": "30" } });
      expect(await failure(client(fetch).query("SELECT id FROM t LIMIT 1"))).toMatchObject({
        kind: "rate_limited",
        status: 429,
        retryAfterMs: 30_000,
        sql: "SELECT id FROM t LIMIT 1",
      });
    }
  });

  it("holds queries to the concurrency cap", async () => {
    let inFlight = 0;
    let peak = 0;
    const fake = fakeFetch({
      method: "POST",
      url: URL,
      reply: async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 5));
        inFlight -= 1;
        return { json: querySuccess };
      },
    });
    const sql = client(fake.fetch, { concurrency: 3 });
    await Promise.all(Array.from({ length: 20 }, (_, i) => sql.query(`SELECT ${i} FROM t LIMIT 1`)));
    expect(peak).toBe(3);
    expect(fake.requests).toHaveLength(20);
  });

  it("bounds every query: a response past the byte guard is cut off", async () => {
    const big = {
      ...querySuccess,
      result: { ...querySuccess.result, rows: Array.from({ length: 2000 }, (_, i) => ({ id: `row-${i}` })) },
    };
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: big } });
    const error = await failure(client(fake.fetch, { maxResponseBytes: 4096 }).query("SELECT id FROM probe.events"));
    expect(error.kind).toBe("too_large");
    expect(error.message).toContain("4096-byte guard");
  });

  it("refuses to run without a finite byte guard", () => {
    expect(() => client(fakeFetch().fetch, { maxResponseBytes: Number.POSITIVE_INFINITY })).toThrow(BasinError);
  });

  it("refuses a hostile body: an unexpected key, a wrong type, a non-envelope", async () => {
    const bodies = [
      { ...querySuccess, result: { ...querySuccess.result, extra: true } },
      { ...querySuccess, result: { ...querySuccess.result, rows: "DROP TABLE" } },
      { result: querySuccess.result },
      "not json at all",
    ];
    for (const body of bodies) {
      const fake = fakeFetch({
        method: "POST",
        url: URL,
        reply: typeof body === "string" ? { text: body } : { json: body },
      });
      expect((await failure(client(fake.fetch).query("SELECT id FROM t LIMIT 1"))).kind).toBe("invalid_response");
    }
  });

  it("consults the cache hook with the compiled SQL, values inlined, before sending", async () => {
    const fake = fakeFetch({ method: "POST", url: URL, reply: { json: querySuccess } });
    const keys: string[] = [];
    const store = new Map<string, SqlResult>();
    const cache: QueryCache = {
      get: (sql) => {
        keys.push(sql);
        return store.get(sql);
      },
      set: (sql, result) => void store.set(sql, result),
    };
    const sql = client(fake.fetch, { cache });
    const text = "SELECT id FROM t WHERE ts < TIMESTAMP '2026-11-01T00:00:00.000Z' LIMIT 5";
    const first = await sql.query(text);
    const second = await sql.query(text);
    expect(keys).toEqual([text, text]);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.rows).toEqual(first.rows);
    expect(fake.requests).toHaveLength(1);
  });
});
