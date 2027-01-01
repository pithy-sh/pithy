// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Capability } from "@pithy-sh/core/src/capability/capability";
import type { WorkerDir } from "@pithy-sh/core/src/cli/command";
import { isTurnstileCapability } from "@pithy-sh/turnstile/src/capability";
import { TURNSTILE_LOGIN_ACTION } from "@pithy-sh/turnstile/src/config/config";
import { type AttestationModeOptions, attestationModeOf } from "../project/attestationMode";
import { workerDirName } from "../project/workerIdentity";
import { isProductionEnv } from "../seed/safety";

/**
 * **A production environment where anyone can open accounts.**
 *
 * Guest sign-in creates a user for a caller with no email. Auth gates it with the environment's attestation block,
 * or with Turnstile where the Worker protects `login`. With neither, only the rate limit stands in front of it.
 *
 * The CLI does not depend on `@pithy-sh/auth` at runtime, so auth is found by its name and its `authConfig`.
 */

/** One Worker that offers guest sign-in with no gate in a production environment. */
export interface UngatedGuestSignIn {
  /** The Worker's `apps/<name>` directory name. */
  worker: WorkerDir;
  /** The production environment with neither attestation nor Turnstile. */
  environment: string;
}

/** What `doctor` learned. `could-not-check` when a composition threw and nothing was found anyway. */
export interface GuestSignInCheck {
  state: "ok" | "could-not-check" | "findings";
  findings: UngatedGuestSignIn[];
}

/** Whether the composed auth offers guest sign-in. */
function offersGuestSignIn(capabilities: readonly Capability[]): boolean {
  const found = capabilities.find((capability) => capability.name === "auth" && "authConfig" in capability);
  const config = (found as { authConfig?: { methods?: { guest?: unknown } } } | undefined)?.authConfig;
  return config?.methods?.guest === true;
}

/** Whether attestation or Turnstile stands in front of sign-in in `environment`. */
function isGated(capabilities: readonly Capability[], environment: string): boolean {
  if (attestationModeOf(capabilities, environment) !== null) return true;
  return capabilities.find(isTurnstileCapability)?.turnstileConfig.protect[TURNSTILE_LOGIN_ACTION] !== undefined;
}

/** The `Guest sign-in:` block's answer, from each Worker composed for each production environment. */
export async function checkGuestSignIn(options: AttestationModeOptions): Promise<GuestSignInCheck> {
  const findings: UngatedGuestSignIn[] = [];
  let unreadable = false;
  const production = options.environments.filter((env) => isProductionEnv(env, options.productionEnvironments));
  for (const environment of production) {
    for (const worker of options.workers) {
      let capabilities: readonly Capability[];
      try {
        capabilities = (await options.composeWorker(worker, environment)).capabilities;
      } catch {
        unreadable = true;
        continue;
      }
      if (offersGuestSignIn(capabilities) && !isGated(capabilities, environment)) {
        findings.push({ worker: workerDirName(worker), environment });
      }
    }
  }
  if (findings.length > 0) return { state: "findings", findings };
  return { state: unreadable ? "could-not-check" : "ok", findings: [] };
}

/** One finding as a line. */
export function describeGuestSignIn(finding: UngatedGuestSignIn): string {
  return `Anyone can open accounts on ${finding.worker} in ${finding.environment}. Add an attestation block for ${finding.environment} in apps/${finding.worker}/pithy.config.ts, or Turnstile for a web app.`;
}
