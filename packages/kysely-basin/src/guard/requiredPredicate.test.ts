// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Compilable, Kysely, type RawBuilder, sql } from "kysely";
import { describe, expect, it } from "vitest";
import { BasinDialect } from "../dialect";
import { BasinSqlError } from "../error";
import { dateTrunc } from "../portability";
import { qualify } from "../qualify";
import { RequiredPredicatePlugin } from "./requiredPredicate";

interface Event {
  tenant_id: string;
  session_id: string;
  page_type: string;
  element: string | null;
  occurred_at: Date;
}

interface Database {
  "analytics.page_views": Event;
  "analytics.clicks": Event;
  "analytics.titles": { page: string; title: string };
}

const guarded = { tenantColumn: "tenant_id", timeColumn: "occurred_at" } as const;
const db = new Kysely<Database>({
  dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
  plugins: [
    new RequiredPredicatePlugin({
      tables: { "analytics.page_views": guarded, clicks: guarded },
    }),
  ],
});

const tenant = "acme";
const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-08T00:00:00.000Z");

type Query = Compilable | RawBuilder<unknown>;

function compile(query: Query): void {
  if ("isRawBuilder" in query) query.compile(db);
  else query.compile();
}

/** Kysely runs plugins on a subquery as it is embedded, so a refusal can come while the query is built. */
function refusal(query: Query | (() => Query)): BasinSqlError {
  try {
    compile(typeof query === "function" ? query() : query);
  } catch (error) {
    if (error instanceof BasinSqlError) return error;
    throw error;
  }
  throw new Error("expected the guard to refuse the query");
}

const pageViews = () =>
  db
    .selectFrom("analytics.page_views")
    .select("session_id")
    .where("tenant_id", "=", tenant)
    .where("occurred_at", ">=", from)
    .where("occurred_at", "<", to);

