// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "kysely";
import { BasinSqlError } from "kysely-basin/src/error";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { createLocalDb, duckDbDialectClass } from "./local";
import { BasinStore } from "./store";

interface Database {
  "analytics.page_views__abcd1234": { tenant_id: string; page: string; occurred_at: Date };
}

const TABLE = "analytics.page_views__abcd1234";
const fields = [
  { name: "tenant_id", type: "string", required: true },
  { name: "page", type: "string", required: true },
  { name: "occurred_at", type: "timestamp", required: true },
] as const;

let dir: string;
let store: BasinStore;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "basin-local-"));
  store = await BasinStore.open(join(dir, "local.duckdb"));
  await store.append(
    { namespace: "analytics", table: "page_views__abcd1234", fields },
    [
      { tenant_id: "acme", page: "/a", occurred_at: "2026-12-01T10:00:00.000Z" },
      { tenant_id: "acme", page: "/b", occurred_at: "2026-12-02T10:00:00.000Z" },
      { tenant_id: "other", page: "/c", occurred_at: "2026-12-01T10:00:00.000Z" },
    ],
    new Date("2026-12-02T12:00:00.000Z"),
  );
});

afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("duckDbDialectClass", () => {
  it("loads kysely-duckdb's dialect", () => {
    expect(typeof duckDbDialectClass()).toBe("function");
  });
});

describe("createLocalDb", () => {
  it("compiles through kysely-duckdb and runs on the store, a timestamp coming back as a Date", async () => {
    const db = createLocalDb<Database>(store);
    const query = db
      .selectFrom(TABLE)
      .select(["page", "occurred_at"])
      .where("tenant_id", "=", "acme")
      .where("occurred_at", ">=", new Date("2026-12-02T00:00:00.000Z"));
    expect(query.compile().sql).toContain("?");
    expect(await query.execute()).toEqual([{ page: "/b", occurred_at: new Date("2026-12-02T10:00:00.000Z") }]);
    await db.destroy();
  });

  it("installs kysely-basin's syntax guard, so it refuses what Basin refuses", async () => {
    const db = createLocalDb<Database>(store);
    const refused = await db
      .selectFrom(TABLE)
      .select(sql<string>`unnest([page])`.as("p"))
      .execute()
      .catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(BasinSqlError);
    expect((refused as BasinSqlError).construct).toBe("UNNEST");
  });

  it("installs the required-predicate guard for the tables it is given", async () => {
    const db = createLocalDb<Database>(store, {
      tables: { [TABLE]: { tenantColumn: "tenant_id", timeColumn: "occurred_at" } },
    });
    const refused = await db
      .selectFrom(TABLE)
      .select("page")
      .execute()
      .catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(BasinSqlError);
    expect((refused as BasinSqlError).missing).toEqual(["tenant", "lower time bound", "upper time bound"]);
    const rows = await db
      .selectFrom(TABLE)
      .select("page")
      .where("tenant_id", "=", "acme")
      .where("occurred_at", ">=", new Date("2026-12-01T00:00:00.000Z"))
      .where("occurred_at", "<", new Date("2026-12-02T00:00:00.000Z"))
      .execute();
    expect(rows).toEqual([{ page: "/a" }]);
  });

  it("reads every tenant in one time-bounded query under a declared system job, and refuses one it does not declare", async () => {
    const db = createLocalDb<Database>(store, {
      tables: { [TABLE]: { tenantColumn: "tenant_id", timeColumn: "occurred_at" } },
      systemJobs: { "session-closure": { tenants: "all" } },
    });
    const query = () =>
      db
        .selectFrom(TABLE)
        .select(["tenant_id", "page"])
        .where("occurred_at", ">=", new Date("2026-12-01T00:00:00.000Z"))
        .where("occurred_at", "<", new Date("2026-12-02T00:00:00.000Z"))
        .orderBy("tenant_id");
    expect(await query().$systemJob("session-closure").execute()).toEqual([
      { tenant_id: "acme", page: "/a" },
      { tenant_id: "other", page: "/c" },
    ]);
    const plain = await query()
      .execute()
      .catch((error: unknown) => error);
    expect(plain).toBeInstanceOf(BasinSqlError);
    expect((plain as BasinSqlError).message).toContain(".$systemJob(name)");
    await expect(query().$systemJob("everything").execute()).rejects.toBeInstanceOf(BasinSqlError);
  });

  it("throws a BasinError when the engine refuses a query, classified as the SQL route classifies it", async () => {
    const db = createLocalDb<Record<string, { page: string }>>(store);
    const missing = await db
      .selectFrom("analytics.missing__00000000")
      .select("page")
      .execute()
      .catch((error: unknown) => error);
    expect(missing).toBeInstanceOf(BasinError);
    expect((missing as BasinError).kind).toBe("not_found");
    expect((missing as BasinError).status).toBe(404);
    expect((missing as BasinError).code).toBe(40010);
    expect((missing as BasinError).message).toContain('iceberg table not found "analytics.missing__00000000"');
    const unknown = await db
      .selectFrom(TABLE)
      .select(sql<string>`nosuch`.as("nosuch"))
      .execute()
      .catch((error: unknown) => error);
    expect(unknown).toBeInstanceOf(BasinError);
    expect((unknown as BasinError).kind).toBe("query");
    expect((unknown as BasinError).sql).toContain("nosuch");
  });

  it("reads no file on the machine through a path in FROM", async () => {
    const file = join(dir, "secret.csv");
    writeFileSync(file, "secret,value\nkey,hunter2\n");
    const db = createLocalDb<Database>(store);
    const refused = await sql`select * from ${sql.raw(`'${file}'`)}`.execute(db).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(BasinError);
  });

  it("is read-only, as Basin SQL is: no writes and no transactions", async () => {
    const db = createLocalDb<Database>(store);
    await expect(
      db.insertInto(TABLE).values({ tenant_id: "x", page: "/", occurred_at: new Date() }).execute(),
    ).rejects.toThrow(BasinSqlError);
    await expect(db.transaction().execute(async () => {})).rejects.toThrow(BasinError);
  });
});
