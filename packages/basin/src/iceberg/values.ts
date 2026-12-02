// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import { INGEST_COLUMN } from "../table/naming";
import type { Schema } from "./stage";

interface Field {
  readonly name: string;
  readonly type: unknown;
}

function invalid(path: string, value: unknown, type: string): never {
  throw new BasinError("invalid_row", `${path} holds ${JSON.stringify(value)}, which an Iceberg ${type} cannot.`);
}

function bytesOf(path: string, value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (typeof value !== "string") return invalid(path, value, "binary");
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

/**
 * One value as icebird writes it, from the JSON a stream takes: an ISO string as a `Date`, a whole
 * number as a `bigint` for a `long`, a `json` value as its text, base64 as bytes, and a struct by its
 * snake_case keys.
 */
export function icebergValue(type: unknown, value: unknown, path: string): unknown {
  if (value === null || value === undefined) return null;
  if (typeof type === "object" && type !== null) {
    const nested = type as { type: string; element?: unknown; fields?: readonly Field[] };
    if (nested.type === "list") {
      if (!Array.isArray(value)) return invalid(path, value, "list");
      return value.map((item, index) => icebergValue(nested.element, item, `${path}[${index}]`));
    }
    if (nested.type === "struct") {
      if (typeof value !== "object" || Array.isArray(value)) return invalid(path, value, "struct");
      const source = value as Record<string, unknown>;
      return Object.fromEntries(
        (nested.fields ?? []).map((field) => [
          field.name,
          icebergValue(field.type, source[field.name], `${path}.${field.name}`),
        ]),
      );
    }
    return value;
  }
  switch (type) {
    case "long":
      if (typeof value === "bigint") return value;
      if (typeof value === "number" && Number.isSafeInteger(value)) return BigInt(value);
      return invalid(path, value, "long");
    case "int":
      if (typeof value === "number" && Number.isInteger(value)) return value;
      if (typeof value === "bigint") return Number(value);
      return invalid(path, value, "int");
    case "timestamp":
    case "timestamptz": {
      const at = value instanceof Date ? value : typeof value === "string" ? new Date(value) : undefined;
      if (at === undefined || Number.isNaN(at.getTime())) return invalid(path, value, type);
      return at;
    }
    case "string":
      return typeof value === "string" ? value : JSON.stringify(value);
    case "binary":
      return bytesOf(path, value);
    default:
      return value;
  }
}

/**
 * One row as icebird writes it into a table of this schema: every column present, `null` where the row
 * has none, and `__ingest_ts` set to when it was written.
 */
export function icebergRecord(
  schema: Schema,
  record: Readonly<Record<string, unknown>>,
  ingestedAt: Date,
): Record<string, unknown> {
  return Object.fromEntries(
    schema.fields.map((field) => [
      field.name,
      field.name === INGEST_COLUMN ? ingestedAt : icebergValue(field.type, record[field.name], field.name),
    ]),
  );
}