describe("RequiredPredicatePlugin refuses", () => {
  it("a query missing the tenant filter, naming the table", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(error.missing).toEqual(["tenant"]);
    expect(error.message).toContain("analytics.page_views");
    expect(error.message).toContain("tenant_id = ?");
  });

  it("a query with no upper time bound", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where("tenant_id", "=", tenant)
        .where("occurred_at", ">=", from),
    );
    expect(error.missing).toEqual(["upper time bound"]);
    expect(error.message).toContain("upper bound on occurred_at");
  });

  it("a query with no lower time bound", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where("tenant_id", "=", tenant)
        .where("occurred_at", "<", to),
    );
    expect(error.missing).toEqual(["lower time bound"]);
  });

  it("a query with no filter at all, listing everything missing", () => {
    const error = refusal(db.selectFrom("analytics.page_views").select("session_id"));
    expect(error.missing).toEqual(["tenant", "lower time bound", "upper time bound"]);
  });

  it("a correlated EXISTS against a second guarded table that lacks its own tenant filter", () => {
    const error = refusal(
      pageViews().where((eb) =>
        eb.exists(
          eb
            .selectFrom("analytics.clicks as c")
            .select("c.session_id")
            .whereRef("c.session_id", "=", "analytics.page_views.session_id")
            .where("c.occurred_at", ">=", from)
            .where("c.occurred_at", "<", to),
        ),
      ),
    );
    expect(error.table).toBe("clicks");
    expect(error.missing).toEqual(["tenant"]);
  });

  it("a tenant filter that sits under an OR", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where((eb) => eb.or([eb("tenant_id", "=", tenant), eb("page_type", "=", "home")]))
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(error.missing).toEqual(["tenant"]);
  });

  it("a tenant compared to another column rather than a value", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .whereRef("tenant_id", "=", "session_id")
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(error.missing).toEqual(["tenant"]);
  });

  it("a tenant matched by something other than equality", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where("tenant_id", "<>", tenant)
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(error.missing).toEqual(["tenant"]);
  });

  it("one union branch that skips the filter", () => {
    const error = refusal(() =>
      pageViews().unionAll(
        db
          .selectFrom("analytics.clicks")
          .select("session_id")
          .where("occurred_at", ">=", from)
          .where("occurred_at", "<", to),
      ),
    );
    expect(error.table).toBe("clicks");
  });

  it("a CTE that skips the filter", () => {
    const error = refusal(
      db
        .with("recent", (qb) => qb.selectFrom("analytics.page_views").select("session_id"))
        .selectFrom("recent")
        .select("session_id"),
    );
    expect(error.table).toBe("analytics.page_views");
  });

  it("a subquery in FROM that skips the filter", () => {
    const error = refusal(
      db.selectFrom((eb) => eb.selectFrom("analytics.page_views").select("session_id").as("x")).select("x.session_id"),
    );
    expect(error.table).toBe("analytics.page_views");
  });

  it("a filter on one alias that does not cover a second reference to the same table", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views as a")
        .innerJoin("analytics.page_views as b", "b.session_id", "a.session_id")
        .select("a.session_id")
        .where("a.tenant_id", "=", tenant)
        .where("a.occurred_at", ">=", from)
        .where("a.occurred_at", "<", to),
    );
    expect(error.table).toBe("analytics.page_views");
  });

  it("an unqualified filter when two tables share the SELECT", () => {
    refusal(
      db
        .selectFrom("analytics.page_views as a")
        .innerJoin("analytics.titles as t", "t.page", "a.page_type")
        .select("a.session_id")
        .where("tenant_id", "=", tenant)
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
  });

  it("a time bound compared to another column", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where("tenant_id", "=", tenant)
        .where("occurred_at", ">=", from)
        .whereRef("occurred_at", "<", "session_id"),
    );
    expect(error.missing).toEqual(["upper time bound"]);
  });

  it("raw SQL that names a guarded table, whose filters it cannot see", () => {
    const error = refusal(sql`select * from analytics.page_views`);
    expect(error.table).toBe("analytics.page_views");
    expect(error.message).toContain("raw SQL");
  });

  it("a raw FROM item that names a guarded table", () => {
    const error = refusal(db.selectFrom(sql`clicks`.as("c")).selectAll());
    expect(error.table).toBe("clicks");
  });

  it("a guarded table on the preserved side of a RIGHT JOIN, filtered only in its ON", () => {
    const error = refusal(
      db
        .selectFrom("analytics.titles as t")
        .rightJoin("analytics.page_views as pv", (join) =>
          join
            .onRef("pv.page_type", "=", "t.page")
            .on("pv.tenant_id", "=", tenant)
            .on("pv.occurred_at", ">=", from)
            .on("pv.occurred_at", "<", to),
        )
        .selectAll("pv"),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(error.missing).toEqual(["tenant", "lower time bound", "upper time bound"]);
  });

  it("a guarded table on the preserved side of a FULL JOIN, filtered only in its ON", () => {
    const error = refusal(
      db
        .selectFrom("analytics.titles as t")
        .fullJoin("analytics.page_views as pv", (join) =>
          join
            .onRef("pv.page_type", "=", "t.page")
            .on("pv.tenant_id", "=", tenant)
            .on("pv.occurred_at", ">=", from)
            .on("pv.occurred_at", "<", to),
        )
        .selectAll("pv"),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(error.missing).toEqual(["tenant", "lower time bound", "upper time bound"]);
  });

  it("a filter compared to raw SQL, which may name a column", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .selectAll()
        .where("tenant_id", "=", sql<string>`tenant_id`)
        .where("occurred_at", ">=", sql<Date>`occurred_at`)
        .where("occurred_at", "<=", sql<Date>`occurred_at`),
    );
    expect(error.missing).toEqual(["tenant", "lower time bound", "upper time bound"]);
  });

  it("a filter compared to a function over raw SQL", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .selectAll()
        .where("tenant_id", "=", (eb) => eb.fn<string>("coalesce", [sql`tenant_id`]))
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(error.missing).toEqual(["tenant"]);
  });

  it("raw SQL that names a guarded table through sql.id", () => {
    const error = refusal(sql`select * from ${sql.id("analytics", "page_views")}`);
    expect(error.table).toBe("analytics.page_views");
  });

  it("raw SQL that spells a guarded table across nested raw fragments", () => {
    const error = refusal(sql`select * from analytics.page${sql.raw("_views")}`);
    expect(error.table).toBe("analytics.page_views");
  });

  it("a raw FROM item that names a guarded table through sql.id", () => {
    const error = refusal(() => db.selectFrom(sql`${sql.id("clicks")}`.as("c")).selectAll());
    expect(error.table).toBe("clicks");
  });

  it("a raw FROM item that names a guarded table through sql.ref", () => {
    const error = refusal(() => db.selectFrom(sql`${sql.ref("clicks")}`.as("c")).selectAll());
    expect(error.table).toBe("clicks");
  });

  it("a filter compared to a name built with sql.id or sql.table, which compiles to a column", () => {
    const viaId = refusal(
      db
        .selectFrom("analytics.page_views")
        .selectAll()
        .where("tenant_id", "=", sql.id("tenant_id") as never)
        .where("occurred_at", ">=", sql.id("occurred_at") as never)
        .where("occurred_at", "<=", sql.id("occurred_at") as never),
    );
    expect(viaId.missing).toEqual(["tenant", "lower time bound", "upper time bound"]);

    const viaTable = refusal(
      db
        .selectFrom("analytics.page_views")
        .selectAll()
        .where("tenant_id", "=", sql.table("tenant_id") as never)
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(viaTable.missing).toEqual(["tenant"]);
  });

  it("a filter compared to a function over a name built with sql.id", () => {
    const error = refusal(
      db
        .selectFrom("analytics.page_views")
        .selectAll()
        .where("tenant_id", "=", (eb) => eb.fn<string>("coalesce", [sql.id("tenant_id")]))
        .where("occurred_at", ">=", from)
        .where("occurred_at", "<", to),
    );
    expect(error.missing).toEqual(["tenant"]);
  });
});

