// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  type Expression,
  type OperationNode,
  type RawBuilder,
  RawNode,
  SelectModifierNode,
  type SqlBool,
  sql,
} from "kysely";

const FRAGMENTS = ["qualify ", ""] as const;

/**
 * A `QUALIFY` condition, which filters on a window function's result. Add it with `modifyEnd`:
 *
 * ```ts
 * db.selectFrom("analytics.page_views")
 *   .select(["session_id", "page"])
 *   .modifyEnd(qualify(sql`row_number() over (partition by session_id order by occurred_at desc) = 1`))
 * ```
 *
 * `BasinQueryCompiler` places it after `HAVING` and before `ORDER BY`, wherever it was added. Several
 * are joined with `AND`.
 */
export function qualify(condition: Expression<SqlBool>): RawBuilder<unknown> {
  return sql`qualify ${condition}`;
}

/** The node a `qualify()` call leaves on a query, with the condition it carries. */
export interface QualifyModifier extends SelectModifierNode {
  readonly rawModifier: RawNode & { readonly parameters: readonly [OperationNode] };
}

/** Whether an end modifier is a `qualify()` condition. */
export function isQualifyModifier(node: OperationNode): node is QualifyModifier {
  if (!SelectModifierNode.is(node) || node.rawModifier === undefined || !RawNode.is(node.rawModifier)) return false;
  const { sqlFragments, parameters } = node.rawModifier;
  return (
    parameters.length === 1 &&
    sqlFragments.length === FRAGMENTS.length &&
    sqlFragments.every((fragment, index) => fragment.toLowerCase() === FRAGMENTS[index])
  );
}
