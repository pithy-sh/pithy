// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET, ingestCommitted } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { lakehouse } from "../capability";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { lakehouseSeedGroup, writeLakehouseSeed } from "./write";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const lock = withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_staging_analytics",
  versions: manifest,
});
const capability = lakehouse({ lakehouses: [analytics], lock });
const endpoint = "https://page_views__11111111-stream-id.ingest.cloudflare.com";
const now = () => new Date("2026-11-01T12:00:00.000Z");

const row = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/",
  pageType: "home",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date("2026-11-01T11:00:00.000Z"),
};

describe("writeLakehouseSeed", () => {
  test("validates against the table's Zod object and posts to the newest version's stream", async () => {
    const fake = fakeFetch({ method: "POST", url: endpoint, reply: { json: ingestCommitted(2) } });
    const group = lakehouseSeedGroup(analytics, "pageViews", [row, { ...row, sessionId: "s2" }]);
    const result = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      fetch: fake.fetch,
      now,
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2 });
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer ci");
    expect(fake.requests[0]?.body).toEqual([
      expect.objectContaining({ session_id: "s1", tenant_id: "site-1" }),
      expect.objectContaining({ session_id: "s2" }),
    ]);
  });

  test("a row the Zod object refuses refuses the group, and nothing is sent", async () => {
    const fake = fakeFetch();
    const group = { lakehouse: "analytics", table: "pageViews", rows: [{ ...row, page: 1 }] };
    const failure = await writeLakehouseSeed(group, {
      capability,
      env: "staging",
      token: async () => "ci",
      fetch: fake.fetch,
    }).catch((error: unknown) => error);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_row");
    expect(fake.requests).toEqual([]);
  });

  test("an environment with no synced version is skipped and says so", async () => {
    const fake = fakeFetch();
    const result = await writeLakehouseSeed(lakehouseSeedGroup(analytics, "pageViews", [row]), {
      capability,
      env: "prod",
      token: async () => {
        throw new Error("an unsynced environment asks for no credential");
      },
      fetch: fake.fetch,
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 0, skipped: "not_synced" });
    expect(fake.requests).toEqual([]);
  });

  test("a table whose Zod object changed since the last sync is skipped as not synced, never sent to the old stream", async () => {
    const fake = fakeFetch();
    const before = pageViews.fields.filter((field) => field.name !== "utm_source");
    const stale = lakehouse({
      lakehouses: [analytics],
      lock: withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
        accountId: ACCOUNT,
        bucket: BUCKET,
        prefix: "shop_staging_analytics",
        versions: {
          format: 1,
          tables: { pageViews: { namespace: "analytics", versions: [version("page_views__11111111", before)] } },
        },
      }),
    });
    const result = await writeLakehouseSeed(lakehouseSeedGroup(analytics, "pageViews", [row]), {
      capability: stale,
      env: "staging",
      token: async () => "ci",
      fetch: fake.fetch,
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 0, skipped: "not_synced" });
    expect(fake.requests).toEqual([]);
  });

  test("a group naming a table the Worker does not compose is refused", async () => {
    const failure = await writeLakehouseSeed(
      { lakehouse: "analytics", table: "nope", rows: [] },
      { capability, env: "staging", token: async () => "ci" },
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_config");
  });
});
