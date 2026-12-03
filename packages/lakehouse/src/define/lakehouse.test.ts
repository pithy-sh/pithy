// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { defineTable } from "@pithy-sh/basin/src/table/define";
import { dailyPageRollup, pageViews, pageViewsDaily, sessions } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { defineLakehouse, isLakehouseDefinition, kebabName, materializationOf, streamBindingName } from "./lakehouse";

const Event = z
  .object({
    kind: z.string().describe("What happened."),
    occurredAt: z.date().describe("When it happened."),
  })
  .describe("One event.");

const table = (name: string) => defineTable({ name, namespace: "events", schema: Event, timeField: "occurredAt" });

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : "not a PithyError";
  }
  return undefined;
}

describe("defineLakehouse", () => {
  test("keeps its name and tables, and is recognized as a lakehouse", () => {
    const events = table("events");
    const lakehouse = defineLakehouse({ name: "telemetry", tables: [events] });
    expect(lakehouse.name).toBe("telemetry");
    expect(lakehouse.tables).toEqual([events]);
    expect(isLakehouseDefinition(lakehouse)).toBe(true);
    expect(isLakehouseDefinition({ name: "telemetry", tables: [] })).toBe(false);
  });

  test("refuses a name that is not one camelCase word", () => {
    for (const name of ["Telemetry", "tele-metry", "tele_metry", "1st", ""]) {
      expect(
        codeOf(() => defineLakehouse({ name, tables: [] })),
        name,
      ).toBe("lakehouse/invalid_config");
    }
  });

  test("refuses two tables with one name", () => {
    expect(codeOf(() => defineLakehouse({ name: "telemetry", tables: [table("events"), table("events")] }))).toBe(
      "lakehouse/invalid_config",
    );
  });

  test("refuses a table named for a member of the surface", () => {
    expect(codeOf(() => defineLakehouse({ name: "telemetry", tables: [table("db")] }))).toBe(
      "lakehouse/invalid_config",
    );
    expect(codeOf(() => defineLakehouse({ name: "telemetry", tables: [table("execute")] }))).toBe(
      "lakehouse/invalid_config",
    );
    expect(codeOf(() => defineLakehouse({ name: "telemetry", tables: [table("compile")] }))).toBe(
      "lakehouse/invalid_config",
    );
  });
});

describe("defineLakehouse materializations", () => {
  test("declares none by default, and keeps each one it is given by its name", () => {
    expect(defineLakehouse({ name: "telemetry", tables: [table("events")] }).materializations).toEqual([]);
    const analytics = defineLakehouse({
      name: "analytics",
      tables: [pageViews, pageViewsDaily],
      materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
    });
    expect(analytics.materializations.map((one) => one.materialization.name)).toEqual(["dailyPageRollup"]);
    expect(materializationOf(analytics, "dailyPageRollup")?.into).toBe(pageViewsDaily);
    expect(materializationOf(analytics, "nothing")).toBeUndefined();
  });

  test("refuses a target that is not one of its tables, or not derived", () => {
    expect(
      codeOf(() =>
        defineLakehouse({
          name: "analytics",
          tables: [pageViews],
          materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
        }),
      ),
    ).toBe("lakehouse/invalid_config");
    expect(
      codeOf(() =>
        defineLakehouse({
          name: "analytics",
          tables: [pageViews, sessions],
          materializations: [{ materialization: dailyPageRollup, into: sessions }],
        }),
      ),
    ).toBe("lakehouse/invalid_config");
  });

  test("refuses a query reading a table the lakehouse does not hold", () => {
    expect(
      codeOf(() =>
        defineLakehouse({
          name: "analytics",
          tables: [pageViewsDaily],
          materializations: [{ materialization: dailyPageRollup, into: pageViewsDaily }],
        }),
      ),
    ).toBe("lakehouse/invalid_config");
  });

  test("refuses two materializations with one name", () => {
    expect(
      codeOf(() =>
        defineLakehouse({
          name: "analytics",
          tables: [pageViews, pageViewsDaily],
          materializations: [
            { materialization: dailyPageRollup, into: pageViewsDaily },
            { materialization: dailyPageRollup, into: pageViewsDaily },
          ],
        }),
      ),
    ).toBe("lakehouse/invalid_config");
  });
});

describe("kebabName", () => {
  test("kebabs a camelCase name", () => {
    expect(kebabName("productTelemetry")).toBe("product-telemetry");
    expect(kebabName("analytics")).toBe("analytics");
  });
});

describe("streamBindingName", () => {
  test("is LAKEHOUSE_<LAKEHOUSE>_<TABLE> in screaming snake case", () => {
    expect(streamBindingName("analytics", "pageViews")).toBe("LAKEHOUSE_ANALYTICS_PAGE_VIEWS");
    expect(streamBindingName("productTelemetry", "spans")).toBe("LAKEHOUSE_PRODUCT_TELEMETRY_SPANS");
  });
});
