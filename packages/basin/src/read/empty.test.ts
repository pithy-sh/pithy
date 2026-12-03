// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  AliasNode,
  CamelCasePlugin,
  type Compilable,
  createQueryId,
  Kysely,
  QueryNode,
  type SelectionNode,
  SelectQueryNode,
  sql,
} from "kysely";
import { BasinDialect } from "kysely-basin";
import { BasinQueryCompiler } from "kysely-basin/src/compiler";
import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { gameEvents, manifest, pageViews } from "../testing/exampleTables";
import { emptyAnswer, emptyTable, isEmptyTable, readsOnlyEmptyTables } from "./empty";
import { readTargets } from "./targets";
import { VersionUnionPlugin } from "./union";

type Loose = Record<string, Record<string, unknown>>;

/** Page views present, every version of game events missing. */
const db = new Kysely<Loose>({
  dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
  plugins: [
    new CamelCasePlugin(),
    new VersionUnionPlugin({
      targets: readTargets([pageViews, gameEvents], manifest),
      isMissing: (name) => name.startsWith("game_events__"),
    }),
  ],
});

const node = (query: Compilable<unknown>) => query.compile().query;
const answer = (query: Compilable<unknown>) => {
  const compiled = query.compile();
  return emptyAnswer(compiled.query, compiled.sql);
};

describe("emptyTable", () => {
  it("projects each column as NULL cast to its type, a list or struct as a bare NULL, and keeps no row", () => {
    const table = emptyTable([
      { name: "page", type: { type: "string" } },
      { name: "views", type: { type: "int64" } },
      { name: "ratio", type: { type: "float64" } },
      { name: "seen", type: { type: "bool" } },
      { name: "tags", type: { type: "list", items: { type: "string" } } },
      { name: "__ingest_ts", type: { type: "timestamp" } },
    ]);
    expect(new BasinQueryCompiler().compileQuery(table, createQueryId()).sql).toBe(
      `select cast(null as string) as "page", cast(null as bigint) as "views", cast(null as double) as "ratio", cast(null as boolean) as "seen", null as "tags", cast(null as timestamp) as "__ingest_ts" where false`,
    );
  });
});

describe("isEmptyTable", () => {
  it("knows an empty table by its shape, and nothing that can return a row", () => {
    expect(isEmptyTable(emptyTable([{ name: "page", type: { type: "string" } }]))).toBe(true);
    expect(isEmptyTable(node(db.selectFrom("pageViews").select("page")))).toBe(false);
    expect(isEmptyTable(node(db.selectNoFrom(sql<number>`count(*)`.as("n")).where(sql<boolean>`false`)))).toBe(false);
    expect(isEmptyTable(node(db.selectNoFrom(sql<null>`null`.as("page"))))).toBe(false);
  });
});

describe("readsOnlyEmptyTables", () => {
  it("is true of a query that reads empty tables and nothing else, at any depth", () => {
    expect(readsOnlyEmptyTables(node(db.selectFrom("gameEvents").select("playerId")))).toBe(true);
    expect(
      readsOnlyEmptyTables(
        node(
          db
            .with("scores", (w) => w.selectFrom("gameEvents").select("score"))
            .selectFrom("scores")
            .select("score"),
        ),
      ),
    ).toBe(true);
  });

  it("is false of a query that reads a table with rows anywhere, or no empty table at all", () => {
    expect(
      readsOnlyEmptyTables(
        node(
          db
            .selectFrom("gameEvents")
            .innerJoin("pageViews", "pageViews.sessionId", "gameEvents.playerId")
            .select("page"),
        ),
      ),
    ).toBe(false);
    expect(
      readsOnlyEmptyTables(
        node(
          db
            .selectFrom("gameEvents")
            .select("playerId")
            .where((eb) => eb.exists(eb.selectFrom("pageViews").select("page"))),
        ),
      ),
    ).toBe(false);
    expect(readsOnlyEmptyTables(node(db.selectFrom("pageViews").select("page")))).toBe(false);
    expect(readsOnlyEmptyTables(node(db.selectNoFrom(sql<number>`1`.as("one"))))).toBe(false);
    expect(readsOnlyEmptyTables(sql`select 1`.compile(db).query)).toBe(false);
  });
});

