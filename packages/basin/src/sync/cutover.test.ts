// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { fakeFetch } from "../testing/fakeFetch";
import { ACCOUNT, BUCKET, ingestCommitted, sqlFailures } from "../testing/probe";
import { awaitMarker, type CutoverProbe, createCutoverProbe } from "./cutover";

const SQL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const count = (n: number) => ({
  result: {
    request_id: "r",
    schema: [{ name: "n", descriptor: { type: { name: "int64" }, nullable: false } }],
    rows: [{ n }],
    metrics: { r2_requests_count: 0, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
  },
  success: true,
  errors: [],
  messages: [],
});

describe("createCutoverProbe", () => {
  it("sends the marker wrapped as { value } with the token", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: "https://s1.ingest.cloudflare.com",
      reply: { json: ingestCommitted(1) },
    });
    const probe = createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "send-token", fetch: fake.fetch });
    await probe.send("https://s1.ingest.cloudflare.com", { __basin_marker: "m-1" });
    expect(fake.requests[0]?.body).toEqual([{ value: { __basin_marker: "m-1" } }]);
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer send-token");
  });

  it("refuses a marker ingest refused", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: "https://s1.ingest.cloudflare.com",
      reply: { status: 401, json: {} },
    });
    const probe = createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: fake.fetch });
    await expect(probe.send("https://s1.ingest.cloudflare.com", {})).rejects.toMatchObject({ kind: "auth" });
  });

  it("carries a rate limit's Retry-After on a marker ingest refused", async () => {
    const fetch = async () => new Response("", { status: 429, headers: { "retry-after": "5" } });
    const probe = createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch });
    await expect(probe.send("https://s1.ingest.cloudflare.com", {})).rejects.toMatchObject({
      kind: "rate_limited",
      retryAfterMs: 5000,
    });
  });

  it("looks for the marker in a version's table, and reads a table not there yet as not landed", async () => {
    const fake = fakeFetch(
      { method: "POST", url: SQL, reply: { json: count(1) } },
      {
        method: "POST",
        url: SQL,
        reply: (request) =>
          String((request.body as { query: string }).query).includes("v2")
            ? { status: sqlFailures.tableMissing.status, json: sqlFailures.tableMissing.body }
            : { json: count(1) },
      },
    );
    const probe = createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: fake.fetch });
    expect(await probe.landed("analytics", "events__v1", "m-1")).toBe(true);
    expect(await probe.landed("analytics", "events__v2", "m-1")).toBe(false);
    expect((fake.requests[0]?.body as { query: string } | undefined)?.query).toBe(
      `SELECT count(*) AS n FROM "analytics"."events__v1" WHERE "__basin_marker" = 'm-1'`,
    );
  });

  it("refuses a marker that could break out of its literal", async () => {
    const probe = createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: fakeFetch().fetch });
    await expect(probe.landed("a", "b", "x' OR 1=1 --")).rejects.toBeInstanceOf(BasinError);
  });
});

describe("awaitMarker", () => {
  function clocked(landsAt: Record<string, number>) {
    let now = 0;
    const probe: CutoverProbe = {
      send: async () => undefined,
      landed: async (_namespace, table) => now >= (landsAt[table] ?? Number.POSITIVE_INFINITY),
    };
    return {
      probe,
      now: () => now,
      sleep: async (ms: number) => {
        now += ms;
      },
    };
  }

  it("returns no table once the marker has landed in every one", async () => {
    const clock = clocked({ v1: 30_000, v2: 90_000 });
    const left = await awaitMarker({
      ...clock,
      namespace: "a",
      tables: ["v1", "v2"],
      marker: "m",
      timeoutMs: 600_000,
      intervalMs: 15_000,
    });
    expect(left).toEqual([]);
    expect(clock.now()).toBe(90_000);
  });

  it("gives up at the timeout, naming the tables the marker never reached", async () => {
    const clock = clocked({ v1: 0 });
    const left = await awaitMarker({
      ...clock,
      namespace: "a",
      tables: ["v1", "v2"],
      marker: "m",
      timeoutMs: 60_000,
      intervalMs: 15_000,
    });
    expect(left).toEqual(["v2"]);
    expect(clock.now()).toBe(60_000);
  });
});
