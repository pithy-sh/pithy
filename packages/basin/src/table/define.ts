// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { z } from "zod";
import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import { mapField, sameType, shapeOf, streamFields } from "./fields";
import { columnFor, toCamelCase, toSnakeCase } from "./naming";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** How long a row's own time may trail the moment it is ingested, by default. */
export const DEFAULT_MAX_LATENESS = HOUR;
/** How far a row's own time may lead the moment it is ingested, by default. */
export const DEFAULT_CLOCK_SKEW = 5 * MINUTE;

/**
 * The maintenance Basin Catalog runs on a table. A change here updates settings and mints no version.
 */
export interface TableMaintenance {
  /** Compact small data files toward this size, in MB, from 64 to 512. */
  readonly compaction?: { readonly targetSizeMb: number };
  /**
   * Expire snapshots older than `maxSnapshotAge` (such as `"7d"`), always keeping the newest
   * `minSnapshotsToKeep`. Needs snapshot expiration on at the catalog level too.
   */
  readonly snapshotExpiration?: { readonly maxSnapshotAge: string; readonly minSnapshotsToKeep: number };
}

type Discriminated = z.ZodDiscriminatedUnion<readonly z.ZodObject[], string>;
/** What a table is made from: one Zod object, or a discriminated union of them. */
export type TableSchema = z.ZodObject | Discriminated;

type KeysOfUnion<T> = T extends unknown ? keyof T : never;
type FieldOf<T, K extends PropertyKey> = T extends unknown ? (K extends keyof T ? T[K] : null) : never;
/** One row of a union table: every variant's fields, each `null` outside its own variant. */
export type UnionRow<T> = { [K in KeysOfUnion<T>]: FieldOf<T, K> };

/** A table's row as the typed surface reads it, with the ingest time every table carries. */
export type RowOf<S extends TableSchema> = UnionRow<z.output<S>> & { ingestTs: Date };

type CamelCase<S extends string> = S extends `${infer Head}_${infer Tail}`
  ? `${Head}${Capitalize<CamelCase<Tail>>}`
  : S;

type DiscriminatorOf<S> = S extends z.ZodDiscriminatedUnion<readonly z.ZodObject[], infer D> ? D : never;

/** The virtual tables of a union table: one per variant, named `<variant><Table>`, typed as that variant. */
export type VariantTables<Name extends string, S extends TableSchema> = S extends Discriminated
  ? {
      [V in z.output<S> as V extends Record<DiscriminatorOf<S>, infer Value extends string>
        ? `${CamelCase<Value>}${Capitalize<Name>}`
        : never]: V & { ingestTs: Date };
    }
  : Record<never, never>;

/** How {@link defineTable} is called. */
export interface TableOptions<Name extends string, S extends TableSchema> {
  /** The table's camelCase name in queries. `pageViews` is the table `page_views`. */
  readonly name: Name;
  /** The Basin Catalog namespace the table lives in. */
  readonly namespace: string;
  /** The table: a Zod object, or a `z.discriminatedUnion` of objects that becomes one physical table. */
  readonly schema: S;
  /** The field holding each row's own time, a non-nullable `z.date()`. Queries bounded on it prune by ingest day. */
  readonly timeField: KeysOfUnion<z.output<S>> & string;
  /** How long a row's time may trail its ingest, in ms. Default one hour. */
  readonly maxLateness?: number;
  /** How far a row's time may lead its ingest, in ms. Default five minutes. */
  readonly clockSkew?: number;
  /** A field every query must filter with `=`, such as a tenant id. Refused before sending when missing. */
  readonly tenantField?: KeysOfUnion<z.output<S>> & string;
  readonly maintenance?: TableMaintenance;
}

/** One column of a table's current shape. */
export interface Column {
  readonly field: string;
  readonly column: string;
  readonly stream: StreamField;
}

/** One variant of a union table. */
export interface Variant {
  /** The discriminator value, stored in the discriminator column. */
  readonly value: string;
  /** The virtual table's camelCase name, `<variant><Table>`. */
  readonly name: string;
  /** Its snake_case name, the one a compiled query names. */
  readonly tableName: string;
  /** The columns this variant holds, discriminator included. */
  readonly columns: readonly string[];
  readonly schema: z.ZodObject;
}

