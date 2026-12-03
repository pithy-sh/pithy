// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineTable } from "../table/define";
import { derivedTableSpec } from "./schema";

const Row = z
  .object({
    tenantId: z.string().describe("The site."),
    day: z.date().describe("The day."),
    views: z.int().describe("Views."),
    share: z.number().nullable().describe("Share of the day."),
    small: z.int32().describe("A small count."),
    flag: z.boolean().describe("A flag."),
    tags: z.array(z.string()).nullable().describe("Tags."),
    meta: z.record(z.string(), z.string()).describe("Free-form metadata."),
    where: z.object({ city: z.string().nullable().describe("The city.") }).describe("Where."),
  })
  .describe("One rolled-up row.");

const table = defineTable({
  name: "rollup",
  namespace: "analytics",
  schema: Row,
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

describe("derivedTableSpec", () => {
  it("lays the table out as a sink would, with the hidden ingest column first", () => {
    const spec = derivedTableSpec(table);
    expect(spec.schema.fields.map((field) => [field.id, field.name, field.required, field.type])).toEqual([
      [1, "__ingest_ts", true, "timestamp"],
      [2, "day", true, "timestamp"],
      [3, "flag", true, "boolean"],
      [4, "meta", true, "string"],
      [5, "share", false, "double"],
      [6, "small", true, "int"],
      [7, "tags", false, { type: "list", "element-id": 8, element: "string", "element-required": true }],
      [9, "tenant_id", true, "string"],
      [10, "views", true, "long"],
      [11, "where", true, { type: "struct", fields: [{ id: 12, name: "city", required: false, type: "string" }] }],
    ]);
  });

  it("partitions by the day of the time column, never by ingest day", () => {
    expect(derivedTableSpec(table)["partition-spec"]).toEqual({
      "spec-id": 0,
      fields: [{ "source-id": 2, "field-id": 1000, name: "day_day", transform: "day" }],
    });
    expect(derivedTableSpec(table).properties["format-version"]).toBe("2");
  });

  it("refuses a table a sink writes", () => {
    const stream = defineTable({
      name: "rollup",
      namespace: "analytics",
      schema: Row,
      timeField: "day",
      stream: "fixed",
    });
    expect(() => derivedTableSpec(stream)).toThrow(/rollup is not derived/);
  });
});
