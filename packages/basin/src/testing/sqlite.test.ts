// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { manifest } from "./exampleTables";
import { sqliteBasin, toSqlite } from "./sqlite";

const open = () => new DatabaseSync(":memory:");

describe("toSqlite", () => {
  it("reads a timestamp literal as its ISO string", () => {
    expect(toSqlite(`select 1 from t where at >= TIMESTAMP '2026-11-01T00:00:00.000Z'`)).toBe(
      `select 1 from t where at >= '2026-11-01T00:00:00.000Z'`,
    );
  });

  it("rewrites a QUALIFY inside a subquery as a filtered row number, leaving what is around it alone", () => {
    expect(
      toSqlite(
        `select "a" from (select "t"."a", "t"."b" from (select 1) as "t" qualify row_number() over (partition by "t"."a" order by "t"."b" desc) = 1) as "t" where "b" > 1`,
      ),
    ).toBe(
      `select "a" from (select * from (select "t"."a", "t"."b", row_number() over (partition by "t"."a" order by "t"."b" desc) as "__row" from (select 1) as "t") where "__row" = 1) as "t" where "b" > 1`,
    );
  });

  it("rewrites a QUALIFY at the top level, and ignores the word inside a literal", () => {
    expect(toSqlite(`select "a" from t where "c" = ' qualify ' qualify row_number() over (order by "a") = 1`)).toBe(
      `select * from (select "a", row_number() over (order by "a") as "__row" from t where "c" = ' qualify ') where "__row" = 1`,
    );
  });

  it("refuses a QUALIFY it cannot run", () => {
    expect(() => toSqlite(`select a from t qualify row_number() over (order by a) <= 2`)).toThrow(/only QUALIFY … = 1/);
  });
});

describe("sqliteBasin", () => {
  it("holds every version table of a manifest and runs a compiled query against what landed", async () => {
    const basin = sqliteBasin(manifest, open);
    basin.land("sessions__5e550002", [
      {
        tenant_id: "acme",
        session_id: "s1",
        started_at: new Date("2026-11-01T10:00:00.000Z"),
        page_views: 2,
        __ingest_ts: new Date("2026-11-01T10:30:00.000Z"),
      },
    ]);
    const result = await basin.client.query(
      `select "session_id", "page_views", "exit_page" from "analytics"."sessions__5e550002" where "started_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`,
    );
    expect(result.rows).toEqual([{ session_id: "s1", page_views: 2, exit_page: null }]);
    expect(basin.queries).toHaveLength(1);
  });

  it("answers a missing table as Basin does", async () => {
    const basin = sqliteBasin(manifest, open);
    const failure = await basin.client.query(`select 1 from "analytics"."nope"`).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(BasinError);
    expect(failure).toMatchObject({ kind: "not_found" });
  });

  it("refuses rows for a table the manifest does not name", () => {
    expect(() => sqliteBasin(manifest, open).land("nope", [])).toThrow(/not a version table/);
  });
});
