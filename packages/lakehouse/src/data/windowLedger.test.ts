// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, test } from "vitest";
import { type ScheduleDatabase, scheduleDatabase } from "../testing/schedules";
import type { ScheduleRecord } from "./schedule";
import { ScheduleWindowRecord } from "./window";
import type { WindowLedger } from "./windowLedger";

const ID = "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d";
const OTHER = "1b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6d";
const DAY = 86_400_000;
const D1 = new Date("2026-12-01T00:00:00.000Z");
const D2 = new Date(D1.getTime() + DAY);
const D3 = new Date(D2.getTime() + DAY);
const D4 = new Date(D3.getTime() + DAY);
const AT = new Date("2026-12-04T02:15:00.000Z");

const schedule: ScheduleRecord = {
  id: ID,
  queryName: "daily-pages",
  target: "pageViewsDaily",
  cadence: "daily",
  offsetMinutes: 0,
  windowFrom: "from",
  windowTo: "to",
  arguments: {},
  organizationId: "org-1",
  ownerKind: "person",
  ownerId: "user-1",
  ownerOnBehalfOf: null,
  maxBytesScanned: null,
  status: "active",
  pausedReason: null,
  pausedAt: null,
  nextWindowStart: D1,
  materialization: null,
  systemJob: null,
  lakehouse: null,
  createdAt: D1,
  updatedAt: D1,
};

const day = (start: Date) => ({ start, end: new Date(start.getTime() + DAY), skippedPeriods: null });

let world: ScheduleDatabase;
let ledger: WindowLedger;

beforeEach(async () => {
  world = await scheduleDatabase(new DatabaseSync(":memory:"));
  await world.schedules.insert(schedule);
  await world.schedules.insert({ ...schedule, id: OTHER });
  ledger = world.windows;
});

describe("ScheduleWindowRecord", () => {
  test("round-trips through its codecs, and holds nothing about a person", () => {
    const record: ScheduleWindowRecord = {
      scheduleId: ID,
      windowStart: D1,
      windowEnd: D2,
      attempt: 2,
      state: "done",
      outcome: "success",
      skippedPeriods: null,
      updatedAt: AT,
    };
    expect(ScheduleWindowRecord.parse(ScheduleWindowRecord.encode(record))).toEqual(record);
    expect(Object.keys(ScheduleWindowRecord.shape).sort()).toEqual([
      "attempt",
      "outcome",
      "scheduleId",
      "skippedPeriods",
      "state",
      "updatedAt",
      "windowEnd",
      "windowStart",
    ]);
  });
});

