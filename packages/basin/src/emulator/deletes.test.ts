// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from "vitest";
import { createBasin } from "../basin";
import { createCatalogDeleter } from "../delete/catalog";
import { createDeletes, type DeleteReport, type Deletes } from "../delete/deletes";
import { visits, visitsV1 } from "../testing/exampleTables";
import { memoryBasin } from "../testing/memoryBasin";
import { ACCOUNT, BUCKET } from "../testing/probe";
import type { VersionManifest } from "../versions/manifest";
import { type BasinEmulator, startBasinEmulator } from "./emulator";

const DAY_ONE = new Date("2026-11-01T12:00:00Z");
const DAY_TWO = new Date("2026-11-02T12:00:00Z");

interface Visit {
  readonly tenantId: string;
  readonly visitorId: string;
  readonly at: Date;
}

/** The rows each version holds: the first version's, then the second's after `referrer` was added. */
const SEED: readonly (readonly Visit[])[] = [
  [
    { tenantId: "a", visitorId: "v1", at: DAY_ONE },
    { tenantId: "b", visitorId: "v2", at: DAY_ONE },
    { tenantId: "a", visitorId: "v1", at: DAY_TWO },
    { tenantId: "b", visitorId: "v3", at: DAY_TWO },
  ],
  [
    { tenantId: "a", visitorId: "v1", at: DAY_ONE },
    { tenantId: "b", visitorId: "v1", at: DAY_ONE },
    { tenantId: "a", visitorId: "v4", at: DAY_TWO },
    { tenantId: "b", visitorId: "v2", at: DAY_TWO },
  ],
];

const label = (tenant: unknown, visitor: unknown, at: Date) => `${tenant}:${visitor}:${at.toISOString().slice(0, 10)}`;

let running: BasinEmulator | undefined;

afterEach(async () => {
  await running?.close();
  running = undefined;
});

/** The emulator, with both versions seeded through `insert()` at each row's ingest time. */
async function onEmulator() {
  let now = DAY_ONE;
  const emulator = await startBasinEmulator({ ephemeral: true, now: () => now });
  running = emulator;
  for (const [index, table] of [visitsV1, visits].entries()) {
    await emulator.sync([table]);
    const stream = emulator.stream("visits");
    for (const visit of SEED[index] ?? []) {
      now = visit.at;
      await stream.send([
        {
          value: {
            tenant_id: visit.tenantId,
            visitor_id: visit.visitorId,
            page: "/",
            occurred_at: visit.at.toISOString(),
            referrer: null,
          },
        },
      ]);
    }
  }
  const versions = emulator.versions;
  const deletes = createDeletes({ tables: [visits], versions, deleter: emulator.deleter });
  const left = async () => {
    const out: string[][] = [];
    for (const version of versions.tables.visits?.versions ?? []) {
      const read = await emulator
        .kysely<Record<string, { tenant_id: string; visitor_id: string; __ingest_ts: Date }>>()
        .selectFrom(`analytics.${version.tableName}`)
        .select(["tenant_id", "visitor_id", "__ingest_ts"])
        .execute();
      out.push(read.map((row) => label(row.tenant_id, row.visitor_id, new Date(row.__ingest_ts))).sort());
    }
    return out;
  };
  return { deletes, left, versions };
}

