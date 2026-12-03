// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  BinaryOperationNode,
  CamelCasePlugin,
  ColumnNode,
  createQueryId,
  Kysely,
  type OperationNode,
  OperatorNode,
  ReferenceNode,
  SelectQueryNode,
  sql,
  TableNode,
  ValueNode,
  WhereNode,
} from "kysely";
import { BasinDialect } from "kysely-basin";
import { BasinQueryCompiler } from "kysely-basin/src/compiler";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineTable, type Table } from "../table/define";
import {
  conversions,
  gameEvents,
  interactions,
  manifest,
  pageViews,
  pageViewsDaily,
  sessions,
  version,
} from "../testing/exampleTables";
import type { VersionManifest } from "../versions/manifest";
import { readTargets } from "./targets";
import { type ReadTarget, VersionUnionPlugin, windowBounds } from "./union";

type Loose = Record<string, Record<string, unknown>>;

function db(
  tables: readonly Table[] = [pageViews, interactions, gameEvents],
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

describe("a derived table", () => {
  it("takes no ingest bound: its partitioning on the time column prunes, and its ingest time is when it was materialized", () => {
    const text = db([pageViewsDaily])
      .selectFrom("pageViewsDaily")
      .select(["page", "views"])
      .where("tenantId", "=", "acme")
      .where("day", ">=", from)
      .where("day", "<", to)
      .compile().sql;
    expect(text).toBe(
      `select "page", "views" from "analytics"."page_views_daily__dddd0001" as "page_views_daily" where "tenant_id" = 'acme' and "day" >= TIMESTAMP '2026-11-01T00:00:00.000Z' and "day" < TIMESTAMP '2026-11-02T00:00:00.000Z'`,
    );
  });
});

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

describe("a manifest that lists one table twice", () => {
  const twice = (name: keyof typeof manifest.tables): VersionManifest => {
    const entry = manifest.tables[name];
    if (entry === undefined) throw new Error(`no ${name} in the manifest`);
    return {
      ...manifest,
      tables: { ...manifest.tables, [name]: { ...entry, versions: [...entry.versions, ...entry.versions] } },
    };
  };

  it("reads a table listed twice once, in place", () => {
    const text = db(undefined, twice("pageViews")).selectFrom("pageViews").select("page").compile().sql;
    expect(text).toBe(`select "page" from "analytics"."page_views__11111111" as "page_views"`);
  });

  it("unions each table of a multi-version manifest once", () => {
    const text = db(undefined, twice("gameEvents")).selectFrom("gameEvents").select("playerId").compile().sql;
    expect(count(text, " union all ")).toBe(1);
    expect(count(text, `"analytics"."game_events__a3f1aaaa"`)).toBe(1);
    expect(count(text, `"analytics"."game_events__9c2d9999"`)).toBe(1);
  });

  it("puts each table into a latest-wins window once", () => {
    const text = db([sessions], twice("sessions")).selectFrom("sessions").select("sessionId").compile().sql;
    expect(count(text, " union all ")).toBe(1);
    expect(count(text, "qualify ")).toBe(1);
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

describe("a latest-wins table", () => {
  const latest = (
    tables: readonly Table[] = [sessions],
    versions: VersionManifest = manifest,
    missing: string[] = [],
  ) => db(tables, versions, missing);
  const QUALIFY = `qualify row_number() over (partition by "sessions"."tenant_id", "sessions"."session_id" order by "sessions"."closed_at" desc, "sessions"."__ingest_ts" desc) = 1`;

  it("runs the QUALIFY once, over the union of every version, and leaves every filter outside it", () => {
    const text = latest()
      .selectFrom("sessions")
      .select(["sessionId", "pageViews"])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .compile().sql;
    expect(count(text, "qualify ")).toBe(1);
    expect(count(text, " union all ")).toBe(1);
    expect(text).toContain(`) as "sessions" ${QUALIFY}) as "sessions" where `);
    expect(text.indexOf("qualify ")).toBeGreaterThan(text.indexOf(" union all "));
    expect(text).toMatch(
      / where "tenant_id" = 'acme' and "started_at" >= TIMESTAMP '2026-11-01T00:00:00\.000Z' and "started_at" < TIMESTAMP '2026-11-02T00:00:00\.000Z'$/,
    );
    for (const outside of [`"tenant_id" = 'acme'`, `"started_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`]) {
      expect(count(text, outside), outside).toBe(1);
    }
  });

  it("pushes into each branch only the fixed-per-key bound widened by maxLateness, with the __ingest_ts bound it implies", () => {
    const text = latest()
      .selectFrom("sessions")
      .select(["sessionId"])
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .compile().sql;
    const union = text.slice(0, text.indexOf(`) as "sessions" qualify `));
    for (const branch of union.split(" union all ")) {
      expect(branch).toContain(
        `where "sessions"."started_at" >= TIMESTAMP '2026-10-31T22:00:00.000Z' and "sessions"."started_at" <= TIMESTAMP '2026-11-02T02:00:00.000Z' and "sessions"."__ingest_ts" >= TIMESTAMP '2026-10-31T21:55:00.000Z' and "sessions"."__ingest_ts" < TIMESTAMP '2026-11-02T04:00:00.000Z'`,
      );
      expect(branch).not.toContain(`"tenant_id" = 'acme'`);
    }
    expect(count(text, `"sessions"."started_at" >= TIMESTAMP '2026-10-31T22:00:00.000Z'`)).toBe(2);
  });

  it("keeps a comparison of the fixed column with another column outside the QUALIFY, never in a branch", () => {
    const text = latest()
      .selectFrom("sessions")
      .select("sessionId")
      .where("tenantId", "=", "acme")
      .where("startedAt", ">=", from)
      .where("startedAt", "<", to)
      .whereRef("startedAt", ">=", "closedAt")
      .compile().sql;
    const union = text.slice(0, text.indexOf(`) as "sessions" qualify `));
    expect(union).not.toContain('closed_at") -');
    expect(union).not.toContain(`>= ("closed_at")`);
    expect(count(text, `"started_at" >= "closed_at"`)).toBe(1);
    expect(text.indexOf(`"started_at" >= "closed_at"`)).toBeGreaterThan(text.indexOf("qualify "));
  });

  it("applies a filter on any other column outside the QUALIFY, never in a branch", () => {
    const text = latest()
      .selectFrom("sessions")
      .select(["sessionId"])
      .where("pageViews", ">", 3)
      .where("closedAt", ">=", from)
      .where("exitPage", "=", "/checkout")
      .compile().sql;
    for (const term of [`"page_views" > 3`, `"closed_at" >= TIMESTAMP`, `"exit_page" = '/checkout'`]) {
      expect(count(text, term), term).toBe(1);
      expect(text.indexOf(term), term).toBeGreaterThan(text.indexOf("qualify "));
    }
    expect(text).not.toContain('__ingest_ts" >=');
  });

  it("reads a table with one version through the same window over its projection, with the bounds in its one branch", () => {
    const one: VersionManifest = {
      format: 1,
      tables: { sessions: { namespace: "analytics", versions: [version("sessions__5e550002", sessions.fields)] } },
    };
    const text = latest([sessions], one)
      .selectFrom("sessions")
      .select(["sessionId"])
      .where("tenantId", "=", "acme")
      .where("startedAt", "=", from)
      .compile().sql;
    expect(text).toBe(
      `select "session_id" from (select "sessions"."closed_at", "sessions"."exit_page", "sessions"."page_views", "sessions"."session_id", "sessions"."started_at", "sessions"."tenant_id", "sessions"."__ingest_ts" from (select "sessions"."closed_at", "sessions"."exit_page", "sessions"."page_views", "sessions"."session_id", "sessions"."started_at", "sessions"."tenant_id", "sessions"."__ingest_ts" from "analytics"."sessions__5e550002" as "sessions" where "sessions"."started_at" >= TIMESTAMP '2026-10-31T22:00:00.000Z' and "sessions"."started_at" <= TIMESTAMP '2026-11-01T02:00:00.000Z' and "sessions"."__ingest_ts" >= TIMESTAMP '2026-10-31T21:55:00.000Z' and "sessions"."__ingest_ts" < TIMESTAMP '2026-11-01T04:00:00.000Z') as "sessions" ${QUALIFY}) as "sessions" where "tenant_id" = 'acme' and "started_at" = TIMESTAMP '2026-11-01T00:00:00.000Z'`,
    );
  });

  it("pushes no bound into any branch of a table that declares no fixed-per-key column", () => {
    const Snapshot = z
      .object({
        productId: z.string().describe("The product."),
        price: z.number().describe("Its price."),
        updatedAt: z.date().describe("When this copy was written."),
      })
      .describe("A product's current price.");
    const prices = defineTable({
      name: "prices",
      namespace: "catalog",
      schema: Snapshot,
      timeField: "updatedAt",
      latestWins: { key: "productId", orderBy: "updatedAt" },
    });
    const versions: VersionManifest = {
      format: 1,
      tables: {
        prices: {
          namespace: "catalog",
          versions: [version("prices__00000001", prices.fields, false), version("prices__00000002", prices.fields)],
        },
      },
    };
    const text = db([prices], versions)
      .selectFrom("prices")
      .select(["productId", "price"])
      .where("updatedAt", ">=", from)
      .where("updatedAt", "<", to)
      .compile().sql;
    expect(text).toBe(
      `select "product_id", "price" from (select "prices"."price", "prices"."product_id", "prices"."updated_at", "prices"."__ingest_ts" from (select "prices"."price", "prices"."product_id", "prices"."updated_at", "prices"."__ingest_ts" from "catalog"."prices__00000001" as "prices" union all select "prices"."price", "prices"."product_id", "prices"."updated_at", "prices"."__ingest_ts" from "catalog"."prices__00000002" as "prices") as "prices" qualify row_number() over (partition by "prices"."product_id" order by "prices"."updated_at" desc, "prices"."__ingest_ts" desc) = 1) as "prices" where "updated_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z' and "updated_at" < TIMESTAMP '2026-11-02T00:00:00.000Z'`,
    );
  });

  it("keeps a left-joined latest-wins table's ON terms in the ON, and pushes only its fixed bound", () => {
    const text = latest([pageViews, sessions])
      .selectFrom("pageViews as p")
      .leftJoin("sessions as s", (join) =>
        join.onRef("s.sessionId", "=", "p.sessionId").on("s.pageViews", ">", 1).on("s.startedAt", ">=", from),
      )
      .select(["p.page", "s.exitPage"])
      .compile().sql;
    expect(count(text, `"s"."page_views" > 1`)).toBe(1);
    expect(text).toMatch(
      /\) as "s" on "s"\."session_id" = "p"\."session_id" and "s"\."page_views" > 1 and "s"\."started_at" >= TIMESTAMP '2026-11-01T00:00:00\.000Z'$/,
    );
    expect(count(text, `"s"."started_at" >= TIMESTAMP '2026-10-31T22:00:00.000Z'`)).toBe(2);
  });

  it("leaves a version whose table does not exist yet out of the window's union", () => {
    const text = latest(undefined, undefined, ["sessions__5e550002"])
      .selectFrom("sessions")
      .select("sessionId")
      .compile().sql;
    expect(text).not.toContain("sessions__5e550002");
    expect(count(text, "qualify ")).toBe(1);
  });
});

describe("a deduped read", () => {
  it("reads the table itself as an ordinary table, every copy kept", () => {
    const text = db([conversions]).selectFrom("conversions").select("eventId").compile().sql;
    expect(text).not.toContain("qualify");
  });

  it("keeps one row per tenant and key over the union of every version, newest ingest first, with only the fixed bound pushed", () => {
    const text = db([conversions])
      .selectFrom("conversionsDeduped")
      .select(["goal", (eb) => eb.fn.countAll().as("n")])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .where("revenue", ">", 10)
      .groupBy("goal")
      .compile().sql;
    expect(count(text, "qualify ")).toBe(1);
    expect(count(text, " union all ")).toBe(1);
    expect(text).toContain(
      `qualify row_number() over (partition by "conversions_deduped"."tenant_id", "conversions_deduped"."event_id" order by "conversions_deduped"."__ingest_ts" desc) = 1) as "conversions_deduped" where "tenant_id" = 'acme'`,
    );
    expect(count(text, `"conversions_deduped"."occurred_at" >= TIMESTAMP '2026-10-31T23:00:00.000Z'`)).toBe(2);
    expect(count(text, `"conversions_deduped"."__ingest_ts" >= TIMESTAMP '2026-10-31T22:55:00.000Z'`)).toBe(2);
    expect(count(text, `"revenue" > 10`)).toBe(1);
    expect(text).toContain(`from "analytics"."conversions__c0de0001" as "conversions_deduped"`);
  });

  it("filters a variant by its discriminator outside the QUALIFY, so the window spans every variant", () => {
    const events = defineTable({
      name: "events",
      namespace: "analytics",
      schema: interactions.schema,
      timeField: "occurredAt",
      dedupe: { key: ["sessionId", "occurredAt"] },
    });
    const versions: VersionManifest = {
      format: 1,
      tables: { events: { namespace: "analytics", versions: [version("events__eeee0001", events.fields)] } },
    };
    const text = db([events], versions).selectFrom("clickEventsDeduped").select("element").compile().sql;
    expect(text).toMatch(/ = 1\) as "click_events_deduped" where "click_events_deduped"\."event_type" = 'click'$/);
    const kept = db([events], versions)
      .selectFrom("pageViewEvents as p")
      .rightJoin("clickEventsDeduped as c", "c.sessionId", "p.sessionId")
      .select(["c.element"])
      .compile().sql;
    expect(kept).toContain(
      `= 1) as "c" where "c"."event_type" = 'click') as "c" on "c"."session_id" = "p"."session_id"`,
    );
  });
});

describe("a table with no version present", () => {
  const all = [
    "page_views__11111111",
    "interactions__22222222",
    "game_events__a3f1aaaa",
    "game_events__9c2d9999",
    "sessions__5e550001",
    "sessions__5e550002",
    "conversions__c0de0001",
    "conversions__c0de0002",
  ];
  const empty = (tables: readonly Table[] = [pageViews, interactions, gameEvents], missing = all) =>
    db(tables, manifest, missing);

  it("reads as an empty table carrying each current column at its type, and __ingest_ts", () => {
    const text = empty()
      .selectFrom("gameEvents")
      .select("playerId")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;
    expect(text).toBe(
      `select "player_id" from (select cast(null as string) as "mode", cast(null as timestamp) as "occurred_at", cast(null as string) as "player_id", cast(null as bigint) as "score", cast(null as timestamp) as "__ingest_ts" where false) as "game_events"`,
    );
  });

  it("projects only a variant's columns, and drops its discriminator with every term moved into it", () => {
    const text = empty()
      .selectFrom("clickInteractions")
      .select("element")
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .compile().sql;
    expect(text).toMatch(/^select "element" from \(select .* where false\) as "click_interactions"$/);
    expect(text).toContain(`cast(null as string) as "element"`);
    expect(text).not.toContain(`as "file"`);
    expect(text).not.toContain("interactions__22222222");
    expect(text).not.toContain("'click'");
  });

  it("leaves the other side of a join physical, keeping the join and its ON", () => {
    const text = db([pageViews, gameEvents], manifest, ["game_events__a3f1aaaa", "game_events__9c2d9999"])
      .selectFrom("pageViews")
      .innerJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId")
      .select(["pageViews.page", "gameEvents.score"])
      .where("pageViews.tenantId", "=", "acme")
      .compile().sql;
    expect(text).toContain(`from "analytics"."page_views__11111111" as "page_views"`);
    expect(text).toContain(`inner join (select cast(null as string) as "mode"`);
    expect(text).toContain(`where false) as "game_events" on "game_events"."player_id" = "page_views"."session_id"`);
    expect(text).not.toContain("game_events__");
  });

  it("reads as an empty table inside an EXISTS", () => {
    const text = db([pageViews, gameEvents], manifest, ["game_events__a3f1aaaa", "game_events__9c2d9999"])
      .selectFrom("pageViews")
      .select("page")
      .where((eb) =>
        eb.exists(
          eb.selectFrom("gameEvents").select("playerId").whereRef("gameEvents.playerId", "=", "pageViews.sessionId"),
        ),
      )
      .compile().sql;
    expect(text).toContain(`where exists (select "player_id" from (select cast(null as string) as "mode"`);
    expect(text).not.toContain("game_events__");
  });

  it("reads a latest-wins table and a deduped twin as empty tables, with no window", () => {
    for (const name of ["sessions", "conversionsDeduped"] as const) {
      const text = empty([sessions, conversions])
        .selectFrom(name)
        .select("tenantId")
        .where("tenantId", "=", "acme")
        .compile().sql;
      expect(text).toMatch(/^select "tenant_id" from \(select .* where false\) as "[a-z_]+"$/);
      expect(text).not.toContain("qualify");
    }
  });

  it("is not used while one version is present", () => {
    const text = empty([gameEvents], ["game_events__9c2d9999"])
      .selectFrom("gameEvents")
      .select("playerId")
      .compile().sql;
    expect(text).toContain("game_events__a3f1aaaa");
    expect(text).not.toContain("where false");
  });

  it("rewrites the query it was handed again, against what is missing now", () => {
    const missing: string[] = [];
    const plugin = new VersionUnionPlugin({
      targets: readTargets([gameEvents], manifest),
      isMissing: (name) => missing.includes(name),
    });
    const compiler = new BasinQueryCompiler();
    const kysely = new Kysely<Loose>({
      dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
      plugins: [new CamelCasePlugin(), plugin],
    });
    const compiled = kysely.selectFrom("gameEvents").select("playerId").compile();
    expect(compiled.sql).toContain("union all");
    missing.push("game_events__a3f1aaaa", "game_events__9c2d9999");
    const again = plugin.rewriteAgain(compiled.queryId);
    expect(again).toBeDefined();
    expect(compiler.compileQuery(again as typeof compiled.query, compiled.queryId).sql).toContain("where false");
    expect(plugin.rewriteAgain(createQueryId())).toBeUndefined();
  });
});

describe("windowBounds", () => {
  const reference = { target: readTargets([sessions], manifest).get("sessions") as ReadTarget, alias: "s" };
  const term = (column: string, operator: string, at: Date) =>
    BinaryOperationNode.create(
      ReferenceNode.create(ColumnNode.create(column), TableNode.create("s")),
      OperatorNode.create(operator as ">="),
      ValueNode.create(at),
    );
  const spelled = (terms: readonly OperationNode[]) =>
    terms.map(
      (node) =>
        new BasinQueryCompiler().compileQuery(
          { ...SelectQueryNode.createFrom([TableNode.create("t")]), where: WhereNode.create(node) },
          createQueryId(),
        ).sql,
    );

  it("widens a bound on the fixed column by maxLateness, and adds the ingest bound the widened one implies", () => {
    expect(spelled(windowBounds([term("started_at", ">=", from)], reference, "started_at"))).toEqual([
      `select from "t" where "s"."started_at" >= TIMESTAMP '2026-10-31T22:00:00.000Z'`,
      `select from "t" where "s"."__ingest_ts" >= TIMESTAMP '2026-10-31T21:55:00.000Z'`,
    ]);
    expect(spelled(windowBounds([term("started_at", "<", to)], reference, "started_at"))).toEqual([
      `select from "t" where "s"."started_at" <= TIMESTAMP '2026-11-02T02:00:00.000Z'`,
      `select from "t" where "s"."__ingest_ts" < TIMESTAMP '2026-11-02T04:00:00.000Z'`,
    ]);
  });

  it("finds nothing on another column", () => {
    expect(windowBounds([term("closed_at", ">=", from)], reference, "started_at")).toEqual([]);
  });

  it("takes no bound that reads a column of the table, which a key's copies need not share", () => {
    const against = (column: ColumnNode) =>
      BinaryOperationNode.create(
        ReferenceNode.create(ColumnNode.create("started_at"), TableNode.create("s")),
        OperatorNode.create(">="),
        ReferenceNode.create(column, column === bare ? undefined : TableNode.create("s")),
      );
    const bare = ColumnNode.create("closed_at");
    expect(windowBounds([against(ColumnNode.create("closed_at"))], reference, "started_at")).toEqual([]);
    expect(windowBounds([against(bare)], reference, "started_at")).toEqual([]);
  });
});

describe("a stable-stream table", () => {
  const T = "2026-11-01T12:00:00.000Z";
  const stable = (tableName: string, fields: Table["fields"], cutoverAt: string | null) => ({
    ...version(tableName, fields),
    stream: "stable" as const,
    cutoverAt,
  });
  const split: VersionManifest = {
    format: 1,
    tables: {
      ...manifest.tables,
      gameEvents: {
        namespace: "analytics",
        versions: [
          stable(
            "game_events__a3f1aaaa",
            gameEvents.fields.filter((field) => field.name !== "mode"),
            null,
          ),
          stable("game_events__9c2d9999", gameEvents.fields, T),
        ],
      },
      pageViews: { namespace: "analytics", versions: [stable("page_views__11111111", pageViews.fields, null)] },
    },
  };
  const query = (target = "gameEvents") =>
    db([pageViews, interactions, gameEvents], split)
      .selectFrom(target)
      .selectAll()
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;

  it("reads the version before the cutover below T and the one after from T on, each branch keeping its pruning bound", () => {
    const text = query();
    const [older, newer] = text.split(" union all ");
    expect(older).toContain(`"game_events"."__ingest_ts" < TIMESTAMP '${T}'`);
    expect(older).not.toContain(`"game_events"."__ingest_ts" >= TIMESTAMP '${T}'`);
    expect(newer).toContain(`"game_events"."__ingest_ts" >= TIMESTAMP '${T}'`);
    expect(newer).not.toContain(`"game_events"."__ingest_ts" < TIMESTAMP '${T}'`);
    for (const branch of [older, newer]) {
      expect(branch).toContain(`"game_events"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`);
      expect(branch).toContain(`"game_events"."__ingest_ts" < TIMESTAMP '2026-11-02T01:00:00.000Z'`);
    }
  });

  it("passes a backfilled row through each branch's window bound, never projecting the backfill column", () => {
    const [older, newer] = query().split(" union all ");
    expect(older).toContain(
      `("game_events"."__ingest_ts" < TIMESTAMP '${T}' or "game_events"."__basin_backfill" = TRUE)`,
    );
    expect(newer).toContain(
      `("game_events"."__ingest_ts" >= TIMESTAMP '${T}' or "game_events"."__basin_backfill" = TRUE)`,
    );
    expect(count(query(), `"game_events"."__basin_backfill"`)).toBe(2);
    expect(query("pageViews")).not.toContain("__basin_backfill");
  });

  it("leaves marker rows out of every branch, and never projects the marker column", () => {
    const text = query();
    expect(count(text, `"game_events"."__basin_marker" is NULL`)).toBe(2);
    expect(count(text, `"game_events"."__basin_marker"`)).toBe(2);
  });

  it("reads a single stable version through a branch, so select * cannot return the marker column", () => {
    const text = query("pageViews");
    expect(text).toContain(`"page_views"."__basin_marker" is NULL`);
    expect(text).toMatch(
      /from \(select "page_views"\."occurred_at", .* from "analytics"\."page_views__11111111" as "page_views" where /,
    );
  });

  it("splits a latest-wins or deduped read's branches on T and leaves out marker rows there too", () => {
    const withConversions: VersionManifest = {
      ...split,
      tables: {
        ...split.tables,
        conversions: {
          namespace: "analytics",
          versions: [
            stable("conversions__c0000001", conversions.fields, null),
            stable("conversions__c0000002", conversions.fields, T),
          ],
        },
      },
    };
    const text = db([conversions], withConversions)
      .selectFrom("conversionsDeduped")
      .selectAll()
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;
    const [older, newer] = text.split(" union all ");
    expect(older).toContain(`"conversions_deduped"."__ingest_ts" < TIMESTAMP '${T}'`);
    expect(newer).toContain(`"conversions_deduped"."__ingest_ts" >= TIMESTAMP '${T}'`);
    expect(count(text, `"conversions_deduped"."__basin_marker" is NULL`)).toBe(2);
    expect(newer).toContain(
      `("conversions_deduped"."__ingest_ts" >= TIMESTAMP '${T}' or "conversions_deduped"."__basin_backfill" = TRUE)`,
    );
    expect(text.indexOf("qualify")).toBeGreaterThan(text.lastIndexOf("__basin_marker"));
    expect(text.indexOf("qualify")).toBeGreaterThan(text.lastIndexOf("__basin_backfill"));
  });

  it("reads the version before the cutover whole while the one after has no table yet, so no row from T on is dropped", () => {
    const text = db([pageViews, interactions, gameEvents], split, ["game_events__9c2d9999"])
      .selectFrom("gameEvents")
      .selectAll()
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;
    expect(text).not.toContain("game_events__9c2d9999");
    expect(text).not.toContain(T);
    expect(text).not.toContain(" union all ");
    expect(text).toContain(`from "analytics"."game_events__a3f1aaaa" as "game_events" where `);
    expect(count(text, `"game_events"."__basin_marker" is NULL`)).toBe(1);
    expect(text).toContain(`"game_events"."__ingest_ts" >= TIMESTAMP '2026-10-31T23:55:00.000Z'`);
  });

  it("reads the version after the cutover from before T while the one before has no table", () => {
    const text = db([pageViews, interactions, gameEvents], split, ["game_events__a3f1aaaa"])
      .selectFrom("gameEvents")
      .selectAll()
      .compile().sql;
    expect(text).not.toContain("game_events__a3f1aaaa");
    expect(text).not.toContain(T);
    expect(count(text, `"game_events"."__basin_marker" is NULL`)).toBe(1);
  });

  it("splits the versions either side of a missing one on the later cutover", () => {
    const T2 = "2026-11-01T18:00:00.000Z";
    const three: VersionManifest = {
      ...split,
      tables: {
        ...split.tables,
        gameEvents: {
          namespace: "analytics",
          versions: [
            ...(split.tables.gameEvents?.versions ?? []),
            stable("game_events__7e7e7777", gameEvents.fields, T2),
          ],
        },
      },
    };
    const text = db([gameEvents], three, ["game_events__9c2d9999"]).selectFrom("gameEvents").selectAll().compile().sql;
    const [older, newer, extra] = text.split(" union all ");
    expect(extra).toBeUndefined();
    expect(older).toContain("game_events__a3f1aaaa");
    expect(older).toContain(`"game_events"."__ingest_ts" < TIMESTAMP '${T2}'`);
    expect(older).not.toContain(T);
    expect(newer).toContain("game_events__7e7e7777");
    expect(newer).toContain(`"game_events"."__ingest_ts" >= TIMESTAMP '${T2}'`);
    expect(count(text, `"game_events"."__basin_marker" is NULL`)).toBe(2);
  });

  it("reads a stable table none of whose versions has a table as empty, naming no version and no marker", () => {
    const text = db([gameEvents], split, ["game_events__a3f1aaaa", "game_events__9c2d9999"])
      .selectFrom("gameEvents")
      .selectAll()
      .where("occurredAt", ">=", from)
      .compile().sql;
    expect(text).not.toContain("game_events__");
    expect(text).not.toContain("__basin_marker");
    expect(text).not.toContain(T);
  });

  it("takes no split for a version that moved from a structured stream: the streams never overlapped", () => {
    const moved: VersionManifest = {
      ...split,
      tables: {
        ...split.tables,
        gameEvents: {
          namespace: "analytics",
          versions: [
            version(
              "game_events__a3f1aaaa",
              gameEvents.fields.filter((field) => field.name !== "mode"),
              false,
            ),
            stable("game_events__9c2d9999", gameEvents.fields, null),
          ],
        },
      },
    };
    const text = db([gameEvents], moved)
      .selectFrom("gameEvents")
      .selectAll()
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .compile().sql;
    expect(text).not.toContain(T);
    const [older, newer] = text.split(" union all ");
    expect(older).not.toContain("__basin_marker");
    expect(newer).toContain(`"game_events"."__basin_marker" is NULL`);
  });
});
