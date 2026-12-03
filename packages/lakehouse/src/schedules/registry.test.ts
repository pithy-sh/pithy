// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DatabaseSync } from "node:sqlite";
import { pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { beforeEach, describe, expect, test } from "vitest";
import type { ScheduleStore } from "../data/scheduleStore";
import type { SavedQueryStore } from "../data/store";
import { queryRuns } from "../queries/runLog";
import { dailyPagesRecord, scheduleCaller, scheduleDatabase } from "../testing/schedules";
import { type CreateScheduleInput, createSchedules, type Schedules } from "./registry";

const NOW = new Date("2026-12-02T10:00:00.000Z");
const reader = scheduleCaller(["analytics:read"]);
const author = scheduleCaller(["analytics:author"], { kind: "person", id: "user-2", onBehalfOf: null });
const stranger = scheduleCaller([], { kind: "person", id: "user-3", onBehalfOf: null });
const otherReader = scheduleCaller(["analytics:read"], { kind: "person", id: "user-4", onBehalfOf: null });
const elsewhere = scheduleCaller(["analytics:read"], { kind: "person", id: "user-5", onBehalfOf: null }, "org-2");
const input: CreateScheduleInput = {
  query: "daily-pages",
  target: "pageViewsDaily",
  cadence: { every: "daily", at: "02:15" },
};

let registry: Schedules;
let schedules: ScheduleStore;
let queries: SavedQueryStore;
let events: AuditEventInput[];
let ids: number;

async function code(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    return error instanceof PithyError ? error.payload.code : String(error);
  }
  return "none";
}

beforeEach(async () => {
  const world = await scheduleDatabase(new DatabaseSync(":memory:"));
  schedules = world.schedules;
  queries = world.queries;
  events = [];
  ids = 0;
  registry = createSchedules({
    schedules,
    queries,
    tables: [pageViews, pageViewsDaily, queryRuns],
    authorPower: "analytics:author",
    emit: async (event) => void events.push(event),
    now: () => NOW,
    newId: () => `0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5c6${ids++}`,
  });
});

describe("creating a schedule", () => {
  test("takes the saved query's power, records the creator as owner, and is audited", async () => {
    const created = await registry.create({ ...input, maxBytesScanned: 500 }, reader);
    expect(created).toMatchObject({
      queryName: "daily-pages",
      target: "pageViewsDaily",
      cadence: "daily",
      offsetMinutes: 135,
      organizationId: "org-1",
      ownerKind: "person",
      ownerId: "user-1",
      ownerOnBehalfOf: null,
      maxBytesScanned: 500,
      status: "active",
      nextWindowStart: new Date("2026-12-01T00:00:00.000Z"),
    });
    expect(await schedules.get(created.id)).toEqual(created);
    expect(events).toEqual([
      expect.objectContaining({
        action: "lakehouse/schedule_created",
        actorType: "user",
        actorId: "user-1",
        resourceType: "lakehouse_schedule",
        resourceId: created.id,
        tenant: "org-1",
      }),
    ]);
  });

  test("an agent acting for a person owns what it creates, with the person beside it", async () => {
    const agent = scheduleCaller(["analytics:read"], { kind: "agent", id: "explorer", onBehalfOf: "user-1" });
    expect(await registry.create(input, agent)).toMatchObject({
      ownerKind: "agent",
      ownerId: "explorer",
      ownerOnBehalfOf: "user-1",
    });
  });

  test("refuses a creator without the power: an author is forbidden, anyone else sees no such query", async () => {
    expect(await code(() => registry.create(input, author))).toBe("auth/forbidden");
    expect(await code(() => registry.create(input, stranger))).toBe("lakehouse/query_not_found");
    expect(await code(() => registry.create({ ...input, query: "absent" }, reader))).toBe("lakehouse/query_not_found");
    expect(await code(() => registry.create(input, scheduleCaller(["analytics:read"], undefined, null)))).toBe(
      "auth/forbidden",
    );
    expect(events).toEqual([]);
  });

  test("refuses a target that is not a declared derived table", async () => {
    expect(await code(() => registry.create({ ...input, target: "pageViews" }, reader))).toBe(
      "lakehouse/invalid_schedule",
    );
    expect(await code(() => registry.create({ ...input, target: "queryRuns" }, reader))).toBe(
      "lakehouse/invalid_schedule",
    );
    expect(await code(() => registry.create({ ...input, target: "nope" }, reader))).toBe("lakehouse/invalid_schedule");
  });

  test("refuses a caller-bound parameter in the arguments, and a ceiling above the saved query's", async () => {
    expect(await code(() => registry.create({ ...input, arguments: { tenantId: "org-2" } }, reader))).toBe(
      "lakehouse/invalid_arguments",
    );
    expect(await code(() => registry.create({ ...input, arguments: { from: "2026-01-01T00:00:00Z" } }, reader))).toBe(
      "lakehouse/invalid_schedule",
    );
    expect(await code(() => registry.create({ ...input, arguments: { nested: { a: 1 } } }, reader))).toBe(
      "lakehouse/invalid_schedule",
    );
    expect(await code(() => registry.create({ ...input, maxBytesScanned: 2_000_000 }, reader))).toBe(
      "lakehouse/invalid_schedule",
    );
  });
});