describe("windowLedger", () => {
  test("discovers windows and moves the cursor past them together, only from where the cursor is", async () => {
    expect(await ledger.discover(ID, D1, D3, [day(D1), day(D2)], AT)).toBe(true);
    expect((await world.schedules.get(ID))?.nextWindowStart).toEqual(D3);
    expect((await ledger.owed(ID)).map((row) => row.windowStart)).toEqual([D1, D2]);
    await ledger.claim(ID, D1, 0, null, AT);
    await ledger.settle(ID, D1, 1, "success", AT);
    await ledger.prune(ID, D3, new Date(AT.getTime() + 2 * DAY));
    expect(await ledger.discover(ID, D1, D3, [day(D1), day(D2)], AT)).toBe(false);
    expect(await ledger.get(ID, D1)).toBeUndefined();
  });

  test("discovers nothing for a paused or deleted schedule", async () => {
    await world.schedules.pause(ID, "paused", AT);
    expect(await ledger.discover(ID, D1, D2, [day(D1)], AT)).toBe(false);
    expect(await ledger.get(ID, D1)).toBeUndefined();
    await world.schedules.remove(OTHER);
    expect(await ledger.discover(OTHER, D1, D2, [day(D1)], AT)).toBe(false);
    expect(await ledger.owing()).toEqual([]);
  });

  test("a window discovered twice from the same cursor keeps its first row", async () => {
    await ledger.discover(ID, D1, D1, [day(D1)], AT);
    expect(await ledger.claim(ID, D1, 0, null, AT)).toBe(true);
    await ledger.discover(ID, D1, D2, [day(D1)], AT);
    expect(await ledger.get(ID, D1)).toMatchObject({ state: "claimed", attempt: 1 });
  });

  test("a claim is a compare-and-set on the attempt: two claimants of one window, one wins", async () => {
    await ledger.discover(ID, D1, D2, [day(D1)], AT);
    const results = await Promise.all([ledger.claim(ID, D1, 0, null, AT), ledger.claim(ID, D1, 0, null, AT)]);
    expect(results.sort()).toEqual([false, true]);
    expect(await ledger.get(ID, D1)).toMatchObject({ state: "claimed", attempt: 1 });
  });

  test("only the claim's holder releases it or settles it, and a settled window is never claimed again", async () => {
    await ledger.discover(ID, D1, D2, [day(D1)], AT);
    await ledger.claim(ID, D1, 0, null, AT);
    expect(await ledger.release(ID, D1, 2, AT)).toBe(false);
    expect(await ledger.release(ID, D1, 1, AT)).toBe(true);
    expect(await ledger.get(ID, D1)).toMatchObject({ state: "open", attempt: 1 });
    expect(await ledger.settle(ID, D1, 1, "success", AT)).toBe(false);
    expect(await ledger.claim(ID, D1, 1, null, AT)).toBe(true);
    expect(await ledger.settle(ID, D1, 1, "success", AT)).toBe(false);
    expect(await ledger.settle(ID, D1, 2, "success", AT)).toBe(true);
    expect(await ledger.get(ID, D1)).toMatchObject({ state: "done", outcome: "success", attempt: 2 });
    expect(await ledger.settle(ID, D1, 2, "success", AT)).toBe(true);
    expect(await ledger.settle(ID, D1, 1, "failure", AT)).toBe(false);
    expect(await ledger.claim(ID, D1, 2, null, AT)).toBe(false);
    expect(await ledger.release(ID, D1, 2, AT)).toBe(false);
  });

  test("a claim can turn an open window into a skip", async () => {
    await ledger.discover(ID, D1, D2, [day(D1)], AT);
    await ledger.claim(ID, D1, 0, 1, AT);
    expect(await ledger.get(ID, D1)).toMatchObject({ state: "claimed", skippedPeriods: 1 });
  });

  test("lists one schedule's owed windows oldest first, and which schedules owe any", async () => {
    await ledger.discover(ID, D1, D3, [day(D2), day(D1)], AT);
    await ledger.discover(OTHER, D1, D2, [day(D1)], AT);
    await ledger.claim(OTHER, D1, 0, null, AT);
    await ledger.settle(OTHER, D1, 1, "refused", AT);
    expect((await ledger.owed(ID)).map((row) => row.windowStart)).toEqual([D1, D2]);
    expect(await ledger.owed(OTHER)).toEqual([]);
    expect(await ledger.owing()).toEqual([ID]);
  });

  test("prunes settled windows before a bound only once they have been settled a day, never an owed one", async () => {
    await ledger.discover(ID, D1, D4, [day(D1), day(D2), day(D3)], AT);
    for (const start of [D1, D2]) {
      await ledger.claim(ID, start, 0, null, AT);
      await ledger.settle(ID, start, 1, "success", AT);
    }
    expect(await ledger.prune(ID, D3, new Date(AT.getTime() + DAY - 1))).toBe(0);
    expect(await ledger.prune(ID, D3, new Date(AT.getTime() + DAY))).toBe(2);
    expect(await ledger.get(ID, D1)).toBeUndefined();
    expect(await ledger.get(ID, D3)).toMatchObject({ state: "open" });
  });

  test("a schedule's windows go with it, in the same statement", async () => {
    await ledger.discover(ID, D1, D2, [day(D1)], AT);
    await world.schedules.remove(ID);
    expect(await ledger.get(ID, D1)).toBeUndefined();
    expect(await ledger.owing()).toEqual([]);
  });
});
