// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { StreamField, StreamType } from "../pipelines/client";
import { BACKFILL_COLUMN, MARKER_COLUMN } from "../table/naming";

/** The hidden column every sink-created table carries, and the one it is partitioned on. */
export const INGEST_COLUMN = "__ingest_ts";

const INT32 = { min: -(2 ** 31), max: 2 ** 31 - 1 };
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

/** A SQL identifier, quoted. */
export function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

/** The DuckDB type that holds a stream type. A `json` value is kept as its JSON text, as Basin returns it. */
export function duckdbType(type: StreamType): string {
  switch (type.type) {
    case "string":
    case "json":
      return "VARCHAR";
    case "int32":
      return "INTEGER";
    case "int64":
      return "BIGINT";
    case "float32":
      return "FLOAT";
    case "float64":
      return "DOUBLE";
    case "bool":
      return "BOOLEAN";
    case "timestamp":
      return "TIMESTAMP";
    case "binary":
      return "BLOB";
    case "list":
      return `${duckdbType(type.items)}[]`;
    case "struct":
      return `STRUCT(${type.fields.map((field) => `${quoteIdentifier(field.name)} ${duckdbType(field)}`).join(", ")})`;
  }
}

/**
 * The statements that create a version's namespace and table, as a sink does with the first rows. A stable-stream
 * version's table holds every column nullable, as its generated pipeline writes them, and the marker and backfill
 * columns.
 */
export function createTableSql(
  namespace: string,
  table: string,
  fields: readonly StreamField[],
  stable = false,
): string[] {
  const columns = [
    `${quoteIdentifier(INGEST_COLUMN)} TIMESTAMP NOT NULL`,
    ...fields.map(
      (field) => `${quoteIdentifier(field.name)} ${duckdbType(field)}${field.required && !stable ? " NOT NULL" : ""}`,
    ),
    ...(stable ? [`${quoteIdentifier(MARKER_COLUMN)} VARCHAR`, `${quoteIdentifier(BACKFILL_COLUMN)} BOOLEAN`] : []),
  ];
  return [
    `CREATE SCHEMA IF NOT EXISTS ${quoteIdentifier(namespace)}`,
    `CREATE TABLE IF NOT EXISTS ${quoteIdentifier(namespace)}.${quoteIdentifier(table)} (${columns.join(", ")})`,
  ];
}

/** A timestamp literal in UTC, to the millisecond, or `undefined` when the value is not a time. */
export function timestampLiteral(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const at = new Date(value);
  const iso = Number.isNaN(at.getTime()) ? "" : at.toISOString();
  if (!/^\d{4}-/.test(iso)) return undefined;
  return `TIMESTAMP '${iso.slice(0, 10)} ${iso.slice(11, 23)}'`;
}

function integerLiteral(value: unknown, int32: boolean): string | undefined {
  const whole = typeof value === "bigint" || (typeof value === "number" && Number.isSafeInteger(value));
  if (!whole) return undefined;
  if (int32 && (Number(value) < INT32.min || Number(value) > INT32.max)) return undefined;
  const text = String(value);
  return text.startsWith("-") ? `(${text})` : text;
}

/**
 * One value as a DuckDB literal of its stream type, or `undefined` when it does not fit the type.
 *
 * A value that does not fit is what Basin accepts at ingest and drops later, so the row holding it is
 * dropped. A `null` or a missing value is `NULL`; whether the field may hold one is the row's question.
 */
export function sqlLiteral(type: StreamType, value: unknown): string | undefined {
  if (value === null || value === undefined) return "NULL";
  switch (type.type) {
    case "string":
      return typeof value === "string" ? quote(value) : undefined;
    case "json":
      return quote(JSON.stringify(value));
    case "int32":
    case "int64":
      return integerLiteral(value, type.type === "int32");
    case "float32":
    case "float64":
      if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
      return value < 0 ? `(${value})` : String(value);
    case "bool":
      return typeof value === "boolean" ? (value ? "TRUE" : "FALSE") : undefined;
    case "timestamp":
      return timestampLiteral(value);
    case "binary":
      return typeof value === "string" && BASE64.test(value) ? `from_base64(${quote(value)})` : undefined;
    case "list": {
      if (!Array.isArray(value)) return undefined;
      const items: string[] = [];
      for (const item of value) {
        if (item === null || item === undefined) return undefined;
        const literal = sqlLiteral(type.items, item);
        if (literal === undefined) return undefined;
        items.push(literal);
      }
      return `CAST([${items.join(", ")}] AS ${duckdbType(type)})`;
    }
    case "struct": {
      const literals = rowLiterals(type.fields, value);
      if (literals === undefined) return undefined;
      const entries = type.fields.map((field, index) => `${quote(field.name)}: ${literals[index]}`);
      return `CAST({${entries.join(", ")}} AS ${duckdbType(type)})`;
    }
  }
}

/**
 * One record's literals, one per field in field order, or `undefined` when the stream schema would drop
 * it: it is not an object, a required field is missing, or a value does not fit its type.
 */
export function rowLiterals(fields: readonly StreamField[], record: unknown): string[] | undefined {
  if (record === null || typeof record !== "object" || Array.isArray(record)) return undefined;
  const source = record as Record<string, unknown>;
  const literals: string[] = [];
  for (const field of fields) {
    const value = source[field.name];
    if ((value === null || value === undefined) && field.required) return undefined;
    const literal = sqlLiteral(field, value);
    if (literal === undefined) return undefined;
    literals.push(literal);
  }
  return literals;
}
