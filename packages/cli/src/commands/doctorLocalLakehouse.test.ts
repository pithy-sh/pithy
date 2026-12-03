// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import type { LocalLakehouseCheck } from "../doctor/localLakehouse";
import { doctorHarness } from "../test-utils/doctorHarness";
import { buildDoctorReport, doctorExitCode, renderDoctorJson, renderDoctorText } from "./doctor";

/** The `Local lakehouse:` block, as `pithy doctor` prints it. What the check establishes is its own test's. */

const { baseOptions, healthyOptions } = doctorHarness();

const command = "bun add --dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0";
const finding: LocalLakehouseCheck = { state: "missing", missing: ["@duckdb/node-api"], command };

describe("the Local lakehouse: block", () => {
  test("names the missing package and the install command, then the remedy", async () => {
    const report = await buildDoctorReport(baseOptions({ checkLocalLakehouse: async () => finding }));
    const text = renderDoctorText(report, "/home/u");
    expect(text).toContain("Local lakehouse:");
    expect(text).toContain(`@duckdb/node-api is not installed. Run \`${command}\`.`);
    expect(text).toContain("refuses to start without both packages.");
  });

  test("prints in the terse report and never gates the exit", async () => {
    const report = await buildDoctorReport(healthyOptions({ checkLocalLakehouse: async () => finding }));
    expect(renderDoctorText(report, "/home/u")).toContain("Local lakehouse:");
    expect(doctorExitCode(report)).toBe(0);
  });

  test("says nothing for a project with no lakehouse, and carries the check in --json", async () => {
    const quiet = await buildDoctorReport(
      baseOptions({ checkLocalLakehouse: async () => ({ state: "not-composed", missing: [], command: null }) }),
    );
    expect(renderDoctorText(quiet, "/home/u")).not.toContain("Local lakehouse:");
    const report = await buildDoctorReport(baseOptions({ checkLocalLakehouse: async () => finding }));
    expect((renderDoctorJson(report) as unknown as { localLakehouse: unknown }).localLakehouse).toEqual({
      ...finding,
      findings: [`@duckdb/node-api is not installed. Run \`${command}\`.`],
    });
  });

  test("a check that throws says could-not-check, and still never gates the exit", async () => {
    const report = await buildDoctorReport(
      baseOptions({
        checkLocalLakehouse: async () => {
          throw new Error("EACCES");
        },
      }),
    );
    expect(report.localLakehouse).toEqual({ state: "could-not-check", missing: [], command: null });
    expect(doctorExitCode(report)).toBe(0);
  });
});