/** A defined table. Pass it to `sync()` and `createBasin()`. */
export interface Table<Name extends string = string, S extends TableSchema = TableSchema> {
  readonly kind: "basin-table";
  readonly name: Name;
  /** The snake_case logical name, before the version hash. */
  readonly tableName: string;
  readonly namespace: string;
  readonly schema: S;
  /** The stream schema: every column, sorted by name. */
  readonly fields: readonly StreamField[];
  readonly columns: readonly Column[];
  readonly timeColumn: string;
  readonly tenantColumn: string | undefined;
  readonly maxLateness: number;
  readonly clockSkew: number;
  readonly maintenance: TableMaintenance | undefined;
  /** The discriminator column and variants of a union table. */
  readonly discriminator:
    | { readonly field: string; readonly column: string; readonly variants: readonly Variant[] }
    | undefined;
  /** Type-only: the row the typed surface reads. */
  readonly row?: RowOf<S>;
  /** Type-only: the virtual variant tables. */
  readonly variantRows?: VariantTables<Name, S>;
}

const NAMESPACE = /^[a-z][a-z0-9_]*$/;

interface UnionInternals {
  readonly _zod: {
    readonly def: { readonly type: string; readonly discriminator?: string; readonly options?: readonly z.ZodType[] };
  };
}

function duration(value: number | undefined, fallback: number, what: string, name: string): number {
  const ms = value ?? fallback;
  if (!Number.isFinite(ms) || ms < 0)
    throw new BasinError("invalid_table", `${name}: ${what} must be a non-negative number of ms.`);
  return ms;
}

