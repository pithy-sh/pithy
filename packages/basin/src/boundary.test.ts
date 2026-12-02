// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = import.meta.dirname;
const PACKAGE = join(SRC, "..");

interface Manifest {
  name: string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const manifestOf = (dir: string) => JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as Manifest;

/** Every module specifier a file imports or re-exports, static or dynamic. */
function specifiers(code: string): string[] {
  const found: string[] = [];
  for (const pattern of [
    /\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']/g,
  ]) {
    for (const match of code.matchAll(pattern)) found.push(match[1] as string);
  }
  return found;
}

const shipped = readdirSync(SRC, { recursive: true, encoding: "utf8" })
  .filter((path) => path.endsWith(".ts") && !path.endsWith(".test.ts"))
  .map((path) => join(SRC, path));

/** The package a bare specifier names. Every package this one reaches is unscoped or `@pithy-sh/*`. */
const packageName = (specifier: string) => /^(?:@pithy-sh\/)?[^/]+/.exec(specifier)?.[0] ?? specifier;

/** Where a workspace or installed package's manifest sits. */
function packageDir(name: string, from: string): string | undefined {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return candidate;
    if (dir === dirname(dir)) return undefined;
  }
}

/** Every package reachable from this one's runtime graph: what it ships imports, and what those depend on. */
function reachable(): Set<string> {
  const seen = new Set<string>();
  const queue: [string, string][] = [];
  for (const file of shipped) {
    for (const specifier of specifiers(readFileSync(file, "utf8"))) {
      if (specifier.startsWith(".") || specifier.startsWith("node:")) continue;
      queue.push([packageName(specifier), PACKAGE]);
    }
  }
  while (queue.length > 0) {
    const [name, from] = queue.pop() as [string, string];
    if (seen.has(name)) continue;
    seen.add(name);
    const dir = packageDir(name, from);
    if (dir === undefined) continue;
    const manifest = manifestOf(dir);
    for (const next of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })) queue.push([next, dir]);
  }
  return seen;
}

describe("@pithy-sh/basin stands alone", () => {
  it("finds its own source", () => {
    expect(shipped.length).toBeGreaterThan(10);
  });

  it("reaches nothing from @pithy-sh/core or @pithy-sh/cloudflare, directly or through a dependency", () => {
    const graph = reachable();
    expect(graph.has("kysely-basin")).toBe(true);
    expect([...graph].filter((name) => name.startsWith("@pithy-sh/"))).toEqual([]);
  });

  it("imports only kysely, kysely-basin, zod, icebird and its own modules, plus node built-ins and DuckDB in the bin and the emulator", () => {
    const offenders = shipped.flatMap((file) =>
      specifiers(readFileSync(file, "utf8"))
        .filter((specifier) => {
          if (specifier.startsWith(".")) return false;
          const nodeOnly = ["bin", "emulator"].some((dir) => relative(SRC, file).startsWith(dir));
          if (specifier.startsWith("node:")) return !nodeOnly;
          if (["@duckdb/node-api", "kysely-duckdb"].includes(specifier))
            return !relative(SRC, file).startsWith("emulator");
          return !["kysely", "kysely-basin", "zod", "icebird"].includes(packageName(specifier));
        })
        .map((specifier) => `${relative(PACKAGE, file)} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("declares zod and kysely as peers, never as dependencies, and kysely-basin and icebird as its dependencies", () => {
    const manifest = manifestOf(PACKAGE) as Manifest & { devDependencies?: Record<string, string> };
    expect(Object.keys(manifest.dependencies ?? {}).sort()).toEqual(["icebird", "kysely-basin"]);
    expect(Object.keys(manifest.peerDependencies ?? {}).sort()).toEqual([
      "@duckdb/node-api",
      "kysely",
      "kysely-duckdb",
      "zod",
    ]);
    expect(manifest.devDependencies?.zod).toBeDefined();
    expect(manifest.devDependencies?.kysely).toBeDefined();
  });

  it("pins icebird to an exact version, since its writes are experimental", () => {
    expect(manifestOf(PACKAGE).dependencies?.icebird).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("declares DuckDB as optional peers, so a Worker install never downloads the native engine", () => {
    const manifest = manifestOf(PACKAGE) as Manifest & {
      peerDependenciesMeta?: Record<string, { optional?: boolean }>;
      devDependencies?: Record<string, string>;
    };
    for (const name of ["@duckdb/node-api", "kysely-duckdb"]) {
      expect(manifest.peerDependenciesMeta?.[name]?.optional).toBe(true);
      expect(manifest.devDependencies?.[name]).toBeDefined();
    }
    const required = Object.keys(manifest.peerDependencies ?? {}).filter(
      (name) => manifest.peerDependenciesMeta?.[name]?.optional !== true,
    );
    expect(required.sort()).toEqual(["kysely", "zod"]);
  });
});
