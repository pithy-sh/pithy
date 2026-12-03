// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { BackfillScope } from "../iceberg/filter";
import type { TableWriter } from "../materialize/materialize";
import type { StreamType } from "../pipelines/client";
import { rowKeyColumns } from "../read/targets";
import { DAY, type Table } from "../table/define";
import { toCamelCase } from "../table/naming";
import { sameFields, type VersionManifest } from "../versions/manifest";
import { encodeRow, validateRows } from "../write/insert";

/** How one backfill runs. */
export interface BackfillOptions {
  /**
   * Write into a table with no latest-wins or dedupe key. A rerun then holds every row twice, since
   * nothing names a row to replace. Refused without it.
   */
  readonly append?: boolean;
  /** Validate and group the rows, report each day and the version they would go to, and write nothing. */
  readonly dryRun?: boolean;
}

/** One UTC day of a backfill. */
export interface BackfillDayResult {
  /** The day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Rows for that day, one per key on a keyed table. */
  readonly rows: number;
  /** Rows of that day a written key replaced. 0 on a dry run and an append. */
  readonly replacedRows: number;
  /**
   * Given rows of that day not written, because on a latest-wins table the day already holds a copy of their key a
   * read keeps over them. 0 on a dry run and on any other table.
   */
  readonly supersededRows: number;
  /** Commits sent until that day's landed. 0 on a dry run. */
  readonly attempts: number;
}

/** What a backfill did, or would do on a dry run. */
export interface BackfillResult {
  readonly table: string;
  /** The newest version's physical table, which every row went to. */
  readonly version: string;
  readonly dryRun: boolean;
  /** Rows written, 0 on a dry run. */
  readonly rowsWritten: number;
  /** Rows the written keys replaced. */
  readonly rowsReplaced: number;
  /** Given rows a newer copy of their key, already in their day, kept out. */
  readonly rowsSuperseded: number;
  /** Rows dropped because another row of the batch, on any day, carried the same key and a read keeps it. */
  readonly duplicates: number;
  /** Each day, oldest first. */
  readonly days: readonly BackfillDayResult[];
  readonly durationMs: number;
}

/** What a backfill needs from the Basin it runs in. */
export interface BackfillContext {
  readonly versions: VersionManifest;
  readonly writer: TableWriter | undefined;
  readonly now: () => Date;
}

/** Failure kinds a rerun can get past: Basin's edge, no answer, and a table that moved under every commit. */
const TRANSIENT = new Set(["edge", "network", "conflict"]);

function refused(name: string, message: string, kind: "refused" | "invalid_row" = "refused"): BasinError {
  return new BasinError(kind, `backfill ${name}: ${message} Nothing was written.`, { retryable: false });
}

function revive(type: StreamType, value: unknown): unknown {
  if (value === null || value === undefined) return value;
  switch (type.type) {
    case "timestamp":
      return typeof value === "string" ? new Date(value) : value;
    case "list":
      return Array.isArray(value) ? value.map((item) => revive(type.items, item)) : value;
    case "struct": {
      if (typeof value !== "object" || Array.isArray(value)) return value;
      const source = value as Record<string, unknown>;
      return Object.fromEntries(
        Object.entries(source).map(([key, item]) => {
          const field = type.fields.find((candidate) => toCamelCase(candidate.name) === key);
          return [key, field === undefined ? item : revive(field, item)];
        }),
      );
    }
    default:
      return value;
  }
}

/**
 * One row read from JSON, such as a line of an NDJSON export, in the shape the table's Zod object takes:
 * every timestamp written as an ISO string becomes a `Date`, inside a list or a struct too. Nothing else
 * changes, so the row is still validated in full.
 */
export function rowFromJson(table: Table, value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const source = value as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(source).map(([key, item]) => {
      const column = table.columns.find((candidate) => candidate.field === key);
      return [key, column === undefined ? item : revive(column.stream, item)];
    }),
  );
}

function fieldOf(table: Table, column: string): string {
  return table.columns.find((candidate) => candidate.column === column)?.field ?? column;
}

function ordered(value: unknown): number | string | bigint {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number" || typeof value === "bigint" || typeof value === "string") return value;
  return String(value);
}

/**
 * The rows of a batch, one per key: on a latest-wins table the highest `orderBy`, on a dedupe table the last
 * given, a later row winning a tie either way, as a read would keep it.
 */
function onePerKey(table: Table, key: readonly string[], rows: readonly Record<string, unknown>[]) {
  const order = table.latestWins === undefined ? undefined : fieldOf(table, table.latestWins.orderColumn);
  const kept = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    const id = JSON.stringify(key.map((column) => ordered(row[fieldOf(table, column)])).map(String));
    const seen = kept.get(id);
    if (seen !== undefined && order !== undefined && ordered(row[order]) < ordered(seen[order])) continue;
    kept.delete(id);
    kept.set(id, row);
  }
  return [...kept.values()];
}

/**
 * Write history into a table a sink writes, each row into its own day: validate every row, refuse one newer
 * than `now - maxLateness`, group by UTC day of the time field, then commit each day on its own, oldest first,
 * into the newest version. Each row's `__ingest_ts` is its own time, so a read bounded on the time field
 * prunes to it. On a keyed table a day's commit replaces that day's rows carrying a written key, so a rerun
 * leaves one copy; a table with no key needs `append`.
 */
