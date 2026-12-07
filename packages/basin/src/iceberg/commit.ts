// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { CatalogClient, TableUpdate } from "../catalog/client";
import { BasinError } from "../error";
import type { Fetch } from "../rest/http";
import type { IcebergTableMetadata } from "./metadata";
import { createR2Storage, type IcebergStorage } from "./storage";

/** How many times a commit is staged and sent before a table that keeps moving is given up on. */
export const DEFAULT_COMMIT_ATTEMPTS = 5;

/** The wait before the second attempt, doubled before each one after. */
export const DEFAULT_COMMIT_BACKOFF_MS = 250;

/** A table as a writer sees it: its metadata now, and where its files live. */
export interface LoadedTable {
  readonly metadata: IcebergTableMetadata;
  readonly storage: IcebergStorage;
}

/** A commit staged against one snapshot: what it asserts, what it changes, and the files it wrote. */
export interface StagedCommit {
  readonly requirements: readonly unknown[];
  readonly updates: readonly unknown[];
  readonly writtenFiles: readonly string[];
}

/** Where a writer loads a table and commits to it. */
export interface IcebergCatalog {
  load(namespace: string, table: string): Promise<LoadedTable>;
  /** Commit, or throw. A requirement that no longer holds is a {@link BasinError} with status 409. */
  commit(namespace: string, table: string, staged: StagedCommit): Promise<void>;
}

/** Basin Catalog as an {@link IcebergCatalog}: tables loaded through its REST endpoint, files on R2. */
export function basinIcebergCatalog(client: CatalogClient, fetch?: Fetch): IcebergCatalog {
  return {
    async load(namespace, table) {
      const loaded = await client.loadWritableTable(namespace, table);
      return {
        metadata: loaded.metadata,
        storage: createR2Storage({ config: loaded.storage, ...(fetch === undefined ? {} : { fetch }) }),
      };
    },
    async commit(namespace, table, staged) {
      await client.commitTable(namespace, table, {
        requirements: staged.requirements,
        updates: staged.updates as readonly TableUpdate[],
      });
    },
  };
}

/** Whether a commit was refused because the table moved after it was staged. */
export function isCommitConflict(error: unknown): boolean {
  return error instanceof BasinError && error.status === 409;
}

/** Whether a failure is one {@link commitWithRetry} tries again: a rate limit, or Basin failing on its side. */
export function isRetriedFailure(error: unknown): error is BasinError {
  return error instanceof BasinError && (error.kind === "rate_limited" || error.kind === "edge");
}

/**
 * Whether a commit's failure says nothing of whether it landed: the request got no answer, or Basin answered it with a
 * success whose body could not be read or validated.
 */
function noAnswer(error: unknown): error is BasinError {
  if (!(error instanceof BasinError)) return false;
  if (error.kind === "network") return true;
  return error.kind === "invalid_response" && error.status !== undefined && error.status >= 200 && error.status <= 299;
}

/** A failure restated to say a commit may have landed: no load of the table after it could look for its snapshot. */
function mayHaveLanded(error: BasinError, where: string): BasinError {
  return new BasinError(
    error.kind,
    `${where}: a commit may have landed, and no load of the table after it could say. ${error.message}`,
    {
      cause: error,
      mayHaveLanded: true,
      ...(error.status === undefined ? {} : { status: error.status }),
      ...(error.code === undefined ? {} : { code: error.code }),
      ...(error.requestId === undefined ? {} : { requestId: error.requestId }),
      ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
    },
  );
}

/** Whether a table holds the snapshot a staged commit adds: its manifest list is one of the files that commit wrote. */
function holds(table: LoadedTable, staged: StagedCommit): boolean {
  const written = new Set(staged.writtenFiles);
  return (table.metadata.snapshots ?? []).some(
    (snapshot) => snapshot["manifest-list"] !== undefined && written.has(snapshot["manifest-list"]),
  );
}

/** How {@link commitWithRetry} is called. */
export interface CommitOptions<R> {
  readonly catalog: IcebergCatalog;
  readonly namespace: string;
  readonly table: string;
  /**
   * Stage a commit against the table as it is now, or return `undefined` when there is nothing to
   * commit. Called again, against the fresh snapshot, after a refused commit.
   */
  stage(table: LoadedTable): Promise<{ readonly staged: StagedCommit; readonly result: R } | undefined>;
  /** Default {@link DEFAULT_COMMIT_ATTEMPTS}. */
  readonly attempts?: number;
  /** Default {@link DEFAULT_COMMIT_BACKOFF_MS}. */
  readonly backoffMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
}

