// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Kysely } from "kysely";
import type { RowDeleter } from "../delete/deletes";
import { BasinError } from "../error";
import type { SnapshotReader } from "../health/health";
import type { TableWriter } from "../materialize/materialize";
import type { Table } from "../table/define";
import { EMPTY_MANIFEST, parseManifest, type VersionManifest } from "../versions/manifest";
import type { StreamBinding } from "../write/insert";
import { createLocalDb, type LocalDbOptions } from "./local";
import { emulatorHandler } from "./server";
import { type StateLocation, statePath } from "./state";
import { BasinStore } from "./store";
import { liveStreams, localVersions, requiredColumns, withEndpoints } from "./versions";

/** How {@link startBasinEmulator} is configured. */
export interface EmulatorOptions extends StateLocation {
  /** A fresh directory under the system's temporary directory, removed on close. Overrides the location. */
  readonly ephemeral?: boolean;
  /** The account id the SQL route answers for. Default `local`. */
  readonly accountId?: string;
  /** The bucket the SQL route answers for, and the name of its DuckDB file. Default `local`. */
  readonly bucket?: string;
  /** The bearer token every request must carry. Default: a random one, on {@link BasinEmulator.token}. */
  readonly token?: string;
  /** The loopback port. Default: one the system picks. */
  readonly port?: number;
  /** The clock each row's `__ingest_ts` is read from. */
  readonly now?: () => Date;
  /**
   * Whether a backfill into a live version with no table yet makes the table, as a sink that had already landed rows
   * would have. Default `false`: as on Basin, a live version's table appears with its first ingested rows, and a
   * backfill before then is a `not_found`.
   */
  readonly backfillMakesTables?: boolean;
}

/** Everything a SQL client needs to reach the emulator, as `createBasin({ sql })` takes it. Plain JSON. */
export interface EmulatorSqlOptions {
  readonly accountId: string;
  readonly bucket: string;
  readonly token: string;
  readonly endpoint: string;
}

/** A running local Basin. */
export interface BasinEmulator {
  /** `http://127.0.0.1:<port>`. */
  readonly origin: string;
  /** The directory holding its files. */
  readonly path: string;
  readonly accountId: string;
  readonly bucket: string;
  /** The bearer token the SQL and ingest routes take. Pass it as `ingest: { token }`. */
  readonly token: string;
  /** Pass as `createBasin({ sql })`. */
  readonly sql: EmulatorSqlOptions;
  /** The version manifest, every live stream ingesting here. */
  readonly versions: VersionManifest;
  /**
   * Bring the emulator in line with the tables, as `sync()` brings Basin, and return the manifest. A
   * schema change mints a version and the old one keeps its table. The manifest is kept beside the data.
   */
  sync(tables: readonly Table[]): Promise<VersionManifest>;
  /**
   * A stand-in for a Worker's stream binding to the newest version's stream. Each `send` writes the version that
   * stream feeds then: a stable stream's binding follows every schema-change sync, and a binding whose stream a sync
   * retires stays on the last version that stream fed, its own version's table for a `stream: "fixed"` binding.
   */
  stream(table: string): StreamBinding;
  /**
   * Deletes on the local tables, as `createCatalogDeleter` makes them on Basin: pass it to
   * `createDeletes({ deleter })`. Rows go at once, and there are no files to expire.
   */
  readonly deleter: RowDeleter;
  /**
   * Writes as `createCatalogWriter` writes on Basin: pass it to `createBasin({ writer })`. `materialize()`
   * replaces a window's rows here in one transaction, and `backfill()` writes each commit's days in one, storing
   * each row's `__ingest_ts` as its own time, then clears those days' written keys from each older version in one more.
   */
  readonly writer: TableWriter;
  /**
   * Each table's snapshots, as `createSnapshotReader` reads them on Basin: pass it to `createBasin({ snapshots })`.
   * Every landing of rows is an `append`, and every commit the writer or the deleter makes is logged beside it, a
   * backfill's marked as one.
   */
  readonly snapshots: SnapshotReader;
  /** A Kysely instance over the same tables, compiled by `kysely-duckdb`, with `kysely-basin`'s guards. */
  kysely<DB>(options?: LocalDbOptions): Kysely<DB>;
  /** Stop listening and close the files. An ephemeral directory is removed. */
  close(): Promise<void>;
}

