// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { z } from "zod";
import { BasinError } from "../error";
import type { StreamField, StreamType } from "../pipelines/client";
import { columnFor, toCamelCase } from "./naming";

interface Internals {
  readonly _zod: {
    readonly def: {
      readonly type: string;
      readonly innerType?: z.ZodType;
      readonly element?: z.ZodType;
      readonly shape?: Readonly<Record<string, z.ZodType>>;
      readonly values?: readonly unknown[];
      readonly format?: string;
      readonly checks?: readonly {
        readonly _zod: { readonly def: { readonly check?: string; readonly format?: string } };
      }[];
    };
    readonly bag?: { readonly format?: string };
  };
}

function internals(schema: z.ZodType): Internals["_zod"] {
  return (schema as unknown as Internals)._zod;
}

/** A Zod object's shape, or `undefined` when the schema is not an object. */
export function shapeOf(schema: z.ZodType): Readonly<Record<string, z.ZodType>> | undefined {
  const def = internals(schema).def;
  return def.type === "object" ? def.shape : undefined;
}

/** The stream type a Zod field maps to, and whether it is nullable. */
export interface MappedField {
  readonly type: StreamType;
  readonly nullable: boolean;
}

function refuse(path: string, reason: string): never {
  throw new BasinError("invalid_table", `${path} ${reason}`);
}

function numberType(schema: z.ZodType): StreamType {
  const zod = internals(schema);
  const format =
    zod.def.format ??
    zod.def.checks?.find((check) => check._zod.def.check === "number_format")?._zod.def.format ??
    zod.bag?.format;
  if (format === "int32" || format === "uint32") return { type: "int32" };
  if (format === "float32") return { type: "float32" };
  if (format === "safeint") return { type: "int64" };
  return { type: "float64" };
}

function literalType(values: readonly unknown[], path: string): StreamType {
  if (values.every((value) => typeof value === "string")) return { type: "string" };
  if (values.every((value) => typeof value === "boolean")) return { type: "bool" };
  if (values.every((value) => typeof value === "number" && Number.isSafeInteger(value))) return { type: "int64" };
  if (values.every((value) => typeof value === "number")) return { type: "float64" };
  return refuse(path, "is a literal of mixed or unsupported types.");
}

/**
 * The stream type of a Zod schema, which must not be nullable at this level.
 *
 * | Zod | Stream |
 * |---|---|
 * | `z.string()`, `z.enum()`, a string `z.literal()` | `string` |
 * | `z.int32()` | `int32` |
 * | `z.int()`, `z.number().int()` | `int64` |
 * | `z.float32()` | `float32` |
 * | `z.number()`, `z.float64()` | `float64` |
 * | `z.boolean()` | `bool` |
 * | `z.date()` | `timestamp` |
 * | `z.json()`, `z.record()` | `json` |
 * | `z.array(x)` | `list` of x |
 * | `z.object({…})` | `struct` |
 */
function typeOf(schema: z.ZodType, path: string): StreamType {
  const zod = internals(schema);
  switch (zod.def.type) {
    case "string":
      return { type: "string" };
    case "enum":
      return { type: "string" };
    case "literal":
      return literalType(zod.def.values ?? [], path);
    case "number":
      return numberType(schema);
    case "boolean":
      return { type: "bool" };
    case "date":
      return { type: "timestamp" };
    case "record":
    case "lazy":
      return { type: "json" };
    case "array": {
      const element = zod.def.element;
      if (element === undefined) return refuse(path, "is an array with no element type.");
      const mapped = mapField(element, `${path}[]`);
      if (mapped.nullable) refuse(`${path}[]`, "is nullable. A list element cannot be.");
      return { type: "list", items: mapped.type };
    }
    case "object":
      return { type: "struct", fields: streamFields(schema, path) };
    case "optional":
      return refuse(path, "is optional. Every field is present on every row: use .nullable() instead.");
    case "default":
    case "prefault":
      return refuse(path, "has a default. A stream field cannot: give the value when inserting.");
    default:
      return refuse(path, `has a type Basin cannot store (${zod.def.type}).`);
  }
}

