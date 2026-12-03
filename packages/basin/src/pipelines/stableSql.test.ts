// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import type { StreamField } from "./client";
import { stablePipelineSql, stableTypeProblem } from "./stableSql";

const sql = (fields: StreamField[], variants?: Parameters<typeof stablePipelineSql>[0]["variants"]) =>
  stablePipelineSql({ stream: "s_stream", sink: "s_sink", fields, variants });

describe("stablePipelineSql", () => {
  it("reads a string with ->>, every other scalar with TRY_CAST, and json with ->", () => {
    expect(
      sql([
        { name: "b", type: "bool", required: false },
        { name: "f32", type: "float32", required: false },
        { name: "f64", type: "float64", required: false },
        { name: "i32", type: "int32", required: false },
        { name: "i64", type: "int64", required: false },
        { name: "j", type: "json", required: false },
        { name: "s", type: "string", required: false },
        { name: "ts", type: "timestamp", required: true },
      ]),
    ).toBe(
      "INSERT INTO s_sink SELECT TRY_CAST(value->>'b' AS BOOLEAN) AS b, TRY_CAST(value->>'f32' AS FLOAT) AS f32, " +
        "TRY_CAST(value->>'f64' AS DOUBLE) AS f64, TRY_CAST(value->>'i32' AS INT) AS i32, " +
        "TRY_CAST(value->>'i64' AS BIGINT) AS i64, value->'j' AS j, value->>'s' AS s, " +
        "TRY_CAST(value->>'ts' AS TIMESTAMP) AS ts, value->>'__basin_marker' AS __basin_marker, " +
        "CAST(NULL AS BOOLEAN) AS __basin_backfill FROM s_stream " +
        "WHERE value->>'__basin_marker' IS NOT NULL OR (TRY_CAST(value->>'ts' AS TIMESTAMP) IS NOT NULL)",
    );
  });

  it("guards every required column, and a json, list or struct on its key", () => {
    const out = sql([
      { name: "j", type: "json", required: true },
      { name: "n", type: "list", items: { type: "int64" }, required: true },
      { name: "s", type: "string", required: true },
    ]);
    expect(out).toContain(
      "WHERE value->>'__basin_marker' IS NOT NULL OR (value->>'j' IS NOT NULL AND value->>'n' IS NOT NULL AND value->>'s' IS NOT NULL)",
    );
  });

  it("reads a list with extract_json cast to its element type, NULL when the key is", () => {
    expect(sql([{ name: "nums", type: "list", items: { type: "float64" }, required: false }])).toContain(
      "CASE WHEN value->>'nums' IS NULL THEN NULL ELSE TRY_CAST(extract_json(value, '$.nums[*]') AS DOUBLE[]) END AS nums",
    );
  });

  it("reads a struct with named_struct, recursing through nested structs and lists", () => {
    const out = sql([
      {
        name: "st",
        type: "struct",
        required: false,
        fields: [
          { name: "a", type: "string", required: true },
          { name: "inner", type: "struct", required: false, fields: [{ name: "x", type: "float64", required: false }] },
          { name: "ns", type: "list", items: { type: "int64" }, required: false },
        ],
      },
    ]);
    expect(out).toContain(
      "CASE WHEN value->>'st' IS NULL THEN NULL ELSE named_struct('a', value->'st'->>'a', " +
        "'inner', CASE WHEN value->'st'->>'inner' IS NULL THEN NULL ELSE named_struct('x', TRY_CAST(value->'st'->'inner'->>'x' AS DOUBLE)) END, " +
        "'ns', CASE WHEN value->'st'->>'ns' IS NULL THEN NULL ELSE TRY_CAST(extract_json(value, '$.st.ns[*]') AS BIGINT[]) END) END AS st",
    );
  });

  it("guards the discriminator always and a variant's required column only for its own variant", () => {
    const out = sql(
      [
        { name: "element", type: "string", required: false },
        { name: "event_type", type: "string", required: true },
        { name: "file", type: "string", required: false },
        { name: "occurred_at", type: "timestamp", required: true },
      ],
      { column: "event_type", required: { click: ["element", "event_type"], file: ["file"], view: [] } },
    );
    expect(out).toContain(
      "WHERE value->>'__basin_marker' IS NOT NULL OR (value->>'event_type' IS NOT NULL AND TRY_CAST(value->>'occurred_at' AS TIMESTAMP) IS NOT NULL " +
        "AND (value->>'event_type' <> 'click' OR value->>'element' IS NOT NULL) AND (value->>'event_type' <> 'file' OR value->>'file' IS NOT NULL))",
    );
  });

  it("escapes a discriminator value holding a quote", () => {
    const out = sql(
      [
        { name: "a", type: "string", required: false },
        { name: "k", type: "string", required: true },
      ],
      { column: "k", required: { "it's": ["a"] } },
    );
    expect(out).toContain("value->>'k' <> 'it''s'");
  });

  it("refuses a type the probe did not prove, naming it and the opt-out", () => {
    expect(() => sql([{ name: "tags", type: "list", items: { type: "string" }, required: false }])).toThrow(
      'tags is a list of string, which a stable stream cannot carry. Declare the table with stream: "fixed".',
    );
    expect(() => sql([{ name: "raw", type: "binary", required: false }])).toThrow(BasinError);
  });
});

describe("stableTypeProblem", () => {
  it.each([
    [{ type: "string" }],
    [{ type: "json" }],
    [{ type: "timestamp" }],
    [{ type: "list", items: { type: "bool" } }],
    [{ type: "list", items: { type: "int32" } }],
    [{ type: "struct", fields: [{ name: "a", type: "list", items: { type: "float32" }, required: true }] }],
  ] as const)("carries %j", (type) => {
    expect(stableTypeProblem(type)).toBeUndefined();
  });

  it.each([
    [{ type: "list", items: { type: "string" } }, "a list of string"],
    [{ type: "list", items: { type: "timestamp" } }, "a list of timestamp"],
    [{ type: "list", items: { type: "json" } }, "a list of json"],
    [{ type: "list", items: { type: "list", items: { type: "int64" } } }, "a list of list of int64"],
    [{ type: "list", items: { type: "struct", fields: [] } }, "a list of struct"],
    [{ type: "binary" }, "binary"],
    [
      { type: "struct", fields: [{ name: "tags", type: "list", items: { type: "string" }, required: true }] },
      "a list of string (at tags)",
    ],
  ] as const)("refuses %j", (type, problem) => {
    expect(stableTypeProblem(type)).toBe(problem);
  });
});
