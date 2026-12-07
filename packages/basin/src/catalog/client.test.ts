// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { z } from "zod";
import { BasinError } from "../error";
import { derivedTableSpec } from "../iceberg/schema";
import { defineTable } from "../table/define";
import { fakeFetch } from "../testing/fakeFetch";
import {
  ACCOUNT,
  BUCKET,
  catalogGet,
  commitConflict,
  icebergConfig,
  loadTableSinkCreated,
  loadTableTwoSpecs,
  tableExpiryRefused,
  tableMaintenanceSet,
  tableMaintenanceUnset,
  vendedConfig,
} from "../testing/probe";
import { createCatalogClient, partitioningProblem, TableMetadata } from "./client";

const rollup = defineTable({
  name: "rollup",
  namespace: "app",
  schema: z
    .object({ page: z.string().describe("The path."), day: z.date().describe("The day.") })
    .describe("One page-day."),
  timeField: "day",
  derived: true,
});

/** A table load answering for the table `derivedTableSpec(rollup)` describes. */
const derivedLoad = (() => {
  const spec = derivedTableSpec(rollup);
  return {
    "metadata-location": "s3://b/m.json",
    metadata: {
      "table-uuid": "u",
      "default-spec-id": 0,
      "partition-specs": [spec["partition-spec"]],
      schemas: [spec.schema],
    },
  };
})();

const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/r2-catalog/${BUCKET}`;
const REST = `https://catalog.cloudflarestorage.com/${ACCOUNT}/${BUCKET}/v1`;
const PREFIX = icebergConfig.overrides.prefix;
const CONFIG = {
  method: "GET",
  url: `${REST}/config?warehouse=${ACCOUNT}_${BUCKET}`,
  reply: { json: icebergConfig },
} as const;

function client(fake: ReturnType<typeof fakeFetch>) {
  return createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "cat-token", fetch: fake.fetch });
}

