// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { z } from "zod";
import { BasinError } from "../error";
import type { StreamField } from "../pipelines/client";
import { stableTypeProblem } from "../pipelines/stableSql";
import { parseDuration } from "./duration";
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
   * Expire snapshots older than `maxSnapshotAge`, a whole number and `d`, `h`, `m` or `s` (such as `"7d"`),
   * always keeping the newest `minSnapshotsToKeep`. Needs snapshot expiration on at the catalog level too. `false`
   * turns it off for the table, which then keeps every snapshot and every file they reference, deleted rows included.
   */
  readonly snapshotExpiration?: { readonly maxSnapshotAge: string; readonly minSnapshotsToKeep: number } | false;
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

/** The deduped virtual tables of a table with a dedupe key: `<table>Deduped`, and `<variant><Table>Deduped` per variant. */
export type DedupedTables<Name extends string, S extends TableSchema, Deduped extends boolean> = Deduped extends true
  ? Record<`${Name}Deduped`, RowOf<S>> & {
      [K in keyof VariantTables<Name, S> as K extends string ? `${K}Deduped` : never]: VariantTables<Name, S>[K];
    }
  : Record<never, never>;

type FieldName<S extends TableSchema> = KeysOfUnion<z.output<S>> & string;

/**
 * Reads keep the newest row per key. A row that changes, such as a session aggregate re-closed by a late
 * event, is written again in full, and every read sees only its latest copy.
 */
export interface LatestWinsOptions<S extends TableSchema> {
  /** The field, or fields, that name one logical row. Non-nullable. A table's tenant field is part of it, leading it when not named. */
  readonly key: FieldName<S> | readonly FieldName<S>[];
  /** The field that orders a key's copies: the highest wins. Non-nullable. */
  readonly orderBy: FieldName<S>;
  /**
   * A non-nullable `z.date()` field every copy of a key holds the same value in, such as a session's
   * start. Only a bound on it is pushed into each version's branch. Without one, a read scans every version.
   */
  readonly fixedPerKey?: FieldName<S>;
}

/**
 * A deterministic event id, or a tuple, on an append table. Reads of `<table>Deduped` keep one row per
 * key, so a retried write counts once.
 */
export interface DedupeOptions<S extends TableSchema> {
  /** The field, or fields, a retry repeats exactly. Non-nullable. A table's tenant field is part of it, leading it when not named. */
  readonly key: FieldName<S> | readonly FieldName<S>[];
  /** A non-nullable `z.date()` field every copy of a key holds the same value in. As for latest wins. */
  readonly fixedPerKey?: FieldName<S>;
}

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
  /** Reads keep the newest row per key. Not with `dedupe`. */
  readonly latestWins?: LatestWinsOptions<S>;
  /** Reads of `<table>Deduped` keep one row per key. Not with `latestWins`. */
  readonly dedupe?: DedupeOptions<S>;
  /**
   * Written only by `materialize()`, never by `insert()`. It has no stream, pipeline or sink: `sync()`
   * creates it through Basin Catalog, partitioned `day(<timeField>)`.
   */
  readonly derived?: boolean;
  /**
   * How rows reach the table. `"stable"`, the default, gives it one schema-less stream for life: every version gets
   * its own pipeline and sink behind it, so a Worker's stream binding never changes. `"fixed"` gives each version a
   * stream of its own, typed to that version, so a schema change moves the binding to the new stream.
   */
  readonly stream?: StreamMode;
  /**
   * How long the table may go without a commit from its sink before `health()` calls it stale: a whole number and
   * `d`, `h`, `m` or `s`, such as `"2h"`. Without one, the table's age is reported and it is never stale.
   */
  readonly staleAfter?: string;
}

/** How a table's rows reach it: one schema-less stream for life, or a typed stream per version. */
export type StreamMode = "stable" | "fixed";

/** A latest-wins table's window, by column. */
export interface LatestWins {
  readonly key: readonly string[];
  readonly orderColumn: string;
  readonly fixedColumn: string | undefined;
}

/** A dedupe key, by column. */
export interface Dedupe {
  readonly key: readonly string[];
  readonly fixedColumn: string | undefined;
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
  /** The columns this variant requires, discriminator included. */
  readonly required: readonly string[];
  readonly schema: z.ZodObject;
}

