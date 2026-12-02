// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { CamelCasePlugin, Kysely, sql } from "kysely";
import { BasinDialect } from "kysely-basin";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineTable } from "../table/define";
import { gameEvents, interactions, manifest, pageViews, version } from "../testing/exampleTables";
import type { VersionManifest } from "../versions/manifest";
import { readTargets } from "./targets";
import { VersionUnionPlugin } from "./union";

type Loose = Record<string, Record<string, unknown>>;

function db(
  tables = [pageViews, interactions, gameEvents],
  versions: VersionManifest = manifest,
  missing: string[] = [],
) {
  return new Kysely<Loose>({
    dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
    plugins: [
      new CamelCasePlugin(),
      new VersionUnionPlugin({ targets: readTargets(tables, versions), isMissing: (name) => missing.includes(name) }),
    ],
  });
}

const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-02T00:00:00.000Z");
const count = (text: string, part: string) => text.split(part).length - 1;

describe("a table with one version", () => {
  it("reads the physical table in place, and bounds __ingest_ts by the defaults: from - 5 minutes, to + 1 hour", () => {
    const text = db()
      .selectFrom("pageViews")
      .select(["page"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;
    expect(text).toBe(
      `select "page" from "analytics"."page_views__11111111" as "page_views" where "tenant_id" = 'acme' and "occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z' and "occurred_at" < TIMESTAMP '2026-11-02T00:00:00.000Z' and "page_views"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z' and "page_views"."__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`,
    );
  });

  it("uses a table's own maxLateness and clockSkew", () => {
    const text = db()
      .selectFrom("interactions")
      .select(["sessionId"])
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;
    expect(text).toContain(`"interactions"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:59:00.000Z'`);
    expect(text).toContain(`"interactions"."__ingest_ts" < TIMESTAMP '2026-11-02T06:00:00.000Z'`);
  });

  it("bounds both sides for between, for equality, and for a bound written value-first", () => {
    const between = db()
      .selectFrom("pageViews")
      .select("page")
      .where((eb) => eb.between("occurredAt", from, to))
      .compile().sql;
    expect(between).toContain(`"__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`);
    expect(between).toContain(`"__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`);
    const flipped = db()
      .selectFrom("pageViews")
      .select("page")
      .where((eb) => eb(eb.val(to), ">", eb.ref("occurredAt").$castTo<Date>()))
      .compile().sql;
    expect(flipped).toContain(`"__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`);
    const equal = db().selectFrom("pageViews").select("page").where("occurredAt", "=", from).compile().sql;
    expect(equal).toContain(`"page_views"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`);
    expect(equal).toContain(`"page_views"."__ingest_ts" < TIMESTAMP '2026-11-01T01:00:00.000Z'`);
  });

  it("shifts a bound that is not a literal with interval arithmetic", () => {
    const text = db()
      .selectFrom("pageViews")
      .select("page")
      .where("occurredAt", ">=", sql<Date>`now() - interval '1 day'`)
      .compile().sql;
    expect(text).toContain(`"page_views"."__ingest_ts" >= (now() - interval '1 day') - interval '300 seconds'`);
  });

  it("adds no ingest bound to a query with no time bound", () => {
    expect(db().selectFrom("pageViews").select("page").where("tenantId", "=", "acme").compile().sql).not.toContain(
      "__ingest_ts",
    );
  });

  it("reads ingestTs as __ingest_ts, keyed back to ingestTs", () => {
    const text = db()
      .selectFrom("pageViews")
      .select(["page", "ingestTs"])
      .where("ingestTs", ">=", from)
      .orderBy("ingestTs")
      .compile().sql;
    expect(text).toBe(
      `select "page", "__ingest_ts" as "ingest_ts" from "analytics"."page_views__11111111" as "page_views" where "__ingest_ts" >= TIMESTAMP '2026-11-01T00:00:00.000Z' order by "__ingest_ts"`,
    );
  });
});

describe("a table with two versions", () => {
  const query = () =>
    db()
      .selectFrom("gameEvents")
      .select(["playerId", "score", "mode"])
      .where("playerId", "=", "p1")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;

  it("unions both with UNION ALL, projecting the older to the current shape with NULL cast for the absent column", () => {
    const text = query();
    expect(count(text, " union all ")).toBe(1);
    expect(text).toContain(
      `select cast(null as string) as "mode", "game_events"."occurred_at", "game_events"."player_id", "game_events"."score", "game_events"."__ingest_ts" from "analytics"."game_events__a3f1aaaa" as "game_events"`,
    );
    expect(text).toContain(
      `select "game_events"."mode", "game_events"."occurred_at", "game_events"."player_id", "game_events"."score", "game_events"."__ingest_ts" from "analytics"."game_events__9c2d9999" as "game_events"`,
    );
  });

  it("carries every predicate in both branches, the derived ingest bound included, and none outside the union", () => {
    const text = query();
    for (const predicate of [
      `"player_id" = 'p1'`,
      `"occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`,
      `"occurred_at" < TIMESTAMP '2026-11-02T00:00:00.000Z'`,
      `"game_events"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`,
      `"game_events"."__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`,
    ]) {
      expect(count(text, predicate), predicate).toBe(2);
    }
    expect(text.slice(text.lastIndexOf(") as "))).toBe(`) as "game_events"`);
  });

  it("casts a column whose type changed between versions", () => {
    const older = gameEvents.fields.map((field) =>
      field.name === "score" ? { ...field, type: "string" as const } : field,
    );
    const versions: VersionManifest = {
      format: 1,
      tables: {
        gameEvents: {
          namespace: "analytics",
          versions: [
            version("game_events__0000aaaa", older, false),
            version("game_events__9c2d9999", gameEvents.fields),
          ],
        },
      },
    };
    const text = db([gameEvents], versions).selectFrom("gameEvents").select("score").compile().sql;
    expect(text).toContain(`cast("game_events"."score" as bigint) as "score"`);
  });

  it("keeps a correlated term outside its branches, and pushes the rest", () => {
    const text = db()
      .selectFrom("gameEvents as g")
      .select("g.playerId")
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom("gameEvents as h")
            .select("h.playerId")
            .whereRef("h.playerId", "=", "g.playerId")
            .where("h.score", ">", 5),
        ),
      )
      .compile().sql;
    expect(count(text, `"h"."score" > 5`)).toBe(2);
    expect(text).toContain(`) as "h" where "h"."player_id" = "g"."player_id")`);
  });

  it("does not push a WHERE term into a left-joined table, which would change what the join keeps", () => {
    const text = db()
      .selectFrom("pageViews as p")
      .leftJoin("gameEvents as g", "g.playerId", "p.sessionId")
      .select(["p.page", "g.mode"])
      .where("g.score", ">", 5)
      .compile().sql;
    expect(text).toMatch(/\) as "g" on "g"\."player_id" = "p"\."session_id" where "g"\."score" > 5$/);
  });

  it("pushes a joined table's own ON terms into each of its branches", () => {
    const text = db()
      .selectFrom("pageViews as p")
      .innerJoin("gameEvents as g", (join) => join.onRef("g.playerId", "=", "p.sessionId").on("g.score", ">", 5))
      .select(["p.page"])
      .compile().sql;
    expect(count(text, `"g"."score" > 5`)).toBe(3);
  });

  it("pushes a WHERE term on an inner-joined table into each of its branches, and drops it from the outer WHERE", () => {
    const text = db()
      .selectFrom("pageViews as p")
      .innerJoin("gameEvents as g", "g.playerId", "p.sessionId")
      .select(["p.page"])
      .where("g.score", ">", 5)
      .where("g.occurredAt", ">=", from)
      .compile().sql;
    expect(count(text, `"g"."score" > 5`)).toBe(2);
    expect(count(text, `"g"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`)).toBe(2);
    expect(text).toMatch(/\) as "g" on "g"\."player_id" = "p"\."session_id"$/);
  });

  it("reads a filter on a column an older version lacks as NULL in that version's branch, never as the missing column", () => {
    const text = db().selectFrom("gameEvents").select(["playerId", "mode"]).where("mode", "=", "ranked").compile().sql;
    const [older, newer] = text.split(" union all ");
    expect(older).toContain(`where cast(null as string) = 'ranked'`);
    expect(older).not.toMatch(/where "(game_events"\.")?mode"/);
    expect(newer).toContain(`where "mode" = 'ranked'`);
  });

  it("compares a retyped column at its current type in an older version's branch", () => {
    const older = gameEvents.fields.map((field) =>
      field.name === "score" ? { ...field, type: "string" as const } : field,
    );
    const versions: VersionManifest = {
      format: 1,
      tables: {
        gameEvents: {
          namespace: "analytics",
          versions: [
            version("game_events__0000aaaa", older, false),
            version("game_events__9c2d9999", gameEvents.fields),
          ],
        },
      },
    };
    const text = db([gameEvents], versions)
      .selectFrom("gameEvents as g")
      .select("g.score")
      .where("g.score", ">", 5)
      .compile().sql;
    const [first, second] = text.split(" union all ");
    expect(first).toContain(`where cast("g"."score" as bigint) > 5`);
    expect(second).toContain(`where "g"."score" > 5`);
  });

  it("keeps a WHERE term on the FROM table in the outer WHERE when a right or full join makes that table nullable", () => {
    const right = db()
      .selectFrom("gameEvents as g")
      .rightJoin("pageViews as p", "p.sessionId", "g.playerId")
      .select(["p.page"])
      .where("g.score", ">", 5)
      .compile().sql;
    const full = db()
      .selectFrom("gameEvents as g")
      .fullJoin("pageViews as p", "p.sessionId", "g.playerId")
      .select(["p.page"])
      .where("g.score", ">", 5)
      .compile().sql;
    for (const text of [right, full]) {
      expect(text).toMatch(/ where "g"\."score" > 5$/);
      expect(count(text, `"g"."score" > 5`)).toBe(1);
    }
  });

  it("keeps a WHERE term on an inner-joined table outside its branches when a later right join makes it nullable", () => {
    const text = db()
      .selectFrom("pageViews as p")
      .innerJoin("gameEvents as g", "g.playerId", "p.sessionId")
      .rightJoin("interactions as i", "i.sessionId", "p.sessionId")
      .select(["i.sessionId"])
      .where("g.score", ">", 5)
      .compile().sql;
    expect(text).toMatch(/ where "g"\."score" > 5$/);
    expect(count(text, `"g"."score" > 5`)).toBe(1);
  });

  it("never pushes a right-joined table's own ON terms into it, since that table keeps every row", () => {
    const text = db()
      .selectFrom("pageViews as p")
      .rightJoin("gameEvents as g", (join) => join.onRef("g.playerId", "=", "p.sessionId").on("g.score", ">", 5))
      .select(["p.page"])
      .compile().sql;
    expect(count(text, `"g"."score" > 5`)).toBe(1);
    expect(text).toMatch(/\) as "g" on "g"\."player_id" = "p"\."session_id" and "g"\."score" > 5$/);
  });

  it("leaves out a version whose table does not exist yet, reading the newest in place", () => {
    const text = db(undefined, undefined, ["game_events__a3f1aaaa"])
      .selectFrom("gameEvents")
      .select("playerId")
      .compile().sql;
    expect(text).toBe(`select "player_id" from "analytics"."game_events__9c2d9999" as "game_events"`);
  });

  it("reads an older version left alone through its projection, so a column it lacks is still NULL", () => {
    const text = db(undefined, undefined, ["game_events__9c2d9999"])
      .selectFrom("gameEvents")
      .select(["playerId", "mode"])
      .compile().sql;
    expect(text).toBe(
      `select "player_id", "mode" from (select cast(null as string) as "mode", "game_events"."occurred_at", "game_events"."player_id", "game_events"."score", "game_events"."__ingest_ts" from "analytics"."game_events__a3f1aaaa" as "game_events") as "game_events"`,
    );
  });

  it("keeps raw SQL naming a column it cannot place outside the branches", () => {
    const text = db()
      .selectFrom("gameEvents")
      .select("playerId")
      .where(sql<boolean>`some_udf(player_id)`)
      .compile().sql;
    expect(text.endsWith(`as "game_events" where some_udf(player_id)`)).toBe(true);
  });
});

