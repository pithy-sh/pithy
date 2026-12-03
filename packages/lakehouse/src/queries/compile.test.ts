// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { gameEvents, manifest, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { describe, expect, test } from "vitest";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, withLockEntry } from "../lock/lockfile";
import { createLakehouse } from "../runtime/createLakehouse";
import { type AnyTables, compileSpec } from "./compile";
import { ParameterDeclarations } from "./declarations";
import { bindArguments } from "./parameters";
import { QuerySpec } from "./spec";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, gameEvents] });
const lock = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", {
  accountId: ACCOUNT,
  bucket: BUCKET,
  prefix: "shop_prod_analytics",
  versions: manifest,
});
const db = createLakehouse({ ENVIRONMENT: "prod" }, analytics, { lock, token: async () => "t" })
  .db as unknown as Kysely<AnyTables>;

const parameters = ParameterDeclarations.parse({
  tenantId: { type: "string", description: "The site.", bind: "organization" },
  from: { type: "timestamp", description: "From." },
  to: { type: "timestamp", description: "To." },
  pageType: { type: "string", description: "The kind of page." },
});
const spec = QuerySpec.parse({
  from: "pageViews",
  select: [
    { kind: "column", column: "page" },
    { kind: "aggregate", fn: "count", as: "views" },
  ],
  where: [
    { column: "tenantId", op: "=", value: { param: "tenantId" } },
    { column: "occurredAt", op: ">=", value: { param: "from" } },
    { column: "occurredAt", op: "<", value: { param: "to" } },
    { column: "pageType", op: "=", value: { param: "pageType" } },
  ],
  groupBy: ["page"],
  orderBy: [{ by: "views", direction: "desc" }],
  limit: 5,
});
const body = { from: "2026-11-01T00:00:00Z", to: "2026-11-02T00:00:00Z", pageType: "pricing" };
const caller = { id: "user-1", organizationId: "site-1" };

function codeOf(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : String(error);
  }
  throw new Error("expected a refusal");
}

describe("compileSpec", () => {
  test("compiles to one Basin SQL string with every value inlined and none left as a parameter", () => {
    const compiled = compileSpec(db, spec, bindArguments(parameters, body, caller)).compile();
    expect(compiled.parameters).toEqual([]);
    expect(compiled.sql).toContain(`"tenant_id" = 'site-1'`);
    expect(compiled.sql).toContain(`"occurred_at" >= TIMESTAMP '2026-11-01T00:00:00.000Z'`);
    expect(compiled.sql).toContain(`"page_type" = 'pricing'`);
    expect(compiled.sql).toContain("count(*)");
    expect(compiled.sql).toMatch(/limit 5$/);
  });

  test("inlines a hostile string through the literal encoder: every quote doubled, the literal never ended", () => {
    const hostile = "x' OR '1'='1'; --";
    const sql = compileSpec(db, spec, bindArguments(parameters, { ...body, pageType: hostile }, caller)).compile().sql;
    expect(sql).toContain(`"page_type" = 'x'' OR ''1''=''1''; --'`);
    expect(sql).not.toContain(`'x' OR`);
  });

  test("selects each aggregate under its name", () => {
    const aggregates = QuerySpec.parse({
      ...spec,
      select: [
        { kind: "column", column: "page" },
        { kind: "aggregate", fn: "countDistinct", column: "sessionId", as: "sessions" },
        { kind: "aggregate", fn: "count", column: "referrerHost", as: "referred" },
        { kind: "aggregate", fn: "min", column: "occurredAt", as: "first" },
        { kind: "aggregate", fn: "max", column: "occurredAt", as: "last" },
      ],
      orderBy: [],
    });
    const sql = compileSpec(db, aggregates, bindArguments(parameters, body, caller)).compile().sql;
    expect(sql).toContain(`count(distinct "session_id") as "sessions"`);
    expect(sql).toContain(`count("referrer_host") as "referred"`);
    expect(sql).toContain(`min("occurred_at") as "first"`);
    expect(sql).toContain(`max("occurred_at") as "last"`);
  });

  test("returns a parameter's value as an inlined literal under its name", () => {
    const daily = QuerySpec.parse({
      ...spec,
      select: [...spec.select, { kind: "parameter", param: "from", as: "day" }],
    });
    const compiled = compileSpec(db, daily, bindArguments(parameters, body, caller)).compile();
    expect(compiled.parameters).toEqual([]);
    expect(compiled.sql).toContain(`TIMESTAMP '2026-11-01T00:00:00.000Z' as "day"`);
  });

  test("a guarded table missing its tenant filter is refused before anything is sent", () => {
    const unbound = QuerySpec.parse({ ...spec, where: spec.where.filter((each) => each.column !== "tenantId") });
    expect(codeOf(() => compileSpec(db, unbound, bindArguments(parameters, body, caller)).compile())).toBe(
      "lakehouse/query_refused",
    );
  });

  test("a guarded table missing a time bound is refused before anything is sent", () => {
    const open = QuerySpec.parse({ ...spec, where: spec.where.filter((each) => each.op !== "<") });
    expect(codeOf(() => compileSpec(db, open, bindArguments(parameters, body, caller)).compile())).toBe(
      "lakehouse/query_refused",
    );
  });

  test("an unguarded table runs with no tenant filter", () => {
    const games = QuerySpec.parse({
      from: "gameEvents",
      select: [{ kind: "aggregate", fn: "sum", column: "score", as: "total" }],
    });
    expect(compileSpec(db, games, {}).compile().sql).toContain(`sum("score") as "total"`);
  });
});
