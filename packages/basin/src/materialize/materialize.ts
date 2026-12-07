// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Compilable, Kysely } from "kysely";
import type { z } from "zod";
import type { BasinDatabase } from "../basin";
import { BasinError } from "../error";
import { type BackfillScope, inScope, type ReplaceScope, type Scalar } from "../iceberg/filter";
import type { Table } from "../table/define";
import type { TableVersion, VersionManifest } from "../versions/manifest";
import { encodeRow, validateRows } from "../write/insert";

/**
 * The window one run replaces: `[from, to)` of the target's time field, within one tenant when it names
 * one. A target with a `tenantField` needs `tenant`, or `allTenants: true` for a run that owns every
 * tenant's rows in the window.
 */
export interface MaterializeWindow {
  readonly from: Date;
  readonly to: Date;
  /** The target's tenant this run is for. */
  readonly tenant?: Scalar;
  /** The run replaces every tenant's rows in the window, so its query must return every tenant's. */
  readonly allTenants?: boolean;
}

/** A query whose rows `materialize()` writes into a derived table, one window a run. */
export interface Materialization<P extends z.ZodObject = z.ZodObject, T extends readonly Table[] = readonly Table[]> {
  readonly kind: "basin-materialization";
  readonly name: string;
  /** The tables the query reads. */
  readonly tables: T;
  /** The run's parameters, validated before anything runs. */
  readonly params: P;
  /** The window a run with these parameters replaces in the target. */
  window(params: z.output<P>): MaterializeWindow;
  /** The query. Every value goes in through Kysely, which inlines it as an escaped literal. */
  query(db: Kysely<BasinDatabase<T>>, params: z.output<P>): Compilable<unknown>;
  /**
   * A system job the Basin declares. A run whose window is `allTenants` runs its query under it, so the
   * query may read a guarded table across tenants, still bounded in time. A run for one tenant does not.
   */
  readonly systemJob?: string;
}

/** How {@link defineMaterialization} is called. */
export type MaterializationOptions<P extends z.ZodObject, T extends readonly Table[]> = Omit<
  Materialization<P, T>,
  "kind"
>;

/**
 * Define a query `materialize()` runs for one window and writes into a derived table.
 *
 * Basin SQL takes no bind parameters, so `params` is a Zod object every run is validated against, and
 * the query takes the parsed values through Kysely, whose Basin dialect writes each one as an escaped
 * literal. `window` names the slice of the target a run owns: a rerun replaces exactly it.
 */
export function defineMaterialization<const T extends readonly Table[], P extends z.ZodObject>(
  options: MaterializationOptions<P, T>,
): Materialization<P, T> {
  if (!/^[a-z][a-zA-Z0-9]*$/.test(options.name)) {
    throw new BasinError("invalid_table", `"${options.name}" is not a camelCase materialization name.`);
  }
  return { kind: "basin-materialization", ...options };
}

/** What `materialize()` is told for one run. */
export interface MaterializeOptions<P extends z.ZodObject> {
  /** The derived table the rows go into. */
  readonly into: Table;
  /** The run's parameters, validated by the materialization's Zod object. */
  readonly params: z.input<P>;
}

/** What one run did. */
export interface MaterializeResult {
  /** Rows written into the target's window. */
  readonly rowsWritten: number;
  /** Rows the window held before, now replaced. */
  readonly rowsReplaced: number;
  /** Bytes the query scanned, which is what Basin SQL bills. */
  readonly bytesScanned: number;
  /** Wall time for the run: the query, the write and the commit. */
  readonly durationMs: number;
}

/** What one window's write did to the target's table. */
export interface WindowWrite {
  readonly replacedRows: number;
  readonly writtenRows: number;
  /** Commits sent until one landed. 0 when there was nothing to change. */
  readonly attempts: number;
}

/** One UTC day's share of a backfill write that spans several, by the day of each written row. */
export interface BackfillDayWrite {
  /** The day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Rows the day's written keys replaced, on any day of the scope. */
  readonly replacedRows: number;
  /** Rows written into the day. */
  readonly writtenRows: number;
}

/** What a backfill write did to the newest version's table. */
export interface BackfillWrite extends WindowWrite {
  /**
   * Each day with a written row, oldest first. A scope of more than one day must report it, or the backfill is refused
   * once the commit has landed. A scope of one day may leave it out, since the totals are that day's.
   */
  readonly days?: readonly BackfillDayWrite[];
}

/** What clearing an older version's days did, or would do on a dry run. */
export interface DayClear {
  /** Rows of those days carrying a given row's key, now gone, or that would go on a dry run. */
  readonly clearedRows: number;
  /** The given rows, by index, whose key the days hold a copy of that a read keeps over them. That key's rows stay. */
  readonly outranked: readonly number[];
  /** Commits sent until one landed. 0 on a dry run and when nothing matched. */
  readonly attempts: number;
  /**
   * Each day whose given keys removed a row, by the day of each given row, oldest first. A scope of more than one day
   * that removed a row must report it, or the backfill is refused. A scope of one day may leave it out, since the
   * totals are that day's.
   */
  readonly days?: readonly { readonly day: string; readonly clearedRows: number }[];
}

