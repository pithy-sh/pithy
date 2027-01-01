// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { auth } from "@pithy-sh/auth/src/capability";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { workerDirOf } from "@pithy-sh/core/src/cli/command";
import { turnstile } from "@pithy-sh/turnstile/src/capability";
import { describe, expect, test } from "vitest";
import type { AttestationModeOptions } from "../project/attestationMode";
import { checkGuestSignIn, describeGuestSignIn } from "./guestSignIn";

const API = { name: "acme-api", dir: "/p/apps/api" };
const WEB = { name: "acme-web", dir: "/p/apps/web" };
const IOS = { teamId: "ABCDE12345", bundleId: "com.example.app" };

/** Auth with guest sign-in as given, attesting in the named environments. */
function authWith(guest: boolean, attested: Record<string, "enforce" | "test"> = {}): Capability {
  const environments = Object.fromEntries(
    Object.entries(attested).map(([environment, mode]) => [environment, { mode, ios: [IOS] }]),
  );
  return auth({
    baseURL: "https://api.example.com",
    methods: { guest },
    ...(Object.keys(environments).length > 0 ? { attestation: { environments } } : {}),
  });
}

function turnstileProtecting(action: string): Capability {
  return turnstile({ protect: { [action]: "visible" } });
}

function options(capabilities: readonly Capability[], overrides: Partial<AttestationModeOptions> = {}) {
  return {
    workers: [API],
    environments: ["staging", "prod"],
    productionEnvironments: [],
    composeWorker: async () => ({ capabilities }),
    ...overrides,
  };
}

const OK = { state: "ok", findings: [] };
const API_PROD = { state: "findings", findings: [{ worker: "api", environment: "prod" }] };

describe("checkGuestSignIn", () => {
  test("names a production environment where guest sign-in has no gate, and only the production one", async () => {
    expect(await checkGuestSignIn(options([authWith(true)]))).toEqual(API_PROD);
  });

  test("says nothing when guest sign-in is off, or the Worker has no auth", async () => {
    expect(await checkGuestSignIn(options([authWith(false)]))).toEqual(OK);
    expect(await checkGuestSignIn(options([{ name: "auth", requiredBindings: [] }]))).toEqual(OK);
    expect(await checkGuestSignIn(options([]))).toEqual(OK);
  });

  test("an attestation block for the environment is a gate, in either mode", async () => {
    expect(await checkGuestSignIn(options([authWith(true, { prod: "enforce" })]))).toEqual(OK);
    expect(await checkGuestSignIn(options([authWith(true, { prod: "test" })]))).toEqual(OK);
  });

  test("an attestation block for another environment is not", async () => {
    expect(await checkGuestSignIn(options([authWith(true, { staging: "enforce" })]))).toEqual(API_PROD);
  });

  test("Turnstile is a gate where it protects login, and not where it protects something else", async () => {
    expect(await checkGuestSignIn(options([authWith(true), turnstileProtecting("login")]))).toEqual(OK);
    expect(await checkGuestSignIn(options([authWith(true), turnstileProtecting("contact")]))).toEqual(API_PROD);
  });

  test("holds a project's own production names to the same rule, composing each environment", async () => {
    const check = await checkGuestSignIn(
      options([], {
        workers: [API, WEB],
        environments: ["staging", "prod", "live"],
        productionEnvironments: ["live"],
        composeWorker: async (worker, environment) => ({
          capabilities: [authWith(worker === API && environment === "live")],
        }),
      }),
    );
    expect(check).toEqual({ state: "findings", findings: [{ worker: "api", environment: "live" }] });
  });

  test("says it could not check when a composition throws and nothing was found", async () => {
    const composeWorker = async () => {
      throw new Error("config throws");
    };
    expect(await checkGuestSignIn(options([], { composeWorker }))).toEqual({ state: "could-not-check", findings: [] });
  });

  test("still names what it found when another composition throws", async () => {
    const check = await checkGuestSignIn(
      options([], {
        workers: [WEB, API],
        composeWorker: async (worker) => {
          if (worker === WEB) throw new Error("config throws");
          return { capabilities: [authWith(true)] };
        },
      }),
    );
    expect(check).toEqual(API_PROD);
  });
});

describe("describeGuestSignIn", () => {
  test("leads with attestation, and offers Turnstile to a web app only", () => {
    expect(describeGuestSignIn({ worker: workerDirOf(API), environment: "prod" })).toBe(
      "Anyone can open accounts on api in prod. Add an attestation block for prod in apps/api/pithy.config.ts, or Turnstile for a web app.",
    );
  });
});
