// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  AliasNode,
  ColumnNode,
  IdentifierNode,
  type KyselyPlugin,
  type OperationNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryId,
  type QueryResult,
  ReferenceNode,
  type RootOperationNode,
  SelectAllNode,
  SelectQueryNode,
  TableNode,
  type UnknownRow,
} from "kysely";
import type { StreamType } from "../pipelines/client";
import { sameType } from "../table/fields";
import type { ReadTarget } from "./union";

/**
 * The stream type of each result column a query names, by the column it was selected from: `null` for
 * an alias over an expression, a name two of its tables give different types, or a column renamed
 * from a source it cannot tell. A result column missing here, such as one read from a subquery under
 * its own name, is found by its name instead.
 */
export type ResultTypes = ReadonlyMap<string, StreamType | null>;

/** How a {@link ResultTypesPlugin} is configured. */
export interface ResultTypesOptions {
  /** Each name a query may read, by its snake_case key. */
  readonly targets: ReadonlyMap<string, ReadTarget>;
  /** Where each query's result types are kept, by its query id. */
  readonly results: WeakMap<QueryId, ResultTypes>;
}

function tableKey(node: TableNode): string {
  return node.table.identifier.name;
}

interface Sources {
  /** Each known table a select reads, by the name a reference to it spells: its alias, or its own name. */
  readonly tables: Map<string, ReadTarget>;
  /** Whether the select also reads something that is not one of the tables, such as a subquery. */
  readonly opaque: boolean;
}

function sources(node: SelectQueryNode, targets: ReadonlyMap<string, ReadTarget>): Sources {
  const tables = new Map<string, ReadTarget>();
  let opaque = false;
  const add = (from: OperationNode) => {
    const table = TableNode.is(from) ? from : AliasNode.is(from) && TableNode.is(from.node) ? from.node : undefined;
    const target = table === undefined ? undefined : targets.get(tableKey(table));
    if (target === undefined) opaque = true;
    else if (AliasNode.is(from) && IdentifierNode.is(from.alias)) tables.set(from.alias.name, target);
    else tables.set(target.key, target);
  };
  for (const from of node.from?.froms ?? []) add(from);
  for (const join of node.joins ?? []) add(join.table);
  return { tables, opaque };
}

/**
 * The one type a column name holds across these tables: `null` when they disagree, and `undefined`
 * when none of them has it.
 */
function typeOf(column: string, tables: Iterable<ReadTarget>): StreamType | null | undefined {
  let found: StreamType | undefined;
  for (const target of tables) {
    const stream = target.columns.find((candidate) => candidate.column === column)?.stream;
    if (stream === undefined) continue;
    if (found !== undefined && !sameType(found, stream)) return null;
    found = stream;
  }
  return found;
}

/** Each result column whose source this can tell. A column it cannot tell is left out. */
function selectionTypes(
  node: SelectQueryNode,
  targets: ReadonlyMap<string, ReadTarget>,
): Map<string, StreamType | null> {
  const { tables, opaque } = sources(node, targets);
  const types = new Map<string, StreamType | null>();
  const record = (name: string, type: StreamType | null | undefined) => {
    if (type !== undefined) types.set(name, type);
  };
  const reading = (table: TableNode | undefined): ReadTarget[] | undefined => {
    if (table === undefined) return opaque ? undefined : [...tables.values()];
    const target = tables.get(tableKey(table));
    return target === undefined ? undefined : [target];
  };
  const resolve = (column: string, table: TableNode | undefined) => {
    const from = reading(table);
    return from === undefined ? undefined : typeOf(column, from);
  };
  const all = (from: readonly ReadTarget[] | undefined) => {
    for (const target of from ?? [])
      for (const column of target.columns) record(column.column, typeOf(column.column, from ?? []));
  };
  for (const { selection } of node.selections ?? []) {
    if (SelectAllNode.is(selection)) all(reading(undefined));
    else if (ColumnNode.is(selection)) record(selection.column.name, resolve(selection.column.name, undefined));
    else if (ReferenceNode.is(selection)) {
      if (SelectAllNode.is(selection.column)) all(reading(selection.table));
      else record(selection.column.column.name, resolve(selection.column.column.name, selection.table));
    } else if (AliasNode.is(selection) && IdentifierNode.is(selection.alias)) {
      const source = selection.node;
      const column =
        ReferenceNode.is(source) && ColumnNode.is(source.column)
          ? { name: source.column.column.name, table: source.table }
          : ColumnNode.is(source)
            ? { name: source.column.name, table: undefined }
            : undefined;
      if (column === undefined) record(selection.alias.name, null);
      else {
        const type = resolve(column.name, column.table);
        record(selection.alias.name, type === undefined && column.name !== selection.alias.name ? null : type);
      }
    }
  }
  return types;
}

/**
 * Records, for each select, the stream type of every result column by the table column it was read
 * from, so a struct selected under an alias, or named the same as a column of another type in another
 * table, still decodes by its own type. Run before the version union, on the query as it was written.
 */
export class ResultTypesPlugin implements KyselyPlugin {
  readonly #options: ResultTypesOptions;

  constructor(options: ResultTypesOptions) {
    this.#options = options;
  }

  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    if (SelectQueryNode.is(args.node)) {
      this.#options.results.set(args.queryId, selectionTypes(args.node, this.#options.targets));
    }
    return args.node;
  }

  async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return args.result;
  }
}
