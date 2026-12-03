// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import type { KeptSnapshotsCheck } from "../doctor/keptSnapshots";
import { doctorHarness } from "../test-utils/doctorHarness";
import { buildDoctorReport, doctorExitCode, renderDoctorJson, renderDoctorText } from "./doctor";

/** The `Lakehouse snapshots:` block, as `pithy doctor` prints it. What the check establishes is its own test's. */

const { baseOptions, healthyOptions } = doctorHarness();

const finding: KeptSnapshotsCheck = { state: "keeps", tables: [{ lakehouse: "analytics", table: "audits" }] };
const sentence = "analytics.audits keeps every snapshot, so a row deleted from it stays in R2.";

describe("the Lakehouse snapshots: block", () => {
  test("names each table that keeps its snapshots, then the remedy", async () => {
    const report = await buildDoctorReport(baseOptions({ checkKeptSnapshots: async () => finding }));
    const text = renderDoctorText(report, "/home/u");
    expect(text).toContain("Lakehouse snapshots:");
    expect(text).toContain(sentence);
    expect(text).toContain("Drop snapshotExpiration: false");
  });

  test("prints in the terse report and never gates the exit", async () => {
    const report = await buildDoctorReport(healthyOptions({ checkKeptSnapshots: async () => finding }));
    expect(renderDoctorText(report, "/home/u")).toContain("Lakehouse snapshots:");
    expect(doctorExitCode(report)).toBe(0);
  });

  test("says nothing when every table expires snapshots, and carries the check in --json", async () => {
    const quiet = await buildDoctorReport(
      baseOptions({ checkKeptSnapshots: async () => ({ state: "ok", tables: [] }) }),
    );
    expect(renderDoctorText(quiet, "/home/u")).not.toContain("Lakehouse snapshots:");
    const report = await buildDoctorReport(baseOptions({ checkKeptSnapshots: async () => finding }));
    expect((renderDoctorJson(report) as unknown as { keptSnapshots: unknown }).keptSnapshots).toEqual({
      ...finding,
      findings: [sentence],
    });
  });

  test("a check that throws says could-not-check, and still never gates the exit", async () => {
    const report = await buildDoctorReport(
      baseOptions({
        checkKeptSnapshots: async () => {
          throw new Error("EACCES");
        },
      }),
    );
    expect(report.keptSnapshots).toEqual({ state: "could-not-check", tables: [] });
    expect(doctorExitCode(report)).toBe(0);
  });
});
