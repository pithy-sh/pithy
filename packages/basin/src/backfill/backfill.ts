// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { BasinError } from "../error";
import type { BackfillScope } from "../iceberg/filter";
import type { BackfillWrite, DayClear, TableWriter } from "../materialize/materialize";
import type { StreamType } from "../pipelines/client";
import { rowKeyColumns } from "../read/targets";
import { DAY, type Table } from "../table/define";
import { toCamelCase } from "../table/naming";
import { sameFields, type TableVersion, type VersionManifest } from "../versions/manifest";
import { encodeRow, validateRows } from "../write/insert";

/** How one backfill runs. */
export interface BackfillOptions {
  /**
   * Write into a table with no latest-wins or dedupe key. A rerun then holds every row twice, since
   * nothing names a row to replace. Refused without it.
   */
  readonly append?: boolean;
  /**
   * Validate and group the rows, report each day, the version they would go to and the rows each older version would
   * lose, and write nothing. A table with an older version needs the writer for it, to read those days.
   */
  readonly dryRun?: boolean;
  /**
   * How many consecutive days with rows go in one commit, a positive whole number. Default 1. A larger group takes
   * fewer commits, but each is larger, and a conflict stages and sends the whole group again.
   */
  readonly daysPerCommit?: number;
}

/** What one day of a backfill removed from one older version, or would remove on a dry run. */
export interface OlderVersionDay {
  /** The older version's physical table. */
  readonly tableName: string;
  /** Rows of that day it held under a key the day wrote, now gone. */
  readonly rows: number;
  /** Commits sent until its clear landed: its group's, when a commit holds several days. 0 on a dry run. */
  readonly attempts: number;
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
  /** Commits sent until that day's landed: its group's, when a commit holds several days. 0 on a dry run. */
  readonly attempts: number;
  /**
   * Rows of that day older versions held under a key the day wrote, now gone, so every read sees one copy. On a dry
   * run, the rows a run would remove.
   */
  readonly olderRows: number;
  /** Each older version that held such rows. */
  readonly olderVersions: readonly OlderVersionDay[];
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
  /** Rows older versions held under a written key, removed. On a dry run, the rows a run would remove. */
  readonly olderRowsReplaced: number;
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

/**
 * Failure kinds a rerun can get past: Basin's edge, a rate limit, no answer, and a table that moved under every
 * commit.
 */
const TRANSIENT = new Set(["edge", "rate_limited", "network", "conflict"]);

function refused(
  name: string,
  message: string,
  kind: "refused" | "invalid_row" = "refused",
  cause?: BasinError,
): BasinError {
  return new BasinError(kind, `backfill ${name}: ${message} Nothing was written.`, {
    retryable: false,
    ...(cause === undefined ? {} : { cause }),
  });
}

/**
 * Why a version with no table yet cannot take a backfill, and the way out: a sink creates its table with its first
 * commit, and no sink writes a table something else created.
 */
function noTable(version: TableVersion): string {
  const head = `${version.tableName} has no table yet. It appears after its sink's first commit`;
  if (version.stream !== "stable") {
    return `${head}, and a fixed stream's sink commits only live rows: insert() one, wait for it to land, then backfill.`;
  }
  return `${head}. sync() sends a marker row through the stream when it mints a version: if it did, wait for that commit, then backfill. A version without one, such as one minted before sync() sent markers, never gets one from a rerun: insert() one live row, wait for it to land, then backfill.`;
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
 * Consecutive days with rows, oldest first, in groups of up to `size`. A day with no rows ends a group, so each
 * group's range holds exactly its days.
 */
function inCommits<T extends { readonly day: number }>(days: readonly T[], size: number): T[][] {
  const commits: T[][] = [];
  for (const day of days) {
    const open = commits.at(-1);
    const previous = open?.at(-1);
    if (open !== undefined && previous !== undefined && open.length < size && day.day === previous.day + 1) {
      open.push(day);
    } else commits.push([day]);
  }
  return commits;
}

/** A day's share of a commit's counts: its own entry, or the whole when the commit held that day alone. */
function shareOf<T extends { readonly day: string }>(
  days: readonly T[] | undefined,
  day: string,
  alone: boolean,
  whole: T,
): T | undefined {
  if (days !== undefined) return days.find((entry) => entry.day === day);
  return alone ? whole : undefined;
}

/**
 * Write history into a table a sink writes, each row into its own day: validate every row, refuse one newer
 * than `now - maxLateness`, group by UTC day of the time field, then commit up to `daysPerCommit` consecutive days at
 * a time, 1 by default, oldest first, into the newest version. Each row's `__ingest_ts` is its own time, so a read
 * bounded on the time field prunes to it. On a keyed table a commit replaces its days' rows carrying a written key,
 * and a commit to each older version then removes those days' rows carrying one, so a rerun leaves one copy across
 * every version; a table with no key needs `append`. On a latest-wins table a key an older version holds a copy of
 * that a read keeps over the given row is not written, and its copies stay. A dry run reads each older version's days
 * and counts what would go, so it needs the writer when the table has an older version. Each day is reported on its
 * own, whatever commit it went in, so a commit of several days whose writer does not report each day's counts is
 * refused once its older versions are cleared.
 */
export async function runBackfill(
  context: BackfillContext,
  table: Table,
  rows: readonly unknown[],
  options: BackfillOptions = {},
): Promise<BackfillResult> {
  const started = context.now().getTime();
  const { name } = table;
  const daysPerCommit: unknown = options.daysPerCommit ?? 1;
  if (typeof daysPerCommit !== "number" || !Number.isSafeInteger(daysPerCommit) || daysPerCommit < 1) {
    throw refused(
      name,
      `daysPerCommit is ${typeof daysPerCommit === "number" ? daysPerCommit : JSON.stringify(daysPerCommit)}. It takes a positive whole number of days.`,
    );
  }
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
  const older = key === undefined ? [] : olderVersions(entry.versions, newest.tableName, key);
  if (
    (options.dryRun !== true || older.length > 0) &&
    context.writer?.tableExists !== undefined &&
    !(await context.writer.tableExists(entry.namespace, newest.tableName))
  ) {
    const missing = new BasinError("not_found", `${entry.namespace}.${newest.tableName} does not exist.`, {
      status: 404,
    });
    throw refused(name, noTable(newest), "refused", missing);
  }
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
    olderRowsReplaced: results.reduce((sum, day) => sum + day.olderRows, 0),
    duplicates,
    days: results,
    durationMs: context.now().getTime() - started,
  });

