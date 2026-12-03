// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { BasinError } from "../error";
import { type StreamField, StreamFieldSchema } from "../pipelines/client";
import type { Table } from "../table/define";

/** How many hex characters of the schema hash name a version's table. */
export const HASH_LENGTH = 8;

/**
 * One version of a table: a physical table, and while it is the newest, the stream, sink and pipeline
 * that write it. A retired version keeps only its table, which reads still reach.
 */
export const TableVersion = z
  .object({
    schemaHash: z
      .string()
      .regex(/^[0-9a-f]{64}$/)
      .describe("SHA-256 of the version's stream schema."),
    tableName: z
      .string()
      .regex(/^[a-z][a-z0-9_]*$/)
      .describe("The physical table, <table>__<hash>."),
    fields: z
      .array(StreamFieldSchema)
      .describe("The version's columns, which a union read projects to the current shape."),
    streamName: z.string().nullable().describe("The stream writing this version, or null once retired."),
    streamId: z.string().nullable().describe("The stream's id, which a Worker's stream binding names."),
    endpoint: z.string().nullable().describe("The stream's HTTP ingest endpoint."),
    sinkId: z.string().nullable().describe("The sink that creates and writes the table."),
    pipelineId: z.string().nullable().describe("The pipeline joining the stream to the sink."),
    createdAt: z.iso.datetime().describe("When sync() minted this version."),
    stream: z
      .enum(["stable", "fixed"])
      .optional()
      .describe(
        "How rows reach this version: stable, through the table's one schema-less stream as { value: row }, or fixed, through a typed stream of its own. Absent is fixed.",
      ),
    cutoverAt: z.iso
      .datetime()
      .nullable()
      .optional()
      .describe(
        "On a stable version that took over from the one before it on the same stream: the moment it did. Reads take that version's rows ingested before it and this one's from it on.",
      ),
    variants: z
      .object({
        column: z.string().describe("The discriminator column."),
        required: z
          .record(z.string(), z.array(z.string()).describe("The columns that variant requires."))
          .describe("Each variant's required columns, by discriminator value."),
      })
      .optional()
      .describe(
        "A union table's variants as this version's pipeline guards them, so a later version can be held to them.",
      ),
  })
  .describe("One schema version of a Basin table.");
export type TableVersion = z.infer<typeof TableVersion>;

/** One logical table and every version it has had, oldest first. */
export const TableVersions = z
  .object({
    namespace: z.string().describe("The table's Basin Catalog namespace."),
    versions: z.array(TableVersion).min(1).describe("Every version, oldest first. The last is the one written to."),
  })
  .describe("A logical table's versions.");
export type TableVersions = z.infer<typeof TableVersions>;

/**
 * The version manifest `sync()` returns and `createBasin()` reads: logical table name to its ordered
 * versions. Store it wherever suits. With it, a read knows every table it unions with no lookup.
 */
export const VersionManifest = z
  .object({
    format: z.literal(1).describe("The manifest's own format."),
    tables: z.record(z.string(), TableVersions).describe("Each logical table, by its camelCase name."),
  })
  .describe("Every table's schema versions.");
export type VersionManifest = z.infer<typeof VersionManifest>;

/** A manifest with no tables. */
export const EMPTY_MANIFEST: VersionManifest = { format: 1, tables: {} };

/** Parse a stored manifest, refusing one that does not validate. */
export function parseManifest(value: unknown): VersionManifest {
  const parsed = VersionManifest.safeParse(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new BasinError(
      "invalid_table",
      `The version manifest is not valid: ${issue?.path.join(".") ?? ""} ${issue?.message ?? ""}`.trim(),
    );
  }
  return parsed.data;
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical((value as Record<string, unknown>)[key])]),
    );
  }
  return value;
}

/** Whether two stream schemas are the same columns, types and requiredness, whatever order their keys are in. */
export function sameFields(a: readonly StreamField[], b: readonly StreamField[]): boolean {
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/**
 * The hash that names a version: SHA-256 of the stream schema, every key sorted.
 *
 * It covers the columns, their types and whether each is required, so a union table's hash covers every
 * variant's fields. Maintenance, lateness and skew are not part of it: changing them mints nothing.
 */
export async function schemaHash(fields: readonly StreamField[]): Promise<string> {
  return sha256(canonical(fields));
}

async function sha256(value: unknown): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(value)));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The hash that names a table's version. For a table a stream writes it is {@link schemaHash}. A derived
 * table's also covers that it is derived and its time column, which its partition spec is built on, so
 * turning a table derived, or moving its time field, mints a new version rather than reusing a table
 * laid out another way. A stable-stream union table's also covers each variant's required columns, which
 * its generated pipeline guards per variant, so relaxing or tightening a variant-only field mints a new
 * version with a new pipeline rather than leaving the old guard live.
 */
export async function versionHash(table: Table): Promise<string> {
  if (table.derived) return sha256(canonical({ derived: { timeColumn: table.timeColumn }, fields: table.fields }));
  const discriminator = table.discriminator;
  if (table.stream !== "stable" || discriminator === undefined) return schemaHash(table.fields);
  const required = Object.fromEntries(
    discriminator.variants.map((variant) => [variant.value, [...variant.required].sort()]),
  );
  return sha256(canonical({ fields: table.fields, variants: { column: discriminator.column, required } }));
}

/**
 * The hash `sync()` files a table's version under, given the newest version the manifest holds for it. It is
 * {@link versionHash}, except that a newest version on a structured stream keeps its hash while the table's fields
 * still match it: a union table hashes its variants once it is on a stable stream, and a table moves onto one only
 * at its next schema change.
 */
export async function manifestHash(table: Table, newest: TableVersion | undefined): Promise<string> {
  const hash = await versionHash(table);
  if (table.derived || newest === undefined || newest.stream === "stable") return hash;
  const fields = await schemaHash(table.fields);
  return newest.schemaHash === fields ? fields : hash;
}

/** The physical table a version is written to: `<table>__<first 8 hex of the hash>`. */
export function versionTableName(tableName: string, hash: string): string {
  return `${tableName}__${hash.slice(0, HASH_LENGTH)}`;
}
