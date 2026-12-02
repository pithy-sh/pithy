// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Compilable, Kysely, PostgresDialect, type RawBuilder, sql } from "kysely";
import { describe, expect, it } from "vitest";
import { BasinDialect } from "../dialect";
import { BasinSqlError } from "../error";
import { qualify } from "../qualify";
import { UnsupportedSyntaxPlugin } from "./unsupportedSyntax";

interface Database {
  events: { tenant_id: string; session_id: string; kind: string; score: number | null; occurred_at: Date };
  sessions: { tenant_id: string; session_id: string; started_at: Date };
}

const plugin = new UnsupportedSyntaxPlugin({ nonNullableColumns: ["tenant_id", "kind"] });
const db = new Kysely<Database>({
  dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
  plugins: [plugin],
});

type Query = Compilable | RawBuilder<unknown>;

function compile(query: Query): void {
  if ("isRawBuilder" in query) query.compile(db);
  else query.compile();
}

function refusal(query: Query): BasinSqlError {
  try {
    compile(query);
  } catch (error) {
    if (error instanceof BasinSqlError) return error;
    throw error;
  }
  throw new Error("expected the guard to refuse the query");
}

function expectRefused(query: Query, construct: string): void {
  const error = refusal(query);
  expect(error.construct).toBe(construct);
  expect(error.message).toContain(construct);
}

