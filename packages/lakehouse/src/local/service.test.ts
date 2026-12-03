// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { dailyPageRollup, pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { LAKEHOUSE_ORIGIN_VAR } from "@pithy-sh/core/src/worker/identity";
import { afterEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { defineLakehouse } from "../define/lakehouse";
import { runDelete, runMaterialize } from "../ops/run";
import { createLakehouse } from "../runtime/createLakehouse";
import { localServiceClient } from "./client";
import { type LocalLakehouses, startLocalLakehouses } from "./service";

const NOV_1 = new Date("2026-11-01T00:00:00.000Z");
const NOV_2 = new Date("2026-11-02T00:00:00.000Z");
const now = () => new Date("2026-11-01T12:00:00.000Z");

const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily],
  materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
});

const view = (tenantId: string, sessionId: string) => ({
  tenantId,
  sessionId,
  page: "/",
  pageType: "docs",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T11:00:00.000Z"),
});

const projects: string[] = [];
let running: LocalLakehouses | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
  for (const dir of projects.splice(0)) rmSync(dir, { recursive: true, force: true });
});

async function started(): Promise<{ service: LocalLakehouses; persistTo: string }> {
  const project = mkdtempSync(join(tmpdir(), "lakehouse-local-"));
  projects.push(project);
  const persistTo = join(project, ".wrangler", "state");
  const service = await startLocalLakehouses({ persistTo, now });
  running = service;
  await service.sync([analytics]);
  return { service, persistTo };
}

/** A Worker's env under `pithy dev`: the var, `ENVIRONMENT`, and a stream binding that must never be written to. */
function workerEnv(service: LocalLakehouses, sent: unknown[][]) {
  return {
    ENVIRONMENT: "dev",
    [LAKEHOUSE_ORIGIN_VAR]: service.devVar,
    LAKEHOUSE_ANALYTICS_PAGE_VIEWS: { send: async (records: unknown[]) => void sent.push(records) },
  };
}

const neverToken = async (): Promise<string> => {
  throw new Error("the runtime token was read");
};

const acmeViews = (surface: ReturnType<typeof createLakehouse<typeof analytics.tables>>) =>
  surface.pageViews
    .query()
    .select(["sessionId"])
    .where("tenantId", "=", "acme")
    .where("occurredAt", ">=", NOV_1)
    .where("occurredAt", "<", NOV_2)
    .orderBy("sessionId")
    .execute();

