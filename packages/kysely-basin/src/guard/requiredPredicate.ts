// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  AliasNode,
  AndNode,
  BinaryOperationNode,
  ColumnNode,
  createQueryId,
  DefaultQueryCompiler,
  DeleteQueryNode,
  IdentifierNode,
  JoinNode,
  type JoinType,
  type KyselyPlugin,
  ListNode,
  MatchedNode,
  MergeQueryNode,
  type OperationNode,
  OperatorNode,
  ParensNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryId,
  type QueryResult,
  RawNode,
  ReferenceNode,
  type RootOperationNode,
  SelectQueryNode,
  TableNode,
  type UnknownRow,
  UpdateQueryNode,
} from "kysely";
import { BasinSqlError } from "../error";
import { type Token, tokenize } from "./tokens";

/** The predicates one guarded table requires. */
export interface GuardedTable {
  /** The column every reference must filter with `= ?`. */
  readonly tenantColumn: string;
  /** The column every reference must bound from below and from above. */
  readonly timeColumn: string;
}

/** How a {@link RequiredPredicatePlugin} is configured. */
export interface RequiredPredicateOptions {
  /**
   * The guarded tables, keyed by name as the query spells them at the point the plugin runs.
   * `"analytics.page_views"` guards that table in that schema; `"page_views"` guards it in any schema.
   */
  readonly tables: Readonly<Record<string, GuardedTable>>;
}

/** What a reference to a guarded table can be missing. */
export type MissingPredicate = "tenant" | "lower time bound" | "upper time bound";

interface Guard extends GuardedTable {
  readonly key: string;
  readonly schema: string | undefined;
  readonly name: string;
}

/** One guarded table a statement reads or writes, with the names a column may be qualified by. */
interface FromItem {
  readonly guard: Guard;
  readonly alias: string | undefined;
  readonly schema: string | undefined;
  readonly name: string;
  /** Sets of terms beyond `WHERE`, each of which must filter the table on its own. */
  readonly scopes: readonly (readonly OperationNode[])[];
}

/** A statement's `WHERE` and every table expression it reads or writes. */
interface Statement {
  readonly where: OperationNode | undefined;
  readonly sources: readonly Source[];
}

/** A table expression a statement reads or writes, before it is matched against the guards. */
interface Source {
  readonly source: OperationNode;
  readonly scopes: readonly (readonly OperationNode[])[];
}

const LOWER = new Set([">", ">="]);
const UPPER = new Set(["<", "<="]);
const FLIP: Readonly<Record<string, string>> = { ">": "<", ">=": "<=", "<": ">", "<=": ">=" };

function isNode(value: unknown): value is OperationNode {
  return typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string";
}

/** Every node directly under `node`, in property order. */
function children(node: OperationNode): OperationNode[] {
  const found: OperationNode[] = [];
  for (const value of Object.values(node)) {
    if (isNode(value)) found.push(value);
    else if (Array.isArray(value)) for (const entry of value) if (isNode(entry)) found.push(entry);
  }
  return found;
}

/** Joins whose `ON` limits the rows the joined table contributes. Under any other, every row of it can come back. */
const FILTERING_JOINS: ReadonlySet<JoinType> = new Set([
  "InnerJoin",
  "LeftJoin",
  "LateralInnerJoin",
  "LateralLeftJoin",
]);

/**
 * Raw SQL may name a column, so a raw fragment counts as one when its compiled text holds a name:
 * a word in its own text, or a `sql.id`, `sql.table` or `sql.ref` inside it.
 */
function referencesAColumn(node: OperationNode): boolean {
  if (ReferenceNode.is(node) || ColumnNode.is(node)) return true;
  if (RawNode.is(node) && rawNames(node).length > 0) return true;
  return children(node).some(referencesAColumn);
}

function isName(token: Token): boolean {
  return token.type === "word" || token.type === "quoted";
}

/**
 * Compiles a raw subtree as its SQL, with each Kysely-built subquery in it left out: that one is
 * checked on its own. A column reference keeps its column and drops its qualifier: the table that
 * qualifies it is a FROM or JOIN item of the query, checked there, and reading the column reads no
 * table of its own.
 */
class RawText extends DefaultQueryCompiler {
  protected override visitSelectQuery(): void {
    this.append("(?)");
  }

  protected override visitReference(node: ReferenceNode): void {
    this.visitNode(node.column);
  }
}

/** The names a raw subtree holds once compiled: bare words upper-cased, quoted identifiers as written. */
function rawNames(node: RawNode, queryId: QueryId = createQueryId()): string[] {
  const { sql } = new RawText().compileQuery(node, queryId);
  return tokenize(sql)
    .filter(isName)
    .map((token) => (token.type === "word" ? token.upper : token.text));
}

