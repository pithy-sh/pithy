// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { parseIcebergJson, stringifyIcebergJson } from "icebird/src/json.js";
import { z } from "zod";
import { BasinError } from "../error";
import { parseWritableTable, type WritableTable } from "../iceberg/metadata";
import type { IcebergTableSpec } from "../iceberg/schema";
import { IcebergSnapshot } from "../iceberg/snapshot";
import { CLOUDFLARE_API } from "../pipelines/client";
import { callCloudflare, callIceberg, type RestOptions } from "../rest/http";

/** Basin Catalog's Iceberg REST endpoint. */
export const CATALOG_ENDPOINT = "https://catalog.cloudflarestorage.com";

const State = z.enum(["enabled", "disabled"]);

/** Compaction, as the catalog API reports it. `target_size_mb` is a string. */
export const Compaction = z
  .looseObject({
    state: State.describe("Whether compaction runs."),
    target_size_mb: z.string().optional().describe("The size compaction aims each data file at, in MB, as a string."),
  })
  .describe("A compaction setting.");

/** Snapshot expiration, as the catalog API reports it. */
export const SnapshotExpiration = z
  .looseObject({
    state: State.describe("Whether snapshot expiration runs."),
    max_snapshot_age: z.string().optional().describe("Snapshots older than this are expired, such as 7d."),
    min_snapshots_to_keep: z.number().int().optional().describe("Snapshots always kept, however old."),
  })
  .describe("A snapshot expiration setting.");

/** A catalog's or a table's maintenance settings. A table with nothing set reports only `interval`. */
export const MaintenanceConfig = z
  .looseObject({
    interval: z.string().optional().describe("How often maintenance is considered."),
    compaction: Compaction.optional(),
    snapshot_expiration: SnapshotExpiration.optional(),
  })
  .describe("Basin Catalog maintenance settings.");
export type MaintenanceConfig = z.infer<typeof MaintenanceConfig>;

/** A catalog, as `GET /r2-catalog/{bucket}` reports it. */
export const Catalog = z
  .looseObject({
    id: z
      .string()
      .describe(
        "The catalog's id. The client reads the Iceberg REST prefix from the catalog's `/config`, never from this.",
      ),
    bucket: z.string().describe("The bucket the catalog lives on."),
    status: z.string().describe("active once the catalog is enabled."),
    maintenance_config: MaintenanceConfig.optional(),
    credential_status: z.string().optional().describe("present once a token is stored for maintenance."),
  })
  .describe("A Basin Catalog.");
export type Catalog = z.infer<typeof Catalog>;

/** One partition field of an Iceberg partition spec. */
const PartitionField = z.looseObject({
  "source-id": z.number().int(),
  transform: z.string(),
  name: z.string(),
});

/**
 * A snapshot as a plain `JSON.parse` decodes it. A snapshot id is a random 64-bit long, which arrives as an unsafe
 * number here, so its id is not held to `.int()`. A caller that needs the exact id loads with `loadWritableTable`.
 */
const LoadedSnapshot = IcebergSnapshot.extend({
  "snapshot-id": z.number().describe("The snapshot's id, inexact past 2^53."),
});

/** The parts of an Iceberg table's metadata this package reads. */
export const TableMetadata = z
  .looseObject({
    "table-uuid": z.string().describe("The table's id."),
    "default-spec-id": z.number().int().describe("The partition spec new data is written with."),
    "partition-specs": z
      .array(
        z.looseObject({
          "spec-id": z.number().int().describe("The spec's id."),
          fields: z.array(PartitionField).describe("The spec's partition fields."),
        }),
      )
      .describe("Every partition spec the table has had."),
    schemas: z
      .array(
        z.looseObject({
          "schema-id": z.number().int().describe("The schema's id."),
          fields: z.array(z.looseObject({ id: z.number().int(), name: z.string() })).describe("The schema's columns."),
        }),
      )
      .describe("Every schema the table has had."),
    snapshots: z.array(LoadedSnapshot).optional().describe("Every snapshot the table still has."),
  })
  .describe("An Iceberg table's metadata.");
export type TableMetadata = z.infer<typeof TableMetadata>;

const LoadTable = z.looseObject({ "metadata-location": z.string().optional(), metadata: TableMetadata });
const IcebergConfig = z.looseObject({ overrides: z.looseObject({ prefix: z.string().optional() }).optional() });
const Namespaces = z.looseObject({ namespaces: z.array(z.array(z.string())) });
const Tables = z.looseObject({
  identifiers: z.array(z.looseObject({ namespace: z.array(z.string()), name: z.string() })),
});

/** One update in an Iceberg table commit. */
export interface TableUpdate {
  readonly action: string;
  readonly [key: string]: unknown;
}

/** Iceberg commit actions that change a table's partition spec, which this package refuses on a sink's table. */
export const PARTITION_SPEC_ACTIONS: ReadonlySet<string> = new Set([
  "add-spec",
  "set-default-spec",
  "remove-partition-specs",
]);

