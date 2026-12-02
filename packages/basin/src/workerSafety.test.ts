// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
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

/** Every source reachable from the given entries, the Worker entries by default, following relative imports. */
function reachable(entries: readonly string[] = Object.keys(sources).filter((path) => !nodeOnly(path))): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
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

/** The conditions a Worker bundle resolves a package's `exports` with, in wrangler's order. */
const WORKER_CONDITIONS = ["workerd", "worker", "browser", "import", "default"];

/** A package directory as the module at `from` resolves it. */
function packageDirFrom(name: string, from: string): string | undefined {
  for (let dir = dirname(from); ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (dir === dirname(dir)) return undefined;
  }
}

function pickTarget(target: unknown): string | undefined {
  if (typeof target === "string") return target;
  if (target === null || typeof target !== "object") return undefined;
  for (const condition of WORKER_CONDITIONS) {
    const found = pickTarget((target as Record<string, unknown>)[condition]);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** A bare specifier as a Worker bundle resolves it from `from`, through the package's `exports`. */
function resolvePackage(specifier: string, from: string): string | undefined {
  const name = /^(?:@[^/]+\/)?[^/]+/.exec(specifier)?.[0] ?? specifier;
  const dir = packageDirFrom(name, from);
  if (dir === undefined) return undefined;
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as {
    exports?: Record<string, unknown>;
    module?: string;
    main?: string;
  };
  const subpath = `.${specifier.slice(name.length)}`;
  if (manifest.exports !== undefined) {
    for (const [pattern, target] of Object.entries(manifest.exports)) {
      const picked = pickTarget(target);
      if (picked === undefined) continue;
      if (pattern === subpath) return join(dir, picked);
      const star = pattern.indexOf("*");
      if (star !== -1 && subpath.startsWith(pattern.slice(0, star)) && subpath.endsWith(pattern.slice(star + 1))) {
        const middle = subpath.slice(star, subpath.length - (pattern.length - star - 1));
        return join(dir, picked.replace("*", middle));
      }
    }
    return undefined;
  }
  return join(dir, subpath === "." ? (manifest.module ?? manifest.main ?? "index.js") : subpath);
}

/** Every installed module a Worker entry's bare imports reach, with what each imports. */
function installedGraph(): Map<string, string[]> {
  const graph = new Map<string, string[]>();
  const queue: string[] = [];
  const entry = join(import.meta.dirname, "basin.ts");
  for (const path of reachable()) {
    for (const specifier of specifiers(sources[path] as string)) {
      if (specifier.startsWith(".") || specifier.startsWith("node:")) continue;
      const file = resolvePackage(specifier, entry);
      if (file !== undefined) queue.push(file);
    }
  }
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (graph.has(file) || !existsSync(file)) continue;
    const found = specifiers(readFileSync(file, "utf8"));
    graph.set(file, found);
    for (const specifier of found) {
      if (specifier.startsWith("node:")) continue;
      const next = specifier.startsWith(".") ? join(dirname(file), specifier) : resolvePackage(specifier, file);
      if (next !== undefined) queue.push(next);
    }
  }
  return graph;
}

describe("@pithy-sh/basin's Worker entries load in workerd", () => {
  const graph = installedGraph();
  const files = [...graph.keys()];

  it("reaches icebird's write path, which the Iceberg module is built on", () => {
    expect(files.some((file) => file.endsWith("/icebird/src/write/snapshot.js"))).toBe(true);
    expect(files.some((file) => file.endsWith("/hyparquet-writer/src/index.js"))).toBe(true);
  });

  it("imports no node: built-in from any installed module a Worker entry reaches", () => {
    const offenders = files.flatMap((file) =>
      (graph.get(file) ?? [])
        .filter((specifier) => specifier.startsWith("node:"))
        .map((specifier) => `${file} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("compiles WebAssembly from bytes only in hysnappy, which snappyWorker stands in for in a Worker bundle", () => {
    const compiling = files.filter((file) =>
      /new WebAssembly\.Module\(|WebAssembly\.(?:compile|instantiate)\(/.test(readFileSync(file, "utf8")),
    );
    expect(compiling.length).toBeGreaterThan(0);
    expect(compiling.filter((file) => !file.includes("/hysnappy/"))).toEqual([]);
    expect(specifiers(sources["./iceberg/snappyWorker.ts"] as string)).toEqual(["../error"]);
  });

  it("keeps createBasin's query and insert path free of icebird, which only a writer or a deleter loads", () => {
    const graph = reachable(["./basin.ts"]);
    expect(graph.has("./materialize/materialize.ts")).toBe(true);
    const offenders = [...graph].flatMap((path) =>
      specifiers(sources[path] as string)
        .filter((specifier) => specifier.startsWith("icebird"))
        .map((specifier) => `${path} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
    expect(reachable(["./materialize/catalog.ts"]).has("./iceberg/overwrite.ts")).toBe(true);
  });

  it("never imports icebird's package root or its AWS subpath, which reach the SQL engine and the AWS SDK", () => {
    const offenders = [...reachable()].flatMap((path) =>
      specifiers(sources[path] as string)
        .filter(
          (specifier) =>
            specifier === "icebird" ||
            specifier.startsWith("icebird/s3tables") ||
            specifier.startsWith("icebird/src/aws"),
        )
        .map((specifier) => `${path} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });
});
