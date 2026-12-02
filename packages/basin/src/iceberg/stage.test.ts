// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { memoryBasin } from "../testing/memoryBasin";
import type { IcebergTableMetadata } from "./metadata";
import { checkFormat, currentSchema, liveEntries, readRows, scanTable, stageSnapshot, writeCodec } from "./stage";

const NS = "analytics";
const AT = new Date("2026-11-01T12:00:00Z");

async function seeded() {
  const basin = memoryBasin();
  basin.createTable(NS, "t", [{ name: "id", type: "string", required: true }]);
  await basin.append(NS, "t", [
    { __ingest_ts: AT, id: "a" },
    { __ingest_ts: AT, id: "b" },
  ]);
  await basin.append(NS, "t", [{ __ingest_ts: new Date("2026-11-02T12:00:00Z"), id: "c" }]);
  return basin;
}

describe("scanTable and liveEntries", () => {
  it("lists every live data file of the current snapshot, with its spec, and reads its rows", async () => {
    const basin = await seeded();
    const scan = await scanTable(basin.metadata(NS, "t"), basin.storage);
    const entries = liveEntries(scan);
    expect(entries.map(({ specId }) => specId)).toEqual([0, 0]);
    const ids = (await Promise.all(entries.map(({ entry }) => readRows(scan, entry)))).flat().map((row) => row.id);
    expect(ids.sort()).toEqual(["a", "b", "c"]);
  });

  it("scans a table with no snapshot as empty", async () => {
    const basin = memoryBasin();
    basin.createTable(NS, "empty", [{ name: "id", type: "string" }]);
    expect(liveEntries(await scanTable(basin.metadata(NS, "empty"), basin.storage))).toEqual([]);
  });
});

describe("stageSnapshot", () => {
  it("drops the removed files and adds the written ones in one snapshot", async () => {
    const basin = await seeded();
    const scan = await scanTable(basin.metadata(NS, "t"), basin.storage);
    const [first] = liveEntries(scan);
    const staged = await stageSnapshot(scan, {
      removed: new Set([first?.entry as NonNullable<typeof first>["entry"]]),
      writes: [
        { specId: 0, partition: { __ingest_ts_day: 20393 }, records: [{ __ingest_ts: AT, id: "z" }], sortOrderId: 0 },
        { specId: 0, partition: { __ingest_ts_day: 20393 }, records: [], sortOrderId: 0 },
      ],
      operation: "overwrite",
      timestampMs: AT.getTime(),
    });
    expect(await basin.commit(NS, "t", staged)).toBe(true);
    expect((await basin.rows(NS, "t")).map((row) => row.id).sort()).toEqual(["c", "z"]);
  });
});

describe("currentSchema and checkFormat", () => {
  it("refuses metadata naming a schema it lacks, and a table that is not format 2", async () => {
    const basin = await seeded();
    const metadata = basin.metadata(NS, "t");
    expect(() => currentSchema({ ...metadata, "current-schema-id": 9 } as IcebergTableMetadata)).toThrow(/schema/);
    expect(() => checkFormat({ ...metadata, "format-version": 3 } as IcebergTableMetadata, "Overwrites")).toThrow(
      /Overwrites write Iceberg format 2, and this table is format 3/,
    );
  });
});

describe("writeCodec", () => {
  it("writes with the table's codec when icebird can, and Snappy when it cannot", () => {
    expect(writeCodec(undefined)).toBeUndefined();
    expect(writeCodec("snappy")).toBe("SNAPPY");
    expect(writeCodec("uncompressed")).toBe("UNCOMPRESSED");
    expect(writeCodec("zstd")).toBe("SNAPPY");
  });
});
