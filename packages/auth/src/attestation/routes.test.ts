// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { describe, expect, test } from "vitest";
import { AuthConfig, type AuthConfigInput, auth } from "../capability";
import { gatedPaths, sendRoutesFor } from "./routes";

const ok = async () => ({ ok: true });
const plugin: BetterAuthPlugin = {
  id: "probe",
  endpoints: {
    send: createAuthEndpoint("/probe/send", { method: "POST" }, ok),
    either: createAuthEndpoint("/probe/either", { method: ["GET", "POST"] }, ok),
    read: createAuthEndpoint("/probe/read", { method: "GET" }, ok),
    one: createAuthEndpoint("/probe/:id/send", { method: "POST" }, ok),
    inner: createAuthEndpoint.serverOnly({ method: "POST" }, ok),
  },
};

const compose = (routes: string[], config: Partial<AuthConfigInput> = {}) =>
  auth({ baseURL: "http://localhost", plugins: [plugin], attestation: { routes }, ...config });

describe("attestation.routes", () => {
  test("names a composed plugin's POST routes", () => {
    expect(compose(["/probe/send", "/probe/either"]).authConfig.attestation.routes).toEqual([
      "/probe/send",
      "/probe/either",
    ]);
  });

  test("may name a route that is gated already", () => {
    expect(() => compose(["/sign-in/magic-link"])).not.toThrow();
  });

  test.each([
    ["a route nothing composes", "/phone-number/send-otp"],
    ["a GET", "/probe/read"],
    ["a path with a parameter", "/probe/:id/send"],
    ["the challenge route", "/attestation/challenge"],
    ["the key route", "/attestation/app-attest/key"],
    ["the code sign-in, which the guest's confirm also reaches", "/sign-in/email-otp"],
    ["a route of a method that is off", "/sign-in/anonymous"],
    ["another spelling of a composed route", "/probe/send/"],
    ["a dot segment", "/probe/%2e/send"],
  ])("refuses %s, by name", (_what, route) => {
    expect(() => compose([route])).toThrow(route);
  });

  test("a route of a method that is switched off is refused", () => {
    expect(() => compose(["/sign-in/magic-link"], { methods: { magicLink: false } })).toThrow("/sign-in/magic-link");
  });
});

describe("gatedPaths", () => {
  const paths = (config: AuthConfigInput) => [...gatedPaths(AuthConfig.parse(config))].sort();

  test("with guests off and nothing named, is the send routes", () => {
    expect(paths({ baseURL: "http://localhost" })).toEqual([
      "/auth/email-otp/send-verification-otp",
      "/auth/sign-in/magic-link",
    ]);
  });

  test("guests add their sign-in, and the code request where codes are composed", () => {
    expect(paths({ baseURL: "http://localhost", methods: { guest: true, magicLink: false } })).toEqual([
      "/auth/email-otp/send-verification-otp",
      "/auth/guest/email/request",
      "/auth/sign-in/anonymous",
    ]);
    expect(paths({ baseURL: "http://localhost", methods: { guest: true, magicLink: false, emailOtp: false } })).toEqual(
      ["/auth/sign-in/anonymous"],
    );
  });

  test("a basePath without its leading slash is the same path with one", () => {
    expect(AuthConfig.parse({ baseURL: "http://localhost", basePath: "auth" }).basePath).toBe("/auth");
    expect(AuthConfig.parse({ baseURL: "http://localhost", basePath: "" }).basePath).toBe("");
    expect(paths({ baseURL: "http://localhost", basePath: "auth" })).toEqual(paths({ baseURL: "http://localhost" }));
  });

  test("covers the path baseURL carries as well as basePath, since Better Auth answers under it", () => {
    expect(
      paths({
        baseURL: "http://localhost/own/",
        basePath: "/auth",
        methods: { guest: true, emailOtp: false, magicLink: false },
      }),
    ).toEqual(["/auth/sign-in/anonymous", "/own/sign-in/anonymous"]);
  });
});

test("sendRoutesFor follows the methods composed", () => {
  expect(sendRoutesFor({ magicLink: false, emailOtp: false, guest: true })).toEqual([]);
});
