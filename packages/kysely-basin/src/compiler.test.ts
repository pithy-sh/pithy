// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Generated, Kysely, sql } from "kysely";
import { describe, expect, it, vi } from "vitest";
import { BasinDialect } from "./dialect";
import { BasinSqlError } from "./error";
import { qualify } from "./qualify";

interface Database {
  "analytics.page_views": {
    tenant_id: string;
    session_id: string;
    page: string;
    page_type: string;
    occurred_at: Date;
    duration_ms: number;
  };
  "analytics.clicks": {
    tenant_id: string;
    session_id: string;
    element: string;
    occurred_at: Date;
    id: Generated<number>;
  };
}

const db = new Kysely<Database>({
  dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
});

const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-02T00:00:00.000Z");

describe("BasinQueryCompiler", () => {
  it("inlines every value, so the compiled SQL is the one string Basin receives", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select(["page"])
      .where("tenant_id", "=", "acme")
      .where("occurred_at", ">=", from)
      .where("occurred_at", "<", to)
      .compile();
    expect(query.sql).toBe(
      `select "page" from "analytics"."page_views" where "tenant_id" = 'acme' and "occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z' and "occurred_at" < TIMESTAMP '2026-11-02T00:00:00.000Z'`,
    );
    expect(query.parameters).toEqual([]);
  });

  it("inlines a value a raw fragment carries, escaped", () => {
    const query = sql`select ${"it's"} as v`.compile(db);
    expect(query.sql).toBe(`select 'it''s' as v`);
  });

  it("compiles an inner and a left join", () => {
    const query = db
      .selectFrom("analytics.page_views as pv")
      .innerJoin("analytics.clicks as c", "c.session_id", "pv.session_id")
      .leftJoin("analytics.clicks as c2", "c2.session_id", "pv.session_id")
      .select(["pv.page", "c.element"])
      .compile();
    expect(query.sql).toBe(
      `select "pv"."page", "c"."element" from "analytics"."page_views" as "pv" inner join "analytics"."clicks" as "c" on "c"."session_id" = "pv"."session_id" left join "analytics"."clicks" as "c2" on "c2"."session_id" = "pv"."session_id"`,
    );
  });

  it("compiles a CTE", () => {
    const query = db
      .with("recent", (qb) => qb.selectFrom("analytics.page_views").select(["session_id", "page"]))
      .selectFrom("recent")
      .select("page")
      .compile();
    expect(query.sql).toBe(
      `with "recent" as (select "session_id", "page" from "analytics"."page_views") select "page" from "recent"`,
    );
  });

  it("compiles GROUPING SETS", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select(["page", "page_type", (eb) => eb.fn.countAll<number>().as("views")])
      .groupBy(sql`grouping sets ((${sql.ref("page")}), (${sql.ref("page_type")}), ())`)
      .compile();
    expect(query.sql).toBe(
      `select "page", "page_type", count(*) as "views" from "analytics"."page_views" group by grouping sets (("page"), ("page_type"), ())`,
    );
  });

  it("compiles an inline window function", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select((eb) => [
        "page",
        eb.fn
          .agg<number>("row_number")
          .over((ob) => ob.partitionBy("session_id").orderBy("occurred_at", "desc"))
          .as("rn"),
      ])
      .compile();
    expect(query.sql).toBe(
      `select "page", row_number() over(partition by "session_id" order by "occurred_at" desc) as "rn" from "analytics"."page_views"`,
    );
  });

  it("compiles a set operation", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select("session_id")
      .unionAll(db.selectFrom("analytics.clicks").select("session_id"))
      .compile();
    expect(query.sql).toBe(
      `select "session_id" from "analytics"."page_views" union all select "session_id" from "analytics"."clicks"`,
    );
  });

  it("compiles INTERSECT and EXCEPT", () => {
    const intersect = db
      .selectFrom("analytics.page_views")
      .select("session_id")
      .intersect(db.selectFrom("analytics.clicks").select("session_id"))
      .compile();
    expect(intersect.sql).toContain(" intersect select ");
    const except = db
      .selectFrom("analytics.page_views")
      .select("session_id")
      .except(db.selectFrom("analytics.clicks").select("session_id"))
      .compile();
    expect(except.sql).toContain(" except select ");
  });

  it("compiles OFFSET with LIMIT", () => {
    const query = db.selectFrom("analytics.page_views").select("page").orderBy("page").limit(20).offset(40).compile();
    expect(query.sql).toBe(`select "page" from "analytics"."page_views" order by "page" limit 20 offset 40`);
  });

  it("compiles DISTINCT ON", () => {
    const query = db.selectFrom("analytics.page_views").distinctOn("session_id").select("page").compile();
    expect(query.sql).toBe(`select distinct on ("session_id") "page" from "analytics"."page_views"`);
  });

  it("compiles an IN list from a JS array", () => {
    const query = db.selectFrom("analytics.page_views").select("page").where("page_type", "in", ["a", "b"]).compile();
    expect(query.sql).toBe(`select "page" from "analytics"."page_views" where "page_type" in ('a', 'b')`);
  });

  it("quotes an identifier that holds a double quote", () => {
    const query = sql`select ${sql.ref('we"ird')}`.compile(db);
    expect(query.sql).toBe(`select "we""ird"`);
  });
});