/** The top-level `AND` terms of a condition. A term under `OR` or `NOT` is not one. */
function conjuncts(node: OperationNode | undefined): OperationNode[] {
  if (node === undefined) return [];
  if (AndNode.is(node)) return [...conjuncts(node.left), ...conjuncts(node.right)];
  if (ParensNode.is(node)) return conjuncts(node.node);
  return [node];
}

function operatorOf(node: BinaryOperationNode): string | undefined {
  return OperatorNode.is(node.operator) ? node.operator.operator : undefined;
}

function missingMessage(guard: Guard, missing: readonly MissingPredicate[]): string {
  const gaps = missing.map((gap) =>
    gap === "tenant"
      ? `a ${guard.tenantColumn} = ? filter`
      : `${gap === "lower time bound" ? "a lower" : "an upper"} bound on ${guard.timeColumn}`,
  );
  return `Refused a query on ${guard.key}: a reference to it is missing ${gaps.join(" and ")}. Every reference to ${guard.key} must filter ${guard.tenantColumn} = ? and bound ${guard.timeColumn} from below and above.`;
}

/**
 * Refuses any query that reads or changes a guarded table without its tenant filter and a bounded time range.
 *
 * Every statement kind counts: `SELECT`, `DELETE` (its table, `USING` and joins), `UPDATE` (its target,
 * `FROM` and joins) and `MERGE` (its `INTO` target and its `USING` source), with or without `RETURNING`.
 * Every reference counts: each union branch, each CTE, each subquery, a correlated `EXISTS` included.
 * A reference is filtered when the `WHERE` of its own statement, or its own inner or left `JOIN … ON`,
 * holds as top-level `AND` terms `tenant = <value>`, a lower bound (`>`, `>=`) and an upper bound
 * (`<`, `<=`) on the time column against values, or `BETWEEN` for both bounds. Raw SQL holding a name
 * is not a value, since the name may be a column: a word in its text, or a `sql.id`, `sql.table` or
 * `sql.ref` inside it. A right or full join returns every row of the table it joins whatever its `ON`
 * says, so that table is filtered in `WHERE`. A `MERGE` has no `WHERE`, so both its tables are filtered
 * in its `ON`; a `WHEN NOT MATCHED BY SOURCE` acts on target rows the `ON` did not match, and a `WHEN NOT
 * MATCHED` reads source rows it did not match, so each such clause filters that table again in its own
 * `AND` condition. An `INSERT … VALUES` reads no table and is not checked; an `INSERT … SELECT` is
 * checked through its `SELECT`. A column counts when it is qualified by the reference's
 * alias, or by its table name when it has none, or is unqualified in a statement that names one table.
 * Raw SQL naming a guarded table is refused, since its filters cannot be seen; it is read as compiled,
 * so `sql.id`, `sql.ref`, `sql.table` and nested fragments all count. A column reference inside raw
 * SQL, such as `dateTrunc("day", eb.ref("page_views.occurred_at"))`, does not name its qualifying
 * table: that table is a FROM or JOIN item, checked there.
 *
 * It protects tenant isolation and the scan bill. A refusal is a {@link BasinSqlError} naming the
 * table in `table` and the gaps in `missing`.
 */
export class RequiredPredicatePlugin implements KyselyPlugin {
  readonly #guards: readonly Guard[];

