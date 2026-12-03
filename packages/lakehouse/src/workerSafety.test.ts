// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { NATIVE, reachableIn, specifiers } from "@pithy-sh/basin/src/testing/workerSafety";
import { describe, expect, it } from "vitest";

declare global {
  interface ImportMeta {
    glob(patterns: string[], options: { eager: true; query: "?raw"; import: "default" }): Record<string, string>;
  }
}

/**
 * Every module of `@pithy-sh/lakehouse` is a Worker entry, since `exports` is `./src/*`, except the local lakehouse
 * `pithy dev` runs in its supervisor, which loads `@pithy-sh/basin`'s emulator and through it DuckDB's native module.
 * No module a Worker can import may reach `@duckdb/*` or `kysely-duckdb`, or `@pithy-sh/basin`'s own Node-only
 * modules. `@pithy-sh/basin`'s scan holds its Worker entries away from its Node-only ones, so a basin module this
 * package's Worker entries import is checked here and no further.
 */
const sources = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"], { eager: true, query: "?raw", import: "default" });

/** The directories that run in Node alone. A frozen literal: a new one is a decision made here. */
const NODE_ONLY: readonly string[] = ["./local/"];

/** `@pithy-sh/basin`'s Node-only modules, as its own scan names them. */
const BASIN_NODE_ONLY = /^@pithy-sh\/basin\/src\/(?:emulator|bin)\//;

const nodeOnly = (path: string) => NODE_ONLY.some((prefix) => path.startsWith(prefix));
const workerEntries = () => Object.keys(sources).filter((path) => !nodeOnly(path));

describe("@pithy-sh/lakehouse's Worker entries never reach DuckDB", () => {
  it("covers every source module, split between Worker entries and Node-only ones", () => {
    const paths = Object.keys(sources);
    expect(paths).toContain("./runtime/createLakehouse.ts");
    expect(paths).toContain("./runtime/local.ts");
    expect(paths).toContain("./local/service.ts");
    expect(paths.filter(nodeOnly).length).toBeGreaterThanOrEqual(2);
    expect(workerEntries().length).toBeGreaterThanOrEqual(18);
  });

  it("reaches no Node-only module from a Worker entry", () => {
    const graph = reachableIn(sources, workerEntries());
    expect(graph.has("./runtime/createLakehouse.ts")).toBe(true);
    expect(graph.has("./runtime/devOrigin.ts")).toBe(true);
    expect([...graph].filter(nodeOnly)).toEqual([]);
  });

  it("imports no @duckdb/*, no kysely-duckdb and no Node-only basin module from a module a Worker entry reaches", () => {
    const offenders = [...reachableIn(sources, workerEntries())].flatMap((path) =>
      specifiers(sources[path] as string)
        .filter((specifier) => NATIVE(specifier) || BASIN_NODE_ONLY.test(specifier))
        .map((specifier) => `${path} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("finds the emulator where it lives, so the scan is reading the imports it guards against", () => {
    expect(specifiers(sources["./local/service.ts"] as string)).toContain("@pithy-sh/basin/src/emulator/emulator");
    expect(BASIN_NODE_ONLY.test("@pithy-sh/basin/src/emulator/store")).toBe(true);
    expect(BASIN_NODE_ONLY.test("@pithy-sh/basin/src/bin/main")).toBe(true);
    expect(BASIN_NODE_ONLY.test("@pithy-sh/basin/src/basin")).toBe(false);
  });
});
