// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  AggregateFunctionNode,
  AliasNode,
  BinaryOperationNode,
  CastNode,
  ColumnNode,
  FunctionNode,
  IdentifierNode,
  type OperationNode,
  OperatorNode,
  ParensNode,
  RawNode,
  ReferenceNode,
  SelectAllNode,
  SelectionNode,
  SelectQueryNode,
  TableNode,
  UnaryOperationNode,
  ValueNode,
  WhereNode,
} from "kysely";
import { BasinError } from "../error";
import type { StreamType } from "../pipelines/client";
import { sqlTypeOf } from "../table/fields";

/** One column an empty table projects. */
export interface EmptyColumn {
  readonly name: string;
  readonly type: StreamType;
}

/**
 * A derived table with no rows: `select cast(null as <type>) as <column>, … where false`. Each column is
 * `NULL` cast to its type, or a bare `NULL` for a `list` or a `struct`, as a version union projects a column
 * a version lacks.
 */
export function emptyTable(columns: readonly EmptyColumn[]): SelectQueryNode {
  const selections = columns.map(({ name, type }) => {
    const sqlType = sqlTypeOf(type);
    const value =
      sqlType === undefined
        ? RawNode.createWithSql("null")
        : CastNode.create(RawNode.createWithSql("null"), RawNode.createWithSql(sqlType.toLowerCase()));
    return SelectionNode.create(AliasNode.create(value, IdentifierNode.create(name)));
  });
  return {
    ...SelectQueryNode.cloneWithSelections(SelectQueryNode.create(), selections),
    where: WhereNode.create(RawNode.createWithSql("false")),
  };
}

function isNode(value: unknown): value is OperationNode {
  return typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string";
}

function children(node: OperationNode): OperationNode[] {
  const found: OperationNode[] = [];
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) found.push(item);
    } else if (isNode(value)) found.push(value);
  }
  return found;
}

function isFalse(node: OperationNode): boolean {
  if (RawNode.is(node))
    return node.parameters.length === 0 && node.sqlFragments.join("").trim().toLowerCase() === "false";
  return ValueNode.is(node) && node.value === false;
}

function isNullColumn(selection: SelectionNode): boolean {
  const inner = selection.selection;
  if (!AliasNode.is(inner)) return false;
  const value = CastNode.is(inner.node) ? inner.node.expression : inner.node;
  return RawNode.is(value) && value.sqlFragments.join("").trim().toLowerCase() === "null";
}

/** Whether a node is a select that has no rows by its shape: no table, `NULL` columns, and `WHERE false`. */
export function isEmptyTable(node: OperationNode): boolean {
  return (
    SelectQueryNode.is(node) &&
    node.from === undefined &&
    node.joins === undefined &&
    node.setOperations === undefined &&
    node.groupBy === undefined &&
    node.having === undefined &&
    node.where !== undefined &&
    isFalse(node.where.where) &&
    (node.selections ?? []).length > 0 &&
    (node.selections ?? []).every(isNullColumn)
  );
}

function cteNames(node: OperationNode, found = new Set<string>()): Set<string> {
  if (SelectQueryNode.is(node)) {
    for (const cte of node.with?.expressions ?? []) found.add(cte.name.table.table.identifier.name);
  }
  for (const child of children(node)) cteNames(child, found);
  return found;
}

/** Every item a query reads rows from, each FROM item and joined table, at any depth, alias unwrapped. */
function sources(node: OperationNode, found: OperationNode[] = []): OperationNode[] {
  if (SelectQueryNode.is(node)) {
    for (const item of [...(node.from?.froms ?? []), ...(node.joins ?? []).map((join) => join.table)]) {
      found.push(AliasNode.is(item) ? item.node : item);
    }
  }
  for (const child of children(node)) sources(child, found);
  return found;
}

/**
 * Whether a query can be answered without Basin: a select that reads at least one empty table and no other
 * table, since Basin refuses a query that names no table. A common table expression it defines is not a table.
 */
export function readsOnlyEmptyTables(node: OperationNode): boolean {
  if (!SelectQueryNode.is(node)) return false;
  const ctes = cteNames(node);
  let empty = false;
  for (const source of sources(node)) {
    if (isEmptyTable(source)) empty = true;
    else if (SelectQueryNode.is(source)) continue;
    else if (TableNode.is(source) && source.table.schema === undefined && ctes.has(source.table.identifier.name))
      continue;
    else return false;
  }
  return empty;
}

