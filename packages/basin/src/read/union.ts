// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  AliasNode,
  AndNode,
  BinaryOperationNode,
  CastNode,
  ColumnNode,
  FromNode,
  IdentifierNode,
  JoinNode,
  type KyselyPlugin,
  type OperationNode,
  OperatorNode,
  ParensNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryResult,
  RawNode,
  ReferenceNode,
  type RootOperationNode,
  SelectionNode,
  SelectQueryNode,
  SetOperationNode,
  TableNode,
  type UnknownRow,
  ValueNode,
  WhereNode,
} from "kysely";
import type { StreamField } from "../pipelines/client";
import type { Column, Table, Variant } from "../table/define";
import { sameType, sqlTypeOf } from "../table/fields";
import { INGEST_COLUMN, toSnakeCase } from "../table/naming";

/** One physical version a read can reach. */
export interface ReadVersion {
  readonly tableName: string;
  readonly fields: readonly StreamField[];
}

/** A name a query reads: a table, or one variant of a union table. */
export interface ReadTarget {
  /** The snake_case name a compiled query spells, after `CamelCasePlugin`. */
  readonly key: string;
  readonly namespace: string;
  readonly table: Table;
  readonly variant: Variant | undefined;
  /** The current shape this name projects every version to. */
  readonly columns: readonly Column[];
  /** Every version, oldest first. */
  readonly versions: readonly ReadVersion[];
}

/** How a {@link VersionUnionPlugin} is configured. */
export interface VersionUnionOptions {
  /** Each name a query may read, by its snake_case key. */
  readonly targets: ReadonlyMap<string, ReadTarget>;
  /** Whether a version's table is known not to exist yet. Its branch is left out while it does not. */
  readonly isMissing?: (tableName: string) => boolean;
}

/** The column the typed surface reads as `ingestTs`, after `CamelCasePlugin` has mapped it. */
const INGEST_ALIAS = toSnakeCase("ingestTs");

type Node = OperationNode;

/** Every child node of a node, for walks that do not care which kind it is. */
function children(node: Node): Node[] {
  const found: Node[] = [];
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) found.push(item);
    } else if (isNode(value)) found.push(value);
  }
  return found;
}

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string";
}

/** A node with each child replaced by `map`, rebuilt only where a child changed. */
function mapChildren(node: Node, map: (child: Node) => Node): Node {
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (Array.isArray(value)) {
      const mapped = value.map((item) => (isNode(item) ? map(item) : item));
      if (mapped.some((item, index) => item !== value[index])) changed = true;
      next[key] = Object.freeze(mapped);
    } else if (isNode(value)) {
      const mapped = map(value);
      if (mapped !== value) changed = true;
      next[key] = mapped;
    } else {
      next[key] = value;
    }
  }
  return changed ? (Object.freeze(next) as unknown as Node) : node;
}

/** A table reference in FROM or JOIN that names a target. */
interface Reference {
  readonly target: ReadTarget;
  /** The name columns are qualified by: the alias, or the target's own name. */
  readonly alias: string;
}

function referenceOf(item: Node, targets: ReadonlyMap<string, ReadTarget>): Reference | undefined {
  const table = AliasNode.is(item) ? item.node : item;
  if (!TableNode.is(table)) return undefined;
  const target = targets.get(table.table.identifier.name);
  if (target === undefined) return undefined;
  const schema = table.table.schema?.name;
  if (schema !== undefined && schema !== target.namespace) return undefined;
  const alias = AliasNode.is(item) && IdentifierNode.is(item.alias) ? item.alias.name : target.key;
  return { target, alias };
}

/** The top-level `AND` terms of a condition. */
function terms(node: Node | undefined): Node[] {
  if (node === undefined) return [];
  if (AndNode.is(node)) return [...terms(node.left), ...terms(node.right)];
  if (ParensNode.is(node) && AndNode.is(node.node)) return terms(node.node);
  return [node];
}

function conjunction(parts: readonly Node[]): Node | undefined {
  return parts.reduce<Node | undefined>(
    (left, right) => (left === undefined ? right : AndNode.create(left, right)),
    undefined,
  );
}

