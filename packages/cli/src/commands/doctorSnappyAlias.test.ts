// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { doctorFailures } from "../doctor/failures";
import type { SnappyAliasCheck } from "../lakehouse/snappyAlias";
import { doctorHarness } from "../test-utils/doctorHarness";
import { buildDoctorReport, doctorExitCode, renderDoctorJson, renderDoctorText } from "./doctor";

/**
 * The `Scheduled lakehouse runs:` block, as `pithy doctor` prints it. What the check establishes is
 * `lakehouse/snappyAlias.test.ts`'s; this is what the report does with it.
 */

const harness = doctorHarness();

const missing: SnappyAliasCheck = { state: "missing", missing: [{ worker: "api", dir: "apps/api" }] };

describe("the Scheduled lakehouse runs: block", () => {
  test("names the Worker and the fix, fails the exit, and reports the check in --json", async () => {
    const report = await buildDoctorReport(harness.healthyOptions({ checkSnappyAliases: async () => missing }));
    const text = renderDoctorText(report, "/home/u");

    expect(text).toContain("Scheduled lakehouse runs:");
    expect(text).toContain("Alias: installed (`p.` → `pithy`)");
    expect(text).toContain("api composes a lakehouse with schedules: true and does not alias hysnappy");
    expect(doctorExitCode(report)).toBe(1);
    expect(renderDoctorJson(report).snappyAliases).toEqual({
      state: "missing",
      missing: ["api"],
      findings: [expect.stringContaining("does not alias hysnappy")],
    });
    const failures = doctorFailures(report);
    expect(failures).toEqual([
      { check: "snappyAliases", detail: expect.stringContaining("does not alias hysnappy"), fix: expect.anything() },
    ]);
    expect(String(failures[0]?.fix)).toBe("pithy worker sync --worker api");
  });

  test("a Worker with the alias says nothing and passes", async () => {
    const report = await buildDoctorReport(
      harness.healthyOptions({ checkSnappyAliases: async () => ({ state: "ok", missing: [] }) }),
    );

    const text = renderDoctorText(report, "/home/u");
    expect(text).not.toContain("Scheduled lakehouse runs:");
    expect(text).toContain("Alias: installed\n");
    expect(doctorExitCode(report)).toBe(0);
    expect(doctorFailures(report)).toEqual([]);
  });

  test("outside a project there is nothing to read", async () => {
    const report = await buildDoctorReport(
      harness.baseOptions({ loadProject: undefined, checkSnappyAliases: async () => missing }),
    );

    expect(renderDoctorJson(report).snappyAliases).toBeNull();
  });
});
