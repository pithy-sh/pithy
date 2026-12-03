// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { Kysely, type KyselyPlugin, type SelectQueryBuilder, sql } from "kysely";
import { BasinDialect } from "kysely-basin";
import { BasinSqlError } from "kysely-basin/src/error";
import { type GuardedTable, RequiredPredicatePlugin } from "kysely-basin/src/guard/requiredPredicate";
import { UnsupportedSyntaxPlugin } from "kysely-basin/src/guard/unsupportedSyntax";
import { bool, DATE_TRUNC_UNITS, dateTrunc, inList } from "kysely-basin/src/portability";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import { parseSystemJobs, SystemJobs } from "../read/systemJob";
import { createSqlClient } from "../sql/client";
import { defineTable } from "../table/define";
import { gameEvents, pageViews } from "../testing/exampleTables";
import { fakeFetch } from "../testing/fakeFetch";
import { ACCOUNT, BUCKET, sqlFailures } from "../testing/probe";
import type { VersionManifest } from "../versions/manifest";
import { type BasinEmulator, startBasinEmulator } from "./emulator";

interface EventRow {
  tenant_id: string;
  kind: string;
  flag: boolean;
  occurred_at: Date;
}
type Database = Record<string, EventRow>;
type Query = SelectQueryBuilder<Database, string, Record<string, unknown>>;

const events = defineTable({
  name: "events",
  namespace: "analytics",
  schema: z
    .object({
      tenantId: z.string().describe("The site."),
      kind: z.string().describe("What happened."),
      flag: z.boolean().describe("A flag."),
      occurredAt: z.date().describe("When."),
    })
    .describe("One event."),
  timeField: "occurredAt",
  tenantField: "tenantId",
});

const nonNullable = ["tenant_id", "kind", "flag", "occurred_at"];
const from = new Date("2026-01-01T00:00:00.000Z");
const to = new Date("2027-01-01T00:00:00.000Z");
const seeded = [
  { tenant_id: "acme", kind: "view", flag: true, occurred_at: "2026-03-14T09:26:53.589Z" },
  { tenant_id: "acme", kind: "click", flag: false, occurred_at: "2026-03-14T23:59:59.999Z" },
  { tenant_id: "acme", kind: "view", flag: true, occurred_at: "2026-06-30T12:00:00.000Z" },
  { tenant_id: "acme", kind: "download", flag: false, occurred_at: "2026-11-29T23:00:00.000Z" },
  { tenant_id: "acme", kind: "view", flag: false, occurred_at: "2026-12-01T00:00:00.000Z" },
  { tenant_id: "other", kind: "view", flag: true, occurred_at: "2026-12-01T00:00:00.000Z" },
];

let emulator: BasinEmulator;
let table: string;
let guarded: Record<string, GuardedTable>;

const plugins = (): KyselyPlugin[] => [
  new RequiredPredicatePlugin({ tables: guarded }),
  new UnsupportedSyntaxPlugin({ nonNullableColumns: nonNullable }),
];

/** The Basin leg: `kysely-basin`'s dialect, its SQL sent to the emulator's Basin SQL route. */
function basinLeg(): Kysely<Database> {
  const client = createSqlClient(emulator.sql);
  return new Kysely<Database>({
    dialect: new BasinDialect({ execute: async (text) => ({ rows: [...(await client.query(text)).rows] }) }),
    plugins: plugins(),
  });
}

/** The local leg: `kysely-duckdb`'s compiler on the emulator's DuckDB, with the same guards. */
function localLeg(): Kysely<Database> {
  return emulator.kysely<Database>({ tables: guarded, nonNullableColumns: nonNullable });
}

/** Rows as both legs agree to compare them: a timestamp Basin sends as a string read as a `Date`. */
function normalized(found: readonly Record<string, unknown>[]): Record<string, unknown>[] {
  const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/;
  return found.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === "string" && timestamp.test(value) ? new Date(value) : value,
      ]),
    ),
  );
}

/** A query against the seeded table that satisfies the required-predicate guard. */
function bounded(db: Kysely<Database>): Query {
  return db
    .selectFrom(table)
    .where("tenant_id", "=", "acme")
    .where("occurred_at", ">=", from)
    .where("occurred_at", "<", to) as unknown as Query;
}

beforeAll(async () => {
  emulator = await startBasinEmulator({ ephemeral: true });
  const versions = await emulator.sync([events]);
  table = `analytics.${versions.tables.events?.versions[0]?.tableName}`;
  guarded = { [table]: { tenantColumn: "tenant_id", timeColumn: "occurred_at" } };
  await emulator.stream("events").send(seeded.map((value) => ({ value })));
});

