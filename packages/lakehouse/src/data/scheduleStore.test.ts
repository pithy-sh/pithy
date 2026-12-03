// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import type { Kysely } from "kysely";
import { beforeEach, describe, expect, test } from "vitest";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { sqliteD1 } from "../testing/d1";
import { isOwner, ownerOf, ScheduleRecord } from "./schedule";
import { type ScheduleStore, scheduleStore } from "./scheduleStore";
import { lakehouseDatabase } from "./tables";
import { type WindowLedger, windowLedger } from "./windowLedger";

const T0 = new Date("2026-12-01T00:00:00.000Z");
const T1 = new Date("2026-12-02T00:00:00.000Z");
const AT = new Date("2026-12-02T10:00:00.000Z");

const record: ScheduleRecord = {
  id: "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d",
  queryName: "daily-pages",
  target: "pageViewsDaily",
  cadence: "daily",
  offsetMinutes: 135,
  windowFrom: "from",
  windowTo: "to",
  arguments: { pageType: "pricing" },
  organizationId: "org-1",
  ownerKind: "person",
  ownerId: "user-1",
  ownerOnBehalfOf: null,
  maxBytesScanned: 1000,
  status: "active",
  pausedReason: null,
  pausedAt: null,
  nextWindowStart: T0,
  materialization: null,
  systemJob: null,
  lakehouse: null,
  createdAt: T0,
  updatedAt: T0,
};
const agentOwned: ScheduleRecord = {
  ...record,
  id: "1b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d",
  ownerKind: "agent",
  ownerId: "explorer",
  ownerOnBehalfOf: "user-1",
};
const other: ScheduleRecord = { ...record, id: "2b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d", organizationId: "org-2" };

let store: ScheduleStore;
let ledger: WindowLedger;

beforeEach(async () => {
  const d1 = sqliteD1(new DatabaseSync(":memory:"));
  const db = lakehouseDatabase(d1);
  await lakehouse_0001_init.up(db as unknown as Kysely<unknown>);
  await lakehouse_0002_system_schedules.up(db as unknown as Kysely<unknown>);
  store = scheduleStore(db);
  ledger = windowLedger(d1);
});

describe("ScheduleRecord", () => {
  test("round-trips through its codecs: arguments as JSON, dates as ms-epoch", () => {
    const row = ScheduleRecord.encode(record);
    expect(row.arguments).toBe('{"pageType":"pricing"}');
    expect(row.nextWindowStart).toBe(T0.getTime());
    expect(ScheduleRecord.parse(row)).toEqual(record);
  });

  test("names its owner, and an agent owner is not the person it acts for", () => {
    expect(ownerOf(agentOwned)).toEqual({ kind: "agent", id: "explorer", onBehalfOf: "user-1" });
    expect(isOwner(record, { kind: "person", id: "user-1", onBehalfOf: null })).toBe(true);
    expect(isOwner(agentOwned, { kind: "person", id: "user-1", onBehalfOf: null })).toBe(false);
    expect(isOwner(agentOwned, { kind: "agent", id: "explorer", onBehalfOf: "user-1" })).toBe(true);
    expect(isOwner(agentOwned, { kind: "agent", id: "explorer", onBehalfOf: "user-9" })).toBe(false);
  });
});

describe("scheduleStore", () => {
  test("inserts and reads back a schedule, lists one organization's, and lists the running ones", async () => {
    for (const each of [record, agentOwned, other]) await store.insert(each);
    expect(await store.get(record.id)).toEqual(record);
    expect(await store.get("absent")).toBeUndefined();
    expect((await store.list("org-1")).map((each) => each.id)).toEqual([record.id, agentOwned.id]);
    await store.pause(other.id, "paused", AT);
    expect((await store.active()).map((each) => each.id)).toEqual([record.id, agentOwned.id]);
  });

  test("pauses with the reason, never twice", async () => {
    await store.insert(record);
    expect(await store.pause(record.id, "owner_lacks_power", AT)).toBe(true);
    expect(await store.pause(record.id, "paused", AT)).toBe(false);
    expect(await store.get(record.id)).toMatchObject({
      status: "paused",
      pausedReason: "owner_lacks_power",
      pausedAt: AT,
    });
  });

  test("resumes, and the resumer becomes the owner", async () => {
    await store.insert(record);
    await store.pause(record.id, "owner_lacks_power", AT);
    expect(await store.resume(record.id, { kind: "agent", id: "helper", onBehalfOf: "user-9" }, AT)).toBe(true);
    expect(await store.get(record.id)).toMatchObject({
      status: "active",
      pausedReason: null,
      pausedAt: null,
      ownerKind: "agent",
      ownerId: "helper",
      ownerOnBehalfOf: "user-9",
    });
    expect(await store.resume("absent", { kind: "person", id: "u", onBehalfOf: null }, AT)).toBe(false);
  });

  test("finds what a person owns, directly or through an agent, and pseudonymizes it, pausing each", async () => {
    for (const each of [record, agentOwned, { ...other, ownerId: "user-2" }]) await store.insert(each);
    expect((await store.ownedBy("user-1")).map((each) => each.id)).toEqual([record.id, agentOwned.id]);
    expect(await store.pseudonymizeOwner("user-1", "erased-abc", AT)).toBe(2);
    expect(await store.get(record.id)).toMatchObject({
      ownerId: "erased-abc",
      status: "paused",
      pausedReason: "owner_purged",
    });
    expect(await store.get(agentOwned.id)).toMatchObject({ ownerId: "explorer", ownerOnBehalfOf: "erased-abc" });
    expect(await store.ownedBy("user-1")).toEqual([]);
    expect(await store.pseudonymizeOwner("user-1", "erased-abc", AT)).toBe(0);
    expect((await store.get(other.id))?.ownerId).toBe("user-2");
  });

  test("removes a schedule with its windows, and says whether there was one", async () => {
    await store.insert(record);
    await ledger.discover(record.id, T0, T1, [{ start: T0, end: T1, skippedPeriods: null }], AT);
    expect(await store.remove(record.id)).toBe(true);
    expect(await ledger.get(record.id, T0)).toBeUndefined();
    expect(await store.remove(record.id)).toBe(false);
  });
});
