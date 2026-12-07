// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  AliasNode,
  AndNode,
  BinaryOperationNode,
  CastNode,
  ColumnNode,
  CommonTableExpressionNameNode,
  CommonTableExpressionNode,
  FromNode,
  HavingNode,
  IdentifierNode,
  JoinNode,
  type KyselyPlugin,
  OnNode,
  type OperationNode,
  OperatorNode,
  OrNode,
  ParensNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryId,
  type QueryResult,
  RawNode,
  ReferenceNode,
  type RootOperationNode,
  SelectionNode,
  SelectModifierNode,
  SelectQueryNode,
  SetOperationNode,
  TableNode,
  type UnknownRow,
  ValueNode,
  WhereNode,
  WithNode,
} from "kysely";
import { isQualifyModifier } from "kysely-basin/src/qualify";
import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import type { Column, Table, Variant } from "../table/define";
import { sameType, sqlTypeOf } from "../table/fields";
import { BACKFILL_COLUMN, INGEST_COLUMN, MARKER_COLUMN, toSnakeCase } from "../table/naming";
import { emptyTable } from "./empty";

/** One physical version a read can reach. */
export interface ReadVersion {
  readonly tableName: string;
  readonly fields: readonly StreamField[];
  /** Whether the version's table carries the cutover marker column, whose rows every read leaves out. */
  readonly marker?: boolean;
  /** The cutover it took over at: its rows ingested before it are read from the version before. */
  readonly from?: Date;
  /** The cutover the next version took over at: its rows ingested from it on are read from that one. */
  readonly until?: Date;
}

