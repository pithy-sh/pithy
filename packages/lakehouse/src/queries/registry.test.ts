// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { gameEvents, manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch, type RecordedRequest } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET, explainSuccess, querySuccess, sqlFailures } from "@pithy-sh/basin/src/testing/probe";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { beforeEach, describe, expect, test } from "vitest";
import { SystemJobsConfig } from "../config/config";
import { savedQueryStore } from "../data/store";
import { lakehouseDatabase } from "../data/tables";
import { defineLakehouse, type LakehouseDefinition } from "../define/lakehouse";
import { withSystemJobs } from "../define/systemJobs";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { createLakehouse } from "../runtime/createLakehouse";
import { sqliteD1 } from "../testing/d1";
import { ParameterDeclarations } from "./declarations";
import { createSavedQueries, type QueryCaller, type SavedQueries, type SaveQueryInput } from "./registry";
import { queryRuns } from "./runLog";
import { QuerySpec } from "./spec";

const SQL_URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;
const tables = [pageViews, gameEvents, queryRuns] as const;
/** Served with a system job over page views, so every refusal below holds while the Basin declares one. */
const analytics = withSystemJobs(
  [defineLakehouse({ name: "analytics", tables })],
  SystemJobsConfig.parse({ "daily-rollup": { tables: ["pageViews"], tenants: "all" } }),
)[0] as LakehouseDefinition;
const lock = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_prod_analytics",
  versions: {
    format: 1,
    tables: {
      ...manifest.tables,
      queryRuns: { namespace: "pithy_lakehouse", versions: [version("query_runs__0000aaaa", queryRuns.fields)] },
    },
  },
});

const parameters = ParameterDeclarations.parse({
  tenantId: { type: "string", description: "The site.", bind: "organization" },
  from: { type: "timestamp", description: "The window's first instant." },
  to: { type: "timestamp", description: "The instant after the window." },
  pageType: { type: "string", description: "The kind of page." },
});
const topPages = QuerySpec.parse({
  from: "pageViews",
  select: [
    { kind: "column", column: "page" },
    { kind: "aggregate", fn: "count", as: "views" },
  ],
  where: [
    { column: "tenantId", op: "=", value: { param: "tenantId" } },
    { column: "occurredAt", op: ">=", value: { param: "from" } },
    { column: "occurredAt", op: "<", value: { param: "to" } },
    { column: "pageType", op: "=", value: { param: "pageType" } },
  ],
  groupBy: ["page"],
  orderBy: [{ by: "views", direction: "desc" }],
  limit: 10,
});
const input: SaveQueryInput = {
  name: "top-pages",
  purpose: "The ten most viewed pages of a site in a window.",
  power: "analytics:read",
  query: topPages,
  parameters,
};
const args = { from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z", pageType: "pricing" };

function caller(
  powers: readonly string[],
  principal: QueryCaller["principal"] = { kind: "person", id: "user-1", onBehalfOf: null },
): QueryCaller {
  return { principal, organizationId: "site-1", roleAllows: (power) => powers.includes(power) };
}
const author = caller(["analytics:author", "analytics:read"]);
const reader = caller(["analytics:read"]);
const stranger = caller([]);

interface World {
  registry: SavedQueries;
  connection: DatabaseSync;
  sql: RecordedRequest[];
  runs: unknown[];
  events: AuditEventInput[];
  explainBytes: { value: number };
  failNext: { value: boolean };
}

let world: World;

beforeEach(async () => {
  const connection = new DatabaseSync(":memory:");
  const d1 = lakehouseDatabase(sqliteD1(connection));
  await lakehouse_0001_init.up(d1 as unknown as Kysely<unknown>);
  await lakehouse_0002_system_schedules.up(d1 as unknown as Kysely<unknown>);
  const runs: unknown[] = [];
  const events: AuditEventInput[] = [];
  const explainBytes = { value: 5422 };
  const failNext = { value: false };
  const fake = fakeFetch({
    method: "POST",
    url: SQL_URL,
    reply: (request) => {
      const sql = (request.body as { query: string }).query;
      if (sql.startsWith("explain format json")) {
        const plan = JSON.stringify({ name: "DataSourceExec", bytes: explainBytes.value, rows_estimate: 300 });
        return { json: { ...explainSuccess, result: { ...explainSuccess.result, rows: [{ plan }] } } };
      }
      if (failNext.value) {
        failNext.value = false;
        return { status: sqlFailures.unknownColumn.status, json: sqlFailures.unknownColumn.body };
      }
      return {
        json: {
          ...querySuccess,
          result: {
            ...querySuccess.result,
            schema: [
              { name: "page", descriptor: { type: { name: "string" }, nullable: false } },
              { name: "views", descriptor: { type: { name: "int64" }, nullable: false } },
            ],
            rows: [{ page: "/pricing", views: 12 }],
          },
        },
      };
    },
  });
  const env = {
    ENVIRONMENT: "prod",
    LAKEHOUSE_ANALYTICS_QUERY_RUNS: { send: async (rows: unknown[]) => void runs.push(...rows) },
  };
  const surface = createLakehouse(env, analytics, {
    lock,
    token: async () => "runtime-token",
    fetch: fake.fetch,
    now: () => new Date("2026-11-02T12:00:00.000Z"),
  });
  const registry = createSavedQueries({
    store: savedQueryStore(d1),
    lakehouse: () => surface as never,
    tables,
    declaredPowers: ["analytics:author", "analytics:read"],
    authorPower: "analytics:author",
    maxAdHocBytes: 1_000_000,
    emit: async (event) => void events.push(event),
    now: () => new Date("2026-11-02T12:00:00.000Z"),
  });
  world = { registry, connection, sql: fake.requests, runs, events, explainBytes, failNext };
});

async function codeOf(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : String(error);
  }
  throw new Error("expected a refusal");
}