/** R2's bucket names: 3 to 63 lowercase letters, digits and hyphens, starting and ending on one of the first two. */
const BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

function readManifest(file: string): VersionManifest {
  if (!existsSync(file)) return EMPTY_MANIFEST;
  return parseManifest(JSON.parse(readFileSync(file, "utf8")) as unknown);
}

function writeManifest(file: string, manifest: VersionManifest): void {
  const pending = `${file}.pending`;
  writeFileSync(pending, `${JSON.stringify(manifest, null, 2)}\n`);
  renameSync(pending, file);
}

/**
 * Start a local Basin on DuckDB: Basin SQL's query route and an ingest route on a loopback port, over
 * tables kept in `<projectRoot>/.wrangler/state/v3/basin/` by default.
 *
 * It runs in Node, never in a Worker: start it from a vitest `globalSetup` and point the client at it.
 *
 * ```ts
 * const emulator = await startBasinEmulator({ ephemeral: true });
 * const versions = await emulator.sync([pageViews]);
 * const basin = createBasin({ tables: [pageViews], versions, sql: emulator.sql, ingest: { token: emulator.token } });
 * ```
 */
export async function startBasinEmulator(options: EmulatorOptions = {}): Promise<BasinEmulator> {
  const accountId = options.accountId ?? "local";
  const bucket = options.bucket ?? "local";
  if (!BUCKET.test(bucket)) {
    throw new BasinError("refused", `"${bucket}" is not a bucket name: 3 to 63 lowercase letters, digits and hyphens.`);
  }
  const token = options.token ?? randomBytes(24).toString("hex");
  const now = options.now ?? (() => new Date());
  const path = options.ephemeral === true ? mkdtempSync(join(tmpdir(), "basin-")) : statePath(options);
  mkdirSync(path, { recursive: true });
  const manifestFile = join(path, `${bucket}.versions.json`);

  let manifest = readManifest(manifestFile);
  const store = await BasinStore.open(join(path, `${bucket}.duckdb`));
  let streams = liveStreams(manifest);
  const lastFed = new Map(streams);
  let nonNullable = requiredColumns(manifest);

  const server = createServer(
    emulatorHandler({
      accountId,
      bucket,
      token,
      store,
      now,
      streams: (id) => streams.get(id),
      nonNullableColumns: () => nonNullable,
    }),
  );
  try {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(options.port ?? 0, "127.0.0.1", () => resolve());
    });
  } catch (error) {
    store.close();
    throw new BasinError("refused", `The emulator could not listen on 127.0.0.1:${options.port ?? 0}.`, {
      cause: error,
    });
  }
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  let closed = false;

  const versionTable = (namespace: string, table: string) => {
    const version = Object.values(manifest.tables)
      .filter((entry) => entry.namespace === namespace)
      .flatMap((entry) => entry.versions)
      .find((candidate) => candidate.tableName === table);
    if (version === undefined) {
      throw new BasinError("not_found", `iceberg table not found "${namespace}.${table}"`, { status: 404 });
    }
    return { namespace, table, fields: version.fields, ...(version.stream === "stable" ? { stable: {} } : {}) };
  };

  return {
    origin,
    path,
    accountId,
    bucket,
    token,
    sql: { accountId, bucket, token, endpoint: origin },
    get versions() {
      return withEndpoints(manifest, origin);
    },
    async sync(tables) {
      manifest = await localVersions(tables, manifest, {
        bucket,
        origin,
        now,
        exists: (namespace, table) => store.hasTable(namespace, table),
      });
      for (const namespace of new Set(tables.map((table) => table.namespace))) await store.createNamespace(namespace);
      for (const table of tables.filter((candidate) => candidate.derived)) {
        const newest = manifest.tables[table.name]?.versions.at(-1);
        if (newest !== undefined)
          await store.createTable({ namespace: table.namespace, table: newest.tableName, fields: newest.fields });
      }
      writeManifest(manifestFile, manifest);
      streams = liveStreams(manifest);
      for (const [id, target] of streams) lastFed.set(id, target);
      nonNullable = requiredColumns(manifest);
      return withEndpoints(manifest, origin);
    },
    stream(table) {
      const newest = manifest.tables[table]?.versions.at(-1);
      if (newest === undefined || newest.streamId === null) {
        throw new BasinError("refused", `${table} has no live stream here. Pass it to sync() first.`);
      }
      const streamId = newest.streamId;
      return {
        async send(records) {
          const target = lastFed.get(streamId) as NonNullable<ReturnType<typeof lastFed.get>>;
          await store.append(
            {
              namespace: target.namespace,
              table: target.tableName,
              fields: target.fields,
              ...(target.stable === undefined ? {} : { stable: target.stable }),
            },
            records,
            now(),
          );
        },
      };
    },
    deleter: {
      async deleteRows(namespace, table, filter) {
        const deletedRows = await store.deleteRows(namespace, table, filter);
        if (deletedRows > 0)
          await store.recordSnapshot(namespace, table, now(), { operation: "delete", backfill: false });
        return { deletedRows, deletedFiles: 0, rewrittenFiles: 0, attempts: deletedRows > 0 ? 1 : 0 };
      },
    },
    writer: {
      async replaceWindow(namespace, table, scope, records) {
        const at = now();
        const { replaced, written } = await store.replaceWindow(versionTable(namespace, table), scope, records, at);
        if (replaced + written > 0)
          await store.recordSnapshot(namespace, table, at, { operation: "overwrite", backfill: false });
        return { replacedRows: replaced, writtenRows: written, attempts: replaced + written > 0 ? 1 : 0 };
      },
      async backfillDay(namespace, table, scope, records) {
        const target = versionTable(namespace, table);
        if (options.backfillMakesTables === true) await store.createTable(target);
        const { replaced, written, days } = await store.backfillDay(target, scope, records);
        if (replaced + written > 0) {
          const operation = replaced > 0 ? "overwrite" : "append";
          await store.recordSnapshot(namespace, table, now(), { operation, backfill: true });
        }
        return {
          replacedRows: replaced,
          writtenRows: written,
          attempts: replaced + written > 0 ? 1 : 0,
          ...(days === undefined
            ? {}
            : { days: days.map((day) => ({ day: day.day, replacedRows: day.replaced, writtenRows: day.written })) }),
        };
      },
      async clearDay(namespace, table, scope, records, clearOptions) {
        const dryRun = clearOptions?.dryRun === true;
        const { cleared, outranked, days } = await store.clearDay(versionTable(namespace, table), scope, records, {
          dryRun,
        });
        if (!dryRun && cleared > 0)
          await store.recordSnapshot(namespace, table, now(), { operation: "delete", backfill: true });
        return {
          clearedRows: cleared,
          outranked,
          attempts: !dryRun && cleared > 0 ? 1 : 0,
          ...(days === undefined ? {} : { days: days.map((day) => ({ day: day.day, clearedRows: day.cleared })) }),
        };
      },
    },
    snapshots: {
      snapshots: (namespace, table) => store.snapshots(namespace, table),
    },
    kysely(localOptions) {
      return createLocalDb(store, localOptions);
    },
    async close() {
      if (closed) return;
      closed = true;
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      store.close();
      if (options.ephemeral === true) rmSync(path, { recursive: true, force: true });
    },
  };
}