/** Words a raw fragment may hold and still be pushed into a branch: no name that could be a column. */
const RAW_WORDS = new Set([
  "and",
  "or",
  "not",
  "is",
  "null",
  "true",
  "false",
  "in",
  "between",
  "like",
  "ilike",
  "interval",
  "timestamp",
  "cast",
  "as",
]);

function rawIsSafe(node: RawNode): boolean {
  return node.sqlFragments.every((fragment) => {
    const words =
      fragment
        .replace(/'[^']*'/g, " ")
        .replace(/\b[a-z_][a-z0-9_]*\s*\(/gi, " ")
        .match(/[a-z_][a-z0-9_]*/gi) ?? [];
    return words.every((word) => RAW_WORDS.has(word.toLowerCase()) || /^\d/.test(word));
  });
}

function knownColumn(reference: Reference, column: string): boolean {
  return (
    column === INGEST_ALIAS ||
    column === INGEST_COLUMN ||
    reference.target.columns.some((candidate) => candidate.column === column) ||
    reference.target.table.columns.some((candidate) => candidate.column === column)
  );
}

/** Whether a reference node belongs to `reference`: qualified by its alias, or bare and one of its columns. */
function belongs(node: ReferenceNode, reference: Reference): boolean {
  if (!ColumnNode.is(node.column)) return false;
  const qualifier = node.table?.table.identifier.name;
  if (qualifier !== undefined) return qualifier === reference.alias;
  return knownColumn(reference, node.column.column.name);
}

/** Whether a term reads only `reference`'s columns, so it can be evaluated inside each version branch. */
function pushable(term: Node, reference: Reference): boolean {
  let refs = 0;
  const walk = (node: Node): boolean => {
    if (SelectQueryNode.is(node)) return false;
    if (RawNode.is(node) && !rawIsSafe(node)) return false;
    if (ReferenceNode.is(node)) {
      refs += 1;
      return belongs(node, reference);
    }
    if (ColumnNode.is(node)) {
      refs += 1;
      return knownColumn(reference, node.column.name);
    }
    return children(node).every(walk);
  };
  return walk(term) && refs > 0;
}

/** Rename references to the ingest column from the name the typed surface gives it to the real one. */
function renameIngest(node: Node, reference: Reference): Node {
  if (SelectQueryNode.is(node)) return node;
  if (
    ReferenceNode.is(node) &&
    ColumnNode.is(node.column) &&
    node.column.column.name === INGEST_ALIAS &&
    belongs(node, reference)
  ) {
    return ReferenceNode.create(ColumnNode.create(INGEST_COLUMN), node.table);
  }
  return mapChildren(node, (child) => renameIngest(child, reference));
}

function qualified(alias: string, column: string): Node {
  return ReferenceNode.create(ColumnNode.create(column), TableNode.create(alias));
}

/** Whether a node reads the time column of `reference`. */
function isTimeColumn(node: Node, reference: Reference): boolean {
  return (
    ReferenceNode.is(node) &&
    ColumnNode.is(node.column) &&
    node.column.column.name === reference.target.table.timeColumn &&
    belongs(node, reference)
  );
}

function asDate(node: Node): Date | undefined {
  if (!ValueNode.is(node)) return undefined;
  const value = node.value;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value;
  if (typeof value === "string") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }
  return undefined;
}

/** A bound shifted by `ms`: a literal when the bound is one, otherwise SQL interval arithmetic. */
function shifted(bound: Node, ms: number): Node {
  const date = asDate(bound);
  if (date !== undefined) return ValueNode.create(new Date(date.getTime() + ms));
  const seconds = Math.ceil(Math.abs(ms) / 1000);
  return RawNode.create(["(", `) ${ms < 0 ? "-" : "+"} interval '${seconds} seconds'`], [bound]);
}

const FLIP: Record<string, string> = { ">": "<", ">=": "<=", "<": ">", "<=": ">=", "=": "=" };

/**
 * The ingest-time bounds a set of terms implies for `reference`.
 *
 * A sink partitions only on `__ingest_ts`, so a bound on the table's own time column prunes nothing by
 * itself. A row whose time is `t` was ingested no earlier than `t - clockSkew` and no later than
 * `t + maxLateness`, so a query for `from <= t < to` also reads `__ingest_ts >= from - clockSkew` and
 * `__ingest_ts < to + maxLateness`, which prunes to the days the window can reach.
 */
