// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = import.meta.dirname;
const PACKAGE = join(SRC, "..");

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".ts"))
    .map((path) => join(dir, path));

/** Every module specifier a file imports or re-exports, static or dynamic. */
function specifiers(source: string): string[] {
  const found: string[] = [];
  const patterns = [/\bfrom\s*["']([^"']+)["']/g, /\bimport\s*["']([^"']+)["']/g, /\bimport\s*\(\s*["']([^"']+)["']/g];
  for (const pattern of patterns) for (const match of source.matchAll(pattern)) found.push(match[1] as string);
  return found;
}

const files = sourceFiles(SRC);
const shipped = files.filter((file) => !file.endsWith(".test.ts"));

describe("kysely-basin stands alone", () => {
  it("finds its own source", () => {
    expect(shipped.length).toBeGreaterThan(5);
  });

  it("imports nothing from @pithy-sh/*, in source or tests", () => {
    const offenders = files.flatMap((file) =>
      specifiers(readFileSync(file, "utf8"))
        .filter((specifier) => specifier.startsWith("@pithy-sh/"))
        .map((specifier) => `${relative(PACKAGE, file)} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("imports only kysely and its own modules in what it ships", () => {
    const offenders = shipped.flatMap((file) =>
      specifiers(readFileSync(file, "utf8"))
        .filter((specifier) => specifier !== "kysely" && !specifier.startsWith("./") && !specifier.startsWith("../"))
        .map((specifier) => `${relative(PACKAGE, file)} imports ${specifier}`),
    );
    expect(offenders).toEqual([]);
  });

  it("makes no HTTP call: no fetch, no XMLHttpRequest, no WebSocket", () => {
    const offenders = shipped.filter((file) =>
      /\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket|\bRequest\s*\(/.test(readFileSync(file, "utf8")),
    );
    expect(offenders.map((file) => relative(PACKAGE, file))).toEqual([]);
  });

  it("declares no @pithy-sh/* package as a dependency or peer", () => {
    const manifest = JSON.parse(readFileSync(join(PACKAGE, "package.json"), "utf8")) as {
      dependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
    };
    const declared = [...Object.keys(manifest.dependencies ?? {}), ...Object.keys(manifest.peerDependencies ?? {})];
    expect(declared.filter((name) => name.startsWith("@pithy-sh/"))).toEqual([]);
    expect(manifest.peerDependencies).toEqual({ kysely: expect.any(String) });
  });
});
