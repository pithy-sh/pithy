// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Basin } from "@pithy-sh/basin/src/basin";
import { createDeletes, type DeleteReport, type RowDeleter } from "@pithy-sh/basin/src/delete/deletes";
import type { MaterializeResult, TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { SqlClient } from "@pithy-sh/basin/src/sql/client";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { z } from "zod";
import {
  type AppliedSnapshotExpiration,
  appliedSnapshotExpiration,
  deletedBytesSentence,
  LOCAL_BYTES,
  type SnapshotExpiration,
} from "../define/expiration";
import { type LakehouseDefinition, type LakehouseMaterialization, materializationOf } from "../define/lakehouse";
import { LakehouseInvalidConfigError } from "../error/errors";
import { translated } from "../error/wrap";
import { countingDeleter } from "./countingDeleter";

/**
 * Where a materialization, a backfill or a delete runs: a Basin over one lakehouse's tables, with the writer
 * `materialize()` and `backfill()` commit through, the deleter a delete commits through, and the SQL client a dry run counts with. The CLI builds it
 * on Basin with the `ci-system` credential, and `pithy dev`'s service builds it on the local emulator.
 */
export interface LakehouseTarget {
  readonly basin: Basin<readonly Table[]>;
  /** The bucket the lakehouse's tables live in. */
  readonly bucket: string;
  readonly versions: VersionManifest;
  /** The writer window writes and backfilled days commit through. */
  readonly writer: TableWriter;
  readonly deleter: RowDeleter;
  readonly sql: SqlClient;
  /** The snapshot expiration the lockfile records sync applied to every version of each table. */
  readonly snapshotExpiration?: AppliedSnapshotExpiration;
  /** `true` on `pithy dev`'s local emulator, where no R2 holds the lakehouse's bytes. */
  readonly local?: boolean;
}

const Scalar = z
  .union([z.string(), z.number(), z.boolean()])
  .describe("A value a delete matches a column against: a string, a number or a boolean.");

const TableName = z.string().min(1).describe("The table, as defineTable names it.");
const Tenant = Scalar.describe("The tenant, the value of the table's tenantField.");

/** One delete, as `pithy lakehouse delete` and the local service take it. */
export const DeleteRequest = z
  .discriminatedUnion("operation", [
    z
      .object({
        operation: z.literal("purge").describe("Every row of one tenant, in every version."),
        table: TableName,
        tenant: Tenant,
      })
      .describe("A tenant purge."),
    z
      .object({
        operation: z.literal("expire").describe("Every row in an ingest day wholly before `before`'s UTC day."),
        table: TableName,
        before: z.string().describe("The bound, ISO-8601. Ingest days before its UTC day go."),
        tenant: Tenant.optional(),
      })
      .describe("A retention expiry."),
    z
      .object({
        operation: z.literal("erase").describe("Every row whose fields equal `where`, in every version."),
        table: TableName,
        where: z.record(z.string().describe("A field, camelCase."), Scalar).describe("The fields to match."),
        tenant: Tenant.optional(),
      })
      .describe("An erasure."),
  ])
  .describe("One delete.");
export type DeleteRequest = z.infer<typeof DeleteRequest>;

/** What one delete removed, or under a dry run would remove, from each version of its table. */
export interface DeleteResult {
  readonly lakehouse: string;
  readonly table: string;
  readonly operation: DeleteRequest["operation"];
  readonly dryRun: boolean;
  readonly deletedRows: number;
  readonly versions: DeleteReport["versions"];
  /**
   * The snapshot expiration sync applied to every version of the table, `null` when it keeps every snapshot and the
   * deleted rows' bytes stay in R2, or absent when the lockfile records none.
   */
  readonly snapshotExpiration?: SnapshotExpiration | null;
  /**
   * What happens to the deleted rows' bytes in R2, as one sentence: under a dry run, what a real delete would do, and
   * on the local emulator, that no R2 holds them.
   */
  readonly bytes: string;
}

/** What one materialization run did. */
export interface MaterializeRun extends MaterializeResult {
  readonly lakehouse: string;
  readonly materialization: string;
  readonly into: string;
}

/** Whether a parameter's Zod schema takes a date, under any optional, nullable or default wrapper. */
export function takesDate(schema: unknown): boolean {
  let current = schema;
  for (let depth = 0; depth < 8; depth += 1) {
    if (current instanceof z.ZodDate) return true;
    if (
      current instanceof z.ZodOptional ||
      current instanceof z.ZodNullable ||
      current instanceof z.ZodDefault ||
      current instanceof z.ZodReadonly
    ) {
      current = current.unwrap();
      continue;
    }
    return false;
  }
  return false;
}

/**
 * Parameters as JSON carries them, with each ISO string read as a `Date` where the parameters' Zod object takes a
 * date. JSON has no date, so a `--params` object could not otherwise reach a materialization keyed on days.
 */
export function reviveParams(schema: z.ZodObject, params: unknown): unknown {
  if (typeof params !== "object" || params === null || Array.isArray(params)) return params;
  const shape = schema.shape as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      typeof value === "string" && takesDate(shape[key]) ? new Date(value) : value,
    ]),
  );
}

