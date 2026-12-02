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
 * doubling wait. After `attempts` refusals it throws a `conflict` {@link BasinError}.
 *
 * Any other failure is thrown as it is, and the attempt's files are kept: a commit with no answer may
 * have landed.
 */
export async function commitWithRetry<R>(options: CommitOptions<R>): Promise<Committed<R>> {
  const attempts = options.attempts ?? DEFAULT_COMMIT_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new BasinError("refused", `attempts must be a whole number of at least 1, not ${attempts}.`);
  }
  const sleep = options.sleep ?? wait;
  const backoff = options.backoffMs ?? DEFAULT_COMMIT_BACKOFF_MS;
  let last: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const loaded = await options.catalog.load(options.namespace, options.table);
    const staged = await options.stage(loaded);
    if (staged === undefined) return { result: undefined, attempts: attempt };
    try {
      await options.catalog.commit(options.namespace, options.table, staged.staged);
      return { result: staged.result, attempts: attempt };
    } catch (error) {
      if (!isCommitConflict(error)) throw error;
      last = error;
      await Promise.all(
        staged.staged.writtenFiles.map((file) => loaded.storage.deleter?.(file).catch(() => undefined)),
      );
      if (attempt < attempts) await sleep(backoff * 2 ** (attempt - 1));
    }
  }
  throw new BasinError(
    "conflict",
    `${options.namespace}.${options.table} moved under every one of ${attempts} commits. Its sink commits about once a minute; try again.`,
    { status: 409, cause: last },
  );
}
