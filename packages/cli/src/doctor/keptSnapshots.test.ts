// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { checkKeptSnapshots, describeKeptSnapshots, type LakehouseTables } from "./keptSnapshots";

const lakehouses: LakehouseTables[] = [
  {
    name: "analytics",
    tables: [
      { name: "pageViews", maintenance: undefined },
      { name: "audits", maintenance: { snapshotExpiration: false } },
      { name: "sessions", maintenance: { snapshotExpiration: { maxSnapshotAge: "30d", minSnapshotsToKeep: 1 } } },
    ],
  },
  { name: "billing", tables: [{ name: "invoices", maintenance: { snapshotExpiration: false } }] },
];

describe("checkKeptSnapshots", () => {
  test("a project composing no lakehouse has nothing to name", async () => {
    expect(await checkKeptSnapshots("/p", async () => [])).toEqual({ state: "not-composed", tables: [] });
  });

  test("names every table that opts out of snapshot expiration, in each lakehouse", async () => {
    const check = await checkKeptSnapshots("/p", async () => lakehouses);
    expect(check).toEqual({
      state: "keeps",
      tables: [
        { lakehouse: "analytics", table: "audits" },
        { lakehouse: "billing", table: "invoices" },
      ],
    });
    expect(describeKeptSnapshots(check)).toEqual([
      "analytics.audits keeps every snapshot, so a row deleted from it stays in R2.",
      "billing.invoices keeps every snapshot, so a row deleted from it stays in R2.",
    ]);
  });

  test("a table with its own age, or the default, expires snapshots and is not named", async () => {
    const check = await checkKeptSnapshots("/p", async () => [
      { name: "analytics", tables: lakehouses[0]?.tables.filter((table) => table.name !== "audits") ?? [] },
    ]);
    expect(check).toEqual({ state: "ok", tables: [] });
    expect(describeKeptSnapshots(check)).toEqual([]);
  });

  test("a check that could not run says so", () => {
    expect(describeKeptSnapshots({ state: "could-not-check", tables: [] })).toEqual([
      "Could not check which lakehouse tables keep their snapshots.",
    ]);
  });
});