function sqlSent(): string[] {
  return world.sql.map((request) => (request.body as { query: string }).query);
}

describe("saving", () => {
  test("saves a query with its name, purpose, creator and required power", async () => {
    const saved = await world.registry.save(input, author);
    expect(saved).toMatchObject({
      name: "top-pages",
      purpose: input.purpose,
      power: "analytics:read",
      createdByKind: "person",
      createdById: "user-1",
      createdOnBehalfOf: null,
    });
    expect(await world.registry.get("top-pages", reader)).toEqual(saved);
  });

  test("a creator may be an agent principal, recorded as one", async () => {
    const agent = caller(["analytics:author"], { kind: "agent", id: "explorer", onBehalfOf: "user-1" });
    const saved = await world.registry.save(input, agent);
    expect(saved).toMatchObject({ createdByKind: "agent", createdById: "explorer", createdOnBehalfOf: "user-1" });
    expect(world.events[0]).toMatchObject({ action: "lakehouse/query_saved", actorKind: "agent", actorId: "explorer" });
  });

  test("a record naming an undeclared power is refused at save, and nothing is written", async () => {
    expect(await codeOf(() => world.registry.save({ ...input, power: "analytics:raed" }, author))).toBe(
      "lakehouse/undeclared_power",
    );
    expect(await world.registry.list(author)).toEqual([]);
  });

  test("a name is unique", async () => {
    await world.registry.save(input, author);
    expect(await codeOf(() => world.registry.save(input, author))).toBe("lakehouse/query_name_taken");
  });

  test("a query on a guarded table that does not bind its tenant and time range is refused at save", async () => {
    const unguarded = { ...topPages, where: topPages.where.filter((each) => each.column !== "tenantId") };
    expect(await codeOf(() => world.registry.save({ ...input, query: unguarded }, author))).toBe(
      "lakehouse/invalid_query",
    );
    expect(world.sql).toEqual([]);
  });

  test("a lakehouse that declares a system job still refuses a saved query that does not filter its tenant", async () => {
    expect(analytics.systemJobs).toHaveProperty("daily-rollup");
    const unguarded = { ...topPages, where: topPages.where.filter((each) => each.column !== "tenantId") };
    expect(await codeOf(() => world.registry.save({ ...input, query: unguarded }, author))).toBe(
      "lakehouse/invalid_query",
    );
    expect(world.sql).toEqual([]);
  });

  test("a saved query cannot name a system job: saving, changing and both ad-hoc paths refuse one", async () => {
    const naming = { ...input, systemJob: "daily-rollup" } as SaveQueryInput;
    const inQuery = { ...input, query: { ...topPages, systemJob: "daily-rollup" } } as SaveQueryInput;
    expect(await codeOf(() => world.registry.save(naming, author))).toBe("lakehouse/invalid_query");
    expect(await codeOf(() => world.registry.save(inQuery, author))).toBe("lakehouse/invalid_query");
    await world.registry.save(input, author);
    expect(await codeOf(() => world.registry.update(naming, author))).toBe("lakehouse/invalid_query");
    const adHoc = { query: topPages, parameters, systemJob: "daily-rollup" } as never;
    expect(await codeOf(() => world.registry.runAdHoc(adHoc, args, author))).toBe("lakehouse/invalid_query");
    expect(await codeOf(() => world.registry.estimate(adHoc, args, author))).toBe("lakehouse/invalid_query");
    expect(world.sql).toEqual([]);
    expect((await world.registry.get("top-pages", author)).query).toEqual(topPages);
  });

  test("saving takes the author power", async () => {
    expect(await codeOf(() => world.registry.save(input, reader))).toBe("auth/forbidden");
  });

  test("a record saved at runtime is callable at once", async () => {
    await world.registry.save(input, author);
    expect((await world.registry.run("top-pages", args, reader)).rows).toEqual([{ page: "/pricing", views: 12 }]);
  });
});

