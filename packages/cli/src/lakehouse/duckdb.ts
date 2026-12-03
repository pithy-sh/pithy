// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { PreconditionFailedError } from "@pithy-sh/core/src/error/pithyError";
import { packageDirFrom, packageInstalledFrom } from "../project/kitResolve";
import { detectPackageManager, type PackageManager } from "../project/packageManager";

/** The packages the local lakehouse runs on: DuckDB's Node API, and the Kysely dialect over it. */
export const DUCKDB_PACKAGES = ["@duckdb/node-api", "kysely-duckdb"] as const;

/** The package whose peer ranges the DuckDB packages are installed at. */
const BASIN = "@pithy-sh/basin";

/**
 * The range of each DuckDB package, as the project's installed `@pithy-sh/basin` declares it: the emulator under
 * `pithy dev` is basin's, so its ranges are the ones that work. A project with no basin installed is refused.
 */
export async function duckdbRanges(projectDir: string): Promise<Record<(typeof DUCKDB_PACKAGES)[number], string>> {
  const home = packageDirFrom(projectDir, BASIN);
  const manifest =
    home === null
      ? null
      : (JSON.parse(await readFile(join(home, "package.json"), "utf8")) as {
          peerDependencies?: Record<string, string>;
        });
  const ranges = DUCKDB_PACKAGES.map((pkg) => [pkg, manifest?.peerDependencies?.[pkg]] as const);
  if (ranges.some(([, range]) => range === undefined)) {
    throw new PreconditionFailedError({
      message: `${BASIN} is not installed, so the local lakehouse has no DuckDB range to install.`,
      action: `Run ${commandName("add")} lakehouse.`,
    });
  }
  return Object.fromEntries(ranges) as Record<(typeof DUCKDB_PACKAGES)[number], string>;
}

/** The DuckDB packages the project does not have installed. */
export function missingDuckdb(projectDir: string): string[] {
  return DUCKDB_PACKAGES.filter((pkg) => !packageInstalledFrom(projectDir, pkg));
}

/** The command that adds packages to the root `devDependencies`, in the project's package manager's words. */
export function devDependencyCommand(pm: PackageManager, specs: readonly string[]): string {
  const verb = { npm: "install --save-dev", pnpm: "add --save-dev", yarn: "add --dev", bun: "add --dev" }[pm];
  return `${pm} ${verb} ${specs.join(" ")}`;
}

/** Each DuckDB package with the range it is installed at, as an install command names it. */
export async function duckdbSpecs(projectDir: string): Promise<string[]> {
  const ranges = await duckdbRanges(projectDir);
  return DUCKDB_PACKAGES.map((pkg) => `${pkg}@${ranges[pkg]}`);
}

/**
 * Refuse a local lakehouse in a project without both DuckDB packages, naming the install command that adds them.
 * `pithy add lakehouse` writes them as root `devDependencies`; a project that dropped them, or composed lakehouse
 * by hand, is told the one command that puts them back.
 */
export async function requireDuckdb(projectDir: string): Promise<void> {
  const missing = missingDuckdb(projectDir);
  if (missing.length === 0) return;
  const command = devDependencyCommand(await detectPackageManager(projectDir), await duckdbSpecs(projectDir));
  throw new PreconditionFailedError({
    message: `The local lakehouse runs on DuckDB, and ${missing.join(" and ")} ${missing.length === 1 ? "is" : "are"} not installed.`,
    action: `Run \`${command}\` at the project root.`,
  });
}
