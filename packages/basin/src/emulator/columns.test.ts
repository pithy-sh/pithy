// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import type { StreamField, StreamType } from "../pipelines/client";
import { createTableSql, duckdbType, quoteIdentifier, rowLiterals, sqlLiteral } from "./columns";

const struct: StreamType = {
  type: "struct",
  fields: [
    { name: "a_b", type: "string", required: true },
    { name: "seen_at", type: "timestamp", required: false },
  ],
};

describe("duckdbType", () => {
  it("maps every stream type to the DuckDB type that holds it", () => {
    expect(duckdbType({ type: "string" })).toBe("VARCHAR");
    expect(duckdbType({ type: "json" })).toBe("VARCHAR");
    expect(duckdbType({ type: "int32" })).toBe("INTEGER");
    expect(duckdbType({ type: "int64" })).toBe("BIGINT");
    expect(duckdbType({ type: "float32" })).toBe("FLOAT");
    expect(duckdbType({ type: "float64" })).toBe("DOUBLE");
    expect(duckdbType({ type: "bool" })).toBe("BOOLEAN");
    expect(duckdbType({ type: "timestamp" })).toBe("TIMESTAMP");
    expect(duckdbType({ type: "binary" })).toBe("BLOB");
    expect(duckdbType({ type: "list", items: { type: "int64" } })).toBe("BIGINT[]");
    expect(duckdbType(struct)).toBe('STRUCT("a_b" VARCHAR, "seen_at" TIMESTAMP)');
  });
});

describe("quoteIdentifier", () => {
  it("doubles an embedded quote", () => {
    expect(quoteIdentifier('we"ird')).toBe('"we""ird"');
  });
});

describe("createTableSql", () => {
  it("creates the namespace and the table, with the hidden __ingest_ts first and required columns NOT NULL", () => {
    const fields: StreamField[] = [
      { name: "page", type: "string", required: true },
      { name: "referrer", type: "string", required: false },
    ];
    expect(createTableSql("analytics", "page_views__abcd1234", fields)).toEqual([
      'CREATE SCHEMA IF NOT EXISTS "analytics"',
      'CREATE TABLE IF NOT EXISTS "analytics"."page_views__abcd1234" ("__ingest_ts" TIMESTAMP NOT NULL, "page" VARCHAR NOT NULL, "referrer" VARCHAR)',
    ]);
  });
});

describe("sqlLiteral", () => {
  it("quotes a string, doubling its quotes and leaving a backslash alone", () => {
    expect(sqlLiteral({ type: "string" }, "it's a\\b")).toBe("'it''s a\\b'");
  });

  it("writes a json value as its JSON text", () => {
    expect(sqlLiteral({ type: "json" }, { a: [1, "x'y"] })).toBe(`'{"a":[1,"x''y"]}'`);
  });

  it("writes integers, refusing a fraction and an int32 out of range", () => {
    expect(sqlLiteral({ type: "int64" }, 9_007_199_254_740_991)).toBe("9007199254740991");
    expect(sqlLiteral({ type: "int64" }, 12n)).toBe("12");
    expect(sqlLiteral({ type: "int64" }, -3)).toBe("(-3)");
    expect(sqlLiteral({ type: "int64" }, 1.5)).toBeUndefined();
    expect(sqlLiteral({ type: "int32" }, 2 ** 31)).toBeUndefined();
    expect(sqlLiteral({ type: "int32" }, "5")).toBeUndefined();
  });

  it("writes finite floats and refuses anything else", () => {
    expect(sqlLiteral({ type: "float64" }, 1.5)).toBe("1.5");
    expect(sqlLiteral({ type: "float64" }, 1e21)).toBe("1e+21");
    expect(sqlLiteral({ type: "float32" }, Number.NaN)).toBeUndefined();
  });

  it("writes TRUE and FALSE", () => {
    expect(sqlLiteral({ type: "bool" }, true)).toBe("TRUE");
    expect(sqlLiteral({ type: "bool" }, false)).toBe("FALSE");
    expect(sqlLiteral({ type: "bool" }, 1)).toBeUndefined();
  });

  it("writes a timestamp in UTC to the millisecond, from an ISO string or epoch ms", () => {
    expect(sqlLiteral({ type: "timestamp" }, "2026-12-01T10:20:30.123Z")).toBe("TIMESTAMP '2026-12-01 10:20:30.123'");
    expect(sqlLiteral({ type: "timestamp" }, "2026-12-01T12:20:30.123+02:00")).toBe(
      "TIMESTAMP '2026-12-01 10:20:30.123'",
    );
    expect(sqlLiteral({ type: "timestamp" }, 0)).toBe("TIMESTAMP '1970-01-01 00:00:00.000'");
    expect(sqlLiteral({ type: "timestamp" }, "not a date")).toBeUndefined();
  });

  it("writes binary from base64, refusing what is not base64", () => {
    expect(sqlLiteral({ type: "binary" }, "aGk=")).toBe("from_base64('aGk=')");
    expect(sqlLiteral({ type: "binary" }, "no'pe")).toBeUndefined();
  });

  it("writes a typed list, empty too, and refuses a null element", () => {
    const list: StreamType = { type: "list", items: { type: "string" } };
    expect(sqlLiteral(list, ["a", "b"])).toBe("CAST(['a', 'b'] AS VARCHAR[])");
    expect(sqlLiteral(list, [])).toBe("CAST([] AS VARCHAR[])");
    expect(sqlLiteral(list, ["a", null])).toBeUndefined();
    expect(sqlLiteral(list, "a")).toBeUndefined();
  });

  it("writes a typed struct by its snake_case keys, refusing a missing required field", () => {
    expect(sqlLiteral(struct, { a_b: "x", seen_at: "2026-12-01T00:00:00.000Z" })).toBe(
      `CAST({'a_b': 'x', 'seen_at': TIMESTAMP '2026-12-01 00:00:00.000'} AS ${duckdbType(struct)})`,
    );
    expect(sqlLiteral(struct, { a_b: "x" })).toBe(`CAST({'a_b': 'x', 'seen_at': NULL} AS ${duckdbType(struct)})`);
    expect(sqlLiteral(struct, { seen_at: null })).toBeUndefined();
    expect(sqlLiteral(struct, ["x"])).toBeUndefined();
  });

  it("writes NULL for a missing value", () => {
    expect(sqlLiteral({ type: "string" }, null)).toBe("NULL");
    expect(sqlLiteral({ type: "string" }, undefined)).toBe("NULL");
  });
});

describe("rowLiterals", () => {
  const fields: StreamField[] = [
    { name: "page", type: "string", required: true },
    { name: "views", type: "int64", required: false },
  ];

  it("writes one literal per field, in field order", () => {
    expect(rowLiterals(fields, { views: 3, page: "/" })).toEqual(["'/'", "3"]);
    expect(rowLiterals(fields, { page: "/" })).toEqual(["'/'", "NULL"]);
  });

  it("refuses a row the stream schema would drop: a required field missing, or a value of the wrong type", () => {
    expect(rowLiterals(fields, { views: 3 })).toBeUndefined();
    expect(rowLiterals(fields, { page: 7 })).toBeUndefined();
    expect(rowLiterals(fields, "row")).toBeUndefined();
    expect(rowLiterals(fields, null)).toBeUndefined();
  });
});
