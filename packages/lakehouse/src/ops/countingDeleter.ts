// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { RowDeleter } from "@pithy-sh/basin/src/delete/deletes";
import { epochDay, type RowFilter } from "@pithy-sh/basin/src/iceberg/filter";
import type { SqlClient } from "@pithy-sh/basin/src/sql/client";
import { DAY } from "@pithy-sh/basin/src/table/define";
import { basinLiteral } from "kysely-basin/src/literal";

/** The hidden column every sink-created table carries, and the one an ingest bound reads. */
const INGEST_COLUMN = "__ingest_ts";

function quote(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

/** The count a deleter would remove from one physical table, as one Basin SQL statement. */
export function countSql(namespace: string, table: string, filter: RowFilter): string {
  const conditions = Object.entries(filter.equals).map(
    ([column, value]) => `${quote(column)} = ${basinLiteral(value)}`,
  );
  if (filter.ingestBefore !== undefined) {
    conditions.push(`${quote(INGEST_COLUMN)} < ${basinLiteral(new Date(epochDay(filter.ingestBefore) * DAY))}`);
  }
  if (conditions.length === 0) conditions.push("FALSE");
  return `SELECT count(*) AS matched FROM ${quote(namespace)}.${quote(table)} WHERE ${conditions.join(" AND ")}`;
}

/**
 * A deleter that deletes nothing: it counts the rows a delete would remove, one read-only query a version, and
 * answers that as the rows deleted, with no files touched and no commit sent. `--dry-run` runs `createDeletes` over
 * it, so a dry run and a real run choose the same versions to reach and the same ones to pass over. A table that is
 * not there answers Basin's not found, as the real deleter does.
 */
export function countingDeleter(sql: SqlClient): RowDeleter {
  return {
    async deleteRows(namespace, table, filter) {
      const result = await sql.query(countSql(namespace, table, filter));
      const matched = Number((result.rows[0] as { matched?: unknown } | undefined)?.matched ?? 0);
      return { deletedRows: matched, deletedFiles: 0, rewrittenFiles: 0, attempts: 0 };
    },
  };
}
