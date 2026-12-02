// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import type { StreamType } from "../pipelines/client";
import { decodeValue, encodeValue, mapField, sqlTypeOf, streamFields } from "./fields";

/** Every supported Zod field, its stream type, a value, and that value as Basin SQL hands it back. */
const CASES: [string, z.ZodType, StreamType, unknown, unknown][] = [
  ["string", z.string(), { type: "string" }, "it's", "it's"],
  ["enum", z.enum(["a", "b"]), { type: "string" }, "b", "b"],
  ["string literal", z.literal("click"), { type: "string" }, "click", "click"],
  ["int32", z.int32(), { type: "int32" }, -7, -7],
  ["int", z.int(), { type: "int64" }, 9007199254740991, 9007199254740991],
  ["number().int()", z.number().int(), { type: "int64" }, 42, 42],
  ["float32", z.float32(), { type: "float32" }, 1.5, 1.5],
  ["number", z.number(), { type: "float64" }, 0.1, 0.1],
  ["float64", z.float64(), { type: "float64" }, -2.25, -2.25],
  ["boolean", z.boolean(), { type: "bool" }, true, true],
  ["date", z.date(), { type: "timestamp" }, new Date("2026-12-02T00:36:19.123Z"), "2026-12-02T00:36:19.123000Z"],
  ["json", z.json(), { type: "json" }, { a: [1, "x"] }, '{"a":[1,"x"]}'],
  ["record", z.record(z.string(), z.number()), { type: "json" }, { a: 1 }, { a: 1 }],
  ["array", z.array(z.string()), { type: "list", items: { type: "string" } }, ["a", "b"], ["a", "b"]],
  [
    "array of dates",
    z.array(z.date()),
    { type: "list", items: { type: "timestamp" } },
    [new Date("2026-01-01T00:00:00.000Z")],
    ["2026-01-01T00:00:00.000000Z"],
  ],
  [
    "object",
    z.object({ utmSource: z.string().nullable(), seenAt: z.date() }),
    {
      type: "struct",
      fields: [
        { name: "seen_at", type: "timestamp", required: true },
        { name: "utm_source", type: "string", required: false },
      ],
    },
    { utmSource: null, seenAt: new Date("2026-01-01T00:00:00.000Z") },
    { utm_source: null, seen_at: "2026-01-01T00:00:00.000000Z" },
  ],
];

describe("mapField", () => {
  for (const [label, schema, type, value, returned] of CASES) {
    it(`maps ${label} to ${type.type} and round-trips a value`, () => {
      expect(mapField(schema, "t.f")).toEqual({ type, nullable: false });
      expect(mapField(schema.nullable(), "t.f")).toEqual({ type, nullable: true });
      const sent = JSON.parse(JSON.stringify(encodeValue(type, value)));
      expect(schema.safeParse(value).success).toBe(true);
      expect(decodeValue(type, returned)).toEqual(value);
      expect(decodeValue(type, sent)).toEqual(value);
    });
  }

  it("keeps a described field's type", () => {
    expect(mapField(z.string().describe("Where the visitor came from."), "t.f").type).toEqual({ type: "string" });
  });

  it("refuses .optional() and .nullish(), naming the field", () => {
    expect(() => mapField(z.string().optional(), "pageViews.referrer")).toThrow(/pageViews\.referrer is optional/);
    expect(() => mapField(z.string().nullish(), "pageViews.referrer")).toThrow(/pageViews\.referrer is nullish/);
    expect(() => mapField(z.string().optional().nullable(), "pageViews.referrer")).toThrow(
      /pageViews\.referrer is nullish/,
    );
  });

  it("refuses a default, a bigint, a union and a nullable list element", () => {
    for (const schema of [
      z.string().default("x"),
      z.bigint(),
      z.union([z.string(), z.number()]),
      z.array(z.string().nullable()),
    ]) {
      expect(() => mapField(schema, "t.f")).toThrow(BasinError);
    }
  });

  it("refuses an optional field inside a struct, naming its path", () => {
    expect(() => mapField(z.object({ inner: z.number().optional() }), "t.meta")).toThrow(/t\.meta\.inner is optional/);
  });
});

describe("streamFields", () => {
  it("maps an object to snake_case fields sorted by name, required unless nullable", () => {
    expect(
      streamFields(z.object({ tenantId: z.string(), occurredAt: z.date(), score: z.int().nullable() }), "t"),
    ).toEqual([
      { name: "occurred_at", type: "timestamp", required: true },
      { name: "score", type: "int64", required: false },
      { name: "tenant_id", type: "string", required: true },
    ]);
  });
});

describe("sqlTypeOf", () => {
  it("names the SQL type an absent column casts NULL to", () => {
    expect(sqlTypeOf({ type: "string" })).toBe("STRING");
    expect(sqlTypeOf({ type: "int64" })).toBe("BIGINT");
    expect(sqlTypeOf({ type: "timestamp" })).toBe("TIMESTAMP");
    expect(sqlTypeOf({ type: "bool" })).toBe("BOOLEAN");
    expect(sqlTypeOf({ type: "list", items: { type: "string" } })).toBeUndefined();
  });
});
