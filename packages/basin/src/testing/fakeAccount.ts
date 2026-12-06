// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type FakeFetch, fakeFetch, type RecordedRequest } from "./fakeFetch";
import {
  ACCOUNT,
  BUCKET,
  catalogGet,
  deleted,
  icebergConfig,
  listed,
  loadTableSinkCreated,
  pipelineCreated,
  sinkCreated,
  streamCreated,
} from "./probe";

const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}`;
const REST = `https://catalog.cloudflarestorage.com/${ACCOUNT}/${BUCKET}/v1`;

interface Resource {
  readonly id: string;
  readonly name: string;
  readonly body: unknown;
}

/**
 * An in-memory Basin account answering the Pipelines and Catalog APIs with the bodies the probe recorded. Its account
 * token verify reports every token active.
 */
export interface FakeAccount extends FakeFetch {
  readonly streams: Map<string, Resource>;
  readonly sinks: Map<string, Resource & { readonly namespace: string; readonly table: string }>;
  readonly pipelines: Map<string, Resource>;
  /** Tables that exist, as `namespace.table`. A sink's table appears only when {@link FakeAccount.land} says rows arrived. */
  readonly tables: Set<string>;
  /** Tables created through the Iceberg REST catalog, by `namespace.table`, with the metadata they load as. */
  readonly created: Map<string, Record<string, unknown>>;
  /** Namespaces created through the Iceberg REST catalog. */
  readonly namespaces: Set<string>;
  /** Per-table maintenance, as `namespace.table`. */
  readonly maintenance: Map<string, Record<string, unknown>>;
  /** Whether the catalog's own snapshot expiration is on. */
  catalogExpiry: boolean;
  /** The catalog's `credential_status`: `present` once a maintenance credential is stored, absent when undefined. */
  credentialStatus: string | undefined;
  /** The catalog's own `max_snapshot_age`. */
  catalogExpiryAge: string;
  /** The catalog's own `min_snapshots_to_keep`. */
  catalogExpiryKeep: number;
  /** Rows landed: every sink's table now exists. */
  land(): void;
  /** Requests that changed something. */
  writes(): RecordedRequest[];
  /** Every record sent to a stream's ingest endpoint, by stream id. */
  readonly ingested: Map<string, unknown[]>;
  /** Tables a marker row never lands in: their pipeline is silently failing. */
  readonly stalled: Set<string>;
  /** The creation time the next pipeline reports. */
  pipelineCreatedAt: string;
  /** The status every pipeline reports. */
  pipelineStatus: string;
}

