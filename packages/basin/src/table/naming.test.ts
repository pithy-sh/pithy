// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { CamelCasePlugin, Kysely } from "kysely";
import { BasinDialect } from "kysely-basin";
import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { columnFor, toCamelCase, toSnakeCase } from "./naming";

describe("columnFor", () => {
  it("maps camelCase to snake_case and back", () => {
    for (const [field, column] of [
      ["occurredAt", "occurred_at"],
      ["tenantId", "tenant_id"],
      ["utmSource", "utm_source"],
      ["page", "page"],
    ] as const) {
      expect(columnFor(field, "t")).toBe(column);
      expect(toCamelCase(column)).toBe(field);
    }
  });

  it("names exactly the column CamelCasePlugin writes", () => {
    const db = new Kysely<Record<string, Record<string, unknown>>>({
      dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
      plugins: [new CamelCasePlugin()],
    });
    for (const field of ["occurredAt", "referrerHost", "utm2Campaign", "a1"]) {
      const compiled = db.selectFrom("t").select(field).compile().sql;
      expect(compiled).toBe(`select "${toSnakeCase(field)}" from "t"`);
    }
  });

  it("refuses a name whose mapping does not round-trip, and the reserved ingest name", () => {
    expect(() => columnFor("utmSOURCE", "t")).toThrow(BasinError);
    expect(() => columnFor("tenant_id", "t")).toThrow(BasinError);
    expect(() => columnFor("Page", "t")).toThrow(BasinError);
    expect(() => columnFor("ingestTs", "t")).toThrow(/reserved/);
  });
});
