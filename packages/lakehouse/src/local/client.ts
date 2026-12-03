// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { StreamField } from "@pithy-sh/basin/src/pipelines/client";
import type { Fetch } from "@pithy-sh/basin/src/rest/http";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { LakehouseDefinition } from "../define/lakehouse";
import type { LakehouseTarget } from "../ops/run";
import type { DevOrigin } from "../runtime/devOrigin";
import { localTarget } from "../runtime/localTarget";
import { callLocal } from "../runtime/localWriter";

/** The route that syncs local tables from their specs. */
export const SYNC_PATH = "/sync";

/** The route that empties every local table and syncs each lakehouse again. */
export const RESET_PATH = "/reset";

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
  /** How a new version's rows reach it: one stable stream for life, or a typed stream per version. */
  readonly stream?: "stable" | "fixed";
  /** A union table's discriminator column and each variant's required columns, which its pipeline guards. */
  readonly variants?: { readonly column: string; readonly required: Readonly<Record<string, readonly string[]>> };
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
    stream: table.stream,
    ...(table.discriminator === undefined
      ? {}
      : {
          variants: {
            column: table.discriminator.column,
            required: Object.fromEntries(
              table.discriminator.variants.map((variant) => [variant.value, [...variant.required]]),
            ),
          },
        }),
  };
}

/** A lakehouse's spec. */
export function lakehouseSpec(definition: LakehouseDefinition): LakehouseSpec {
  return { name: definition.name, tables: definition.tables.map(tableSpec) };
}

/** The project's local lakehouses, reached over the service's loopback origin. */
export interface LocalServiceClient {
  /** Bring each lakehouse's local tables in line with its definition. */
  sync(definitions: readonly LakehouseDefinition[]): Promise<LocalSyncReport[]>;
  /** Where a materialization, a backfill or a delete on one lakehouse runs locally. */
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
  return {
    sync: (definitions) => callLocal(dev, fetch, SYNC_PATH, { lakehouses: definitions.map(lakehouseSpec) }),
    target: (definition) => localTarget(dev, definition, fetch),
    reset: async () => {
      await callLocal(dev, fetch, RESET_PATH, {});
    },
  };
}
