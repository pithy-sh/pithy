// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type {
  KyselyPlugin,
  PluginTransformQueryArgs,
  PluginTransformResultArgs,
  QueryResult,
  RootOperationNode,
  UnknownRow,
} from "kysely";
import { BasinQueryCompiler } from "../compiler";
import { BasinSqlError } from "../error";
import { type Token, tokenize } from "./tokens";

/** How an {@link UnsupportedSyntaxPlugin} is configured. */
export interface UnsupportedSyntaxOptions {
  /**
   * Columns known never to hold `NULL`, by name as the query spells them at the point the plugin runs.
   * `NOT IN (subquery)` is refused against any other column, because Basin SQL refuses it against a
   * nullable one. `NOT IN` against a literal list is never refused: Basin runs it.
   */
  readonly nonNullableColumns?: readonly string[];
}

/**
 * Statements Basin SQL never runs: it is read-only. Refused where a statement or a parenthesized query
 * starts, so a column may share the name.
 */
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
  "COPY",
  "PREPARE",
  "EXECUTE",
  "DEALLOCATE",
]);

/** What follows `CREATE`, `DROP` or `ALTER` when it starts a statement. */
const SCHEMA_OBJECTS = new Set([
  "TABLE",
  "VIEW",
  "SCHEMA",
  "INDEX",
  "DATABASE",
  "NAMESPACE",
  "CATALOG",
  "FUNCTION",
  "SEQUENCE",
  "TYPE",
  "ROLE",
  "USER",
  "OR",
  "IF",
  "TEMP",
  "TEMPORARY",
  "EXTERNAL",
  "UNIQUE",
  "MATERIALIZED",
]);

/** What follows `GRANT` or `REVOKE` when it starts a statement: a privilege, or a role's grant option. */
const PRIVILEGES = new Set([
  "SELECT",
  "INSERT",
  "UPDATE",
  "DELETE",
  "ALL",
  "USAGE",
  "CREATE",
  "EXECUTE",
  "REFERENCES",
  "TRIGGER",
  "TRUNCATE",
  "CONNECT",
  "TEMPORARY",
  "TEMP",
  "ROLE",
  "ADMIN",
  "GRANT",
]);

/** Keywords that continue an expression, so a statement word before one is a column, not a statement. */
const EXPRESSION_WORDS = new Set([
  "SIMILAR",
  "AT",
  "COLLATE",
  "IS",
  "NOT",
  "IN",
  "LIKE",
  "ILIKE",
  "BETWEEN",
  "AND",
  "OR",
]);

/** The names of a chain starting at `start` that could be a table or a statement's name. */
function nameAt(tokens: readonly Token[], start: number): [Token[], number] {
  if (EXPRESSION_WORDS.has(wordOf(tokens[start]) ?? "")) return [[], start];
  return namesStartingAt(tokens, start);
}

/** What may follow a statement that ends where its operand ends. */
function endsStatement(token: Token | undefined): boolean {
  return token === undefined || token.text === ")" || token.text === ";" || token.text === ",";
}

/** Words Basin SQL refuses wherever they appear, with what to write instead. */
const REFUSED_WORDS: ReadonlyMap<string, string> = new Map([
  ["UNNEST", "Unnest the list before it reaches the table, or read it whole."],
  ["PIVOT", "Group by the pivot column and pivot the rows in code."],
  ["UNPIVOT", "Select each column in its own UNION ALL branch."],
  ["LATERAL", "Join to a subquery that does not reference the outer row."],
  ["PERCENTILE_DISC", "Use percentile_cont or approx_percentile_cont."],
  ["VALUES", "Select the rows from a table, or build them in code."],
  ["TABLESAMPLE", "Basin accepts it and reads every row anyway. Filter the rows, or use limit()."],
]);

/** Statements that read no table and still run. */
const TABLELESS_STATEMENTS = new Set(["SET", "SHOW", "DESCRIBE"]);

