// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { basinPlan } from "@pithy-sh/basin/src/emulator/explain";
import { explainSuccess } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { planEstimate } from "./estimate";

function codeOf(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : String(error);
  }
  throw new Error("expected a refusal");
}

describe("planEstimate", () => {
  test("reads bytes and rows_estimate off the scan node of the plan Basin really returns", () => {
    expect(planEstimate(explainSuccess.result.rows)).toEqual({ bytes: 5422, rowsEstimate: 300 });
  });

  test("sums every scan node, at any depth, as a union over two versions plans two scans", () => {
    const plan = {
      name: "UnionExec",
      children: [
        { name: "DataSourceExec", bytes: 1000, rows_estimate: 10 },
        { name: "ProjectionExec", input: { name: "DataSourceExec", bytes: 250, rows_estimate: 5 } },
      ],
    };
    expect(planEstimate([{ plan: JSON.stringify(plan) }])).toEqual({ bytes: 1250, rowsEstimate: 15 });
  });

  test("takes a plan already parsed", () => {
    expect(planEstimate([{ plan: { name: "DataSourceExec", bytes: 7, rows_estimate: 1 } }])).toEqual({
      bytes: 7,
      rowsEstimate: 1,
    });
  });

  test("refuses a plan it cannot read rather than calling it free", () => {
    expect(codeOf(() => planEstimate([{ plan: "not json" }]))).toBe("core/upstream_failed");
    expect(codeOf(() => planEstimate([{ plan: JSON.stringify({ name: "EmptyExec" }) }]))).toBe("core/upstream_failed");
    expect(codeOf(() => planEstimate([]))).toBe("core/upstream_failed");
  });

  test("refuses the local store's answer to a plan it could not read, rather than reading it as free", async () => {
    const unknown = await basinPlan([{ name: "TABLE_SCAN", extra_info: { Table: "memory.a.t" } }], async () => 8);
    expect(codeOf(() => planEstimate([{ plan: JSON.stringify(unknown) }]))).toBe("core/upstream_failed");
  });

  test("a node whose bytes is not a number is not a scan", () => {
    expect(codeOf(() => planEstimate([{ plan: { bytes: "5.4KB", rows_estimate: 300 } }]))).toBe("core/upstream_failed");
  });
});