  const scopeOf = (first: number, last: number): BackfillScope => ({
    timeColumn: table.timeColumn,
    from: new Date(first * DAY),
    to: new Date((last + 1) * DAY),
    key,
    ...(table.latestWins === undefined ? {} : { order: table.latestWins.orderColumn }),
  });
  if (options.dryRun === true && older.length === 0) {
    return report(
      grouped.map((group) => ({
        day: label(group.day),
        rows: group.rows.length,
        replacedRows: 0,
        supersededRows: 0,
        attempts: 0,
        olderRows: 0,
        olderVersions: [],
      })),
      true,
    );
  }
  const writer = context.writer;
  if (writer === undefined) {
    throw refused(
      name,
      options.dryRun === true
        ? "no writer was given, and a dry run reads what each older version holds of a day. Pass createBasin({ writer })."
        : "no writer was given. Pass createBasin({ writer }).",
    );
  }
  /**
   * Each older version's days cleared of the records' keys, or counted on a dry run, keeping those that held some. A
   * failure is restated by `failure`, which names the version.
   */
  const sweep = async (
    scope: BackfillScope,
    records: readonly Record<string, unknown>[],
    dryRun: boolean,
    failure: (tableName: string, error: unknown) => BasinError,
  ) => {
    const cleared: { readonly tableName: string; readonly done: DayClear }[] = [];
    for (const version of older) {
      let done: DayClear | undefined;
      try {
        done = await clearOlder(writer, entry.namespace, version, scope, records, dryRun);
      } catch (error) {
        throw failure(version.tableName, error);
      }
      if (done !== undefined && done.clearedRows > 0) cleared.push({ tableName: version.tableName, done });
    }
    return cleared;
  };
  /** One day's share of what a sweep cleared from each older version. */
  const olderOn = (cleared: Awaited<ReturnType<typeof sweep>>, day: string, alone: boolean, dryRun: boolean) =>
    cleared.flatMap(({ tableName, done }): OlderVersionDay[] => {
      const rows = shareOf(done.days, day, alone, { day, clearedRows: done.clearedRows })?.clearedRows ?? 0;
      return rows > 0 ? [{ tableName, rows, attempts: dryRun ? 0 : done.attempts }] : [];
    });