/** Functions whose own syntax holds `FROM`, which names no table. */
const FROM_FUNCTIONS = new Set(["EXTRACT", "SUBSTRING", "TRIM", "OVERLAY"]);

/** Words that start a clause, ending a `FROM` list. */
const CLAUSES = new Set([
  "SELECT",
  "WHERE",
  "GROUP",
  "HAVING",
  "QUALIFY",
  "WINDOW",
  "ORDER",
  "LIMIT",
  "OFFSET",
  "UNION",
  "INTERSECT",
  "EXCEPT",
]);

/** The words a select list starts after. A wildcard `*` or a `TOP` follows one; a multiplication does not. */
const SELECT_LIST_STARTS = new Set(["SELECT", "DISTINCT", "ALL"]);

/** The one setting Basin SQL lets SET change, and the values it takes. */
const SETTING = "stats.enabled";
const SETTING_VALUES = new Set(["TRUE", "FALSE"]);

const WILDCARD_MODIFIERS = new Set(["EXCLUDE", "EXCEPT", "REPLACE", "RENAME", "ILIKE"]);

/** What a parenthesized group may begin with and still hold a JOIN: a subquery. */
const SUBQUERY_STARTS = new Set(["SELECT", "WITH"]);

/** Brackets that open a group, with the bracket that closes each. */
const OPENERS = new Set(["(", "[", "{"]);
const CLOSERS = new Set([")", "]", "}"]);

/**
 * Whether the statement word at `at` is followed by a statement's shape, so `(DELETE FROM t)` reads as a
 * statement and `(delete) = 1` or `substring(copy FROM 2)` as a column. `before` is the word ahead of
 * the enclosing `(`.
 */
function hasStatementShape(tokens: readonly Token[], at: number, before: string | undefined): boolean {
  const next = tokens[at + 1];
  switch (tokens[at]?.upper) {
    case "DELETE":
      return wordOf(next) === "FROM" && !FROM_FUNCTIONS.has(before ?? "");
    case "INSERT":
    case "MERGE":
      return wordOf(next) === "INTO";
    case "UPDATE": {
      const [names, after] = nameAt(tokens, at + 1);
      return names.length > 0 && wordOf(tokens[after]) === "SET";
    }
    case "CREATE":
    case "DROP":
    case "ALTER":
      return SCHEMA_OBJECTS.has(wordOf(next) ?? "");
    case "COPY": {
      if (next?.text === "(") return true;
      const [names, after] = nameAt(tokens, at + 1);
      const then = tokens[after];
      return names.length > 0 && (wordOf(then) === "TO" || wordOf(then) === "FROM" || then?.text === "(");
    }
    case "GRANT":
    case "REVOKE":
      return PRIVILEGES.has(wordOf(next) ?? "");
    case "TRUNCATE": {
      const [names, after] = nameAt(tokens, wordOf(next) === "TABLE" ? at + 2 : at + 1);
      return names.length > 0 && endsStatement(tokens[after]);
    }
    case "PREPARE":
      return (
        nameAt(tokens, at + 1)[0].length === 1 && (wordOf(tokens[at + 2]) === "AS" || tokens[at + 2]?.text === "(")
      );
    case "EXECUTE":
      return nameAt(tokens, at + 1)[0].length === 1 && (endsStatement(tokens[at + 2]) || tokens[at + 2]?.text === "(");
    case "DEALLOCATE": {
      const name = wordOf(next) === "PREPARE" ? at + 2 : at + 1;
      return nameAt(tokens, name)[0].length === 1 && endsStatement(tokens[name + 1]);
    }
    default:
      return false;
  }
}

/**
 * An `IN (…)` list at `list` whose first value is a parenthesized subquery followed by more values:
 * Basin fails to parse it, `NOT IN` or not. A subquery later in the list parses.
 */