/** How a latest-wins or deduped read keeps one row per key. */
export interface ReadWindow {
  /** The key columns: one row is kept per distinct tuple. */
  readonly partition: readonly string[];
  /** The columns the kept row sorts first by, each descending. */
  readonly order: readonly string[];
  /** The column every copy of a key holds the same value in. Only a bound on it is pushed into each branch. */
  readonly fixedColumn: string | undefined;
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
  /** The window a latest-wins or deduped read keeps one row per key by, run once over every version. */
  readonly window: ReadWindow | undefined;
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

/** Whether a node may read a column of `reference`: a reference to one, a bare known column, or a subquery. */
function readsColumnOf(node: Node, reference: Reference): boolean {
  if (SelectQueryNode.is(node)) return true;
  if (RawNode.is(node) && !rawIsSafe(node)) return true;
  if (ReferenceNode.is(node)) return belongs(node, reference);
  if (ColumnNode.is(node)) return knownColumn(reference, node.column.name);
  return children(node).some((child) => readsColumnOf(child, reference));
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

/** Whether a node reads `column` of `reference`. */
function isColumn(node: Node, reference: Reference, column: string): boolean {
  return (
    ReferenceNode.is(node) &&
    ColumnNode.is(node.column) &&
    node.column.column.name === column &&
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

/** One side of a range a term sets on a column. */
interface Bound {
  readonly side: "lower" | "upper";
  readonly bound: Node;
}

/** The lower and upper bounds a set of terms sets on `column` of `reference`, in the order they appear. */
function boundsOn(candidates: readonly Node[], reference: Reference, column: string): Bound[] {
  const found: Bound[] = [];
  for (const term of candidates) {
    if (!BinaryOperationNode.is(term) || !OperatorNode.is(term.operator)) continue;
    let operator: string = term.operator.operator;
    let bound: Node;
    if (isColumn(term.leftOperand, reference, column)) bound = term.rightOperand;
    else if (isColumn(term.rightOperand, reference, column) && FLIP[operator] !== undefined) {
      bound = term.leftOperand;
      operator = FLIP[operator] as string;
    } else continue;
    if (operator === "between" && AndNode.is(bound)) {
      found.push({ side: "lower", bound: bound.left }, { side: "upper", bound: bound.right });
    } else if (operator === ">" || operator === ">=") found.push({ side: "lower", bound });
    else if (operator === "<" || operator === "<=") found.push({ side: "upper", bound });
    else if (operator === "=") found.push({ side: "lower", bound }, { side: "upper", bound });
  }
  return found;
}

/** `ingest >= bound - clockSkew` for a lower bound, `ingest < bound + maxLateness` for an upper one. */
function ingestTerm(reference: Reference, { side, bound }: Bound): Node {
  const { clockSkew, maxLateness } = reference.target.table;
  const ingest = qualified(reference.alias, INGEST_COLUMN);
  return side === "lower"
    ? BinaryOperationNode.create(ingest, OperatorNode.create(">="), shifted(bound, -clockSkew))
    : BinaryOperationNode.create(ingest, OperatorNode.create("<"), shifted(bound, maxLateness));
}

/**
 * The ingest-time bounds a set of terms implies for `reference`.
 *
 * A sink partitions only on `__ingest_ts`, so a bound on the table's own time column prunes nothing by
 * itself. A row whose time is `t` was ingested no earlier than `t - clockSkew` and no later than
 * `t + maxLateness`, so a query for `from <= t < to` also reads `__ingest_ts >= from - clockSkew` and
 * `__ingest_ts < to + maxLateness`, which prunes to the days the window can reach.
 *
 * A derived table is partitioned on its time column, which a bound on it prunes by itself, and its
 * `__ingest_ts` is when `materialize()` ran, which says nothing of a row's time. It takes no ingest bound.
 */
export function ingestBounds(candidates: readonly Node[], reference: Reference): Node[] {
  if (reference.target.table.derived) return [];
  return boundsOn(candidates, reference, reference.target.table.timeColumn).map((bound) =>
    ingestTerm(reference, bound),
  );
}

/**
 * The terms a latest-wins or deduped read pushes into each version's branch: every bound on the column
 * fixed per key, widened by `maxLateness`, then the ingest bound each widened bound implies.
 *
 * Every copy of a key holds the same value in that column, so a constant bound on it keeps all of a key's
 * copies or none, and cannot leave an older copy to win. A bound on any other column could, and so could a
 * bound that reads one, such as `started_at >= closed_at`, so neither is ever pushed.
 */
export function windowBounds(candidates: readonly Node[], reference: Reference, fixedColumn: string): Node[] {
  const { maxLateness } = reference.target.table;
  const fixed = qualified(reference.alias, fixedColumn);
  const constant = boundsOn(candidates, reference, fixedColumn).filter(({ bound }) => !readsColumnOf(bound, reference));
  const widened = constant.map(
    ({ side, bound }): Bound => ({ side, bound: shifted(bound, side === "lower" ? -maxLateness : maxLateness) }),
  );
  return [
    ...widened.map(({ side, bound }) =>
      BinaryOperationNode.create(fixed, OperatorNode.create(side === "lower" ? ">=" : "<="), bound),
    ),
    ...widened.map((bound) => ingestTerm(reference, bound)),
  ];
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

/**
 * What one version's branch reads of its own table and no other's: never a cutover marker row, and on a stable
 * stream only the rows ingested in its own window, from the cutover it took over at to the one the next version did.
 * Every version on one stream received every row in the overlap, so each row is read from exactly one of them.
 *
 * A row a backfill wrote is in one version alone, at its own time, which may fall outside that version's window, so
 * on a stable version each window bound also passes a row whose backfill column is `true`.
 */
function versionTerms(reference: Reference, version: ReadVersion): Node[] {
  const ingest = qualified(reference.alias, INGEST_COLUMN);
  const windowed = (term: Node): Node =>
    version.marker === true
      ? ParensNode.create(
          OrNode.create(
            term,
            BinaryOperationNode.create(
              qualified(reference.alias, BACKFILL_COLUMN),
              OperatorNode.create("="),
              ValueNode.createImmediate(true),
            ),
          ),
        )
      : term;
  return [
    ...(version.marker === true
      ? [
          BinaryOperationNode.create(
            qualified(reference.alias, MARKER_COLUMN),
            OperatorNode.create("is"),
            ValueNode.createImmediate(null),
          ),
        ]
      : []),
    ...(version.from === undefined
      ? []
      : [windowed(BinaryOperationNode.create(ingest, OperatorNode.create(">="), ValueNode.create(version.from)))]),
    ...(version.until === undefined
      ? []
      : [windowed(BinaryOperationNode.create(ingest, OperatorNode.create("<"), ValueNode.create(version.until)))]),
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

/**
 * The versions a read unions, oldest first: each table once, at its newest place in the manifest, and
 * none whose table is known to be missing. Empty when every version's table is.
 *
 * A stable stream's cutover splits only the versions read: each keeps the bound below the next version
 * read, and its own bound from its cutover only when a version before it is read. A version whose table
 * is missing holds no rows, so the version before it reads past that version's cutover, and the rows
 * ingested from it on, which the earlier version also received, are not dropped.
 */
function readable(target: ReadTarget, isMissing: ((tableName: string) => boolean) | undefined): ReadVersion[] {
  const unique = target.versions.filter(
    (version, index) => !target.versions.slice(index + 1).some((later) => later.tableName === version.tableName),
  );
  const present = unique.filter((version) => isMissing?.(version.tableName) !== true);
  return present.map((version, index) => {
    const { from, until: _until, ...rest } = version;
    const next = present[index + 1]?.from;
    return {
      ...rest,
      ...(from === undefined || index === 0 ? {} : { from }),
      ...(next === undefined ? {} : { until: next }),
    };
  });
}

/**
 * The FROM item a reference with no version present becomes: an empty table projecting every current
 * column at its type, and `__ingest_ts`. Every term moved into it is dropped, since it has no rows to drop.
 */
function emptyReplacement(reference: Reference): { item: Node; added: Node[]; unioned: boolean } {
  const columns = [
    ...reference.target.columns.map((column) => ({ name: column.column, type: column.stream })),
    { name: INGEST_COLUMN, type: { type: "timestamp" } as const },
  ];
  return {
    item: AliasNode.create(emptyTable(columns), IdentifierNode.create(reference.alias)),
    added: [],
    unioned: true,
  };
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
  if (versions.length === 0) return emptyReplacement(reference);
  if (target.window !== undefined) return windowed(reference, target.window, versions, placement);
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
  if (
    only !== undefined &&
    hasCurrentShape(reference, only) &&
    versionTerms(reference, only).length === 0 &&
    (!placement.contained || added.length === 0)
  )
    return { item: physical(only), added: placement.contained ? [] : added, unioned: false };

  const inside = [...added, ...placement.moved.map((term) => renameIngest(term, reference))];
  const branches = versions.map((version) => {
    const branch = SelectQueryNode.cloneWithSelections(
      SelectQueryNode.createFrom([physical(version)]),
      projection(reference, version),
    );
    const where = conjunction([
      ...inside.map((term) => termFor(term, reference, version)),
      ...versionTerms(reference, version),
    ]);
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

const NEWEST_START = "row_number() over (partition by ";
const NEWEST_END = " desc) = 1";

/** `row_number() over (partition by <key> order by <order> desc, …) = 1`, read through `alias`. */
function newestPerKey(alias: string, window: ReadWindow): Node {
  const partition = window.partition.map((column) => qualified(alias, column));
  const order = window.order.map((column) => qualified(alias, column));
  const fragments = [
    NEWEST_START,
    ...partition.slice(1).map(() => ", "),
    " order by ",
    ...order.slice(1).map(() => " desc, "),
    NEWEST_END,
  ];
  return RawNode.create(fragments, [...partition, ...order]);
}

/** A select that keeps what `from` holds whose window row number is 1, through kysely-basin's `QUALIFY` slot. */
function qualifyNewest(select: SelectQueryNode, alias: string, window: ReadWindow): SelectQueryNode {
  const modifier = SelectModifierNode.createWithExpression(
    RawNode.create(["qualify ", ""], [newestPerKey(alias, window)]),
  );
  return { ...select, endModifiers: [modifier] };
}

/** Every current column of `reference`, and the ingest column, read through its alias. */
function passThrough(reference: Reference): SelectionNode[] {
  return [...reference.target.columns.map((column) => column.column), INGEST_COLUMN].map((column) =>
    SelectionNode.create(qualified(reference.alias, column) as ReferenceNode),
  );
}

/**
 * The FROM item a latest-wins or deduped reference becomes: every version's branch, unioned, then one
 * `QUALIFY` over the union that keeps the newest row per key. Each branch takes only {@link windowBounds}.
 * Every other term stays where the query put it, so it filters the newest rows rather than choosing among
 * older ones. A variant's discriminator is such a term: it is added beside the query's own, or, when the
 * reference must keep its rows whole, applied in a select around the window.
 */
function windowed(
  reference: Reference,
  window: ReadWindow,
  versions: readonly ReadVersion[],
  placement: Placement,
): { item: Node; added: Node[]; unioned: boolean } {
  const { target, alias } = reference;
  const candidates = [...placement.moved, ...placement.bounding];
  const inside = window.fixedColumn === undefined ? [] : windowBounds(candidates, reference, window.fixedColumn);
  const branches = versions.map((version) => {
    const branch = SelectQueryNode.cloneWithSelections(
      SelectQueryNode.createFrom([
        AliasNode.create(TableNode.createWithSchema(target.namespace, version.tableName), IdentifierNode.create(alias)),
      ]),
      projection(reference, version),
    );
    const where = conjunction([
      ...inside.map((term) => termFor(term, reference, version)),
      ...versionTerms(reference, version),
    ]);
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
  // The window reads the projection, never a version's physical columns, which may lack or retype a key.
  const kept = qualifyNewest(
    SelectQueryNode.cloneWithSelections(
      SelectQueryNode.createFrom([AliasNode.create(union, IdentifierNode.create(alias))]),
      passThrough(reference),
    ),
    alias,
    window,
  );
  const discriminator = discriminatorTerm(reference);
  const [only] = discriminator;
  if (!placement.contained || only === undefined)
    return { item: AliasNode.create(kept, IdentifierNode.create(alias)), added: discriminator, unioned: false };
  const narrowed = {
    ...SelectQueryNode.cloneWithSelections(
      SelectQueryNode.createFrom([AliasNode.create(kept, IdentifierNode.create(alias))]),
      passThrough(reference),
    ),
    where: WhereNode.create(only),
  };
  return { item: AliasNode.create(narrowed, IdentifierNode.create(alias)), added: [], unioned: false };
}

/** Whether a select keeps the newest row per key of its one FROM item, aliased `alias`, as {@link qualifyNewest} writes it. */
function keepsNewest(select: SelectQueryNode, alias: string): boolean {
  const [modifier, ...more] = select.endModifiers ?? [];
  if (modifier === undefined || more.length > 0 || !isQualifyModifier(modifier)) return false;
  const [condition] = modifier.rawModifier.parameters;
  return (
    RawNode.is(condition) &&
    condition.sqlFragments[0] === NEWEST_START &&
    condition.sqlFragments.at(-1) === NEWEST_END &&
    soleFromAlias(select) === alias
  );
}

function soleFromAlias(select: SelectQueryNode): string | undefined {
  const [item, ...more] = select.from?.froms ?? [];
  return more.length === 0 && item !== undefined && AliasNode.is(item) && IdentifierNode.is(item.alias)
    ? item.alias.name
    : undefined;
}

/**
 * Whether a node is a FROM item {@link windowed} built: the newest-per-key select, or that select narrowed by a
 * variant's discriminator, under the reference's own alias. Read by shape, since a subquery Kysely built has
 * been through every plugin as its own root, and each rebuilds every node.
 */
function isWindowedItem(node: Node): boolean {
  if (!AliasNode.is(node) || !IdentifierNode.is(node.alias) || !SelectQueryNode.is(node.node)) return false;
  const alias = node.alias.name;
  const body = node.node;
  if (keepsNewest(body, alias)) return true;
  const [inner] = body.from?.froms ?? [];
  return (
    soleFromAlias(body) === alias &&
    inner !== undefined &&
    AliasNode.is(inner) &&
    SelectQueryNode.is(inner.node) &&
    keepsNewest(inner.node, alias)
  );
}

/** The prefix of every name {@link hoistWindows} gives a CTE it generates, reserved to Basin. */
const GENERATED_PREFIX = "__basin_w";
const GENERATED_NAME = /^__basin_w\d+$/;

function isGeneratedTable(node: TableNode): boolean {
  return node.table.schema === undefined && GENERATED_NAME.test(node.table.identifier.name);
}

function reserved(name: string): BasinError {
  return new BasinError(
    "refused",
    `"${name}" starts with "${GENERATED_PREFIX}", a prefix reserved for the CTEs Basin generates. Rename it.`,
  );
}

/**
 * Refuses a CTE the root defines, or a table it reads, named in the generated prefix. A name in it below the root
 * passes only where a subquery's own `WITH` defines it, which is where an earlier pass left a generated CTE.
 */
function refuseReservedNames(root: SelectQueryNode): void {
  for (const cte of root.with?.expressions ?? []) {
    const name = cte.name.table.table.identifier.name;
    if (name.startsWith(GENERATED_PREFIX)) throw reserved(name);
  }
  const walk = (node: Node, bound: ReadonlySet<string>): void => {
    let scope = bound;
    if (SelectQueryNode.is(node) && node !== root && node.with !== undefined) {
      const generated = node.with.expressions.filter((cte) => isGeneratedTable(cte.name.table));
      scope = new Set([...bound, ...generated.map((cte) => cte.name.table.table.identifier.name)]);
    }
    if (TableNode.is(node) && node.table.schema === undefined) {
      const name = node.table.identifier.name;
      if (name.startsWith(GENERATED_PREFIX) && !scope.has(name)) throw reserved(name);
    }
    for (const child of children(node)) walk(child, scope);
  };
  walk(root, new Set());
}

/** The first reference in `body` to a table its own FROM items do not name: what makes it correlated. */
function outerReference(body: Node): string | undefined {
  const own = new Set<string>();
  const declare = (node: Node): void => {
    if (ReferenceNode.is(node)) return;
    if (AliasNode.is(node) && IdentifierNode.is(node.alias)) own.add(node.alias.name);
    if (TableNode.is(node)) own.add(node.table.identifier.name);
    for (const child of children(node)) declare(child);
  };
  declare(body);
  const find = (node: Node): string | undefined => {
    if (ReferenceNode.is(node) && node.table !== undefined && !own.has(node.table.table.identifier.name))
      return node.table.table.identifier.name;
    for (const child of children(node)) {
      const found = find(child);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  return find(body);
}

/**
 * The query with each windowed FROM item that sits inside a subquery in a condition moved to a top-level CTE.
 *
 * Basin SQL refuses a window function inside a subquery in `WHERE`, `HAVING` or `ON`, nested `WITH` included,
 * and accepts one in a top-level CTE that such a subquery reads. Each item becomes a CTE named `__basin_w<n>`,
 * placed before the query's own CTEs, and read in its old place under its old alias. A window anywhere else
 * stays where it is.
 *
 * The `__basin_w` prefix is reserved, so a top-level CTE or an unqualified table named in it is refused. A CTE
 * named `__basin_w<n>` in a subquery's own `WITH` is taken for a generated one and moves up with the rest. A
 * windowed body that reads a table of the query around it cannot move, and is refused.
 */
export function hoistWindows(root: Node, isWindowed: (node: Node) => boolean = isWindowedItem): Node {
  if (!SelectQueryNode.is(root)) return root;
  refuseReservedNames(root);
  const hoisted: CommonTableExpressionNode[] = [];
  let n = 0;
  const generate = (body: OperationNode): TableNode => {
    n += 1;
    hoisted.push(CommonTableExpressionNode.create(CommonTableExpressionNameNode.create(`__basin_w${n}`), body));
    return TableNode.create(`__basin_w${n}`);
  };

  // A subquery Kysely built went through this plugin as its own root first, so it may carry generated CTEs
  // of its own. Each moves up to the root, renamed so it cannot collide, and its readers with it.
  const walk = (node: Node, inside: boolean, condition: boolean, renames: ReadonlyMap<string, string>): Node => {
    if (SelectQueryNode.is(node)) {
      const own = node.with?.expressions ?? [];
      const lifted = node === root ? [] : own.filter((cte) => isGeneratedTable(cte.name.table));
      let next: SelectQueryNode = node;
      let scope = renames;
      if (lifted.length > 0) {
        scope = new Map([
          ...renames,
          ...lifted.map(
            (cte) => [cte.name.table.table.identifier.name, generate(cte.expression).table.identifier.name] as const,
          ),
        ]);
        const kept = own.filter((cte) => !lifted.includes(cte));
        const { with: _lifted, ...rest } = node;
        next =
          node.with === undefined || kept.length === 0 ? rest : { ...node, with: { ...node.with, expressions: kept } };
      }
      return mapChildren(next, (child) => walk(child, inside || condition, false, scope));
    }
    if (TableNode.is(node) && isGeneratedTable(node)) {
      const renamed = renames.get(node.table.identifier.name);
      return renamed === undefined ? node : TableNode.create(renamed);
    }
    if (inside && isWindowed(node) && AliasNode.is(node) && IdentifierNode.is(node.alias)) {
      const outer = outerReference(node.node);
      if (outer !== undefined)
        throw new BasinError(
          "refused",
          `The window over "${node.alias.name}" reads "${outer}" from the query around it, so it cannot move to a top-level CTE, where Basin SQL accepts it.`,
        );
      return AliasNode.create(generate(node.node), node.alias);
    }
    const entering = condition || WhereNode.is(node) || HavingNode.is(node) || OnNode.is(node);
    return mapChildren(node, (child) => walk(child, inside, entering, renames));
  };

  const next = walk(root, false, false, new Map()) as SelectQueryNode;
  const [first, ...rest] = hoisted;
  if (first === undefined) return root;
  const generatedWith = [...rest, ...(next.with?.expressions ?? [])].reduce(
    (acc, expression) => WithNode.cloneWithExpression(acc, expression),
    WithNode.create(first),
  );
  const hoistedRoot: SelectQueryNode = {
    ...next,
    with: next.with === undefined ? generatedWith : { ...next.with, expressions: generatedWith.expressions },
  };
  return hoistedRoot;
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

function rewriteRoot(node: RootOperationNode, options: VersionUnionOptions): RootOperationNode {
  return hoistWindows(rewrite(node, options)) as RootOperationNode;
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
 * A latest-wins or deduped name is read through one `QUALIFY` over the union of every version, and its
 * branches take only the bound on its fixed-per-key column, widened, with the ingest bound it implies.
 * Read inside a subquery in a condition, that window moves to a top-level CTE ({@link hoistWindows}).
 *
 * A name every version of which is known to be missing reads as an empty table with the same columns,
 * so a read, a join or an `EXISTS` behaves as against a table with no rows, and Basin is never asked for it.
 *
 * Install it after `CamelCasePlugin`: it matches the snake_case names that plugin writes.
 */
export class VersionUnionPlugin implements KyselyPlugin {
  readonly #options: VersionUnionOptions;
  readonly #inputs = new WeakMap<QueryId, RootOperationNode>();

  constructor(options: VersionUnionOptions) {
    this.#options = options;
  }

  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    this.#inputs.set(args.queryId, args.node);
    return rewriteRoot(args.node, this.#options);
  }

  /** The query this plugin was handed under `queryId`, rewritten again against the versions missing now. */
  rewriteAgain(queryId: QueryId): RootOperationNode | undefined {
    const input = this.#inputs.get(queryId);
    return input === undefined ? undefined : rewriteRoot(input, this.#options);
  }

  async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return args.result;
  }
}
