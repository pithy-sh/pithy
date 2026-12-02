// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DefaultQueryCompiler, type ExplainNode, RawNode, type SelectQueryNode } from "kysely";
import { BasinSqlError } from "./error";
import { tokenize } from "./guard/tokens";
import { basinLiteral } from "./literal";
import { isQualifyModifier } from "./qualify";

function refuse(construct: string, message: string): never {
  throw new BasinSqlError(message, { construct });
}

/** The `EXPLAIN` options Basin names in its refusals. Any other option is refused as `EXPLAIN options`. */
const EXPLAIN_OPTIONS = new Set(["ANALYZE", "VERBOSE"]);

/**
 * Compiles Kysely queries to the Basin SQL dialect.
 *
 * Identifiers are double-quoted. Values are written into the SQL as literals, because Basin's API
 * takes one string with no parameters, so `compile().sql` is exactly what is sent and
 * `compile().parameters` is always empty. A `QUALIFY` added with `qualify()` is placed after
 * `HAVING`, where Basin reads it, rather than at the end of the query. Several are joined with `AND`,
 * each in its own parentheses.
 *
 * It never emits SQL Basin refuses. `explain()` compiles to `EXPLAIN` and `explain("json")` to Basin's
 * `EXPLAIN FORMAT JSON`; any other format, and any option such as `analyze`, is refused. Kysely's
 * `fetch` and `top` builders are refused with a pointer to `limit()`. Each refusal is a {@link BasinSqlError} naming its
 * construct.
 */
export class BasinQueryCompiler extends DefaultQueryCompiler {
  protected override appendValue(value: unknown): void {
    this.append(basinLiteral(value));
  }

  protected override appendImmediateValue(value: unknown): void {
    this.append(basinLiteral(value));
  }

  protected override visitExplain(node: ExplainNode): void {
    if (node.options !== undefined) {
      const start = this.getSql().length;
      this.visitNode(node.options);
      const named = tokenize(this.getSql().slice(start)).find((token) => EXPLAIN_OPTIONS.has(token.upper));
      const construct = named === undefined ? "EXPLAIN options" : `EXPLAIN ${named.upper}`;
      refuse(construct, `Basin SQL does not run ${construct}. Use explain() or explain("json").`);
    }
    if (node.format !== undefined && node.format !== "json") {
      const construct = `EXPLAIN FORMAT ${node.format.toUpperCase()}`;
      refuse(construct, `Basin SQL does not run ${construct}. Use explain() or explain("json").`);
    }
    this.append(node.format === "json" ? "explain format json" : "explain");
  }

  protected override visitFetch(): void {
    refuse("FETCH", "Basin SQL does not run FETCH FIRST or FETCH NEXT. Use limit().");
  }

  protected override visitTop(): void {
    refuse("TOP", "Basin SQL does not run TOP. Use limit().");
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
