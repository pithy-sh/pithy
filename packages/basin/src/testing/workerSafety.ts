// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * The source scan that holds a package's Worker entries away from DuckDB. A test globs its package's sources raw and
 * hands them here, so `@pithy-sh/basin` and `@pithy-sh/lakehouse` are held by one reading of an import.
 */

/** Raw sources by path, `./dir/file.ts`, as `import.meta.glob` keys them. */
export type Sources = Readonly<Record<string, string>>;

/** Specifiers no Worker entry may reach. */
export const NATIVE = (specifier: string): boolean => specifier.startsWith("@duckdb/") || specifier === "kysely-duckdb";

/** The source with every comment blanked, so a module that discusses an import is not read as making one. */
export function code(source: string): string {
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
export function specifiers(source: string): string[] {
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
 * A relative specifier as a key of `sources`, or `undefined` when it names no source. Bundler resolution, the
 * repo's, takes `./x`, `./x.ts` and `./x.js` all to `x.ts`, so each is followed.
 */
export function resolveIn(sources: Sources, from: string, specifier: string): string | undefined {
  const parts = from.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  const base = parts.join("/");
  return [`${base}.ts`, `${base}/index.ts`, base, base.replace(/\.js$/, ".ts")].find((path) => path in sources);
}

/** Every source reachable from the given entries, following relative imports. */
export function reachableIn(sources: Sources, entries: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
  while (queue.length > 0) {
    const path = queue.pop() as string;
    if (seen.has(path)) continue;
    seen.add(path);
    for (const specifier of specifiers(sources[path] as string)) {
      if (!specifier.startsWith(".")) continue;
      const target = resolveIn(sources, path, specifier);
      if (target !== undefined) queue.push(target);
    }
  }
  return seen;
}