/**
 * Writes one table version in one commit. Basin's goes through Basin Catalog (`createCatalogWriter` in
 * `src/materialize/catalog`); the local Basin's runs on DuckDB (`emulator.writer`).
 */
export interface TableWriter {
  /** Replace one window of a derived table: its rows in the scope go, and the given ones arrive. */
  replaceWindow(
    namespace: string,
    table: string,
    scope: ReplaceScope,
    records: readonly Readonly<Record<string, unknown>>[],
  ): Promise<WindowWrite>;
  /**
   * Write one or more consecutive UTC days of history into a table a sink writes, in one commit. Each row's
   * `__ingest_ts` is its own time, so it lands in its own day. With a key, the rows of the scope's days carrying a
   * given row's key go first. With an order, a given row a read would not keep over a copy of its key already in
   * those days is not written, and that copy stays. A version whose table the sink has not made yet is a `not_found`.
   */
  backfillDay(
    namespace: string,
    table: string,
    scope: BackfillScope,
    records: readonly Readonly<Record<string, unknown>>[],
  ): Promise<BackfillWrite>;
  /**
   * Clear one or more consecutive UTC days of an older version of a table a sink writes, in one commit, after a
   * backfill wrote them into a newer one: the rows of those days carrying a given row's key go, and nothing is
   * written. With an order, a key whose copy there a read keeps over the given row stays, and the row is named in
   * `outranked`. With `dryRun`, the rows are counted and nothing is committed. A version whose table the sink has not
   * made yet is a `not_found`.
   */
  clearDay(
    namespace: string,
    table: string,
    scope: BackfillScope,
    records: readonly Readonly<Record<string, unknown>>[],
    options?: { readonly dryRun?: boolean },
  ): Promise<DayClear>;
  /**
   * Whether a version's table exists, which a sink-fed one does only after its sink's first commit. A backfill asks
   * before it reads or writes anything, so a missing table refuses at once. A writer without it finds out at the first
   * day's commit instead.
   */
  tableExists?(namespace: string, table: string): Promise<boolean>;
}

/** What a run needs from the Basin it runs in. */
export interface MaterializeContext {
  readonly db: Kysely<never>;
  readonly execute: (query: Compilable<unknown>) => Promise<{ rows: unknown[]; bytesScanned: number }>;
  readonly versions: VersionManifest;
  readonly writer: TableWriter | undefined;
  readonly now: () => Date;
}

/**
 * Failure kinds a later run can get past: Basin's edge, a rate limit, no answer, and a table that moved under every
 * commit.
 */
const TRANSIENT = new Set(["edge", "rate_limited", "network", "conflict"]);

/**
 * A failure restated for a run: what failed, and whether running the same window again can succeed.
 * Basin's `80001`, a 5xx and a 429 are retryable; a query Basin or the guard refused is final. `partial` says
 * what a write that failed partway left behind.
 */
export function runFailure(name: string, step: "query" | "write", error: unknown, partial?: string): BasinError {
  const left = partial === undefined ? "" : ` ${partial}`;
  if (error instanceof BasinError) {
    const retryable = TRANSIENT.has(error.kind);
    return new BasinError(
      error.kind,
      `materialize ${name}: the ${step} failed, ${retryable ? "retryable" : "final"}.${left} ${retryable ? "Run the window again." : "Running it again will fail the same way."} ${error.message}`,
      {
        retryable,
        cause: error,
        ...(error.status === undefined ? {} : { status: error.status }),
        ...(error.code === undefined ? {} : { code: error.code }),
        ...(error.sql === undefined ? {} : { sql: error.sql }),
        ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
        ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
        mayHaveLanded: error.mayHaveLanded,
      },
    );
  }
  if (error instanceof Error && error.name === "BasinSqlError") {
    return new BasinError(
      "refused",
      `materialize ${name}: the query was refused before it was sent, final. Running it again will fail the same way. ${error.message}`,
      { retryable: false, cause: error },
    );
  }
  return new BasinError("refused", `materialize ${name}: the ${step} failed, final.${left}`, {
    retryable: false,
    cause: error,
  });
}

function final(name: string, message: string, kind: "refused" | "invalid_row" = "refused"): BasinError {
  return new BasinError(kind, `materialize ${name}: ${message} Nothing was written, final.`, { retryable: false });
}

/** The query, run under a system job. Only a select built with Kysely can name one. */
function underSystemJob(name: string, query: Compilable<unknown>, job: string): Compilable<unknown> {
  const select = query as Compilable<unknown> & { $systemJob?: (job: string) => Compilable<unknown> };
  if (typeof select.$systemJob !== "function") {
    throw final(name, `it names system job ${job}, so its query must be a select built with Kysely.`);
  }
  return select.$systemJob(job);
}

function validDate(value: unknown): value is Date {
  return value instanceof Date && !Number.isNaN(value.getTime());
}

