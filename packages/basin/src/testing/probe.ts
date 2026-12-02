// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * Response and error bodies exactly as a live probe of Basin received them, with the account, bucket
 * and resource ids replaced by stand-ins. Tests answer from these so the parsers are held to what Basin
 * really sends, not to what its docs say.
 */

export const ACCOUNT = "0123456789abcdef0123456789abcdef";
export const BUCKET = "analytics-bucket";

/** A successful query: exactly four keys in `result`, object descriptors, a microsecond timestamp. */
export const querySuccess = {
  result: {
    request_id: "dqe-prod-01M8T376GRCDK89KF0E1WCWQGJ",
    schema: [
      { name: "id", descriptor: { type: { name: "string" }, nullable: false } },
      {
        name: "ts",
        descriptor: { type: { name: "timestamp", time_unit: "microsecond", time_zone: null }, nullable: false },
      },
    ],
    rows: [{ id: "A-0000", ts: "2026-12-02T00:36:19.000000Z" }],
    metrics: { r2_requests_count: 6, files_scanned: 6, bytes_scanned: 14243, cache_hits: 5 },
  },
  success: true,
  errors: [],
  messages: [],
} as const;

/** `EXPLAIN FORMAT JSON`: one `plan` column whose descriptor is the bare string `Utf8`, and zero metrics. */
export const explainSuccess = {
  result: {
    request_id: "dqe-prod-01M8T376GRCDK89KF0E1WCWQGJ",
    schema: [{ name: "plan", descriptor: "Utf8" }],
    rows: [
      {
        plan: '{\n  "name": "DataSourceExec",\n  "output_partitions": 1,\n  "rows_estimate": 300,\n  "size_approx": "5.4KB",\n  "table": "probe.events",\n  "files": 1,\n  "bytes": 5422,\n  "projection": [\n    "id",\n    "n"\n  ],\n  "limit": 10,\n  "predicate": "batch@6 = A"\n}',
      },
    ],
    metrics: { r2_requests_count: 0, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
  },
  success: true,
  errors: [],
  messages: [],
} as const;

/** An empty result keeps its schema. */
export const emptySuccess = {
  result: {
    request_id: "dqe-prod-01M8T4751G0P45MGM0ARZRZMZG",
    schema: [{ name: "batch", descriptor: { type: { name: "string" }, nullable: true } }],
    rows: [],
    metrics: { r2_requests_count: 2, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
  },
  success: true,
  errors: [],
  messages: [],
} as const;

function sqlFailure(code: number, message: string) {
  return { result: null, success: false, errors: [{ code, message }], messages: [`[${code}] ${message}`] } as const;
}

/** Every SQL failure the probe recorded, with the HTTP status it came with. */
export const sqlFailures = {
  parser: {
    status: 400,
    body: sqlFailure(
      40004,
      "invalid query: sql parser error: Expected: an SQL statement, found: SELEC at Line: 1, Column: 1",
    ),
  },
  namedWindow: {
    status: 400,
    body: sqlFailure(40003, "invalid SQL: unsupported feature: WINDOW clause is not supported"),
  },
  unknownColumn: {
    status: 400,
    body: sqlFailure(40004, "invalid query: No field named nosuch. Valid fields are probe.events.id."),
  },
  noTable: { status: 400, body: sqlFailure(40003, "invalid SQL: query must reference at least one table") },
  tableMissing: { status: 404, body: sqlFailure(40010, 'iceberg table not found "probe.events"') },
  namespaceMissing: { status: 404, body: sqlFailure(40014, 'iceberg namespace not found "default"') },
  placeholder: {
    status: 400,
    body: sqlFailure(40004, "invalid query: Placeholder '$1' was not provided a value for execution."),
  },
  existsHaving: {
    status: 400,
    body: sqlFailure(
      40004,
      "invalid query: Physical plan does not support logical expression Exists(Exists { subquery: <subquery>, negated: false })",
    ),
  },
  multipleSpecs: {
    status: 400,
    body: sqlFailure(
      40004,
      "invalid query: Query spans multiple partition specifications. Table current partition spec ID is 1, and a manifest references partition spec ID 0. All manifests in the table must use the same partition specification.",
    ),
  },
  /** From Cloudflare's docs. The probe never saw an 80001, so its status and message are stand-ins. */
  edge: { status: 502, body: sqlFailure(80001, "edge failure") },
} as const;

/** A stream as `POST /pipelines/v1/streams` returned it. */
export const streamCreated = (id: string, name: string, fields: readonly unknown[]) => ({
  success: true,
  errors: [],
  messages: [],
  result: {
    id,
    name,
    version: 1,
    created_at: "2026-12-02T00:35:47.196Z",
    modified_at: "2026-12-02T00:35:47.196Z",
    format: { type: "json" },
    schema: { fields },
    endpoint: `https://${id}.ingest.cloudflare.com`,
    http: { enabled: true, authentication: true, cors: {} },
    worker_binding: { enabled: true },
  },
});

/** A sink as `POST /pipelines/v1/sinks` returned it. */
export const sinkCreated = (id: string, name: string, namespace: string, table: string) => ({
  success: true,
  errors: [],
  messages: [],
  result: {
    id,
    name,
    version: 1,
    created_at: "2026-12-02T00:35:10.415Z",
    modified_at: "2026-12-02T00:35:10.415Z",
    type: "basin_catalog",
    format: { type: "parquet", compression: "zstd" },
    schema: { fields: [] },
    config: {
      bucket: BUCKET,
      namespace,
      table_name: table,
      partitioning: null,
      rolling_policy: { file_size_bytes: 104857600, interval_seconds: 60 },
    },
  },
});

/** A pipeline as `POST /pipelines/v1/pipelines` returned it. */
export const pipelineCreated = (id: string, name: string, sql: string) => ({
  success: true,
  errors: [],
  messages: [],
  result: {
    id,
    name,
    created_at: "2026-12-02T00:35:55.697Z",
    modified_at: "2026-12-02T00:35:55.697Z",
    sql,
    status: "running",
  },
});

/** A list of Pipelines resources, one page. */
export const listed = (result: readonly unknown[]) => ({
  success: true,
  errors: [],
  messages: [],
  result,
  result_info: { count: result.length, page: 1, per_page: 25, total_count: result.length },
});

/** `DELETE` of a stream, sink or pipeline. */
export const deleted = { success: true, errors: [], messages: [], result: {} } as const;

/** The 422s a sink's config is refused with. */
export const sinkFailures = {
  partitionSpec: {
    status: 422,
    body: {
      success: false,
      errors: [
        {
          code: 1012,
          message:
            "in `config`: unknown field `partition_spec`, expected one of `public_id`, `account_id`, `bucket`, `token`, `namespace`, `table_name`, `rolling_policy`, `version`, `partitioning`",
        },
      ],
      messages: [{ message: "Sink Definition was invalid" }],
      result: null,
    },
  },
  privatePreview: {
    status: 422,
    body: {
      success: false,
      errors: [{ code: 1012, message: "custom partitioning is in Private Preview" }],
      messages: [{ message: "Sink Definition was invalid" }],
      result: null,
    },
  },
  existingTable: {
    status: 422,
    body: {
      success: false,
      errors: [{ code: 1012, message: "writing to existing Catalog tables is not yet supported" }],
      messages: [{ message: "Sink Definition was invalid" }],
      result: null,
    },
  },
} as const;

/** `GET /r2-catalog/{bucket}`. */
export const catalogGet = {
  result: {
    id: "97637f10-edcb-11f1-8000-77baecc87d3a",
    name: `${ACCOUNT}_${BUCKET}`,
    bucket: BUCKET,
    status: "active",
    jurisdiction: "default",
    catalog_uri: `https://catalog.cloudflarestorage.com/${ACCOUNT}/${BUCKET}`,
    maintenance_config: {
      interval: "1h",
      compaction: { state: "disabled", target_size_mb: "128" },
      snapshot_expiration: { state: "disabled", min_snapshots_to_keep: 100, max_snapshot_age: "7d" },
    },
    credential_status: "present",
  },
  result_info: null,
  success: true,
  errors: [],
  messages: [],
} as const;

/** A table's maintenance config with nothing set on the table itself. */
export const tableMaintenanceUnset = {
  result: { maintenance_config: { interval: "1h" } },
  result_info: null,
  success: true,
  errors: [],
  messages: [],
} as const;

/** A table's maintenance config with compaction and snapshot expiration set. */
export const tableMaintenanceSet = {
  result: {
    maintenance_config: {
      interval: "1h",
      compaction: {
        state: "enabled",
        target_size_mb: "64",
        next_eligible_at: "2026-12-02T01:44:53.333824Z",
        next_eligible_reason: "scheduled",
      },
      snapshot_expiration: {
        state: "enabled",
        min_snapshots_to_keep: 1,
        max_snapshot_age: "1m",
        next_eligible_at: "2026-12-02T01:44:53.333824Z",
        next_eligible_reason: "scheduled",
      },
    },
  },
  result_info: null,
  success: true,
  errors: [],
  messages: [],
} as const;

/** Table snapshot expiration refused while the catalog's is off. */
export const tableExpiryRefused = {
  status: 400,
  body: {
    result: null,
    result_info: null,
    success: false,
    errors: [
      {
        code: 40013,
        message: "Cannot enable table snapshot expiration - catalog-level snapshot expiration must be enabled first",
      },
    ],
    messages: [],
  },
} as const;

/** `GET /v1/config` on the Iceberg REST catalog. */
export const icebergConfig = {
  overrides: { prefix: "97637f10-edcb-11f1-8000-77baecc87d3a" },
  defaults: {},
  endpoints: ["GET /v1/config", "GET /v1/{prefix}/namespaces"],
} as const;

/** HTTP ingest's answer. `committed` means the stream took the rows, not that SQL can see them yet. */
export const ingestCommitted = (committed: number) => ({ success: true, result: { committed } });

const ingestSchema = {
  "schema-id": 0,
  type: "struct",
  fields: [
    { id: 1, name: "__ingest_ts", required: true, type: "timestamp" },
    { id: 2, name: "id", required: true, type: "string" },
    { id: 3, name: "batch", required: false, type: "string" },
  ],
};

/** `loadTable` on a sink-created table: one spec, `day(__ingest_ts)`. Storage credentials ride along. */
export const loadTableSinkCreated = {
  "metadata-location": "s3://analytics-bucket/__r2_data_catalog/probe/events/metadata/00001.metadata.json",
  metadata: {
    "format-version": 2,
    "table-uuid": "01a2342e-c95e-7081-9296-eb3b974cf130",
    "default-spec-id": 0,
    "partition-specs": [
      { "spec-id": 0, fields: [{ "source-id": 1, "field-id": 1000, name: "__ingest_ts_day", transform: "day" }] },
    ],
    schemas: [ingestSchema],
  },
  config: {},
  "storage-credentials": [{ prefix: "s3://analytics-bucket/", config: { "s3.access-key-id": "stand-in" } }],
} as const;

/** `loadTable` after a spec change through the REST catalog: two specs, which Basin SQL then refuses. */
export const loadTableTwoSpecs = {
  ...loadTableSinkCreated,
  metadata: {
    ...loadTableSinkCreated.metadata,
    "default-spec-id": 1,
    "partition-specs": [
      { "spec-id": 0, fields: [{ "source-id": 1, "field-id": 1000, name: "__ingest_ts_day", transform: "day" }] },
      {
        "spec-id": 1,
        fields: [
          { "source-id": 1, "field-id": 1000, name: "__ingest_ts_day", transform: "day" },
          { "source-id": 3, "field-id": 1001, name: "batch", transform: "identity" },
        ],
      },
    ],
  },
} as const;

/**
 * The storage half of a live `loadTable`: S3 credentials for R2, path-style, and no session token. The
 * key id is the token's id, so they carry the token's own R2 permissions.
 */
export const vendedConfig = {
  region: "auto",
  "s3.region": "auto",
  "client.region": "auto",
  "s3.endpoint": `https://${ACCOUNT}.r2.cloudflarestorage.com/`,
  "s3.path-style-access": "true",
  "s3.access-key-id": "0123456789abcdef0123456789abcdef",
  "s3.secret-access-key": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  "s3.remote-signing-enabled": "false",
} as const;

/** A commit whose `assert-ref-snapshot-id` no longer holds: 409, `CatalogCommitConflicts`. */
export const commitConflict = {
  error: {
    message: "CatalogCommitConflicts => Requirement failed: Branch or tag `main` not found",
    type: "CatalogCommitConflicts",
    code: 409,
    stack: ["01a237b9-a4c9-7eb2-8a32-e1bc99595d5c"],
  },
} as const;
