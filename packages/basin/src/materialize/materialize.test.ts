// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinSqlError } from "kysely-basin/src/error";
import { dateTrunc } from "kysely-basin/src/portability";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createBasin } from "../basin";
import { BasinError } from "../error";
import type { ReplaceScope } from "../iceberg/filter";
import type { QueryEvent } from "../read/driver";
import { createSqlClient, type SqlClient, type SqlResult } from "../sql/client";
import { defineTable } from "../table/define";
import { dailyPageRollup, manifest, pageViews, pageViewsDaily } from "../testing/exampleTables";
import { fakeFetch } from "../testing/fakeFetch";
import { ACCOUNT, BUCKET, sqlFailures } from "../testing/probe";
import { defineMaterialization, runFailure, runMaterialization, type TableWriter } from "./materialize";

const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const params = { tenantId: "acme", from: NOV_1, to: NOV_2 };

const TIMESTAMP = { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: true };
const columns = [
  { name: "tenant_id", descriptor: { type: { name: "string" }, nullable: false } },
  { name: "page", descriptor: { type: { name: "string" }, nullable: false } },
  { name: "day", descriptor: TIMESTAMP },
  { name: "views", descriptor: { type: { name: "int64" }, nullable: false } },
  { name: "sessions", descriptor: { type: { name: "int64" }, nullable: false } },
];
const rollupRow = (page: string, views: number, day = "2026-11-01T00:00:00.000000Z", tenant = "acme") => ({
  tenant_id: tenant,
  page,
  day,
  views,
  sessions: views,
});

/** A SQL client answering every query with these rows, recording the SQL it was sent. */
function answering(rows: readonly Record<string, unknown>[], bytesScanned = 4096) {
  const sent: string[] = [];
  const client: SqlClient = {
    async query(sql) {
      sent.push(sql);
      return {
        requestId: "r1",
        columns,
        rows,
        metrics: { bytes_scanned: bytesScanned },
        bytesScanned,
        durationMs: 3,
        cached: false,
      } satisfies SqlResult;
    },
  };
  return { client, sent };
}

/** A writer recording each window it was asked to replace. */
function recordingWriter(fail?: unknown) {
  const calls: {
    namespace: string;
    table: string;
    scope: ReplaceScope;
    records: readonly Record<string, unknown>[];
  }[] = [];
  const writer: TableWriter = {
    async replaceWindow(namespace, table, scope, records) {
      if (fail !== undefined) throw fail;
      calls.push({ namespace, table, scope, records });
      return { replacedRows: 2, writtenRows: records.length, attempts: 1 };
    },
    async backfillDay() {
      throw new Error("materialize never backfills.");
    },
    async clearDay() {
      throw new Error("materialize never clears a backfilled day.");
    },
  };
  return { calls, writer };
}

function basinWith(sql: SqlClient, writer?: TableWriter, now?: () => Date) {
  return createBasin({
    tables: [pageViews, pageViewsDaily],
    versions: manifest,
    sql,
    ...(writer === undefined ? {} : { writer }),
    ...(now === undefined ? {} : { now }),
  });
}

async function failure(promise: Promise<unknown>): Promise<BasinError> {
  const thrown = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  expect(thrown).toBeInstanceOf(BasinError);
  return thrown as BasinError;
}