function checkInList(tokens: readonly Token[], list: number): void {
  if (tokens[list]?.text !== "(" || !holdsSubquery(tokens, list + 1)) return;
  if (tokens[closingParen(tokens, list + 1) + 1]?.text !== ",") return;
  refuse(
    "IN list with a leading subquery",
    "Basin SQL fails to parse an IN list with a leading subquery followed by more values. Put the subquery after the literal values, or compare it separately.",
  );
}

/** One parenthesized or bracketed group, or the whole statement. */
interface Frame {
  /** The word just inside the `(`. */
  readonly first: string | undefined;
  /** The word just before the `(`, such as a function's name. */
  readonly before: string | undefined;
  /** Whether the group is the column list of `DISTINCT ON (…)`, which a select list follows. */
  readonly distinctOn: boolean;
  /** The clause the tokens at this depth are in, as far as the guard tracks one. */
  clause: "FROM" | "OTHER" | undefined;
  /** Whether the tokens at this depth are a condition: in `WHERE`, `HAVING` or `ON`, or an expression inside one. */
  predicate: boolean;
  /** Whether the tokens at this depth are a select list, or an expression inside one. */
  selectList: boolean;
  /** How many `CASE` expressions are open at this depth. */
  cases: number;
  /** Whether this group is an expression inside a `CASE` of a select list. */
  inSelectCase: boolean;
  /** Whether this group is, or sits inside, a subquery written in a condition. */
  inPredicateSubquery: boolean;
}

/** Words that start a clause which is no condition, at the depth they appear. */
const NOT_PREDICATE = new Set([...CLAUSES, "FROM", "JOIN"].filter((word) => word !== "WHERE" && word !== "HAVING"));

/**
 * A clause word that sits inside an expression rather than starting a clause: the `FROM` of
 * `IS [NOT] DISTINCT FROM` or of `EXTRACT(… FROM …)`, and the `GROUP` of `WITHIN GROUP`.
 */
function continuesExpression(word: string, previous: string | undefined, before: string | undefined): boolean {
  if (word === "FROM") return previous === "DISTINCT" || FROM_FUNCTIONS.has(before ?? "");
  return word === "GROUP" && previous === "WITHIN";
}

/** The frame a `(` at `open` pushes inside `parent`: a subquery starts afresh, an expression inherits its place. */
function frameAt(tokens: readonly Token[], open: number, parent: Frame): Frame {
  const paren = tokens[open]?.text === "(";
  const previous = tokens[open - 1];
  const opened = {
    first: paren ? wordOf(tokens[open + 1]) : undefined,
    before: paren ? wordOf(previous) : undefined,
    distinctOn: paren && wordOf(previous) === "ON" && wordOf(tokens[open - 2]) === "DISTINCT",
    clause: undefined,
    cases: 0,
  };
  if (paren && holdsSubquery(tokens, open)) {
    return {
      ...opened,
      predicate: false,
      selectList: false,
      inSelectCase: false,
      inPredicateSubquery: parent.inPredicateSubquery || parent.predicate,
    };
  }
  return {
    ...opened,
    predicate: parent.predicate,
    selectList: parent.selectList,
    inSelectCase: parent.inSelectCase || (parent.selectList && parent.cases > 0),
    inPredicateSubquery: parent.inPredicateSubquery,
  };
}

/**
 * Compiles a query the way the Basin dialect does, so the guard reads what Basin would receive on any
 * Kysely instance. A value is written as `?`: the guard needs to know a value is there, not what it is,
 * and a `$n` left in the SQL is then one a raw fragment wrote.
 */
class GuardQueryCompiler extends BasinQueryCompiler {
  protected override appendValue(): void {
    this.append("?");
  }
}

function refuse(construct: string, message: string): never {
  throw new BasinSqlError(message, { construct });
}

/** A token's upper-cased text when it is a bare word, so a string or quoted name never reads as a keyword. */
function wordOf(token: Token | undefined): string | undefined {
  return token?.type === "word" ? token.upper : undefined;
}

function isIdentifier(token: Token | undefined): token is Token {
  return token !== undefined && (token.type === "quoted" || token.type === "word");
}