/**
 * Empties the window in an older version of the target, since reads union every version and a run
 * writes only the newest. A version without the time column or a scoped column reads it as `NULL`, so
 * none of its rows fall in the window, and a version with no table holds none. Returns the rows removed.
 */
async function clearOlder(
  writer: TableWriter,
  namespace: string,
  version: TableVersion,
  scope: ReplaceScope,
): Promise<number> {
  const columns = new Set(version.fields.map((field) => field.name));
  if (![scope.timeColumn, ...Object.keys(scope.equals)].every((column) => columns.has(column))) return 0;
  try {
    return (await writer.replaceWindow(namespace, version.tableName, scope, [])).replacedRows;
  } catch (error) {
    if (error instanceof BasinError && error.kind === "not_found") return 0;
    throw error;
  }
}

/**
 * One run: validate the parameters, run the query for the window, validate every row against the
 * target's Zod object and the window, then replace the window's rows in the newest version in one
 * commit and empty the window in each older version's table in a commit of its own, skipping one that
 * shares the newest's table. Nothing is written unless every row passes. A failure after the newest
 * commit leaves the window counted twice, never empty.
 */
export async function runMaterialization<P extends z.ZodObject>(
  context: MaterializeContext,
  definition: Materialization<P, readonly Table[]>,
  options: MaterializeOptions<P>,
): Promise<MaterializeResult> {
  const started = context.now().getTime();
  const { name } = definition;
  const target = options.into;
  if (!target.derived) {
    throw final(name, `${target.name} is not a derived table. Only a derived table takes materialized rows.`);
  }
  const entry = context.versions.tables[target.name];
  const newest = entry?.versions.at(-1);
  if (entry === undefined || newest === undefined) {
    throw final(name, `${target.name} is not in the version manifest. Run sync() first.`);
  }
  if (context.writer === undefined) {
    throw final(name, "no writer was given. Pass createBasin({ writer }).");
  }

  const parsed = definition.params.safeParse(options.params);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") ?? "";
    throw final(name, `the params are refused${path === "" ? "" : ` at ${path}`}: ${issue?.message ?? "invalid"}.`);
  }
  const params = parsed.data as z.output<P>;
  const window = definition.window(params);
  if (!validDate(window.from) || !validDate(window.to) || window.from.getTime() >= window.to.getTime()) {
    throw final(name, "the window must be two valid dates, from before to.");
  }
  if (window.tenant !== undefined && target.tenantColumn === undefined) {
    throw final(name, `${target.name} has no tenantField, so a window cannot name a tenant.`);
  }
  if (window.tenant !== undefined && window.allTenants === true) {
    throw final(name, "the window names a tenant and allTenants both. Give one.");
  }
  if (window.tenant === undefined && window.allTenants !== true && target.tenantColumn !== undefined) {
    throw final(
      name,
      `${target.name} has a tenantField and the window names no tenant, so the run would replace every tenant's rows in it. Name the tenant, or return allTenants: true from window() when the query reads every tenant.`,
    );
  }
  const scope: ReplaceScope = {
    timeColumn: target.timeColumn,
    from: window.from,
    to: window.to,
    equals: window.tenant === undefined ? {} : { [target.tenantColumn as string]: window.tenant },
  };

  let result: { rows: unknown[]; bytesScanned: number };
  try {
    const query = definition.query(context.db as never, params);
    const job = window.allTenants === true ? definition.systemJob : undefined;
    result = await context.execute(job === undefined ? query : underSystemJob(name, query, job));
  } catch (error) {
    throw runFailure(name, "query", error);
  }

  let records: Record<string, unknown>[];
  try {
    records = validateRows(target, result.rows).map((row) => encodeRow(target, row));
  } catch (error) {
    throw final(name, error instanceof Error ? error.message : "a row was refused.", "invalid_row");
  }
  const outside = records.findIndex(
    (record) => !inScope({ ...record, [scope.timeColumn]: new Date(String(record[scope.timeColumn])) }, scope),
  );
  if (outside !== -1) {
    throw final(
      name,
      `row ${outside} is outside the window ${window.from.toISOString()} to ${window.to.toISOString()}${window.tenant === undefined ? "" : ` for ${String(window.tenant)}`}, so a rerun could not replace it.`,
      "invalid_row",
    );
  }

  let written: WindowWrite;
  try {
    written = await context.writer.replaceWindow(entry.namespace, newest.tableName, scope, records);
  } catch (error) {
    throw runFailure(name, "write", error);
  }
  let replaced = 0;
  try {
    for (const version of entry.versions.slice(0, -1)) {
      if (version.tableName === newest.tableName) continue;
      replaced += await clearOlder(context.writer, entry.namespace, version, scope);
    }
  } catch (error) {
    throw runFailure(
      name,
      "write",
      error,
      "The newest version holds the window's new rows and an older version still holds its old ones, so reads count the window twice until a run succeeds.",
    );
  }
  return {
    rowsWritten: written.writtenRows,
    rowsReplaced: replaced + written.replacedRows,
    bytesScanned: result.bytesScanned,
    durationMs: context.now().getTime() - started,
  };
}