export async function runBackfill(
  context: BackfillContext,
  table: Table,
  rows: readonly unknown[],
  options: BackfillOptions = {},
): Promise<BackfillResult> {
  const started = context.now().getTime();
  const { name } = table;
  if (table.derived) {
    throw refused(name, "it is derived. Only materialize() writes it; a backfill never does.");
  }
  const entry = context.versions.tables[name];
  const newest = entry?.versions.at(-1);
  if (entry === undefined || newest === undefined) {
    throw refused(name, "it is not in the version manifest. Run sync() first.");
  }
  if (!sameFields(newest.fields, table.fields)) {
    throw refused(
      name,
      `its newest version, ${newest.tableName}, predates a change to its Zod object. Run sync() first.`,
    );
  }
  const key = rowKeyColumns(table);
  if (key === undefined && options.append !== true) {
    throw refused(
      name,
      "it has no latest-wins or dedupe key, so a rerun would write every row again. Declare a key, or pass append: true to accept duplicates on a rerun.",
    );
  }

  let parsed: Record<string, unknown>[];
  try {
    parsed = validateRows(table, rows);
  } catch (error) {
    const message = error instanceof Error ? error.message.replace(/ Nothing was sent\.$/, "") : "A row was refused.";
    throw refused(name, message, "invalid_row");
  }
  const timeField = fieldOf(table, table.timeColumn);
  const cutoff = context.now().getTime() - table.maxLateness;
  parsed.forEach((row, index) => {
    const at = row[timeField] as Date;
    if (at.getTime() > cutoff) {
      throw refused(
        name,
        `row ${index} is at ${at.toISOString()}, within maxLateness of now. It belongs on the live path: insert() it.`,
        "invalid_row",
      );
    }
  });
  const kept = key === undefined ? parsed : onePerKey(table, key, parsed);
  const byDay = new Map<number, Record<string, unknown>[]>();
  for (const row of kept) {
    const day = Math.floor((row[timeField] as Date).getTime() / DAY);
    byDay.set(day, [...(byDay.get(day) ?? []), row]);
  }

  const days = [...byDay.keys()].sort((a, b) => a - b);
  const grouped = days.map((day) => ({ day, rows: byDay.get(day) ?? [] }));
  const duplicates = parsed.length - kept.length;
  const label = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
  const report = (results: BackfillDayResult[], dryRun: boolean): BackfillResult => ({
    table: name,
    version: newest.tableName,
    dryRun,
    rowsWritten: dryRun ? 0 : results.reduce((sum, day) => sum + day.rows, 0),
    rowsReplaced: results.reduce((sum, day) => sum + day.replacedRows, 0),
    rowsSuperseded: results.reduce((sum, day) => sum + day.supersededRows, 0),
    duplicates,
    days: results,
    durationMs: context.now().getTime() - started,
  });

  if (options.dryRun === true) {
    return report(
      grouped.map((group) => ({
        day: label(group.day),
        rows: group.rows.length,
        replacedRows: 0,
        supersededRows: 0,
        attempts: 0,
      })),
      true,
    );
  }
  const writer = context.writer;
  if (writer === undefined) throw refused(name, "no writer was given. Pass createBasin({ writer }).");

  const results: BackfillDayResult[] = [];
  for (const group of grouped) {
    const scope: BackfillScope = {
      timeColumn: table.timeColumn,
      from: new Date(group.day * DAY),
      to: new Date((group.day + 1) * DAY),
      key,
      ...(table.latestWins === undefined ? {} : { order: table.latestWins.orderColumn }),
    };
    try {
      const written = await writer.backfillDay(
        entry.namespace,
        newest.tableName,
        scope,
        group.rows.map((row) => encodeRow(table, row)),
      );
      results.push({
        day: label(group.day),
        rows: written.writtenRows,
        replacedRows: written.replacedRows,
        supersededRows: group.rows.length - written.writtenRows,
        attempts: written.attempts,
      });
    } catch (error) {
      throw dayFailure(name, newest.tableName, label(group.day), results, grouped.length, key !== undefined, error);
    }
  }
  return report(results, false);
}

/** A day's commit that failed, restated with what the days before it left and whether a rerun can succeed. */
function dayFailure(
  name: string,
  version: string,
  day: string,
  done: readonly BackfillDayResult[],
  total: number,
  keyed: boolean,
  error: unknown,
): BasinError {
  const committed =
    done.length === 0
      ? "No day was committed."
      : `${done.length} of ${total} days were committed, through ${done.at(-1)?.day}.`;
  const rerun = keyed
    ? "A rerun replaces what landed, so it leaves one copy."
    : "This table appends, so a rerun writes the committed days again: rerun only the days that did not land.";
  if (error instanceof BasinError && error.kind === "not_found") {
    return new BasinError(
      "refused",
      `backfill ${name}: ${version} has no table yet. Its sink makes it with its first rows: insert through the live path, wait for them to land, then backfill. ${committed}`,
      { retryable: false, cause: error },
    );
  }
  const retryable = error instanceof BasinError && TRANSIENT.has(error.kind);
  const message =
    `backfill ${name}: the commit for ${day} failed, ${retryable ? "retryable" : "final"}. ${committed} ${rerun} ${error instanceof Error ? error.message : ""}`.trim();
  if (error instanceof BasinError) {
    return new BasinError(error.kind, message, {
      retryable,
      cause: error,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.code === undefined ? {} : { code: error.code }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
    });
  }
  return new BasinError("refused", message, { retryable: false, cause: error });
}