export function ingestBounds(candidates: readonly Node[], reference: Reference): Node[] {
  const { clockSkew, maxLateness } = reference.target.table;
  const ingest = qualified(reference.alias, INGEST_COLUMN);
  const lower = (bound: Node) =>
    BinaryOperationNode.create(ingest, OperatorNode.create(">="), shifted(bound, -clockSkew));
  const upper = (bound: Node) =>
    BinaryOperationNode.create(ingest, OperatorNode.create("<"), shifted(bound, maxLateness));
  const found: Node[] = [];
  for (const term of candidates) {
    if (!BinaryOperationNode.is(term) || !OperatorNode.is(term.operator)) continue;
    let operator: string = term.operator.operator;
    let bound: Node;
    if (isTimeColumn(term.leftOperand, reference)) bound = term.rightOperand;
    else if (isTimeColumn(term.rightOperand, reference) && FLIP[operator] !== undefined) {
      bound = term.leftOperand;
      operator = FLIP[operator] as string;
    } else continue;
    if (operator === "between" && AndNode.is(bound)) {
      found.push(lower(bound.left), upper(bound.right));
    } else if (operator === ">" || operator === ">=") found.push(lower(bound));
    else if (operator === "<" || operator === "<=") found.push(upper(bound));
    else if (operator === "=") found.push(lower(bound), upper(bound));
  }
  return found;
}

function discriminatorTerm(reference: Reference): Node[] {
  const { variant, table } = reference.target;
  if (variant === undefined || table.discriminator === undefined) return [];
  return [
    BinaryOperationNode.create(
      qualified(reference.alias, table.discriminator.column),
      OperatorNode.create("="),
      ValueNode.create(variant.value),
    ),
  ];
}

/** One version's projection to the current shape: a column as it is, cast when its type changed, `NULL` when absent. */
function projection(reference: Reference, version: ReadVersion): SelectionNode[] {
  const selections = reference.target.columns.map((column) => {
    const source = qualified(reference.alias, column.column);
    const value = projected(source, column, version);
    return value === source
      ? SelectionNode.create(source as ReferenceNode)
      : SelectionNode.create(AliasNode.create(value, IdentifierNode.create(column.column)));
  });
  selections.push(SelectionNode.create(qualified(reference.alias, INGEST_COLUMN) as ReferenceNode));
  return selections;
}

/** The current column a name refers to: the target's own, or another variant's in the same table. */
function currentColumn(reference: Reference, name: string): Column | undefined {
  return (
    reference.target.columns.find((column) => column.column === name) ??
    reference.target.table.columns.find((column) => column.column === name)
  );
}

/** A column read as the current shape sees it in one version: as it is, cast when retyped, `NULL` when absent. */
function projected(source: Node, column: Column, version: ReadVersion): Node {
  const own = version.fields.find((field) => field.name === column.column);
  if (own !== undefined && sameType(own, column.stream)) return source;
  const sqlType = sqlTypeOf(column.stream);
  const value = own === undefined ? RawNode.createWithSql("null") : source;
  return sqlType === undefined ? value : CastNode.create(value, RawNode.createWithSql(sqlType.toLowerCase()));
}

/**
 * A pushed term as one version's branch must spell it. A branch's WHERE reads the physical table, not its
 * projection, so a column the version lacks is `NULL` there and a retyped one is compared at its current type.
 */
function termFor(term: Node, reference: Reference, version: ReadVersion): Node {
  if (SelectQueryNode.is(term)) return term;
  if (ReferenceNode.is(term) && ColumnNode.is(term.column) && belongs(term, reference)) {
    const column = currentColumn(reference, term.column.column.name);
    return column === undefined ? term : projected(term, column, version);
  }
  if (ColumnNode.is(term)) {
    const column = currentColumn(reference, term.column.name);
    return column === undefined ? term : projected(term, column, version);
  }
  return mapChildren(term, (child) => termFor(child, reference, version));
}

