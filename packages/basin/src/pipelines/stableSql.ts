// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import { BACKFILL_COLUMN, MARKER_COLUMN } from "../table/naming";
import type { StreamField, StreamType } from "./client";

/** The one column a schema-less stream has: every row arrives as `{ "value": row }`. */
export const VALUE_COLUMN = "value";

/** The SQL type a scalar is `TRY_CAST` to. A string takes no cast: `->>` already reads text. */
const CASTS: Partial<Record<StreamType["type"], string>> = {
  int32: "INT",
  int64: "BIGINT",
  float32: "FLOAT",
  float64: "DOUBLE",
  bool: "BOOLEAN",
  timestamp: "TIMESTAMP",
};

/** The element types a list on a stable stream may hold: `extract_json` hands strings back still JSON-quoted. */
const LIST_ITEMS = new Set<StreamType["type"]>(["int32", "int64", "float32", "float64", "bool"]);

/**
 * Why a field's type cannot come through a stable stream's generated pipeline, or `undefined` when it can.
 *
 * The live probe proved strings, every number, booleans and timestamps (`->>` and `TRY_CAST`), `json` (`->`), lists
 * of numbers or booleans (`TRY_CAST(extract_json(…) AS T[])`) and structs of those (`named_struct`). A list of
 * strings, timestamps, `json`, lists or structs comes back with each element still JSON-encoded, and `binary` has no
 * JSON form, so those are refused.
 */
export function stableTypeProblem(type: StreamType): string | undefined {
  switch (type.type) {
    case "list":
      return LIST_ITEMS.has(type.items.type) ? undefined : `a list of ${describeType(type.items)}`;
    case "struct":
      for (const field of type.fields) {
        const problem = stableTypeProblem(field);
        if (problem !== undefined) return `${problem} (at ${field.name})`;
      }
      return undefined;
    case "binary":
      return "binary";
    default:
      return undefined;
  }
}

function describeType(type: StreamType): string {
  return type.type === "list" ? `list of ${describeType(type.items)}` : type.type;
}

function literal(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** A JSON path to one column, from the row: the keys a value is read through. */
type Path = readonly string[];

/** The JSON object at `path`, read with `->` from the stream's value. */
function objectAt(path: Path): string {
  return [VALUE_COLUMN, ...path.map((key) => `->${literal(key)}`)].join("");
}

/** The text at `path`, read with `->>`: `NULL` when the key is missing or holds JSON `null`. */
function textAt(path: Path): string {
  return `${objectAt(path.slice(0, -1))}->>${literal(path.at(-1) as string)}`;
}

function jsonPath(path: Path): string {
  return `$.${path.join(".")}[*]`;
}

/** The SQL that reads one typed value at `path` out of the stream's JSON value. */
function read(type: StreamType, path: Path): string {
  const cast = CASTS[type.type];
  if (cast !== undefined) return `TRY_CAST(${textAt(path)} AS ${cast})`;
  switch (type.type) {
    case "string":
      return textAt(path);
    case "json":
      return objectAt(path);
    case "list": {
      const item = CASTS[type.items.type];
      if (item === undefined || stableTypeProblem(type) !== undefined) return unsupported(type, path);
      return orNull(path, `TRY_CAST(extract_json(${VALUE_COLUMN}, ${literal(jsonPath(path))}) AS ${item}[])`);
    }
    case "struct": {
      const members = type.fields.map((field) => `${literal(field.name)}, ${read(field, [...path, field.name])}`);
      return orNull(path, `named_struct(${members.join(", ")})`);
    }
    default:
      return unsupported(type, path);
  }
}

/** A list or struct is `NULL` when its key is: without the guard, both read a missing key as empty. */
function orNull(path: Path, expression: string): string {
  return `CASE WHEN ${textAt(path)} IS NULL THEN NULL ELSE ${expression} END`;
}

function unsupported(type: StreamType, path: Path): never {
  throw new BasinError(
    "invalid_table",
    `${path.join(".")} is ${stableTypeProblem(type) ?? type.type}, which a stable stream cannot carry. Declare the table with stream: "fixed".`,
  );
}

/** The guard that a required column holds a value: a scalar's cast, or for a `json`, list or struct its key. */
function present(field: StreamField): string {
  const scalar = CASTS[field.type] !== undefined || field.type === "string";
  return `${scalar ? read(field, [field.name]) : textAt([field.name])} IS NOT NULL`;
}

/** What the generated pipeline guards on a discriminated union: the discriminator, and each variant's required columns. */
export interface StableVariants {
  readonly column: string;
  /** Each variant's required columns, by its discriminator value. */
  readonly required: Readonly<Record<string, readonly string[]>>;
}

/** What a stable stream's pipeline is generated from: one version's columns, and its variants' guards. */
export interface StableSqlInput {
  readonly stream: string;
  readonly sink: string;
  readonly fields: readonly StreamField[];
  readonly variants?: StableVariants | undefined;
}

/**
 * The pipeline SQL that turns a schema-less stream's `{ "value": row }` into one version's typed table.
 *
 * A string is read with `->>`, every other scalar with `TRY_CAST(value->>'f' AS <type>)`, a `json` with `->`, a list
 * with `TRY_CAST(extract_json(…) AS <type>[])` and a struct with `named_struct`. `TRY_CAST` turns a bad value into
 * `NULL` where a plain `CAST` fails the whole pipeline. Each required column is guarded `IS NOT NULL`, so a row
 * missing one is dropped: in a union, a variant's required column only for that variant, and the discriminator
 * always. A row a bare writer sent has no `value` and fails every guard. The cutover's marker row passes on its
 * reserved field alone, and lands in {@link MARKER_COLUMN}. Every row lands with {@link BACKFILL_COLUMN} `NULL`, a
 * constant no writer can set, so the sink makes the table with the column a backfill marks its own rows in.
 */
export function stablePipelineSql({ stream, sink, fields, variants }: StableSqlInput): string {
  const columns = fields.map((field) => `${read(field, [field.name])} AS ${field.name}`);
  columns.push(`${textAt([MARKER_COLUMN])} AS ${MARKER_COLUMN}`);
  columns.push(`CAST(NULL AS BOOLEAN) AS ${BACKFILL_COLUMN}`);
  const byName = new Map(fields.map((field) => [field.name, field]));
  const guards = fields.filter((field) => field.required).map(present);
  if (variants !== undefined) {
    const discriminator = byName.get(variants.column);
    if (discriminator !== undefined && !discriminator.required) guards.unshift(present(discriminator));
    for (const [value, required] of Object.entries(variants.required)) {
      const own = required
        .map((column) => byName.get(column))
        .filter((field): field is StreamField => field !== undefined && !field.required)
        .map(present);
      if (own.length > 0)
        guards.push(
          `(${textAt([variants.column])} <> ${literal(value)} OR ${own.length === 1 ? own[0] : `(${own.join(" AND ")})`})`,
        );
    }
  }
  const where = `${textAt([MARKER_COLUMN])} IS NOT NULL${guards.length === 0 ? "" : ` OR (${guards.join(" AND ")})`}`;
  return `INSERT INTO ${sink} SELECT ${columns.join(", ")} FROM ${stream} WHERE ${where}`;
}
