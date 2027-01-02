// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { HandleSettings } from "./config";
import { generateHandle } from "./generate";
import { assertHandleRule, foldHandle } from "./rule";

describe("a generated handle", () => {
  test("is `player-` and four digits under the defaults, with more digits each time it has to try again", () => {
    const settings = HandleSettings.parse({});
    for (let round = 0; round < 50; round++) expect(generateHandle(settings, 0)).toMatch(/^player-\d{4}$/);
    expect(generateHandle(settings, 2)).toMatch(/^player-\d{6}$/);
    expect(generateHandle(settings, 99)).toMatch(/^player-\d{13}$/);
  });

  test("fits every length range a config may set, on every attempt", () => {
    for (let minLength = 1; minLength <= 32; minLength++) {
      for (let maxLength = minLength; maxLength <= 32; maxLength++) {
        const settings = HandleSettings.parse({ minLength, maxLength });
        for (const attempt of [0, 1, 9]) {
          expect(() => assertHandleRule(generateHandle(settings, attempt), settings)).not.toThrow();
        }
      }
    }
  });

  test("spells no word where the range is too short for the prefix", () => {
    const settings = HandleSettings.parse({ minLength: 3, maxLength: 8 });
    for (let round = 0; round < 200; round++)
      expect(generateHandle(settings, 0)).toMatch(/^[bcdfghjkmnpqrstvwxyz2-9]{8}$/);
  });

  test("reaches every one-character handle, so a range of one character is used up before it is refused", () => {
    const settings = HandleSettings.parse({ minLength: 1, maxLength: 1 });
    const seen = new Set<string>();
    for (let round = 0; round < 5000; round++) seen.add(foldHandle(generateHandle(settings, 0)));
    expect(seen.size).toBe(new Set([..."abcdefghijklmnopqrstuvwxyz0123456789"].map(foldHandle)).size);
  });
});
