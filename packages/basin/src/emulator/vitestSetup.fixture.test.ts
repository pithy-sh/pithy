// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { TestProject } from "vitest/node";
import { pageViews } from "../testing/exampleTables";
import type { VersionManifest } from "../versions/manifest";
import { type EmulatorSqlOptions, startBasinEmulator } from "./emulator";

declare module "vitest" {
  export interface ProvidedContext {
    basin: { sql: EmulatorSqlOptions; versions: VersionManifest };
  }
}

/**
 * The workers project's `globalSetup`, and the one the README shows: start a throwaway local Basin in
 * Node, sync the tables, and hand the Worker tests what they need to reach it. Its return stops it.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const emulator = await startBasinEmulator({ ephemeral: true });
  const versions = await emulator.sync([pageViews]);
  project.provide("basin", { sql: emulator.sql, versions });
  return () => emulator.close();
}
