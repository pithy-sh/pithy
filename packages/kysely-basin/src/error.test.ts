// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BASIN_SQL_ERROR_CODES, BasinSqlError, toBasinSqlError } from "./error";

/** Basin's failure bodies, as a live probe received them. */
const failures = {
  "40003": {
    result: null,
    success: false,
    errors: [{ code: 40003, message: "invalid SQL: expected a single SQL statement, got 2 instead" }],
    messages: ["[40003] invalid SQL: expected a single SQL statement, got 2 instead"],
  },
  "40004": {
    result: null,
    success: false,
    errors: [{ code: 40004, message: "invalid query: FETCH clause is not supported yet" }],
    messages: ["[40004] invalid query: FETCH clause is not supported yet"],
  },
  "40010": {
    result: null,
    success: false,
    errors: [{ code: 40010, message: 'iceberg table not found "information_schema.tables"' }],
    messages: ['[40010] iceberg table not found "information_schema.tables"'],
  },
} as const;

describe("BASIN_SQL_ERROR_CODES", () => {
  it("names each code by what it means live, which is the reverse of Basin's docs for 40003 and 40004", () => {
    expect(BASIN_SQL_ERROR_CODES).toEqual({
      featureGuard: "40003",
      parserOrPlanner: "40004",
      tableNotFound: "40010",
      namespaceNotFound: "40014",
      edge: "80001",
    });
  });
});

describe("BasinSqlError", () => {
  it("is a real Error with its own name", () => {
    const error = new BasinSqlError("nope", { code: "40004" });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("BasinSqlError");
    expect(error.code).toBe("40004");
    expect(error.message).toBe("nope");
  });

  it("carries the construct a guard refused, and the table and gaps a predicate guard found", () => {
    const syntax = new BasinSqlError("refused", { construct: "UNNEST" });
    expect(syntax.construct).toBe("UNNEST");
    const predicate = new BasinSqlError("refused", { table: "page_views", missing: ["tenant"] });
    expect(predicate.table).toBe("page_views");
    expect(predicate.missing).toEqual(["tenant"]);
  });
});

describe("toBasinSqlError", () => {
  const sql = "select 1";

  it("passes a BasinSqlError through untouched", () => {
    const original = new BasinSqlError("x", { code: "80001" });
    expect(toBasinSqlError(original, sql)).toBe(original);
  });

  it.each([
    ["a numeric code property", Object.assign(new Error("bad"), { code: 40003 }), "40003"],
    ["a string code property", Object.assign(new Error("bad"), { code: "40004" }), "40004"],
    ["a Cloudflare errors array", { errors: [{ code: 80001, message: "edge failure" }] }, "80001"],
    ["an errors array under a body", { status: 400, body: { errors: [{ code: 40004, message: "x" }] } }, "40004"],
    ["a cause chain", new Error("outer", { cause: { errors: [{ code: 40003 }] } }), "40003"],
  ])("reads Basin's code from %s", (_label, thrown, code) => {
    const error = toBasinSqlError(thrown, sql);
    expect(error).toBeInstanceOf(BasinSqlError);
    expect(error.code).toBe(code);
    expect(error.sql).toBe(sql);
    expect(error.cause).toBe(thrown);
  });

  it.each(Object.entries(failures))("reads %s from errors[0].code of Basin's failure body", (code, body) => {
    const error = toBasinSqlError(body, sql);
    expect(error.code).toBe(code);
    expect(error.message).toBe(`Basin SQL failed with ${code}: ${body.errors[0].message}`);
  });

  it.each(Object.entries(failures))("reads %s from a failure body a client threw beside its status", (code, body) => {
    expect(toBasinSqlError({ status: code === "40010" ? 404 : 400, body }, sql).code).toBe(code);
  });

  it("leaves code unset when the failure carries none", () => {
    const error = toBasinSqlError(new Error("socket hang up"), sql);
    expect(error.code).toBeUndefined();
    expect(error.message).toContain("socket hang up");
  });

  it("does not mistake an unrelated code for Basin's", () => {
    expect(toBasinSqlError(Object.assign(new Error("x"), { code: "ECONNRESET" }), sql).code).toBeUndefined();
  });

  it("uses the message Basin sent when there is one", () => {
    const error = toBasinSqlError({ errors: [{ code: 40004, message: "unknown column foo" }] }, sql);
    expect(error.message).toContain("unknown column foo");
    expect(error.message).toContain("40004");
  });

  it("says something useful for a thrown non-object", () => {
    expect(toBasinSqlError("boom", sql).message).toContain("boom");
  });
});