/** The column name ending an `a.b.c` chain at `end`, or nothing when `end` is not an identifier. */
function columnEndingAt(tokens: readonly Token[], end: number): Token | undefined {
  const last = tokens[end];
  return isIdentifier(last) ? last : undefined;
}

/** The names of the `a.b.c` chain that starts at `start`, with the index just past the chain. */
function namesStartingAt(tokens: readonly Token[], start: number): [Token[], number] {
  const names: Token[] = [];
  let i = start;
  while (isIdentifier(tokens[i])) {
    names.push(tokens[i] as Token);
    if (tokens[i + 1]?.text !== ".") return [names, i + 1];
    i += 2;
  }
  return [names, i];
}

/** The column name ending the `a.b.c` chain that starts at `start`, with the index just past the chain. */
function chainStartingAt(tokens: readonly Token[], start: number): [Token | undefined, number] {
  const [names, after] = namesStartingAt(tokens, start);
  return [names.at(-1), after];
}

/** Whether the `(` at `open`, under any further parentheses, holds a subquery rather than a list. */
function holdsSubquery(tokens: readonly Token[], open: number): boolean {
  let i = open;
  while (tokens[i]?.text === "(") i += 1;
  return i > open && SUBQUERY_STARTS.has(wordOf(tokens[i]) ?? "");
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
 * When the group opened at `open` is, at its top level, `<operand> IN (…)`, the operand's column (or
 * undefined when the operand is an expression) and where its `IN` is. Nothing for any other shape.
 */
function inOperandOfGroup(
  tokens: readonly Token[],
  open: number,
): { column: Token | undefined; inAt: number } | undefined {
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
      if (token.upper === "IN" && inAt === undefined && wordOf(tokens[i - 1]) !== "NOT") inAt = i;
    }
  }
  if (inAt === undefined || tokens[inAt + 1]?.text !== "(") return undefined;

  const [chain, after] = chainStartingAt(tokens, start);
  return { column: after === inAt ? chain : undefined, inAt };
}

/**
 * Refuses SQL that Basin SQL does not run, before it is sent.
 *
 * Refused: DDL, DML, `COPY` and `PREPARE` where a statement or a parenthesized query starts, or after
 * `DESCRIBE` or `SHOW`; `SELECT … INTO`; named `WINDOW` clauses and `OVER name`; `UNNEST`, `PIVOT`,
 * `UNPIVOT`, `VALUES` and `TABLESAMPLE`; wildcard modifiers on `*` (`EXCLUDE`, `EXCEPT`, `REPLACE`,
 * `RENAME`, `ILIKE`); nested or parenthesized joins; `LATERAL` and `APPLY`; `PERCENTILE_DISC`;
 * `NOT IN (subquery)` against a column not declared non-nullable; an `IN` or `NOT IN` list with a
 * leading subquery; a query naming no table; a second statement; `WITH RECURSIVE`; a `MATERIALIZED`
 * CTE; `EXPLAIN ANALYZE`, `EXPLAIN VERBOSE`, any `EXPLAIN FORMAT` but `JSON` and any parenthesized
 * `EXPLAIN (…)`; `SET` of anything but `stats.enabled`; `FETCH` and `TOP`; a `$n` placeholder;
 * `FOR SYSTEM_TIME AS OF`; a function call where a table goes; `information_schema`; a three-part
 * table name; and `SHOW TABLES` without `IN`. Each refusal is a {@link BasinSqlError} whose
 * `construct` names what was refused.
 *
 * It reads the query as Basin's dialect compiles it, raw fragments included, so it works on any Kysely
 * instance: a DuckDB one standing in for Basin refuses exactly what Basin would.
 */