describe("materialize", () => {
  it("rolls one tenant's page views up per page and day, and writes them into the derived table's window", async () => {
    const { client, sent } = answering([rollupRow("/", 3), rollupRow("/pricing", 1)]);
    const { calls, writer } = recordingWriter();
    const run = await basinWith(client, writer).materialize(dailyPageRollup, { into: pageViewsDaily, params });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain(`from "analytics"."page_views__11111111"`);
    expect(sent[0]).toContain(`date_trunc('day', "occurred_at") as "day"`);
    expect(sent[0]).toContain(`group by "tenant_id", "page", date_trunc('day', "occurred_at")`);
    expect(calls).toEqual([
      {
        namespace: "analytics",
        table: "page_views_daily__dddd0001",
        scope: { timeColumn: "day", from: NOV_1, to: NOV_2, equals: { tenant_id: "acme" } },
        records: [
          { day: "2026-11-01T00:00:00.000Z", page: "/", sessions: 3, tenant_id: "acme", views: 3 },
          { day: "2026-11-01T00:00:00.000Z", page: "/pricing", sessions: 1, tenant_id: "acme", views: 1 },
        ],
      },
    ]);
    expect(run.rowsWritten).toBe(2);
    expect(run.rowsReplaced).toBe(2);
  });

  it("returns rows written, bytes scanned and the run's duration", async () => {
    const { client } = answering([rollupRow("/", 3)], 98_765);
    let clock = 1_000;
    const tick = () => {
      clock += 40;
      return new Date(clock);
    };
    const run = await basinWith(client, recordingWriter().writer, tick).materialize(dailyPageRollup, {
      into: pageViewsDaily,
      params,
    });
    expect(run).toEqual({ rowsWritten: 1, rowsReplaced: 2, bytesScanned: 98_765, durationMs: 40 });
  });

  it("validates the parameters by their Zod object, and inlines a hostile string only as an escaped literal", async () => {
    const { client, sent } = answering([]);
    const basin = basinWith(client, recordingWriter().writer);
    const hostile = "acme' OR '1'='1'; DROP TABLE page_views; --";
    await basin.materialize(dailyPageRollup, { into: pageViewsDaily, params: { ...params, tenantId: hostile } });
    expect(sent[0]).toContain(`"tenant_id" = 'acme'' OR ''1''=''1''; DROP TABLE page_views; --'`);
    expect(sent[0]).not.toContain(`= 'acme' OR '1'='1'`);

    const refused = await failure(
      basin.materialize(dailyPageRollup, { into: pageViewsDaily, params: { ...params, tenantId: "" } }),
    );
    expect(refused.kind).toBe("refused");
    expect(refused.retryable).toBe(false);
    expect(refused.message).toContain("params are refused at tenantId");
    await expect(
      basin.materialize(dailyPageRollup, {
        into: pageViewsDaily,
        params: { ...params, from: "2026-11-01" as unknown as Date },
      }),
    ).rejects.toThrow(/params are refused at from/);
    expect(sent).toHaveLength(1);
  });

  it("fails the run before any write when the target's Zod object refuses a row", async () => {
    const { client } = answering([rollupRow("/", 3), { ...rollupRow("/pricing", 1), views: 1.5 }]);
    const { calls, writer } = recordingWriter();
    const error = await failure(
      basinWith(client, writer).materialize(dailyPageRollup, { into: pageViewsDaily, params }),
    );
    expect(error.kind).toBe("invalid_row");
    expect(error.retryable).toBe(false);
    expect(error.message).toMatch(/Row 1 of pageViewsDaily is refused at views/);
    expect(error.message).toContain("Nothing was written, final.");
    expect(calls).toEqual([]);
  });

  it("fails the run before any write when a row falls outside the window or its tenant, which a rerun could not replace", async () => {
    const { calls, writer } = recordingWriter();
    for (const row of [rollupRow("/", 1, "2026-11-02T00:00:00.000000Z"), rollupRow("/", 1, undefined, "other")]) {
      const { client } = answering([row]);
      const error = await failure(
        basinWith(client, writer).materialize(dailyPageRollup, { into: pageViewsDaily, params }),
      );
      expect(error.kind).toBe("invalid_row");
      expect(error.message).toContain("is outside the window");
    }
    expect(calls).toEqual([]);
  });

  it("marks an 80001 failure retryable, after the SQL client's own retries", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`,
      reply: { status: sqlFailures.edge.status, json: sqlFailures.edge.body },
    });
    const client = createSqlClient({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch: fake.fetch,
      sleep: async () => {},
    });
    const { calls, writer } = recordingWriter();
    const error = await failure(
      basinWith(client, writer).materialize(dailyPageRollup, { into: pageViewsDaily, params }),
    );
    expect(fake.requests.length).toBeGreaterThan(1);
    expect(error.kind).toBe("edge");
    expect(error.code).toBe(80001);
    expect(error.retryable).toBe(true);
    expect(error.message).toMatch(/^materialize dailyPageRollup: the query failed, retryable\. Run the window again\./);
    expect(calls).toEqual([]);
  });

  it("marks a query Basin refused final, and says so", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`,
      reply: { status: sqlFailures.unknownColumn.status, json: sqlFailures.unknownColumn.body },
    });
    const client = createSqlClient({
      accountId: ACCOUNT,
      bucket: BUCKET,
      token: "t",
      fetch: fake.fetch,
      sleep: async () => {},
    });
    const error = await failure(
      basinWith(client, recordingWriter().writer).materialize(dailyPageRollup, { into: pageViewsDaily, params }),
    );
    expect(fake.requests).toHaveLength(1);
    expect(error.kind).toBe("query");
    expect(error.retryable).toBe(false);
    expect(error.message).toMatch(/the query failed, final\. Running it again will fail the same way\./);
  });

  it("marks a query the guard refused before sending final", async () => {
    const { client, sent } = answering([]);
    const unguarded = defineMaterialization({
      name: "unguarded",
      tables: [pageViews],
      params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
      window: ({ from, to }) => ({ from, to, allTenants: true }),
      query: (db, { from, to }) =>
        db.selectFrom("pageViews").select("page").where("occurredAt", ">=", from).where("occurredAt", "<", to),
    });
    const error = await failure(
      basinWith(client, recordingWriter().writer).materialize(unguarded, { into: pageViewsDaily, params }),
    );
    expect(error.kind).toBe("refused");
    expect(error.retryable).toBe(false);
    expect(error.cause).toBeInstanceOf(BasinSqlError);
    expect(sent).toEqual([]);
  });

  describe("under a system job", () => {
    const allTenantsRollup = (systemJob?: string) =>
      defineMaterialization({
        name: "allTenantsRollup",
        tables: [pageViews],
        params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
        window: ({ from, to }) => ({ from, to, allTenants: true }),
        query: (db, { from, to }) =>
          db
            .selectFrom("pageViews")
            .select((eb) => [
              "tenantId",
              "page",
              dateTrunc("day", eb.ref("occurredAt")).as("day"),
              eb.fn.countAll<number>().as("views"),
              eb.fn.count<number>("sessionId").distinct().as("sessions"),
            ])
            .where("occurredAt", ">=", from)
            .where("occurredAt", "<", to)
            .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
        ...(systemJob === undefined ? {} : { systemJob }),
      });
    const jobBasin = (client: SqlClient, writer: TableWriter, onQuery?: (event: QueryEvent) => void) =>
      createBasin({
        tables: [pageViews, pageViewsDaily],
        versions: manifest,
        sql: client,
        writer,
        systemJobs: { "daily-rollup": { tenants: "all" } },
        ...(onQuery === undefined ? {} : { onQuery }),
      });
    const window = { from: NOV_1, to: NOV_2 };

    it("reads a guarded source across tenants in one time-bounded query, and replaces every tenant's window", async () => {
      const { client, sent } = answering([rollupRow("/", 3), rollupRow("/", 2, undefined, "other")]);
      const { calls, writer } = recordingWriter();
      const events: QueryEvent[] = [];
      const run = await jobBasin(client, writer, (event) => events.push(event)).materialize(
        allTenantsRollup("daily-rollup"),
        { into: pageViewsDaily, params: window },
      );
      expect(sent).toHaveLength(1);
      expect(sent[0]).not.toContain(`"tenant_id" =`);
      expect(sent[0]).toContain(`"occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`);
      expect(sent[0]).toContain(`"__ingest_ts" >=`);
      expect(events.map((event) => event.systemJob)).toEqual(["daily-rollup"]);
      expect(calls[0]?.scope.equals).toEqual({});
      expect(run.rowsWritten).toBe(2);
    });

    it("refuses the same run without a job, as before, sending nothing", async () => {
      const { client, sent } = answering([]);
      const error = await failure(
        jobBasin(client, recordingWriter().writer).materialize(allTenantsRollup(), {
          into: pageViewsDaily,
          params: window,
        }),
      );
      expect(error.kind).toBe("refused");
      expect(error.retryable).toBe(false);
      expect(error.cause).toBeInstanceOf(BasinSqlError);
      expect(error.message).toContain(".$systemJob(");
      expect(sent).toEqual([]);
    });

    it("refuses a job the Basin does not declare before anything runs", async () => {
      const { client, sent } = answering([]);
      const error = await failure(
        jobBasin(client, recordingWriter().writer).materialize(allTenantsRollup("everything"), {
          into: pageViewsDaily,
          params: window,
        }),
      );
      expect(error.kind).toBe("refused");
      expect(error.retryable).toBe(false);
      expect(error.message).toContain('"everything" is not a system job this Basin declares');
      expect(sent).toEqual([]);
    });

    it("runs a one-tenant window without the job, so its query is still held to its tenant", async () => {
      const { client } = answering([]);
      const oneTenant = defineMaterialization({
        name: "oneTenant",
        tables: [pageViews],
        params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
        window: ({ from, to }) => ({ from, to, tenant: "acme" }),
        query: (db, { from, to }) =>
          db.selectFrom("pageViews").select("page").where("occurredAt", ">=", from).where("occurredAt", "<", to),
        systemJob: "daily-rollup",
      });
      const error = await failure(
        jobBasin(client, recordingWriter().writer).materialize(oneTenant, { into: pageViewsDaily, params: window }),
      );
      expect(error.cause).toBeInstanceOf(BasinSqlError);
      expect((error.cause as BasinSqlError).missing).toEqual(["tenant"]);
    });

    it("refuses a job on a query that is not a Kysely select", async () => {
      const { client, sent } = answering([]);
      const raw = defineMaterialization({
        name: "raw",
        tables: [pageViews],
        params: z.object({ from: z.date().describe("From."), to: z.date().describe("To.") }).describe("A window."),
        window: ({ from, to }) => ({ from, to, allTenants: true }),
        query: () => ({ compile: () => ({}) as never }),
        systemJob: "daily-rollup",
      });
      const error = await failure(
        jobBasin(client, recordingWriter().writer).materialize(raw, { into: pageViewsDaily, params: window }),
      );
      expect(error.retryable).toBe(false);
      expect(error.message).toContain("must be a select built with Kysely");
      expect(sent).toEqual([]);
    });
  });

  it("marks a commit conflict, a rate limit and a write with no answer retryable, and a refused write final", async () => {
    const { client } = answering([rollupRow("/", 1)]);
    const conflict = await failure(
      basinWith(client, recordingWriter(new BasinError("conflict", "moved", { status: 409 })).writer).materialize(
        dailyPageRollup,
        { into: pageViewsDaily, params },
      ),
    );
    expect(conflict.retryable).toBe(true);
    expect(conflict.message).toContain("the write failed, retryable");
    const network = await failure(
      basinWith(client, recordingWriter(new BasinError("network", "no answer")).writer).materialize(dailyPageRollup, {
        into: pageViewsDaily,
        params,
      }),
    );
    expect(network.retryable).toBe(true);
    const limited = await failure(
      basinWith(
        client,
        recordingWriter(new BasinError("rate_limited", "slow down", { status: 429 })).writer,
      ).materialize(dailyPageRollup, { into: pageViewsDaily, params }),
    );
    expect(limited.retryable).toBe(true);
    expect(limited.message).toContain("the write failed, retryable");
    const auth = await failure(
      basinWith(client, recordingWriter(new BasinError("auth", "no", { status: 403 })).writer).materialize(
        dailyPageRollup,
        { into: pageViewsDaily, params },
      ),
    );
    expect(auth.retryable).toBe(false);
    expect(auth.status).toBe(403);
  });

  it("refuses a target that is not derived, not synced, or not this Basin's, and a Basin with no writer", async () => {
    const { client, sent } = answering([]);
    const basin = basinWith(client, recordingWriter().writer);
    await expect(basin.materialize(dailyPageRollup, { into: pageViews, params })).rejects.toThrow(
      /pageViews is not a derived table/,
    );
    const stranger = defineTable({
      name: "elsewhere",
      namespace: "analytics",
      schema: pageViewsDaily.schema,
      timeField: "day",
      derived: true,
    });
    await expect(basin.materialize(dailyPageRollup, { into: stranger, params })).rejects.toThrow(
      /elsewhere is not a table this Basin was given/,
    );
    await expect(
      runMaterialization(
        {
          db: basin.db as never,
          execute: async () => ({ rows: [], bytesScanned: 0 }),
          versions: { format: 1, tables: {} },
          writer: recordingWriter().writer,
          now: () => new Date(),
        },
        dailyPageRollup as never,
        { into: pageViewsDaily, params },
      ),
    ).rejects.toThrow(/not in the version manifest/);
    await expect(basinWith(client).materialize(dailyPageRollup, { into: pageViewsDaily, params })).rejects.toThrow(
      /no writer was given/,
    );
    expect(sent).toEqual([]);
  });

  it("refuses a window that is backwards, or that names a tenant on a table with none", async () => {
    const { client } = answering([]);
    const basin = basinWith(client, recordingWriter().writer);
    await expect(
      basin.materialize(dailyPageRollup, { into: pageViewsDaily, params: { ...params, from: NOV_2, to: NOV_1 } }),
    ).rejects.toThrow(/from before to/);
    const untenanted = defineTable({
      name: "pageViewsDaily",
      namespace: "analytics",
      schema: pageViewsDaily.schema,
      timeField: "day",
      derived: true,
    });
    const plain = createBasin({
      tables: [pageViews, untenanted],
      versions: manifest,
      sql: client,
      writer: recordingWriter().writer,
    });
    await expect(plain.materialize(dailyPageRollup, { into: untenanted, params })).rejects.toThrow(
      /has no tenantField, so a window cannot name a tenant/,
    );
  });
});

describe("insert", () => {
  it("refuses a derived table, which only materialize() writes", async () => {
    const { client } = answering([]);
    await expect(
      basinWith(client).insert("pageViewsDaily", [{ tenantId: "acme", page: "/", day: NOV_1, views: 1, sessions: 1 }]),
    ).rejects.toThrow(/pageViewsDaily is derived\. Only materialize\(\) writes it/);
  });
});

describe("defineMaterialization", () => {
  it("refuses a name that is not camelCase", () => {
    expect(() => defineMaterialization({ ...dailyPageRollup, name: "Daily-Rollup" })).toThrow(/camelCase/);
  });
});

describe("runFailure", () => {
  it("restates anything that is not a Basin failure as final", () => {
    const error = runFailure("rollup", "write", new TypeError("boom"));
    expect(error.kind).toBe("refused");
    expect(error.retryable).toBe(false);
  });
});
