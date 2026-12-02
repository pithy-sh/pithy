// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { urlResolver } from "icebird/src/fetch.js";
import { parseIcebergJson, stringifyIcebergJson } from "icebird/src/json.js";
import { icebergRead } from "icebird/src/read.js";
import { applyUpdates, checkRequirements } from "icebird/src/write/commit.js";
import { icebergStageAppend } from "icebird/src/write/stage.js";
import { CATALOG_ENDPOINT } from "../catalog/client";
import type { IcebergTableMetadata, StorageConfig } from "../iceberg/metadata";
import type { IcebergStorage } from "../iceberg/storage";
import type { Fetch } from "../rest/http";
import { ACCOUNT, BUCKET, commitConflict, icebergConfig, vendedConfig } from "./probe";

/** One column of a table {@link MemoryBasin.createTable} makes, after the `__ingest_ts` it always adds. */
export interface MemoryColumn {
  readonly name: string;
  readonly type: string | Record<string, unknown>;
  readonly required?: boolean;
}

/** One request the memory Basin answered. */
export interface MemoryRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly text: string | undefined;
}

/**
 * Basin Catalog's Iceberg REST endpoint and R2's S3 API, in memory, behind one injected `fetch`.
 *
 * Tables are real Iceberg: icebird writes the Parquet, manifests and manifest lists a sink would, and a
 * commit is held to its requirements and applied as Basin applies it, so a refused one answers 409.
 */
export interface MemoryBasin {
  readonly fetch: Fetch;
  readonly requests: MemoryRequest[];
  /** Every object, by `<bucket>/<key>`. */
  readonly objects: Map<string, Uint8Array>;
  /** What a table load vends. */
  readonly config: StorageConfig;
  /** Direct storage, as a sink writes, for setting up a table. */
  readonly storage: IcebergStorage;
  /** Commits the catalog applied, and those it refused. */
  readonly commits: { applied: number; refused: number };
  /**
   * Make a table partitioned `day(__ingest_ts)`, as a sink makes one, or `day(<partitionOn>)`, as `sync()`
   * makes a derived table.
   */
  createTable(
    namespace: string,
    table: string,
    columns: readonly MemoryColumn[],
    options?: { readonly partitionOn?: string },
  ): void;
  /** Commit rows as a sink does, one data file per ingest day. Returns the new snapshot's id. */
  append(
    namespace: string,
    table: string,
    rows: readonly Record<string, unknown>[],
    options?: { readonly snapshotId?: bigint },
  ): Promise<bigint>;
  /** Send a commit through the catalog, as the REST endpoint takes it. Answers whether it applied. */
  commit(
    namespace: string,
    table: string,
    staged: { readonly requirements: readonly unknown[]; readonly updates: readonly unknown[] },
  ): Promise<boolean>;
  metadata(namespace: string, table: string): IcebergTableMetadata;
  /** Every live row of a table's current snapshot, deletes applied. */
  rows(namespace: string, table: string): Promise<Record<string, unknown>[]>;
  /** Run before the catalog checks a commit's requirements: a sink's commit can land here first. */
  beforeCommit: ((namespace: string, table: string) => Promise<void>) | undefined;
}

const PREFIX = icebergConfig.overrides.prefix;
const REST = `${CATALOG_ENDPOINT}/${ACCOUNT}/${BUCKET}/v1`;
const R2 = vendedConfig["s3.endpoint"].replace(/\/$/, "");

function objectKey(path: string): string {
  const s3 = /^s3:\/\/(.+)$/.exec(path);
  if (s3 !== null) return s3[1] as string;
  if (path.startsWith(`${R2}/`)) return path.slice(R2.length + 1);
  throw new Error(`Not an object address: ${path}`);
}

