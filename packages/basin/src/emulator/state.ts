// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { join, resolve } from "node:path";
import { BasinError } from "../error";

/** Where the emulator keeps its DuckDB files. With none of these, beside wrangler's own local stores. */
export interface StateLocation {
  /** The project the emulator serves. Default: the working directory. */
  readonly projectRoot?: string;
  /** The directory passed to wrangler's `--persist-to`. The files go in `<persistTo>/v3/basin/`. */
  readonly persistTo?: string;
  /** A directory used as it is, over both. */
  readonly path?: string;
}

function named(value: string | undefined, what: string): string | undefined {
  if (value !== undefined && value.trim() === "")
    throw new BasinError("refused", `${what} is empty. Name a directory.`);
  return value;
}

/**
 * The directory the emulator writes to: `<projectRoot>/.wrangler/state/v3/basin/` by default, beside
 * wrangler's `v3/d1` and its other local stores, `<persistTo>/v3/basin/` when wrangler is given a
 * `--persist-to`, or an explicit path. A relative path is read from the project root.
 */
export function statePath(location: StateLocation, cwd: string = process.cwd()): string {
  const root = resolve(cwd, named(location.projectRoot, "projectRoot") ?? ".");
  const path = named(location.path, "path");
  if (path !== undefined) return resolve(root, path);
  const persistTo = named(location.persistTo, "persistTo");
  if (persistTo !== undefined) return join(resolve(root, persistTo), "v3", "basin");
  return join(root, ".wrangler", "state", "v3", "basin");
}
