// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DefaultQueryCompiler, RawNode, type SelectQueryNode } from "kysely";
import { basinLiteral } from "./literal";
import { isQualifyModifier } from "./qualify";

/**
 * Compiles Kysely queries to the Basin SQL dialect.
 *
 * Identifiers are double-quoted. Values are written into the SQL as literals, because Basin's API
 * takes one string with no parameters, so `compile().sql` is exactly what is sent and
 * `compile().parameters` is always empty. A `QUALIFY` added with `qualify()` is placed after
 * `HAVING`, where Basin reads it, rather than at the end of the query. Several are joined with `AND`,
 * each in its own parentheses.
 */
export class BasinQueryCompiler extends DefaultQueryCompiler {
  protected override appendValue(value: unknown): void {
    this.append(basinLiteral(value));
  }

  protected override appendImmediateValue(value: unknown): void {
    this.append(basinLiteral(value));
  }

  protected override visitSelectQuery(node: SelectQueryNode): void {
    const qualifiers = node.endModifiers?.filter(isQualifyModifier) ?? [];
    if (qualifiers.length === 0) {
      super.visitSelectQuery(node);
      return;
    }

    const rest = node.endModifiers?.filter((modifier) => !isQualifyModifier(modifier)) ?? [];
    const conditions = qualifiers.map((modifier) => modifier.rawModifier.parameters[0]);
    const fragments =
      conditions.length === 1 ? ["qualify ", ""] : ["qualify (", ...conditions.slice(1).map(() => ") and ("), ")"];
    const qualify = RawNode.create(fragments, conditions);
    const slot = node.having === undefined ? qualify : RawNode.create(["", " ", ""], [node.having, qualify]);

    super.visitSelectQuery({
      ...node,
      // The `having` slot is the last one Kysely emits before set operations, ORDER BY and LIMIT.
      having: slot as unknown as NonNullable<SelectQueryNode["having"]>,
      ...(rest.length === 0 ? { endModifiers: undefined } : { endModifiers: rest }),
    });
  }
}
