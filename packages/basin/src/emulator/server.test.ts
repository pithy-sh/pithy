// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { createSqlClient } from "../sql/client";
import { MAX_INGEST_BYTES } from "../write/insert";
import { emulatorHandler, MAX_BODY_BYTES } from "./server";
import { BasinStore } from "./store";
import type { LocalStream } from "./versions";

const ACCOUNT = "local";
const BUCKET = "local";
const TOKEN = "emulator-token";
const STREAM = "a".repeat(32);
const stream: LocalStream = {
  table: "pageViews",
  namespace: "analytics",
  tableName: "page_views__abcd1234",
  fields: [
    { name: "page", type: "string", required: true },
    { name: "occurred_at", type: "timestamp", required: true },
  ],
};

let dir: string;
let store: BasinStore;
let server: Server;
let origin: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "basin-server-"));
  store = await BasinStore.open(join(dir, "local.duckdb"));
  server = createServer(
    emulatorHandler({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: TOKEN,
      store,
      streams: (id) => (id === STREAM ? stream : undefined),
      nonNullableColumns: () => ["page"],
      now: () => new Date("2026-12-01T12:00:00.000Z"),
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

const sql = () =>
  createSqlClient({ accountId: ACCOUNT, bucket: BUCKET, token: TOKEN, endpoint: origin, sleep: async () => {} });

const ingest = (rows: unknown, token = TOKEN) =>
  fetch(`${origin}/ingest/${STREAM}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(rows),
  });

async function failure(promise: Promise<unknown>): Promise<BasinError> {
  const thrown = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(BasinError);
  return thrown as BasinError;
}

describe("the ingest route", () => {
  it("answers as HTTP ingest does, committing every row it was sent", async () => {
    const response = await ingest([{ page: "/", occurred_at: "2026-12-01T11:00:00.000Z" }]);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, result: { committed: 1 } });
    expect(await store.hasTable("analytics", "page_views__abcd1234")).toBe(true);
  });

  it("refuses a stream it does not know, a body that is not an array of rows, and a wrong token", async () => {
    const unknown = await fetch(`${origin}/ingest/${"b".repeat(32)}`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      body: "[]",
    });
    expect(unknown.status).toBe(404);
    expect((await ingest({ page: "/" })).status).toBe(400);
    expect((await ingest([{ page: "/" }], "wrong")).status).toBe(401);
  });

  it("takes every batch insert() sends, and refuses a body larger than one ingest request carries", async () => {
    expect(MAX_INGEST_BYTES).toBeLessThanOrEqual(MAX_BODY_BYTES);
    const response = await ingest([{ page: "x".repeat(MAX_BODY_BYTES), occurred_at: "2026-12-01T11:00:00.000Z" }]);
    expect(response.status).toBe(413);
  });
});

describe("the SQL route", () => {
  it("answers the Basin SQL contract, so the package's own client reads it", async () => {
    await ingest([
      { page: "/a", occurred_at: "2026-12-01T11:00:00.000Z" },
      { page: "/b", occurred_at: "2026-12-01T11:30:00.000Z" },
    ]);
    const result = await sql().query(
      'select "page", "occurred_at", "__ingest_ts" from "analytics"."page_views__abcd1234" order by "page"',
    );
    expect(result.rows).toEqual([
      { page: "/a", occurred_at: "2026-12-01T11:00:00.000000Z", __ingest_ts: "2026-12-01T12:00:00.000000Z" },
      { page: "/b", occurred_at: "2026-12-01T11:30:00.000000Z", __ingest_ts: "2026-12-01T12:00:00.000000Z" },
    ]);
    expect(result.columns[1]).toEqual({
      name: "occurred_at",
      descriptor: { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: true },
    });
    expect(result.requestId).toMatch(/^emulator-/);
    expect(result.bytesScanned).toBe(0);
  });

  it("refuses what kysely-basin's guard refuses, as Basin's feature guard", async () => {
    await ingest([{ page: "/", occurred_at: "2026-12-01T11:00:00.000Z" }]);
    const refused = await failure(sql().query('select unnest(["page"]) from "analytics"."page_views__abcd1234"'));
    expect(refused.kind).toBe("guard");
    expect(refused.status).toBe(400);
    expect(refused.code).toBe(40003);
  });

  it("lets NOT IN (subquery) through against a column a table requires, and refuses it against any other", async () => {
    await ingest([{ page: "/a", occurred_at: "2026-12-01T11:00:00.000Z" }]);
    const table = '"analytics"."page_views__abcd1234"';
    const allowed = await sql().query(
      `select "page" from ${table} where "page" not in (select "page" from ${table} where "page" = '/b')`,
    );
    expect(allowed.rows).toEqual([{ page: "/a" }]);
    const refused = await failure(
      sql().query(`select "page" from ${table} where "occurred_at" not in (select "occurred_at" from ${table})`),
    );
    expect(refused.kind).toBe("guard");
    expect(refused.code).toBe(40003);
  });

  it("reads its own tables and no file on the machine, as Basin reads tables only", async () => {
    const file = join(dir, "secret.csv");
    writeFileSync(file, "secret,value\nkey,hunter2\n");
    for (const from of [`'${file}'`, `"${file}"`]) {
      const refused = await failure(sql().query(`select * from ${from}`));
      expect(refused.message).not.toContain("hunter2");
      expect(refused.status).toBeGreaterThanOrEqual(400);
    }
  });

  it("answers a missing table as Basin's 404, which the runtime reads as a version not yet created", async () => {
    await ingest([{ page: "/", occurred_at: "2026-12-01T11:00:00.000Z" }]);
    const missing = await failure(sql().query('select * from "analytics"."page_views__00000000"'));
    expect(missing.kind).toBe("not_found");
    expect(missing.message).toContain('iceberg table not found "analytics.page_views__00000000"');
  });

  it("answers a planner failure as Basin's invalid query", async () => {
    await ingest([{ page: "/", occurred_at: "2026-12-01T11:00:00.000Z" }]);
    const refused = await failure(sql().query('select "nosuch" from "analytics"."page_views__abcd1234"'));
    expect(refused.kind).toBe("query");
    expect(refused.code).toBe(40004);
  });

  it("refuses a wrong token, another account or bucket, and a warehouse that is not this one's", async () => {
    const wrongToken = createSqlClient({ accountId: ACCOUNT, bucket: BUCKET, token: "x", endpoint: origin });
    expect((await failure(wrongToken.query("select 1 from a.b"))).kind).toBe("auth");
    const otherBucket = createSqlClient({ accountId: ACCOUNT, bucket: "other", token: TOKEN, endpoint: origin });
    expect((await failure(otherBucket.query("select 1 from a.b"))).kind).toBe("not_found");
    const response = await fetch(`${origin}/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ warehouse: "else_where", query: "select 1 from a.b" }),
    });
    expect(response.status).toBe(400);
    const malformed = await fetch(`${origin}/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}` },
      body: "not json",
    });
    expect(malformed.status).toBe(400);
  });
});

describe("anything else", () => {
  it("is not found", async () => {
    const response = await fetch(`${origin}/elsewhere`, { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(response.status).toBe(404);
  });
});