/** A defined table. Pass it to `sync()` and `createBasin()`. */
export interface Table<
  Name extends string = string,
  S extends TableSchema = TableSchema,
  Deduped extends boolean = boolean,
> {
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
  /** Reads keep the newest row per key. */
  readonly latestWins: LatestWins | undefined;
  /** Reads of the deduped virtual tables keep one row per key. */
  readonly dedupe: Dedupe | undefined;
  /** Written only by `materialize()`, and partitioned by the day of its time column rather than its ingest day. */
  readonly derived: boolean;
  /** How a new version's rows reach it. A version keeps the mode it was minted with until the schema next changes. */
  readonly stream: StreamMode;
  /** How long, in ms, the table may go without a commit from its sink before `health()` calls it stale. */
  readonly staleAfter: number | undefined;
  /** The discriminator column and variants of a union table. */
  readonly discriminator:
    | { readonly field: string; readonly column: string; readonly variants: readonly Variant[] }
    | undefined;
  /** Type-only: the row the typed surface reads. */
  readonly row?: RowOf<S>;
  /** Type-only: the virtual variant tables. */
  readonly variantRows?: VariantTables<Name, S>;
  /** Type-only: the deduped virtual tables. */
  readonly dedupedRows?: DedupedTables<Name, S, Deduped>;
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
  if (expiry === undefined || expiry === false) return;
  if (!SNAPSHOT_AGE.test(expiry.maxSnapshotAge)) {
    throw new BasinError(
      "invalid_table",
      `${name}: snapshotExpiration.maxSnapshotAge is "${expiry.maxSnapshotAge}". Basin takes a whole number and d, h, m or s, such as "7d".`,
    );
  }
  if (!Number.isInteger(expiry.minSnapshotsToKeep) || expiry.minSnapshotsToKeep < 1) {
    throw new BasinError(
      "invalid_table",
      `${name}: snapshotExpiration takes an age such as "7d" and at least one snapshot to keep.`,
    );
  }
}

/** A table's `staleAfter` in ms, or `undefined` when it declares none. */
function staleAfterOf(name: string, staleAfter: string | undefined): number | undefined {
  if (staleAfter === undefined) return undefined;
  const ms = parseDuration(staleAfter);
  if (ms === undefined) {
    throw new BasinError(
      "invalid_table",
      `${name}: staleAfter is "${staleAfter}". Basin takes a whole number above 0 and d, h, m or s, such as "2h".`,
    );
  }
  return ms;
}

/** A snapshot age as Basin Catalog's maintenance API takes one: days, hours, minutes or seconds. */
const SNAPSHOT_AGE = /^\d+[dhms]$/;

/**
 * The columns a window option names, each a field of every variant, non-nullable and scalar. A
 * fixed-per-key field must also be a `z.date()`.
 */
function windowColumns(
  name: string,
  option: string,
  fields: readonly string[],
  shapes: readonly Readonly<Record<string, z.ZodType>>[],
  timestamp = false,
): string[] {
  if (fields.length === 0) throw new BasinError("invalid_table", `${name}: ${option} names no field.`);
  return fields.map((field) => {
    const schemas = shapes.map((shape) => shape[field]);
    if (schemas.every((schema) => schema === undefined))
      throw new BasinError("invalid_table", `${name}: ${option} "${field}" is not a field.`);
    if (schemas.some((schema) => schema === undefined))
      throw new BasinError("invalid_table", `${name}: ${option} "${field}" is not a field of every variant.`);
    for (const schema of schemas as z.ZodType[]) {
      const mapped = mapField(schema, `${name}.${field}`);
      if (timestamp && (mapped.type.type !== "timestamp" || mapped.nullable))
        throw new BasinError("invalid_table", `${name}.${field} must be a non-nullable z.date() to be fixed per key.`);
      if (mapped.nullable)
        throw new BasinError("invalid_table", `${name}.${field} is nullable. A key or an ordering field cannot be.`);
      const kind = mapped.type.type;
      if (kind === "list" || kind === "struct" || kind === "json" || kind === "binary")
        throw new BasinError("invalid_table", `${name}.${field} is a ${kind}. A key or an ordering field is a scalar.`);
    }
    return toSnakeCase(field);
  });
}

