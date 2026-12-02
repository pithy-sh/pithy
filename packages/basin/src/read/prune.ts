// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { AliasNode, type OperationNode, SelectQueryNode, SetOperationNode, TableNode } from "kysely";

function isNode(value: unknown): value is OperationNode {
  return typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string";
}

/** The physical table a union branch reads, when it reads exactly one. */
function branchTable(branch: OperationNode): string | undefined {
  if (!SelectQueryNode.is(branch) || branch.joins !== undefined || branch.from?.froms.length !== 1) return undefined;
  const item = branch.from.froms[0];
  const table = item !== undefined && AliasNode.is(item) ? item.node : item;
  return table !== undefined && TableNode.is(table) ? table.table.identifier.name : undefined;
}

/**
 * A compiled query with every version branch whose table is missing taken out of its union.
 *
 * It recognizes a version union by its shape, not by identity, because Kysely rebuilds nodes as it
 * embeds a subquery: a `UNION ALL` every branch of which reads one table that is a known version table.
 * At least one branch is kept, so a table with no readable version still fails as Basin reports it.
 */
export function pruneMissing(
  node: OperationNode,
  versionTables: ReadonlySet<string>,
  isMissing: (table: string) => boolean,
): OperationNode {
  const mapped: Record<string, unknown> = {};
  let changed = false;
  for (const [key, value] of Object.entries(node)) {
    if (Array.isArray(value)) {
      const items = value.map((item) => (isNode(item) ? pruneMissing(item, versionTables, isMissing) : item));
      if (items.some((item, index) => item !== value[index])) changed = true;
      mapped[key] = items;
    } else if (isNode(value)) {
      const item = pruneMissing(value, versionTables, isMissing);
      if (item !== value) changed = true;
      mapped[key] = item;
    } else mapped[key] = value;
  }
  const current = (changed ? mapped : node) as OperationNode;
  if (!SelectQueryNode.is(current) || current.setOperations === undefined || current.setOperations.length === 0)
    return current;

  const { setOperations, ...head } = current;
  const branches: SelectQueryNode[] = [
    head as SelectQueryNode,
    ...setOperations.map((operation) => operation.expression as SelectQueryNode),
  ];
  const tables = branches.map(branchTable);
  const isVersionUnion =
    setOperations.every((operation) => operation.operator === "union" && operation.all) &&
    tables.every((table) => table !== undefined && versionTables.has(table));
  if (!isVersionUnion) return current;

  const kept = branches.filter((_, index) => !isMissing(tables[index] as string));
  if (kept.length === branches.length) return current;
  const survivors = kept.length === 0 ? [branches.at(-1) as SelectQueryNode] : kept;
  const [first, ...rest] = survivors as [SelectQueryNode, ...SelectQueryNode[]];
  return rest.length === 0
    ? first
    : SelectQueryNode.cloneWithSetOperations(
        first,
        rest.map((branch) => SetOperationNode.create("union", branch, true)),
      );
}