  const results: BackfillDayResult[] = [];
  for (const commit of inCommits(grouped, daysPerCommit)) {
    const first = commit[0];
    const last = commit.at(-1);
    if (first === undefined || last === undefined) continue;
    const scope = scopeOf(first.day, last.day);
    const labels = commit.map((group) => label(group.day));
    const alone = commit.length === 1;
    const failed = (error: unknown) =>
      dayFailure(name, newest.tableName, labels, results, grouped.length, key !== undefined, error);
    const unread = (tableName: string, error: unknown) =>
      readFailure(name, newest.tableName, tableName, labels, results, grouped.length, options.dryRun === true, error);
    const encoded = commit.flatMap((group) => group.rows.map((row) => encodeRow(table, row)));
    let records = encoded;
    if (scope.order !== undefined) {
      const beaten = new Set<number>();
      for (const version of older) {
        let probe: DayClear | undefined;
        try {
          probe = await clearOlder(writer, entry.namespace, version, scope, encoded, true);
        } catch (error) {
          throw unread(version.tableName, error);
        }
        for (const index of probe?.outranked ?? []) beaten.add(index);
      }
      records = encoded.filter((_, index) => !beaten.has(index));
    }
    if (options.dryRun === true) {
      const counted = await sweep(scope, records, true, unread);
      const uncounted = alone ? undefined : counted.find(({ done }) => done.days === undefined);
      if (uncounted !== undefined) {
        throw unreported(name, `counted ${spanOf(labels)} of ${uncounted.tableName}`);
      }
      for (const group of commit) {
        const olderVersions = olderOn(counted, label(group.day), alone, true);
        results.push({
          day: label(group.day),
          rows: group.rows.length,
          replacedRows: 0,
          supersededRows: 0,
          attempts: 0,
          olderRows: olderVersions.reduce((sum, version) => sum + version.rows, 0),
          olderVersions,
        });
      }
      continue;
    }

    let written: BackfillWrite;
    try {
      written =
        records.length === 0
          ? { writtenRows: 0, replacedRows: 0, attempts: 0 }
          : await writer.backfillDay(entry.namespace, newest.tableName, scope, records);
    } catch (error) {
      throw failed(error);
    }
    const cleared = await sweep(scope, records, false, (tableName, error) =>
      clearFailure(name, newest.tableName, tableName, labels, results.length + commit.length, grouped.length, error),
    );
    if (!alone) {
      const landed = {
        done: results.length + commit.length,
        total: grouped.length,
        through: label(last.day),
        keyed: key !== undefined,
      };
      if (records.length > 0 && written.days === undefined) {
        throw unreported(name, `committed ${spanOf(labels)} to ${newest.tableName}`, landed);
      }
      const uncleared = cleared.find(({ done }) => done.days === undefined);
      if (uncleared !== undefined) {
        throw unreported(name, `cleared ${spanOf(labels)} from ${uncleared.tableName}`, landed);
      }
    }
    for (const group of commit) {
      const day = label(group.day);
      const whole = { day, replacedRows: written.replacedRows, writtenRows: written.writtenRows };
      const share = shareOf(written.days, day, alone, whole) ?? { day, replacedRows: 0, writtenRows: 0 };
      const olderVersions = olderOn(cleared, day, alone, false);
      results.push({
        day,
        rows: share.writtenRows,
        replacedRows: share.replacedRows,
        supersededRows: group.rows.length - share.writtenRows,
        attempts: written.attempts,
        olderRows: olderVersions.reduce((sum, version) => sum + version.rows, 0),
        olderVersions,
      });
    }
  }
  return report(results, options.dryRun === true);
}

/**
 * The older versions a day's written keys are cleared from, oldest first: every one but the newest's own table,
 * each once, that holds every key column. A version lacking one reads it as `NULL`, so it holds no copy of a key.
 */
function olderVersions(versions: readonly TableVersion[], newest: string, key: readonly string[]): TableVersion[] {
  const seen = new Set<string>([newest]);
  return versions.filter((version) => {
    if (seen.has(version.tableName)) return false;
    seen.add(version.tableName);
    return key.every((column) => version.fields.some((field) => field.name === column));
  });
}

/** One older version's day cleared, or counted on a dry run. A version whose table the sink never made holds none. */
async function clearOlder(
  writer: TableWriter,
  namespace: string,
  version: TableVersion,
  scope: BackfillScope,
  records: readonly Readonly<Record<string, unknown>>[],
  dryRun: boolean,
): Promise<DayClear | undefined> {
  if (records.length === 0) return undefined;
  try {
    return await writer.clearDay(namespace, version.tableName, scope, records, dryRun ? { dryRun } : undefined);
  } catch (error) {
    if (error instanceof BasinError && error.kind === "not_found") return undefined;
    throw error;
  }
}

/** A commit's days as a failure names them: the one day, or the first through the last. */
function spanOf(days: readonly string[]): string {
  return days.length === 1 ? `${days[0]}` : `${days[0]} through ${days.at(-1)}`;
}