describe("running by name", () => {
  beforeEach(async () => {
    await world.registry.save(input, author);
    world.events.length = 0;
  });

  test("validates the arguments, inlines them, and returns rows with what the run cost", async () => {
    const result = await world.registry.run("top-pages", args, reader);
    expect(result).toEqual({
      rows: [{ page: "/pricing", views: 12 }],
      bytesScanned: 14243,
      durationMs: expect.any(Number),
      requestId: querySuccess.result.request_id,
    });
    const [sql] = sqlSent();
    expect(sql).toContain(`"tenant_id" = 'site-1'`);
    expect(sql).toContain(`"page_type" = 'pricing'`);
  });

  test("a hostile string is inlined as one escaped literal, never interpolated", async () => {
    await world.registry.run("top-pages", { ...args, pageType: "x' OR '1'='1" }, reader);
    expect(sqlSent()[0]).toContain(`"page_type" = 'x'' OR ''1''=''1'`);
  });

  test("takes the caller-bound tenant from the caller, and refuses a body that sets it", async () => {
    expect(await codeOf(() => world.registry.run("top-pages", { ...args, tenantId: "site-2" }, reader))).toBe(
      "lakehouse/invalid_arguments",
    );
    expect(world.sql).toEqual([]);
  });

  test("is gated on the record's power: an author without it is refused and audited, a stranger sees nothing", async () => {
    const authorOnly = caller(["analytics:author"]);
    expect(await codeOf(() => world.registry.run("top-pages", args, authorOnly))).toBe("auth/forbidden");
    expect(world.events[0]).toMatchObject({ action: "lakehouse/query_run", outcome: "denied" });
    expect(await codeOf(() => world.registry.run("top-pages", args, stranger))).toBe("lakehouse/query_not_found");
    expect(world.sql).toEqual([]);
  });

  test("appends one row to the run log with duration and bytes scanned, and writes nothing to D1", async () => {
    const before = world.connection.prepare("SELECT * FROM pithy_lakehouse_saved_queries").all();
    await world.registry.run("top-pages", args, reader);
    expect(world.connection.prepare("SELECT * FROM pithy_lakehouse_saved_queries").all()).toEqual(before);
    expect(world.runs).toEqual([
      expect.objectContaining({
        query_name: "top-pages",
        kind: "named",
        caller_kind: "person",
        caller_id: "user-1",
        organization_id: "site-1",
        outcome: "success",
        bytes_scanned: 14243,
        request_id: querySuccess.result.request_id,
      }),
    ]);
  });

  test("a run Basin fails is logged as a failure and audited as one", async () => {
    world.failNext.value = true;
    expect(await codeOf(() => world.registry.run("top-pages", args, reader))).toBe("lakehouse/query_refused");
    expect(world.runs).toEqual([expect.objectContaining({ outcome: "failure", bytes_scanned: 0, request_id: null })]);
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/query_run", outcome: "failure" });
  });

  test("running is its own audit action, apart from authoring", async () => {
    await world.registry.run("top-pages", args, reader);
    expect(world.events.map((event) => event.action)).toEqual(["lakehouse/query_run"]);
  });

  test("a record with a ceiling estimates first and refuses a run above it, with nothing run", async () => {
    await world.registry.update({ ...input, maxBytesScanned: 1000 }, author);
    expect(await codeOf(() => world.registry.run("top-pages", args, reader))).toBe("lakehouse/over_cap");
    expect(sqlSent().every((sql) => sql.startsWith("explain format json"))).toBe(true);
    world.explainBytes.value = 900;
    expect((await world.registry.run("top-pages", args, reader)).rows).toHaveLength(1);
  });

  test("a run log that cannot be written does not cost the caller the answer", async () => {
    const failures: unknown[] = [];
    const registry = createSavedQueries({
      store: {
        get: async () => await world.registry.get("top-pages", author),
        list: async () => [],
        insert: async () => {},
        replace: async () => true,
        remove: async () => true,
      },
      lakehouse: () => ({
        db: createLakehouse({ ENVIRONMENT: "prod" }, analytics, { lock, token: async () => "t" }).db as unknown,
        execute: async () => ({ rows: [], bytesScanned: 1, durationMs: 1, requestId: "r", cached: false }),
        compile: async (query) => query.compile(),
        queryRuns: { insert: async () => Promise.reject(new Error("stream down")) },
      }),
      tables,
      declaredPowers: ["analytics:read"],
      authorPower: "analytics:author",
      maxAdHocBytes: 1,
      emit: async () => {},
      onRunLogFailure: (error) => failures.push(error),
    });
    expect((await registry.run("top-pages", args, reader)).bytesScanned).toBe(1);
    expect(failures).toHaveLength(1);
  });
});