/** Basin Catalog and R2 in memory, holding the same rows in tables of the same names. */
async function onBasin(versions: VersionManifest) {
  const basin = memoryBasin();
  const columns = [
    { name: "occurred_at", type: "timestamp", required: true },
    { name: "page", type: "string", required: true },
    { name: "tenant_id", type: "string", required: true },
    { name: "visitor_id", type: "string", required: true },
  ];
  const names = (versions.tables.visits?.versions ?? []).map((version) => version.tableName);
  for (const [index, name] of names.entries()) {
    basin.createTable("analytics", name, index === 0 ? columns : [...columns, { name: "referrer", type: "string" }]);
    for (const visit of SEED[index] ?? []) {
      await basin.append("analytics", name, [
        {
          __ingest_ts: visit.at,
          occurred_at: visit.at,
          page: "/",
          tenant_id: visit.tenantId,
          visitor_id: visit.visitorId,
          ...(index === 0 ? {} : { referrer: null }),
        },
      ]);
    }
  }
  const deleter = createCatalogDeleter({ accountId: ACCOUNT, bucket: BUCKET, token: "t", fetch: basin.fetch });
  const deletes = createDeletes({ tables: [visits], versions, deleter });
  const left = async () => {
    const out: string[][] = [];
    for (const name of names) {
      const rows = await basin.rows("analytics", name);
      out.push(rows.map((row) => label(row.tenant_id, row.visitor_id, row.__ingest_ts as Date)).sort());
    }
    return out;
  };
  return { deletes, left };
}

type Run = (deletes: Deletes<readonly [typeof visits]>) => Promise<DeleteReport>;

async function bothWays(run: Run) {
  const local = await onEmulator();
  const remote = await onBasin(local.versions);
  expect(await local.left()).toEqual(await remote.left());
  const localReport = await run(local.deletes);
  const remoteReport = await run(remote.deletes);
  expect(localReport.deletedRows).toBe(remoteReport.deletedRows);
  expect(localReport.versions.map((version) => [version.tableName, version.deletedRows])).toEqual(
    remoteReport.versions.map((version) => [version.tableName, version.deletedRows]),
  );
  const after = await local.left();
  expect(after).toEqual(await remote.left());
  return { report: localReport, after };
}

describe("the emulator mirrors each deletion Basin supports", () => {
  it("purges a tenant from every version, leaving the other tenant intact", async () => {
    const { report, after } = await bothWays((deletes) => deletes.purgeTenant("visits", "a"));
    expect(report.deletedRows).toBe(4);
    expect(after).toEqual([
      ["b:v2:2026-11-01", "b:v3:2026-11-02"],
      ["b:v1:2026-11-01", "b:v2:2026-11-02"],
    ]);
  });

  it("expires the ingest days before a cutoff, and only those", async () => {
    const { after } = await bothWays((deletes) =>
      deletes.expire("visits", { before: new Date("2026-11-02T06:00:00Z") }),
    );
    expect(after).toEqual([
      ["a:v1:2026-11-02", "b:v3:2026-11-02"],
      ["a:v4:2026-11-02", "b:v2:2026-11-02"],
    ]);
  });

  it("expires one tenant's old days", async () => {
    const { report } = await bothWays((deletes) =>
      deletes.expire("visits", { before: new Date("2026-11-02T06:00:00Z"), tenant: "b" }),
    );
    expect(report.deletedRows).toBe(2);
  });

  it("erases one person's rows, and Basin SQL no longer returns them", async () => {
    const { report } = await bothWays((deletes) => deletes.erase("visits", { where: { visitorId: "v1" } }));
    expect(report.deletedRows).toBe(4);
    const emulator = running as BasinEmulator;
    const basin = createBasin({ tables: [visits], versions: emulator.versions, sql: emulator.sql });
    const found = await basin.db
      .selectFrom("visits")
      .select("visitorId")
      .where("tenantId", "=", "a")
      .where("occurredAt", ">=", DAY_ONE)
      .where("occurredAt", "<", new Date(DAY_TWO.getTime() + 1))
      .execute();
    expect(found.map((row) => row.visitorId).sort()).toEqual(["v4"]);
  });

  it("refuses a value its column cannot hold on both, before either deletes anything", async () => {
    const local = await onEmulator();
    const remote = await onBasin(local.versions);
    const before = await local.left();
    for (const { deletes } of [local, remote]) {
      await expect(deletes.purgeTenant("visits", 5)).rejects.toMatchObject({ kind: "refused" });
    }
    expect(await local.left()).toEqual(before);
    expect(await remote.left()).toEqual(before);
  });
});
