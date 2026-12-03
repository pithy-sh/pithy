// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { CamelCasePlugin, Kysely, sql } from "kysely";
import { BasinDialect } from "kysely-basin";
import { BasinSqlError } from "kysely-basin/src/error";
import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { parseSystemJobs, SYSTEM_JOB_HINT, SystemJobs } from "./systemJob";

interface Database {
  "analytics.page_views": { tenant_id: string; session_id: string; occurred_at: Date };
  "analytics.titles": { page: string; title: string };
}

const from = new Date("2026-11-01T00:00:00.000Z");
const to = new Date("2026-11-02T00:00:00.000Z");
const guarded = { "analytics.page_views": { tenantColumn: "tenant_id", timeColumn: "occurred_at" } };

function setup(declared?: Parameters<typeof parseSystemJobs>[0]) {
  const jobs = new SystemJobs(parseSystemJobs(declared));
  const sent: string[] = [];
  const db = new Kysely<Database>({
    dialect: new BasinDialect({
      execute: async (text) => {
        sent.push(text);
        return { rows: [] };
      },
    }),
    plugins: [jobs.reader, new CamelCasePlugin(), jobs.guard(guarded), jobs.recorder],
  });
  return { jobs, db, sent };
}

const bounded = (db: Kysely<Database>) =>
  db
    .selectFrom("analytics.page_views")
    .select("session_id")
    .where("occurred_at", ">=", from)
    .where("occurred_at", "<", to);

