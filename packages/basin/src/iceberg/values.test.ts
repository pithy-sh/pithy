// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { icebergRecord, icebergValue } from "./values";

const schema = {
  "schema-id": 0,
  fields: [
    { id: 1, name: "__ingest_ts", required: true, type: "timestamp" },
    { id: 2, name: "day", required: true, type: "timestamp" },
    { id: 3, name: "views", required: true, type: "long" },
    { id: 4, name: "rank", required: false, type: "int" },
    { id: 5, name: "meta", required: false, type: "string" },
    {
      id: 6,
      name: "tags",
      required: false,
      type: { type: "list", "element-id": 9, element: "long", "element-required": true },
    },
    {
      id: 7,
      name: "where",
      required: false,
      type: { type: "struct", fields: [{ id: 10, name: "city_name", required: false, type: "string" }] },
    },
    { id: 8, name: "blob", required: false, type: "binary" },
  ],
} as never;

describe("icebergRecord", () => {
  it("turns the JSON a stream takes into what icebird writes, setting the ingest time", () => {
    const written = new Date("2026-12-02T03:00:00Z");
    const record = icebergRecord(
      schema,
      {
        day: "2026-11-01T00:00:00.000Z",
        views: 12,
        rank: 3,
        meta: { source: "cron" },
        tags: [1, 2],
        where: { city_name: "Oslo" },
        blob: btoa("hi"),
      },
      written,
    );
    expect(record).toEqual({
      __ingest_ts: written,
      day: new Date("2026-11-01T00:00:00.000Z"),
      views: 12n,
      rank: 3,
      meta: '{"source":"cron"}',
      tags: [1n, 2n],
      where: { city_name: "Oslo" },
      blob: new TextEncoder().encode("hi"),
    });
  });

  it("writes null for a column the row leaves out", () => {
    const record = icebergRecord(schema, { day: new Date(0), views: 1n }, new Date(0));
    expect(record.rank).toBeNull();
    expect(record.where).toBeNull();
  });
});

describe("icebergValue", () => {
  it("refuses a value its type cannot hold, naming where", () => {
    expect(() => icebergValue("long", 1.5, "views")).toThrow(/views holds 1.5/);
    expect(() => icebergValue("timestamp", "not a time", "day")).toThrow(/day holds "not a time"/);
    expect(() => icebergValue({ type: "list", element: "long" }, "x", "tags")).toThrow(/an Iceberg list/);
    expect(() => icebergValue({ type: "struct", fields: [] }, [], "where")).toThrow(/an Iceberg struct/);
    expect(() => icebergValue("int", "3", "rank")).toThrow(/an Iceberg int/);
    expect(() => icebergValue("binary", 3, "blob")).toThrow(/an Iceberg binary/);
  });

  it("keeps a string, a double and a boolean as they are, and narrows a bigint for an int", () => {
    expect(icebergValue("string", "x", "s")).toBe("x");
    expect(icebergValue("double", 1.5, "d")).toBe(1.5);
    expect(icebergValue("boolean", true, "b")).toBe(true);
    expect(icebergValue("int", 4n, "i")).toBe(4);
  });
});
