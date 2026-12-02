// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, inject, it } from "vitest";
import { createBasin } from "../basin";
import { pageViews } from "../testing/exampleTables";

describe("example H: the emulator under vitest workers", () => {
  it("inserts from inside workerd and reads the rows back through Basin SQL", async () => {
    const { sql, versions } = inject("basin");
    const basin = createBasin({ tables: [pageViews], versions, sql, ingest: { token: sql.token } });
    const tenantId = `tenant-${crypto.randomUUID()}`;
    const now = new Date();
    const row = { tenantId, sessionId: "s1", pageType: "docs", referrerHost: null, utmSource: null, occurredAt: now };

    const { committed } = await basin.insert("pageViews", [
      { ...row, page: "/pricing" },
      { ...row, page: "/pricing" },
      { ...row, page: "/docs" },
    ]);
    expect(committed).toBe(3);

    const { rows } = await basin.execute(
      basin.db
        .selectFrom("pageViews")
        .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
        .where("tenantId", "=", tenantId)
        .where("occurredAt", ">=", new Date(now.getTime() - 60_000))
        .where("occurredAt", "<", new Date(now.getTime() + 60_000))
        .groupBy("page")
        .orderBy("views", "desc"),
    );
    expect(rows).toEqual([
      { page: "/pricing", views: 2 },
      { page: "/docs", views: 1 },
    ]);
  });
});
