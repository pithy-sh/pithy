// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { tokenize } from "./tokens";

const shapes = (sql: string) => tokenize(sql).map((token) => `${token.type}:${token.text}`);

describe("tokenize", () => {
  it("splits words, quoted identifiers, numbers, parameters and punctuation", () => {
    expect(shapes(`select "a"."b", 1.5 from t where x >= $1`)).toEqual([
      "word:select",
      "quoted:a",
      "punct:.",
      "quoted:b",
      "punct:,",
      "number:1.5",
      "word:from",
      "word:t",
      "word:where",
      "word:x",
      "punct:>=",
      "param:$1",
    ]);
  });

  it("upper-cases a word for comparison and keeps the original text", () => {
    const [token] = tokenize("UnNest");
    expect(token?.upper).toBe("UNNEST");
    expect(token?.text).toBe("UnNest");
  });

  it("reads a string literal as one token, doubled quotes included", () => {
    expect(shapes(`'it''s unnest'`)).toEqual(["string:it's unnest"]);
  });

  it("reads an escape string with backslashes", () => {
    expect(shapes(`E'a\\'b' x`)).toEqual(["string:a'b", "word:x"]);
  });

  it("reads a quoted identifier with doubled quotes", () => {
    expect(shapes(`"we""ird"`)).toEqual(['quoted:we"ird']);
  });

  it("drops line and block comments", () => {
    expect(shapes("a -- unnest\nb /* pivot */ c")).toEqual(["word:a", "word:b", "word:c"]);
  });

  it("does not hang on an unterminated string or comment", () => {
    expect(shapes("'abc")).toEqual(["string:abc"]);
    expect(shapes("a /* b")).toEqual(["word:a"]);
  });
});
