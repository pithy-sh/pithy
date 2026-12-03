// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { gameEvents, manifest, pageViews, version } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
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
