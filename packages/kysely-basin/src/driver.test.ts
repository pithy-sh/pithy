// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { Kysely, sql } from "kysely";
import { describe, expect, it, vi } from "vitest";
import { BasinDialect } from "./dialect";
import { BasinSqlError } from "./error";

interface Database {
  events: { tenant_id: string; n: number };
}

function stub(rows: Record<string, unknown>[] = []) {
  const execute = vi.fn(async (_sql: string, _options?: { signal?: AbortSignal }) => ({ rows }));
  return { execute, db: new Kysely<Database>({ dialect: new BasinDialect({ execute }) }) };
}

describe("BasinDriver", () => {
  it("hands the execute function one SQL string, values inlined, and returns its rows", async () => {
    const { execute, db } = stub([{ n: 3 }]);
    const rows = await db.selectFrom("events").select("n").where("tenant_id", "=", "acme").execute();
    expect(rows).toEqual([{ n: 3 }]);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0]?.[0]).toBe(`select "n" from "events" where "tenant_id" = 'acme'`);
  });

  it("runs queries concurrently rather than one at a time", async () => {
    let inFlight = 0;
    let peak = 0;
    const execute = async () => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return { rows: [] };
    };
    const db = new Kysely<Database>({ dialect: new BasinDialect({ execute }) });
    await Promise.all([1, 2, 3, 4].map(() => db.selectFrom("events").select("n").execute()));
    expect(peak).toBe(4);
  });

  it("passes the abort signal through", async () => {
    const { execute, db } = stub();
    const controller = new AbortController();
    await db.selectFrom("events").select("n").execute({ signal: controller.signal });
    expect(execute.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
  });

  it("wraps a failure in BasinSqlError, keeping Basin's code and the SQL", async () => {
    const execute = async () => {
      throw { errors: [{ code: 40004, message: "unknown column n" }] };
    };
    const db = new Kysely<Database>({ dialect: new BasinDialect({ execute }) });
    const failure = await db
      .selectFrom("events")
      .select("n")
      .execute()
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(BasinSqlError);
    expect((failure as BasinSqlError).code).toBe("40004");
    expect((failure as BasinSqlError).sql).toBe(`select "n" from "events"`);
  });

  it("keeps Basin's code from its real failure body, thrown with the status as the README's execute does", async () => {
    const body = {
      result: null,
      success: false,
      errors: [{ code: 40010, message: 'iceberg table not found "default.events"' }],
      messages: ['[40010] iceberg table not found "default.events"'],
    };
    const execute = async () => {
      throw { status: 404, body };
    };
    const db = new Kysely<Database>({ dialect: new BasinDialect({ execute }) });
    const failure = await db
      .selectFrom("events")
      .select("n")
      .execute()
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(BasinSqlError);
    expect((failure as BasinSqlError).code).toBe("40010");
    expect((failure as BasinSqlError).message).toContain("iceberg table not found");
  });

  it("refuses a transaction, which Basin SQL does not have", async () => {
    const { db } = stub();
    await expect(db.transaction().execute(async () => undefined)).rejects.toThrow(BasinSqlError);
  });

  it("refuses introspection, which Basin SQL does not offer", async () => {
    const { db } = stub();
    await expect(db.introspection.getTables()).rejects.toThrow(BasinSqlError);
    await expect(db.introspection.getSchemas()).rejects.toThrow(BasinSqlError);
  });

  it("streams by running the query once and yielding its rows", async () => {
    const { db } = stub([{ n: 1 }, { n: 2 }]);
    const seen: unknown[] = [];
    for await (const row of db.selectFrom("events").select("n").stream()) seen.push(row);
    expect(seen).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it("executes raw SQL through the same function", async () => {
    const { execute, db } = stub([{ one: 1 }]);
    const result = await sql<{ one: number }>`select 1 as one`.execute(db);
    expect(result.rows).toEqual([{ one: 1 }]);
    expect(execute.mock.calls[0]?.[0]).toBe("select 1 as one");
  });
});
