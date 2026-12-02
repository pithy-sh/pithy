// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import {
  DEFAULT_CLOCK_SKEW,
  DEFAULT_MAX_LATENESS,
  defineTable,
  HOUR,
  MINUTE,
  type RowOf,
  type VariantTables,
} from "./define";

const PageView = z
  .object({
    tenantId: z.string().describe("The site."),
    sessionId: z.string().describe("The visit."),
    page: z.string().describe("The path."),
    referrerHost: z.string().nullable().describe("Where the visit came from."),
    occurredAt: z.date().describe("When the page was viewed."),
  })
  .describe("One page view.");

const Base = { sessionId: z.string(), tenantId: z.string(), occurredAt: z.date() };
const Event = z.discriminatedUnion("eventType", [
  z.object({ ...Base, eventType: z.literal("pageView"), page: z.string(), pageType: z.string() }),
  z.object({ ...Base, eventType: z.literal("click"), element: z.string(), page: z.string() }),
  z.object({ ...Base, eventType: z.literal("file_download"), file: z.string(), bytes: z.int() }),
]);

describe("defineTable", () => {
  it("maps an object to its stream schema, with the defaults for lateness and skew", () => {
    const table = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
      tenantField: "tenantId",
    });
    expect(table.tableName).toBe("page_views");
    expect(table.fields.map((field) => [field.name, field.type, field.required])).toEqual([
      ["occurred_at", "timestamp", true],
      ["page", "string", true],
      ["referrer_host", "string", false],
      ["session_id", "string", true],
      ["tenant_id", "string", true],
    ]);
    expect(table.maxLateness).toBe(DEFAULT_MAX_LATENESS);
    expect(table.clockSkew).toBe(DEFAULT_CLOCK_SKEW);
    expect(DEFAULT_MAX_LATENESS).toBe(HOUR);
    expect(DEFAULT_CLOCK_SKEW).toBe(5 * MINUTE);
    expect(table.timeColumn).toBe("occurred_at");
    expect(table.tenantColumn).toBe("tenant_id");
    expectTypeOf<RowOf<typeof PageView>>().toEqualTypeOf<
      {
        tenantId: string;
        sessionId: string;
        page: string;
        referrerHost: string | null;
        occurredAt: Date;
      } & { ingestTs: Date }
    >();
  });

  it("takes a table's own lateness and skew", () => {
    const table = defineTable({
      name: "pageViews",
      namespace: "analytics",
      schema: PageView,
      timeField: "occurredAt",
      maxLateness: 6 * HOUR,
      clockSkew: MINUTE,
    });
    expect([table.maxLateness, table.clockSkew]).toEqual([6 * HOUR, MINUTE]);
  });

  it("makes a three-variant union one physical table, each field nullable outside its variant", () => {
    const table = defineTable({ name: "events", namespace: "analytics", schema: Event, timeField: "occurredAt" });
    expect(table.fields.map((field) => [field.name, field.required])).toEqual([
      ["bytes", false],
      ["element", false],
      ["event_type", true],
      ["file", false],
      ["occurred_at", true],
      ["page", false],
      ["page_type", false],
      ["session_id", true],
      ["tenant_id", true],
    ]);
    expect(table.discriminator?.column).toBe("event_type");
    expect(table.discriminator?.variants.map((variant) => [variant.value, variant.name, variant.tableName])).toEqual([
      ["pageView", "pageViewEvents", "page_view_events"],
      ["click", "clickEvents", "click_events"],
      ["file_download", "fileDownloadEvents", "file_download_events"],
    ]);
    expect(table.discriminator?.variants[1]?.columns).toEqual([
      "element",
      "event_type",
      "occurred_at",
      "page",
      "session_id",
      "tenant_id",
    ]);
    type Variants = VariantTables<"events", typeof Event>;
    expectTypeOf<keyof Variants>().toEqualTypeOf<"pageViewEvents" | "clickEvents" | "fileDownloadEvents">();
    expectTypeOf<Variants["clickEvents"]["element"]>().toEqualTypeOf<string>();
    expectTypeOf<RowOf<typeof Event>["element"]>().toEqualTypeOf<string | null>();
    expectTypeOf<RowOf<typeof Event>["page"]>().toEqualTypeOf<string | null>();
    expectTypeOf<RowOf<typeof Event>["sessionId"]>().toEqualTypeOf<string>();
  });

  it("refuses a union whose variants give one column two types", () => {
    const clash = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("a"), at: z.date(), n: z.string() }),
      z.object({ kind: z.literal("b"), at: z.date(), n: z.int() }),
    ]);
    expect(() => defineTable({ name: "clash", namespace: "app", schema: clash, timeField: "at" })).toThrow(
      /different type/,
    );
  });

  it("refuses an optional field, naming it", () => {
    const bad = z.object({ at: z.date(), referrer: z.string().optional() });
    expect(() => defineTable({ name: "visits", namespace: "app", schema: bad, timeField: "at" })).toThrow(
      /visits\.referrer is optional/,
    );
  });

  it("refuses a time field that is not a non-nullable date", () => {
    const bad = z.object({ at: z.date().nullable(), n: z.string() });
    expect(() => defineTable({ name: "visits", namespace: "app", schema: bad, timeField: "at" })).toThrow(
      /non-nullable z\.date/,
    );
    expect(() => defineTable({ name: "visits", namespace: "app", schema: bad, timeField: "n" })).toThrow(BasinError);
  });

  it("refuses maintenance Basin will not take", () => {
    expect(() =>
      defineTable({
        name: "pageViews",
        namespace: "analytics",
        schema: PageView,
        timeField: "occurredAt",
        maintenance: { compaction: { targetSizeMb: 32 } },
      }),
    ).toThrow(/64 to 512/);
  });

  it("refuses a namespace or a name Basin cannot carry", () => {
    expect(() =>
      defineTable({ name: "pageViews", namespace: "Analytics", schema: PageView, timeField: "occurredAt" }),
    ).toThrow(BasinError);
    expect(() =>
      defineTable({ name: "page_views", namespace: "analytics", schema: PageView, timeField: "occurredAt" }),
    ).toThrow(BasinError);
  });
});