/** A shape the local answer does not evaluate. */
class Unanswered extends Error {}

type Row = Record<string, unknown>;

function unanswered(what: string): never {
  throw new Unanswered(what);
}

function ctesOf(node: SelectQueryNode, outer: ReadonlyMap<string, OperationNode>): Map<string, OperationNode> {
  const scope = new Map(outer);
  for (const cte of node.with?.expressions ?? []) scope.set(cte.name.table.table.identifier.name, cte.expression);
  return scope;
}

/** The rows a FROM item or joined table holds. */
function itemRows(item: OperationNode, ctes: ReadonlyMap<string, OperationNode>): Row[] {
  const inner = AliasNode.is(item) ? item.node : item;
  if (SelectQueryNode.is(inner)) return rowsOf(inner, ctes);
  if (TableNode.is(inner) && inner.table.schema === undefined) {
    const cte = ctes.get(inner.table.identifier.name);
    if (cte !== undefined && SelectQueryNode.is(cte)) return rowsOf(cte, ctes);
  }
  return unanswered("a table this answer cannot read");
}

/**
 * The rows a select reads before its WHERE: those of its one FROM item when it has no join, or none when
 * its FROM and joins, taken together, have none.
 */
function inputRows(node: SelectQueryNode, ctes: ReadonlyMap<string, OperationNode>): Row[] {
  const froms = node.from?.froms ?? [];
  const joins = node.joins ?? [];
  if (froms.length === 0) return unanswered("a select with no FROM");
  if (froms.length === 1 && joins.length === 0) return itemRows(froms[0] as OperationNode, ctes);
  let empty = froms.map((item) => itemRows(item, ctes).length === 0).some(Boolean);
  for (const join of joins) {
    const table = itemRows(join.table, ctes).length === 0;
    if (join.joinType === "LeftJoin" || join.joinType === "LateralLeftJoin" || join.joinType === "OuterApply") continue;
    if (join.joinType === "RightJoin") empty = table;
    else if (join.joinType === "FullJoin") empty = empty && table;
    else empty = empty || table;
  }
  return empty ? [] : unanswered("a join that keeps rows of a table with none");
}

/** Aggregate functions Basin SQL runs. */
const AGGREGATES =
  "count|sum|avg|mean|min|max|median|approx_\\w+|array_agg|string_agg|bit_(?:and|or|xor)|bool_(?:and|or)|every|any_value|first_value|last_value|nth_value|var\\w*|stddev\\w*|covar\\w*|corr|regr_\\w+|grouping";
const AGGREGATE_NAME = new RegExp(`^(?:${AGGREGATES})$`, "i");
/** An aggregate called anywhere inside raw SQL. */
const AGGREGATE_CALL = new RegExp(`\\b(?:${AGGREGATES})\\s*\\(`, "i");
/** The aggregates whose value over no rows is 0. Every other one is `NULL`. */
const COUNTS = new Set(["count", "approx_distinct", "regr_count"]);

function hasAggregate(node: OperationNode): boolean {
  if (SelectQueryNode.is(node)) return false;
  if (AggregateFunctionNode.is(node)) return node.over === undefined;
  if (FunctionNode.is(node) && AGGREGATE_NAME.test(node.func)) return true;
  if (RawNode.is(node) && AGGREGATE_CALL.test(node.sqlFragments.join(" "))) return true;
  return children(node).some(hasAggregate);
}

function emptyAggregate(name: string): number | null {
  return COUNTS.has(name.toLowerCase()) ? 0 : null;
}

/**
 * The aggregate a raw fragment is, when the whole fragment is one call such as `count(*)` or
 * `count(distinct ${ref})`: what it is called with does not change its value over no rows.
 */