afterAll(async () => {
  await emulator.close();
});

async function refusal(run: () => Promise<unknown>): Promise<BasinSqlError> {
  const thrown = await run().then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(BasinSqlError);
  return thrown as BasinSqlError;
}

describe("both guards refuse the same queries on the emulator and on the Basin dialect", () => {
  const refused: [string, (db: Kysely<Database>) => { execute(): Promise<unknown> }][] = [
    [
      "no tenant filter",
      (db) => db.selectFrom(table).select("kind").where("occurred_at", ">=", from).where("occurred_at", "<", to),
    ],
    [
      "no lower time bound",
      (db) => db.selectFrom(table).select("kind").where("tenant_id", "=", "acme").where("occurred_at", "<", to),
    ],
    [
      "no upper time bound",
      (db) => db.selectFrom(table).select("kind").where("tenant_id", "=", "acme").where("occurred_at", ">=", from),
    ],
    ["UNNEST", (db) => bounded(db).select(sql<string>`unnest(${sql.ref("kind")})`.as("k"))],
    [
      "a named WINDOW",
      (db) =>
        bounded(db).select(sql<number>`row_number() over w`.as("n")).modifyEnd(sql`window w as (order by occurred_at)`),
    ],
    ["a wildcard modifier", (db) => bounded(db).select(sql`* exclude (flag)`.as("x"))],
    [
      "PERCENTILE_DISC",
      (db) => bounded(db).select(sql<number>`percentile_disc(0.5) within group (order by occurred_at)`.as("p")),
    ],
    [
      "NOT IN against a nullable column",
      (db) =>
        bounded(db)
          .select("kind")
          .where(sql<boolean>`${sql.ref("session_id")} not in (select ${sql.ref("kind")} from ${sql.table(table)})`),
    ],
    [
      "WITH RECURSIVE",
      (db) =>
        db
          .withRecursive("r", (q) => bounded(q as unknown as Kysely<Database>).select("kind"))
          .selectFrom("r")
          .select("kind"),
    ],
    [
      "VALUES",
      (db) =>
        bounded(db)
          .select("kind")
          .where(sql<boolean>`${sql.ref("kind")} in (values ('view'))`),
    ],
    ["TABLESAMPLE", (db) => bounded(db).select("kind").modifyEnd(sql`tablesample system (10)`)],
    ["a table with no FROM", (db) => db.selectNoFrom(sql<number>`1`.as("one"))],
    ["an insert", (db) => db.insertInto(table).values({ tenant_id: "x", kind: "x", flag: true, occurred_at: from })],
    ["a delete", (db) => db.deleteFrom(table).where("tenant_id", "=", "x")],
  ];

  for (const [name, build] of refused) {
    it(`refuses ${name} on both, with the same construct and the same missing predicates`, async () => {
      const basin = await refusal(() => build(basinLeg()).execute());
      const local = await refusal(() => build(localLeg()).execute());
      expect(local.construct).toBe(basin.construct);
      expect(local.missing).toEqual(basin.missing);
      expect(local.table).toBe(basin.table);
    });
  }

  it("accepts a guarded query on both, and both return the same rows", async () => {
    const query = (db: Kysely<Database>) => bounded(db).select(["kind", "occurred_at"]).orderBy("occurred_at");
    const basin = normalized(await query(basinLeg()).execute());
    const local = normalized(await query(localLeg()).execute());
    expect(basin).toHaveLength(5);
    expect(local).toEqual(basin);
  });
});

