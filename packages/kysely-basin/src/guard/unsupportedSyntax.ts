// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  DefaultQueryCompiler,
  type KyselyPlugin,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryResult,
  type RootOperationNode,
  type UnknownRow,
} from "kysely";
import { BasinSqlError } from "../error";
import { type Token, tokenize } from "./tokens";

/** How an {@link UnsupportedSyntaxPlugin} is configured. */
export interface UnsupportedSyntaxOptions {
  /**
   * Columns known never to hold `NULL`, by name as the query spells them at the point the plugin runs.
   * `NOT IN` is refused against any other column, because Basin SQL refuses it against a nullable one.
   */
  readonly nonNullableColumns?: readonly string[];
}

/** Statements Basin SQL never runs: it is read-only. */
const STATEMENTS = new Set([
  "INSERT",
  "UPDATE",
  "DELETE",
  "MERGE",
  "CREATE",
  "DROP",
  "ALTER",
  "TRUNCATE",
  "GRANT",
  "REVOKE",
]);

/** Words Basin SQL refuses wherever they appear, with what to write instead. */
const REFUSED_WORDS: ReadonlyMap<string, string> = new Map([
  ["UNNEST", "Unnest the list before it reaches the table, or read it whole."],
  ["PIVOT", "Group by the pivot column and pivot the rows in code."],
  ["UNPIVOT", "Select each column in its own UNION ALL branch."],
  ["LATERAL", "Join to a subquery that does not reference the outer row."],
  ["PERCENTILE_DISC", "Use percentile_cont or approx_percentile_cont."],
]);

const WILDCARD_MODIFIERS = new Set(["EXCLUDE", "EXCEPT", "REPLACE", "RENAME", "ILIKE"]);

/** What a parenthesized group may begin with and still hold a JOIN: a subquery. */
const SUBQUERY_STARTS = new Set(["SELECT", "WITH", "VALUES"]);

function refuse(construct: string, message: string): never {
  throw new BasinSqlError(message, { construct });
}

function isIdentifier(token: Token | undefined): token is Token {
  return token !== undefined && (token.type === "quoted" || token.type === "word");
}

/** The column name ending an `a.b.c` chain at `end`, or nothing when `end` is not an identifier. */
function columnEndingAt(tokens: readonly Token[], end: number): Token | undefined {
  const last = tokens[end];
  return isIdentifier(last) ? last : undefined;
}

/** The column name ending the `a.b.c` chain that starts at `start`, with the index just past the chain. */
function chainStartingAt(tokens: readonly Token[], start: number): [Token | undefined, number] {
  let i = start;
  let last: Token | undefined;
  while (isIdentifier(tokens[i])) {
    last = tokens[i];
    if (tokens[i + 1]?.text !== ".") return [last, i + 1];
    i += 2;
  }
  return [last, i];
}

/** The index of the `)` closing the `(` at `open`, or the end of the tokens when it is never closed. */
function closingParen(tokens: readonly Token[], open: number): number {
  let depth = 0;
  for (let i = open; i < tokens.length; i++) {
    if (tokens[i]?.text === "(") depth += 1;
    else if (tokens[i]?.text === ")" && --depth === 0) return i;
  }
  return tokens.length;
}

/**
 * When the group opened at `open` is, at its top level, `<operand> IN (…)`, the operand's column, or
 * an undefined column when the operand is an expression. Nothing when the group is any other shape.
 */
function inOperandOfGroup(tokens: readonly Token[], open: number): { column: Token | undefined } | undefined {
  let start = open + 1;
  let end = closingParen(tokens, open);
  while (tokens[start]?.text === "(" && closingParen(tokens, start) === end - 1) {
    start += 1;
    end -= 1;
  }

  let depth = 0;
  let inAt: number | undefined;
  for (let i = start; i < end; i++) {
    const token = tokens[i] as Token;
    if (token.text === "(") depth += 1;
    else if (token.text === ")") depth -= 1;
    else if (depth === 0 && token.type === "word") {
      if (token.upper === "AND" || token.upper === "OR") return undefined;
      if (token.upper === "IN" && inAt === undefined && tokens[i - 1]?.upper !== "NOT") inAt = i;
    }
  }
  if (inAt === undefined || tokens[inAt + 1]?.text !== "(") return undefined;

  const [chain, after] = chainStartingAt(tokens, start);
  return { column: after === inAt ? chain : undefined };
}

