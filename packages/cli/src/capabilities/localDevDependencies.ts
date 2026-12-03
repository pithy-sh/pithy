// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { duckdbRanges } from "../lakehouse/duckdb";
import { writeFileAtomic } from "../project/atomic";
import { syncLockfile } from "../project/packageManager";
import type { LockfileSync } from "../project/rootConfigImports";

/**
 * The root `devDependencies` a capability needs for local development alone, by capability, each read at the range
 * the installed kit declares. Lakehouse's emulator runs DuckDB in the `pithy dev` supervisor, never in a Worker, so
 * `@duckdb/node-api` and `kysely-duckdb` are the project's dev tools and never a Worker's dependencies.
 */
const LOCAL_DEV_DEPENDENCIES: Readonly<Record<string, (projectDir: string) => Promise<Record<string, string>>>> = {
  lakehouse: duckdbRanges,
};

interface RootManifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [key: string]: unknown;
}

/**
 * Write the capability's local development packages into the root `package.json` as `devDependencies`, each one the
 * project does not already declare, then bring the lockfile in step. Answers the notes to print: none for a
 * capability that needs nothing, or a rerun that finds everything declared.
 */
export async function addLocalDevDependencies(options: {
  readonly projectDir: string;
  readonly capability: string;
  readonly sync?: LockfileSync;
}): Promise<string[]> {
  const source = LOCAL_DEV_DEPENDENCIES[options.capability];
  if (source === undefined) return [];
  const ranges = await source(options.projectDir);
  const path = join(options.projectDir, "package.json");
  const manifest = JSON.parse(await readFile(path, "utf8")) as RootManifest;
  const declared = { ...(manifest.dependencies ?? {}), ...(manifest.devDependencies ?? {}) };
  const added = Object.entries(ranges).filter(([pkg]) => declared[pkg] === undefined);
  if (added.length === 0) return [];
  manifest.devDependencies = Object.fromEntries(
    [...Object.entries(manifest.devDependencies ?? {}), ...added].sort(([a], [b]) => a.localeCompare(b)),
  );
  await writeFileAtomic(path, `${JSON.stringify(manifest, null, 2)}\n`);
  await (options.sync ?? syncLockfile)(options.projectDir);
  return [
    `Added ${added.map(([pkg, range]) => `${pkg}@${range}`).join(" and ")} to devDependencies, for the local ${options.capability} ${commandName("dev")} runs.`,
  ];
}