function mergeVariantFields(name: string, variants: readonly StreamField[][]): StreamField[] {
  const byName = new Map<string, { field: StreamField; count: number; required: boolean }>();
  for (const fields of variants) {
    for (const field of fields) {
      const known = byName.get(field.name);
      if (known === undefined) {
        byName.set(field.name, { field, count: 1, required: field.required });
        continue;
      }
      if (!sameType(known.field, field)) {
        throw new BasinError(
          "invalid_table",
          `${name}.${toCamelCase(field.name)} has a different type in two variants. One column holds one type.`,
        );
      }
      known.count += 1;
      known.required &&= field.required;
    }
  }
  return [...byName.values()]
    .map(({ field, count, required }) => ({ ...field, required: required && count === variants.length }) as StreamField)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function checkMaintenance(name: string, maintenance: TableMaintenance | undefined): void {
  const target = maintenance?.compaction?.targetSizeMb;
  if (target !== undefined && (!Number.isInteger(target) || target < 64 || target > 512)) {
    throw new BasinError("invalid_table", `${name}: compaction.targetSizeMb is ${target}. Basin takes 64 to 512.`);
  }
  const expiry = maintenance?.snapshotExpiration;
  if (
    expiry !== undefined &&
    (!/^\d+[mhd]$/.test(expiry.maxSnapshotAge) ||
      !Number.isInteger(expiry.minSnapshotsToKeep) ||
      expiry.minSnapshotsToKeep < 1)
  ) {
    throw new BasinError(
      "invalid_table",
      `${name}: snapshotExpiration takes an age such as "7d" and at least one snapshot to keep.`,
    );
  }
}

/**
 * Define a Basin table from one Zod object, or from a discriminated union of them.
 *
 * The Zod object is the table: it maps to the stream schema, the Iceberg table the sink creates, the
 * validation `insert()` runs and the Kysely types. Fields are camelCase and columns snake_case, fixed.
 * Every field is present on every row: `.nullable()` is the only nullable form, and `.optional()` or
 * `.nullish()` is refused, naming the field. A `z.date()` is a stream `timestamp`, so it compares and
 * orders as one in Basin SQL.
 *
 * A `z.discriminatedUnion` is one physical table holding the union of every variant's fields, each
 * nullable outside its own variant. Queries see the base table and one virtual table per variant,
 * named `<variant><Table>`: `click` in `events` is `clickEvents`.
 */
export function defineTable<const Name extends string, S extends TableSchema>(
  options: TableOptions<Name, S>,
): Table<Name, S> {
  const { name, namespace, schema } = options;
  if (!/^[a-z][a-zA-Z0-9]*$/.test(name))
    throw new BasinError("invalid_table", `"${name}" is not a camelCase table name.`);
  if (!NAMESPACE.test(namespace))
    throw new BasinError(
      "invalid_table",
      `${name}: namespace "${namespace}" must be lowercase letters, digits and underscores.`,
    );
  const tableName = columnFor(name, "Table name");

  const union = (schema as unknown as UnionInternals)._zod.def;
  let fields: StreamField[];
  let discriminator: Table["discriminator"];
  const shapes: Readonly<Record<string, z.ZodType>>[] = [];

  if (union.type === "union") {
    const key = union.discriminator;
    const options = (union.options ?? []) as z.ZodObject[];
    if (key === undefined || options.length === 0)
      throw new BasinError("invalid_table", `${name}: a union table must be a z.discriminatedUnion of objects.`);
    const column = columnFor(key, name);
    const variantFields = options.map((option, index) => {
      const shape = shapeOf(option);
      if (shape === undefined) throw new BasinError("invalid_table", `${name}: variant ${index} is not a z.object().`);
      shapes.push(shape);
      return streamFields(option, `${name}[${index}]`);
    });
    const variants: Variant[] = options.map((option, index) => {
      const literal = (
        shapes[index]?.[key] as unknown as { _zod: { def: { values?: readonly unknown[] } } } | undefined
      )?._zod.def.values;
      const value = literal?.[0];
      if (literal?.length !== 1 || typeof value !== "string") {
        throw new BasinError("invalid_table", `${name}: variant ${index} must set ${key} to one string literal.`);
      }
      const virtual = `${toCamelCase(value)}${name.charAt(0).toUpperCase()}${name.slice(1)}`;
      return {
        value,
        name: virtual,
        tableName: toSnakeCase(virtual),
        columns: (variantFields[index] ?? []).map((field) => field.name),
        schema: option,
      };
    });
    const seen = new Set<string>();
    for (const variant of variants) {
      if (seen.has(variant.value))
        throw new BasinError("invalid_table", `${name}: two variants share ${key} "${variant.value}".`);
      seen.add(variant.value);
    }
    fields = mergeVariantFields(name, variantFields);
    discriminator = { field: key, column, variants };
  } else {
    const shape = shapeOf(schema);
    if (shape === undefined)
      throw new BasinError("invalid_table", `${name}: the schema must be a z.object() or a z.discriminatedUnion().`);
    shapes.push(shape);
    fields = streamFields(schema, name);
  }

  const columns: Column[] = fields.map((stream) => ({ field: toCamelCase(stream.name), column: stream.name, stream }));
  const timeColumn = toSnakeCase(options.timeField);
  const time = fields.find((field) => field.name === timeColumn);
  for (const shape of shapes) {
    const timeSchema = shape[options.timeField];
    if (timeSchema === undefined || time === undefined)
      throw new BasinError("invalid_table", `${name}: timeField "${options.timeField}" is not a field.`);
    const mapped = mapField(timeSchema, `${name}.${options.timeField}`);
    if (mapped.type.type !== "timestamp" || mapped.nullable) {
      throw new BasinError(
        "invalid_table",
        `${name}.${options.timeField} must be a non-nullable z.date() to be the time field.`,
      );
    }
  }
  const tenantColumn = options.tenantField === undefined ? undefined : toSnakeCase(options.tenantField);
  if (tenantColumn !== undefined && !fields.some((field) => field.name === tenantColumn)) {
    throw new BasinError("invalid_table", `${name}: tenantField "${options.tenantField}" is not a field.`);
  }
  checkMaintenance(name, options.maintenance);

  return {
    kind: "basin-table",
    name,
    tableName,
    namespace,
    schema,
    fields,
    columns,
    timeColumn,
    tenantColumn,
    maxLateness: duration(options.maxLateness, DEFAULT_MAX_LATENESS, "maxLateness", name),
    clockSkew: duration(options.clockSkew, DEFAULT_CLOCK_SKEW, "clockSkew", name),
    maintenance: options.maintenance,
    discriminator,
  };
}