export function fakeAccount(): FakeAccount {
  const fake = fakeFetch();
  let next = 0;
  const id = () => {
    next += 1;
    return `id${next.toString(16).padStart(30, "0")}`;
  };
  const account: FakeAccount = {
    ...fake,
    streams: new Map(),
    sinks: new Map(),
    pipelines: new Map(),
    tables: new Set(),
    created: new Map(),
    namespaces: new Set(),
    maintenance: new Map(),
    catalogExpiry: false,
    credentialStatus: catalogGet.result.credential_status,
    catalogExpiryAge: catalogGet.result.maintenance_config.snapshot_expiration.max_snapshot_age,
    catalogExpiryKeep: catalogGet.result.maintenance_config.snapshot_expiration.min_snapshots_to_keep,
    ingested: new Map(),
    stalled: new Set(),
    pipelineCreatedAt: "2026-12-02T00:35:55.697Z",
    pipelineStatus: "running",
    land() {
      for (const sink of account.sinks.values()) account.tables.add(`${sink.namespace}.${sink.table}`);
    },
    writes: () => fake.requests.filter((request) => request.method !== "GET"),
  };

  const listOf = (map: Map<string, Resource>) => ({
    json: listed([...map.values()].map((resource) => (resource.body as { result: unknown }).result)),
  });
  const tableKey = (url: string) => {
    const match = /namespaces\/([^/]+)\/tables\/([^/?]+)/.exec(url);
    return match === null ? "" : `${decodeURIComponent(match[1] as string)}.${decodeURIComponent(match[2] as string)}`;
  };

  fake.on(
    {
      method: "GET",
      url: `${API}/tokens/verify`,
      reply: { json: { success: true, errors: [], messages: [], result: { id: "token", status: "active" } } },
    },
    { method: "GET", url: /\/pipelines\/v1\/streams\?/, reply: () => listOf(account.streams) },
    { method: "GET", url: /\/pipelines\/v1\/sinks\?/, reply: () => listOf(account.sinks) },
    { method: "GET", url: /\/pipelines\/v1\/pipelines\?/, reply: () => listOf(account.pipelines) },
    {
      method: "POST",
      url: `${API}/pipelines/v1/streams`,
      reply: (request) => {
        const body = request.body as { name: string; schema?: { fields: unknown[] } };
        const streamId = id();
        const created = streamCreated(
          streamId,
          body.name,
          body.schema?.fields ?? [{ name: "value", type: "json", required: true }],
        );
        account.streams.set(streamId, { id: streamId, name: body.name, body: created });
        return { json: created };
      },
    },
    {
      method: "POST",
      url: `${API}/pipelines/v1/sinks`,
      reply: (request) => {
        const body = request.body as { name: string; config: { namespace: string; table_name: string } };
        const key = `${body.config.namespace}.${body.config.table_name}`;
        if (account.tables.has(key)) {
          return {
            status: 422,
            json: {
              success: false,
              errors: [{ code: 1012, message: "writing to existing Catalog tables is not yet supported" }],
              result: null,
            },
          };
        }
        const sinkId = id();
        const created = sinkCreated(sinkId, body.name, body.config.namespace, body.config.table_name);
        account.sinks.set(sinkId, {
          id: sinkId,
          name: body.name,
          body: created,
          namespace: body.config.namespace,
          table: body.config.table_name,
        });
        return { json: created };
      },
    },
    {
      method: "POST",
      url: `${API}/pipelines/v1/pipelines`,
      reply: (request) => {
        const body = request.body as { name: string; sql: string };
        const pipelineId = id();
        const made = pipelineCreated(pipelineId, body.name, body.sql);
        const created = {
          ...made,
          result: { ...made.result, created_at: account.pipelineCreatedAt, status: account.pipelineStatus },
        };
        account.pipelines.set(pipelineId, { id: pipelineId, name: body.name, body: created });
        return { json: created };
      },
    },
    ...(["streams", "sinks", "pipelines"] as const).map((kind) => ({
      method: "DELETE",
      url: new RegExp(`/pipelines/v1/${kind}/`),
      reply: (request: RecordedRequest) => {
        const map = account[kind] as Map<string, Resource>;
        const key = request.url.split("/").at(-1) as string;
        if (!map.delete(key))
          return {
            status: 404,
            json: { success: false, errors: [{ code: 1000, message: "not found" }], result: null },
          };
        return { json: deleted };
      },
    })),
    {
      method: "GET",
      url: `${API}/r2-catalog/${BUCKET}`,
      reply: () => ({
        json: {
          ...catalogGet,
          result: {
            ...catalogGet.result,
            credential_status: account.credentialStatus,
            maintenance_config: {
              ...catalogGet.result.maintenance_config,
              snapshot_expiration: {
                ...catalogGet.result.maintenance_config.snapshot_expiration,
                state: account.catalogExpiry ? "enabled" : "disabled",
                max_snapshot_age: account.catalogExpiryAge,
                min_snapshots_to_keep: account.catalogExpiryKeep,
              },
            },
          },
        },
      }),
    },
    {
      method: "POST",
      url: `${API}/r2-catalog/${BUCKET}/credential`,
      reply: () => {
        account.credentialStatus = "present";
        return { json: { result: null, success: true, errors: [], messages: [] } };
      },
    },
    {
      method: "POST",
      url: `${API}/r2-catalog/${BUCKET}/maintenance-configs`,
      reply: (request) => {
        const body = request.body as {
          snapshot_expiration?: { state?: string; max_snapshot_age?: string; min_snapshots_to_keep?: number };
        };
        const expiry = body.snapshot_expiration;
        if (expiry?.state !== undefined) account.catalogExpiry = expiry.state === "enabled";
        if (expiry?.max_snapshot_age !== undefined) account.catalogExpiryAge = expiry.max_snapshot_age;
        if (expiry?.min_snapshots_to_keep !== undefined) account.catalogExpiryKeep = expiry.min_snapshots_to_keep;
        return { json: { result: { interval: "1h", ...body }, success: true, errors: [], messages: [] } };
      },
    },
    { method: "GET", url: `${REST}/config?warehouse=${ACCOUNT}_${BUCKET}`, reply: { json: icebergConfig } },
    {
      method: "POST",
      url: new RegExp(`^${REST}/[^/]+/namespaces$`),
      reply: (request) => {
        const [namespace] = (request.body as { namespace: string[] }).namespace;
        if (account.namespaces.has(namespace as string))
          return { status: 409, json: { error: { message: "exists", type: "AlreadyExistsException", code: 409 } } };
        account.namespaces.add(namespace as string);
        return { json: { namespace: [namespace], properties: {} } };
      },
    },
    {
      method: "POST",
      url: new RegExp(`^${REST}/[^/]+/namespaces/([^/]+)/tables$`),
      reply: (request) => {
        const namespace = decodeURIComponent(/namespaces\/([^/]+)\/tables$/.exec(request.url)?.[1] ?? "");
        const body = request.body as { name: string; schema: unknown; "partition-spec": unknown };
        const key = `${namespace}.${body.name}`;
        if (account.tables.has(key))
          return { status: 409, json: { error: { message: "exists", type: "AlreadyExistsException", code: 409 } } };
        const metadata = {
          "table-uuid": `uuid-${key}`,
          "default-spec-id": 0,
          "partition-specs": [body["partition-spec"]],
          schemas: [body.schema],
        };
        account.tables.add(key);
        account.created.set(key, metadata);
        return { json: { "metadata-location": `s3://${BUCKET}/${key}/0.json`, metadata } };
      },
    },
    {
      method: "GET",
      url: new RegExp(`^${REST}/[^/]+/namespaces/[^/]+/tables/[^/]+$`),
      reply: (request) =>
        account.created.has(tableKey(request.url))
          ? { json: { "metadata-location": "s3://created", metadata: account.created.get(tableKey(request.url)) } }
          : account.tables.has(tableKey(request.url))
            ? { json: loadTableSinkCreated }
            : {
                status: 404,
                json: { error: { message: "Table does not exist", type: "NoSuchTableException", code: 404 } },
              },
    },
    {
      method: "GET",
      url: /\/r2-catalog\/[^/]+\/namespaces\/[^/]+\/tables\/[^/]+\/maintenance-configs$/,
      reply: (request) => ({
        json: {
          result: { maintenance_config: { interval: "1h", ...(account.maintenance.get(tableKey(request.url)) ?? {}) } },
          success: true,
          errors: [],
          messages: [],
        },
      }),
    },
    {
      method: "POST",
      url: /\/r2-catalog\/[^/]+\/namespaces\/[^/]+\/tables\/[^/]+\/maintenance-configs$/,
      reply: (request) => {
        const key = tableKey(request.url);
        const merged = { ...(account.maintenance.get(key) ?? {}), ...(request.body as Record<string, unknown>) };
        account.maintenance.set(key, merged);
        return { json: { result: { interval: "1h", ...merged }, success: true, errors: [], messages: [] } };
      },
    },
    {
      method: "POST",
      url: /^https:\/\/[^/]+\.ingest\.cloudflare\.com$/,
      reply: (request) => {
        const streamId = /^https:\/\/([^.]+)\./.exec(request.url)?.[1] as string;
        const records = request.body as unknown[];
        account.ingested.set(streamId, [...(account.ingested.get(streamId) ?? []), ...records]);
        return { json: { success: true, result: { committed: records.length } } };
      },
    },
    {
      method: "POST",
      url: `https://api.sql.cloudflarestorage.com/api/v1/accounts/${ACCOUNT}/basin-sql/query/${BUCKET}`,
      reply: (request) => {
        const query = (request.body as { query: string }).query;
        const match = /FROM "([^"]+)"\."([^"]+)" WHERE "__basin_marker" = '([^']+)'/.exec(query);
        if (match === null)
          return { status: 400, json: { success: false, errors: [{ code: 40004, message: "invalid query: fake" }] } };
        const [, namespace, table, marker] = match as unknown as [string, string, string, string];
        const key = `${namespace}.${table}`;
        const sent = [...account.ingested.values()]
          .flat()
          .some((record) => (record as { value?: { __basin_marker?: string } }).value?.__basin_marker === marker);
        const fed = [...account.sinks.values()].some((sink) => `${sink.namespace}.${sink.table}` === key);
        const landed = sent && fed && !account.stalled.has(key);
        if (landed) account.tables.add(key);
        if (!account.tables.has(key))
          return {
            status: 404,
            json: {
              success: false,
              result: null,
              errors: [{ code: 40010, message: `iceberg table not found "${key}"` }],
              messages: [],
            },
          };
        return {
          json: {
            result: {
              request_id: "fake",
              schema: [{ name: "n", descriptor: { type: { name: "int64" }, nullable: false } }],
              rows: [{ n: landed ? 1 : 0 }],
              metrics: { r2_requests_count: 0, files_scanned: 0, bytes_scanned: 0, cache_hits: 0 },
            },
            success: true,
            errors: [],
            messages: [],
          },
        };
      },
    },
  );
  return account;
}