/** Whether a version holds every current column at its current type, so it can be read in place. */
function hasCurrentShape(reference: Reference, version: ReadVersion): boolean {
  return reference.target.columns.every((column) => {
    const own = version.fields.find((field) => field.name === column.column);
    return own !== undefined && sameType(own, column.stream);
  });
}

function readable(target: ReadTarget, isMissing: ((tableName: string) => boolean) | undefined): ReadVersion[] {
  const present = target.versions.filter((version) => isMissing?.(version.tableName) !== true);
  if (present.length > 0) return present;
  const newest = target.versions.at(-1);
  return newest === undefined ? [] : [newest];
}

/** Where a reference sits in its query's joins, which decides which terms it may take. */
interface Placement {
  /** Terms moved into the reference, read only there from now on. */
  readonly moved: readonly Node[];
  /** Terms that stay where they are, from which only the ingest bound is derived. */
  readonly bounding: readonly Node[];
  /** Whether its discriminator and ingest bound must stay inside it: an outer join keeps its rows either way. */
  readonly contained: boolean;
}

/**
 * The FROM item one reference becomes. With one readable version of the current shape, and nothing that
 * must stay inside it, it is the physical table, and `added` holds the discriminator and ingest bounds for
 * the caller to add beside the terms it already has. Otherwise it is the union, every moved term, the
 * discriminator and the ingest bound inside each branch, and `unioned` says the caller must drop the moved terms.
 */
function replacement(
  reference: Reference,
  placement: Placement,
  options: VersionUnionOptions,
): { item: Node; added: Node[]; unioned: boolean } {
  const { target } = reference;
  const versions = readable(target, options.isMissing);
  const added = [
    ...discriminatorTerm(reference),
    ...ingestBounds([...placement.moved, ...placement.bounding], reference),
  ];
  const physical = (version: ReadVersion) =>
    AliasNode.create(
      TableNode.createWithSchema(target.namespace, version.tableName),
      IdentifierNode.create(reference.alias),
    );

  const only = versions.length === 1 ? (versions[0] as ReadVersion) : undefined;
  if (only !== undefined && hasCurrentShape(reference, only) && (!placement.contained || added.length === 0))
    return { item: physical(only), added: placement.contained ? [] : added, unioned: false };

  const inside = [...added, ...placement.moved.map((term) => renameIngest(term, reference))];
  const branches = versions.map((version) => {
    const branch = SelectQueryNode.cloneWithSelections(
      SelectQueryNode.createFrom([physical(version)]),
      projection(reference, version),
    );
    const where = conjunction(inside.map((term) => termFor(term, reference, version)));
    return where === undefined ? branch : { ...branch, where: WhereNode.create(where) };
  });
  const [first, ...rest] = branches as [SelectQueryNode, ...SelectQueryNode[]];
  const union =
    rest.length === 0
      ? first
      : SelectQueryNode.cloneWithSetOperations(
          first,
          rest.map((branch) => SetOperationNode.create("union", branch, true)),
        );
  return { item: AliasNode.create(union, IdentifierNode.create(reference.alias)), added: [], unioned: true };
}

/** In a select list, `ingest_ts` with no alias reads `__ingest_ts AS ingest_ts`, so the row key maps back to `ingestTs`. */
function aliasIngestSelections(node: SelectQueryNode, references: readonly Reference[]): SelectQueryNode {
  if (node.selections === undefined) return node;
  const selections = node.selections.map((selection) => {
    const inner = selection.selection;
    if (
      ReferenceNode.is(inner) &&
      ColumnNode.is(inner.column) &&
      inner.column.column.name === INGEST_ALIAS &&
      references.some((reference) => belongs(inner, reference))
    ) {
      return SelectionNode.create(
        AliasNode.create(
          ReferenceNode.create(ColumnNode.create(INGEST_COLUMN), inner.table),
          IdentifierNode.create(INGEST_ALIAS),
        ),
      );
    }
    return selection;
  });
  return { ...node, selections };
}