describe("each portability helper compiles for both legs and returns equal results in the emulator", () => {
  it("inList binds a list for IN, compiled as literals on the Basin leg and as parameters on the local one", async () => {
    const query = (db: Kysely<Database>) =>
      bounded(db)
        .select(["kind", (eb) => eb.fn.countAll<number>().as("n")])
        .where("kind", "in", inList(["view", "click"]))
        .groupBy("kind")
        .orderBy("kind");
    expect(query(basinLeg()).compile().sql).toContain("('view', 'click')");
    expect(query(localLeg()).compile().sql).toContain("(?, ?)");
    const basin = await query(basinLeg()).execute();
    expect(basin).toEqual([
      { kind: "click", n: 1 },
      { kind: "view", n: 3 },
    ]);
    expect(await query(localLeg()).execute()).toEqual(basin);
  });

  for (const unit of DATE_TRUNC_UNITS) {
    it(`dateTrunc buckets by ${unit} the same on both legs`, async () => {
      const query = (db: Kysely<Database>) =>
        bounded(db)
          .select([dateTrunc(unit, sql.ref("occurred_at")).as("bucket"), (eb) => eb.fn.countAll<number>().as("n")])
          .groupBy(sql`1`)
          .orderBy(sql`1`);
      expect(query(basinLeg()).compile().sql).toContain(`date_trunc('${unit}', "occurred_at")`);
      expect(query(localLeg()).compile().sql).toContain(`date_trunc('${unit}', "occurred_at")`);
      const basin = normalized(await query(basinLeg()).execute());
      expect(basin.length).toBeGreaterThan(0);
      expect(normalized(await query(localLeg()).execute())).toEqual(basin);
    });
  }

  it("dateTrunc lands on the bucket's start", async () => {
    const days = normalized(
      await bounded(basinLeg())
        .select(dateTrunc("day", sql.ref("occurred_at")).as("day"))
        .where("kind", "=", "click")
        .execute(),
    );
    expect(days).toEqual([{ day: new Date("2026-03-14T00:00:00.000Z") }]);
  });

  it("bool writes a real boolean on both legs and filters the same rows", async () => {
    const query = (db: Kysely<Database>) =>
      bounded(db).select(["kind", "occurred_at"]).where("flag", "=", bool(true)).orderBy("occurred_at");
    expect(query(basinLeg()).compile().sql).toMatch(/"flag" = true/i);
    expect(query(localLeg()).compile().sql).toMatch(/"flag" = true/i);
    const basin = normalized(await query(basinLeg()).execute());
    expect(basin).toHaveLength(2);
    expect(normalized(await query(localLeg()).execute())).toEqual(basin);
  });
});

describe("both legs apply the same system-job rule", () => {
  const systemJobs = {
    "session-closure": { tenants: "all" },
    "site-export": { tenants: "listed", maxTenants: 1 },
  } as const;

  /** The Basin leg as createBasin builds it: the job reader first, then the guard it relaxes. */
  function basinJobLeg(): Kysely<Database> {
    const client = createSqlClient(emulator.sql);
    const jobs = new SystemJobs(parseSystemJobs(systemJobs));
    return new Kysely<Database>({
      dialect: new BasinDialect({ execute: async (text) => ({ rows: [...(await client.query(text)).rows] }) }),
      plugins: [jobs.reader, jobs.guard(guarded), new UnsupportedSyntaxPlugin({ nonNullableColumns: nonNullable })],
    });
  }

  function localJobLeg(): Kysely<Database> {
    return emulator.kysely<Database>({ tables: guarded, nonNullableColumns: nonNullable, systemJobs });
  }

  const window = (db: Kysely<Database>) =>
    db.selectFrom(table).where("occurred_at", ">=", from).where("occurred_at", "<", to) as unknown as Query;

  it("reads every tenant in one time-bounded query under an all job, the same rows on both", async () => {
    const query = (db: Kysely<Database>) =>
      window(db)
        .select(["tenant_id", "kind", "occurred_at"])
        .orderBy("occurred_at")
        .orderBy("tenant_id")
        .$systemJob("session-closure");
    const basin = normalized(await query(basinJobLeg()).execute());
    expect(basin).toHaveLength(6);
    expect(new Set(basin.map((row) => row.tenant_id))).toEqual(new Set(["acme", "other"]));
    expect(normalized(await query(localJobLeg()).execute())).toEqual(basin);
  });

  it("reads a listed job's IN list on both, the same rows", async () => {
    const query = (db: Kysely<Database>) =>
      window(db).select(["tenant_id", "kind"]).where("tenant_id", "in", ["other"]).$systemJob("site-export");
    const basin = await query(basinJobLeg()).execute();
    expect(basin).toEqual([{ tenant_id: "other", kind: "view" }]);
    expect(await query(localJobLeg()).execute()).toEqual(basin);
  });

  const refused: [string, (db: Kysely<Database>) => { execute(): Promise<unknown> }][] = [
    ["an ordinary query with an IN list", (db) => window(db).select("kind").where("tenant_id", "in", ["acme"])],
    ["an ordinary query with no tenant filter", (db) => window(db).select("kind")],
    [
      "an all job with no upper time bound",
      (db) => db.selectFrom(table).select("kind").where("occurred_at", ">=", from).$systemJob("session-closure"),
    ],
    ["a listed job with no tenant filter", (db) => window(db).select("kind").$systemJob("site-export")],
    [
      "a listed job with an empty list",
      (db) => window(db).select("kind").where("tenant_id", "in", []).$systemJob("site-export"),
    ],
    [
      "a listed job over its cap",
      (db) => window(db).select("kind").where("tenant_id", "in", ["acme", "other"]).$systemJob("site-export"),
    ],
  ];

  for (const [name, build] of refused) {
    it(`refuses ${name} on both, with the same missing predicates`, async () => {
      const basin = await refusal(() => build(basinJobLeg()).execute());
      const local = await refusal(() => build(localJobLeg()).execute());
      expect(local.missing).toEqual(basin.missing);
      expect(local.table).toBe(basin.table);
      expect(local.message).toBe(basin.message);
    });
  }

  it("refuses an undeclared job on both", async () => {
    for (const db of [basinJobLeg(), localJobLeg()]) {
      await expect(window(db).select("kind").$systemJob("everything").execute()).rejects.toBeInstanceOf(BasinSqlError);
    }
  });
});