/**
 * A commit of several days whose writer answered only totals, so no day's share is known. A commit is refused after
 * its older versions are cleared, so what landed holds one copy. A dry run gives no `landed`.
 */
function unreported(
  name: string,
  did: string,
  landed?: { readonly done: number; readonly total: number; readonly through: string; readonly keyed: boolean },
): BasinError {
  const left =
    landed === undefined
      ? "A dry run commits nothing, so nothing landed."
      : `${landed.done} of ${landed.total} days were committed, through ${landed.through}. ${landed.keyed ? "A rerun replaces what landed, so it leaves one copy." : "This table appends, so a rerun writes the committed days again: rerun only the days that did not land."}`;
  return new BasinError(
    "refused",
    `backfill ${name}: the writer ${did} but did not report each day's counts, so the result cannot say what ${landed === undefined ? "each day holds" : "landed"}. A TableWriter must return days for a commit of several days, or pass daysPerCommit: 1. ${left}`,
    { retryable: false },
  );
}

/** A clear of an older version that failed after its days landed in the newest, restated with what it left. */
function clearFailure(
  name: string,
  version: string,
  olderTable: string,
  days: readonly string[],
  done: number,
  total: number,
  error: unknown,
): BasinError {
  const retryable = error instanceof BasinError && TRANSIENT.has(error.kind);
  const message =
    `backfill ${name}: clearing ${spanOf(days)} from ${olderTable} failed, ${retryable ? "retryable" : "final"}. ${done} of ${total} days were committed to ${version}, through ${days.at(-1)}, and ${olderTable} still holds older copies of ${days.length === 1 ? "that day's" : "those days'"} keys, so a plain read counts them twice until a rerun succeeds. A rerun replaces what landed, so it leaves one copy. ${error instanceof Error ? error.message : ""}`.trim();
  return restated(error, message, retryable);
}

/**
 * A read of an older version's days that failed: a dry run's count, or the latest-wins ranking before a commit.
 * Nothing of those days was written, so it says what earlier days committed, and a dry run commits none.
 */
function readFailure(
  name: string,
  version: string,
  olderTable: string,
  days: readonly string[],
  done: readonly BackfillDayResult[],
  total: number,
  dryRun: boolean,
  error: unknown,
): BasinError {
  const retryable = error instanceof BasinError && TRANSIENT.has(error.kind);
  const committed = dryRun
    ? "A dry run commits nothing, so nothing landed."
    : `${done.length === 0 ? "No day was committed." : `${done.length} of ${total} days were committed to ${version}, through ${done.at(-1)?.day}.`} A rerun replaces what landed, so it leaves one copy.`;
  const message =
    `backfill ${name}: reading ${spanOf(days)} of ${olderTable} failed, ${retryable ? "retryable" : "final"}${dryRun ? "" : `, before ${days.length === 1 ? "that day's" : "those days'"} commit`}. ${committed} ${error instanceof Error ? error.message : ""}`.trim();
  return restated(error, message, retryable);
}

/** A failure restated with a message of its own, keeping what Basin said of it. */
function restated(error: unknown, message: string, retryable: boolean): BasinError {
  if (error instanceof BasinError) {
    return new BasinError(error.kind, message, {
      retryable,
      cause: error,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.code === undefined ? {} : { code: error.code }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
      ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
      mayHaveLanded: error.mayHaveLanded,
    });
  }
  return new BasinError("refused", message, { retryable: false, cause: error });
}

/** A commit that failed, restated with what the days before it left and whether a rerun can succeed. */
function dayFailure(
  name: string,
  version: string,
  days: readonly string[],
  done: readonly BackfillDayResult[],
  total: number,
  keyed: boolean,
  error: unknown,
): BasinError {
  const uncertain = error instanceof BasinError && error.mayHaveLanded;
  const committed =
    done.length === 0
      ? `No ${uncertain ? "earlier " : ""}day was committed.`
      : `${done.length} of ${total} days were committed, through ${done.at(-1)?.day}.`;
  const rerun = keyed
    ? "A rerun replaces what landed, so it leaves one copy."
    : uncertain
      ? `This table appends, so a rerun writes the committed days again: read ${spanOf(days)} to see whether it landed before you rerun it.`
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
    `backfill ${name}: the commit for ${spanOf(days)} failed, ${retryable ? "retryable" : "final"}${uncertain ? ", and may have landed" : ""}. ${committed} ${rerun} ${error instanceof Error ? error.message : ""}`.trim();
  return restated(error, message, retryable);
}