/** What {@link commitWithRetry} committed. */
export interface Committed<R> {
  /** The staged result that landed, or `undefined` when there was nothing to commit. */
  readonly result: R | undefined;
  /** The attempts it took, the one that landed included. */
  readonly attempts: number;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Load a table, stage a commit against its current snapshot, and send it. The commit asserts that
 * snapshot, so one that a sink's own commit beat is refused with 409. Then the files the attempt wrote
 * are removed, the table is loaded again and the commit staged afresh against the new snapshot, after a
 * doubling wait. A rate limit is tried again the same way, waiting at least the `Retry-After` Basin sent,
 * and so is an `edge` failure, whether it came while loading and staging or from the commit itself.
 *
 * A commit answered with an `edge` failure may have landed, so its files are kept, and each load after it
 * looks for its snapshot in the table: when one is there, that commit's result is returned and nothing is
 * sent again. So a retry never applies a change twice, an append included. After the last attempt, when such
 * a commit is still unaccounted for, the table is loaded once more to look for it.
 *
 * A commit with no answer, or answered with a success whose body could not be read, may have landed too. It is
 * not sent again: its files are kept, and after the backoff wait the table is loaded to look for its snapshot.
 * When the snapshot is there, that commit's result is returned. When it is not, the failure is thrown as it is.
 *
 * After `attempts` it throws a `conflict` {@link BasinError} when the last was refused with 409, and
 * otherwise one of the last failure's kind, naming the attempts. Any other failure is thrown as it is, on
 * the attempt it came on, and the attempt's files are kept.
 *
 * Whenever a commit that may have landed is still unaccounted for and the load that would look for it fails,
 * the error thrown sets `mayHaveLanded` and says so: the table may hold that commit.
 */
export async function commitWithRetry<R>(options: CommitOptions<R>): Promise<Committed<R>> {
  const attempts = options.attempts ?? DEFAULT_COMMIT_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new BasinError("refused", `attempts must be a whole number of at least 1, not ${attempts}.`);
  }
  const sleep = options.sleep ?? wait;
  const backoff = options.backoffMs ?? DEFAULT_COMMIT_BACKOFF_MS;
  const where = `${options.namespace}.${options.table}`;
  const unanswered: { readonly staged: StagedCommit; readonly result: R; readonly attempt: number }[] = [];
  /** Load the table. A failure while a commit is unaccounted for, which no retry will look past, says it may have landed. */
  const load = async (): Promise<LoadedTable> => {
    try {
      return await options.catalog.load(options.namespace, options.table);
    } catch (error) {
      if (unanswered.length > 0 && error instanceof BasinError && !isRetriedFailure(error)) {
        throw mayHaveLanded(error, where);
      }
      throw error;
    }
  };
  let last: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const loaded = await load();
      const landed = unanswered.find((sent) => holds(loaded, sent.staged));
      if (landed !== undefined) return { result: landed.result, attempts: landed.attempt };
      const staged = await options.stage(loaded);
      if (staged === undefined) return { result: undefined, attempts: attempt };
      try {
        await options.catalog.commit(options.namespace, options.table, staged.staged);
        return { result: staged.result, attempts: attempt };
      } catch (error) {
        // A 409 and a 429 are refusals, so nothing of the attempt landed. An edge failure or no answer may have.
        if (isCommitConflict(error) || (error instanceof BasinError && error.kind === "rate_limited")) {
          await Promise.all(
            staged.staged.writtenFiles.map((file) => loaded.storage.deleter?.(file).catch(() => undefined)),
          );
        } else if (isRetriedFailure(error)) {
          unanswered.push({ staged: staged.staged, result: staged.result, attempt });
        } else if (noAnswer(error)) {
          unanswered.push({ staged: staged.staged, result: staged.result, attempt });
          await sleep(backoff * 2 ** (attempt - 1));
          let seen: LoadedTable;
          try {
            seen = await options.catalog.load(options.namespace, options.table);
          } catch {
            throw mayHaveLanded(error, where);
          }
          const found = unanswered.find((sent) => holds(seen, sent.staged));
          if (found !== undefined) return { result: found.result, attempts: found.attempt };
        }
        throw error;
      }
    } catch (error) {
      if (!isCommitConflict(error) && !isRetriedFailure(error)) throw error;
      last = error;
      if (attempt < attempts) {
        const asked = isRetriedFailure(error) ? (error.retryAfterMs ?? 0) : 0;
        await sleep(Math.max(backoff * 2 ** (attempt - 1), asked));
      }
    }
  }
  let unknown = false;
  if (unanswered.length > 0) {
    await sleep(backoff * 2 ** (attempts - 1));
    try {
      const loaded = await options.catalog.load(options.namespace, options.table);
      const landed = unanswered.find((sent) => holds(loaded, sent.staged));
      if (landed !== undefined) return { result: landed.result, attempts: landed.attempt };
    } catch {
      unknown = true;
    }
  }
  const note = unknown ? " A commit may have landed, and no load of the table after it could say." : "";
  if (isRetriedFailure(last) && !isCommitConflict(last)) {
    throw new BasinError(
      last.kind,
      `${where}: a commit failed on every one of ${attempts} attempts.${note} ${last.message}`,
      {
        cause: last,
        mayHaveLanded: unknown,
        ...(last.status === undefined ? {} : { status: last.status }),
        ...(last.code === undefined ? {} : { code: last.code }),
        ...(last.requestId === undefined ? {} : { requestId: last.requestId }),
        ...(last.retryAfterMs === undefined ? {} : { retryAfterMs: last.retryAfterMs }),
      },
    );
  }
  throw new BasinError(
    "conflict",
    `${where} moved under every one of ${attempts} commits. Its sink commits about once a minute; try again.${note}`,
    { status: 409, cause: last, mayHaveLanded: unknown },
  );
}