describe("startLocalLakehouses", () => {
  test("keeps each lakehouse's DuckDB file under <persistTo>/v3/basin/, beside the local D1", async () => {
    const { service, persistTo } = await started();
    expect(service.path).toBe(join(persistTo, "v3", "basin"));
    expect(existsSync(join(persistTo, "v3", "basin", "lakehouse-analytics.duckdb"))).toBe(true);
    expect(existsSync(join(persistTo, "v3", "basin", "lakehouse-analytics.versions.json"))).toBe(true);
  });

  test("lets two Workers in one project read the same tables, with no token and no stream binding", async () => {
    const { service } = await started();
    const sent: unknown[][] = [];
    const writer = createLakehouse(workerEnv(service, sent), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
      now,
    });
    const reader = createLakehouse(workerEnv(service, sent), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
      now,
    });

    const result = await writer.pageViews.insert([view("acme", "s1"), view("acme", "s2"), view("other", "s3")]);
    expect(result.committed).toBe(3);
    expect(sent).toEqual([]);
    expect(await acmeViews(reader)).toEqual([{ sessionId: "s1" }, { sessionId: "s2" }]);
    const counted = await reader.execute(
      reader.db
        .selectFrom("pageViews")
        .select((eb) => eb.fn.countAll<number>().as("views"))
        .where("tenantId", "=", "other")
        .where("occurredAt", ">=", NOV_1)
        .where("occurredAt", "<", NOV_2),
    );
    expect(counted.rows).toEqual([{ views: 1 }]);
  });

  test("is ignored by a Worker whose ENVIRONMENT is not dev, which reads its lockfile instead", async () => {
    const { service } = await started();
    const sent: unknown[][] = [];
    const deployed = createLakehouse({ ...workerEnv(service, sent), ENVIRONMENT: "prod" }, analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
    });
    await expect(deployed.pageViews.insert([view("acme", "s1")])).rejects.toMatchObject({
      payload: { code: "lakehouse/not_synced" },
    });
    expect(sent).toEqual([]);
  });

  test("refuses a request without the session's token", async () => {
    const { service } = await started();
    const response = await fetch(`${service.origin}/versions/lakehouse-analytics`);
    expect(response.status).toBe(401);
    const wrong = await fetch(`${service.origin}/versions/lakehouse-analytics`, {
      headers: { authorization: "Bearer nope" },
    });
    expect(wrong.status).toBe(401);
  });

  test("serves each lakehouse's manifest with every live stream ingesting at its own origin", async () => {
    const { service } = await started();
    const response = await fetch(`${service.origin}/versions/lakehouse-analytics`, {
      headers: { authorization: `Bearer ${service.token}` },
    });
    const manifest = (await response.json()) as { tables: Record<string, { versions: { endpoint: string | null }[] }> };
    expect(manifest.tables.pageViews?.versions.at(-1)?.endpoint).toMatch(
      new RegExp(`^${service.origin}/ingest/[0-9a-f]{32}$`),
    );
    expect(manifest.tables.pageViewsDaily?.versions.at(-1)?.endpoint).toBeNull();
    const missing = await fetch(`${service.origin}/versions/lakehouse-nothing`, {
      headers: { authorization: `Bearer ${service.token}` },
    });
    expect(missing.status).toBe(404);
  });

  test("mints a version when a definition changes, and says which table it minted", async () => {
    const { service } = await started();
    const again = await service.sync([analytics]);
    expect(again[0]?.tables.every((table) => !table.minted)).toBe(true);
    const Changed = z
      .object({
        tenantId: z.string().describe("The site."),
        sessionId: z.string().describe("The visit."),
        page: z.string().describe("The path."),
        occurredAt: z.date().describe("When."),
      })
      .describe("A narrower page view.");
    const changed = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: Changed,
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    const reports = await service.sync([defineLakehouse({ name: "analytics", tables: [changed] })]);
    expect(reports[0]?.tables).toEqual([{ table: "pageViews", tableName: expect.any(String), minted: true }]);
  });

  test("keeps a stable-stream table's stream id locally across a schema change, as on Basin", async () => {
    const { service } = await started();
    const manifest = async () =>
      (await (
        await fetch(`${service.origin}/versions/lakehouse-analytics`, {
          headers: { authorization: `Bearer ${service.token}` },
        })
      ).json()) as { tables: Record<string, { versions: { streamId: string | null; stream?: string }[] }> };
    const before = (await manifest()).tables.pageViews?.versions.at(-1);
    expect(before?.stream).toBe("stable");
    const Wider = pageViews.schema.extend({ campaign: z.string().nullable().describe("The campaign.") });
    const wider = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: Wider,
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    await service.sync([defineLakehouse({ name: "analytics", tables: [wider] })]);
    const after = (await manifest()).tables.pageViews?.versions.at(-1);
    expect(after?.streamId).toBe(before?.streamId);
    const Stricter = pageViews.schema.extend({ campaign: z.string().describe("The campaign.") });
    const stricter = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: Stricter,
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    await expect(service.sync([defineLakehouse({ name: "analytics", tables: [stricter] })])).rejects.toThrow(
      /makes the field campaign required/,
    );
  });

  test("carries a union table's variants to the local Basin, which records them and holds each variant to its own", async () => {
    const { service } = await started();
    const clicks = (element: z.ZodType) =>
      defineTable({
        name: "interactions",
        namespace: "analytics",
        timeField: "occurredAt",
        schema: z.discriminatedUnion("eventType", [
          z.object({
            occurredAt: z.date().describe("When."),
            eventType: z.literal("pageView").describe("A page view."),
            page: z.string().describe("The path."),
          }),
          z.object({
            occurredAt: z.date().describe("When."),
            eventType: z.literal("click").describe("A click."),
            element,
          }),
        ]),
      });
    const loose = clicks(z.string().nullable().describe("The element clicked."));
    await service.sync([defineLakehouse({ name: "events", tables: [loose] })]);
    const response = await fetch(`${service.origin}/versions/lakehouse-events`, {
      headers: { authorization: `Bearer ${service.token}` },
    });
    const manifest = (await response.json()) as {
      tables: Record<string, { versions: { variants?: { column: string; required: Record<string, string[]> } }[] }>;
    };
    expect(manifest.tables.interactions?.versions.at(-1)?.variants).toEqual({
      column: "event_type",
      required: {
        pageView: expect.arrayContaining(["event_type", "page"]),
        click: expect.not.arrayContaining(["element"]),
      },
    });
    const strict = clicks(z.string().describe("The element clicked."));
    expect(strict.fields).toEqual(loose.fields);
    await expect(service.sync([defineLakehouse({ name: "events", tables: [strict] })])).rejects.toThrow(
      /makes the field element required in the click variant/,
    );
  });

  test("runs another process's materialization and delete against the files it holds open", async () => {
    const { service } = await started();
    const sent: unknown[][] = [];
    const surface = createLakehouse(workerEnv(service, sent), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
      now,
    });
    await surface.pageViews.insert([view("acme", "s1"), view("acme", "s2")]);
    const target = await localServiceClient({ origin: service.origin, token: service.token }).target(analytics);

    const run = await runMaterialize(target, analytics, "dailyPageRollup", {
      tenantId: "acme",
      from: NOV_1.toISOString(),
      to: NOV_2.toISOString(),
    });
    expect(run).toMatchObject({ materialization: "dailyPageRollup", rowsWritten: 1 });
    const rerun = await runMaterialize(target, analytics, "dailyPageRollup", {
      tenantId: "acme",
      from: NOV_1.toISOString(),
      to: NOV_2.toISOString(),
    });
    expect(rerun).toMatchObject({ rowsWritten: 1, rowsReplaced: 1 });

    const purge = { operation: "purge", table: "pageViews", tenant: "acme" } as const;
    expect(await runDelete(target, analytics, purge, { dryRun: true })).toMatchObject({ dryRun: true, deletedRows: 2 });
    expect(await acmeViews(surface)).toHaveLength(2);
    expect((await runDelete(target, analytics, purge, { dryRun: false })).deletedRows).toBe(2);
    const fresh = createLakehouse(workerEnv(service, sent), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
    });
    expect(await acmeViews(fresh)).toEqual([]);
  });

  test("backfills another process's history into its own days, into a version no row has reached yet, and clears an older day", async () => {
    const { service } = await started();
    const target = await localServiceClient({ origin: service.origin, token: service.token }).target(analytics);
    const OCT_20 = new Date("2026-10-20T00:00:00.000Z");
    const old = (sessionId: string, hours: number) => ({
      ...view("acme", sessionId),
      occurredAt: new Date(OCT_20.getTime() + hours * 3_600_000),
    });
    const result = await target.basin.backfill("pageViews", [old("h1", 9), old("h2", 33)], { append: true });
    expect(result.days.map((day) => [day.day, day.rows])).toEqual([
      ["2026-10-20", 1],
      ["2026-10-21", 1],
    ]);
    const surface = createLakehouse(workerEnv(service, []), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
      now,
    });
    const dayOne = await surface.pageViews
      .query()
      .select(["sessionId"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", OCT_20)
      .where("occurredAt", "<", new Date(OCT_20.getTime() + 86_400_000))
      .execute();
    expect(dayOne).toEqual([{ sessionId: "h1" }]);

    const tableName = target.versions.tables.pageViews?.versions.at(-1)?.tableName as string;
    const scope = {
      timeColumn: "occurred_at",
      from: OCT_20,
      to: new Date(OCT_20.getTime() + 86_400_000),
      key: ["tenant_id", "session_id"],
    };
    const records = [{ tenant_id: "acme", session_id: "h1", occurred_at: old("h1", 9).occurredAt.toISOString() }];
    expect(await target.writer.clearDay("analytics", tableName, scope, records, { dryRun: true })).toEqual({
      clearedRows: 1,
      outranked: [],
      attempts: 0,
    });
    expect(await target.writer.clearDay("analytics", tableName, scope, records)).toEqual({
      clearedRows: 1,
      outranked: [],
      attempts: 1,
    });
    const cleared = await surface.pageViews
      .query()
      .select(["sessionId"])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", OCT_20)
      .where("occurredAt", "<", new Date(OCT_20.getTime() + 86_400_000))
      .execute();
    expect(cleared).toEqual([]);
  });

  test("syncs another process's definitions, and sends a local Basin failure back as the BasinError it was", async () => {
    const { service } = await started();
    const client = localServiceClient({ origin: service.origin, token: service.token });
    const reports = await client.sync([analytics]);
    expect(reports[0]?.tables.map((table) => table.minted)).toEqual([false, false]);
    const target = await client.target(analytics);
    await expect(
      target.deleter.deleteRows("analytics", "nothing__00000000", { equals: { tenant_id: "a" } }),
    ).rejects.toMatchObject({ name: "BasinError", kind: "not_found" });
    const unknown = await fetch(`${service.origin}/buckets/lakehouse-nothing/delete-rows`, {
      method: "POST",
      headers: { authorization: `Bearer ${service.token}` },
      body: "{}",
    });
    expect(unknown.status).toBe(404);
    const malformed = await fetch(`${service.origin}/sync`, {
      method: "POST",
      headers: { authorization: `Bearer ${service.token}` },
      body: JSON.stringify({ lakehouses: [{ name: "x" }] }),
    });
    expect(malformed.status).toBe(400);
  });

  test("empties every local table on reset and syncs them again", async () => {
    const { service } = await started();
    const sent: unknown[][] = [];
    const before = createLakehouse(workerEnv(service, sent), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
      now,
    });
    await before.pageViews.insert([view("acme", "s1")]);
    await localServiceClient({ origin: service.origin, token: service.token }).reset();
    const after = createLakehouse(workerEnv(service, sent), analytics, {
      lock: { format: 1, environments: {} },
      token: neverToken,
      now,
    });
    await after.pageViews.insert([view("acme", "s9")]);
    expect(await acmeViews(after)).toEqual([{ sessionId: "s9" }]);
    expect(existsSync(join(service.path, "lakehouse-analytics.duckdb"))).toBe(true);
  });
});
