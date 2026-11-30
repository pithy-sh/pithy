// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { HandleSettings, handleSettings } from "./config";
import { assertHandleRule, foldHandle } from "./rule";

const DEFAULT = HandleSettings.parse({});

/** The code and params a handle is refused with, or null when it passes. */
function refusal(handle: string, settings = DEFAULT): { code: string; params?: unknown } | null {
  try {
    assertHandleRule(handle, settings);
    return null;
  } catch (error) {
    if (!(error instanceof PithyError)) throw error;
    return { code: error.payload.code, params: error.payload.params };
  }
}

describe("handleSettings", () => {
  test("is null when handles are off, and the defaults when they are on", () => {
    expect(handleSettings(false)).toBeNull();
    expect(handleSettings(true)).toEqual({ minLength: 3, maxLength: 20, cooldownHours: 24 });
  });

  test("takes a length range and a cooldown from config", () => {
    expect(handleSettings(HandleSettings.parse({ minLength: 5, cooldownHours: 2 }))).toEqual({
      minLength: 5,
      maxLength: 20,
      cooldownHours: 2,
    });
  });

  test("refuses a range whose floor is above its ceiling", () => {
    expect(HandleSettings.safeParse({ minLength: 10, maxLength: 4 }).success).toBe(false);
  });
});

describe("the handle rule", () => {
  test.each(["abc", "Ada_Lovelace", "9lives", "a-b_c", "x".repeat(20)])("%s passes", (handle) => {
    expect(refusal(handle)).toBeNull();
  });

  test.each(["ab", "x".repeat(21), ""])("%s is refused for its length, naming the range", (handle) => {
    expect(refusal(handle)).toEqual({ code: "auth/handle_length", params: { minLength: 3, maxLength: 20 } });
  });

  test.each(["_abc", "-abc", "ab c", "abc!", "café", "ab.c", "аbc"])("%s is refused for its characters", (handle) => {
    expect(refusal(handle)).toEqual({ code: "auth/handle_charset", params: undefined });
  });

  test("follows a configured range", () => {
    const settings = HandleSettings.parse({ minLength: 1, maxLength: 4 });
    expect(refusal("a", settings)).toBeNull();
    expect(refusal("abcde", settings)).toEqual({
      code: "auth/handle_length",
      params: { minLength: 1, maxLength: 4 },
    });
  });
});

describe("foldHandle", () => {
  test("folds case", () => {
    expect(foldHandle("AdaLovelace")).toBe(foldHandle("adalovelace"));
  });

  test.each([
    ["b0b", "bob"],
    ["B0B", "bob"],
    ["1ce", "ice"],
    ["lce", "ice"],
    ["Ice", "ice"],
    ["corner", "comer"],
    ["vvin", "win"],
    ["vw", "wv"],
    ["vvv", "vw"],
    ["vwx_", "wvx_"],
    ["rnm", "mrn"],
  ])("folds %s and %s onto one form", (left, right) => {
    expect(foldHandle(left)).toBe(foldHandle(right));
  });

  test("keeps apart what only looks alike in no font", () => {
    expect(foldHandle("ada_1")).not.toBe(foldHandle("ada-1"));
    expect(foldHandle("abc")).not.toBe(foldHandle("abd"));
  });
});
