// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { MISSING_TTL_MS, MissingTables, missingTableOf } from "./missing";

describe("MissingTables", () => {
  it("remembers a missing table for the TTL, then forgets it so a just-minted version is read again", () => {
    let now = 1_000_000;
    const missing = new MissingTables(() => now);
    expect(missing.has("game_events__9c2d9999")).toBe(false);
    missing.add("game_events__9c2d9999");
    expect(missing.has("game_events__9c2d9999")).toBe(true);
    expect(missing.has("game_events__a3f1aaaa")).toBe(false);
    now += MISSING_TTL_MS - 1;
    expect(missing.has("game_events__9c2d9999")).toBe(true);
    now += 1;
    expect(missing.has("game_events__9c2d9999")).toBe(false);
    now -= 1;
    expect(missing.has("game_events__9c2d9999")).toBe(false);
  });
});

describe("missingTableOf", () => {
  it("names the table a not_found failure reports, without its namespace, and nothing else", () => {
    const failure = (kind: "not_found" | "query", message: string) => new BasinError(kind, message);
    expect(missingTableOf(failure("not_found", 'iceberg table not found "analytics.game_events__9c2d9999"'))).toBe(
      "game_events__9c2d9999",
    );
    expect(missingTableOf(failure("query", 'iceberg table not found "analytics.game_events__9c2d9999"'))).toBe(
      undefined,
    );
    expect(missingTableOf(new Error('iceberg table not found "a.b"'))).toBe(undefined);
  });
});