export class UnsupportedSyntaxPlugin implements KyselyPlugin {
  readonly #nonNullable: ReadonlySet<string>;
  readonly #compiler = new GuardQueryCompiler();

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
    const statement = wordOf(tokens[0]);
    if (statement === "SET") {
      checkSet(tokens);
      return;
    }
    const explained = statement === "EXPLAIN" ? checkExplain(tokens) : undefined;
    if (statement === "SHOW" && wordOf(tokens[1]) === "TABLES" && !tokens.some((token) => wordOf(token) === "IN")) {
      refuse(
        "SHOW TABLES without IN",
        "Basin SQL does not run SHOW TABLES without IN. Write SHOW TABLES IN <namespace>.",
      );
    }

    const frames: Frame[] = [
      {
        first: statement,
        before: undefined,
        distinctOn: false,
        clause: undefined,
        predicate: false,
        selectList: false,
        cases: 0,
        inSelectCase: false,
        inPredicateSubquery: false,
      },
    ];
    let closed: Frame | undefined;
    let namesTable = false;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i] as Token;
      const previous = tokens[i - 1];
      const next = tokens[i + 1];
      const frame = frames.at(-1) as Frame;

      if (token.type === "param") {
        refuse(
          "placeholder",
          `Basin SQL has no bind parameters, so the placeholder ${token.text} has no value. Pass the value to the query builder, which writes it in as a literal.`,
        );
      }

      if (token.type === "punct") {
        if (OPENERS.has(token.text)) {
          frames.push(frameAt(tokens, i, frame));
        } else if (CLOSERS.has(token.text)) {
          if (frames.length > 1) closed = frames.pop();
        } else if (token.text === ";" && tokens.slice(i + 1).some((later) => later.text !== ";")) {
          refuse(
            "second statement",
            "Basin SQL runs one statement per request, and this holds a second statement. Send each on its own.",
          );
        } else if (
          token.text === "*" &&
          next?.type === "word" &&
          WILDCARD_MODIFIERS.has(next.upper) &&
          (previous === undefined ||
            previous.text === "." ||
            previous.text === "," ||
            SELECT_LIST_STARTS.has(wordOf(previous) ?? "") ||
            (previous.text === ")" && closed?.distinctOn === true))
        ) {
          refuse(
            `* ${next.upper}`,
            `Basin SQL does not run the wildcard modifier * ${next.upper}. Name the columns to select.`,
          );
        } else if (token.text === "," && frame.clause === "FROM") {
          this.checkTable(tokens, i + 1);
        }
        continue;
      }

      if (isIdentifier(token) && token.upper === "INFORMATION_SCHEMA") {
        refuse(
          "information_schema",
          "Basin SQL has no information_schema. Use SHOW TABLES IN <namespace> or DESCRIBE <table>.",
        );
      }
      if (token.type !== "word") continue;

      const word = token.upper;
      const startsStatement =
        i === 0 ||
        i === explained ||
        previous?.text === ";" ||
        (i === 1 && (statement === "DESCRIBE" || statement === "SHOW")) ||
        (previous?.text === ")" && closed?.before === "AS") ||
        (previous?.text === "(" && hasStatementShape(tokens, i, frame.before));
      if (STATEMENTS.has(word) && startsStatement) {
        refuse(word, `Basin SQL is read-only. It does not run ${word}.`);
      }
      const hint = REFUSED_WORDS.get(word);
      if (hint !== undefined) {
        refuse(word, `Basin SQL does not run ${word}. ${hint}`);
      }
      if (word === "INTO") {
        refuse("SELECT INTO", "Basin SQL is read-only. It does not run SELECT INTO.");
      }
      if (
        word === "MATERIALIZED" &&
        next?.text === "(" &&
        (wordOf(previous) === "AS" || (wordOf(previous) === "NOT" && wordOf(tokens[i - 2]) === "AS"))
      ) {
        refuse("MATERIALIZED CTE", "Basin SQL does not run a MATERIALIZED CTE. Write the CTE as name AS (…).");
      }
      if (word === "IN") {
        checkInList(tokens, i + 1);
        if ((frame.inSelectCase || (frame.selectList && frame.cases > 0)) && holdsSubquery(tokens, i + 1)) {
          refuse(
            "IN (subquery) in a select-list CASE",
            "Basin SQL fails on IN (subquery) inside a CASE in the select list. Left join the subquery's distinct keys and test the joined column for NULL in the CASE.",
          );
        }
      }
      if (word === "OVER" && frame.inPredicateSubquery) {
        refuse(
          "window in a predicate subquery",
          "Basin SQL refuses a window function inside a subquery in WHERE, HAVING or ON. Move the windowed query into a top-level CTE and read the CTE from the subquery.",
        );
      }
      if (word === "CASE") frame.cases += 1;
      else if (word === "END" && frame.cases > 0) frame.cases -= 1;
      if (word === "WHERE" || word === "HAVING" || (word === "ON" && wordOf(previous) !== "DISTINCT")) {
        frame.predicate = true;
        frame.selectList = false;
      } else if (NOT_PREDICATE.has(word) && !continuesExpression(word, wordOf(previous), frame.before)) {
        frame.predicate = false;
        frame.selectList = word === "SELECT";
      }
      if (word === "RECURSIVE" && wordOf(previous) === "WITH") {
        refuse("WITH RECURSIVE", "Basin SQL does not run WITH RECURSIVE. Use a CTE that does not reference itself.");
      }
      if (word === "SYSTEM_TIME" && wordOf(previous) === "FOR") {
        refuse("FOR SYSTEM_TIME AS OF", "Basin SQL does not run FOR SYSTEM_TIME AS OF. Query the table as it is now.");
      }
      if (word === "FETCH" && (wordOf(next) === "FIRST" || wordOf(next) === "NEXT")) {
        refuse("FETCH", "Basin SQL does not run FETCH FIRST or FETCH NEXT. Use LIMIT.");
      }
      if (
        word === "TOP" &&
        SELECT_LIST_STARTS.has(wordOf(previous) ?? "") &&
        (next?.type === "number" || next?.text === "(")
      ) {
        refuse("TOP", "Basin SQL does not run TOP. Use LIMIT.");
      }
      if (word === "APPLY" && (wordOf(previous) === "CROSS" || wordOf(previous) === "OUTER")) {
        refuse(
          "LATERAL",
          `Basin SQL does not run LATERAL, which ${wordOf(previous)} APPLY is. ${REFUSED_WORDS.get("LATERAL")}`,
        );
      }
      if (
        (word === "WINDOW" && isIdentifier(next) && wordOf(tokens[i + 2]) === "AS") ||
        (word === "OVER" && isIdentifier(next))
      ) {
        refuse("WINDOW", "Basin SQL does not run a named WINDOW clause. Write the window inline: OVER (...).");
      }
      if (word === "JOIN" && frames.length > 1 && !SUBQUERY_STARTS.has(frame.first ?? "")) {
        refuse("nested join", "Basin SQL does not run a nested join. Join each table at the top level of FROM.");
      }
      if (word === "NOT") this.checkNotIn(tokens, i);

      if (word === "FROM" && wordOf(previous) !== "DISTINCT" && !FROM_FUNCTIONS.has(frame.before ?? "")) {
        frame.clause = "FROM";
        namesTable = true;
        this.checkTable(tokens, i + 1);
      } else if (word === "JOIN") {
        this.checkTable(tokens, i + 1);
      } else if (CLAUSES.has(word)) {
        frame.clause = "OTHER";
      }
    }

    if (!namesTable && !TABLELESS_STATEMENTS.has(statement ?? "")) {
      refuse("no table", "Basin SQL refuses a query with no table. Select from one.");
    }
  }

  /** A table item starting at `start`: refused when it calls a function or names more than `namespace.table`. */
  private checkTable(tokens: readonly Token[], start: number): void {
    const [names, after] = namesStartingAt(tokens, start);
    const name = names.map((part) => part.text).join(".");
    if (names.length === 0 || REFUSED_WORDS.has(wordOf(names[0]) ?? "")) return;
    if (tokens[after]?.text === "(") {
      refuse(
        "table function",
        `Basin SQL reads tables only, and reads the table function ${name}(…) as a missing table. Select from a table.`,
      );
    }
    if (names.length > 2) {
      refuse(
        "three-part name",
        `Basin SQL names a table namespace.table, and reads the three-part name ${name} as a missing table.`,
      );
    }
  }

  /**
   * `x NOT IN (subquery)`, `NOT x IN (subquery)` and `NOT (x IN (subquery))`: refused unless `x` is a
   * column declared non-nullable. A literal list passes, as Basin runs it.
   */
  private checkNotIn(tokens: readonly Token[], at: number): void {
    let column: Token | undefined;
    let inAt: number;
    if (wordOf(tokens[at + 1]) === "IN") {
      column = columnEndingAt(tokens, at - 1);
      inAt = at + 1;
    } else if (tokens[at + 1]?.text === "(") {
      const operand = inOperandOfGroup(tokens, at + 1);
      if (operand === undefined) return;
      column = operand.column;
      inAt = operand.inAt;
    } else {
      const [chain, after] = chainStartingAt(tokens, at + 1);
      if (chain === undefined || wordOf(tokens[after]) !== "IN") return;
      column = chain;
      inAt = after;
    }
    const list = inAt + 1;
    checkInList(tokens, list);
    if (!holdsSubquery(tokens, list)) return;

    if (column === undefined) {
      refuse(
        "NOT IN",
        "Basin SQL refuses NOT IN (subquery) against a nullable column, and this one is an expression. Use NOT EXISTS.",
      );
    }
    if (this.#nonNullable.has(column.text)) return;
    refuse(
      "NOT IN",
      `Basin SQL refuses NOT IN (subquery) against a nullable column, and "${column.text}" is not declared non-nullable. Declare it in nonNullableColumns, or use NOT EXISTS.`,
    );
  }
}

