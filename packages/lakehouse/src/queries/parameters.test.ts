// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { ParameterDeclarations } from "./declarations";
import { bindArguments, parameterObject, sampleArguments } from "./parameters";

const window = ParameterDeclarations.parse({
  tenantId: { type: "string", description: "The site.", bind: "organization" },
  from: { type: "timestamp", description: "The window's first instant." },
  to: { type: "timestamp", description: "The instant after the window." },
  pageType: { type: "string", description: "The kind of page." },
});

const caller = { id: "user-1", organizationId: "org-1" };

function codeOf(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : `not a PithyError: ${String(error)}`;
  }
  throw new Error("expected a refusal");
}

describe("ParameterDeclarations", () => {
  test("refuses a name that is not one camelCase word", () => {
    expect(ParameterDeclarations.safeParse({ "tenant-id": { type: "string", description: "x" } }).success).toBe(false);
  });

  test("refuses a parameter with no description, since an agent reads it to choose a value", () => {
    expect(ParameterDeclarations.safeParse({ from: { type: "timestamp", description: "" } }).success).toBe(false);
  });

  test("refuses more than 32 parameters", () => {
    const many = Object.fromEntries(
      Array.from({ length: 33 }, (_, index) => [`p${index}`, { type: "string", description: "x" }]),
    );
    expect(ParameterDeclarations.safeParse(many).success).toBe(false);
  });
});

describe("parameterObject", () => {
  test("is a Zod object with one described field per declared parameter", () => {
    const object = parameterObject(window);
    expect(Object.keys(object.shape).sort()).toEqual(["from", "pageType", "tenantId", "to"]);
    expect(object.shape.from?.description).toBe("The window's first instant.");
  });

  test("decodes a timestamp to a Date and refuses one with no offset", () => {
    const object = parameterObject({ at: { type: "timestamp", description: "When." } });
    expect(object.parse({ at: "2026-11-01T00:00:00Z" })).toEqual({ at: new Date("2026-11-01T00:00:00Z") });
    expect(object.safeParse({ at: "2026-11-01" }).success).toBe(false);
  });

  test("holds each type to its kind", () => {
    const object = parameterObject({
      count: { type: "integer", description: "A count." },
      ratio: { type: "number", description: "A ratio." },
      on: { type: "boolean", description: "A switch." },
    });
    expect(object.parse({ count: 3, ratio: 0.5, on: true })).toEqual({ count: 3, ratio: 0.5, on: true });
    expect(object.safeParse({ count: 1.5, ratio: 0.5, on: true }).success).toBe(false);
    expect(object.safeParse({ count: 1, ratio: "0.5", on: true }).success).toBe(false);
    expect(object.safeParse({ count: 1, ratio: 0.5, on: "yes" }).success).toBe(false);
  });

  test("refuses a key it does not declare", () => {
    expect(parameterObject(window).safeParse({ ...sampleArguments(window), extra: 1 }).success).toBe(false);
  });
});

describe("bindArguments", () => {
  const body = { from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z", pageType: "pricing" };

  test("validates the body and takes a caller-bound parameter from the caller", () => {
    expect(bindArguments(window, body, caller)).toEqual({
      tenantId: "org-1",
      from: new Date("2026-11-01T00:00:00Z"),
      to: new Date("2026-11-02T00:00:00Z"),
      pageType: "pricing",
    });
  });

  test("refuses a body that sets a caller-bound parameter, even to the caller's own value", () => {
    expect(codeOf(() => bindArguments(window, { ...body, tenantId: "org-2" }, caller))).toBe(
      "lakehouse/invalid_arguments",
    );
    expect(codeOf(() => bindArguments(window, { ...body, tenantId: "org-1" }, caller))).toBe(
      "lakehouse/invalid_arguments",
    );
  });

  test("binds `caller` to the caller's own id", () => {
    const own = ParameterDeclarations.parse({ userId: { type: "string", description: "Who.", bind: "caller" } });
    expect(bindArguments(own, {}, caller)).toEqual({ userId: "user-1" });
  });

  test("refuses an organization-bound run when no organization is in force", () => {
    expect(codeOf(() => bindArguments(window, body, { id: "user-1", organizationId: null }))).toBe("auth/forbidden");
  });

  test("refuses a missing, ill-typed or undeclared argument", () => {
    expect(codeOf(() => bindArguments(window, { ...body, pageType: undefined }, caller))).toBe(
      "lakehouse/invalid_arguments",
    );
    expect(codeOf(() => bindArguments(window, { ...body, from: 7 }, caller))).toBe("lakehouse/invalid_arguments");
    expect(codeOf(() => bindArguments(window, { ...body, pageTypo: "x" }, caller))).toBe("lakehouse/invalid_arguments");
    expect(codeOf(() => bindArguments(window, "tenantId=org-2", caller))).toBe("lakehouse/invalid_arguments");
  });

  test("takes a hostile string as a value, unchanged: escaping is the encoder's job, not the binder's", () => {
    const hostile = "x' OR '1'='1'; --";
    expect(bindArguments(window, { ...body, pageType: hostile }, caller).pageType).toBe(hostile);
  });
});

describe("sampleArguments", () => {
  test("gives every parameter, caller-bound ones included, a value of its type", () => {
    const sample = sampleArguments({
      ...window,
      count: { type: "integer", description: "n" },
      ratio: { type: "number", description: "r" },
      on: { type: "boolean", description: "b" },
    });
    expect(parameterObject({ ...window }).safeParse({ ...sample, count: undefined }).success).toBe(false);
    expect(typeof sample.tenantId).toBe("string");
    expect(sample.from).toBeInstanceOf(Date);
    expect(sample.count).toBe(0);
    expect(sample.ratio).toBe(0);
    expect(sample.on).toBe(false);
  });
});
