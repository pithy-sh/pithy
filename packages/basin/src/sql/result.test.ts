// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { emptySuccess, explainSuccess, querySuccess } from "../testing/probe";
import { QueryResultBody } from "./result";

describe("QueryResultBody", () => {
  it("takes the four keys Basin sends, with object descriptors", () => {
    const parsed = QueryResultBody.parse(querySuccess.result);
    expect(Object.keys(parsed).sort()).toEqual(["metrics", "request_id", "rows", "schema"]);
    expect(parsed.schema[1]?.descriptor).toEqual({
      type: { name: "timestamp", time_unit: "microsecond", time_zone: null },
      nullable: false,
    });
    expect(parsed.metrics.bytes_scanned).toBe(14243);
  });

  it("takes the bare-string descriptor EXPLAIN sends", () => {
    const parsed = QueryResultBody.parse(explainSuccess.result);
    expect(parsed.schema).toEqual([{ name: "plan", descriptor: "Utf8" }]);
  });

  it("takes an empty result that keeps its schema", () => {
    expect(QueryResultBody.parse(emptySuccess.result).rows).toEqual([]);
  });

  it("refuses a fifth key, so nothing Basin starts sending passes unread", () => {
    expect(QueryResultBody.safeParse({ ...querySuccess.result, cursor: "next" }).success).toBe(false);
  });

  it("refuses each missing key", () => {
    for (const key of ["request_id", "schema", "rows", "metrics"] as const) {
      const { [key]: _dropped, ...rest } = querySuccess.result;
      expect(QueryResultBody.safeParse(rest).success, key).toBe(false);
    }
  });

  it("refuses rows that are not objects, a descriptor of the wrong shape, and negative metrics", () => {
    expect(QueryResultBody.safeParse({ ...querySuccess.result, rows: [["A-0000"]] }).success).toBe(false);
    expect(QueryResultBody.safeParse({ ...querySuccess.result, schema: [{ name: "id", descriptor: 7 }] }).success).toBe(
      false,
    );
    expect(
      QueryResultBody.safeParse({
        ...querySuccess.result,
        metrics: { ...querySuccess.result.metrics, bytes_scanned: -1 },
      }).success,
    ).toBe(false);
  });
});