describe("pausing, resuming and deleting", () => {
  test("the owner pauses without the power, and so does anyone holding it; both audited", async () => {
    const created = await registry.create(input, reader);
    await queries.replace({ ...dailyPagesRecord, power: "analytics:secret" });
    const paused = await registry.pause(created.id, reader);
    expect(paused).toMatchObject({ status: "paused", pausedReason: "paused" });
    expect(events.at(-1)).toMatchObject({ action: "lakehouse/schedule_paused", actorId: "user-1" });
    expect(await code(() => registry.pause(created.id, otherReader))).toBe("lakehouse/schedule_not_found");
  });

  test("resuming takes the power, and the resumer becomes the owner", async () => {
    const created = await registry.create(input, reader);
    await registry.pause(created.id, reader);
    const resumed = await registry.resume(created.id, otherReader);
    expect(resumed).toMatchObject({ status: "active", pausedReason: null, ownerId: "user-4" });
    expect(events.at(-1)).toMatchObject({
      action: "lakehouse/schedule_resumed",
      actorId: "user-4",
      metadata: expect.objectContaining({ previousOwner: "user-1" }),
    });
  });

  test("an owner who lost the power cannot resume, and the refusal is audited", async () => {
    const created = await registry.create(input, reader);
    await registry.pause(created.id, reader);
    const demoted = scheduleCaller([], { kind: "person", id: "user-1", onBehalfOf: null });
    expect(await code(() => registry.resume(created.id, demoted))).toBe("auth/forbidden");
    expect(events.at(-1)).toMatchObject({ action: "lakehouse/schedule_resumed", outcome: "denied" });
    expect((await schedules.get(created.id))?.status).toBe("paused");
  });

  test("deleting takes the power or being the owner, and is audited", async () => {
    const created = await registry.create(input, reader);
    expect(await code(() => registry.remove(created.id, stranger))).toBe("lakehouse/schedule_not_found");
    await registry.remove(created.id, scheduleCaller([], { kind: "person", id: "user-1", onBehalfOf: null }));
    expect(await schedules.get(created.id)).toBeUndefined();
    expect(events.at(-1)).toMatchObject({ action: "lakehouse/schedule_deleted", actorId: "user-1" });
  });

  test("a schedule in another organization is not found", async () => {
    const created = await registry.create(input, reader);
    expect(await code(() => registry.get(created.id, elsewhere))).toBe("lakehouse/schedule_not_found");
    expect(await registry.list(elsewhere)).toEqual([]);
  });

  test("an agent's claimed id makes no one its schedule's owner: the person it acts for has to match", async () => {
    const agent = scheduleCaller(["analytics:read"], { kind: "agent", id: "explorer", onBehalfOf: "user-1" });
    const created = await registry.create(input, agent);
    const spoofed = scheduleCaller([], { kind: "agent", id: "explorer", onBehalfOf: "user-9" });
    expect(await registry.list(spoofed)).toEqual([]);
    expect(await code(() => registry.get(created.id, spoofed))).toBe("lakehouse/schedule_not_found");
    expect(await code(() => registry.pause(created.id, spoofed))).toBe("lakehouse/schedule_not_found");
    expect(await code(() => registry.remove(created.id, spoofed))).toBe("lakehouse/schedule_not_found");
    expect((await schedules.get(created.id))?.status).toBe("active");
    const itself = scheduleCaller([], { kind: "agent", id: "explorer", onBehalfOf: "user-1" });
    expect((await registry.pause(created.id, itself)).status).toBe("paused");
  });

  test("lists the schedules the caller holds the power for, or owns", async () => {
    const created = await registry.create(input, reader);
    expect((await registry.list(otherReader)).map((each) => each.id)).toEqual([created.id]);
    expect(await registry.list(stranger)).toEqual([]);
  });
});

describe("a schedule declared in code", () => {
  const owner = scheduleCaller(["analytics:read", "analytics:author"]);

  test("cannot be created by any caller: input naming a system job is refused, and nothing is written", async () => {
    for (const named of [{ systemJob: "daily-rollup" }, { systemJobs: { "daily-rollup": {} } }]) {
      expect(await code(() => registry.create({ ...input, ...named } as CreateScheduleInput, owner))).toBe(
        "lakehouse/invalid_schedule",
      );
    }
    expect(await schedules.list("org-1")).toEqual([]);
    expect(events).toEqual([]);
  });

  test("is none of a caller's: list leaves it out, and every read and act on it is the 404", async () => {
    const created = await registry.create(input, owner);
    const system = {
      ...created,
      id: "0b6f7c1e-5f0e-4c8e-9a51-1c2f3a4b5cff",
      ownerKind: "system" as const,
      ownerId: "system",
      materialization: "allTenantsPages",
      systemJob: "daily-rollup",
    };
    await schedules.putSystem(system);
    expect((await registry.list(owner)).map((each) => each.id)).toEqual([created.id]);
    for (const act of [
      () => registry.get(system.id, owner),
      () => registry.pause(system.id, owner),
      () => registry.resume(system.id, owner),
      () => registry.remove(system.id, owner),
      () => registry.stats(system.id, {}, owner),
    ]) {
      expect(await code(act)).toBe("lakehouse/schedule_not_found");
    }
    expect(await schedules.get(system.id)).toEqual(system);
  });
});