describe("createCatalogClient", () => {
  it("reads the catalog and its maintenance settings", async () => {
    const fake = fakeFetch({ method: "GET", url: API, reply: { json: catalogGet } });
    const catalog = await client(fake).get();
    expect(catalog.status).toBe("active");
    expect(catalog.maintenance_config?.snapshot_expiration?.state).toBe("disabled");
  });

  it("reads a table's maintenance, set or unset", async () => {
    const fake = fakeFetch({
      method: "GET",
      url: `${API}/namespaces/app/tables/events__1/maintenance-configs`,
      reply: { json: tableMaintenanceSet },
    });
    const set = await client(fake).getTableMaintenance("app", "events__1");
    expect(set.compaction).toMatchObject({ state: "enabled", target_size_mb: "64" });
    fake.on({
      method: "GET",
      url: `${API}/namespaces/app/tables/events__1/maintenance-configs`,
      reply: { json: tableMaintenanceUnset },
    });
    expect(await client(fake).getTableMaintenance("app", "events__1")).toEqual({ interval: "1h" });
  });

  it("turns the catalog off, and counts one already off as off", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `${API}/disable`,
      reply: { json: { success: true, result: null, errors: [], messages: [] } },
    });
    await client(fake).disable();
    expect(fake.requests.map((request) => `${request.method} ${request.url}`)).toEqual([`POST ${API}/disable`]);
    fake.on({
      method: "POST",
      url: `${API}/disable`,
      reply: {
        status: 404,
        json: { success: false, result: null, errors: [{ code: 10006, message: "catalog not found" }], messages: [] },
      },
    });
    await expect(client(fake).disable()).resolves.toBeUndefined();
  });

  it("surfaces 40013 when table expiry needs the catalog's first", async () => {
    const fake = fakeFetch({
      method: "POST",
      url: `${API}/namespaces/app/tables/t/maintenance-configs`,
      reply: { status: tableExpiryRefused.status, json: tableExpiryRefused.body },
    });
    await expect(
      client(fake).setTableMaintenance("app", "t", {
        snapshot_expiration: { state: "enabled", max_snapshot_age: "7d", min_snapshots_to_keep: 5 },
      }),
    ).rejects.toMatchObject({ kind: "rejected", code: 40013 });
  });

  it("loads a table through the Iceberg REST prefix, and keeps no storage credential", async () => {
    const fake = fakeFetch(CONFIG, {
      method: "GET",
      url: `${REST}/${PREFIX}/namespaces/probe/tables/events`,
      reply: { json: loadTableSinkCreated },
    });
    const metadata = await client(fake).loadTable("probe", "events");
    expect(metadata["default-spec-id"]).toBe(0);
    expect(JSON.stringify(metadata)).not.toContain("access-key");
  });

  it("builds REST URLs from the prefix /config names, not from the catalog id", async () => {
    const fake = fakeFetch(
      { ...CONFIG, reply: { json: { ...icebergConfig, overrides: { prefix: "config-prefix" } } } },
      {
        method: "GET",
        url: `${REST}/config-prefix/namespaces/probe/tables/events`,
        reply: { json: loadTableSinkCreated },
      },
    );
    await client(fake).loadTable("probe", "events");
    expect(fake.requests.map((request) => request.url)).not.toContainEqual(
      expect.stringContaining(catalogGet.result.id),
    );
  });

  it("sends the config GET again after one that failed, and keeps the prefix once it answers", async () => {
    let configs = 0;
    const fake = fakeFetch(
      {
        ...CONFIG,
        reply: () => {
          configs += 1;
          return configs === 1 ? { status: 503, text: "unavailable" } : { json: icebergConfig };
        },
      },
      { method: "GET", url: `${REST}/${PREFIX}/namespaces/probe/tables/events`, reply: { json: loadTableSinkCreated } },
    );
    const catalog = client(fake);
    await expect(catalog.loadTable("probe", "events")).rejects.toMatchObject({ kind: "edge", status: 503 });
    await catalog.loadTable("probe", "events");
    await catalog.loadTable("probe", "events");
    expect(configs).toBe(2);
  });

  it("loads a table whose snapshot id is a 64-bit long, and answers that it exists", async () => {
    const id = "7349011839017336843";
    const metadata = {
      ...loadTableSinkCreated.metadata,
      snapshots: [{ "snapshot-id": 0, "timestamp-ms": 1_700_000_000_000, summary: { operation: "append" } }],
    };
    const body = JSON.stringify({ ...loadTableSinkCreated, metadata }).replace(
      '"snapshot-id":0',
      `"snapshot-id":${id}`,
    );
    const fake = fakeFetch(CONFIG, {
      method: "GET",
      url: `${REST}/${PREFIX}/namespaces/probe/tables/events`,
      reply: { text: body },
    });
    const catalog = client(fake);
    const loaded = await catalog.loadTable("probe", "events");
    expect(loaded.snapshots?.[0]?.["timestamp-ms"]).toBe(1_700_000_000_000);
    expect(loaded.snapshots?.[0]?.summary?.operation).toBe("append");
    expect(await catalog.tableExists("probe", "events")).toBe(true);
  });

  it("answers whether a table exists, false on 404", async () => {
    const fake = fakeFetch(CONFIG, {
      method: "GET",
      url: `${REST}/${PREFIX}/namespaces/probe/tables/events`,
      reply: {
        status: 404,
        json: { error: { message: "Table does not exist", type: "NoSuchTableException", code: 404 } },
      },
    });
    expect(await client(fake).tableExists("probe", "events")).toBe(false);
  });

  it("refuses to change a sink-created table's partition spec, sending nothing", async () => {
    const fake = fakeFetch(CONFIG);
    const catalog = client(fake);
    for (const action of ["add-spec", "set-default-spec"]) {
      const error = await catalog
        .commitTable("probe", "events", { requirements: [], updates: [{ action }] })
        .catch((thrown: unknown) => thrown);
      expect(error).toBeInstanceOf(BasinError);
      expect((error as BasinError).kind).toBe("refused");
      expect((error as BasinError).message).toContain("40004");
    }
    expect(fake.requests).toEqual([]);
  });

  it("commits any other update", async () => {
    const fake = fakeFetch(CONFIG, {
      method: "POST",
      url: `${REST}/${PREFIX}/namespaces/probe/tables/events`,
      reply: { json: loadTableSinkCreated },
    });
    await client(fake).commitTable("probe", "events", {
      requirements: [],
      updates: [{ action: "set-properties", updates: { a: "b" } }],
    });
    expect(fake.requests.at(-1)?.method).toBe("POST");
  });

  it("asserts a snapshot id past 2^53 exactly, as the catalog sent it", async () => {
    const id = "7349011839017336843";
    const metadata = {
      ...loadTableSinkCreated.metadata,
      location: "s3://analytics-bucket/__r2_data_catalog/probe/events",
      "current-schema-id": 0,
    };
    const body = JSON.stringify({ ...loadTableSinkCreated, metadata, config: vendedConfig }).replace(
      '"current-schema-id":0',
      `"current-schema-id":0,"current-snapshot-id":${id}`,
    );
    const fake = fakeFetch(
      CONFIG,
      { method: "GET", url: `${REST}/${PREFIX}/namespaces/probe/tables/events`, reply: { text: body } },
      { method: "POST", url: `${REST}/${PREFIX}/namespaces/probe/tables/events`, reply: { text: body } },
    );
    const catalog = client(fake);
    const table = await catalog.loadWritableTable("probe", "events");
    expect(table.metadata["current-snapshot-id"]).toBe(BigInt(id));
    expect(table.storage["s3.access-key-id"]).toBe(vendedConfig["s3.access-key-id"]);
    await catalog.commitTable("probe", "events", {
      requirements: [
        { type: "assert-ref-snapshot-id", ref: "main", "snapshot-id": table.metadata["current-snapshot-id"] },
      ],
      updates: [],
    });
    expect(fake.requests.at(-1)?.text).toContain(`"snapshot-id": ${id}`);
  });

  it("answers a commit the table moved under with a 409 BasinError", async () => {
    const fake = fakeFetch(CONFIG, {
      method: "POST",
      url: `${REST}/${PREFIX}/namespaces/probe/tables/events`,
      reply: { status: 409, json: commitConflict },
    });
    await expect(client(fake).commitTable("probe", "events", { requirements: [], updates: [] })).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe("creating through the Iceberg REST catalog", () => {
  it("creates a namespace, and counts one that exists as created", async () => {
    const fake = fakeFetch(CONFIG, { method: "POST", url: `${REST}/${PREFIX}/namespaces`, reply: { json: {} } });
    await client(fake).createNamespace("app");
    expect(fake.requests.at(-1)?.body).toEqual({ namespace: ["app"], properties: {} });
    fake.on({
      method: "POST",
      url: `${REST}/${PREFIX}/namespaces`,
      reply: {
        status: 409,
        json: { error: { message: "Namespace already exists", type: "AlreadyExists", code: 409 } },
      },
    });
    await expect(client(fake).createNamespace("app")).resolves.toBeUndefined();
    fake.on({ method: "POST", url: `${REST}/${PREFIX}/namespaces`, reply: { status: 403, json: {} } });
    await expect(client(fake).createNamespace("app")).rejects.toMatchObject({ kind: "auth" });
  });

  it("creates a table with its schema and day partition, and returns its metadata", async () => {
    const fake = fakeFetch(CONFIG, {
      method: "POST",
      url: `${REST}/${PREFIX}/namespaces/app/tables`,
      reply: { json: derivedLoad },
    });
    const metadata = await client(fake).createTable("app", "rollup__1", derivedTableSpec(rollup));
    const sent = fake.requests.at(-1)?.body as Record<string, unknown>;
    expect(sent.name).toBe("rollup__1");
    expect(sent["stage-create"]).toBe(false);
    expect(sent["partition-spec"]).toEqual(derivedTableSpec(rollup)["partition-spec"]);
    expect(partitioningProblem(metadata, "day")).toBeUndefined();
  });
});

describe("partitioningProblem", () => {
  it("passes a derived table's day(<time column>) spec, and refuses it as a sink table's", () => {
    const metadata = TableMetadata.parse(derivedLoad.metadata);
    expect(partitioningProblem(metadata, "day")).toBeUndefined();
    expect(partitioningProblem(metadata)).toContain("day(__ingest_ts)");
    expect(partitioningProblem(TableMetadata.parse(loadTableSinkCreated.metadata), "day")).toBe(
      "is not partitioned day(day), which a derived table is.",
    );
  });

  it("passes the one day(__ingest_ts) spec a sink creates", () => {
    expect(partitioningProblem(TableMetadata.parse(loadTableSinkCreated.metadata))).toBeUndefined();
  });

  it("names a table that spans two specs, which Basin SQL refuses", () => {
    expect(partitioningProblem(TableMetadata.parse(loadTableTwoSpecs.metadata))).toContain("2 partition specs");
  });
});
