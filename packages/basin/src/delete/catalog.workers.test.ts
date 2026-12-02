// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
import { createCatalogDeleter } from "./catalog";

describe("the Iceberg write path inside workerd", () => {
  it("reads Parquet and Avro, writes a rewritten file, and commits a delete, all from a Worker", async () => {
    const basin = memoryBasin();
    basin.createTable("analytics", "visits__0000aaaa", [
      { name: "tenant_id", type: "string", required: true },
      { name: "visitor_id", type: "string", required: true },
    ]);
    const at = new Date("2026-11-01T12:00:00Z");
    await basin.append("analytics", "visits__0000aaaa", [
      { __ingest_ts: at, tenant_id: "a", visitor_id: "v1" },
      { __ingest_ts: at, tenant_id: "b", visitor_id: "v2" },
    ]);
    const deleter = createCatalogDeleter({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: basin.fetch });
    const outcome = await deleter.deleteRows("analytics", "visits__0000aaaa", { equals: { tenant_id: "a" } });
    expect(outcome).toEqual({ deletedRows: 1, deletedFiles: 0, rewrittenFiles: 1, attempts: 1 });
    expect((await basin.rows("analytics", "visits__0000aaaa")).map((row) => row.tenant_id)).toEqual(["b"]);
  });
});
