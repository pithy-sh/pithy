// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { gameEvents, manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { describe, expect, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
import {
  ROLLUP_JOB,
  rollupAnswer,
  rollupLakehouse,
  rollupManifest,
  servedRollupLakehouse,
} from "../testing/systemJobs";
import { localVersionsPath } from "./devOrigin";
import { createLocalLakehouse } from "./local";

const dev = { origin: "http://127.0.0.1:41234", token: "a1b2c3" };
const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, gameEvents] });
const versionsUrl = `${dev.origin}${localVersionsPath("lakehouse-analytics")}`;

const view = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/pricing",
  pageType: "pricing",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T11:59:00.000Z"),
};

describe("createLocalLakehouse", () => {
  test("refuses an insert into a table whose Zod object changed since the last local sync, and sends nothing", async () => {
    const before = pageViews.fields.filter((field) => field.name !== "utm_source");
    const stale = {
      format: 1 as const,
      tables: {
        ...manifest.tables,
        pageViews: { namespace: "analytics", versions: [version("page_views__11111111", before)] },
      },
    };
    const fake = fakeFetch({ method: "GET", url: versionsUrl, reply: { json: stale } });
    const surface = createLocalLakehouse(analytics, dev, { fetch: fake.fetch });

    const error = await surface.pageViews.insert([view]).then(
      () => undefined,
      (failure: unknown) => failure,
    );
    expect(error).toBeInstanceOf(PithyError);
    expect((error as PithyError).payload.code).toBe("lakehouse/not_synced");
    expect((error as PithyError).payload.message).toBe(
      "analytics.pageViews has changed since it was last synced locally. Nothing was sent.",
    );
    expect(fake.requests.map((request) => `${request.method} ${request.url}`)).toEqual([`GET ${versionsUrl}`]);
  });
});

describe("createLocalLakehouse, with a system job", () => {
  const sqlUrl = `${dev.origin}/api/v1/accounts/local/basin-sql/query/lakehouse-analytics`;
  const query = (definition: typeof servedRollupLakehouse, fetch: Fetch, job: string) =>
    (createLocalLakehouse(definition, dev, { fetch }).db as unknown as Kysely<Record<string, Record<string, unknown>>>)
      .selectFrom("pageViews")
      .select("page")
      .where("occurredAt", ">=", new Date("2026-11-01T00:00:00.000Z"))
      .where("occurredAt", "<", new Date("2026-11-02T00:00:00.000Z"))
      .$systemJob(job)
      .execute();
  const local = () =>
    fakeFetch(
      { method: "GET", url: versionsUrl, reply: { json: rollupManifest } },
      { method: "POST", url: sqlUrl, reply: { json: rollupAnswer } },
    );

  test("reads every tenant under a declared job, the same guard as on Basin", async () => {
    const fake = local();
    await query(servedRollupLakehouse, fake.fetch, ROLLUP_JOB);
    const sent = fake.requests.filter((request) => request.method === "POST");
    expect(sent).toHaveLength(1);
    expect((sent[0]?.body as { query: string } | undefined)?.query).not.toContain('"tenant_id" =');
  });

  test("refuses a job the lakehouse does not declare before the query is sent", async () => {
    const fake = local();
    const refused = await query(rollupLakehouse, fake.fetch, ROLLUP_JOB).catch((error: unknown) => error);
    expect(refused instanceof PithyError && refused.payload.code).toBe("lakehouse/query_refused");
    expect(fake.requests.filter((request) => request.method === "POST")).toEqual([]);
  });
});
