// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { fakeFetch } from "../testing/fakeFetch";
import { ACCOUNT, BUCKET, icebergConfig, loadTableSinkCreated } from "../testing/probe";
import { createSnapshotReader } from "./catalog";

const REST = `https://catalog.cloudflarestorage.com/${ACCOUNT}/${BUCKET}/v1`;
const CONFIG = {
  method: "GET",
  url: `${REST}/config?warehouse=${ACCOUNT}_${BUCKET}`,
  reply: { json: icebergConfig },
} as const;
const TABLE_URL = `${REST}/${icebergConfig.overrides.prefix}/namespaces/shop/tables/orders__00000001`;

const reader = (fake: ReturnType<typeof fakeFetch>) =>
  createSnapshotReader({ accountId: ACCOUNT, bucket: BUCKET, token: "catalog-token", fetch: fake.fetch });

describe("createSnapshotReader", () => {
  it("reads a table's snapshots from its load, with each one's time and summary", async () => {
    const snapshots = [
      { "snapshot-id": 1, "timestamp-ms": 1_700_000_000_000, summary: { operation: "append" } },
      { "snapshot-id": 2, "timestamp-ms": 1_700_000_600_000, summary: { operation: "replace" } },
    ];
    const fake = fakeFetch(CONFIG, {
      method: "GET",
      url: TABLE_URL,
      reply: { json: { ...loadTableSinkCreated, metadata: { ...loadTableSinkCreated.metadata, snapshots } } },
    });
    expect(await reader(fake).snapshots("shop", "orders__00000001")).toEqual(snapshots);
    expect(fake.requests.at(-1)?.headers.authorization).toBe("Bearer catalog-token");
  });

  it("is an empty list for a table with no snapshot, and undefined for one that is not there", async () => {
    const fake = fakeFetch(CONFIG, { method: "GET", url: TABLE_URL, reply: { json: loadTableSinkCreated } });
    expect(await reader(fake).snapshots("shop", "orders__00000001")).toEqual([]);
    fake.on({
      method: "GET",
      url: TABLE_URL,
      reply: {
        status: 404,
        json: { error: { message: "Table does not exist", type: "NoSuchTableException", code: 404 } },
      },
    });
    expect(await reader(fake).snapshots("shop", "orders__00000001")).toBeUndefined();
  });

  it("throws any other failure", async () => {
    const fake = fakeFetch(CONFIG, {
      method: "GET",
      url: TABLE_URL,
      reply: { status: 403, json: { error: { message: "Forbidden", type: "ForbiddenException", code: 403 } } },
    });
    await expect(reader(fake).snapshots("shop", "orders__00000001")).rejects.toThrow();
  });
});
