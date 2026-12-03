// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createBasin } from "@pithy-sh/basin/src/basin";
import type { RowDeleter } from "@pithy-sh/basin/src/delete/deletes";
import { BasinError, type BasinErrorKind } from "@pithy-sh/basin/src/error";
import type { RowFilter } from "@pithy-sh/basin/src/iceberg/filter";
import type { TableWriter } from "@pithy-sh/basin/src/materialize/materialize";
import type { StreamField } from "@pithy-sh/basin/src/pipelines/client";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import { createSqlClient } from "@pithy-sh/basin/src/sql/client";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { UpstreamError } from "@pithy-sh/core/src/error/pithyError";
import type { LakehouseDefinition } from "../define/lakehouse";
import type { LakehouseTarget } from "../ops/run";
import { type DevOrigin, fetchLocalVersions, LOCAL_ACCOUNT_ID, localLakehouseBucket } from "../runtime/devOrigin";

/** The route that syncs local tables from their specs. */
export const SYNC_PATH = "/sync";

/** The route that empties every local table and syncs each lakehouse again. */
export const RESET_PATH = "/reset";

/** The route one local bucket's window writes or row deletes go to. */
export function bucketPath(bucket: string, operation: "replace-window" | "delete-rows"): string {
  return `/buckets/${encodeURIComponent(bucket)}/${operation}`;
}

/**
 * What the local Basin reads of a table to sync it: no Zod object, so a process that loaded a definition can sync it
 * into a session that holds the DuckDB files open.
 */
export interface TableSpec {
  readonly name: string;
  readonly namespace: string;
  readonly tableName: string;
  readonly fields: readonly StreamField[];
  readonly derived: boolean;
  readonly timeColumn: string;
}

/** One lakehouse as a sync takes it: its name, and each table's spec. */
export interface LakehouseSpec {
  readonly name: string;
  readonly tables: readonly TableSpec[];
}

/** What one sync did to one lakehouse's local tables. */
export interface LocalSyncReport {
  readonly lakehouse: string;
  readonly bucket: string;
  readonly tables: readonly {
    readonly table: string;
    /** The newest version's physical table, `<table>__<hash>`. */
    readonly tableName: string;
    /** Whether this sync minted the version: a new table, or a changed Zod object. */
    readonly minted: boolean;
  }[];
}

/** A table's spec. */
export function tableSpec(table: Table): TableSpec {
  return {
    name: table.name,
    namespace: table.namespace,
    tableName: table.tableName,
    fields: table.fields,
    derived: table.derived,
    timeColumn: table.timeColumn,
  };
}

/** A lakehouse's spec. */
export function lakehouseSpec(definition: LakehouseDefinition): LakehouseSpec {
  return { name: definition.name, tables: definition.tables.map(tableSpec) };
}

/** A local Basin's failure, as the service sends it. */
interface WireFailure {
  readonly kind?: BasinErrorKind;
  readonly message?: string;
  readonly status?: number;
}

/** The project's local lakehouses, reached over the service's loopback origin. */
export interface LocalServiceClient {
  /** Bring each lakehouse's local tables in line with its definition. */
  sync(definitions: readonly LakehouseDefinition[]): Promise<LocalSyncReport[]>;
  /** Where a materialization or a delete on one lakehouse runs locally. */
  target(definition: LakehouseDefinition): Promise<LakehouseTarget>;
  /** Empty every local table, then sync each lakehouse again from what it last synced. */
  reset(): Promise<void>;
}

/**
 * A client for the local lakehouse service, `pithy dev`'s or one a command started for itself. Every definition comes
 * from the calling process, which loaded the project's configs fresh, and only rows, windows and specs cross the
 * wire, so a CLI run sees the definitions as they are on disk while the session holds the DuckDB files open. A
 * failure the local Basin reports arrives as the `BasinError` it threw; a service that does not answer is
 * `core/upstream_failed`.
 */
export function localServiceClient(dev: DevOrigin, fetch?: Fetch): LocalServiceClient {
  async function call<T>(path: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await (fetch ?? globalThis.fetch)(`${dev.origin}${path}`, {
        method: "POST",
        headers: { authorization: `Bearer ${dev.token}`, "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch (error) {
      throw new UpstreamError(
        {
          message: "The local lakehouse is not answering.",
          action: `Check that ${commandName("dev")} is running, or stop it and run this again.`,
          detail: `POST ${dev.origin}${path} failed: ${String(error)}`,
        },
        { cause: error },
      );
    }
    const text = await response.text();
    let parsed: { success?: unknown; result?: unknown; failure?: WireFailure } | undefined;
    try {
      parsed = JSON.parse(text) as typeof parsed;
    } catch {
      parsed = undefined;
    }
    if (response.ok && parsed?.success === true) return parsed.result as T;
    const failure = parsed?.failure;
    throw new BasinError(
      failure?.kind ?? "invalid_response",
      failure?.message ?? `The local lakehouse answered ${response.status}.`,
      { status: failure?.status ?? response.status },
    );
  }

  const writer = (bucket: string): TableWriter => ({
    replaceWindow: (namespace, table, scope, records) =>
      call(bucketPath(bucket, "replace-window"), { namespace, table, scope, records }),
  });
  const deleter = (bucket: string): RowDeleter => ({
    deleteRows: (namespace, table, filter: RowFilter) =>
      call(bucketPath(bucket, "delete-rows"), { namespace, table, filter }),
  });

  return {
    sync: (definitions) => call(SYNC_PATH, { lakehouses: definitions.map(lakehouseSpec) }),
    async target(definition) {
      const bucket = localLakehouseBucket(definition.name);
      const versions = await fetchLocalVersions(dev, bucket, fetch);
      const sql = createSqlClient({
        accountId: LOCAL_ACCOUNT_ID,
        bucket,
        token: dev.token,
        endpoint: dev.origin,
        ...(fetch === undefined ? {} : { fetch }),
      });
      return {
        basin: createBasin({
          tables: definition.tables,
          versions,
          sql,
          writer: writer(bucket),
          ingest: { token: dev.token, ...(fetch === undefined ? {} : { fetch }) },
        }),
        versions,
        deleter: deleter(bucket),
        sql,
      };
    },
    reset: async () => {
      await call(RESET_PATH, {});
    },
  };
}