/** A fresh memory Basin with one bucket. */
export function memoryBasin(): MemoryBasin {
  const objects = new Map<string, Uint8Array>();
  const tables = new Map<string, IcebergTableMetadata>();
  const requests: MemoryRequest[] = [];
  const commits = { applied: 0, refused: 0 };

  const storage: IcebergStorage = {
    reader(path) {
      const bytes = objects.get(objectKey(path));
      if (bytes === undefined) throw new Error(`No object at ${path}`);
      return {
        byteLength: bytes.byteLength,
        slice: (start, end) => bytes.slice(start, end).buffer as ArrayBuffer,
      };
    },
    writer(path) {
      const writer = urlResolver().writer?.(path);
      if (writer === undefined) throw new Error("icebird's resolver has no writer.");
      writer.finish = () => {
        objects.set(objectKey(path), writer.getBytes().slice());
      };
      return writer;
    },
    async deleter(path) {
      objects.delete(objectKey(path));
    },
  };

  const key = (namespace: string, table: string) => `${namespace}.${table}`;
  const metadataOf = (namespace: string, table: string) => {
    const found = tables.get(key(namespace, table));
    if (found === undefined) throw new Error(`No table ${namespace}.${table}`);
    return found;
  };

  function answer(status: number, body?: string, headers: Record<string, string> = {}): Response {
    return new Response(status === 204 || body === undefined ? null : body, { status, headers });
  }

  function tableAnswer(namespace: string, table: string): Response {
    const metadata = metadataOf(namespace, table);
    return answer(
      200,
      stringifyIcebergJson({
        "metadata-location": `${metadata.location}/metadata/${String(metadata["last-sequence-number"] ?? 0)}.metadata.json`,
        metadata,
        config: vendedConfig,
      }),
    );
  }

  async function commit(namespace: string, table: string, text: string): Promise<Response> {
    const body = parseIcebergJson(text) as {
      requirements: Parameters<typeof checkRequirements>[1];
      updates: Parameters<typeof applyUpdates>[1];
    };
    await basin.beforeCommit?.(namespace, table);
    const current = metadataOf(namespace, table);
    try {
      checkRequirements(current, body.requirements);
    } catch {
      commits.refused += 1;
      return answer(409, JSON.stringify(commitConflict));
    }
    tables.set(key(namespace, table), applyUpdates(current, body.updates));
    commits.applied += 1;
    return tableAnswer(namespace, table);
  }

  function object(method: string, url: string, headers: Record<string, string>, body: Uint8Array | undefined) {
    if (!headers.authorization?.startsWith("AWS4-HMAC-SHA256 ")) return answer(403);
    const at = objectKey(url);
    if (method === "PUT") {
      objects.set(at, body ?? new Uint8Array());
      return answer(200);
    }
    if (method === "DELETE") {
      objects.delete(at);
      return answer(204);
    }
    const bytes = objects.get(at);
    if (bytes === undefined) return answer(404, "<Error><Code>NoSuchKey</Code></Error>");
    if (method === "HEAD") return answer(200, undefined, { "content-length": String(bytes.byteLength) });
    const range = /^bytes=(\d+)-(\d+)$/.exec(headers.range ?? "");
    const slice = range === null ? bytes : bytes.slice(Number(range[1]), Number(range[2]) + 1);
    return new Response(slice, { status: range === null ? 200 : 206 });
  }

  const fetch: Fetch = async (url, init = {}) => {
    const method = init.method ?? "GET";
    const headers = Object.fromEntries(new Headers(init.headers).entries());
    const text = typeof init.body === "string" ? init.body : undefined;
    requests.push({ method, url, headers, text });
    if (url.startsWith(`${R2}/`)) {
      const body = init.body instanceof Uint8Array ? init.body : undefined;
      return object(method, url, headers, body);
    }
    if (url === `${REST}/config?warehouse=${ACCOUNT}_${BUCKET}`) return answer(200, JSON.stringify(icebergConfig));
    const match = new RegExp(`^${REST}/${PREFIX}/namespaces/([^/]+)/tables/([^/?]+)$`).exec(url);
    if (match === null) return answer(599, `no route for ${method} ${url}`);
    const namespace = decodeURIComponent(match[1] as string);
    const table = decodeURIComponent(match[2] as string);
    if (!tables.has(key(namespace, table))) {
      return answer(
        404,
        JSON.stringify({ error: { message: "Table does not exist", type: "NoSuchTableException", code: 404 } }),
      );
    }
    if (method === "GET") return tableAnswer(namespace, table);
    if (method === "POST" && text !== undefined) return commit(namespace, table, text);
    return answer(599, `no route for ${method} ${url}`);
  };

  const basin: MemoryBasin = {
    fetch,
    requests,
    objects,
    config: vendedConfig,
    storage,
    commits,
    beforeCommit: undefined,
    createTable(namespace, table, columns, options = {}) {
      const fields = [
        { id: 1, name: "__ingest_ts", required: true, type: "timestamp" },
        ...columns.map((column, at) => ({
          id: at + 2,
          name: column.name,
          required: column.required ?? false,
          type: column.type,
        })),
      ];
      const partitionOn = options.partitionOn ?? "__ingest_ts";
      const source = fields.find((field) => field.name === partitionOn);
      if (source === undefined) throw new Error(`No column ${partitionOn} to partition on`);
      tables.set(key(namespace, table), {
        "format-version": 2,
        "table-uuid": crypto.randomUUID(),
        location: `s3://${BUCKET}/__r2_data_catalog/${namespace}/${table}`,
        "last-sequence-number": 0,
        "last-updated-ms": Date.now(),
        "last-column-id": fields.length,
        "current-schema-id": 0,
        schemas: [{ type: "struct", "schema-id": 0, fields }],
        "default-spec-id": 0,
        "partition-specs": [
          {
            "spec-id": 0,
            fields: [{ "source-id": source.id, "field-id": 1000, name: `${partitionOn}_day`, transform: "day" }],
          },
        ],
        "last-partition-id": 1000,
        "default-sort-order-id": 0,
        "sort-orders": [{ "order-id": 0, fields: [] }],
        properties: {},
        snapshots: [],
        refs: {},
        "snapshot-log": [],
        "metadata-log": [],
      } as unknown as IcebergTableMetadata);
    },
    async append(namespace, table, rows, options = {}) {
      const metadata = metadataOf(namespace, table);
      const staged = await icebergStageAppend({
        tableUrl: metadata.location,
        metadata,
        records: rows.map((row) => ({ ...row })),
        resolver: storage,
      });
      const id = options.snapshotId ?? BigInt(staged.snapshot["snapshot-id"]);
      const updates = staged.updates.map((update) => {
        if (update.action === "add-snapshot") return { ...update, snapshot: { ...update.snapshot, "snapshot-id": id } };
        if (update.action === "set-snapshot-ref") return { ...update, "snapshot-id": id };
        return update;
      }) as typeof staged.updates;
      tables.set(key(namespace, table), applyUpdates(metadata, updates));
      return id;
    },
    async commit(namespace, table, staged) {
      const response = await commit(
        namespace,
        table,
        stringifyIcebergJson({ requirements: staged.requirements, updates: staged.updates }),
      );
      return response.ok;
    },
    metadata: metadataOf,
    async rows(namespace, table) {
      const metadata = metadataOf(namespace, table);
      if (metadata["current-snapshot-id"] === undefined || metadata["current-snapshot-id"] === null) return [];
      try {
        return await icebergRead({ tableUrl: metadata.location, metadata, resolver: storage });
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("No data manifest files")) return [];
        throw error;
      }
    },
  };
  return basin;
}
