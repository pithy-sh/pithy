// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createHash } from "node:crypto";
import { describe, expect, test } from "vitest";
import { featureNamespaceId, isFeatureRatelimitId } from "../feature/ratelimits";
import { RATE_LIMIT_ID_MAX, RATE_LIMIT_ID_MIN, type RateLimiterIdentity, rateLimitNamespaceId } from "./rateLimitIds";

const LIMITER: RateLimiterIdentity = { project: "acme", worker: "api", env: "prod", binding: "AUTH_RATE_LIMITER" };

describe("rateLimitNamespaceId", () => {
  test("is the SHA-256 of all four parts, so the same limiter always gets the same id", () => {
    const digest = createHash("sha256").update('["acme","prod","api","AUTH_RATE_LIMITER"]').digest("hex");
    const expected = 10_000 + (Number.parseInt(digest.slice(0, 12), 16) % 999_990_000);
    expect(rateLimitNamespaceId(LIMITER)).toBe(String(expected));
    expect(rateLimitNamespaceId({ ...LIMITER })).toBe(rateLimitNamespaceId(LIMITER));
  });

  test.each([
    ["project", { project: "zenith" }],
    ["environment", { env: "staging" }],
    ["Worker", { worker: "admin" }],
    ["binding", { binding: "ROUTE_RATE_LIMIT_20_PER_60S" }],
  ])("another %s is another budget", (_part, other) => {
    expect(rateLimitNamespaceId({ ...LIMITER, ...other })).not.toBe(rateLimitNamespaceId(LIMITER));
  });

  test("parts that join to the same text are still different limiters", () => {
    expect(rateLimitNamespaceId({ ...LIMITER, project: "acme-prod", env: "x" })).not.toBe(
      rateLimitNamespaceId({ ...LIMITER, project: "acme", env: "prod-x" }),
    );
  });

  test("every id is in the range a feature can offset, and no two of these limiters share one", () => {
    const ids = new Set<string>();
    for (let project = 0; project < 50; project += 1) {
      for (const env of ["dev", "staging", "prod"]) {
        for (const binding of ["AUTH_RATE_LIMITER", "SUPPORT_RATE_LIMITER", "ROUTE_RATE_LIMIT_20_PER_60S"]) {
          const id = rateLimitNamespaceId({ project: `app-${project}`, worker: "api", env, binding });
          expect(Number(id)).toBeGreaterThanOrEqual(RATE_LIMIT_ID_MIN);
          expect(Number(id)).toBeLessThanOrEqual(RATE_LIMIT_ID_MAX);
          expect(isFeatureRatelimitId(featureNamespaceId({ namespace_id: id }))).toBe(true);
          ids.add(id);
        }
      }
    }
    expect(ids.size).toBe(450);
  });
});
