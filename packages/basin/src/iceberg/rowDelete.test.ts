// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { icebergManifests } from "icebird/src/manifest.js";
import { beforeEach, describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { type MemoryBasin, memoryBasin } from "../testing/memoryBasin";
import type { IcebergTableMetadata } from "./metadata";
import { stageRowDelete, writeCodec } from "./rowDelete";
import type { IcebergStorage } from "./storage";

const NS = "analytics";
const TABLE = "page_views__a1b2c3d4";
const DAY_ONE = new Date("2026-11-01T12:00:00Z");
const DAY_TWO = new Date("2026-11-02T12:00:00Z");

const view = (tenant: string, visitor: string, n: number, at: Date) => ({
  __ingest_ts: at,
  tenant_id: tenant,
  visitor_id: visitor,
  n: BigInt(n),
  tags: [`t${n}`, "all"],
  occurred_at: at,
});

let basin: MemoryBasin;

beforeEach(async () => {
  basin = memoryBasin();
  basin.createTable(NS, TABLE, [
    { name: "tenant_id", type: "string", required: true },
    { name: "visitor_id", type: "string" },
    { name: "n", type: "long" },
    { name: "tags", type: { type: "list", "element-id": 100, element: "string", "element-required": false } },
    { name: "occurred_at", type: "timestamp", required: true },
  ]);
  await basin.append(NS, TABLE, [
    view("a", "v1", 1, DAY_ONE),
    view("b", "v2", 2, DAY_ONE),
    view("a", "v3", 3, DAY_ONE),
  ]);
  await basin.append(NS, TABLE, [view("a", "v1", 4, DAY_TWO), view("a", "v4", 5, DAY_TWO)]);
  await basin.append(NS, TABLE, [view("b", "v5", 6, DAY_TWO), view("a", "v1", 7, DAY_TWO)]);
});

async function run(filter: Parameters<typeof stageRowDelete>[0]["filter"]) {
  const staged = await stageRowDelete({ metadata: basin.metadata(NS, TABLE), storage: basin.storage, filter });
  if (staged !== undefined) expect(await basin.commit(NS, TABLE, staged.staged)).toBe(true);
  return staged;
}

const ns = async () => (await basin.rows(NS, TABLE)).map((row) => Number(row.n)).sort((a, b) => a - b);

function snapshotOperation(metadata: IcebergTableMetadata): unknown {
  const current = metadata.snapshots?.find((snapshot) => snapshot["snapshot-id"] === metadata["current-snapshot-id"]);
  return (current as { summary?: { operation?: string } } | undefined)?.summary?.operation;
}

describe("stageRowDelete", () => {
  it("removes one tenant's rows and leaves every other row as it was, types and all", async () => {
    const before = (await basin.rows(NS, TABLE)).filter((row) => row.tenant_id === "b");
    const staged = await run({ equals: { tenant_id: "a" } });
    expect(staged?.counts).toEqual({ deletedRows: 5, deletedFiles: 1, rewrittenFiles: 2 });
    const after = await basin.rows(NS, TABLE);
    expect(after.map((row) => row.tenant_id)).toEqual(["b", "b"]);
    expect(after.sort((x, y) => Number(x.n) - Number(y.n))).toEqual(before);
    expect(snapshotOperation(basin.metadata(NS, TABLE))).toBe("overwrite");
  });

  it("drops a file whole, with no rewrite, when every row in it matches: a delete snapshot", async () => {
    const staged = await run({ equals: { tenant_id: "a", n: 4 } });
    expect(staged?.counts).toEqual({ deletedRows: 1, deletedFiles: 0, rewrittenFiles: 1 });
    const whole = await run({ equals: { tenant_id: "a" }, ingestBefore: new Date("2026-11-02T00:00:00Z") });
    expect(whole?.counts).toEqual({ deletedRows: 2, deletedFiles: 0, rewrittenFiles: 1 });
    const file = await run({ equals: { visitor_id: "v4" } });
    expect(file?.counts).toEqual({ deletedRows: 1, deletedFiles: 1, rewrittenFiles: 0 });
    expect(snapshotOperation(basin.metadata(NS, TABLE))).toBe("delete");
    expect(await ns()).toEqual([2, 6, 7]);
  });

  it("erases one person's rows across every file and day", async () => {
    const staged = await run({ equals: { visitor_id: "v1" } });
    expect(staged?.counts.deletedRows).toBe(3);
    expect(await ns()).toEqual([2, 3, 5, 6]);
  });

  it("drops only the ingest days wholly before the cutoff, as whole files, reading none of them", async () => {
    const read: string[] = [];
    const storage: IcebergStorage = {
      ...basin.storage,
      reader(path, byteLength) {
        read.push(path);
        return basin.storage.reader(path, byteLength);
      },
    };
    const dataFiles = () => read.filter((path) => path.endsWith(".parquet"));
    const metadata = basin.metadata(NS, TABLE);
    await stageRowDelete({ metadata, storage, filter: { equals: { tenant_id: "b" } } });
    expect(dataFiles().length).toBeGreaterThan(0);
    read.length = 0;
    const staged = await stageRowDelete({
      metadata,
      storage,
      filter: { equals: {}, ingestBefore: new Date("2026-11-02T08:00:00Z") },
    });
    expect(read.length).toBeGreaterThan(0);
    expect(dataFiles()).toEqual([]);
    expect(staged?.counts).toEqual({ deletedRows: 3, deletedFiles: 1, rewrittenFiles: 0 });
    expect(await basin.commit(NS, TABLE, staged?.staged as NonNullable<typeof staged>["staged"])).toBe(true);
    expect(await ns()).toEqual([4, 5, 6, 7]);
    expect(snapshotOperation(basin.metadata(NS, TABLE))).toBe("delete");
  });

  it("expires one tenant's old days and keeps its newer ones and every other tenant's", async () => {
    await run({ equals: { tenant_id: "a" }, ingestBefore: new Date("2026-11-02T00:00:00Z") });
    expect(await ns()).toEqual([2, 4, 5, 6, 7]);
  });

  it("records each removed file as a DELETED entry of the new snapshot, so expiration can find it", async () => {
    const before = await icebergManifests({ metadata: basin.metadata(NS, TABLE), resolver: basin.storage });
    const firstFile = before.flatMap((manifest) => manifest.entries)[0]?.data_file.file_path;
    await run({ equals: {}, ingestBefore: new Date("2026-11-02T00:00:00Z") });
    const metadata = basin.metadata(NS, TABLE);
    const after = await icebergManifests({ metadata, resolver: basin.storage });
    const deleted = after.flatMap((manifest) => manifest.entries).filter((entry) => entry.status === 2);
    expect(deleted.map((entry) => entry.data_file.file_path)).toEqual([firstFile]);
    expect(BigInt(deleted[0]?.snapshot_id ?? -1n)).toBe(BigInt(metadata["current-snapshot-id"] ?? -2));
  });

  it("asserts the snapshot it read and the table's id, so a commit racing it is refused", async () => {
    const metadata = basin.metadata(NS, TABLE);
    const staged = await stageRowDelete({ metadata, storage: basin.storage, filter: { equals: { tenant_id: "b" } } });
    expect(staged?.staged.requirements).toEqual([
      { type: "assert-table-uuid", uuid: metadata["table-uuid"] },
      { type: "assert-ref-snapshot-id", ref: "main", "snapshot-id": metadata["current-snapshot-id"] },
    ]);
    await basin.append(NS, TABLE, [view("b", "v9", 9, DAY_TWO)]);
    expect(await basin.commit(NS, TABLE, staged?.staged as NonNullable<typeof staged>["staged"])).toBe(false);
    expect(basin.commits.refused).toBe(1);
  });

  it("stages nothing when no row matches, when the column is not in this version, or before any snapshot", async () => {
    expect(await run({ equals: { tenant_id: "nobody" } })).toBeUndefined();
    expect(await run({ equals: { added_later: "x" } })).toBeUndefined();
    basin.createTable(NS, "empty", [{ name: "tenant_id", type: "string" }]);
    const empty = await stageRowDelete({
      metadata: basin.metadata(NS, "empty"),
      storage: basin.storage,
      filter: { equals: { tenant_id: "a" } },
    });
    expect(empty).toBeUndefined();
  });

  it("refuses a filter that would drop the whole table", async () => {
    await expect(run({ equals: {} })).rejects.toMatchObject({ kind: "refused" });
  });

  it("refuses a table that is not Iceberg format 2", async () => {
    const metadata = { ...basin.metadata(NS, TABLE), "format-version": 3 } as IcebergTableMetadata;
    await expect(
      stageRowDelete({ metadata, storage: basin.storage, filter: { equals: { tenant_id: "a" } } }),
    ).rejects.toBeInstanceOf(BasinError);
  });

  it("refuses an ingest bound on a spec that is not day(__ingest_ts)", async () => {
    const metadata = basin.metadata(NS, TABLE);
    const respecced = {
      ...metadata,
      "partition-specs": [
        { "spec-id": 0, fields: [{ "source-id": 2, "field-id": 1000, name: "t", transform: "identity" }] },
      ],
    } as unknown as IcebergTableMetadata;
    await expect(
      stageRowDelete({ metadata: respecced, storage: basin.storage, filter: { equals: {}, ingestBefore: DAY_TWO } }),
    ).rejects.toMatchObject({ kind: "refused" });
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
