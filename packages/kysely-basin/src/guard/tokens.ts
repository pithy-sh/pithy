// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/** One lexical token of a SQL string. */
export interface Token {
  readonly type: "word" | "quoted" | "string" | "number" | "param" | "punct";
  /** The token's text: a quoted identifier or string without its quotes and with its escapes undone. */
  readonly text: string;
  /** `text` upper-cased, for keyword comparison. */
  readonly upper: string;
}

const WORD_START = /[A-Za-z_]/;
const WORD_PART = /[A-Za-z0-9_$]/;
const DIGIT = /[0-9]/;
const TWO_CHAR_PUNCT = new Set([">=", "<=", "<>", "!=", "||", "::"]);

function token(type: Token["type"], text: string): Token {
  return { type, text, upper: text.toUpperCase() };
}

/** Reads a quoted run from `start` (the opening quote). Returns the unescaped text and the index past it. */
function readQuoted(sql: string, start: number, quote: string, backslash: boolean): [string, number] {
  let text = "";
  let i = start + 1;
  while (i < sql.length) {
    const char = sql[i] as string;
    if (backslash && char === "\\" && i + 1 < sql.length) {
      text += sql[i + 1];
      i += 2;
    } else if (char === quote) {
      if (sql[i + 1] === quote) {
        text += quote;
        i += 2;
      } else {
        return [text, i + 1];
      }
    } else {
      text += char;
      i += 1;
    }
  }
  return [text, i];
}

/**
 * Splits SQL into tokens, skipping whitespace and comments.
 *
 * It knows only what the guards need: where a string or quoted identifier starts and ends, so a word
 * inside one is never mistaken for a keyword. It parses nothing.
 */
export function tokenize(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < sql.length) {
    const char = sql[i] as string;
    const next = sql[i + 1];

    if (/\s/.test(char)) {
      i += 1;
    } else if (char === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      i = end === -1 ? sql.length : end + 1;
    } else if (char === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? sql.length : end + 2;
    } else if ((char === "E" || char === "e") && next === "'") {
      const [text, end] = readQuoted(sql, i + 1, "'", true);
      tokens.push(token("string", text));
      i = end;
    } else if (char === "'") {
      const [text, end] = readQuoted(sql, i, "'", false);
      tokens.push(token("string", text));
      i = end;
    } else if (char === '"') {
      const [text, end] = readQuoted(sql, i, '"', false);
      tokens.push(token("quoted", text));
      i = end;
    } else if (WORD_START.test(char)) {
      let end = i + 1;
      while (end < sql.length && WORD_PART.test(sql[end] as string)) end += 1;
      tokens.push(token("word", sql.slice(i, end)));
      i = end;
    } else if (DIGIT.test(char)) {
      let end = i + 1;
      while (end < sql.length && /[0-9.eE]/.test(sql[end] as string)) end += 1;
      tokens.push(token("number", sql.slice(i, end)));
      i = end;
    } else if (char === "$" && next !== undefined && DIGIT.test(next)) {
      let end = i + 1;
      while (end < sql.length && DIGIT.test(sql[end] as string)) end += 1;
      tokens.push(token("param", sql.slice(i, end)));
      i = end;
    } else if (next !== undefined && TWO_CHAR_PUNCT.has(char + next)) {
      tokens.push(token("punct", char + next));
      i += 2;
    } else {
      tokens.push(token("punct", char));
      i += 1;
    }
  }

  return tokens;
}
