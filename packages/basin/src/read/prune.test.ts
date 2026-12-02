// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { CamelCasePlugin, Kysely } from "kysely";
import { BasinDialect } from "kysely-basin";
import { BasinQueryCompiler } from "kysely-basin/src/compiler";
import { describe, expect, it } from "vitest";
import { gameEvents, manifest } from "../testing/exampleTables";
import { pruneMissing } from "./prune";
import { readTargets } from "./targets";
import { VersionUnionPlugin } from "./union";

const OLDER = "game_events__a3f1aaaa";
const NEWER = "game_events__9c2d9999";
const versionTables = new Set([OLDER, NEWER]);

function unionQuery() {
  const db = new Kysely<Record<string, Record<string, unknown>>>({
    dialect: new BasinDialect({ execute: async () => ({ rows: [] }) }),
    plugins: [new CamelCasePlugin(), new VersionUnionPlugin({ targets: readTargets([gameEvents], manifest) })],
  });
  return db.selectFrom("gameEvents").select("playerId").compile();
}

function pruned(missing: readonly string[]): string {
  const compiled = unionQuery();
  const node = pruneMissing(compiled.query, versionTables, (table) => missing.includes(table));
  return new BasinQueryCompiler().compileQuery(node as typeof compiled.query, compiled.queryId).sql;
}

describe("pruneMissing", () => {
  it("takes a missing version's branch out of its union", () => {
    const text = pruned([NEWER]);
    expect(text).not.toContain("union all");
    expect(text).toContain(OLDER);
    expect(text).not.toContain(NEWER);
  });

  it("keeps the newest branch when every branch is missing, so the query still fails as Basin reports it", () => {
    const text = pruned([OLDER, NEWER]);
    expect(text).not.toContain("union all");
    expect(text).toContain(NEWER);
    expect(text).not.toContain(OLDER);
  });

  it("returns the node unchanged when nothing is missing", () => {
    const compiled = unionQuery();
    expect(pruneMissing(compiled.query, versionTables, () => false)).toBe(compiled.query);
  });
});
