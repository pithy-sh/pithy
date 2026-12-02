// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DuckDBInstance } from "@duckdb/node-api";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { basinRow, columnDescriptor, formatMicros, localRow } from "./values";

let instance: DuckDBInstance;

async function select(sql: string) {
  const connection = await instance.connect();
  try {
    const reader = await connection.runAndReadAll(sql);
    return { types: reader.columnTypes(), names: reader.columnNames(), row: reader.getRowObjects()[0] ?? {} };
  } finally {
    connection.closeSync();
  }
}

beforeAll(async () => {
  instance = await DuckDBInstance.create(":memory:", { autoinstall_known_extensions: "false" });
});

afterAll(() => {
  instance.closeSync();
});

describe("formatMicros", () => {
  it("writes microseconds as Basin does: six fraction digits and Z", () => {
    expect(formatMicros(1_796_083_200_123_456n)).toBe("2026-12-01T00:00:00.123456Z");
    expect(formatMicros(0n)).toBe("1970-01-01T00:00:00.000000Z");
  });

  it("rounds a time before 1970 down, not toward zero", () => {
    expect(formatMicros(-1n)).toBe("1969-12-31T23:59:59.999999Z");
  });
});

describe("basinRow", () => {
  it("returns each value in the JSON form Basin sends", async () => {
    const { row } = await select(`
      SELECT 'x' AS s, CAST(5 AS BIGINT) AS n, CAST(7 AS INTEGER) AS i, 1.5::DOUBLE AS f, TRUE AS b,
        TIMESTAMP '2026-12-01 00:00:00.123' AS ts, DATE '2026-12-01' AS d, from_base64('aGk=') AS bin,
        ['a', 'b'] AS l, {'a_b': 1, 't': TIMESTAMP '2026-12-01 00:00:00'} AS st, sum(5::BIGINT) AS h,
        1.25::DECIMAL(5, 2) AS dec, NULL AS nothing`);
    expect(basinRow(row)).toEqual({
      s: "x",
      n: 5,
      i: 7,
      f: 1.5,
      b: true,
      ts: "2026-12-01T00:00:00.123000Z",
      d: "2026-12-01",
      bin: "aGk=",
      l: ["a", "b"],
      st: { a_b: 1, t: "2026-12-01T00:00:00.000000Z" },
      h: 5,
      dec: 1.25,
      nothing: null,
    });
  });
});

describe("localRow", () => {
  it("returns a timestamp as a Date read in UTC, whatever the process time zone, and an int64 as a number", async () => {
    const { row } = await select(
      "SELECT TIMESTAMP '2026-12-01 10:00:00.123' AS ts, CAST(9 AS BIGINT) AS n, [TIMESTAMP '2026-12-01 00:00:00'] AS l, {'k': 1} AS st",
    );
    expect(localRow(row)).toEqual({
      ts: new Date("2026-12-01T10:00:00.123Z"),
      n: 9,
      l: [new Date("2026-12-01T00:00:00Z")],
      st: { k: 1 },
    });
  });
});

describe("columnDescriptor", () => {
  it("describes each column as Basin does, a timestamp with its unit", async () => {
    const { types } = await select(
      "SELECT 'x' AS s, CAST(1 AS BIGINT) AS n, CAST(1 AS INTEGER) AS i, 1.5::DOUBLE AS f, 1.5::FLOAT AS g, TRUE AS b, TIMESTAMP '2026-12-01 00:00:00' AS ts, [1] AS l, {'a': 1} AS st, from_base64('aGk=') AS bin, sum(1::BIGINT) AS h, DATE '2026-12-01' AS d",
    );
    expect(types.map(columnDescriptor)).toEqual([
      { type: { name: "string" }, nullable: true },
      { type: { name: "int64" }, nullable: true },
      { type: { name: "int32" }, nullable: true },
      { type: { name: "float64" }, nullable: true },
      { type: { name: "float32" }, nullable: true },
      { type: { name: "bool" }, nullable: true },
      { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: true },
      { type: { name: "list" }, nullable: true },
      { type: { name: "struct" }, nullable: true },
      { type: { name: "binary" }, nullable: true },
      { type: { name: "int64" }, nullable: true },
      { type: { name: "date32" }, nullable: true },
    ]);
  });
});
