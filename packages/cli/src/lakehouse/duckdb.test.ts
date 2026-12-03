// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { DUCKDB_PACKAGES, devDependencyCommand, duckdbRanges, missingDuckdb, requireDuckdb } from "./duckdb";

async function project(installed: Record<string, Record<string, unknown>>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-duckdb-"));
  await writeFile(join(dir, "package.json"), JSON.stringify({ name: "shop", private: true }));
  for (const [name, manifest] of Object.entries(installed)) {
    await mkdir(join(dir, "node_modules", name), { recursive: true });
    await writeFile(join(dir, "node_modules", name, "package.json"), JSON.stringify({ name, ...manifest }));
  }
  return dir;
}

const basin = {
  "@pithy-sh/basin": { peerDependencies: { "@duckdb/node-api": "^1.5.6-r.2", "kysely-duckdb": "^0.4.0", zod: "^4" } },
};

describe("duckdbRanges", () => {
  test("reads each package's range from the @pithy-sh/basin the project installed", async () => {
    expect(await duckdbRanges(await project(basin))).toEqual({
      "@duckdb/node-api": "^1.5.6-r.2",
      "kysely-duckdb": "^0.4.0",
    });
  });

  test("refuses a project with no @pithy-sh/basin, naming the add that installs it", async () => {
    const refused = await duckdbRanges(await project({})).catch((error) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.action).toContain("add lakehouse");
  });
});

describe("missingDuckdb", () => {
  test("names each package the project does not have", async () => {
    expect(missingDuckdb(await project(basin))).toEqual([...DUCKDB_PACKAGES]);
    expect(missingDuckdb(await project({ ...basin, "kysely-duckdb": {} }))).toEqual(["@duckdb/node-api"]);
    expect(missingDuckdb(await project({ ...basin, "kysely-duckdb": {}, "@duckdb/node-api": {} }))).toEqual([]);
  });
});

describe("devDependencyCommand", () => {
  test("is each package manager's own dev install", () => {
    const specs = ["@duckdb/node-api@^1.5.6-r.2", "kysely-duckdb@^0.4.0"];
    expect(devDependencyCommand("bun", specs)).toBe("bun add --dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0");
    expect(devDependencyCommand("npm", specs)).toBe(
      "npm install --save-dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0",
    );
    expect(devDependencyCommand("pnpm", specs)).toBe(
      "pnpm add --save-dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0",
    );
    expect(devDependencyCommand("yarn", specs)).toBe("yarn add --dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0");
  });
});

describe("requireDuckdb", () => {
  test("refuses with the install command as its action line when a package is missing", async () => {
    const dir = await project(basin);
    await writeFile(join(dir, "bun.lock"), "{}");
    const refused = await requireDuckdb(dir).catch((error) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload).toMatchObject({
      code: "core/precondition_failed",
      action: "Run `bun add --dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0` at the project root.",
    });
  });

  test("passes once both are installed", async () => {
    await expect(
      requireDuckdb(await project({ ...basin, "kysely-duckdb": {}, "@duckdb/node-api": {} })),
    ).resolves.toBeUndefined();
  });
});
