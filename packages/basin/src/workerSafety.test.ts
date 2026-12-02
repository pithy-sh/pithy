// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";

declare global {
  interface ImportMeta {
    glob(patterns: string[], options: { eager: true; query: "?raw"; import: "default" }): Record<string, string>;
  }
}

/**
 * Every module of `@pithy-sh/basin` is a Worker entry, since `exports` is `./src/*`, except the ones that
 * run in Node alone: the emulator, which loads DuckDB's native module, and the bin. DuckDB never loads in
 * workerd, so no module a Worker can import may reach `@duckdb/*` or `kysely-duckdb`, directly or through
 * a module it imports. Every source is read raw, so a new module is covered the moment it lands.
 */
const sources = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"], { eager: true, query: "?raw", import: "default" });

/** The directories that run in Node alone. A frozen literal: a new one is a decision made here. */
const NODE_ONLY: readonly string[] = ["./emulator/", "./bin/"];

/** Specifiers no Worker entry may reach. */
const NATIVE = (specifier: string) => specifier.startsWith("@duckdb/") || specifier === "kysely-duckdb";

const nodeOnly = (path: string) => NODE_ONLY.some((prefix) => path.startsWith(prefix));

/** The source with every comment blanked, so a module that discusses an import is not read as making one. */
function code(source: string): string {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const char = source[i] as string;
    const next = source[i + 1];
    if (char === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
    } else if (char === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") out += "\n";
        i += 1;
      }
      i += 2;
    } else if (char === '"' || char === "'" || char === "`") {
      const start = i;
      i += 1;
      while (i < source.length && source[i] !== char) i += source[i] === "\\" ? 2 : 1;
      i += 1;
      out += source.slice(start, i);
    } else {
      out += char;
      i += 1;
    }
  }
  return out;
}

/** Every module a source imports, re-exports, imports dynamically or requires. */
function specifiers(source: string): string[] {
  const text = code(source);
  const found: string[] = [];
  for (const pattern of [
    /^\s*(?:import|export)\b[^;]*?\bfrom\s*["']([^"']+)["']/gm,
    /^\s*import\s*["']([^"']+)["']/gm,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\)\s*\(\s*["']([^"']+)["']\s*\)/g,
  ]) {
    for (const match of text.matchAll(pattern)) found.push(match[1] as string);
  }
  return found;
}

/**
 * A relative specifier as a key of {@link sources}, or `undefined` when it names no source. Bundler
 * resolution, the repo's, takes `./x`, `./x.ts` and `./x.js` all to `x.ts`, so each is followed.
 */
function resolve(from: string, specifier: string): string | undefined {
  const parts = from.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  const base = parts.join("/");
  return [`${base}.ts`, `${base}/index.ts`, base, base.replace(/\.js$/, ".ts")].find((path) => path in sources);
}

/** Every source reachable from the Worker entries, following relative imports. */
function reachable(): Set<string> {
  const seen = new Set<string>();
  const queue = Object.keys(sources).filter((path) => !nodeOnly(path));
  while (queue.length > 0) {
    const path = queue.pop() as string;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const specifier of specifiers(sources[path] as string)) {
      if (!specifier.startsWith(".")) continue;
      const target = resolve(path, specifier);
      if (target !== undefined) queue.push(target);
    }
  }
  return seen;
}

describe("@pithy-sh/basin's Worker entries never reach DuckDB", () => {
  it("covers every source module, split between Worker entries and Node-only ones", () => {
    const paths = Object.keys(sources);
    expect(paths.length).toBeGreaterThanOrEqual(34);
    expect(paths).toContain("./basin.ts");
    expect(paths).toContain("./sql/client.ts");
    expect(paths).toContain("./emulator/emulator.ts");
    expect(paths).toContain("./emulator/store.ts");
    expect(paths.filter(nodeOnly).length).toBeGreaterThanOrEqual(11);
    expect(paths.filter((path) => !nodeOnly(path)).length).toBeGreaterThanOrEqual(23);
  });

  it("reaches no Node-only module from a Worker entry", () => {
    const graph = reachable();
    expect(graph.has("./basin.ts")).toBe(true);
    expect(graph.has("./table/fields.ts")).toBe(true);
    expect([...graph].filter(nodeOnly)).toEqual([]);
  });

  it("imports no @duckdb/* and no kysely-duckdb from any module a Worker entry reaches", () => {
    const offenders = [...reachable()].flatMap((path) =>
      specifiers(sources[path] as string)
        .filter(NATIVE)
        .map((specifier) => `${path} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("finds DuckDB where it lives, so the scan is reading the imports it guards against", () => {
    expect(specifiers(sources["./emulator/store.ts"] as string)).toContain("@duckdb/node-api");
    expect(specifiers(sources["./emulator/local.ts"] as string)).toContain("kysely-duckdb");
  });

  it("resolves a relative import however Bundler resolution lets it be spelled", () => {
    expect(resolve("./basin.ts", "./emulator/store")).toBe("./emulator/store.ts");
    expect(resolve("./basin.ts", "./emulator/store.ts")).toBe("./emulator/store.ts");
    expect(resolve("./basin.ts", "./emulator/store.js")).toBe("./emulator/store.ts");
    expect(resolve("./sql/client.ts", "../emulator/store.js")).toBe("./emulator/store.ts");
    expect(resolve("./basin.ts", "./emulator/nothing.js")).toBeUndefined();
  });

  it("reads every spelling of an import, and no prose", () => {
    const sample = [
      'import { DuckDBInstance } from "@duckdb/node-api";',
      'import type { DuckDbDialect } from "kysely-duckdb";',
      'import "side-effect";',
      "import {",
      "  alpha,",
      '} from "./multi-line";',
      'export { thing } from "./local";',
      'const lazy = await import("@duckdb/node-bindings");',
      'const required = require("kysely-duckdb");',
      'const created = createRequire(import.meta.url)("kysely-duckdb");',
      '// import { lie } from "@duckdb/commented-out";',
      '/* const x = require("@duckdb/block-comment"); */',
      'const message = "loads from the bucket";',
      'export type Environment = "dev" | "prod";',
    ].join("\n");
    expect(specifiers(sample).sort()).toEqual(
      [
        "@duckdb/node-api",
        "kysely-duckdb",
        "side-effect",
        "./multi-line",
        "./local",
        "@duckdb/node-bindings",
        "kysely-duckdb",
        "kysely-duckdb",
      ].sort(),
    );
  });
});
