// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { parseIcebergJson } from "icebird/src/json.js";
import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { loadTableSinkCreated, vendedConfig } from "../testing/probe";
import { dayField, ingestDayField, parseWritableTable, StorageConfig } from "./metadata";

const SNAPSHOT = 7_349_011_839_017_336_843n;

const loaded = {
  ...loadTableSinkCreated,
  config: vendedConfig,
  metadata: {
    ...loadTableSinkCreated.metadata,
    location: "s3://analytics-bucket/__r2_data_catalog/probe/events",
    "current-schema-id": 0,
    "last-sequence-number": 4,
    "current-snapshot-id": SNAPSHOT,
    snapshots: [{ "snapshot-id": SNAPSHOT, "sequence-number": 4, "manifest-list": "s3://x/snap.avro" }],
    refs: { main: { "snapshot-id": SNAPSHOT, type: "branch" } },
    "sort-orders": [{ "order-id": 0, fields: [] }],
  },
};

describe("parseWritableTable", () => {
  it("keeps a 64-bit snapshot id exact when the body was decoded losslessly", () => {
    const text = JSON.stringify(loaded, (_, value) => (typeof value === "bigint" ? `#${value}#` : value)).replace(
      /"#(\d+)#"/g,
      "$1",
    );
    const table = parseWritableTable(parseIcebergJson(text), "Load probe.events");
    expect(table.metadata["current-snapshot-id"]).toBe(SNAPSHOT);
    expect(table.metadata.refs?.main?.["snapshot-id"]).toBe(SNAPSHOT);
    expect(table.storage["s3.endpoint"]).toBe(vendedConfig["s3.endpoint"]);
  });

  it("keeps every key it does not read, so a commit built on it loses nothing", () => {
    const table = parseWritableTable(loaded, "Load");
    expect(table.metadata["sort-orders"]).toEqual([{ "order-id": 0, fields: [] }]);
  });

  it("reads a table with no snapshot yet, as a sink leaves one before its first rows", () => {
    const { "current-snapshot-id": _, snapshots: __, refs: ___, ...fresh } = loaded.metadata;
    const table = parseWritableTable({ ...loaded, metadata: fresh }, "Load");
    expect(table.metadata["current-snapshot-id"]).toBeUndefined();
  });

  it("refuses a table whose answer carried no storage credentials", () => {
    expect(() => parseWritableTable({ ...loaded, config: {} }, "Load probe.events")).toThrow(BasinError);
    try {
      parseWritableTable({ ...loaded, config: {} }, "Load probe.events");
    } catch (error) {
      expect(error).toMatchObject({ kind: "invalid_response" });
      expect((error as Error).message).toContain("Load probe.events");
    }
  });

  it("refuses metadata missing what a commit is built from", () => {
    const { location: _, ...noLocation } = loaded.metadata;
    expect(() => parseWritableTable({ ...loaded, metadata: noLocation }, "Load")).toThrow(/location/);
  });
});

describe("StorageConfig", () => {
  it("reads the region R2 vends, defaulting to auto", () => {
    expect(StorageConfig.parse(vendedConfig)["s3.region"]).toBe("auto");
    const { "s3.region": _, ...noRegion } = vendedConfig;
    expect(StorageConfig.parse(noRegion)["s3.region"]).toBeUndefined();
  });
});

describe("ingestDayField", () => {
  it("names the partition field a sink partitions on, day(__ingest_ts)", () => {
    const table = parseWritableTable(loaded, "Load");
    expect(ingestDayField(table.metadata, 0)).toBe("__ingest_ts_day");
  });

  it("is undefined for a spec partitioned on anything else, or one that is not there", () => {
    const table = parseWritableTable(
      {
        ...loaded,
        metadata: {
          ...loaded.metadata,
          "partition-specs": [
            { "spec-id": 0, fields: [{ "source-id": 2, "field-id": 1000, name: "id_day", transform: "day" }] },
            { "spec-id": 1, fields: [{ "source-id": 1, "field-id": 1001, name: "h", transform: "hour" }] },
          ],
        },
      },
      "Load",
    );
    expect(ingestDayField(table.metadata, 0)).toBeUndefined();
    expect(ingestDayField(table.metadata, 1)).toBeUndefined();
    expect(ingestDayField(table.metadata, 7)).toBeUndefined();
    const sourced = table.metadata.schemas[0]?.fields.find((field) => field.id === 2)?.name as string;
    expect(dayField(table.metadata, 0, sourced)).toBe("id_day");
    expect(dayField(table.metadata, 0, "no_such_column")).toBeUndefined();
  });
});
