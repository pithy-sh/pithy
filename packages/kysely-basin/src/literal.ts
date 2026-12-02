// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinSqlError } from "./error";

/**
 * One JavaScript value as a Basin SQL literal.
 *
 * Basin SQL's REST API takes one SQL string and no bound parameters, so every value is written into the
 * query here. A string is single-quoted with each quote doubled, which is the only escape standard SQL
 * string literals have. A negative number is parenthesized so it can never meet a preceding `-` and
 * become a `--` comment. Anything with no single literal form is refused rather than guessed at.
 */
export function basinLiteral(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "string") return `'${value.replaceAll("'", "''")}'`;
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "bigint") return value < 0n ? `(${value})` : String(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new BasinSqlError(`Basin SQL has no literal for ${value}.`);
    }
    return value < 0 || Object.is(value, -0) ? `(${value})` : String(value);
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      throw new BasinSqlError("Basin SQL cannot take an invalid date.");
    }
    return `TIMESTAMP '${value.toISOString()}'`;
  }
  if (Array.isArray(value)) {
    throw new BasinSqlError("Basin SQL cannot take an array as one value. Use inList() to bind it as a list.");
  }
  throw new BasinSqlError(`Basin SQL has no literal for a value of type ${typeof value}.`);
}
