// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { manifest, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { ACCOUNT, BUCKET, ingestCommitted } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "@pithy-sh/lakehouse/src/lock/lockfile";
import { afterEach, describe, expect, test, vi } from "vitest";
import { lakehouseSeeder } from "./lakehouse";

vi.mock("../project/kitResolve", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/kitResolve")>()),
  kitImport: async (_dir: string, specifier: string) => import(/* @vite-ignore */ specifier),
}));

afterEach(() => vi.unstubAllGlobals());

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
const lock = withLockEntry(EMPTY_LOCKFILE, "staging", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_staging_analytics",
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
const account = { kind: "explicit", accountId: ACCOUNT, apiToken: "ci-token" } as never;

describe("lakehouseSeeder", () => {
  test("writes a group through the Worker's lakehouse() with the account's token", async () => {
    const seen: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      seen.push(`${url} ${new Headers(init.headers).get("authorization")}`);
      return Response.json(ingestCommitted(1));
    });
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "ci-token");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", ACCOUNT);
    const seed = lakehouseSeeder({ projectDir: "/project", env: "staging", account: null });
    const result = await seed([lakehouse({ lakehouses: [analytics], lock })], {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [row],
    });
    expect(result).toEqual({ lakehouse: "analytics", table: "pageViews", rows: 1, written: 1 });
    expect(seen).toEqual(["https://page_views__11111111-stream-id.ingest.cloudflare.com Bearer ci-token"]);
    vi.unstubAllEnvs();
  });

  test("an environment with nothing synced is skipped, and asks for no credential", async () => {
    const seed = lakehouseSeeder({ projectDir: "/project", env: "prod", account });
    const result = await seed([lakehouse({ lakehouses: [analytics], lock })], {
      lakehouse: "analytics",
      table: "pageViews",
      rows: [row],
    });
    expect(result.skipped).toBe("not_synced");
  });

  test("a Worker composing no lakehouse is refused", async () => {
    const seed = lakehouseSeeder({ projectDir: "/project", env: "staging", account });
    await expect(seed([], { lakehouse: "analytics", table: "pageViews", rows: [] })).rejects.toBeInstanceOf(PithyError);
  });
});
