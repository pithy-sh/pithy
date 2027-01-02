// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { ProvenIdentity } from "./identity";

const held = {
  providerId: "github",
  accountId: "4242",
  email: "ada@example.test",
  name: null,
  image: null,
  accessToken: null,
  refreshToken: null,
  idToken: null,
  accessTokenExpiresAt: null,
  refreshTokenExpiresAt: null,
  scope: null,
};

describe("a held identity", () => {
  test("that carries no flag opens as verified", () => {
    expect(ProvenIdentity.parse(held).emailVerified).toBe(true);
  });

  test.each([true, false])("keeps the flag it was sealed with: %s", (emailVerified) => {
    expect(ProvenIdentity.parse({ ...held, emailVerified }).emailVerified).toBe(emailVerified);
  });
});