/** `SET stats.enabled = true | false` passes, with nothing after it but `;`. Any other SET is refused. */
function checkSet(tokens: readonly Token[]): void {
  const [names, after] = namesStartingAt(tokens, 1);
  const name = names.map((part) => part.text).join(".");
  const value = tokens[after + 1];
  const allowed =
    name.toLowerCase() === SETTING &&
    tokens[after]?.text === "=" &&
    value?.type === "word" &&
    SETTING_VALUES.has(value.upper) &&
    tokens.slice(after + 2).every((token) => token.text === ";");
  if (!allowed) {
    refuse(
      "SET",
      `Basin SQL runs only SET ${SETTING} = true or false. It does not run this SET of ${name || "nothing"}.`,
    );
  }
}

/**
 * `EXPLAIN` and `EXPLAIN FORMAT JSON` pass. `ANALYZE`, `VERBOSE`, any other format and the parenthesized
 * form are refused. Returns where the explained statement starts.
 */
function checkExplain(tokens: readonly Token[]): number {
  const options = tokens[1]?.text === "(" ? tokens.slice(2, closingParen(tokens, 1)) : tokens.slice(1, 2);
  const named = options.find((token) => wordOf(token) === "ANALYZE" || wordOf(token) === "VERBOSE");
  if (named !== undefined) {
    refuse(
      `EXPLAIN ${named.upper}`,
      `Basin SQL does not run EXPLAIN ${named.upper}. Use EXPLAIN or EXPLAIN FORMAT JSON.`,
    );
  }
  if (tokens[1]?.text === "(") {
    refuse("EXPLAIN (...)", "Basin SQL fails on EXPLAIN (...). Write EXPLAIN FORMAT JSON, without parentheses.");
  }
  if (wordOf(tokens[1]) !== "FORMAT") return 1;
  const format = tokens[2]?.upper ?? "";
  if (format !== "JSON") {
    refuse(
      `EXPLAIN FORMAT ${format}`,
      `Basin SQL does not run EXPLAIN FORMAT ${format}. Use EXPLAIN or EXPLAIN FORMAT JSON.`,
    );
  }
  return 3;
}
