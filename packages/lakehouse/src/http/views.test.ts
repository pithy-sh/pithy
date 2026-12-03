// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import type { SavedQueryRecord } from "../data/records";
import { ParameterDeclarations } from "../queries/declarations";
import { QuerySpec } from "../queries/spec";
import { QueryStatsView, SavedQueryView } from "./responses";
import { savedQueryView, statsView } from "./views";

const record: SavedQueryRecord = {
  name: "top-pages",
  purpose: "The most viewed pages.",
  power: "analytics:read",
  query: QuerySpec.parse({ from: "pageViews", select: [{ kind: "column", column: "page" }] }),
  parameters: ParameterDeclarations.parse({ from: { type: "timestamp", description: "From." } }),
  maxBytesScanned: 10,
  createdByKind: "person",
  createdById: "user-1",
  createdOnBehalfOf: null,
  createdAt: new Date("2026-11-01T00:00:00.000Z"),
  updatedAt: new Date("2026-11-02T00:00:00.000Z"),
};

describe("savedQueryView", () => {
  test("projects a record onto its response schema, which parses it back unchanged", () => {
    const view = savedQueryView(record);
    expect(view).toMatchObject({
      createdBy: { kind: "person", id: "user-1", onBehalfOf: null },
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-02T00:00:00.000Z",
    });
    expect(SavedQueryView.parse(JSON.parse(JSON.stringify(view)))).toEqual(view);
  });
});

describe("statsView", () => {
  test("crosses the last run as ISO 8601, or null when it never ran", () => {
    const ran = statsView("top-pages", {
      runs: 2,
      failures: 0,
      refused: 1,
      skipped: 0,
      bytesScanned: 9,
      rowsWritten: 3,
      durationMs: 4,
      lastRanAt: new Date("2026-11-03T00:00:00.000Z"),
    });
    expect(QueryStatsView.parse(ran)).toEqual({ ...ran, lastRanAt: "2026-11-03T00:00:00.000Z" });
    expect(ran).toMatchObject({ refused: 1, skipped: 0, rowsWritten: 3 });
    expect(
      statsView("x", {
        runs: 0,
        failures: 0,
        refused: 0,
        skipped: 0,
        bytesScanned: 0,
        rowsWritten: 0,
        durationMs: 0,
        lastRanAt: null,
      }).lastRanAt,
    ).toBeNull();
  });
});