/**
 * Map one Zod field to its stream type and nullability.
 *
 * `.nullable()` is the only nullable form. `.optional()` and `.nullish()` are refused, naming the field,
 * because a stream field has `required: true` or `false` and no third state.
 */
export function mapField(schema: z.ZodType, path: string): MappedField {
  const zod = internals(schema);
  if (zod.def.type === "nullable") {
    const inner = zod.def.innerType;
    if (inner === undefined) return refuse(path, "is nullable with no inner type.");
    if (internals(inner).def.type === "optional") return refuse(path, "is nullish. Use .nullable() alone.");
    return { type: typeOf(inner, path), nullable: true };
  }
  if (zod.def.type === "optional") {
    const inner = zod.def.innerType;
    if (inner !== undefined && internals(inner).def.type === "nullable")
      return refuse(path, "is nullish. Use .nullable() alone.");
  }
  return { type: typeOf(schema, path), nullable: false };
}

/** A Zod object's fields as stream schema fields, snake_case and sorted by column name. */
export function streamFields(schema: z.ZodType, path: string): StreamField[] {
  const shape = shapeOf(schema);
  if (shape === undefined) return refuse(path, "is not a z.object().");
  return Object.entries(shape)
    .map(([field, fieldSchema]) => {
      const where = `${path}.${field}`;
      const mapped = mapField(fieldSchema, where);
      return { ...mapped.type, name: columnFor(field, path), required: !mapped.nullable } as StreamField;
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** The Basin SQL type a stream type casts to, or `undefined` for a `list` or `struct`, which take a bare `NULL`. */
export function sqlTypeOf(type: StreamType): string | undefined {
  switch (type.type) {
    case "string":
    case "json":
      return "STRING";
    case "int32":
      return "INT";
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
      return "BYTEA";
    default:
      return undefined;
  }
}

/** Whether two stream types are the same type. */
export function sameType(a: StreamType, b: StreamType): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

function canonical(type: StreamType): unknown {
  if (type.type === "list") return { type: "list", items: canonical(type.items) };
  if (type.type === "struct") {
    return {
      type: "struct",
      fields: type.fields.map((field) => ({
        name: field.name,
        required: field.required,
        ...(canonical(field) as object),
      })),
    };
  }
  return { type: type.type };
}

/**
 * One value as the stream takes it in JSON: a `Date` as an ISO string, a struct with snake_case keys.
 */
export function encodeValue(type: StreamType, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  switch (type.type) {
    case "timestamp":
      return value instanceof Date ? value.toISOString() : value;
    case "list":
      return Array.isArray(value) ? value.map((item) => encodeValue(type.items, item)) : value;
    case "struct": {
      const source = value as Record<string, unknown>;
      return Object.fromEntries(
        type.fields.map((field) => [field.name, encodeValue(field, source[toCamelCase(field.name)])]),
      );
    }
    default:
      return value;
  }
}

/**
 * One value as Basin SQL returned it, back in the shape the Zod object holds.
 *
 * A timestamp comes back as a string with microseconds and `Z`, so it becomes a `Date`. A `json` value
 * that comes back as a string is parsed. A struct's keys go back to camelCase.
 */
export function decodeValue(type: StreamType, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  switch (type.type) {
    case "timestamp":
      return typeof value === "string" ? new Date(value) : value;
    case "json":
      if (typeof value !== "string") return value;
      try {
        return JSON.parse(value) as unknown;
      } catch {
        return value;
      }
    case "list":
      return Array.isArray(value) ? value.map((item) => decodeValue(type.items, item)) : value;
    case "struct": {
      if (typeof value !== "object" || Array.isArray(value)) return value;
      const source = value as Record<string, unknown>;
      return Object.fromEntries(
        type.fields.map((field) => [toCamelCase(field.name), decodeValue(field, source[field.name])]),
      );
    }
    default:
      return value;
  }
}