function rewriteSelect(node: SelectQueryNode, options: VersionUnionOptions): SelectQueryNode {
  const froms = node.from?.froms ?? [];
  const fromRefs = froms.map((item) => referenceOf(item, options.targets));
  const joinRefs = (node.joins ?? []).map((join) => referenceOf(join.table, options.targets));
  const references = [...fromRefs, ...joinRefs].filter((reference): reference is Reference => reference !== undefined);
  if (references.length === 0) return node;

  let where = terms(node.where?.where);
  const added: Node[] = [];
  const joins = node.joins ?? [];
  // A right or full join keeps rows the tables before it do not match, with those tables' columns NULL.
  const nulledFrom = (index: number) =>
    joins.slice(index).some((join) => join.joinType === "RightJoin" || join.joinType === "FullJoin");

  const newFroms = froms.map((item, index) => {
    const reference = fromRefs[index];
    if (reference === undefined) return item;
    const candidates = where.filter((term) => pushable(term, reference));
    const nullable = nulledFrom(0);
    const moved = nullable ? [] : candidates;
    const result = replacement(
      reference,
      { moved, bounding: nullable ? candidates : [], contained: nullable },
      options,
    );
    if (result.unioned) where = where.filter((term) => !moved.includes(term));
    added.push(...result.added);
    return result.item;
  });

  const newJoins = joins.map((join, index) => {
    const reference = joinRefs[index];
    if (reference === undefined) return join;
    const onTerms = terms(join.on?.on);
    // An inner or left join's table may take its own ON terms. Only an inner join's, with no right or full
    // join after it, may take WHERE terms: any other must still see the rows WHERE drops.
    const filters = join.joinType === "InnerJoin" || join.joinType === "LeftJoin";
    const takesWhere = join.joinType === "InnerJoin" && !nulledFrom(index + 1);
    const candidates = where.filter((term) => pushable(term, reference));
    const fromWhere = takesWhere ? candidates : [];
    const result = replacement(
      reference,
      {
        moved: [...(filters ? onTerms.filter((term) => pushable(term, reference)) : []), ...fromWhere],
        bounding: takesWhere ? [] : candidates,
        contained: !filters,
      },
      options,
    );
    if (result.unioned) where = where.filter((term) => !fromWhere.includes(term));
    const on = conjunction([...onTerms, ...result.added]);
    return on === undefined
      ? JoinNode.create(join.joinType, result.item)
      : JoinNode.createWithOn(join.joinType, result.item, on);
  });

  const filter = conjunction([...where, ...added]);
  let next: SelectQueryNode = {
    ...node,
    from: FromNode.create(newFroms),
    ...(node.joins === undefined ? {} : { joins: newJoins }),
  };
  if (filter === undefined) {
    const { where: _dropped, ...rest } = next;
    next = rest;
  } else {
    next = { ...next, where: WhereNode.create(filter) };
  }
  next = aliasIngestSelections(next, references);
  return mapChildren(next, (child) =>
    references.reduce((acc, reference) => renameIngest(acc, reference), child),
  ) as SelectQueryNode;
}

function rewrite(node: Node, options: VersionUnionOptions): Node {
  const inner = mapChildren(node, (child) => rewrite(child, options));
  return SelectQueryNode.is(inner) ? rewriteSelect(inner, options) : inner;
}

/**
 * Reads every version of a table as one, projected to the current shape.
 *
 * A table whose one readable version has the current shape is read in place, renamed to its physical
 * table. Otherwise it becomes a `UNION ALL` of one branch per version, each projecting every current column: as it is,
 * cast when its type changed, or `NULL` cast to its type when that version lacks it. Every predicate
 * that reads only that table, the derived `__ingest_ts` bound and a variant's discriminator included, is
 * emitted inside each branch, reading that version's columns the same way, and never as an outer `WHERE`
 * around the union, so every branch prunes. A table an outer join can fill with `NULL`s, or keeps whole,
 * takes only the discriminator and the ingest bound: its other terms stay where the query put them.
 *
 * Install it after `CamelCasePlugin`: it matches the snake_case names that plugin writes.
 */
export class VersionUnionPlugin implements KyselyPlugin {
  readonly #options: VersionUnionOptions;

  constructor(options: VersionUnionOptions) {
    this.#options = options;
  }

  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    return rewrite(args.node, this.#options) as RootOperationNode;
  }

  async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return args.result;
  }
}