describe("a discriminated-union table", () => {
  it("compiles a variant select with the discriminator predicate", () => {
    const text = db()
      .selectFrom("clickInteractions")
      .select(["element", "page"])
      .where("tenantId", "=", "acme")
      .compile().sql;
    expect(text).toBe(
      `select "element", "page" from "analytics"."interactions__22222222" as "click_interactions" where "tenant_id" = 'acme' and "click_interactions"."event_type" = 'click'`,
    );
  });

  it("keeps a variant's discriminator inside the variant when a right join would otherwise keep its other rows", () => {
    const nullable = db()
      .selectFrom("clickInteractions as c")
      .rightJoin("pageViews as p", "p.sessionId", "c.sessionId")
      .select(["p.page", "c.element"])
      .compile().sql;
    expect(nullable).toContain(`"c"."event_type" = 'click') as "c" right join`);
    expect(nullable).toMatch(
      / right join "analytics"\."page_views__11111111" as "p" on "p"\."session_id" = "c"\."session_id"$/,
    );
    const preserved = db()
      .selectFrom("pageViews as p")
      .rightJoin("clickInteractions as c", "c.sessionId", "p.sessionId")
      .select(["p.page", "c.element"])
      .compile().sql;
    expect(preserved).toContain(`"c"."event_type" = 'click') as "c" on "c"."session_id" = "p"."session_id"`);
    expect(preserved).not.toContain(`and "c"."event_type" = 'click'`);
  });

  it("reads the base table across variants with no discriminator", () => {
    const text = db()
      .selectFrom("interactions")
      .select(["eventType", (eb) => eb.fn.countAll().as("n")])
      .where("tenantId", "=", "acme")
      .groupBy("eventType")
      .compile().sql;
    expect(text).toBe(
      `select "event_type", count(*) as "n" from "analytics"."interactions__22222222" as "interactions" where "tenant_id" = 'acme' group by "event_type"`,
    );
  });

  it("puts the discriminator and every predicate in each branch once a field added to one variant mints a version, projecting only that variant's columns", () => {
    const [pageView, click, download] = interactions.schema.options;
    const table = defineTable({
      name: "interactions",
      namespace: "analytics",
      schema: z.discriminatedUnion("eventType", [
        pageView,
        click.extend({ referrer: z.string().nullable().describe("The referring page.") }),
        download,
      ]),
      timeField: "occurredAt",
    });
    const versions: VersionManifest = {
      format: 1,
      tables: {
        interactions: {
          namespace: "analytics",
          versions: [
            version("interactions__22222222", interactions.fields, false),
            version("interactions__33333333", table.fields),
          ],
        },
      },
    };
    const text = db([table], versions)
      .selectFrom("clickInteractions")
      .select(["element", "referrer"])
      .where("occurredAt", ">=", from)
      .compile().sql;
    expect(count(text, `"click_interactions"."event_type" = 'click'`)).toBe(2);
    expect(count(text, `"occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`)).toBe(2);
    expect(text).toContain(`cast(null as string) as "referrer"`);
    expect(text).not.toContain(`"file"`);
    expect(text).not.toContain(`"bytes"`);
  });
});