function refusal(compile: () => unknown): BasinSqlError {
  try {
    compile();
  } catch (error) {
    if (error instanceof BasinSqlError) return error;
    throw error;
  }
  throw new Error("expected the compiler to refuse the query");
}

describe("BasinQueryCompiler never emits what Basin refuses", () => {
  it("refuses fetch(), which Basin answers with FETCH clause is not supported yet, and points to limit()", () => {
    const error = refusal(() =>
      db.selectFrom("analytics.page_views").select("page").orderBy("page").fetch(1).compile(),
    );
    expect(error.construct).toBe("FETCH");
    expect(error.message).toContain("FETCH");
    expect(error.message).toContain("limit()");
  });

  it("refuses top(), which Basin answers with invalid query: TOP, and points to limit()", () => {
    const error = refusal(() => db.selectFrom("analytics.page_views").top(1).select("page").compile());
    expect(error.construct).toBe("TOP");
    expect(error.message).toContain("TOP");
    expect(error.message).toContain("limit()");
  });
});

describe("explain", () => {
  function capture() {
    const execute = vi.fn(async (_sql: string) => ({ rows: [] }));
    return { execute, db: new Kysely<Database>({ dialect: new BasinDialect({ execute }) }) };
  }

  const query = (target: Kysely<Database>) => target.selectFrom("analytics.page_views").select("page");

  it("compiles explain() to EXPLAIN", async () => {
    const { execute, db } = capture();
    await query(db).explain();
    expect(execute.mock.calls[0]?.[0]).toBe(`explain select "page" from "analytics"."page_views"`);
  });

  it('compiles explain("json") to Basin\'s EXPLAIN FORMAT JSON, never the parenthesized form Basin fails on', async () => {
    const { execute, db } = capture();
    await query(db).explain("json");
    expect(execute.mock.calls[0]?.[0]).toBe(`explain format json select "page" from "analytics"."page_views"`);
  });

  it.each([
    ["an analyze option", undefined, sql`analyze`, "EXPLAIN ANALYZE"],
    ["an analyze option beside a format", "json" as const, sql`analyze`, "EXPLAIN ANALYZE"],
    ["a verbose option", undefined, sql`verbose`, "EXPLAIN VERBOSE"],
    ["any other option", undefined, sql`costs off`, "EXPLAIN options"],
  ])("refuses %s, sending nothing", async (_label, format, options, construct) => {
    const { execute, db } = capture();
    const failure = await query(db)
      .explain(format, options)
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(BasinSqlError);
    expect((failure as BasinSqlError).construct).toBe(construct);
    expect(execute).not.toHaveBeenCalled();
  });

  it("refuses a format other than json", async () => {
    const { execute, db } = capture();
    const failure = await query(db)
      .explain("xml")
      .catch((error: unknown) => error);
    expect((failure as BasinSqlError).construct).toBe("EXPLAIN FORMAT XML");
    expect(execute).not.toHaveBeenCalled();
  });
});

describe("qualify", () => {
  const rowNumber = sql<number>`row_number() over (partition by ${sql.ref("session_id")} order by ${sql.ref("occurred_at")} desc)`;

  it("compiles QUALIFY after HAVING and before ORDER BY and LIMIT", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select(["session_id", "page"])
      .modifyEnd(qualify(sql`${rowNumber} = 1`))
      .orderBy("page")
      .limit(10)
      .compile();
    expect(query.sql).toBe(
      `select "session_id", "page" from "analytics"."page_views" qualify row_number() over (partition by "session_id" order by "occurred_at" desc) = 1 order by "page" limit 10`,
    );
  });

  it("keeps HAVING ahead of QUALIFY", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select(["session_id", (eb) => eb.fn.countAll<number>().as("n")])
      .groupBy("session_id")
      .having((eb) => eb.fn.countAll(), ">", 1)
      .modifyEnd(qualify(sql`${sql.ref("n")} > ${2}`))
      .compile();
    expect(query.sql).toBe(
      `select "session_id", count(*) as "n" from "analytics"."page_views" group by "session_id" having count(*) > 1 qualify "n" > 2`,
    );
  });

  it("joins two conditions with AND", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .select("page")
      .modifyEnd(qualify(sql`${rowNumber} = 1`))
      .modifyEnd(qualify(sql`${sql.ref("page")} <> ${"home"}`))
      .compile();
    expect(query.sql).toMatch(/ qualify \(row_number\(\).* = 1\) and \("page" <> 'home'\)$/);
  });

  it("parenthesizes each of several conditions, so an OR inside one keeps its meaning", () => {
    const query = db
      .selectFrom("analytics.page_views")
      .selectAll()
      .modifyEnd(qualify(sql`a = 1 or b = 2`))
      .modifyEnd(qualify(sql`c = 3`))
      .compile();
    expect(query.sql).toBe(`select * from "analytics"."page_views" qualify (a = 1 or b = 2) and (c = 3)`);
  });

  it("places QUALIFY inside a subquery's own parentheses", () => {
    const inner = db
      .selectFrom("analytics.page_views")
      .select("page")
      .modifyEnd(qualify(sql`${rowNumber} = 1`))
      .as("latest");
    const query = db.selectFrom(inner).select("latest.page").compile();
    expect(query.sql).toBe(
      `select "latest"."page" from (select "page" from "analytics"."page_views" qualify row_number() over (partition by "session_id" order by "occurred_at" desc) = 1) as "latest"`,
    );
  });
});
