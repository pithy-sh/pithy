// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { commandName } from "@pithy-sh/core/src/cli/command";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { DUCKDB_PACKAGES, devDependencyCommand, duckdbSpecs, missingDuckdb } from "../lakehouse/duckdb";
import { composedLakehouses } from "../lakehouse/project";
import { resolveWorkersFor } from "../project/composeFor";
import { detectPackageManager } from "../project/packageManager";

/**
 * **Can `pithy dev` run this project's lakehouses locally?** It runs each one on DuckDB in its supervisor, from the
 * project's own `@duckdb/node-api` and `kysely-duckdb`, and refuses to start without them. A project whose Workers
 * compose no lakehouse needs neither.
 */
export interface LocalLakehouseCheck {
  /** `missing` when a lakehouse is composed and a DuckDB package is not installed. */
  state: "ok" | "missing" | "not-composed" | "could-not-check";
  /** The DuckDB packages not installed. */
  missing: string[];
  /** The install command that adds them, at the ranges `@pithy-sh/basin` declares, or `null` when nothing is missing. */
  command: string | null;
}

/** What the check reads, every one defaulted to the real one. */
export interface LocalLakehouseDeps {
  readonly composes?: (projectDir: string) => Promise<boolean>;
  readonly missing?: (projectDir: string) => string[];
  readonly command?: (projectDir: string, missing: readonly string[]) => Promise<string>;
}

const composesDefault = async (projectDir: string): Promise<boolean> =>
  composedLakehouses(await resolveWorkersFor(LOCAL_ENVIRONMENT, { projectDir })).size > 0;

/** The install command for both packages, at basin's ranges when basin is installed and bare otherwise. */
async function commandDefault(projectDir: string): Promise<string> {
  const specs = await duckdbSpecs(projectDir).catch(() => [...DUCKDB_PACKAGES]);
  return devDependencyCommand(await detectPackageManager(projectDir), specs);
}

/** Whether the project can run its lakehouses under `pithy dev`. Reads files and each Worker's `pithy.config.ts`. */
export async function checkLocalLakehouse(
  projectDir: string,
  deps: LocalLakehouseDeps = {},
): Promise<LocalLakehouseCheck> {
  if (!(await (deps.composes ?? composesDefault)(projectDir)))
    return { state: "not-composed", missing: [], command: null };
  const missing = (deps.missing ?? missingDuckdb)(projectDir);
  if (missing.length === 0) return { state: "ok", missing: [], command: null };
  return { state: "missing", missing, command: await (deps.command ?? commandDefault)(projectDir, missing) };
}

/** One sentence per finding. Nothing for a check that passed or a project with no lakehouse. */
export function describeLocalLakehouse(check: LocalLakehouseCheck): string[] {
  if (check.state === "could-not-check")
    return ["Could not check whether DuckDB is installed for the local lakehouse."];
  if (check.state !== "missing") return [];
  return [
    `${check.missing.join(" and ")} ${check.missing.length === 1 ? "is" : "are"} not installed. Run \`${check.command}\`.`,
  ];
}

/** The remedy line under the findings. */
export const LOCAL_LAKEHOUSE_ACTION = `${commandName("dev")} runs each lakehouse on DuckDB, and refuses to start without both packages.`;