function refused(run: () => unknown): Error {
  try {
    run();
  } catch (error) {
    if (error instanceof Error) return error;
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("parseSystemJobs", () => {
  it("reads each job and its mode, a listed job's cap defaulting to 1000", () => {
    expect(
      parseSystemJobs({
        "session-closure": { tenants: "all" },
        "site-export": { tenants: "listed" },
        "small-export": { tenants: "listed", maxTenants: 20 },
      }),
    ).toEqual({
      "session-closure": { tenants: "all" },
      "site-export": { tenants: "listed", maxTenants: 1000 },
      "small-export": { tenants: "listed", maxTenants: 20 },
    });
  });

  it("reads the tables a job names, and leaves a job that names none covering every table", () => {
    expect(
      parseSystemJobs({
        rollup: { tenants: "all", tables: ["pageViews"] },
        export: { tenants: "listed", tables: ["pageViews", "sessions"] },
        wide: { tenants: "all" },
      }),
    ).toEqual({
      rollup: { tenants: "all", tables: ["pageViews"] },
      export: { tenants: "listed", maxTenants: 1000, tables: ["pageViews", "sessions"] },
      wide: { tenants: "all" },
    });
  });

  it("is empty when nothing is declared", () => {
    expect(parseSystemJobs(undefined)).toEqual({});
  });

  it.each([
    ["an all job with a cap, which it would not enforce", { a: { tenants: "all", maxTenants: 5 } }],
    ["an unknown mode", { a: { tenants: "some" } }],
    ["a cap of zero", { a: { tenants: "listed", maxTenants: 0 } }],
    ["a fractional cap", { a: { tenants: "listed", maxTenants: 1.5 } }],
    ["a name that is not kebab-case", { "Session Closure": { tenants: "all" } }],
    ["an empty name", { "": { tenants: "all" } }],
    ["an empty table list, which would relax nothing", { a: { tenants: "all", tables: [] } }],
    ["an empty table name", { a: { tenants: "all", tables: [""] } }],
  ])("refuses %s", (_, declared) => {
    const error = refused(() => parseSystemJobs(declared as never));
    expect(error).toBeInstanceOf(BasinError);
    expect((error as BasinError).kind).toBe("refused");
    expect(error.message).toContain("systemJobs");
  });
});

describe("$systemJob", () => {
  it("is on every select query once a SystemJobs exists, and leaves nothing in the SQL", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const compiled = bounded(db).$systemJob("session-closure").compile();
    expect(compiled.sql).toBe(
      `select "session_id" from "analytics"."page_views" where "occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z' and "occurred_at" < TIMESTAMP '2026-11-02T00:00:00.000Z'`,
    );
  });

  it("refuses a name that is not a non-empty string", () => {
    const { db } = setup();
    expect(refused(() => bounded(db).$systemJob(""))).toBeInstanceOf(BasinError);
    expect(refused(() => bounded(db).$systemJob(3 as unknown as string))).toBeInstanceOf(BasinError);
  });
});

describe("SystemJobs", () => {
  it("lets an all job read every tenant in one time-bounded query", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    expect(() => bounded(db).$systemJob("session-closure").compile()).not.toThrow();
  });

  it("holds an all job to both time bounds", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const error = refused(() =>
      db
        .selectFrom("analytics.page_views")
        .select("session_id")
        .where("occurred_at", ">=", from)
        .$systemJob("session-closure")
        .compile(),
    );
    expect(error).toBeInstanceOf(BasinSqlError);
    expect((error as BasinSqlError).missing).toEqual(["upper time bound"]);
    expect(error.message).toContain("under system job session-closure");
  });

  it("lets a listed job read an IN list up to its cap, and refuses an empty list, a longer one and no tenant filter", () => {
    const { db } = setup({ "site-export": { tenants: "listed", maxTenants: 2 } });
    const job = () => bounded(db).$systemJob("site-export");
    expect(() => job().where("tenant_id", "in", ["a", "b"]).compile()).not.toThrow();
    for (const build of [
      () => job().where("tenant_id", "in", []),
      () => job().where("tenant_id", "in", ["a", "b", "c"]),
      () => job(),
    ]) {
      const error = refused(() => build().compile());
      expect(error).toBeInstanceOf(BasinSqlError);
      expect((error as BasinSqlError).missing).toEqual(["tenant"]);
    }
  });

  it("refuses an ordinary query with an IN list or no tenant filter, naming the opt-in", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    for (const build of [() => bounded(db), () => bounded(db).where("tenant_id", "in", ["a"])]) {
      const error = refused(() => build().compile());
      expect(error).toBeInstanceOf(BasinSqlError);
      expect(error.message).toContain(SYSTEM_JOB_HINT);
      expect(error.message).toContain(".$systemJob(");
    }
  });

  it("refuses a job that was never declared, naming the ones that were", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const error = refused(() => bounded(db).$systemJob("everything").compile());
    expect(error).toBeInstanceOf(BasinSqlError);
    expect(error.message).toContain('"everything" is not a system job this Basin declares');
    expect(error.message).toContain("session-closure");
  });

  it("refuses every cross-tenant read on a Basin that declares no system jobs", () => {
    const { db } = setup();
    const named = refused(() => bounded(db).$systemJob("session-closure").compile());
    expect(named).toBeInstanceOf(BasinSqlError);
    expect(named.message).toContain("declares none");
    expect(named.message).not.toContain("createBasin");
    expect(refused(() => bounded(db).compile())).toBeInstanceOf(BasinSqlError);
  });

  it("reads the job off the outermost query, and covers its subqueries, CTEs and union branches", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    expect(() =>
      db
        .with("recent", (q) =>
          q
            .selectFrom("analytics.page_views")
            .select("session_id")
            .where("occurred_at", ">=", from)
            .where("occurred_at", "<", to),
        )
        .selectFrom("recent")
        .select("session_id")
        .where("session_id", "in", (eb) =>
          eb
            .selectFrom("analytics.page_views")
            .select("session_id")
            .where("occurred_at", ">=", from)
            .where("occurred_at", "<", to),
        )
        .union((eb) =>
          eb
            .selectFrom("analytics.page_views")
            .select("session_id")
            .where("occurred_at", ">=", from)
            .where("occurred_at", "<", to),
        )
        .$systemJob("session-closure")
        .compile(),
    ).not.toThrow();
  });

  it("refuses a job named only on a subquery, which cannot widen the query around it", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const error = refused(() =>
      db
        .selectFrom("analytics.titles")
        .select("page")
        .where("page", "in", (eb) => bounded(eb as never).$systemJob("session-closure"))
        .compile(),
    );
    expect(error).toBeInstanceOf(BasinSqlError);
    expect(error.message).toContain("outermost query");
  });

  it("checks a subquery built on the Basin as it is embedded, so it needs its own job and the outer query its own", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const outer = db.selectFrom("analytics.titles").select("page");
    expect(refused(() => outer.where("page", "in", bounded(db)))).toBeInstanceOf(BasinSqlError);
    const embedded = outer.where("page", "in", bounded(db).$systemJob("session-closure"));
    expect(refused(() => embedded.compile())).toBeInstanceOf(BasinSqlError);
    expect(() => embedded.$systemJob("session-closure").compile()).not.toThrow();
  });

  it("refuses two different jobs in one query", () => {
    const { db } = setup({ a: { tenants: "all" }, b: { tenants: "all" } });
    const error = refused(() =>
      bounded(db)
        .where("session_id", "in", (eb) => bounded(eb as never).$systemJob("a"))
        .$systemJob("b")
        .compile(),
    );
    expect(error).toBeInstanceOf(BasinSqlError);
    expect(error.message).toContain("two system jobs");
  });

  it("leaves a null in an ordinary query's IN list to compile, as it did before system jobs", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const query = bounded(db)
      .where("tenant_id", "=", "a")
      .where("session_id", "in", [null as unknown as string, "s1"]);
    expect(query.compile().sql).toContain("in (NULL, 's1')");
  });

  it("forgets the job when the same query is compiled again without it", () => {
    const { db } = setup({ "session-closure": { tenants: "all" } });
    const base = bounded(db);
    const job = base.$systemJob("session-closure");
    expect(() => job.compile()).not.toThrow();
    expect(refused(() => base.compile())).toBeInstanceOf(BasinSqlError);
    expect(() => job.compile()).not.toThrow();
  });

  it("records the job against the query as compiled, for the cost report", () => {
    const { db, jobs } = setup({ "session-closure": { tenants: "all" } });
    const job = bounded(db).$systemJob("session-closure").compile();
    const plain = bounded(db).where("tenant_id", "=", "acme").compile();
    expect(jobs.jobOf(job.query)).toBe("session-closure");
    expect(jobs.jobOf(plain.query)).toBeUndefined();
  });

  it("relaxes only the guarded tables a job names, by the table each guarded name reads", () => {
    const jobs = new SystemJobs(parseSystemJobs({ rollup: { tenants: "all", tables: ["titles"] } }));
    const db = new Kysely<Database>({
      dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
      plugins: [jobs.reader, jobs.guard(guarded, { "analytics.page_views": "pageViews" }), jobs.recorder],
    });
    const error = refused(() => bounded(db).$systemJob("rollup").compile());
    expect(error).toBeInstanceOf(BasinSqlError);
    expect((error as BasinSqlError).missing).toEqual(["tenant"]);
    expect(error.message).toContain("system job rollup does not cover analytics.page_views");
    const covering = new SystemJobs(parseSystemJobs({ rollup: { tenants: "all", tables: ["pageViews"] } }));
    const covered = new Kysely<Database>({
      dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
      plugins: [covering.reader, covering.guard(guarded, { "analytics.page_views": "pageViews" }), covering.recorder],
    });
    expect(() => bounded(covered).$systemJob("rollup").compile()).not.toThrow();
  });

  it("knows which jobs are declared", () => {
    const { jobs } = setup({ "session-closure": { tenants: "all" } });
    expect(jobs.has("session-closure")).toBe(true);
    expect(jobs.has("other")).toBe(false);
  });

  it("leaves a raw query untouched", async () => {
    const { db, sent } = setup();
    await sql`select 1 from analytics.titles`.execute(db);
    expect(sent).toEqual(["select 1 from analytics.titles"]);
  });
});