function refusedParams(name: string, error: z.ZodError): ValidationError {
  const issue = error.issues[0];
  const path = issue?.path.join(".") ?? "";
  return new ValidationError({
    message: `The parameters of ${name} are refused${path === "" ? "" : ` at ${path}`}: ${issue?.message ?? "invalid"}. Nothing ran.`,
    action: "Pass --params a JSON object its Zod object takes.",
  });
}

/**
 * Find a declared materialization by name and validate its parameters, read from JSON, against its Zod object.
 * Answers the materialization and the parameters it takes; refuses an unknown name and refused parameters, so a
 * caller can check both before it opens anything.
 */
export function checkMaterialize(
  definition: LakehouseDefinition,
  name: string,
  params: unknown,
): { readonly declared: LakehouseMaterialization; readonly params: unknown } {
  const declared = materializationOf(definition, name);
  if (declared === undefined) {
    const names = (definition.materializations ?? []).map((one) => one.materialization.name);
    throw new LakehouseInvalidConfigError({
      message: `Lakehouse ${definition.name} declares no materialization named ${name}.`,
      action:
        names.length === 0
          ? "Declare it in defineLakehouse({ materializations })."
          : `Run one it declares: ${names.join(", ")}.`,
    });
  }
  const revived = reviveParams(declared.materialization.params, params);
  const parsed = declared.materialization.params.safeParse(revived);
  if (!parsed.success) throw refusedParams(name, parsed.error);
  return { declared, params: revived };
}

/**
 * Run one of a lakehouse's declared materializations by name. The parameters are read from JSON and validated by
 * the materialization's Zod object before anything is sent: a refused one runs no query and writes nothing.
 */
export async function runMaterialize(
  target: LakehouseTarget,
  definition: LakehouseDefinition,
  name: string,
  params: unknown,
): Promise<MaterializeRun> {
  const { declared, params: revived } = checkMaterialize(definition, name, params);
  const { materialization, into } = declared;
  const result = await translated(
    () => target.basin.materialize(materialization, { into, params: revived as never }),
    "sync",
  );
  return { lakehouse: definition.name, materialization: name, into: into.name, ...result };
}

function validDate(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError({
      message: `"${value}" is not a date.`,
      action: "Pass --before an ISO-8601 date, such as 2026-01-01.",
    });
  }
  return date;
}

/**
 * Run one of `@pithy-sh/basin`'s deletes on a lakehouse table, across every version it has. A dry run counts the rows
 * each version would lose with one query apiece and changes nothing. The result says when the deleted rows' bytes leave
 * R2, by the expiration the target records sync applied to every version, that they stay when the table keeps every
 * snapshot, which never stops the delete, or that they may stay when nothing is recorded. On the local emulator it
 * says no R2 holds them. A dry run's sentence says what a real delete would do.
 */
export async function runDelete(
  target: LakehouseTarget,
  definition: LakehouseDefinition,
  request: DeleteRequest,
  options: { readonly dryRun: boolean },
): Promise<DeleteResult> {
  const declared = definition.tables.find((table) => table.name === request.table);
  if (declared === undefined) {
    throw new LakehouseInvalidConfigError({
      message: `Lakehouse ${definition.name} has no table named ${request.table}.`,
      action: `Name one of its tables: ${definition.tables.map((table) => table.name).join(", ")}.`,
    });
  }
  const before = request.operation === "expire" ? validDate(request.before) : undefined;
  const applied = appliedSnapshotExpiration(target.snapshotExpiration, declared.name);
  const deletes = createDeletes({
    tables: definition.tables,
    versions: target.versions,
    deleter: options.dryRun ? countingDeleter(target.sql) : target.deleter,
  });
  const tenant = (value: string | number | boolean | undefined) => (value === undefined ? {} : { tenant: value });
  const report = await translated(async () => {
    const table = request.table as never;
    switch (request.operation) {
      case "purge":
        return deletes.purgeTenant(table, request.tenant);
      case "expire":
        return deletes.expire(table, { before: before as Date, ...tenant(request.tenant) });
      case "erase":
        return deletes.erase(table, { where: request.where, ...tenant(request.tenant) });
    }
  }, "sync");
  return {
    lakehouse: definition.name,
    table: request.table,
    operation: request.operation,
    dryRun: options.dryRun,
    deletedRows: report.deletedRows,
    versions: report.versions,
    ...(applied === undefined ? {} : { snapshotExpiration: applied }),
    bytes: target.local === true ? LOCAL_BYTES : deletedBytesSentence(applied),
  };
}

/**
 * A tenant as the command line gives it, a string, read as the table's tenant column takes it: a number for an
 * integer or float column, a boolean for a `bool` one, the string itself otherwise. A value the column cannot hold
 * is left as the string, and the delete refuses it naming the column's type.
 */
export function tenantValue(definition: LakehouseDefinition, table: string, raw: string): string | number | boolean {
  const found = definition.tables.find((one) => one.name === table);
  const field = found?.fields.find((one) => one.name === found.tenantColumn);
  switch (field?.type) {
    case "int32":
    case "int64":
    case "float32":
    case "float64": {
      const value = Number(raw);
      return raw.trim() !== "" && Number.isFinite(value) ? value : raw;
    }
    case "bool":
      return raw === "true" ? true : raw === "false" ? false : raw;
    default:
      return raw;
  }
}