describe("RequiredPredicatePlugin passes", () => {
  it("a query filtered on tenant and a half-open range", () => {
    expect(() => compile(pageViews())).not.toThrow();
  });

  it("BETWEEN as both bounds, and the column on the right of a comparison", () => {
    expect(() =>
      compile(
        db
          .selectFrom("analytics.page_views")
          .select("session_id")
          .where((eb) => eb(eb.val(tenant), "=", eb.ref("tenant_id")))
          .where((eb) => eb.between("occurred_at", from, to)),
      ),
    ).not.toThrow();
    expect(() =>
      compile(
        db
          .selectFrom("analytics.page_views")
          .select("session_id")
          .where("tenant_id", "=", tenant)
          .where((eb) => eb(eb.val(from), "<=", eb.ref("occurred_at")))
          .where((eb) => eb(eb.val(to), ">", eb.ref("occurred_at"))),
      ),
    ).not.toThrow();
  });

  it("a query filtered correctly in every branch, CTE and subquery, correlated EXISTS included", () => {
    const query = db
      .with("windowed", (qb) =>
        qb
          .selectFrom("analytics.page_views as pv")
          .select(["pv.session_id", "pv.page_type"])
          .where("pv.tenant_id", "=", tenant)
          .where("pv.occurred_at", ">=", from)
          .where("pv.occurred_at", "<", to)
          .where((eb) =>
            eb.exists(
              eb
                .selectFrom("analytics.clicks as c")
                .select("c.session_id")
                .whereRef("c.session_id", "=", "pv.session_id")
                .where("c.tenant_id", "=", tenant)
                .where("c.occurred_at", ">=", from)
                .where("c.occurred_at", "<", to),
            ),
          ),
      )
      .selectFrom("windowed")
      .innerJoin(
        db
          .selectFrom("analytics.clicks")
          .select("session_id")
          .where("tenant_id", "=", tenant)
          .where("occurred_at", ">=", from)
          .where("occurred_at", "<", to)
          .as("later"),
        "later.session_id",
        "windowed.session_id",
      )
      .select("windowed.session_id")
      .unionAll(
        db
          .selectFrom("analytics.page_views")
          .select("session_id")
          .where("tenant_id", "=", tenant)
          .where("occurred_at", ">=", from)
          .where("occurred_at", "<=", to),
      );
    expect(() => compile(query)).not.toThrow();
  });

  it("a guarded table filtered in its own join condition", () => {
    expect(() =>
      compile(
        db
          .selectFrom("analytics.titles as t")
          .leftJoin("analytics.page_views as pv", (join) =>
            join
              .onRef("pv.page_type", "=", "t.page")
              .on("pv.tenant_id", "=", tenant)
              .on("pv.occurred_at", ">=", from)
              .on("pv.occurred_at", "<", to),
          )
          .select("t.title"),
      ),
    ).not.toThrow();
  });

  it("a guarded table filtered in its own INNER JOIN condition", () => {
    expect(() =>
      compile(
        db
          .selectFrom("analytics.titles as t")
          .innerJoin("analytics.page_views as pv", (join) =>
            join
              .onRef("pv.page_type", "=", "t.page")
              .on("pv.tenant_id", "=", tenant)
              .on("pv.occurred_at", ">=", from)
              .on("pv.occurred_at", "<", to),
          )
          .select("t.title"),
      ),
    ).not.toThrow();
  });

  it("a guarded table on the preserved side of a RIGHT JOIN, filtered in WHERE", () => {
    expect(() =>
      compile(
        db
          .selectFrom("analytics.titles as t")
          .rightJoin("analytics.page_views as pv", "pv.page_type", "t.page")
          .selectAll("pv")
          .where("pv.tenant_id", "=", tenant)
          .where("pv.occurred_at", ">=", from)
          .where("pv.occurred_at", "<", to),
      ),
    ).not.toThrow();
  });

  it("a filter compared to a raw value with no words in it", () => {
    expect(() =>
      compile(
        db
          .selectFrom("analytics.page_views")
          .selectAll()
          .where("tenant_id", "=", sql<string>`${tenant}`)
          .where("occurred_at", ">=", sql.lit(from.toISOString()) as never)
          .where("occurred_at", "<", to),
      ),
    ).not.toThrow();
  });

  it("raw SQL that wraps a filtered Kysely subquery", () => {
    expect(() =>
      compile(db.selectFrom("analytics.titles").select("title").where(sql<boolean>`exists (${pageViews()})`)),
    ).not.toThrow();
  });

  it("a filter qualified by the table name when there is no alias", () => {
    expect(() =>
      compile(
        db
          .selectFrom("analytics.page_views")
          .innerJoin("analytics.titles", "analytics.titles.page", "analytics.page_views.page_type")
          .select("analytics.titles.title")
          .where("analytics.page_views.tenant_id", "=", tenant)
          .where("analytics.page_views.occurred_at", ">=", from)
          .where("analytics.page_views.occurred_at", "<", to),
      ),
    ).not.toThrow();
  });

  it("a table that is not guarded, unfiltered", () => {
    expect(() => compile(db.selectFrom("analytics.titles").select("title"))).not.toThrow();
  });

  it("a key without a schema guarding the table in any schema", () => {
    expect(() => compile(db.selectFrom("analytics.clicks").select("session_id"))).toThrow(BasinSqlError);
  });

  it("raw SQL holding a column qualified by a guarded table's name, the package's helpers included", () => {
    const joined = () =>
      db
        .selectFrom("analytics.page_views")
        .innerJoin("analytics.titles", "analytics.titles.page", "analytics.page_views.page_type")
        .where("analytics.page_views.tenant_id", "=", tenant)
        .where("analytics.page_views.occurred_at", ">=", from)
        .where("analytics.page_views.occurred_at", "<", to);
    expect(() =>
      compile(joined().select((eb) => dateTrunc("day", eb.ref("analytics.page_views.occurred_at")).as("bucket"))),
    ).not.toThrow();
    expect(() =>
      compile(
        joined()
          .select("analytics.titles.title")
          .orderBy(sql`${sql.ref("analytics.page_views.occurred_at")} desc`),
      ),
    ).not.toThrow();
    expect(() =>
      compile(
        joined()
          .select("analytics.titles.title")
          .modifyEnd(qualify(sql`row_number() over (partition by ${sql.ref("analytics.page_views.session_id")}) = 1`)),
      ),
    ).not.toThrow();
  });

  it("raw SQL that names no guarded table", () => {
    expect(() => compile(sql`select 1`)).not.toThrow();
  });
});