describe("emptyAnswer", () => {
  it("returns no rows for a bare read, a grouped aggregate, or a join of empty tables", () => {
    expect(answer(db.selectFrom("gameEvents").selectAll())).toEqual([]);
    expect(
      answer(
        db
          .selectFrom("gameEvents")
          .select((eb) => ["mode", eb.fn.countAll<number>().as("n")])
          .groupBy("mode"),
      ),
    ).toEqual([]);
    expect(
      answer(
        db.selectFrom("gameEvents as a").leftJoin("gameEvents as b", "b.playerId", "a.playerId").select("a.playerId"),
      ),
    ).toEqual([]);
  });

  it("returns one row for an aggregate with no GROUP BY: count 0, any other aggregate NULL, coalesce applied", () => {
    expect(
      answer(
        db
          .selectFrom("gameEvents")
          .select((eb) => [
            eb.fn.countAll<number>().as("n"),
            eb.fn.count<number>("playerId").distinct().as("players"),
            eb.fn.sum<number>("score").as("total"),
            eb.fn.max<number>("score").as("best"),
            eb.fn.coalesce(eb.fn.sum<number>("score"), eb.val(0)).as("totalOrZero"),
            eb.cast(eb.fn.countAll(), "bigint").as("cast"),
          ]),
      ),
    ).toEqual([{ n: 0, players: 0, total: null, best: null, total_or_zero: 0, cast: 0 }]);
  });

  it("knows an aggregate by its name, called as a function or in raw SQL, and its empty value", () => {
    expect(
      answer(
        db
          .selectFrom("gameEvents")
          .select((eb) => [
            eb.fn<number>("count", ["playerId"]).as("n"),
            eb.fn<number>("approx_distinct", ["playerId"]).as("players"),
            eb.fn.agg<number>("approx_distinct", ["playerId"]).as("aggPlayers"),
            eb.fn<number>("sum", ["score"]).as("total"),
            eb.fn<number>("regr_count", ["score", "score"]).as("pairs"),
          ]),
      ),
    ).toEqual([{ n: 0, players: 0, agg_players: 0, total: null, pairs: 0 }]);
    expect(
      answer(
        db
          .selectFrom("gameEvents")
          .select([
            sql<number>`count(*)`.as("n"),
            sql<number>`COUNT( distinct ${sql.ref("playerId")} )`.as("players"),
            sql<number>`count("player_id")`.as("quoted"),
            sql<number>`max(${sql.ref("score")})`.as("best"),
            sql<number>`approx_distinct(nullif(${sql.ref("mode")}, ')'))`.as("modes"),
          ]),
      ),
    ).toEqual([{ n: 0, players: 0, quoted: 0, best: null, modes: 0 }]);
  });

  it("does arithmetic on an aggregate's empty value, and NULL propagates through it", () => {
    expect(
      answer(
        db
          .selectFrom("gameEvents")
          .select((eb) => [
            eb(eb.fn.countAll<number>(), "*", 100).as("scaled"),
            eb(eb.fn.countAll<number>(), "+", 1).as("plusOne"),
            eb(eb.val(5), "-", eb.fn.count<number>("playerId")).as("left"),
            eb(eb.fn.countAll<number>(), "/", 4).as("quarter"),
            eb(eb.fn.countAll<number>(), "%", 3).as("rest"),
            eb(eb.fn.sum<number>("score"), "*", 2).as("doubled"),
            eb.fn<number>("abs", [eb(eb.fn.countAll<number>(), "-", 3)]).as("distance"),
            eb.fn<number>("round", [eb.fn.avg<number>("score"), eb.val(2)]).as("mean"),
            eb.fn<number>("round", [eb.fn.countAll<number>(), eb.val(1)]).as("rounded"),
            eb.fn<number>("nullif", [eb.fn.countAll<number>(), eb.val(0)]).as("nonZero"),
            eb.fn<number>("ifnull", [eb.fn.max<number>("score"), eb.val(-1)]).as("best"),
          ]),
      ),
    ).toEqual([
      {
        scaled: 0,
        plus_one: 1,
        left: 5,
        quarter: 0,
        rest: 0,
        doubled: null,
        distance: 3,
        mean: null,
        rounded: 0,
        non_zero: null,
        best: -1,
      },
    ]);
    expect(() =>
      answer(
        db.selectFrom("gameEvents").select((eb) => eb(eb.fn.countAll<number>(), "/", eb.fn.countAll<number>()).as("n")),
      ),
    ).toThrow(/a division by zero/);
    expect(() =>
      answer(
        db.selectFrom("gameEvents").select((eb) => eb(eb.val(7), "/", eb(eb.fn.countAll<number>(), "+", 2)).as("n")),
      ),
    ).toThrow(/an integer division with a remainder/);
    expect(() =>
      answer(
        db
          .selectFrom("gameEvents")
          .select((eb) => eb.fn<number>("round", [eb(eb.fn.countAll<number>(), "+", 15), eb.val(-1)]).as("n")),
      ),
    ).toThrow(/the function round/);
    expect(() =>
      answer(db.selectFrom("gameEvents").select(sql<number>`count(*) filter (where ${sql.ref("score")} > 1)`.as("n"))),
    ).toThrow(/a RawNode/);
  });

  it("reads a select with no FROM over a scalar subquery of an empty table", () => {
    expect(
      answer(
        db.selectNoFrom((eb) => [
          eb
            .selectFrom("gameEvents")
            .select((inner) => inner.fn.countAll<number>().as("n"))
            .as("n"),
          eb.selectFrom("gameEvents").select("score").as("score"),
        ]),
      ),
    ).toEqual([{ n: 0, score: null }]);
    const noFrom = (where: boolean) =>
      db
        .selectNoFrom((eb) =>
          eb
            .selectFrom("gameEvents")
            .select((inner) => inner.fn.countAll<number>().as("n"))
            .as("n"),
        )
        .where(where ? sql<boolean>`true` : sql<boolean>`false`);
    expect(answer(noFrom(true))).toEqual([{ n: 0 }]);
    expect(answer(noFrom(false))).toEqual([]);
  });

  it("answers an EXISTS over an empty table false and NOT EXISTS true, wherever it is evaluated", () => {
    const games = db.selectFrom("gameEvents").select("playerId");
    expect(answer(db.selectNoFrom((eb) => eb.exists(games).as("found")))).toEqual([{ found: false }]);
    expect(answer(db.selectNoFrom((eb) => eb.not(eb.exists(games)).as("missing")))).toEqual([{ missing: true }]);
    expect(answer(db.selectNoFrom((eb) => eb.unary("not exists", games).as("missing")))).toEqual([{ missing: true }]);
    expect(
      answer(
        db.selectNoFrom((eb) => [
          eb.exists(eb.selectFrom("gameEvents").select("playerId").where("score", ">", 1)).as("filtered"),
          eb.exists(db.selectNoFrom(sql<number>`1`.as("one"))).as("row"),
        ]),
      ),
    ).toEqual([{ filtered: false, row: true }]);
    expect(answer(db.selectNoFrom(sql<number>`1`.as("one")).where((eb) => eb.exists(games)))).toEqual([]);
    expect(
      answer(
        db
          .selectFrom("gameEvents")
          .select((eb) => [eb.fn.countAll<number>().as("n"), eb.exists(games).as("found")])
          .having((eb) => eb.not(eb.exists(games))),
      ),
    ).toEqual([{ n: 0, found: false }]);
  });

  it("answers an IN over a subquery with no rows false and NOT IN true, NULL on the left included", () => {
    const games = db.selectFrom("gameEvents").select("playerId");
    const score = db.selectFrom("gameEvents").select("score");
    expect(
      answer(
        db.selectNoFrom((eb) => [
          eb(sql<unknown>`1`, "in", games).as("member"),
          eb(sql<unknown>`1`, "not in", games).as("outside"),
          eb(score, "in", games).as("nullin"),
          eb(score, "not in", games).as("nullout"),
        ]),
      ),
    ).toEqual([{ member: false, outside: true, nullin: false, nullout: true }]);
    expect(() =>
      answer(db.selectNoFrom((eb) => eb(sql<number>`1`, "in", db.selectNoFrom(sql<number>`1`.as("one"))).as("x"))),
    ).toThrow(/an in over a subquery with rows/);
  });

  it("evaluates the left of an IN over no rows, so it refuses there what it refuses elsewhere", () => {
    const games = db.selectFrom("gameEvents").select("playerId");
    expect(() => answer(db.selectNoFrom((eb) => eb(eb.fn<unknown>("upper", [sql`'a'`]), "in", games).as("x")))).toThrow(
      /cannot evaluate a RawNode/,
    );
    expect(() =>
      answer(db.selectNoFrom((eb) => eb(eb.fn<unknown>("upper", [sql`'a'`]), "not in", games).as("x"))),
    ).toThrow(/cannot evaluate a RawNode/);
    expect(() => answer(db.selectNoFrom((eb) => eb(sql<unknown>`1/0`, "in", games).as("x")))).toThrow(BasinError);
    expect(() => answer(db.selectNoFrom((eb) => eb(sql<unknown>`1 / 0`, "not in", games).as("x")))).toThrow(BasinError);
  });

  it("compares two booleans for equality, and refuses ordering them", () => {
    const games = db.selectFrom("gameEvents").select("playerId");
    expect(
      answer(
        db.selectNoFrom((eb) => [
          eb(eb.exists(games), "=", false).as("equal"),
          eb(eb.exists(games), "<>", true).as("differ"),
          eb(eb.exists(games), "!=", false).as("same"),
          eb(eb.exists(games), "==", true).as("unequal"),
        ]),
      ),
    ).toEqual([{ equal: true, differ: true, same: false, unequal: false }]);
    expect(() => answer(db.selectNoFrom((eb) => eb(eb.exists(games), "<", true).as("x")))).toThrow(
      /a comparison of boolean and boolean/,
    );
    expect(() => answer(db.selectNoFrom((eb) => eb(eb.exists(games), "=", sql<boolean>`1`).as("x")))).toThrow(
      /a comparison of boolean and number/,
    );
  });

  it("evaluates NOT, a negation and IS on the one row there is, NULL propagating as Basin's does", () => {
    const score = db.selectFrom("gameEvents").select("score");
    const count = db.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n"));
    expect(
      answer(
        db.selectNoFrom((eb) => [
          eb.not(score).as("nots"),
          eb.neg(score).as("negs"),
          eb.neg(count).as("negated"),
          eb(score, "is", null).as("absent"),
          eb(count, "is not", null).as("present"),
          eb(eb.exists(score), "is", false).as("untrue"),
        ]),
      ),
    ).toEqual([{ nots: null, negs: null, negated: 0, absent: true, present: true, untrue: true }]);
    expect(() => answer(db.selectNoFrom((eb) => eb.not(count).as("n")))).toThrow(/a not of number/);
    expect(() => answer(db.selectNoFrom((eb) => eb(count, "is", sql<number>`1`).as("n")))).toThrow(/an is of number/);
  });

  it("keeps no row where every join side that keeps rows has none, and refuses a join that keeps a row", () => {
    const counted = db.with("counted", (w) =>
      w.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n")),
    );
    expect(
      answer(db.selectFrom("gameEvents as a").rightJoin("gameEvents as b", "b.score", "a.score").select("b.score")),
    ).toEqual([]);
    expect(
      answer(db.selectFrom("gameEvents as a").fullJoin("gameEvents as b", "b.score", "a.score").select("b.score")),
    ).toEqual([]);
    expect(answer(db.selectFrom(["gameEvents as a", "gameEvents as b"]).select("a.score"))).toEqual([]);
    expect(answer(counted.selectFrom(["counted", "gameEvents"]).select("counted.n"))).toEqual([]);
    expect(answer(counted.selectFrom("counted").crossJoin("gameEvents").select("counted.n"))).toEqual([]);
    expect(
      answer(counted.selectFrom("counted").innerJoin("gameEvents as g", "g.score", "counted.n").select("counted.n")),
    ).toEqual([]);
    expect(
      answer(counted.selectFrom("gameEvents as g").leftJoin("counted", "g.score", "counted.n").select("counted.n")),
    ).toEqual([]);
    expect(
      answer(counted.selectFrom("counted").rightJoin("gameEvents as g", "g.score", "counted.n").select("counted.n")),
    ).toEqual([]);
    for (const keeps of [
      counted.selectFrom("counted").leftJoin("gameEvents as g", "g.score", "counted.n").select("counted.n"),
      counted.selectFrom("gameEvents as g").rightJoin("counted", "g.score", "counted.n").select("counted.n"),
      counted.selectFrom("counted").fullJoin("gameEvents as g", "g.score", "counted.n").select("counted.n"),
      counted.selectFrom("gameEvents as g").fullJoin("counted", "g.score", "counted.n").select("counted.n"),
    ])
      expect(() => answer(keeps)).toThrow(/a join that keeps rows of a table with none/);
  });

  it("applies HAVING, LIMIT and OFFSET to that one row", () => {
    const counted = db.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n"));
    expect(answer(counted.having((eb) => eb.fn.countAll(), ">", 0))).toEqual([]);
    expect(answer(counted.having((eb) => eb.fn.countAll(), "=", 0))).toEqual([{ n: 0 }]);
    expect(answer(counted.limit(0))).toEqual([]);
    expect(answer(counted.offset(1).limit(5))).toEqual([]);
  });

  it("reads a scalar subquery, a common table expression and a set operation over empty tables", () => {
    expect(
      answer(
        db.selectFrom("gameEvents").select((eb) => [
          eb.fn.countAll<number>().as("n"),
          eb
            .selectFrom("gameEvents as inner")
            .select((inner) => inner.fn.countAll<number>().as("m"))
            .as("m"),
        ]),
      ),
    ).toEqual([{ n: 0, m: 0 }]);
    expect(
      answer(
        db
          .with("counted", (w) => w.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n")))
          .selectFrom("counted")
          .select("n"),
      ),
    ).toEqual([{ n: 0 }]);
    const withCount = db.with("counted", (w) =>
      w.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n")),
    );
    expect(answer(withCount.selectFrom("counted").selectAll())).toEqual([{ n: 0 }]);
    expect(answer(withCount.selectFrom("counted").select("n as total"))).toEqual([{ total: 0 }]);
    expect(() => answer(withCount.selectFrom("counted").select("n").where("n", ">", 0))).toThrow(
      /a filter, a grouping or an aggregate over a row/,
    );
    const counted = db.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n"));
    expect(answer(counted.unionAll(counted))).toEqual([{ n: 0 }, { n: 0 }]);
    expect(answer(counted.union(counted))).toEqual([{ n: 0 }]);
    expect(answer(counted.except(counted))).toEqual([]);
    expect(answer(counted.intersect(counted))).toEqual([{ n: 0 }]);
  });

  it("refuses a shape it cannot evaluate, naming it, rather than answering wrongly", () => {
    const refusal = (() => {
      try {
        answer(db.selectFrom("gameEvents").select(sql<number>`count(*) + 1`.as("n")));
      } catch (error) {
        return error;
      }
      return undefined;
    })();
    expect(refusal).toBeInstanceOf(BasinError);
    expect((refusal as BasinError).kind).toBe("query");
    expect((refusal as BasinError).message).toMatch(/^Every table this query reads has no rows yet/);
    const aliased = node(
      db.selectFrom("gameEvents").select((eb) => eb.fn.countAll<number>().as("n")),
    ) as SelectQueryNode;
    const [first] = aliased.selections ?? [];
    if (first === undefined || !AliasNode.is(first.selection)) throw new Error("expected an aliased selection");
    const unaliased = {
      ...aliased,
      selections: [{ kind: "SelectionNode", selection: first.selection.node } as unknown as SelectionNode],
    };
    expect(() => emptyAnswer(unaliased, "")).toThrow(/a selection with no alias/);
    expect(() => emptyAnswer(SelectQueryNode.create(), "")).toThrow(/a select with no FROM/);
  });

  it("refuses an EXPLAIN, whose answer is a plan and never the query's rows", () => {
    const read = node(db.selectFrom("gameEvents").select("gameId").groupBy("gameId")) as SelectQueryNode;
    const explained = QueryNode.cloneWithExplain(read, "json", undefined);
    expect(readsOnlyEmptyTables(explained)).toBe(true);
    expect(() => emptyAnswer(explained, "explain")).toThrow(BasinError);
    expect(() => emptyAnswer(explained, "explain")).toThrow(/has no rows yet, so there is no plan to explain/);
  });
});
