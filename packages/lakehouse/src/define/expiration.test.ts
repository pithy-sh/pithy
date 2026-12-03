// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { defineTable, type TableMaintenance } from "@pithy-sh/basin/src/table/define";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import {
  DEFAULT_SNAPSHOT_EXPIRATION,
  deletedBytesSentence,
  snapshotExpirationOf,
  tablesKeepingSnapshots,
  withSnapshotExpiration,
} from "./expiration";

const Visit = z
  .object({ visitorId: z.string().describe("Who visited."), at: z.date().describe("When.") })
  .describe("One visit.");

const visits = (maintenance?: TableMaintenance) =>
  defineTable({
    name: "visits",
    namespace: "web",
    schema: Visit,
    timeField: "at",
    ...(maintenance === undefined ? {} : { maintenance }),
  });

describe("snapshotExpirationOf", () => {
  test("a table that says nothing expires snapshots after seven days, keeping one", () => {
    expect(DEFAULT_SNAPSHOT_EXPIRATION).toEqual({ maxSnapshotAge: "7d", minSnapshotsToKeep: 1 });
    expect(snapshotExpirationOf(visits())).toEqual(DEFAULT_SNAPSHOT_EXPIRATION);
    expect(snapshotExpirationOf(visits({ compaction: { targetSizeMb: 128 } }))).toEqual(DEFAULT_SNAPSHOT_EXPIRATION);
  });

  test("a table's own age and count win, and false keeps every snapshot", () => {
    const own = { maxSnapshotAge: "30d", minSnapshotsToKeep: 3 };
    expect(snapshotExpirationOf(visits({ snapshotExpiration: own }))).toEqual(own);
    expect(snapshotExpirationOf(visits({ snapshotExpiration: false }))).toBeNull();
  });
});

describe("withSnapshotExpiration", () => {
  test("fills the default in beside the table's other maintenance, and keeps the rest of the table", () => {
    const table = visits({ compaction: { targetSizeMb: 128 } });
    const applied = withSnapshotExpiration(table);
    expect(applied.maintenance).toEqual({
      compaction: { targetSizeMb: 128 },
      snapshotExpiration: DEFAULT_SNAPSHOT_EXPIRATION,
    });
    expect({ ...applied, maintenance: table.maintenance }).toEqual(table);
    expect(withSnapshotExpiration(visits()).maintenance).toEqual({ snapshotExpiration: DEFAULT_SNAPSHOT_EXPIRATION });
  });

  test("leaves a table that sets its own expiration, or opts out, as it is", () => {
    const own = visits({ snapshotExpiration: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } });
    const keeps = visits({ snapshotExpiration: false });
    expect(withSnapshotExpiration(own)).toBe(own);
    expect(withSnapshotExpiration(keeps)).toBe(keeps);
  });
});

describe("tablesKeepingSnapshots", () => {
  test("names only the tables that opt out", () => {
    const keeps = defineTable({
      name: "audits",
      namespace: "web",
      schema: Visit,
      timeField: "at",
      maintenance: { snapshotExpiration: false },
    });
    expect(tablesKeepingSnapshots([visits(), keeps]).map((table) => table.name)).toEqual(["audits"]);
  });
});

describe("deletedBytesSentence", () => {
  test("names the age, in words, when the table expires snapshots", () => {
    expect(deletedBytesSentence(DEFAULT_SNAPSHOT_EXPIRATION)).toBe(
      "The bytes leave R2 within about 7 days, the table's snapshot age, plus the wait for Basin's catalog maintenance, which runs each table on a 1 hour schedule and can start later, to expire the snapshots that still hold them.",
    );
    expect(deletedBytesSentence({ maxSnapshotAge: "1d", minSnapshotsToKeep: 1 })).toMatch(/within about 1 day,/);
    expect(deletedBytesSentence({ maxSnapshotAge: "12h", minSnapshotsToKeep: 1 })).toMatch(/within about 12 hours,/);
    expect(deletedBytesSentence({ maxSnapshotAge: "1m", minSnapshotsToKeep: 1 })).toMatch(/within about 1 minute,/);
    expect(deletedBytesSentence({ maxSnapshotAge: "90s", minSnapshotsToKeep: 1 })).toMatch(/within about 90 seconds,/);
  });

  test("says the newest snapshots stay, whatever their age, when a table keeps more than one", () => {
    expect(deletedBytesSentence({ maxSnapshotAge: "7d", minSnapshotsToKeep: 5 })).toBe(
      "The bytes leave R2 within about 7 days, the table's snapshot age, plus the wait for Basin's catalog maintenance, which runs each table on a 1 hour schedule and can start later, to expire the snapshots that still hold them, except that the newest 5 snapshots are kept whatever their age, so a table that commits rarely keeps the bytes longer.",
    );
  });

  test("says plainly that the bytes stay when the table keeps every snapshot", () => {
    expect(deletedBytesSentence(null)).toBe(
      "The bytes stay in R2: the table keeps every snapshot, and the older ones still hold them.",
    );
  });
});
