// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { SqlClient, SqlResult } from "@pithy-sh/basin/src/sql/client";
import { describe, expect, test } from "vitest";
import { countingDeleter, countSql } from "./countingDeleter";

function client(rows: Record<string, unknown>[]): SqlClient & { sent: string[] } {
  const sent: string[] = [];
  return {
    sent,
    query: async (sql) => {
      sent.push(sql);
      return { rows } as unknown as SqlResult;
    },
  };
}

describe("countSql", () => {
  test("matches each column as an escaped literal, and bounds the ingest day", () => {
    expect(countSql("analytics", "page_views__ab12", { equals: { tenant_id: "o'brien", score: -1 } })).toBe(
      `SELECT count(*) AS matched FROM "analytics"."page_views__ab12" WHERE "tenant_id" = 'o''brien' AND "score" = (-1)`,
    );
    expect(countSql("analytics", "t", { equals: {}, ingestBefore: new Date("2026-11-02T15:30:00.000Z") })).toBe(
      `SELECT count(*) AS matched FROM "analytics"."t" WHERE "__ingest_ts" < TIMESTAMP '2026-11-02T00:00:00.000Z'`,
    );
  });

  test("matches nothing when the filter names nothing, rather than counting the table", () => {
    expect(countSql("a", "t", { equals: {} })).toMatch(/WHERE FALSE$/);
  });
});

describe("countingDeleter", () => {
  test("answers the count as the rows deleted, touching no file and sending no commit", async () => {
    const sql = client([{ matched: 7 }]);
    expect(await countingDeleter(sql).deleteRows("a", "t", { equals: { tenant_id: "x" } })).toEqual({
      deletedRows: 7,
      deletedFiles: 0,
      rewrittenFiles: 0,
      attempts: 0,
    });
    expect(sql.sent).toHaveLength(1);
  });

  test("reads an empty answer as nothing matched", async () => {
    expect((await countingDeleter(client([])).deleteRows("a", "t", { equals: { x: 1 } })).deletedRows).toBe(0);
  });
});
