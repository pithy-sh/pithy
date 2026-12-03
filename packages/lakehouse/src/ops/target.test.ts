// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { manifest, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeFetch } from "@pithy-sh/basin/src/testing/fakeFetch";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { describe, expect, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
import { runDelete } from "./run";
import { basinTarget } from "./target";

const SQL_URL = `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`;

describe("basinTarget", () => {
  test("counts a dry run through Basin SQL with the credential it is given, and commits nothing", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: SQL_URL,
      reply: {
        json: {
          result: {
            request_id: "r",
            schema: [{ name: "matched", descriptor: { type: { name: "int64" }, nullable: false } }],
            rows: [{ matched: 4 }],
            metrics: { r2_requests_count: 0, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
          },
          success: true,
          errors: [],
          messages: [],
        },
      },
    });
    const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
    const target = basinTarget({
      definition: analytics,
      entry: { accountId: ACCOUNT, bucket: BUCKET, prefix: "shop_prod_analytics", versions: manifest },
      token: "ci-system-token",
      fetch: fake.fetch,
    });
    const result = await runDelete(
      target,
      analytics,
      { operation: "purge", table: "pageViews", tenant: "site-1" },
      { dryRun: true },
    );
    expect(result.deletedRows).toBe(4 * (manifest.tables.pageViews?.versions.length ?? 0));
    expect(fake.requests.every((request) => request.url === SQL_URL)).toBe(true);
    expect(fake.requests.every((request) => request.headers.authorization === "Bearer ci-system-token")).toBe(true);
    expect(JSON.stringify(fake.requests.map((request) => request.body))).toContain("count(*)");
  });
});
