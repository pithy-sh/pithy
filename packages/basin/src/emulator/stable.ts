// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { StreamField, StreamType } from "../pipelines/client";
import type { StableVariants } from "../pipelines/stableSql";
import { MARKER_COLUMN } from "../table/naming";
import { duckdbType, sqlLiteral, timestampLiteral } from "./columns";

const INT32 = { min: -(2 ** 31), max: 2 ** 31 - 1 };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A JSON value read with `->>`: its text, or `undefined` for a missing key or JSON `null`. */
function text(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** One JSON value cast to a scalar stream type as `TRY_CAST(value->>'f' AS <type>)` does: `undefined` when it does not fit. */
function scalar(type: StreamType["type"], value: unknown): unknown {
  const read = text(value);
  if (read === undefined) return undefined;
  switch (type) {
    case "string":
      return read;
    case "int32":
    case "int64": {
      if (!/^-?\d+$/.test(read.trim())) return undefined;
      const whole = Number(read);
      if (!Number.isSafeInteger(whole)) return undefined;
      return type === "int32" && (whole < INT32.min || whole > INT32.max) ? undefined : whole;
    }
    case "float32":
    case "float64": {
      const number = read.trim() === "" ? Number.NaN : Number(read);
      return Number.isFinite(number) ? number : undefined;
    }
    case "bool":
      return read === "true" ? true : read === "false" ? false : undefined;
    case "timestamp":
      return timestampLiteral(read) === undefined ? undefined : read;
    default:
      return undefined;
  }
}

/** The DuckDB literal of one value as the generated pipeline reads it, `NULL` where `TRY_CAST` would give null. */
function literal(type: StreamType, value: unknown): string {
  switch (type.type) {
    case "json":
      return value === null || value === undefined ? "'null'" : (sqlLiteral(type, value) as string);
    case "list": {
      if (value === null || value === undefined) return "NULL";
      const items = Array.isArray(value) ? value : [];
      const parts = items.map((item) => {
        const cast = scalar(type.items.type, item);
        return cast === undefined ? "NULL" : (sqlLiteral(type.items, cast) ?? "NULL");
      });
      return `CAST([${parts.join(", ")}] AS ${duckdbType(type)})`;
    }
    case "struct": {
      if (value === null || value === undefined) return "NULL";
      const source = isObject(value) ? value : {};
      const entries = type.fields.map((field) => `'${field.name}': ${literal(field, source[field.name])}`);
      return `CAST({${entries.join(", ")}} AS ${duckdbType(type)})`;
    }
    default: {
      const cast = scalar(type.type, value);
      return cast === undefined ? "NULL" : (sqlLiteral(type, cast) ?? "NULL");
    }
  }
}

/** Whether a required column holds a value, as the generated guard tests it. */
function present(field: StreamField, value: unknown): boolean {
  const isScalar = field.type !== "json" && field.type !== "list" && field.type !== "struct";
  return isScalar ? scalar(field.type, value) !== undefined : text(value) !== undefined;
}

/**
 * One record sent to a stable stream, as one version's generated pipeline writes it: a literal per field in field
 * order and then the marker column, or `undefined` when the pipeline drops it. A record that is not `{ "value":
 * object }`, as a bare writer sends, is dropped. So is one missing a required column, or, in a union, one missing a
 * column its own variant requires. A bad value becomes `NULL`, as `TRY_CAST` makes it. A marker row passes on its
 * reserved field alone.
 */
export function stableLiterals(
  fields: readonly StreamField[],
  variants: StableVariants | undefined,
  record: unknown,
): string[] | undefined {
  const value = isObject(record) ? record.value : undefined;
  const row = isObject(value) ? value : undefined;
  const marker = text(row?.[MARKER_COLUMN]);
  const literals = () => [
    ...fields.map((field) => literal(field, row?.[field.name])),
    marker === undefined ? "NULL" : (sqlLiteral({ type: "string" }, marker) as string),
  ];
  if (marker !== undefined) return literals();
  if (row === undefined) return undefined;
  const byName = new Map(fields.map((field) => [field.name, field]));
  const required = new Set(fields.filter((field) => field.required).map((field) => field.name));
  if (variants !== undefined) {
    required.add(variants.column);
    const own = variants.required[text(row[variants.column]) ?? ""] ?? [];
    for (const column of own) required.add(column);
  }
  for (const column of required) {
    const field = byName.get(column);
    if (field !== undefined && !present(field, row[column])) return undefined;
  }
  return literals();
}