describe("statistics", () => {
  test("reads a record's run count and bytes scanned from the run log", async () => {
    await world.registry.save(input, author);
    world.sql.length = 0;
    const stats = await world.registry.stats("top-pages", {}, reader);
    expect(stats).toEqual({
      runs: 0,
      failures: 0,
      refused: 0,
      skipped: 0,
      bytesScanned: 0,
      rowsWritten: 0,
      durationMs: 0,
      lastRanAt: null,
    });
    const [sql] = sqlSent();
    expect(sql).toContain("query_runs__0000aaaa");
    expect(sql).toContain(`"query_name" = 'top-pages'`);
  });

  test("are hidden from a caller who could not see the record", async () => {
    await world.registry.save(input, author);
    expect(await codeOf(() => world.registry.stats("top-pages", {}, stranger))).toBe("lakehouse/query_not_found");
  });
});

describe("listing, changing and deleting", () => {
  test("lists only the records the caller may run or author", async () => {
    await world.registry.save(input, author);
    await world.registry.save({ ...input, name: "secret-pages", power: "analytics:author" }, author);
    expect((await world.registry.list(reader)).map((each) => each.name)).toEqual(["top-pages"]);
    expect((await world.registry.list(author)).map((each) => each.name)).toEqual(["secret-pages", "top-pages"]);
    expect(await world.registry.list(stranger)).toEqual([]);
  });

  test("an update changes the record, keeps its creator, and is audited as authoring", async () => {
    await world.registry.save(input, author);
    const other = caller(["analytics:author"], { kind: "person", id: "user-2", onBehalfOf: null });
    const changed = await world.registry.update({ ...input, purpose: "Changed." }, other);
    expect(changed).toMatchObject({ purpose: "Changed.", createdById: "user-1" });
    expect(world.events.map((event) => event.action)).toEqual(["lakehouse/query_saved", "lakehouse/query_updated"]);
    expect(await codeOf(() => world.registry.update({ ...input, name: "absent" }, author))).toBe(
      "lakehouse/query_not_found",
    );
  });

  test("a delete removes the record and is audited", async () => {
    await world.registry.save(input, author);
    await world.registry.remove("top-pages", author);
    expect(await codeOf(() => world.registry.get("top-pages", author))).toBe("lakehouse/query_not_found");
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/query_deleted" });
    expect(await codeOf(() => world.registry.remove("top-pages", author))).toBe("lakehouse/query_not_found");
    expect(await codeOf(() => world.registry.remove("top-pages", reader))).toBe("auth/forbidden");
  });
});

describe("the ad-hoc path", () => {
  const adHoc = { query: topPages, parameters };

  test("estimates from EXPLAIN FORMAT JSON's scan node before running, and records the statement", async () => {
    const result = await world.registry.runAdHoc(adHoc, args, author);
    expect(result.estimate).toEqual({ bytes: 5422, rowsEstimate: 300 });
    const sent = sqlSent();
    expect(sent[0]?.startsWith("explain format json select")).toBe(true);
    expect(sent[1]?.startsWith("select")).toBe(true);
    const event = world.events.at(-1);
    expect(event).toMatchObject({ action: "lakehouse/adhoc_run", outcome: "success", resourceId: null });
    expect(String(event?.metadata?.statement)).toContain(`"page_type" = 'pricing'`);
    expect(world.runs).toEqual([expect.objectContaining({ kind: "adhoc", query_name: null })]);
  });

  test("refuses above the cap with nothing run, and audits the refusal with the statement", async () => {
    world.explainBytes.value = 2_000_000;
    expect(await codeOf(() => world.registry.runAdHoc(adHoc, args, author))).toBe("lakehouse/over_cap");
    expect(sqlSent()).toHaveLength(1);
    expect(world.runs).toEqual([]);
    expect(world.events.at(-1)).toMatchObject({ action: "lakehouse/adhoc_run", outcome: "denied" });
    expect(String(world.events.at(-1)?.metadata?.statement)).toContain("select");
  });

  test("is gated on the author power", async () => {
    expect(await codeOf(() => world.registry.runAdHoc(adHoc, args, reader))).toBe("auth/forbidden");
    expect(await codeOf(() => world.registry.estimate(adHoc, args, reader))).toBe("auth/forbidden");
  });

  test("estimates alone, scanning nothing", async () => {
    expect(await world.registry.estimate(adHoc, args, author)).toEqual({ bytes: 5422, rowsEstimate: 300 });
    expect(sqlSent()).toHaveLength(1);
    expect(world.runs).toEqual([]);
  });

  test("holds the ad-hoc query to the guard too", async () => {
    const unguarded = { ...topPages, where: [] };
    expect(await codeOf(() => world.registry.runAdHoc({ query: unguarded, parameters }, args, author))).toBe(
      "lakehouse/invalid_query",
    );
  });
});
