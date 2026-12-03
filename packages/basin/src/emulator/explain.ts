// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type DuckDBConnection, VARCHAR } from "@duckdb/node-api";
import { quoteIdentifier } from "./columns";

/** Basin's JSON explain, which DuckDB's parser does not read: `EXPLAIN FORMAT JSON <query>`. */
const EXPLAIN_FORMAT_JSON = /^\s*explain\s+format\s+json\s+/i;

/** The query an `EXPLAIN FORMAT JSON` statement explains, or `undefined` when the statement is not one. */
export function explainedQuery(sql: string): string | undefined {
  const match = EXPLAIN_FORMAT_JSON.exec(sql);
  return match === null ? undefined : sql.slice(match[0].length);
}

/** One operator of DuckDB's `EXPLAIN (FORMAT JSON)` plan. */
export interface DuckDBPlanNode {
  readonly name: string;
  readonly children?: readonly DuckDBPlanNode[];
  readonly extra_info?: Readonly<Record<string, unknown>>;
}

/** A node of the plan the emulator answers with, shaped as Basin's: a scan is a `DataSourceExec`. */
type PlanNode = Record<string, unknown>;

/** Bytes a value of each fixed-width DuckDB type takes. A type not here is measured from the table's rows. */
const FIXED_WIDTHS: Readonly<Record<string, number>> = {
  BOOLEAN: 1,
  INTEGER: 4,
  FLOAT: 4,
  BIGINT: 8,
  DOUBLE: 8,
  TIMESTAMP: 8,
  "TIMESTAMP WITH TIME ZONE": 8,
};

function projections(info: Readonly<Record<string, unknown>>): string[] {
  const value = info.Projections;
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((each): each is string => typeof each === "string") : [];
}

/** `namespace` and `table` from DuckDB's `database.namespace.table`. */
function tableOf(qualified: string): { namespace: string; table: string } | undefined {
  const parts = qualified.split(".");
  if (parts.length < 2) return undefined;
  return { namespace: parts.at(-2) as string, table: parts.at(-1) as string };
}

/**
 * The average bytes a row of one table holds across some of its columns: a fixed-width column by its type, any
 * other by the average length of its values as text.
 */
async function averageWidth(
  connection: DuckDBConnection,
  namespace: string,
  table: string,
  columns: readonly string[],
): Promise<number> {
  const typed = await connection.runAndReadAll(
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2",
    [namespace, table],
  );
  const types = new Map(typed.getRowObjects().map((row) => [String(row.column_name), String(row.data_type)]));
  let fixed = 0;
  const measured: string[] = [];
  for (const column of columns) {
    const type = types.get(column);
    if (type === undefined) continue;
    const width = FIXED_WIDTHS[type];
    if (width !== undefined) fixed += width;
    else measured.push(`coalesce(strlen(CAST(${quoteIdentifier(column)} AS VARCHAR)), 0)`);
  }
  if (measured.length === 0) return fixed;
  const from = `${quoteIdentifier(namespace)}.${quoteIdentifier(table)}`;
  const reader = await connection.runAndReadAll(`SELECT avg(${measured.join(" + ")}) AS width FROM ${from}`);
  return fixed + Number(reader.getRowObjects()[0]?.width ?? 0);
}

/** How many bytes a row of a table holds across some of its columns, on average. */
export type RowWidth = (namespace: string, table: string, columns: readonly string[]) => Promise<number>;

interface Walk {
  scans: number;
  empty: boolean;
}

async function planNode(node: DuckDBPlanNode, widthOf: RowWidth, walk: Walk): Promise<PlanNode> {
  const info = node.extra_info ?? {};
  if (node.name === "EMPTY_RESULT") walk.empty = true;
  if (node.name === "SEQ_SCAN" && typeof info.Table === "string") {
    const target = tableOf(info.Table);
    const columns = projections(info);
    const estimated = Number(info["Estimated Cardinality"]);
    const rows = Number.isFinite(estimated) ? estimated : 0;
    const width = target === undefined ? 0 : await widthOf(target.namespace, target.table, columns);
    walk.scans += 1;
    const scan: PlanNode = {
      name: "DataSourceExec",
      table: target === undefined ? info.Table : `${target.namespace}.${target.table}`,
      projection: columns,
      rows_estimate: rows,
      bytes: Math.round(rows * width),
    };
    if (typeof info.Filters === "string") scan.predicate = info.Filters;
    return scan;
  }
  const children: PlanNode[] = [];
  for (const child of node.children ?? []) children.push(await planNode(child, widthOf, walk));
  return children.length === 0 ? { name: node.name } : { name: node.name, children };
}

/**
 * DuckDB's physical plan as Basin shapes one: every `SEQ_SCAN` becomes a `DataSourceExec` carrying a numeric
 * `rows_estimate` and `bytes`. A plan DuckDB pruned to `EMPTY_RESULT` with no scan reads nothing, and answers one scan
 * of no rows and no bytes. Any other plan without a scan is returned as it is, with no scan node, so an estimate that
 * reads it refuses rather than passing it as free.
 */
export async function basinPlan(roots: readonly DuckDBPlanNode[], widthOf: RowWidth): Promise<unknown> {
  const walk: Walk = { scans: 0, empty: false };
  const nodes: PlanNode[] = [];
  for (const root of roots) nodes.push(await planNode(root, widthOf, walk));
  if (walk.scans === 0 && walk.empty) return { name: "DataSourceExec", rows_estimate: 0, bytes: 0 };
  return nodes.length === 1 ? nodes[0] : nodes;
}

/**
 * Answer `EXPLAIN FORMAT JSON` as Basin does: one row whose `plan` column is a JSON document, in which every scan is a
 * `DataSourceExec` node carrying a numeric `rows_estimate` and `bytes`.
 *
 * The numbers are an approximation of Basin's, read from DuckDB. `rows_estimate` is DuckDB's own cardinality estimate
 * for the scan, after the filters it pushed into it, and `bytes` is that many rows times the average width of the
 * columns the scan reads in the stored table. A local byte cap is compared against this estimate, never against what
 * Basin would bill.
 */
export async function explainJson(connection: DuckDBConnection, query: string) {
  const reader = await connection.runAndReadAll(`EXPLAIN (FORMAT JSON) ${query}`);
  const physical = reader.getRowObjects().find((row) => row.explain_key === "physical_plan")?.explain_value;
  const roots = JSON.parse(typeof physical === "string" ? physical : "[]") as DuckDBPlanNode[];
  const plan = await basinPlan(roots, (namespace, table, columns) =>
    averageWidth(connection, namespace, table, columns),
  );
  return {
    columns: [{ name: "plan", type: VARCHAR }],
    rows: [{ plan: JSON.stringify(plan, null, 2) }],
  };
}