describe("a table with no rows yet reads the same on the emulator and on Basin", () => {
  const clock = () => new Date("2026-12-01T10:05:00.000Z");
  const day = new Date("2026-12-01T00:00:00.000Z");
  const next = new Date("2026-12-02T00:00:00.000Z");
  let local: BasinEmulator;
  let versions: VersionManifest;
  let games: string;

  beforeAll(async () => {
    local = await startBasinEmulator({ ephemeral: true, now: clock });
    versions = await local.sync([pageViews, gameEvents]);
    games = versions.tables.gameEvents?.versions[0]?.tableName as string;
    const seeding = createBasin({ tables: [pageViews], versions, sql: local.sql, ingest: { token: local.token } });
    await seeding.insert("pageViews", [
      {
        tenantId: "acme",
        sessionId: "s1",
        page: "/pricing",
        pageType: "pricing",
        referrerHost: null,
        utmSource: null,
        occurredAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    ]);
  });

  afterAll(async () => {
    await local.close();
  });

  /** Basin: its recorded 404 for the table with no rows, and the emulator's answer for anything else. */
  function basinLeg() {
    const raw = createSqlClient(local.sql);
    const fake = fakeFetch({
      method: "POST",
      url: /basin-sql\/query/,
      reply: async (request) => {
        const text = (request.body as { query: string }).query;
        if (text.includes(games)) {
          const body = sqlFailures.tableMissing.body;
          const message = `iceberg table not found "analytics.${games}"`;
          return {
            status: 404,
            json: { ...body, errors: [{ code: 40010, message }], messages: [`[40010] ${message}`] },
          };
        }
        const read = await raw.query(text);
        return {
          json: {
            result: { request_id: read.requestId, schema: read.columns, rows: read.rows, metrics: read.metrics },
            success: true,
            errors: [],
            messages: [],
          },
        };
      },
    });
    const basin = createBasin({
      tables: [pageViews, gameEvents],
      versions,
      sql: { accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: fake.fetch, sleep: async () => {} },
    });
    return { basin, sent: () => fake.requests.map((request) => (request.body as { query: string }).query) };
  }

  /** The emulator, answering every query itself. */
  function emulatorLeg() {
    const raw = createSqlClient(local.sql);
    const sent: string[] = [];
    const basin = createBasin({
      tables: [pageViews, gameEvents],
      versions,
      sql: {
        query: (text, options) => {
          sent.push(text);
          return raw.query(text, options);
        },
      },
    });
    return { basin, sent: () => sent };
  }

  async function run(basin: ReturnType<typeof basinLeg>["basin"]) {
    const views = basin.db
      .selectFrom("pageViews")
      .where("pageViews.tenantId", "=", "acme")
      .where("pageViews.occurredAt", ">=", day)
      .where("pageViews.occurredAt", "<", next);
    return [
      await views
        .innerJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId")
        .select(["pageViews.page", "gameEvents.score"])
        .execute(),
      await basin.db
        .selectFrom("gameEvents")
        .select((eb) => eb.fn.countAll<number>().as("n"))
        .execute(),
      await views
        .select("page")
        .where((eb) =>
          eb.exists(
            eb.selectFrom("gameEvents").select("playerId").whereRef("gameEvents.playerId", "=", "pageViews.sessionId"),
          ),
        )
        .execute(),
      await views
        .leftJoin("gameEvents", "gameEvents.playerId", "pageViews.sessionId")
        .select(["page", "score"])
        .execute(),
    ];
  }

  it("answers a join, a count and an EXISTS alike, sending the same SQL", async () => {
    const onBasin = basinLeg();
    const onEmulator = emulatorLeg();
    const basinRows = await run(onBasin.basin);
    expect(basinRows).toEqual([[], [{ n: 0 }], [], [{ page: "/pricing", score: null }]]);
    expect(await run(onEmulator.basin)).toEqual(basinRows);
    expect(onEmulator.sent()).toEqual(onBasin.sent());
    expect(onBasin.sent().filter((text) => text.includes(games))).toHaveLength(1);
  });
});