  constructor(options: RequiredPredicateOptions) {
    this.#guards = Object.entries(options.tables).map(([key, table]) => {
      const dot = key.lastIndexOf(".");
      return {
        ...table,
        key,
        schema: dot === -1 ? undefined : key.slice(0, dot),
        name: dot === -1 ? key : key.slice(dot + 1),
      };
    });
  }

  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    this.visit(args.node, args.queryId);
    return args.node;
  }

  async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return args.result;
  }

  private visit(node: OperationNode, queryId: QueryId): void {
    this.checkStatement(node);
    if (RawNode.is(node)) this.checkRaw(node, queryId);
    for (const child of children(node)) this.visit(child, queryId);
  }

  private guardFor(table: TableNode): Guard | undefined {
    const name = table.table.identifier.name;
    const schema = table.table.schema?.name;
    return this.#guards.find((guard) => guard.name === name && (guard.schema === undefined || guard.schema === schema));
  }

  private checkRaw(node: RawNode, queryId: QueryId): void {
    const words = new Set(rawNames(node, queryId));
    for (const guard of this.#guards) {
      if (words.has(guard.name.toUpperCase()) || words.has(guard.name)) {
        throw new BasinSqlError(
          `Refused raw SQL that names ${guard.key}: its filters cannot be checked. Build the query with Kysely so every reference to ${guard.key} is checked.`,
          { table: guard.key, missing: ["tenant", "lower time bound", "upper time bound"] },
        );
      }
    }
  }

  /**
   * The `WHERE` of a SELECT, DELETE, UPDATE or MERGE (which has none), and every table it reads or writes, each with the terms that filter it beyond the statement's
   * `WHERE`. A table can need several sets of terms, each of which must filter it on its own: a `MERGE`
   * acts on the rows its `ON` matches and, under `WHEN NOT MATCHED`, on the rows it does not.
   */
  private statementOf(node: OperationNode): Statement | undefined {
    const plain = (source: OperationNode): Source => ({ source, scopes: [[]] });
    const joined = (joins: readonly OperationNode[] | undefined): Source[] =>
      (joins ?? []).filter(JoinNode.is).map((join) => ({
        source: join.table,
        scopes: [FILTERING_JOINS.has(join.joinType) ? conjuncts(join.on?.on) : []],
      }));

    if (SelectQueryNode.is(node)) {
      return { where: node.where?.where, sources: [...(node.from?.froms ?? []).map(plain), ...joined(node.joins)] };
    }
    if (DeleteQueryNode.is(node)) {
      return {
        where: node.where?.where,
        sources: [...node.from.froms.map(plain), ...(node.using?.tables ?? []).map(plain), ...joined(node.joins)],
      };
    }
    if (UpdateQueryNode.is(node)) {
      const targets = node.table === undefined ? [] : ListNode.is(node.table) ? node.table.items : [node.table];
      return {
        where: node.where?.where,
        sources: [...targets.map(plain), ...(node.from?.froms ?? []).map(plain), ...joined(node.joins)],
      };
    }
    if (MergeQueryNode.is(node)) {
      const on = conjuncts(node.using?.on?.on);
      const unmatched = (bySource: boolean): OperationNode[][] =>
        (node.whens ?? [])
          .filter((when) =>
            conjuncts(when.condition).some((term) => MatchedNode.is(term) && term.not && term.bySource === bySource),
          )
          .map((when) => conjuncts(when.condition));
      return {
        where: undefined,
        sources: [
          { source: node.into, scopes: [on, ...unmatched(true)] },
          ...(node.using === undefined ? [] : [{ source: node.using.table, scopes: [on, ...unmatched(false)] }]),
        ],
      };
    }
    return undefined;
  }

  private checkStatement(node: OperationNode): void {
    const statement = this.statementOf(node);
    if (statement === undefined) return;
    const { sources } = statement;

    const items: FromItem[] = [];
    for (const { source, scopes } of sources) {
      const aliased = AliasNode.is(source);
      const table = aliased ? source.node : source;
      if (!TableNode.is(table)) continue;
      const guard = this.guardFor(table);
      if (guard === undefined) continue;
      items.push({
        guard,
        alias: aliased && IdentifierNode.is(source.alias) ? source.alias.name : undefined,
        schema: table.table.schema?.name,
        name: table.table.identifier.name,
        scopes,
      });
    }

    const where = conjuncts(statement.where);
    for (const item of items) {
      for (const scope of item.scopes) {
        const missing = this.missingFor(item, [...where, ...scope], sources.length === 1);
        if (missing.length > 0) {
          throw new BasinSqlError(missingMessage(item.guard, missing), { table: item.guard.key, missing });
        }
      }
    }
  }

  private missingFor(item: FromItem, terms: readonly OperationNode[], alone: boolean): MissingPredicate[] {
    const columnOf = (node: OperationNode): string | undefined => {
      if (ColumnNode.is(node)) return alone ? node.column.name : undefined;
      if (!ReferenceNode.is(node) || !ColumnNode.is(node.column)) return undefined;
      const qualifier = node.table;
      if (qualifier === undefined) return alone ? node.column.column.name : undefined;
      const name = qualifier.table.identifier.name;
      const schema = qualifier.table.schema?.name;
      const matches =
        item.alias === undefined
          ? name === item.name && (schema === undefined || schema === item.schema)
          : name === item.alias && schema === undefined;
      return matches ? node.column.column.name : undefined;
    };

    let tenant = false;
    let lower = false;
    let upper = false;

    for (const term of terms) {
      if (!BinaryOperationNode.is(term)) continue;
      const operator = operatorOf(term)?.toLowerCase();
      if (operator === undefined) continue;

      if (operator === "between" || operator === "between symmetric") {
        if (columnOf(term.leftOperand) === item.guard.timeColumn && !referencesAColumn(term.rightOperand)) {
          lower = true;
          upper = true;
        }
        continue;
      }

      let column = columnOf(term.leftOperand);
      let other = term.rightOperand;
      let comparison = operator;
      if (column === undefined) {
        column = columnOf(term.rightOperand);
        other = term.leftOperand;
        comparison = FLIP[operator] ?? operator;
      }
      if (column === undefined || referencesAColumn(other)) continue;

      if (column === item.guard.tenantColumn && comparison === "=") tenant = true;
      if (column === item.guard.timeColumn) {
        if (comparison === "=" || LOWER.has(comparison)) lower = true;
        if (comparison === "=" || UPPER.has(comparison)) upper = true;
      }
    }

    const missing: MissingPredicate[] = [];
    if (!tenant) missing.push("tenant");
    if (!lower) missing.push("lower time bound");
    if (!upper) missing.push("upper time bound");
    return missing;
  }
}