function rawAggregate(node: RawNode): string | undefined {
  const text = node.sqlFragments.join("?").trim();
  const call = /^(\w+)\s*\(/.exec(text);
  if (call === null || !AGGREGATE_NAME.test(call[1] as string)) return undefined;
  let depth = 0;
  let quote: string | undefined;
  for (let index = call[0].length - 1; index < text.length; index++) {
    const char = text[index];
    if (quote !== undefined) {
      if (char === quote) quote = undefined;
    } else if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth++;
    else if (char === ")" && --depth === 0) return index === text.length - 1 ? call[1] : undefined;
  }
  return undefined;
}

/** A row of a FROM item, read through a select's own list: each column as it is, or renamed. */
function projectRow(row: Row, selections: readonly SelectionNode[]): Row {
  const projected: Row = {};
  for (const { selection } of selections) {
    if (SelectAllNode.is(selection)) Object.assign(projected, row);
    else if (ReferenceNode.is(selection) && SelectAllNode.is(selection.column)) Object.assign(projected, row);
    else {
      const source = AliasNode.is(selection) ? selection.node : selection;
      if (!ReferenceNode.is(source) || !ColumnNode.is(source.column) || !(source.column.column.name in row))
        unanswered("a computed column over a row");
      projected[nameOf(SelectionNode.create(selection))] = row[source.column.column.name];
    }
  }
  return projected;
}

const ARITHMETIC: Record<string, (left: number, right: number) => number> = {
  "+": (left, right) => left + right,
  "-": (left, right) => left - right,
  "*": (left, right) => left * right,
  "/": (left, right) => left / right,
  "%": (left, right) => left % right,
};

/** Arithmetic on two numbers, refusing a division whose answer depends on Basin's integer and float types. */
function arithmetic(operator: string, left: number, right: number): number {
  if ((operator === "/" || operator === "%") && right === 0) unanswered("a division by zero");
  const value = (ARITHMETIC[operator] as (left: number, right: number) => number)(left, right);
  if (operator === "/" && !Number.isInteger(value)) unanswered("an integer division with a remainder");
  return value;
}

/** A number function of an integer, which keeps it an integer, or of `NULL`. */
const WHOLE: Record<string, (value: number) => number> = {
  abs: Math.abs,
  ceil: (value) => value,
  floor: (value) => value,
  round: (value) => value,
};

/** A scalar function the answer evaluates: `NULL` handling and integer rounding, which an empty value reaches. */
function scalar(node: FunctionNode, ctes: ReadonlyMap<string, OperationNode>): unknown {
  const name = node.func.toLowerCase();
  const values = node.arguments.map((argument) => evaluate(argument, ctes));
  if (name === "coalesce" || name === "ifnull" || name === "nvl")
    return values.find((value) => value !== null && value !== undefined) ?? null;
  if (name === "nullif" && values.length === 2) {
    const [value, other] = values;
    if (value === null || other === null) return value;
    if (typeof value !== typeof other || typeof value === "object") unanswered(`a nullif of ${typeof value}`);
    return value === other ? null : value;
  }
  const whole = WHOLE[name];
  const [value, digits] = values;
  const places =
    values.length === 1 ||
    (name === "round" && values.length === 2 && typeof digits === "number" && Number.isInteger(digits) && digits >= 0);
  if (whole !== undefined && places) {
    if (value === null) return null;
    if (typeof value === "number" && Number.isInteger(value)) return whole(value);
  }
  return unanswered(`the function ${name}`);
}

const COMPARE: Record<string, (left: number | string, right: number | string) => boolean> = {
  "=": (left, right) => left === right,
  "==": (left, right) => left === right,
  "<>": (left, right) => left !== right,
  "!=": (left, right) => left !== right,
  ">": (left, right) => left > right,
  ">=": (left, right) => left >= right,
  "<": (left, right) => left < right,
  "<=": (left, right) => left <= right,
};

/** The rows an `EXISTS` operand returns: a subquery, in parentheses or not. */
function existsRows(node: OperationNode, ctes: ReadonlyMap<string, OperationNode>): Row[] {
  const inner = ParensNode.is(node) ? node.node : node;
  return SelectQueryNode.is(inner) ? rowsOf(inner, ctes) : unanswered(`an exists of a ${inner.kind}`);
}

/** The operators that compare two booleans: equality and inequality, not ordering. */
const EQUALITY = new Set(["=", "==", "<>", "!="]);

/**
 * `IN` and `NOT IN` over a subquery, whose answer over no rows is fixed whatever value stands on the left, `NULL`
 * included: `IN` is false and `NOT IN` true. The left is still evaluated, so it refuses what it refuses elsewhere.
 */
function membership(node: BinaryOperationNode, operator: string, ctes: ReadonlyMap<string, OperationNode>): boolean {
  evaluate(node.leftOperand, ctes);
  const inner = ParensNode.is(node.rightOperand) ? node.rightOperand.node : node.rightOperand;
  if (!SelectQueryNode.is(inner)) return unanswered(`an ${operator} of a ${inner.kind}`);
  if (rowsOf(inner, ctes).length > 0) return unanswered(`an ${operator} over a subquery with rows`);
  return operator === "not in";
}

/** `NOT`, a negation, `EXISTS` and `NOT EXISTS`, with `NULL` propagating through the first two. */
function unary(node: UnaryOperationNode, ctes: ReadonlyMap<string, OperationNode>): unknown {
  const operator = OperatorNode.is(node.operator) ? node.operator.operator.toLowerCase() : undefined;
  if (operator === "exists") return existsRows(node.operand, ctes).length > 0;
  if (operator === "not exists") return existsRows(node.operand, ctes).length === 0;
  const value = evaluate(node.operand, ctes);
  if (operator === "not") {
    if (value === null || typeof value === "boolean") return value === null ? null : !value;
    return unanswered(`a not of ${typeof value}`);
  }
  if (operator === "-") {
    if (value === null || typeof value === "number") return value === null ? null : 0 - value;
    return unanswered(`a negation of ${typeof value}`);
  }
  return unanswered(`the operator ${operator ?? node.operator.kind}`);
}

/** `IS` and `IS NOT` against `NULL`, `TRUE` or `FALSE`, which never answer `NULL`. */
function is(operator: string, left: unknown, right: unknown): boolean {
  if (right !== null && typeof right !== "boolean") return unanswered(`an is of ${typeof right}`);
  if (left !== null && typeof left !== "boolean" && right !== null) return unanswered(`an is of ${typeof left}`);
  return (left === right) === (operator === "is");
}

/** An expression's value on the one row an aggregate makes of no rows. */
function evaluate(node: OperationNode, ctes: ReadonlyMap<string, OperationNode>): unknown {
  if (AliasNode.is(node)) return evaluate(node.node, ctes);
  if (ParensNode.is(node)) return evaluate(node.node, ctes);
  if (ValueNode.is(node)) return node.value;
  if (CastNode.is(node)) return evaluate(node.expression, ctes);
  if (AggregateFunctionNode.is(node)) {
    if (node.over !== undefined) return unanswered("a window function");
    return emptyAggregate(node.func);
  }
  if (FunctionNode.is(node)) return AGGREGATE_NAME.test(node.func) ? emptyAggregate(node.func) : scalar(node, ctes);
  if (RawNode.is(node)) {
    const aggregate = rawAggregate(node);
    if (aggregate !== undefined) return emptyAggregate(aggregate);
  }
  if (RawNode.is(node) && node.parameters.length === 0) {
    const text = node.sqlFragments.join("").trim().toLowerCase();
    if (text === "null") return null;
    if (text === "true" || text === "false") return text === "true";
    if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
  }
  if (SelectQueryNode.is(node)) {
    const rows = rowsOf(node, ctes);
    if (rows.length === 0) return null;
    const values = Object.values(rows[0] as Row);
    return rows.length === 1 && values.length === 1 ? values[0] : unanswered("a subquery of more than one value");
  }
  if (UnaryOperationNode.is(node)) return unary(node, ctes);
  if (BinaryOperationNode.is(node) && OperatorNode.is(node.operator)) {
    const operator = node.operator.operator.toLowerCase();
    if (operator === "in" || operator === "not in") return membership(node, operator, ctes);
    const left = evaluate(node.leftOperand, ctes);
    const right = evaluate(node.rightOperand, ctes);
    if (operator === "and")
      return left === false || right === false ? false : left === null || right === null ? null : true;
    if (operator === "or")
      return left === true || right === true ? true : left === null || right === null ? null : false;
    if (operator === "is" || operator === "is not") return is(operator, left, right);
    if (operator in ARITHMETIC) {
      if (left === null || right === null) return null;
      if (typeof left === "number" && typeof right === "number") return arithmetic(operator, left, right);
      return unanswered(`arithmetic on ${typeof left} and ${typeof right}`);
    }
    const compare = COMPARE[operator];
    if (compare === undefined) return unanswered(`the operator ${operator}`);
    if (left === null || right === null) return null;
    if ((typeof left === "number" || typeof left === "string") && typeof right === typeof left)
      return compare(left, right as number | string);
    if (typeof left === "boolean" && typeof right === "boolean" && EQUALITY.has(operator))
      return (left === right) === (operator === "=" || operator === "==");
    return unanswered(`a comparison of ${typeof left} and ${typeof right}`);
  }
  return unanswered(`a ${node.kind}`);
}

function nameOf(selection: SelectionNode): string {
  const inner = selection.selection;
  if (AliasNode.is(inner) && IdentifierNode.is(inner.alias)) return inner.alias.name;
  if (ReferenceNode.is(inner) && ColumnNode.is(inner.column)) return inner.column.column.name;
  return unanswered("a selection with no alias");
}

function countOf(node: OperationNode | undefined, ctes: ReadonlyMap<string, OperationNode>): number | undefined {
  if (node === undefined) return undefined;
  const value = evaluate(node, ctes);
  return typeof value === "number" ? value : unanswered("a LIMIT or OFFSET that is not a number");
}

function keyOf(row: Row): string {
  return JSON.stringify(Object.values(row));
}

/** The rows a select over empty tables returns. */
function rowsOf(node: SelectQueryNode, outer: ReadonlyMap<string, OperationNode>): Row[] {
  const ctes = ctesOf(node, outer);
  if (isEmptyTable(node)) return [];
  let rows = singleRows(node, ctes);
  for (const operation of node.setOperations ?? []) {
    if (!SelectQueryNode.is(operation.expression)) unanswered("a set operation over a non-select");
    const other = rowsOf(operation.expression, ctes);
    const otherKeys = new Set(other.map(keyOf));
    if (operation.operator === "union") rows = [...rows, ...other];
    else if (operation.operator === "intersect") rows = rows.filter((row) => otherKeys.has(keyOf(row)));
    else rows = rows.filter((row) => !otherKeys.has(keyOf(row)));
    if (!operation.all)
      rows = rows.filter((row, index) => rows.findIndex((seen) => keyOf(seen) === keyOf(row)) === index);
  }
  const offset = countOf(node.offset?.offset, ctes) ?? 0;
  const limit = countOf(node.limit?.limit, ctes);
  return rows.slice(offset, limit === undefined ? undefined : offset + limit);
}

/** The rows one select, before its set operations, returns over input with no rows. */
function singleRows(node: SelectQueryNode, ctes: ReadonlyMap<string, OperationNode>): Row[] {
  const selections = node.selections ?? [];
  const aggregated = node.having !== undefined || selections.some((selection) => hasAggregate(selection.selection));
  if (node.from === undefined && selections.length > 0) {
    if (node.groupBy !== undefined || aggregated || node.endModifiers !== undefined)
      unanswered("a grouping or an aggregate in a select with no FROM");
    if (node.where !== undefined && evaluate(node.where.where, ctes) !== true) return [];
    return [
      Object.fromEntries(selections.map((selection) => [nameOf(selection), evaluate(selection.selection, ctes)])),
    ];
  }
  const input = inputRows(node, ctes);
  if (input.length > 0) {
    if (node.where !== undefined || node.groupBy !== undefined || aggregated || node.endModifiers !== undefined)
      unanswered("a filter, a grouping or an aggregate over a row");
    return input.map((row) => projectRow(row, selections));
  }
  if (node.groupBy !== undefined) return [];
  if (!aggregated) return [];
  if (node.endModifiers !== undefined && node.endModifiers.length > 0) unanswered("a QUALIFY over an aggregate");
  const row = Object.fromEntries(
    selections.map((selection) => [nameOf(selection), evaluate(selection.selection, ctes)]),
  );
  if (node.having !== undefined && evaluate(node.having.having, ctes) !== true) return [];
  return [row];
}

/**
 * The rows a query that reads only empty tables returns, as Basin would answer it: no rows, except one row
 * for an aggregate with no `GROUP BY`, where a count is 0 and every other aggregate is `NULL`. A shape this
 * cannot evaluate is refused, naming it, rather than answered wrongly, and so is an `EXPLAIN`, whose answer is a plan.
 */
export function emptyAnswer(node: OperationNode, sql: string): Row[] {
  if (SelectQueryNode.is(node) && node.explain !== undefined) {
    throw new BasinError(
      "query",
      "Every table this query reads has no rows yet, so there is no plan to explain: Basin refuses a query that reads no table, and the query's own answer is not a plan.",
      { sql },
    );
  }
  try {
    if (!SelectQueryNode.is(node)) unanswered(`a ${node.kind}`);
    return rowsOf(node, new Map());
  } catch (error) {
    if (!(error instanceof Unanswered)) throw error;
    throw new BasinError(
      "query",
      `Every table this query reads has no rows yet, so it is answered without Basin, which refuses a query that reads no table. The answer cannot evaluate ${error.message}. Read a table with rows in the same query, or simplify it.`,
      { sql },
    );
  }
}
