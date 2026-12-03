// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { gameEvents, pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { checkSpec } from "./check";
import { ParameterDeclarations } from "./declarations";
import { QuerySpec, selectedName } from "./spec";

const tables = [pageViews, gameEvents];
const parameters = ParameterDeclarations.parse({
  tenantId: { type: "string", description: "The site.", bind: "organization" },
  from: { type: "timestamp", description: "From." },
  to: { type: "timestamp", description: "To." },
});

const topPages = QuerySpec.parse({
  from: "pageViews",
  select: [
    { kind: "column", column: "page" },
    { kind: "aggregate", fn: "countDistinct", column: "sessionId", as: "sessions" },
  ],
  where: [
    { column: "tenantId", op: "=", value: { param: "tenantId" } },
    { column: "occurredAt", op: ">=", value: { param: "from" } },
    { column: "occurredAt", op: "<", value: { param: "to" } },
  ],
  groupBy: ["page"],
  orderBy: [{ by: "sessions", direction: "desc" }],
  limit: 10,
});

function refusal(work: () => unknown): string {
  try {
    work();
  } catch (error) {
    return error instanceof PithyError ? `${error.payload.code}: ${error.payload.message}` : String(error);
  }
  throw new Error("expected a refusal");
}

describe("QuerySpec", () => {
  test("defaults the optional lists and refuses an unknown key", () => {
    const spec = QuerySpec.parse({ from: "pageViews", select: [{ kind: "column", column: "page" }] });
    expect(spec).toMatchObject({ where: [], groupBy: [], orderBy: [] });
    expect(QuerySpec.safeParse({ ...spec, sql: "select 1" }).success).toBe(false);
  });

  test("takes a value only as a parameter reference, never a literal", () => {
    const literal = {
      from: "pageViews",
      select: [{ kind: "column", column: "page" }],
      where: [{ column: "page", op: "=", value: "/pricing" }],
    };
    expect(QuerySpec.safeParse(literal).success).toBe(false);
  });

  test("refuses a name that could carry SQL", () => {
    const hostile = { from: "pageViews", select: [{ kind: "column", column: 'page" from x --' }] };
    expect(QuerySpec.safeParse(hostile).success).toBe(false);
  });

  test("caps the limit", () => {
    expect(QuerySpec.safeParse({ ...topPages, limit: 10_001 }).success).toBe(false);
  });
});

describe("selectedName", () => {
  test("is the alias, or the column's own name", () => {
    expect(topPages.select.map(selectedName)).toEqual(["page", "sessions"]);
  });
});

describe("checkSpec", () => {
  test("accepts a query over the lakehouse's own tables and declared parameters, and returns its table", () => {
    expect(checkSpec(topPages, tables, parameters)).toBe(pageViews);
  });

  test("refuses a table the lakehouse does not have", () => {
    expect(refusal(() => checkSpec({ ...topPages, from: "orders" }, tables, parameters))).toMatch(
      /^lakehouse\/invalid_query: .*no table named orders/,
    );
  });

  test("refuses a column the table does not have, wherever it appears", () => {
    const where = { ...topPages, where: [{ column: "price", op: "=" as const, value: { param: "from" } }] };
    expect(refusal(() => checkSpec(where, tables, parameters))).toMatch(/no column named price/);
    expect(refusal(() => checkSpec({ ...topPages, groupBy: ["page", "price"] }, tables, parameters))).toMatch(
      /no column named price/,
    );
  });

  test("refuses a filter naming a parameter the query does not declare", () => {
    const where = [{ column: "page", op: "=" as const, value: { param: "pageType" } }];
    expect(refusal(() => checkSpec({ ...topPages, where }, tables, parameters))).toMatch(/does not declare/);
  });

  test("refuses two selections with one name, and an ordering key it does not return", () => {
    const twice = {
      ...topPages,
      select: [...topPages.select, { kind: "aggregate" as const, fn: "count" as const, as: "sessions" }],
    };
    expect(refusal(() => checkSpec(twice, tables, parameters))).toMatch(/both named sessions/);
    expect(
      refusal(() => checkSpec({ ...topPages, orderBy: [{ by: "views", direction: "desc" }] }, tables, parameters)),
    ).toMatch(/does not return/);
  });

  test("refuses an aggregate other than count with no column", () => {
    const select = [{ kind: "aggregate" as const, fn: "sum" as const, as: "total" }];
    expect(refusal(() => checkSpec({ ...topPages, select, groupBy: [], orderBy: [] }, tables, parameters))).toMatch(
      /sum needs a column/,
    );
  });

  test("refuses a plain column beside an aggregate unless the query groups on it", () => {
    expect(refusal(() => checkSpec({ ...topPages, groupBy: [] }, tables, parameters))).toMatch(/must group on it/);
  });

  test("returns a declared parameter's value beside an aggregate with no grouping on it", () => {
    const select = [...topPages.select, { kind: "parameter" as const, param: "from", as: "day" }];
    expect(checkSpec({ ...topPages, select }, tables, parameters)).toBe(pageViews);
    expect(selectedName({ kind: "parameter", param: "from", as: "day" })).toBe("day");
  });

  test("refuses a returned parameter the query does not declare", () => {
    const select = [...topPages.select, { kind: "parameter" as const, param: "since", as: "day" }];
    expect(refusal(() => checkSpec({ ...topPages, select }, tables, parameters))).toMatch(/names since/);
  });
});