describe("UnsupportedSyntaxPlugin refuses", () => {
  describe("DDL and DML", () => {
    it.each([
      [
        "INSERT",
        () =>
          db
            .insertInto("events")
            .values({ tenant_id: "a", session_id: "s", kind: "k", score: 1, occurred_at: new Date(0) }),
      ],
      ["UPDATE", () => db.updateTable("events").set({ kind: "x" })],
      ["DELETE", () => db.deleteFrom("events")],
      [
        "MERGE",
        () =>
          db
            .mergeInto("events")
            .using("sessions", "sessions.session_id", "events.session_id")
            .whenMatched()
            .thenDelete(),
      ],
      ["CREATE", () => db.schema.createTable("t").addColumn("a", "integer")],
      ["DROP", () => db.schema.dropTable("events")],
      ["ALTER", () => db.schema.alterTable("events").addColumn("b", "integer")],
      ["TRUNCATE", () => sql`truncate table events`],
      ["INSERT", () => sql`with x as (select 1) insert into events select * from x`],
    ])("%s", (construct, build) => {
      expectRefused(build() as Query, construct);
    });
  });

  it("a named WINDOW clause", () => {
    expectRefused(sql`select sum(score) over w from events window w as (partition by session_id)`, "WINDOW");
  });

  it("a window referenced by name in OVER", () => {
    expectRefused(sql`select sum(score) over w from events`, "WINDOW");
  });

  it("UNNEST, from the function builder", () => {
    expectRefused(
      db.selectFrom("events").select((eb) => eb.fn("unnest", [eb.ref("kind")]).as("k")),
      "UNNEST",
    );
  });

  it("UNNEST, in raw SQL", () => {
    expectRefused(db.selectFrom(sql`unnest(${[1, 2].length})`.as("u")).selectAll(), "UNNEST");
  });

  it("PIVOT", () => {
    expectRefused(sql`select * from events pivot (sum(score) for kind in ('a', 'b'))`, "PIVOT");
  });

  it("UNPIVOT", () => {
    expectRefused(sql`select * from events unpivot (score for kind in (a, b))`, "UNPIVOT");
  });

  it.each(["EXCLUDE", "EXCEPT", "REPLACE", "RENAME", "ILIKE"])("the wildcard modifier * %s", (modifier) => {
    expectRefused(sql`select * ${sql.raw(modifier)} (kind) from events`, `* ${modifier}`);
  });

  it("a qualified wildcard modifier", () => {
    expectRefused(sql`select e.* exclude (kind) from events e`, "* EXCLUDE");
  });

  it("a parenthesized join", () => {
    expectRefused(
      sql`select * from (events e join sessions s on e.session_id = s.session_id) join events f on f.session_id = s.session_id`,
      "nested join",
    );
  });

  it("a join nested inside a parenthesized derived table", () => {
    expectRefused(sql`select * from ((select 1 as a) x join sessions s on true)`, "nested join");
  });

  it.each([
    [
      "an inner lateral join",
      () =>
        db
          .selectFrom("events as e")
          .innerJoinLateral(
            (eb) => eb.selectFrom("sessions").select("session_id").as("s"),
            (join) => join.onTrue(),
          )
          .selectAll(),
    ],
    [
      "a left lateral join",
      () =>
        db
          .selectFrom("events as e")
          .leftJoinLateral(
            (eb) => eb.selectFrom("sessions").select("session_id").as("s"),
            (join) => join.onTrue(),
          )
          .selectAll(),
    ],
    [
      "a cross lateral join",
      () =>
        db
          .selectFrom("events as e")
          .crossJoinLateral((eb) => eb.selectFrom("sessions").select("session_id").as("s"))
          .selectAll(),
    ],
    ["a lateral subquery in raw SQL", () => sql`select * from events e, lateral (select 1) x`],
    ["CROSS APPLY", () => sql`select * from events e cross apply (select 1) x`],
    [
      "OUTER APPLY",
      () =>
        db
          .selectFrom("events as e")
          .outerApply((eb) => eb.selectFrom("sessions").select("session_id").as("s"))
          .selectAll(),
    ],
  ])("LATERAL: %s", (_label, build) => {
    expectRefused(build() as Query, "LATERAL");
  });

  it("PERCENTILE_DISC", () => {
    expectRefused(
      db
        .selectFrom("events")
        .select(sql<number>`percentile_disc(0.5) within group (order by ${sql.ref("score")})`.as("p")),
      "PERCENTILE_DISC",
    );
  });

  it("PERCENTILE_DISC from the aggregate builder", () => {
    expectRefused(
      db.selectFrom("events").select((eb) => eb.fn.agg("percentile_disc", [sql.lit(0.5)]).as("p")),
      "PERCENTILE_DISC",
    );
  });

  it("NOT IN against a column not declared non-nullable, naming the column", () => {
    const error = refusal(db.selectFrom("events").select("kind").where("score", "not in", [1, 2]));
    expect(error.construct).toBe("NOT IN");
    expect(error.message).toContain('"score"');
  });

  it("NOT IN written as NOT column IN", () => {
    expectRefused(
      db
        .selectFrom("events")
        .select("kind")
        .where((eb) => eb.not(eb("score", "in", [1, 2]))),
      "NOT IN",
    );
  });

  it("NOT IN written as NOT (column IN ...)", () => {
    expectRefused(
      db
        .selectFrom("events")
        .selectAll()
        .where((eb) => eb.not(eb.parens("score", "in", [1, 2]))),
      "NOT IN",
    );
  });

  it("NOT IN written as NOT ((expression IN ...))", () => {
    expectRefused(sql`select 1 from events where not ((coalesce(score, 0) in (1, 2)))`, "NOT IN");
  });

  it("NOT IN against an expression it cannot prove non-null", () => {
    expectRefused(sql`select 1 from events where coalesce(score, 0) + 1 not in (1, 2)`, "NOT IN");
  });
});

