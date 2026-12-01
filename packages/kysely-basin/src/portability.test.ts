// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { Kysely, sql } from "kysely";
import { describe, expect, it } from "vitest";
import { BasinDialect } from "./dialect";
import { BasinSqlError } from "./error";
import { UnsupportedSyntaxPlugin } from "./guard/unsupportedSyntax";
import { bool, dateTrunc, inList } from "./portability";

interface Database {
  events: { tenant_id: string; kind: string; score: number; occurred_at: Date; is_bot: boolean };
}

const db = new Kysely<Database>({
  dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
  plugins: [new UnsupportedSyntaxPlugin()],
});

describe("inList", () => {
  it("binds a JS array as a list for IN (...)", () => {
    const query = db
      .selectFrom("events")
      .select("kind")
      .where("kind", "in", inList(["view", "o'click"]))
      .compile();
    expect(query.sql).toBe(`select "kind" from "events" where "kind" in ('view', 'o''click')`);
  });

  it("binds numbers, and works inside raw SQL", () => {
    const query = sql`select 1 from events where score in ${inList([1, -2, 3])}`.compile(db);
    expect(query.sql).toBe("select 1 from events where score in (1, (-2), 3)");
  });

  it("refuses an empty list, which Basin cannot parse", () => {
    expect(() => inList([])).toThrow(BasinSqlError);
  });
});

describe("dateTrunc", () => {
  it.each(["second", "minute", "hour", "day", "week", "month", "quarter", "year"] as const)(
    "buckets by %s with date_trunc",
    (unit) => {
      const query = db
        .selectFrom("events")
        .select((eb) => [dateTrunc(unit, eb.ref("occurred_at")).as("bucket"), eb.fn.countAll<number>().as("n")])
        .groupBy(sql.ref("bucket"))
        .compile();
      expect(query.sql).toBe(
        `select date_trunc('${unit}', "occurred_at") as "bucket", count(*) as "n" from "events" group by "bucket"`,
      );
    },
  );

  it("refuses a unit it does not know, before it reaches the SQL", () => {
    expect(() => dateTrunc("fortnight" as never, sql.ref("occurred_at"))).toThrow(/fortnight/);
  });
});

describe("bool", () => {
  it("compiles true and false to real SQL booleans", () => {
    const query = db
      .selectFrom("events")
      .select([bool(true).as("t"), bool(false).as("f")])
      .where("is_bot", "=", bool(false))
      .compile();
    expect(query.sql).toBe(`select TRUE as "t", FALSE as "f" from "events" where "is_bot" = FALSE`);
  });

  it("a plain JS boolean value compiles the same way", () => {
    const query = db.selectFrom("events").select("kind").where("is_bot", "=", true).compile();
    expect(query.sql).toBe(`select "kind" from "events" where "is_bot" = TRUE`);
  });
});