/** What a derived table cannot take: it has no stream, and a rerun replaces its window rather than appending to it. */
function checkDerived(name: string, options: TableOptions<string, TableSchema>): void {
  for (const option of ["maxLateness", "clockSkew"] as const) {
    if (options[option] !== undefined)
      throw new BasinError("invalid_table", `${name}: a derived table has no stream, so it takes no ${option}.`);
  }
  if (options.stream !== undefined)
    throw new BasinError("invalid_table", `${name}: a derived table has no stream, so it takes no stream option.`);
  if (options.staleAfter !== undefined)
    throw new BasinError("invalid_table", `${name}: a derived table has no sink, so it takes no staleAfter.`);
  for (const option of ["latestWins", "dedupe"] as const) {
    if (options[option] !== undefined)
      throw new BasinError(
        "invalid_table",
        `${name}: a derived table takes no ${option}. materialize() replaces a window's rows on every run, so the table never holds a stale or repeated copy.`,
      );
  }
}

function asList(value: string | readonly string[]): readonly string[] {
  return typeof value === "string" ? [value] : value;
}

function windowOptions(
  name: string,
  options: { readonly latestWins?: LatestWinsOptions<TableSchema>; readonly dedupe?: DedupeOptions<TableSchema> },
  shapes: readonly Readonly<Record<string, z.ZodType>>[],
): { latestWins: LatestWins | undefined; dedupe: Dedupe | undefined } {
  const { latestWins, dedupe } = options;
  if (latestWins !== undefined && dedupe !== undefined)
    throw new BasinError("invalid_table", `${name}: a table takes latestWins or dedupe, not both.`);
  const fixed = (option: string, field: string | undefined) =>
    field === undefined ? undefined : windowColumns(name, option, [field], shapes, true)[0];
  return {
    latestWins:
      latestWins === undefined
        ? undefined
        : {
            key: windowColumns(name, "latestWins.key", asList(latestWins.key), shapes),
            orderColumn: windowColumns(name, "latestWins.orderBy", [latestWins.orderBy], shapes)[0] as string,
            fixedColumn: fixed("latestWins.fixedPerKey", latestWins.fixedPerKey),
          },
    dedupe:
      dedupe === undefined
        ? undefined
        : {
            key: windowColumns(name, "dedupe.key", asList(dedupe.key), shapes),
            fixedColumn: fixed("dedupe.fixedPerKey", dedupe.fixedPerKey),
          },
  };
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
 *
 * `latestWins` makes every read keep the newest row per key. `dedupe` adds `<table>Deduped`, and a
 * `<variant><Table>Deduped` per variant, whose reads keep one row per key. Both are window reads.
 *
 * `derived: true` makes a table only `materialize()` writes: no stream, pipeline or sink, created through
 * Basin Catalog partitioned by the day of its time field, and refused by `insert()`.
 */
export function defineTable<
  const Name extends string,
  S extends TableSchema,
  const D extends DedupeOptions<S> | undefined = undefined,
>(options: TableOptions<Name, S> & { readonly dedupe?: D }): Table<Name, S, undefined extends D ? false : true> {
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
        required: (variantFields[index] ?? []).filter((field) => field.required).map((field) => field.name),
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
  const derived = options.derived === true;
  if (derived) checkDerived(name, options as TableOptions<string, TableSchema>);
  const windows = windowOptions(name, options as Parameters<typeof windowOptions>[1], shapes);
  const stream = derived ? "fixed" : (options.stream ?? "stable");
  if (stream !== "stable" && stream !== "fixed")
    throw new BasinError("invalid_table", `${name}: stream is "stable" or "fixed", not "${String(stream)}".`);
  if (!derived && stream === "stable") checkStable(name, fields);
  const staleAfter = staleAfterOf(name, options.staleAfter);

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
    latestWins: windows.latestWins,
    dedupe: windows.dedupe,
    derived,
    stream,
    staleAfter,
    discriminator,
  };
}

/** Refuse a field a stable stream's generated pipeline cannot carry, naming its type and the opt-out. */
function checkStable(name: string, fields: readonly StreamField[]): void {
  for (const field of fields) {
    const problem = stableTypeProblem(field);
    if (problem !== undefined) {
      throw new BasinError(
        "invalid_table",
        `${name}.${toCamelCase(field.name)} is ${problem}, which a stable stream cannot carry. Declare the table with stream: "fixed" to give each version a typed stream of its own.`,
      );
    }
  }
}