describe("RequiredPredicatePlugin guards every statement kind", () => {
  const everything = ["tenant", "lower time bound", "upper time bound"];

  it("refuses an unfiltered DELETE, and passes one filtered in its WHERE", () => {
    expect(refusal(db.deleteFrom("analytics.page_views")).missing).toEqual(everything);
    expect(
      refusal(db.deleteFrom("analytics.page_views").where("occurred_at", ">=", from).where("occurred_at", "<", to))
        .missing,
    ).toEqual(["tenant"]);
    expect(() =>
      compile(
        db
          .deleteFrom("analytics.page_views")
          .where("tenant_id", "=", tenant)
          .where("occurred_at", ">=", from)
          .where("occurred_at", "<", to),
      ),
    ).not.toThrow();
  });

  it("refuses an unfiltered DELETE … RETURNING, and passes a filtered one", () => {
    expect(refusal(db.deleteFrom("analytics.page_views").returningAll()).missing).toEqual(everything);
    expect(() =>
      compile(
        db
          .deleteFrom("analytics.page_views")
          .where("tenant_id", "=", tenant)
          .where((eb) => eb.between("occurred_at", from, to))
          .returningAll(),
      ),
    ).not.toThrow();
  });

  it("refuses a DELETE … USING a guarded table filtered nowhere", () => {
    const error = refusal(
      db
        .deleteFrom("analytics.titles")
        .using("analytics.page_views as pv")
        .whereRef("pv.page_type", "=", "analytics.titles.page"),
    );
    expect(error.table).toBe("analytics.page_views");
  });

  it("refuses an unfiltered UPDATE of a guarded table, and passes one filtered in its WHERE", () => {
    expect(refusal(db.updateTable("analytics.page_views").set({ page_type: "x" })).missing).toEqual(everything);
    expect(() =>
      compile(
        db
          .updateTable("analytics.page_views")
          .set({ page_type: "x" })
          .where("tenant_id", "=", tenant)
          .where("occurred_at", ">=", from)
          .where("occurred_at", "<", to),
      ),
    ).not.toThrow();
  });

  it("refuses an UPDATE … FROM a guarded table filtered nowhere, and passes one filtered in its WHERE", () => {
    const error = refusal(
      db
        .updateTable("analytics.titles")
        .from("analytics.page_views as pv")
        .set({ title: "x" })
        .whereRef("pv.page_type", "=", "analytics.titles.page"),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(error.missing).toEqual(everything);
    expect(() =>
      compile(
        db
          .updateTable("analytics.titles")
          .from("analytics.page_views as pv")
          .set({ title: "x" })
          .whereRef("pv.page_type", "=", "analytics.titles.page")
          .where("pv.tenant_id", "=", tenant)
          .where("pv.occurred_at", ">=", from)
          .where("pv.occurred_at", "<", to),
      ),
    ).not.toThrow();
  });

  it("refuses a MERGE INTO a guarded table filtered nowhere, and passes one filtered in its ON", () => {
    const error = refusal(
      db
        .mergeInto("analytics.page_views as pv")
        .using("analytics.titles as t", "t.page", "pv.page_type")
        .whenMatched()
        .thenDelete(),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(error.missing).toEqual(everything);
    expect(() =>
      compile(
        db
          .mergeInto("analytics.page_views as pv")
          .using("analytics.titles as t", (join) =>
            join
              .onRef("t.page", "=", "pv.page_type")
              .on("pv.tenant_id", "=", tenant)
              .on("pv.occurred_at", ">=", from)
              .on("pv.occurred_at", "<", to),
          )
          .whenMatched()
          .thenDelete(),
      ),
    ).not.toThrow();
  });

  it("refuses a MERGE INTO a guarded table whose WHEN NOT MATCHED BY SOURCE acts on rows its ON does not filter", () => {
    const error = refusal(
      db
        .mergeInto("analytics.page_views as pv")
        .using("analytics.titles as t", (join) =>
          join
            .onRef("t.page", "=", "pv.page_type")
            .on("pv.tenant_id", "=", tenant)
            .on("pv.occurred_at", ">=", from)
            .on("pv.occurred_at", "<", to),
        )
        .whenNotMatchedBySource()
        .thenDelete(),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(() =>
      compile(
        db
          .mergeInto("analytics.page_views as pv")
          .using("analytics.titles as t", (join) =>
            join
              .onRef("t.page", "=", "pv.page_type")
              .on("pv.tenant_id", "=", tenant)
              .on("pv.occurred_at", ">=", from)
              .on("pv.occurred_at", "<", to),
          )
          .whenNotMatchedBySourceAnd((eb) =>
            eb.and([eb("pv.tenant_id", "=", tenant), eb("pv.occurred_at", ">=", from), eb("pv.occurred_at", "<", to)]),
          )
          .thenDelete(),
      ),
    ).not.toThrow();
  });

  it("refuses a MERGE … USING a guarded table filtered nowhere, and passes one filtered in its ON", () => {
    const error = refusal(
      db
        .mergeInto("analytics.titles as t")
        .using("analytics.page_views as pv", "pv.page_type", "t.page")
        .whenMatched()
        .thenUpdateSet({ title: "x" }),
    );
    expect(error.table).toBe("analytics.page_views");
    expect(error.missing).toEqual(everything);
    expect(() =>
      compile(
        db
          .mergeInto("analytics.titles as t")
          .using("analytics.page_views as pv", (join) =>
            join
              .onRef("pv.page_type", "=", "t.page")
              .on("pv.tenant_id", "=", tenant)
              .on("pv.occurred_at", ">=", from)
              .on("pv.occurred_at", "<", to),
          )
          .whenMatched()
          .thenUpdateSet({ title: "x" }),
      ),
    ).not.toThrow();
  });

  it("refuses a MERGE … USING a guarded table whose WHEN NOT MATCHED reads rows its ON does not filter", () => {
    expect(
      refusal(
        db
          .mergeInto("analytics.titles as t")
          .using("analytics.page_views as pv", (join) =>
            join
              .onRef("pv.page_type", "=", "t.page")
              .on("pv.tenant_id", "=", tenant)
              .on("pv.occurred_at", ">=", from)
              .on("pv.occurred_at", "<", to),
          )
          .whenNotMatched()
          .thenInsertValues((eb) => ({ page: eb.ref("pv.page_type"), title: "x" })),
      ).table,
    ).toBe("analytics.page_views");
  });
});
