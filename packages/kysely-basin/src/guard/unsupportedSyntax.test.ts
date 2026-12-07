// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Compilable, Kysely, PostgresDialect, type RawBuilder, sql } from "kysely";
import { describe, expect, it, vi } from "vitest";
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

/** A Kysely instance for the live probe's SQL, which ran against `probe.events` and `probe.t`, whose `id` is never null. */
const probe = new Kysely<Record<string, never>>({
  dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
  plugins: [new UnsupportedSyntaxPlugin({ nonNullableColumns: ["id"] })],
});

function probeRefusal(text: string): BasinSqlError {
  try {
    sql.raw(text).compile(probe);
  } catch (error) {
    if (error instanceof BasinSqlError) return error;
    throw error;
  }
  throw new Error(`expected the guard to refuse: ${text}`);
}

function expectProbeRefused(text: string, construct: string): void {
  const error = probeRefusal(text);
  expect(error.construct).toBe(construct);
  expect(error.message).toContain(construct);
}

function expectProbePassed(text: string): void {
  expect(() => sql.raw(text).compile(probe)).not.toThrow();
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
      ["DELETE", () => sql`with x as (delete from events returning *) select * from x`],
      ["DELETE", () => sql`explain delete from events`],
      ["DELETE", () => sql`explain format json delete from events`],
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

  it.each([
    ["EXCLUDE", "SELECT * EXCLUDE (batch) FROM probe.events LIMIT 1"],
    ["EXCEPT", "SELECT * EXCEPT (batch) FROM probe.events LIMIT 1"],
    ["REPLACE", "SELECT * REPLACE (n + 1 AS n) FROM probe.events LIMIT 1"],
    ["RENAME", "SELECT * RENAME (n AS m) FROM probe.events LIMIT 1"],
    ["ILIKE", "SELECT * ILIKE '%id%' FROM probe.events LIMIT 1"],
  ])("the wildcard modifier * %s", (modifier, text) => {
    expectProbeRefused(text, `* ${modifier}`);
  });

  it("a qualified wildcard modifier", () => {
    expectRefused(sql`select e.* exclude (kind) from events e`, "* EXCLUDE");
  });

  it('a quoted qualified wildcard modifier: "t".* EXCEPT', () => {
    expectProbeRefused(`SELECT "t".* EXCEPT (batch) FROM probe.events "t"`, "* EXCEPT");
  });

  it("a wildcard modifier after DISTINCT ON (…)", () => {
    expectProbeRefused("SELECT DISTINCT ON (cat) * EXCLUDE (n) FROM probe.t", "* EXCLUDE");
  });

  it("a wildcard modifier after another select item", () => {
    expectProbeRefused("SELECT id, * EXCLUDE (batch) FROM probe.events", "* EXCLUDE");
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

  it("NOT IN (subquery) against a column not declared non-nullable, naming the column", () => {
    const error = refusal(
      db
        .selectFrom("events")
        .select("kind")
        .where("score", "not in", (eb) => eb.selectFrom("events").select("score")),
    );
    expect(error.construct).toBe("NOT IN");
    expect(error.message).toContain('"score"');
  });

  it("NOT IN (subquery) against a nullable column, from the probe", () => {
    expectProbeRefused("SELECT id FROM probe.t WHERE cat NOT IN (SELECT cat FROM probe.t WHERE id = 'r1')", "NOT IN");
  });

  it("NOT IN written as NOT column IN (subquery)", () => {
    expectRefused(
      db
        .selectFrom("events")
        .select("kind")
        .where((eb) => eb.not(eb("score", "in", eb.selectFrom("events").select("score")))),
      "NOT IN",
    );
  });

  it("NOT IN written as NOT (column IN (subquery))", () => {
    expectRefused(
      db
        .selectFrom("events")
        .selectAll()
        .where((eb) => eb.not(eb.parens("score", "in", eb.selectFrom("events").select("score")))),
      "NOT IN",
    );
  });

  it("NOT IN written as NOT ((expression IN (subquery)))", () => {
    expectRefused(sql`select 1 from events where not ((coalesce(score, 0) in (select score from events)))`, "NOT IN");
  });

  it("NOT IN (subquery) against an expression it cannot prove non-null", () => {
    expectRefused(sql`select 1 from events where coalesce(score, 0) + 1 not in (select score from events)`, "NOT IN");
  });

  it("NOT IN against a subquery wrapped in extra parentheses", () => {
    expectRefused(sql`select 1 from events where score not in ((select score from events))`, "NOT IN");
  });

  describe("what Basin refuses, from the probe's own SQL", () => {
    it.each([
      ["SELECT INTO", "SELECT id INTO probe.y FROM probe.events"],
      ["COPY", "COPY (SELECT id FROM probe.events) TO 'x.parquet'"],
      ["no table", "SELECT 1 AS x"],
      ["second statement", "SELECT count(*) FROM probe.events; SELECT 1 FROM probe.events"],
      [
        "WITH RECURSIVE",
        "WITH RECURSIVE r(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM r WHERE i < 3) SELECT r.i, e.id FROM r, probe.events e LIMIT 3",
      ],
      ["VALUES", "SELECT v.x, e.id FROM (VALUES (1),(2)) AS v(x) CROSS JOIN probe.events e LIMIT 2"],
      ["VALUES", "SELECT * FROM (VALUES (1)) AS v(x)"],
      ["EXPLAIN ANALYZE", "EXPLAIN ANALYZE SELECT count(*) FROM probe.events"],
      ["EXPLAIN ANALYZE", "EXPLAIN (ANALYZE) SELECT id FROM probe.t"],
      ["EXPLAIN VERBOSE", "EXPLAIN VERBOSE SELECT count(*) FROM probe.events WHERE batch = 'A'"],
      ["EXPLAIN (...)", "EXPLAIN (FORMAT JSON) SELECT id FROM probe.t"],
      ["SET", "SET datafusion.execution.batch_size = 10"],
      ["FETCH", "SELECT id FROM probe.events ORDER BY id FETCH FIRST 2 ROWS ONLY"],
      ["FETCH", `select "id" from "probe"."t" fetch next 1 rows only`],
      ["placeholder", "SELECT id FROM probe.events LIMIT $1"],
      ["placeholder", "SELECT count(*) AS c FROM probe.events WHERE id = $1"],
      ["FOR SYSTEM_TIME AS OF", "SELECT count(*) FROM probe.events FOR SYSTEM_TIME AS OF '2026-12-01T00:00:00Z'"],
      ["table function", "SELECT g.v FROM generate_series(1, 3) AS g(v), probe.events LIMIT 2"],
      ["table function", "SELECT e.id FROM probe.events e, generate_series(1, 3) AS g(v)"],
      ["table function", "SELECT e.id FROM probe.events e JOIN generate_series(1, 3) AS g(v) ON true"],
      ["information_schema", "SELECT table_name FROM information_schema.tables"],
      ["three-part name", "SELECT id FROM default.probe.events LIMIT 1"],
      ["SHOW TABLES without IN", "SHOW TABLES"],
      ["SHOW TABLES without IN", "SHOW TABLES LIKE 'in'"],
      ["EXPLAIN FORMAT TEXT", "EXPLAIN FORMAT TEXT SELECT id FROM probe.t"],
      ["EXPLAIN FORMAT TREE", "EXPLAIN FORMAT TREE SELECT id FROM probe.t"],
      ["EXPLAIN FORMAT INDENT", "EXPLAIN FORMAT INDENT SELECT id FROM probe.t"],
      ["EXPLAIN FORMAT XML", "EXPLAIN FORMAT XML SELECT id FROM probe.t"],
      ["EXPLAIN FORMAT GRAPHVIZ", "EXPLAIN FORMAT GRAPHVIZ SELECT id FROM probe.t"],
      ["IN list with a leading subquery", "SELECT id FROM probe.t WHERE n NOT IN ((SELECT max(n) FROM probe.t), 5)"],
      [
        "IN list with a leading subquery",
        "SELECT id FROM probe.t WHERE id NOT IN ((SELECT max(id) FROM probe.t), 'r1')",
      ],
      ["IN list with a leading subquery", "SELECT id FROM probe.t WHERE n IN ((SELECT max(n) FROM probe.t), 5)"],
      ["DELETE", "SELECT * FROM (DELETE FROM probe.t RETURNING *) s"],
      ["DELETE", "SELECT id FROM probe.t WHERE id IN (DELETE FROM probe.t RETURNING id)"],
      ["UPDATE", "SELECT id FROM probe.t WHERE EXISTS (UPDATE probe.t SET n=1 RETURNING 1)"],
      ["UPDATE", "SELECT id FROM probe.t WHERE n = (UPDATE probe.t SET n=1 RETURNING n)"],
      ["DELETE", "SELECT id FROM probe.t UNION ALL (DELETE FROM probe.t RETURNING id)"],
      ["DELETE", "WITH x AS ((DELETE FROM probe.t RETURNING *)) SELECT * FROM x"],
      ["DELETE", "WITH x AS (SELECT id FROM probe.t) (DELETE FROM probe.t)"],
      ["DELETE", "(DELETE FROM probe.t)"],
      ["INSERT", "SELECT * FROM (INSERT INTO probe.t VALUES (1) RETURNING *) s"],
      [
        "MERGE",
        "SELECT * FROM (MERGE INTO probe.t USING probe.u ON probe.t.id = probe.u.id WHEN MATCHED THEN DELETE) s",
      ],
      ["UPDATE", "SELECT * FROM (UPDATE probe.t SET n = 1) s"],
      ["CREATE", "SELECT * FROM (CREATE TABLE probe.x (a int)) s"],
      ["DELETE", "DESCRIBE DELETE FROM probe.t"],
      ["DELETE", "SHOW DELETE FROM probe.t"],
      ["PREPARE", "PREPARE p AS SELECT id FROM probe.t"],
      ["EXECUTE", "EXECUTE p"],
      ["DEALLOCATE", "DEALLOCATE p"],
      ["MATERIALIZED CTE", "WITH x AS MATERIALIZED (SELECT id FROM probe.t) SELECT * FROM x"],
      ["MATERIALIZED CTE", "WITH x AS NOT MATERIALIZED (SELECT id FROM probe.t) SELECT * FROM x"],
      ["TRUNCATE", "SELECT * FROM probe.t WHERE EXISTS (TRUNCATE probe.t)"],
      ["TRUNCATE", "SELECT * FROM probe.t WHERE EXISTS (TRUNCATE TABLE probe.t)"],
      ["GRANT", "SELECT * FROM probe.t WHERE EXISTS (GRANT SELECT ON probe.t TO x)"],
      ["REVOKE", "SELECT * FROM probe.t WHERE EXISTS (REVOKE ALL ON probe.t FROM x)"],
      ["COPY", "SELECT * FROM probe.t WHERE EXISTS (COPY probe.t TO 'x')"],
      ["COPY", "SELECT * FROM probe.t WHERE EXISTS (COPY (SELECT id FROM probe.t) TO 'x')"],
      ["DROP", "SELECT * FROM probe.t WHERE EXISTS (DROP TABLE probe.t)"],
      ["DELETE", "SELECT * FROM probe.t WHERE EXISTS (( DELETE FROM probe.t))"],
      ["DELETE", "SELECT * FROM probe.t WHERE EXISTS (/* c */ DELETE FROM probe.t)"],
      ["UPDATE", `SELECT * FROM probe.t WHERE EXISTS (UPDATE "probe"."t" SET n = 1)`],
      ["PREPARE", "SELECT * FROM probe.t WHERE EXISTS (PREPARE p AS SELECT id FROM probe.t)"],
      ["EXECUTE", "SELECT * FROM probe.t WHERE EXISTS (EXECUTE p)"],
      ["DEALLOCATE", "SELECT * FROM probe.t WHERE EXISTS (DEALLOCATE PREPARE p)"],
      ["TABLESAMPLE", "SELECT count(*) FROM probe.events TABLESAMPLE SYSTEM (10)"],
      ["TOP", "SELECT top(1) id FROM probe.t"],
      ["TOP", "SELECT TOP 1 id FROM probe.t"],
    ])("%s: %s", (construct, text) => {
      expectProbeRefused(text, construct);
    });

    it("a query whose only FROM is inside extract()", () => {
      expectProbeRefused("SELECT extract(year FROM now()) AS y", "no table");
    });

    it.each([
      ["CREATE", "CREATE TABLE probe.x (a int)"],
      ["DROP", "DROP TABLE probe.events"],
      ["INSERT", "INSERT INTO probe.events (id) VALUES ('x')"],
      ["UPDATE", "UPDATE probe.events SET n = 1"],
      ["DELETE", "DELETE FROM probe.events WHERE id = 'x'"],
      ["GRANT", "GRANT SELECT ON probe.events TO bob"],
      ["REVOKE", "REVOKE SELECT ON probe.events FROM bob"],
    ])("%s, where a statement starts: %s", (construct, text) => {
      expectProbeRefused(text, construct);
    });

    it("names the placeholder it found", () => {
      expect(probeRefusal("SELECT id FROM probe.events LIMIT $1").message).toContain("$1");
    });

    it("names the setting SET tried to change", () => {
      expect(probeRefusal("SET datafusion.execution.batch_size = 10").message).toContain(
        "datafusion.execution.batch_size",
      );
    });

    it("SET stats.enabled to anything but true or false", () => {
      expectProbeRefused("SET stats.enabled = 'maybe'", "SET");
    });
  });

  describe("what a builder emits and Basin refuses", () => {
    it("selectNoFrom(), which names no table", () => {
      expectRefused(
        db.selectNoFrom((eb) => eb.lit(1).as("x")),
        "no table",
      );
    });

    it("withRecursive()", () => {
      expectRefused(
        db
          .withRecursive("r", (qb) => qb.selectFrom("events").select("kind"))
          .selectFrom("r")
          .selectAll(),
        "WITH RECURSIVE",
      );
    });

    it('selectFrom("information_schema.tables")', () => {
      const catalog = new Kysely<{ "information_schema.tables": { table_name: string } }>({
        dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
        plugins: [plugin],
      });
      expectRefused(catalog.selectFrom("information_schema.tables").select("table_name"), "information_schema");
    });

    it("fetch(), through the guard on another dialect", () => {
      const other = new Kysely<Database>({
        dialect: new PostgresDialect({ pool: {} as never }),
        plugins: [new UnsupportedSyntaxPlugin()],
      });
      const error = (() => {
        try {
          other.selectFrom("events").select("kind").orderBy("kind").fetch(1).compile();
        } catch (caught) {
          return caught;
        }
        return undefined;
      })();
      expect(error).toBeInstanceOf(BasinSqlError);
      expect((error as BasinSqlError).construct).toBe("FETCH");
    });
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
      "NOT IN against a literal list on a nullable column, which Basin runs",
      () => db.selectFrom("events").select("kind").where("score", "not in", [1, 2]),
    ],
    [
      "NOT column IN a literal list on a nullable column",
      () =>
        db
          .selectFrom("events")
          .select("kind")
          .where((eb) => eb.not(eb("score", "in", [1, 2]))),
    ],
    [
      "NOT (column IN a literal list) on a nullable column",
      () =>
        db
          .selectFrom("events")
          .selectAll()
          .where((eb) => eb.not(eb.parens("score", "in", [1, 2]))),
    ],
    [
      "NOT IN (subquery) against a declared non-nullable column",
      () =>
        db
          .selectFrom("events")
          .select("kind")
          .where("kind", "not in", (eb) => eb.selectFrom("events").select("kind")),
    ],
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

  it('explain() and explain("json"), which compile to the forms Basin runs', async () => {
    const execute = vi.fn(async (_sql: string) => ({ rows: [] }));
    const guarded = new Kysely<Database>({ dialect: new BasinDialect({ execute }), plugins: [plugin] });
    await guarded.selectFrom("events").select("kind").explain();
    await guarded.selectFrom("events").select("kind").explain("json");
    expect(execute.mock.calls.map(([text]) => text)).toEqual([
      `explain select "kind" from "events"`,
      `explain format json select "kind" from "events"`,
    ]);
  });

  describe("probed and run by Basin", () => {
    it.each([
      ["a NOT IN literal list on a nullable column", "SELECT id FROM probe.t WHERE cat NOT IN ('a', 'b')"],
      ["a NOT IN literal list on a non-null column", "SELECT id FROM probe.t WHERE id NOT IN ('r1', 'r2')"],
      ["a NOT IN list holding a parenthesized negative", "SELECT id FROM probe.t WHERE n NOT IN (1, (-5))"],
      ["an IN list holding NULL", "SELECT id FROM probe.t WHERE cat IN ('a', NULL)"],
      ["a multiplication by replace()", "SELECT n * length(replace(id, 'r', 'x')) AS v FROM probe.t WHERE id = 'r1'"],
      ["n * replace(id, 'a', 'b')", "SELECT n * replace(id, 'a', 'b') FROM probe.t"],
      ["n * except_col", "SELECT n * except_col FROM probe.t"],
      ["Kysely's quoted output", `select "id" from "probe"."t" where "cat" = 'a' limit 1`],
      ["FROM inside substring(), which names no table", "SELECT substring(id FROM length(id)) AS s FROM probe.t"],
      ["IS DISTINCT FROM a function call", "SELECT id FROM probe.t WHERE cat IS DISTINCT FROM coalesce(id, 'x')"],
      [
        "a bracketed list inside a join's ON",
        "SELECT a.id FROM probe.t a JOIN probe.t b ON a.id = b.id AND [1, length(b.id)] = [1, 2]",
      ],
      ["a column aliased copy", "SELECT id AS copy FROM probe.t WHERE id = 'r1'"],
      ["a parenthesized column named delete", "SELECT id FROM probe.t WHERE (delete) = 1"],
      ["parenthesized columns named copy and grant", "SELECT (copy), (grant), (update) FROM probe.t"],
      ["a derived column list naming delete", "SELECT * FROM probe.t AS t (delete)"],
      ["array_agg over a column named copy", "SELECT array_agg(copy ORDER BY n) FROM probe.t"],
      ["array_agg over a column named grant", "SELECT array_agg(grant ORDER BY n) FROM probe.t"],
      ["substring of a column named copy", "SELECT substring(copy FROM 2) FROM probe.t"],
      ["substring … FOR of a column named copy", "SELECT substring(copy FROM 2 FOR 3) FROM probe.t"],
      ["substring of a column named delete", "SELECT substring(delete FROM 2) FROM probe.t"],
      ["overlay of a column named copy", "SELECT overlay(copy PLACING 'x' FROM 2) FROM probe.t"],
      ["AT TIME ZONE on a column named copy", "SELECT (copy AT TIME ZONE 'UTC') FROM probe.t"],
      ["SIMILAR TO on a column named copy", "SELECT (copy SIMILAR TO 'a%') FROM probe.t"],
      ["COLLATE on a column named copy", `SELECT (copy COLLATE "C") FROM probe.t`],
      ["IGNORE NULLS on a column named copy", "SELECT first_value(copy IGNORE NULLS) OVER (ORDER BY n) FROM probe.t"],
      [
        "RESPECT NULLS on a column named truncate",
        "SELECT first_value(truncate RESPECT NULLS) OVER (ORDER BY n) FROM probe.t",
      ],
      ["ISNULL on a column named copy", "SELECT (copy ISNULL) FROM probe.t"],
      ["REGEXP on a column named copy", "SELECT (copy REGEXP 'a') FROM probe.t"],
      ["FILTER on an aggregate named grant", "SELECT (grant FILTER (WHERE x)) FROM probe.t"],
      ["IN on a column named execute", "SELECT (execute IN (1, 2)) FROM probe.t"],
      ["IS NULL on a column named truncate", "SELECT (truncate IS NULL) FROM probe.t"],
      ["a parenthesized top-level query", "(SELECT id FROM probe.t WHERE id = 'r1')"],
      [
        "a NOT IN list whose subquery is not first",
        "SELECT id FROM probe.t WHERE id NOT IN ('x', (SELECT max(id) FROM probe.t))",
      ],
      ["an IN list whose subquery is not first", "SELECT id FROM probe.t WHERE n IN (5, (SELECT max(n) FROM probe.t))"],
      ["EXPLAIN FORMAT with a quoted JSON", `EXPLAIN FORMAT "JSON" SELECT id FROM probe.t`],
      ["a lowercase explain format json", "explain format json select id from probe.t"],
      ["a column named like a statement", "SELECT id AS insert, n AS delete, cat AS grant FROM probe.t"],
      ["a quoted identifier spelled DISTINCT before FROM", `SELECT "distinct" FROM probe.t`],
      ["a quoted identifier spelled WITH before RECURSIVE", `SELECT "with" recursive FROM probe.t`],
      ["a quoted identifier spelled FOR before SYSTEM_TIME", `SELECT "for" system_time FROM probe.t`],
    ])("%s", (_label, text) => {
      expectProbePassed(text);
    });

    it.each([
      ["a trailing ;", "SELECT count(*) AS c FROM probe.t;"],
      ["a trailing ;;", "SELECT count(*) AS c FROM probe.t;;"],
      ["a trailing ; and a space", "SELECT count(*) AS c FROM probe.t ; "],
      ["a trailing ; and a newline", "SELECT count(*) AS c FROM probe.t;\n"],
      ["a trailing ; and a comment", "SELECT count(*) AS c FROM probe.t; -- done"],
    ])("%s", (_label, text) => {
      expectProbePassed(text);
    });

    it.each([
      ["a doubled quote", "SELECT id FROM probe.t WHERE id = 'it''s'"],
      ["a backslash, taken literally", "SELECT id FROM probe.t WHERE id = 'back\\slash'"],
      [
        "a millisecond TIMESTAMP",
        "SELECT id FROM probe.t WHERE ts >= TIMESTAMP '2026-12-01T00:00:00.000Z' AND ts < TIMESTAMP '2026-12-02T00:00:00.000Z' ORDER BY id",
      ],
      ["TRUE", "SELECT id FROM probe.t WHERE flag = TRUE ORDER BY id"],
      ["FALSE", "SELECT id FROM probe.t WHERE flag = FALSE ORDER BY id"],
      ["a parenthesized negative", "SELECT id FROM probe.t WHERE n = (-5)"],
      ["n - (-5)", "SELECT id, n - (-5) AS m FROM probe.t WHERE n = (-5)"],
      ["NULL", "SELECT id, NULL AS z FROM probe.t WHERE id = 'r1'"],
      ["an integer past 2^53", "SELECT id FROM probe.t WHERE n < 9007199254740993"],
      ["a float", "SELECT id FROM probe.t WHERE n > 0.5 ORDER BY id"],
      ["an exponent", "SELECT id FROM probe.t WHERE n > 1e-7 ORDER BY id"],
    ])("the literal form %s", (_label, text) => {
      expectProbePassed(text);
    });
  });

  describe("every construct Basin accepts, one test per bullet", () => {
    it.each([
      [
        "SELECT, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT, column aliases",
        [
          "SELECT id, user_id, kind, n, ts, batch, __ingest_ts FROM probe.events WHERE batch = 'A' ORDER BY id LIMIT 3",
          "SELECT kind, count(DISTINCT id) AS ids FROM probe.events GROUP BY kind ORDER BY kind",
          "SELECT count(*) AS dup_ids FROM (SELECT id FROM probe.events WHERE batch='A' GROUP BY id HAVING count(*) > 1) d",
        ],
      ],
      [
        "OFFSET with LIMIT, and OFFSET without LIMIT",
        [
          "SELECT id FROM probe.events ORDER BY id LIMIT 3 OFFSET 5",
          "SELECT id FROM probe.events ORDER BY id OFFSET 5",
        ],
      ],
      [
        "inner, left, right, FULL OUTER, cross and comma joins; NATURAL JOIN; JOIN … USING; self-joins",
        [
          "SELECT count(*) FROM probe.events a INNER JOIN probe.events b ON a.id = b.id",
          "SELECT count(*) FROM probe.events a LEFT JOIN probe.events b ON a.id = b.id",
          "SELECT count(*) FROM probe.events a RIGHT JOIN probe.events b ON a.id = b.id",
          "SELECT count(*) FROM probe.events a FULL OUTER JOIN probe.events b ON a.id = b.id",
          "SELECT count(DISTINCT a.id || b.id) AS c FROM probe.events a CROSS JOIN probe.events b",
          "SELECT count(*) FROM probe.events a, probe.events b WHERE a.id = b.id",
          "SELECT count(*) FROM probe.events a NATURAL JOIN probe.events b",
          "SELECT count(*) FROM probe.events a JOIN probe.events b USING (id)",
        ],
      ],
      [
        "CTEs, derived tables, scalar subqueries, IN (subquery), NOT IN (subquery) on a non-null column, EXISTS and NOT EXISTS",
        [
          "WITH a AS (SELECT id FROM probe.events WHERE batch = 'A') SELECT count(*) FROM a",
          "SELECT count(*) AS dup_ids FROM (SELECT id FROM probe.events WHERE batch='A' GROUP BY id HAVING count(*) > 1) d",
          "SELECT a.id, (SELECT count(*) FROM probe.events b WHERE b.user_id = a.user_id) AS c FROM probe.events a LIMIT 3",
          "SELECT count(*) FROM probe.events WHERE id IN (SELECT id FROM probe.events WHERE n < 10)",
          "SELECT count(*) AS c FROM probe.events a WHERE a.n IN (SELECT b.n FROM probe.events b WHERE b.id = a.id)",
          "SELECT count(*) FROM probe.events WHERE id NOT IN (SELECT id FROM probe.events WHERE n < 10)",
          "SELECT count(*) AS c FROM probe.events a WHERE batch = 'A' AND EXISTS (SELECT 1 FROM probe.events b WHERE b.id = a.id AND b.__ingest_ts = a.__ingest_ts AND b.n = a.n AND b.user_id = a.user_id AND b.batch = a.batch)",
          "SELECT count(*) AS c FROM probe.events a WHERE EXISTS (SELECT 1 FROM probe.events b WHERE b.id = a.id GROUP BY b.id HAVING count(*) > 1)",
          "SELECT count(*) FROM probe.events a WHERE NOT EXISTS (SELECT 1 FROM probe.events b WHERE b.id = a.id AND b.n > a.n)",
        ],
      ],
      [
        "UNION, UNION ALL, INTERSECT, EXCEPT",
        [
          "SELECT id FROM probe.events UNION SELECT id FROM probe.events LIMIT 3",
          "SELECT id FROM probe.events UNION ALL SELECT id FROM probe.events LIMIT 3",
          "SELECT id FROM probe.events INTERSECT SELECT id FROM probe.events LIMIT 3",
          "SELECT id FROM probe.events EXCEPT SELECT id FROM probe.events LIMIT 3",
        ],
      ],
      [
        "DISTINCT, DISTINCT ON, func(DISTINCT …)",
        [
          "SELECT DISTINCT kind FROM probe.events",
          "SELECT DISTINCT ON (user_id) user_id, id FROM probe.events ORDER BY user_id, ts DESC",
          "SELECT count(*) AS total, count(DISTINCT id) AS ids, count(DISTINCT user_id) AS users FROM probe.events WHERE batch = 'A'",
        ],
      ],
      [
        "GROUPING SETS, ROLLUP, CUBE, GROUP BY ALL, ordinals, HAVING without GROUP BY",
        [
          "SELECT kind, user_id, count(*) FROM probe.events GROUP BY GROUPING SETS ((kind), (user_id)) LIMIT 3",
          "SELECT kind, user_id, count(*) FROM probe.events GROUP BY ROLLUP (kind, user_id)",
          "SELECT kind, user_id, count(*) FROM probe.events GROUP BY CUBE (kind, user_id)",
          "SELECT kind, count(*) FROM probe.events GROUP BY ALL",
          "SELECT kind, count(*) FROM probe.events GROUP BY 1 ORDER BY 2 DESC",
          "SELECT count(*) FROM probe.events HAVING count(*) > 0",
        ],
      ],
      [
        "inline window functions with frames, and QUALIFY",
        [
          "SELECT id, sum(n) OVER (PARTITION BY user_id ORDER BY ts ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) FROM probe.events LIMIT 2",
          "SELECT id FROM probe.events QUALIFY row_number() OVER (PARTITION BY id ORDER BY __ingest_ts) = 1 LIMIT 3",
        ],
      ],
      [
        "FILTER (WHERE …), PERCENTILE_CONT … WITHIN GROUP, STRING_AGG(… ORDER BY …), ARRAY_AGG, median, CASE in aggregates",
        [
          "SELECT count(*) FILTER (WHERE kind = 'view') AS v FROM probe.events",
          "SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY n) FROM probe.events",
          "SELECT user_id, string_agg(id, ',' ORDER BY id) FROM probe.events WHERE n < 40 GROUP BY user_id LIMIT 2",
          "SELECT user_id, array_agg(n) FROM probe.events WHERE n < 40 GROUP BY user_id LIMIT 2",
          "SELECT median(a.n + b.n + c.n) AS m FROM probe.events a CROSS JOIN probe.events b CROSS JOIN probe.events c",
          "SELECT sum(CASE WHEN kind = 'buy' THEN 1 ELSE 0 END) FROM probe.events",
        ],
      ],
      [
        ":: casts, CAST, TRY_CAST, INTERVAL, now()",
        [
          "SELECT n::varchar AS s FROM probe.events LIMIT 1",
          "SELECT CAST(n AS varchar) AS s FROM probe.events LIMIT 1",
          "SELECT try_cast(id AS int) FROM probe.events LIMIT 1",
          "SELECT count(*) FROM probe.events WHERE ts > now() - INTERVAL '1 day'",
        ],
      ],
      [
        "LIKE … ESCAPE, ILIKE, SIMILAR TO, ~",
        [
          "SELECT count(*) FROM probe.events WHERE id LIKE 'A\\_%' ESCAPE '\\'",
          "SELECT count(*) FROM probe.events WHERE id ILIKE 'a-%'",
          "SELECT count(*) FROM probe.events WHERE id SIMILAR TO 'A-%'",
          "SELECT count(*) FROM probe.events WHERE id ~ '^A-'",
        ],
      ],
      ["NULLS FIRST", ["SELECT kind FROM probe.events ORDER BY kind NULLS FIRST LIMIT 2"]],
      [
        "quoted identifiers, and -- and /* */ comments",
        [`SELECT "id" FROM "probe"."events" LIMIT 1`, "-- hi\nSELECT count(*) /* c */ FROM probe.events"],
      ],
      [
        "EXPLAIN, EXPLAIN FORMAT JSON, DESCRIBE, SHOW TABLES IN, SET stats.enabled",
        [
          "EXPLAIN SELECT count(*) FROM probe.events WHERE batch = 'A'",
          "EXPLAIN FORMAT JSON SELECT id, n FROM probe.events WHERE batch = 'A' LIMIT 10",
          "DESCRIBE probe.events",
          "SHOW TABLES IN probe",
          "SET stats.enabled = true",
          "SET stats.enabled = false",
        ],
      ],
    ])("%s", (_bullet, texts) => {
      for (const text of texts) expectProbePassed(text);
    });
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

describe("UnsupportedSyntaxPlugin on where a window and IN (subquery) may sit", () => {
  const BOUNDS = "tenant_id = 'a' AND ts >= TIMESTAMP '2026-11-01T00:00:00.000Z'";
  const Q = "QUALIFY row_number() OVER (PARTITION BY tenant_id, key_id ORDER BY closed_at DESC, __ingest_ts DESC) = 1";
  const WINDOWED = `SELECT key_id FROM (SELECT * FROM probe.s WHERE ${BOUNDS}) s ${Q}`;

  describe("refuses a window inside a subquery in a predicate, naming a top-level CTE as the fix", () => {
    it.each([
      [
        "the minimal shape",
        `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id IN (SELECT key_id FROM probe.s WHERE ${BOUNDS} ${Q})`,
      ],
      ["IN over a windowed derived table", `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id IN (${WINDOWED})`],
      [
        "NOT IN on a non-null column",
        `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND id NOT IN (SELECT id FROM probe.s ${Q})`,
      ],
      ["an uncorrelated EXISTS", `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND EXISTS (${WINDOWED})`],
      ["IN with LIMIT", `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id IN (${WINDOWED} LIMIT 10)`],
      [
        "a scalar subquery in WHERE",
        `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id <> (SELECT max(key_id) FROM (${WINDOWED}) w)`,
      ],
      [
        "HAVING",
        `SELECT kind, count(*) FROM probe.e WHERE ${BOUNDS} GROUP BY kind HAVING max(key_id) IN (${WINDOWED})`,
      ],
      [
        "JOIN … ON",
        `SELECT count(*) FROM probe.e a JOIN probe.e b ON a.id = b.id AND a.key_id IN (${WINDOWED}) WHERE a.${BOUNDS}`,
      ],
      [
        "IN nested inside a FROM derived table",
        `SELECT count(*) FROM (SELECT * FROM probe.e WHERE ${BOUNDS} AND key_id IN (${WINDOWED})) d`,
      ],
      [
        "a CTE defined inside the IN subquery",
        `SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id IN (WITH w AS (${WINDOWED}) SELECT key_id FROM w)`,
      ],
      [
        "IN inside a parenthesized predicate",
        `SELECT count(*) FROM probe.e WHERE (${BOUNDS} AND (key_id IN (${WINDOWED})))`,
      ],
      [
        "a window in the select list of an IN subquery",
        `SELECT count(*) FROM probe.e WHERE key_id IN (SELECT max(key_id) OVER () FROM probe.s)`,
      ],
      [
        "IN after an IS DISTINCT FROM term",
        `SELECT count(*) FROM probe.e WHERE a IS DISTINCT FROM b AND key_id IN (${WINDOWED})`,
      ],
      [
        "IN after an IS NOT DISTINCT FROM term",
        `SELECT count(*) FROM probe.e WHERE a IS NOT DISTINCT FROM b AND key_id IN (${WINDOWED})`,
      ],
      [
        "HAVING IN after a WITHIN GROUP aggregate",
        `SELECT kind FROM probe.e GROUP BY kind HAVING percentile_cont(0.5) WITHIN GROUP (ORDER BY x) > 1 AND max(key_id) IN (${WINDOWED})`,
      ],
    ])("%s", (_label, text) => {
      const error = probeRefusal(text);
      expect(error.construct).toBe("window in a predicate subquery");
      expect(error.message).toContain("top-level CTE");
    });
  });

  it("refuses one written with the query builder", () => {
    const error = refusal(
      db
        .selectFrom("events")
        .select("kind")
        .where("session_id", "in", (eb) =>
          eb
            .selectFrom("sessions")
            .select("session_id")
            .modifyEnd(qualify(sql`row_number() over (partition by session_id order by started_at desc) = 1`)),
        ),
    );
    expect(error.construct).toBe("window in a predicate subquery");
  });

  it("refuses IN (subquery) inside a CASE in the select list, naming a left join as the fix", () => {
    for (const text of [
      "SELECT CASE WHEN key_id IN (SELECT key_id FROM probe.s) THEN 1 ELSE 0 END AS hit FROM probe.e",
      "SELECT sum(CASE WHEN (key_id IN (SELECT key_id FROM probe.s)) THEN 1 ELSE 0 END) AS hits FROM probe.e",
      "SELECT CASE WHEN id NOT IN (SELECT id FROM probe.s) THEN 1 END AS miss FROM probe.e",
      "SELECT CASE WHEN a IS DISTINCT FROM b AND key_id IN (SELECT key_id FROM probe.s) THEN 1 END AS hit FROM probe.e",
    ]) {
      const error = probeRefusal(text);
      expect(error.construct, text).toBe("IN (subquery) in a select-list CASE");
      expect(error.message, text).toMatch(/left join/i);
    }
  });

  it("refuses NOT IN (subquery) over a CTE against a nullable column, the shape Basin refuses", () => {
    expectProbeRefused(
      `WITH s AS (${WINDOWED}) SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id NOT IN (SELECT key_id FROM s)`,
      "NOT IN",
    );
  });

  describe("passes what Basin accepts", () => {
    it.each([
      ["top-level QUALIFY", `SELECT key_id FROM probe.s WHERE ${BOUNDS} ${Q}`],
      [
        "a window in the select list",
        "SELECT id, row_number() OVER (PARTITION BY key_id ORDER BY ts) AS n FROM probe.s",
      ],
      [
        "a scalar subquery with a window in the select list",
        `SELECT (SELECT max(key_id) FROM (${WINDOWED}) w) AS m FROM probe.e`,
      ],
      ["QUALIFY in a FROM derived table", `SELECT count(*) FROM (${WINDOWED}) w`],
      [
        "two windowed derived tables joined",
        `SELECT count(*) FROM (${WINDOWED}) a JOIN (${WINDOWED}) b ON a.key_id = b.key_id`,
      ],
      [
        "a windowed derived table under LEFT JOIN",
        `SELECT count(*) FROM probe.e e LEFT JOIN (${WINDOWED}) w ON w.key_id = e.key_id WHERE e.${BOUNDS}`,
      ],
      [
        "a windowed outer query with a plain IN subquery",
        `SELECT key_id FROM probe.s WHERE key_id IN (SELECT key_id FROM probe.e WHERE ${BOUNDS}) ${Q}`,
      ],
      [
        "a semi-join",
        `SELECT count(*) FROM probe.e e JOIN (SELECT DISTINCT key_id FROM (${WINDOWED}) w) k ON k.key_id = e.key_id`,
      ],
      [
        "QUALIFY in a top-level CTE referenced twice",
        `WITH s AS (${WINDOWED}) SELECT count(*) FROM s a JOIN s b ON a.key_id = b.key_id`,
      ],
      [
        "a top-level windowed CTE read from inside IN",
        `WITH s AS (${WINDOWED}) SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND key_id IN (SELECT key_id FROM s)`,
      ],
      [
        "a top-level windowed CTE read from inside EXISTS",
        `WITH s AS (${WINDOWED}) SELECT count(*) FROM probe.e WHERE ${BOUNDS} AND EXISTS (SELECT 1 FROM s)`,
      ],
      [
        "a top-level windowed CTE read from a scalar WHERE subquery",
        `WITH s AS (${WINDOWED}) SELECT count(*) FROM probe.e WHERE key_id <> (SELECT max(key_id) FROM s)`,
      ],
      ["QUALIFY over UNION ALL", `SELECT key_id FROM (SELECT * FROM probe.s UNION ALL SELECT * FROM probe.s) s ${Q}`],
      [
        "a latest-wins written with first_value inside IN",
        `SELECT count(*) FROM probe.e WHERE key_id IN (SELECT first_value(key_id ORDER BY closed_at DESC, __ingest_ts DESC) FROM probe.s GROUP BY tenant_id, key_id)`,
      ],
      [
        "a dedupe written as a GROUP BY inside IN",
        `SELECT count(*) FROM probe.e WHERE key_id IN (SELECT key_id FROM probe.s GROUP BY tenant_id, key_id)`,
      ],
      [
        "IN (list) inside a select-list CASE",
        "SELECT CASE WHEN key_id IN (1, 2) THEN 1 ELSE 0 END AS hit FROM probe.e",
      ],
      [
        "IN (subquery) after a select-list CASE has ended",
        "SELECT CASE WHEN n > 1 THEN 1 END AS big FROM probe.e WHERE key_id IN (SELECT key_id FROM probe.s)",
      ],
      [
        "a CASE in WHERE testing a plain column",
        "SELECT id FROM probe.e WHERE CASE WHEN n > 1 THEN true ELSE false END",
      ],
    ])("%s", (_label, text) => {
      expectProbePassed(text);
    });
  });
});