/**
 * Refuses SQL that Basin SQL does not run, before it is sent.
 *
 * Refused: DDL and DML, named `WINDOW` clauses and `OVER name`, `UNNEST`, `PIVOT`, `UNPIVOT`, wildcard
 * modifiers on `*` (`EXCLUDE`, `EXCEPT`, `REPLACE`, `RENAME`, `ILIKE`), nested or parenthesized joins,
 * `LATERAL` and `APPLY`, `PERCENTILE_DISC`, and `NOT IN` against a column not declared non-nullable.
 * Each refusal is a {@link BasinSqlError} whose `construct` names what was refused.
 *
 * It reads the query as SQL, raw fragments included, so it works on any Kysely instance: a DuckDB one
 * standing in for Basin refuses exactly what Basin would.
 */
export class UnsupportedSyntaxPlugin implements KyselyPlugin {
  readonly #nonNullable: ReadonlySet<string>;
  readonly #compiler = new DefaultQueryCompiler();

  constructor(options: UnsupportedSyntaxOptions = {}) {
    this.#nonNullable = new Set(options.nonNullableColumns ?? []);
  }

  transformQuery(args: PluginTransformQueryArgs): RootOperationNode {
    const { sql } = this.#compiler.compileQuery(args.node, args.queryId);
    this.check(tokenize(sql));
    return args.node;
  }

  async transformResult(args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
    return args.result;
  }

  private check(tokens: readonly Token[]): void {
    const frames: Array<string | undefined> = [];

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i] as Token;
      const next = tokens[i + 1];

      if (token.type === "punct") {
        if (token.text === "(") frames.push(next?.upper);
        else if (token.text === ")") frames.pop();
        else if (token.text === "*" && next?.type === "word" && WILDCARD_MODIFIERS.has(next.upper)) {
          refuse(
            `* ${next.upper}`,
            `Basin SQL does not run the wildcard modifier * ${next.upper}. Name the columns to select.`,
          );
        }
        continue;
      }
      if (token.type !== "word") continue;

      const word = token.upper;
      if (STATEMENTS.has(word)) {
        refuse(word, `Basin SQL is read-only. It does not run ${word}.`);
      }
      const hint = REFUSED_WORDS.get(word);
      if (hint !== undefined) {
        refuse(word, `Basin SQL does not run ${word}. ${hint}`);
      }
      if (word === "APPLY" && (tokens[i - 1]?.upper === "CROSS" || tokens[i - 1]?.upper === "OUTER")) {
        refuse(
          "LATERAL",
          `Basin SQL does not run LATERAL, which ${tokens[i - 1]?.upper} APPLY is. ${REFUSED_WORDS.get("LATERAL")}`,
        );
      }
      if (
        (word === "WINDOW" && isIdentifier(next) && tokens[i + 2]?.upper === "AS") ||
        (word === "OVER" && isIdentifier(next))
      ) {
        refuse("WINDOW", "Basin SQL does not run a named WINDOW clause. Write the window inline: OVER (...).");
      }
      if (word === "JOIN" && frames.length > 0 && !SUBQUERY_STARTS.has(frames.at(-1) ?? "")) {
        refuse("nested join", "Basin SQL does not run a nested join. Join each table at the top level of FROM.");
      }
      if (word === "NOT") this.checkNotIn(tokens, i);
    }
  }

  /** `x NOT IN (…)`, `NOT x IN (…)` and `NOT (x IN (…))`: refused unless `x` is a column declared non-nullable. */
  private checkNotIn(tokens: readonly Token[], at: number): void {
    let column: Token | undefined;
    if (tokens[at + 1]?.upper === "IN") {
      column = columnEndingAt(tokens, at - 1);
    } else if (tokens[at + 1]?.text === "(") {
      const operand = inOperandOfGroup(tokens, at + 1);
      if (operand === undefined) return;
      column = operand.column;
    } else {
      const [chain, after] = chainStartingAt(tokens, at + 1);
      if (chain === undefined || tokens[after]?.upper !== "IN") return;
      column = chain;
    }

    if (column === undefined) {
      refuse(
        "NOT IN",
        "Basin SQL refuses NOT IN against a nullable column, and this one is an expression. Use NOT EXISTS.",
      );
    }
    if (this.#nonNullable.has(column.text)) return;
    refuse(
      "NOT IN",
      `Basin SQL refuses NOT IN against a nullable column, and "${column.text}" is not declared non-nullable. Declare it in nonNullableColumns, or use NOT EXISTS.`,
    );
  }
}