describe("UnsupportedSyntaxPlugin passes", () => {
  it.each([
    ["a plain select", () => db.selectFrom("events").select("kind").where("tenant_id", "=", "a")],
    [
      "a join to a subquery",
      () =>
        db
          .selectFrom("events as e")
          .innerJoin((eb) => eb.selectFrom("sessions").select("session_id").as("s"), "s.session_id", "e.session_id")
          .select("e.kind"),
    ],
    [
      "a CTE",
      () =>
        db
          .with("x", (qb) => qb.selectFrom("events").select("kind"))
          .selectFrom("x")
          .select("kind"),
    ],
    [
      "GROUPING SETS",
      () =>
        db
          .selectFrom("events")
          .select("kind")
          .groupBy(sql`grouping sets ((${sql.ref("kind")}), ())`),
    ],
    [
      "ROLLUP and CUBE",
      () =>
        db
          .selectFrom("events")
          .select("kind")
          .groupBy(sql`rollup (${sql.ref("kind")}), cube (${sql.ref("session_id")})`),
    ],
    [
      "an inline window",
      () =>
        db.selectFrom("events").select((eb) =>
          eb.fn
            .agg<number>("row_number")
            .over((ob) => ob.partitionBy("kind"))
            .as("rn"),
        ),
    ],
    [
      "QUALIFY",
      () => db.selectFrom("events").select("kind").modifyEnd(qualify(sql`row_number() over (partition by kind) = 1`)),
    ],
    [
      "EXCEPT as a set operation",
      () => db.selectFrom("events").selectAll().except(db.selectFrom("events").selectAll()),
    ],
    [
      "UNION ALL, ordered and limited",
      () =>
        db
          .selectFrom("events")
          .select("kind")
          .unionAll(db.selectFrom("events").select("kind"))
          .orderBy("kind")
          .limit(5)
          .offset(5),
    ],
    [
      "a correlated EXISTS",
      () =>
        db
          .selectFrom("events as e")
          .select("e.kind")
          .where((eb) =>
            eb.exists(
              eb.selectFrom("sessions as s").select("s.session_id").whereRef("s.session_id", "=", "e.session_id"),
            ),
          ),
    ],
    [
      "NOT EXISTS",
      () =>
        db
          .selectFrom("events as e")
          .select("e.kind")
          .where((eb) => eb.not(eb.exists(eb.selectFrom("sessions").select("session_id")))),
    ],
    [
      "NOT IN against a declared non-nullable column",
      () => db.selectFrom("events").select("kind").where("kind", "not in", ["a"]),
    ],
    [
      "NOT IN against a qualified non-nullable column",
      () => db.selectFrom("events as e").select("e.kind").where("e.tenant_id", "not in", ["a"]),
    ],
    ["IN against a nullable column", () => db.selectFrom("events").select("kind").where("score", "in", [1])],
    [
      "PERCENTILE_CONT",
      () =>
        db
          .selectFrom("events")
          .select(sql<number>`percentile_cont(0.5) within group (order by ${sql.ref("score")})`.as("p")),
    ],
    [
      "a string or quoted name that only looks like a refused word",
      () =>
        db
          .selectFrom("events")
          .select(sql<string>`'unnest pivot lateral'`.as("insert"))
          .where("kind", "=", "drop table"),
    ],
    ["a multiplication", () => db.selectFrom("events").select(sql<number>`score * 2`.as("double"))],
    ["DISTINCT ON", () => db.selectFrom("events").distinctOn("kind").select("kind")],
  ])("%s", (_label, build) => {
    expect(() => compile(build() as Query)).not.toThrow();
  });
});

describe("UnsupportedSyntaxPlugin on another dialect", () => {
  it("refuses the same query on a Kysely instance that is not Basin's", () => {
    const other = new Kysely<Database>({
      dialect: new PostgresDialect({ pool: {} as never }),
      plugins: [new UnsupportedSyntaxPlugin()],
    });
    expect(() =>
      other
        .selectFrom("events")
        .select((eb) => eb.fn("unnest", [eb.ref("kind")]).as("k"))
        .compile(),
    ).toThrow(BasinSqlError);
  });

  it("passes results through untouched", async () => {
    const result = { rows: [{ a: 1 }] };
    expect(await plugin.transformResult({ result, queryId: { queryId: "q" } })).toBe(result);
  });
});
