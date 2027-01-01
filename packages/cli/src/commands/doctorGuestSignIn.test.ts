// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { workerDirOf } from "@pithy-sh/core/src/cli/command";
import { NotFoundError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { doctorFailures } from "../doctor/failures";
import type { GuestSignInCheck } from "../doctor/guestSignIn";
import { doctorHarness } from "../test-utils/doctorHarness";
import { buildDoctorReport, doctorExitCode, renderDoctorJson, renderDoctorText } from "./doctor";

/** The `Guest sign-in:` block, as `pithy doctor` prints it. What the check establishes is its own test's. */

const { baseOptions, healthyOptions } = doctorHarness();

const found: GuestSignInCheck = {
  state: "findings",
  findings: [{ worker: workerDirOf({ dir: "/p/apps/api" }), environment: "prod" }],
};
const sentence =
  "Anyone can open accounts on api in prod. Add an attestation block for prod in apps/api/pithy.config.ts, or Turnstile for a web app.";

describe("the Guest sign-in: block", () => {
  test("names each Worker and environment, in the terse report too, and never gates the exit", async () => {
    const report = await buildDoctorReport(healthyOptions({ checkGuestSignIn: async () => found }));
    expect(renderDoctorText(report, "/home/u")).toContain(`Guest sign-in:\n  ${sentence}`);
    expect(doctorFailures(report)).toEqual([]);
    expect(doctorExitCode(report)).toBe(0);
  });

  test("carries each finding in --json with its sentence, and no command to run", async () => {
    const report = await buildDoctorReport(healthyOptions({ checkGuestSignIn: async () => found }));
    expect(renderDoctorJson(report).guestSignIn).toEqual({
      state: "findings",
      findings: [{ worker: "api", environment: "prod", detail: sentence, fix: null }],
    });
  });

  test("says nothing when every guest sign-in is gated", async () => {
    const report = await buildDoctorReport(
      healthyOptions({ checkGuestSignIn: async () => ({ state: "ok", findings: [] }) }),
    );
    expect(renderDoctorText(report, "/home/u")).not.toContain("Guest sign-in:");
  });

  test("is null outside a project", async () => {
    const report = await buildDoctorReport(
      baseOptions({
        loadProject: async () => {
          throw new NotFoundError({ message: "No pithy.config.ts here." });
        },
      }),
    );
    expect(report.guestSignIn).toBeNull();
    expect(renderDoctorJson(report).guestSignIn).toBeNull();
  });

  test("a check that throws says could-not-check, and still never gates the exit", async () => {
    const report = await buildDoctorReport(
      healthyOptions({
        checkGuestSignIn: async () => {
          throw new Error("EACCES");
        },
      }),
    );
    expect(report.guestSignIn).toEqual({ state: "could-not-check", findings: [] });
    expect(doctorExitCode(report)).toBe(0);
  });
});