/**
 * Whether a table's partitioning is still the one it was created with: a single spec, `day(<column>)`.
 * A sink creates `day(__ingest_ts)`, the default; `sync()` creates a derived table on its time column.
 *
 * A second spec means the table spans two partition specifications, and Basin SQL then refuses every
 * query on it: 40004 `Query spans multiple partition specifications`.
 */
export function partitioningProblem(metadata: TableMetadata, column = "__ingest_ts"): string | undefined {
  const specs = metadata["partition-specs"];
  if (specs.length !== 1) {
    return `has ${specs.length} partition specs. Basin SQL refuses a table whose manifests span more than one.`;
  }
  const source = metadata.schemas.flatMap((schema) => schema.fields).find((field) => field.name === column);
  const fields = specs[0]?.fields ?? [];
  const ok = fields.length === 1 && fields[0]?.transform === "day" && fields[0]["source-id"] === source?.id;
  if (ok) return undefined;
  return column === "__ingest_ts"
    ? "is not partitioned day(__ingest_ts), which every sink-created table is."
    : `is not partitioned day(${column}), which a derived table is.`;
}

/** How a {@link createCatalogClient} is configured. */
export interface CatalogClientOptions extends RestOptions {
  readonly accountId: string;
  readonly bucket: string;
  readonly apiEndpoint?: string;
  readonly catalogEndpoint?: string;
}

/** A Basin Catalog client: the catalog's settings, its maintenance, and its namespaces and tables. */
export interface CatalogClient {
  get(): Promise<Catalog>;
  enable(): Promise<void>;
  /** Turn the bucket's catalog off, as an R2 bucket must be before it is deleted. One already off counts as off. */
  disable(): Promise<void>;
  /** Store the token maintenance runs with. Compaction and snapshot expiration need one. */
  storeCredential(token: string): Promise<void>;
  setCatalogMaintenance(config: MaintenanceConfig): Promise<MaintenanceConfig>;
  getTableMaintenance(namespace: string, table: string): Promise<MaintenanceConfig>;
  setTableMaintenance(namespace: string, table: string, config: MaintenanceConfig): Promise<MaintenanceConfig>;
  listNamespaces(): Promise<string[]>;
  listTables(namespace: string): Promise<string[]>;
  loadTable(namespace: string, table: string): Promise<TableMetadata>;
  /**
   * Load a table to write it: its whole metadata, read so a 64-bit snapshot id stays exact, and the
   * storage credentials Basin Catalog vends with it.
   */
  loadWritableTable(namespace: string, table: string): Promise<WritableTable>;
  /** Create a namespace. One that already exists counts as created. */
  createNamespace(namespace: string): Promise<void>;
  /** Create a table through the Iceberg REST catalog, as `sync()` creates a derived table. */
  createTable(namespace: string, table: string, spec: IcebergTableSpec): Promise<TableMetadata>;
  /** Whether a table exists. A sink creates its table on the first rows, not when the sink is made. */
  tableExists(namespace: string, table: string): Promise<boolean>;
  /**
   * Commit updates to a table, encoded so a 64-bit snapshot id stays exact. Any update that changes its
   * partition spec is refused before sending. A requirement that no longer holds answers 409.
   */
  commitTable(
    namespace: string,
    table: string,
    commit: { readonly requirements: readonly unknown[]; readonly updates: readonly TableUpdate[] },
  ): Promise<void>;
  dropTable(namespace: string, table: string): Promise<void>;
  dropNamespace(namespace: string): Promise<void>;
}

