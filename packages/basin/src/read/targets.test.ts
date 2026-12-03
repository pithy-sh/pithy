// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineTable } from "../table/define";
import { conversions, interactions, manifest, pageViews, sessions, version } from "../testing/exampleTables";
import { readTargets } from "./targets";

describe("readTargets", () => {
  it("gives each stable version its marker and the cutover window it reads, from its own T to the next version's", () => {
    const stable = (tableName: string, cutoverAt: string | null) => ({
      ...version(tableName, pageViews.fields),
      stream: "stable" as const,
      cutoverAt,
    });
    const versions = readTargets([pageViews], {
      format: 1,
      tables: {
        pageViews: {
          namespace: "analytics",
          versions: [
            version("page_views__00000001", pageViews.fields, false),
            stable("page_views__00000002", null),
            stable("page_views__00000003", "2026-12-02T01:00:00.000Z"),
            stable("page_views__00000004", "2026-12-03T01:00:00.000Z"),
          ],
        },
      },
    }).get("page_views")?.versions;
    expect(versions?.map(({ marker, from, until }) => ({ marker, from, until }))).toEqual([
      { marker: false, from: undefined, until: undefined },
      { marker: true, from: undefined, until: new Date("2026-12-02T01:00:00.000Z") },
      { marker: true, from: new Date("2026-12-02T01:00:00.000Z"), until: new Date("2026-12-03T01:00:00.000Z") },
      { marker: true, from: new Date("2026-12-03T01:00:00.000Z"), until: undefined },
    ]);
  });

  it("reads an ordinary table and each variant with no window", () => {
    const targets = readTargets([pageViews, interactions], manifest);
    expect([...targets.keys()]).toEqual([
      "page_views",
      "interactions",
      "page_view_interactions",
      "click_interactions",
      "file_download_interactions",
    ]);
    expect([...targets.values()].every((target) => target.window === undefined)).toBe(true);
  });

  it("reads every name of a latest-wins table through its window: the key, the ordering column then the ingest time", () => {
    const target = readTargets([sessions], manifest).get("sessions");
    expect(target?.window).toEqual({
      partition: ["tenant_id", "session_id"],
      order: ["closed_at", "__ingest_ts"],
      fixedColumn: "started_at",
    });
  });

  it("adds a deduped twin beside a table with a dedupe key, partitioned by tenant then key and ordered by ingest time, and leaves the table itself unwindowed", () => {
    const targets = readTargets([conversions], manifest);
    expect([...targets.keys()]).toEqual(["conversions", "conversions_deduped"]);
    expect(targets.get("conversions")?.window).toBeUndefined();
    const twin = targets.get("conversions_deduped");
    expect(twin?.window).toEqual({
      partition: ["tenant_id", "event_id"],
      order: ["__ingest_ts"],
      fixedColumn: "occurred_at",
    });
    expect(twin?.table).toBe(conversions);
    expect(twin?.versions.map((item) => item.tableName)).toEqual(["conversions__c0de0001", "conversions__c0de0002"]);
  });

  it("adds a deduped twin for each variant of a union table with a dedupe key", () => {
    const table = defineTable({
      name: "events",
      namespace: "analytics",
      schema: interactions.schema,
      timeField: "occurredAt",
      dedupe: { key: ["sessionId", "occurredAt"] },
    });
    const targets = readTargets([table], {
      format: 1,
      tables: { events: { namespace: "analytics", versions: [version("events__eeee0001", table.fields)] } },
    });
    expect([...targets.keys()]).toEqual([
      "events",
      "events_deduped",
      "page_view_events",
      "page_view_events_deduped",
      "click_events",
      "click_events_deduped",
      "file_download_events",
      "file_download_events_deduped",
    ]);
    expect(targets.get("click_events_deduped")?.variant?.value).toBe("click");
  });

  it("refuses a table whose deduped name another table already has", () => {
    const Clash = z.object({ at: z.date().describe("When.") }).describe("A clash.");
    const clash = defineTable({ name: "conversionsDeduped", namespace: "analytics", schema: Clash, timeField: "at" });
    expect(() =>
      readTargets([conversions, clash], {
        ...manifest,
        tables: {
          ...manifest.tables,
          conversionsDeduped: { namespace: "analytics", versions: [version("conversions_deduped__1", clash.fields)] },
        },
      }),
    ).toThrow(/Two tables are both named conversions_deduped/);
  });
});
