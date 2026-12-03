// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { addLocalDevDependencies } from "./localDevDependencies";

async function project(manifest: Record<string, unknown>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-dev-deps-"));
  await writeFile(join(dir, "package.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  await mkdir(join(dir, "node_modules", "@pithy-sh", "basin"), { recursive: true });
  await writeFile(
    join(dir, "node_modules", "@pithy-sh", "basin", "package.json"),
    JSON.stringify({
      name: "@pithy-sh/basin",
      peerDependencies: { "@duckdb/node-api": "^1.5.6-r.2", "kysely-duckdb": "^0.4.0", zod: "^4.0.16" },
    }),
  );
  return dir;
}

describe("addLocalDevDependencies", () => {
  test("adds both DuckDB packages as root devDependencies at basin's ranges, sorted, then syncs the lockfile", async () => {
    const dir = await project({
      name: "shop",
      private: true,
      devDependencies: { wrangler: "^4.0.0", "@biomejs/biome": "2" },
    });
    const synced: string[] = [];
    const notes = await addLocalDevDependencies({
      projectDir: dir,
      capability: "lakehouse",
      sync: async (at) => void synced.push(at),
    });
    const manifest = JSON.parse(await readFile(join(dir, "package.json"), "utf8")) as {
      devDependencies: Record<string, string>;
      dependencies?: unknown;
    };
    expect(manifest.devDependencies).toEqual({
      "@biomejs/biome": "2",
      "@duckdb/node-api": "^1.5.6-r.2",
      "kysely-duckdb": "^0.4.0",
      wrangler: "^4.0.0",
    });
    expect(Object.keys(manifest.devDependencies)).toEqual([
      "@biomejs/biome",
      "@duckdb/node-api",
      "kysely-duckdb",
      "wrangler",
    ]);
    expect(manifest.dependencies).toBeUndefined();
    expect(synced).toEqual([dir]);
    expect(notes).toEqual([
      "Added @duckdb/node-api@^1.5.6-r.2 and kysely-duckdb@^0.4.0 to devDependencies, for the local lakehouse pithy dev runs.",
    ]);
  });

  test("is a no-op on a rerun, and leaves a range the project chose alone", async () => {
    const dir = await project({
      name: "shop",
      dependencies: { "kysely-duckdb": "0.4.1" },
      devDependencies: { "@duckdb/node-api": "1.5.6-r.2" },
    });
    const before = await readFile(join(dir, "package.json"), "utf8");
    const synced: string[] = [];
    expect(
      await addLocalDevDependencies({
        projectDir: dir,
        capability: "lakehouse",
        sync: async (at) => void synced.push(at),
      }),
    ).toEqual([]);
    expect(await readFile(join(dir, "package.json"), "utf8")).toBe(before);
    expect(synced).toEqual([]);
  });

  test("adds nothing for a capability with no local development packages", async () => {
    const dir = await project({ name: "shop" });
    expect(await addLocalDevDependencies({ projectDir: dir, capability: "auth" })).toEqual([]);
  });
});
