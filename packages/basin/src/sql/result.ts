// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/**
 * A result column's type, as Basin describes it.
 *
 * A query describes each column with an object, `{ type: { name, … }, nullable }`. `EXPLAIN` describes
 * its one `plan` column with the bare string `"Utf8"`. Both are accepted.
 */
export const ColumnDescriptor = z
  .union([
    z.string().describe("A bare Arrow type name, as EXPLAIN sends it."),
    z.looseObject({
      type: z
        .looseObject({ name: z.string().describe("The column's type name, such as string, int64 or timestamp.") })
        .describe("The column's type, with any parameters Basin adds, such as a timestamp's time_unit."),
      nullable: z.boolean().describe("Whether the column can hold NULL."),
    }),
  ])
  .describe("How Basin describes one result column's type.");
export type ColumnDescriptor = z.infer<typeof ColumnDescriptor>;

/** One result column. */
export const QueryColumn = z
  .looseObject({
    name: z.string().describe("The column's name, as the query spelled it."),
    descriptor: ColumnDescriptor,
  })
  .describe("One column of a Basin SQL result.");
export type QueryColumn = z.infer<typeof QueryColumn>;

const Count = z.number().int().nonnegative();

/** What one query cost. `bytes_scanned` is what Basin SQL bills on. */
export const QueryMetrics = z
  .looseObject({
    bytes_scanned: Count.describe("Bytes read from R2 to answer the query."),
    files_scanned: Count.optional().describe("Data files read."),
    r2_requests_count: Count.optional().describe("R2 requests made."),
    cache_hits: Count.optional().describe("Reads answered from Basin's cache."),
  })
  .describe("What one Basin SQL query read.");
export type QueryMetrics = z.infer<typeof QueryMetrics>;

/**
 * The `result` of a successful Basin SQL query, with exactly the four keys Basin sends.
 *
 * Strict, so a key Basin starts sending fails validation instead of passing unread. `rows` is an array of
 * objects keyed by column name. Basin sends timestamps as strings with microseconds and `Z`, and int64
 * as a JSON number.
 */
export const QueryResultBody = z
  .strictObject({
    request_id: z.string().describe("Basin's id for the query, for support."),
    schema: z.array(QueryColumn).describe("The result's columns, in order. Kept when there are no rows."),
    rows: z.array(z.record(z.string(), z.unknown())).describe("The rows, each keyed by column name."),
    metrics: QueryMetrics,
  })
  .describe("A successful Basin SQL query's result.");
export type QueryResultBody = z.infer<typeof QueryResultBody>;