/** A Basin Catalog client over plain `fetch`, every response validated. */
export function createCatalogClient(options: CatalogClientOptions): CatalogClient {
  const api = `${options.apiEndpoint ?? CLOUDFLARE_API}/accounts/${encodeURIComponent(options.accountId)}/r2-catalog/${encodeURIComponent(options.bucket)}`;
  const rest = `${options.catalogEndpoint ?? CATALOG_ENDPOINT}/${encodeURIComponent(options.accountId)}/${encodeURIComponent(options.bucket)}/v1`;
  const warehouse = `${options.accountId}_${options.bucket}`;
  let prefix: Promise<string> | undefined;

  const resolvePrefix = () => {
    if (prefix !== undefined) return prefix;
    const pending = callIceberg(
      options,
      { method: "GET", url: `${rest}/config?warehouse=${encodeURIComponent(warehouse)}` },
      IcebergConfig,
      "Catalog config",
    ).then((config) => {
      const found = config.overrides?.prefix;
      if (found === undefined) throw new BasinError("invalid_response", "Catalog config named no prefix.");
      return found;
    });
    // A failed GET is not kept, so the next call sends it again.
    prefix = pending;
    pending.catch(() => {
      if (prefix === pending) prefix = undefined;
    });
    return pending;
  };
  const tableUrl = async (namespace: string, table: string) =>
    `${rest}/${await resolvePrefix()}/namespaces/${encodeURIComponent(namespace)}/tables/${encodeURIComponent(table)}`;
  const maintenanceUrl = (namespace: string, table: string) =>
    `${api}/namespaces/${encodeURIComponent(namespace)}/tables/${encodeURIComponent(table)}/maintenance-configs`;

  return {
    get: () => callCloudflare(options, { method: "GET", url: api }, Catalog, "Get catalog"),
    enable: async () => {
      await callCloudflare(options, { method: "POST", url: `${api}/enable` }, z.unknown(), "Enable catalog");
    },
    disable: async () => {
      try {
        await callCloudflare(options, { method: "POST", url: `${api}/disable` }, z.unknown(), "Disable catalog");
      } catch (error) {
        if (!(error instanceof BasinError && error.kind === "not_found")) throw error;
      }
    },
    storeCredential: async (token) => {
      await callCloudflare(
        options,
        { method: "POST", url: `${api}/credential`, body: { token } },
        z.unknown(),
        "Store catalog credential",
      );
    },
    setCatalogMaintenance: (config) =>
      callCloudflare(
        options,
        { method: "POST", url: `${api}/maintenance-configs`, body: config },
        MaintenanceConfig,
        "Set catalog maintenance",
      ),
    getTableMaintenance: async (namespace, table) =>
      (
        await callCloudflare(
          options,
          { method: "GET", url: maintenanceUrl(namespace, table) },
          z.looseObject({ maintenance_config: MaintenanceConfig }),
          `Get maintenance for ${namespace}.${table}`,
        )
      ).maintenance_config,
    setTableMaintenance: (namespace, table, config) =>
      callCloudflare(
        options,
        { method: "POST", url: maintenanceUrl(namespace, table), body: config },
        MaintenanceConfig,
        `Set maintenance for ${namespace}.${table}`,
      ),
    listNamespaces: async () => {
      const found = await callIceberg(
        options,
        { method: "GET", url: `${rest}/${await resolvePrefix()}/namespaces` },
        Namespaces,
        "List namespaces",
      );
      return found.namespaces.map((parts) => parts.join("."));
    },
    listTables: async (namespace) => {
      const found = await callIceberg(
        options,
        { method: "GET", url: `${rest}/${await resolvePrefix()}/namespaces/${encodeURIComponent(namespace)}/tables` },
        Tables,
        `List tables in ${namespace}`,
      );
      return found.identifiers.map((identifier) => identifier.name);
    },
    loadTable: async (namespace, table) =>
      (
        await callIceberg(
          options,
          { method: "GET", url: await tableUrl(namespace, table) },
          LoadTable,
          `Load ${namespace}.${table}`,
        )
      ).metadata,
    loadWritableTable: async (namespace, table) => {
      const what = `Load ${namespace}.${table}`;
      const body = await callIceberg(
        options,
        { method: "GET", url: await tableUrl(namespace, table) },
        z.unknown(),
        what,
        parseIcebergJson,
      );
      return parseWritableTable(body, what);
    },
    createNamespace: async (namespace) => {
      try {
        await callIceberg(
          options,
          {
            method: "POST",
            url: `${rest}/${await resolvePrefix()}/namespaces`,
            body: { namespace: [namespace], properties: {} },
          },
          z.unknown(),
          `Create namespace ${namespace}`,
        );
      } catch (error) {
        if (!(error instanceof BasinError && error.status === 409)) throw error;
      }
    },
    createTable: async (namespace, table, spec) =>
      (
        await callIceberg(
          options,
          {
            method: "POST",
            url: `${rest}/${await resolvePrefix()}/namespaces/${encodeURIComponent(namespace)}/tables`,
            body: { name: table, ...spec, "stage-create": false },
          },
          LoadTable,
          `Create ${namespace}.${table}`,
        )
      ).metadata,
    tableExists: async (namespace, table) => {
      try {
        await callIceberg(
          options,
          { method: "GET", url: await tableUrl(namespace, table) },
          LoadTable,
          `Load ${namespace}.${table}`,
        );
        return true;
      } catch (error) {
        if (error instanceof BasinError && error.kind === "not_found") return false;
        throw error;
      }
    },
    commitTable: async (namespace, table, commit) => {
      const spec = commit.updates.find((update) => PARTITION_SPEC_ACTIONS.has(update.action));
      if (spec !== undefined) {
        throw new BasinError(
          "refused",
          `Refused ${spec.action} on ${namespace}.${table}. A sink-created table keeps day(__ingest_ts): changing its partition spec fails the pipeline, and Basin SQL then refuses the table with 40004.`,
        );
      }
      await callIceberg(
        options,
        { method: "POST", url: await tableUrl(namespace, table), encodedBody: stringifyIcebergJson(commit, 0) },
        z.unknown(),
        `Commit ${namespace}.${table}`,
        parseIcebergJson,
      );
    },
    dropTable: async (namespace, table) => {
      await callIceberg(
        options,
        { method: "DELETE", url: `${await tableUrl(namespace, table)}?purgeRequested=true` },
        z.unknown(),
        `Drop ${namespace}.${table}`,
      );
    },
    dropNamespace: async (namespace) => {
      await callIceberg(
        options,
        { method: "DELETE", url: `${rest}/${await resolvePrefix()}/namespaces/${encodeURIComponent(namespace)}` },
        z.unknown(),
        `Drop namespace ${namespace}`,
      );
    },
  };
}
