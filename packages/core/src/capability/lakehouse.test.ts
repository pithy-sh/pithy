// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, expectTypeOf, test } from "vitest";
import { PithyError } from "../error/pithyError";
import { defineCapability } from "./capability";
import { buildLakehouseRegistry, composeLakehouses, type MergedLakehouses } from "./lakehouse";

describe("composeLakehouses", () => {
  test("merges every capability's lakehouses by name", () => {
    const analytics = () => ({ kind: "analytics" });
    const telemetry = () => ({ kind: "telemetry" });
    const merged = composeLakehouses([
      defineCapability({ name: "one", requiredBindings: [], lakehouses: { analytics } }),
      defineCapability({ name: "two", requiredBindings: [], lakehouses: { telemetry } }),
      defineCapability({ name: "three", requiredBindings: [] }),
    ]);
    expect(merged).toEqual({ analytics, telemetry });
  });

  test("refuses a name two capabilities declare, naming both", () => {
    const factory = () => ({});
    expect(() =>
      composeLakehouses([
        defineCapability({ name: "one", requiredBindings: [], lakehouses: { analytics: factory } }),
        defineCapability({ name: "two", requiredBindings: [], lakehouses: { analytics: factory } }),
      ]),
    ).toThrow(PithyError);
    expect(() =>
      composeLakehouses([
        defineCapability({ name: "one", requiredBindings: [], lakehouses: { analytics: factory } }),
        defineCapability({ name: "two", requiredBindings: [], lakehouses: { analytics: factory } }),
      ]),
    ).toThrow(/one and two/);
  });
});

describe("buildLakehouseRegistry", () => {
  test("builds each lakehouse on its first read, once, from the request's env", () => {
    const seen: unknown[] = [];
    const registry = buildLakehouseRegistry(
      { ENVIRONMENT: "prod" },
      {
        analytics: (env) => {
          seen.push(env);
          return { name: "analytics" };
        },
        telemetry: () => {
          throw new Error("never read, never built");
        },
      },
    );
    expect(seen).toEqual([]);
    const first = registry.analytics;
    expect(registry.analytics).toBe(first);
    expect(seen).toEqual([{ ENVIRONMENT: "prod" }]);
    expect(Object.keys(registry)).toEqual(["analytics", "telemetry"]);
  });
});

describe("MergedLakehouses", () => {
  test("types each name as its factory's surface, across capabilities", () => {
    const one = Object.assign(defineCapability({ name: "one", requiredBindings: [] }), {
      lakehouses: { analytics: () => ({ pageViews: 1 as const }) },
    });
    const two = Object.assign(defineCapability({ name: "two", requiredBindings: [] }), {
      lakehouses: { telemetry: () => ({ spans: "x" as const }) },
    });
    type Merged = MergedLakehouses<[typeof one, typeof two]>;
    expectTypeOf<ReturnType<Merged["analytics"]>>().toEqualTypeOf<{ pageViews: 1 }>();
    expectTypeOf<ReturnType<Merged["telemetry"]>>().toEqualTypeOf<{ spans: "x" }>();
    expectTypeOf<
      keyof MergedLakehouses<[typeof one, ReturnType<typeof defineCapability>]>
    >().toEqualTypeOf<"analytics">();
  });
});
