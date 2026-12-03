// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import type { StreamField } from "../pipelines/client";
import { stableLiterals } from "./stable";

const FIELDS: StreamField[] = [
  { name: "b", type: "bool", required: false },
  { name: "f", type: "float64", required: false },
  { name: "i32", type: "int32", required: false },
  { name: "id", type: "string", required: true },
  { name: "j", type: "json", required: false },
  { name: "nums", type: "list", items: { type: "int64" }, required: false },
  {
    name: "st",
    type: "struct",
    required: false,
    fields: [
      { name: "a", type: "string", required: false },
      { name: "n", type: "int64", required: false },
    ],
  },
  { name: "ts", type: "timestamp", required: true },
];
const TS = "2026-12-02T10:00:00.000Z";

describe("stableLiterals", () => {
  it("reads every column from { value }, with the marker column last", () => {
    expect(
      stableLiterals(FIELDS, undefined, {
        value: { b: true, f: 1.5, i32: 7, id: "x", j: { k: [1] }, nums: [1, 2], st: { a: "s", n: 3 }, ts: TS },
      }),
    ).toEqual([
      "TRUE",
      "1.5",
      "7",
      "'x'",
      `'{"k":[1]}'`,
      "CAST([1, 2] AS BIGINT[])",
      `CAST({'a': 's', 'n': 3} AS STRUCT("a" VARCHAR, "n" BIGINT))`,
      "TIMESTAMP '2026-12-02 10:00:00.000'",
      "NULL",
    ]);
  });

  it("drops a bare row, a row whose value is not an object, and a row missing a required column", () => {
    expect(stableLiterals(FIELDS, undefined, { id: "x", ts: TS })).toBeUndefined();
    expect(stableLiterals(FIELDS, undefined, { value: 42 })).toBeUndefined();
    expect(stableLiterals(FIELDS, undefined, { value: { ts: TS } })).toBeUndefined();
    expect(stableLiterals(FIELDS, undefined, { value: { id: "x", ts: "not a time" } })).toBeUndefined();
  });

  it("turns a bad value into NULL as TRY_CAST does, keeping the row", () => {
    const literals = stableLiterals(FIELDS, undefined, {
      value: { id: "x", ts: TS, b: "maybe", f: "x", i32: 3_000_000_000, nums: [1, "x"], st: "nope" },
    });
    expect(literals?.slice(0, 3)).toEqual(["NULL", "NULL", "NULL"]);
    expect(literals?.[5]).toBe("CAST([1, NULL] AS BIGINT[])");
    expect(literals?.[6]).toBe(`CAST({'a': NULL, 'n': NULL} AS STRUCT("a" VARCHAR, "n" BIGINT))`);
  });

  it("reads a missing json as the text null, and a missing list or struct as NULL", () => {
    const literals = stableLiterals(FIELDS, undefined, { value: { id: "x", ts: TS } });
    expect([literals?.[4], literals?.[5], literals?.[6]]).toEqual(["'null'", "NULL", "NULL"]);
  });

  it("keeps a marker row on its reserved field alone", () => {
    const literals = stableLiterals(FIELDS, undefined, { value: { __basin_marker: "m-1" } });
    expect(literals?.at(-1)).toBe("'m-1'");
    expect(literals?.[3]).toBe("NULL");
  });

  it("guards a union's discriminator always and a variant's required column only in that variant", () => {
    const fields: StreamField[] = [
      { name: "el", type: "string", required: false },
      { name: "kind", type: "string", required: false },
      { name: "ts", type: "timestamp", required: true },
    ];
    const variants = { column: "kind", required: { click: ["el", "kind", "ts"], view: ["kind", "ts"] } };
    expect(stableLiterals(fields, variants, { value: { kind: "view", ts: TS } })).toBeDefined();
    expect(stableLiterals(fields, variants, { value: { kind: "click", ts: TS } })).toBeUndefined();
    expect(stableLiterals(fields, variants, { value: { kind: "click", el: "#a", ts: TS } })).toBeDefined();
    expect(stableLiterals(fields, variants, { value: { ts: TS } })).toBeUndefined();
  });
});
