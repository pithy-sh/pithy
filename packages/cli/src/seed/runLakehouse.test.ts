// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { manifest, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { ACCOUNT, BUCKET, ingestCommitted } from "@pithy-sh/basin/src/testing/probe";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { defineSeed } from "@pithy-sh/core/src/seed/seed";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "@pithy-sh/lakehouse/src/lock/lockfile";
import { lakehouseSeedGroup } from "@pithy-sh/lakehouse/src/seed/write";
import { afterEach, describe, expect, test, vi } from "vitest";
import { localWrangler, seedHarness } from "../test-utils/seedHarness";
import { seedProject } from "./run";

vi.mock("../project/kitResolve", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/kitResolve")>()),
  kitImport: async (_dir: string, specifier: string) => import(/* @vite-ignore */ specifier),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const lock = withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "acme_staging_analytics",
  versions: manifest,
});

const row = {
  tenantId: "site-1",
  sessionId: "s1",
  page: "/",
  pageType: "home",
  referrerHost: null,
  utmSource: null,
  occurredAt: new Date(),
};

describe("pithy seed writes lakehouse rows to a real environment", () => {
  const h = seedHarness();

  test("through the table's Zod object, into the environment's newest version, beside every other store", async () => {
    await h.writeWrangler(localWrangler);
    const posted: unknown[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      posted.push(...(JSON.parse(String(init.body)) as unknown[]));
      return Response.json(ingestCommitted(2));
    });
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "operator");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", ACCOUNT);
    const app = defineCapability({
      name: "app",
      requiredBindings: [],
      seeds: [
        defineSeed({
          name: "events",
          order: 1000,
          environments: ["staging"],
          lakehouse: [lakehouseSeedGroup(analytics, "pageViews", [row, { ...row, sessionId: "s2" }])],
        }),
      ],
    });
    const report = await seedProject({
      account: null,
      project: "acme",
      workers: [h.api([lakehouse({ lakehouses: [analytics], lock }), app])],
      projectDir: h.projectDir,
      env: "staging",
      yes: true,
    });
    expect(report.workers[0]?.sets).toEqual([
      {
        name: "1000_app_events",
        d1: [],
        kv: [],
        r2: [],
        media: [],
        lakehouse: [{ lakehouse: "analytics", table: "pageViews", rows: 2, written: 2, backfilled: 0 }],
      },
    ]);
    expect(posted).toEqual([
      expect.objectContaining({ session_id: "s1", page_type: "home" }),
      expect.objectContaining({ session_id: "s2" }),
    ]);
  });
});
