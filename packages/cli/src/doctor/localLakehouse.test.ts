// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { checkLocalLakehouse, describeLocalLakehouse } from "./localLakehouse";

const command = "bun add --dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0";

describe("checkLocalLakehouse", () => {
  test("a project composing no lakehouse needs nothing", async () => {
    expect(
      await checkLocalLakehouse("/p", { composes: async () => false, missing: () => ["@duckdb/node-api"] }),
    ).toEqual({
      state: "not-composed",
      missing: [],
      command: null,
    });
  });

  test("names each missing package and the command that installs both", async () => {
    const check = await checkLocalLakehouse("/p", {
      composes: async () => true,
      missing: () => ["@duckdb/node-api", "kysely-duckdb"],
      command: async () => command,
    });
    expect(check).toEqual({ state: "missing", missing: ["@duckdb/node-api", "kysely-duckdb"], command });
    expect(describeLocalLakehouse(check)).toEqual([
      `@duckdb/node-api and kysely-duckdb are not installed. Run \`${command}\`.`,
    ]);
  });

  test("passes once both are installed", async () => {
    const check = await checkLocalLakehouse("/p", { composes: async () => true, missing: () => [] });
    expect(check.state).toBe("ok");
    expect(describeLocalLakehouse(check)).toEqual([]);
  });

  test("says so when it could not check", () => {
    expect(describeLocalLakehouse({ state: "could-not-check", missing: [], command: null })).toEqual([
      "Could not check whether DuckDB is installed for the local lakehouse.",
    ]);
  });
});
