// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { QueryPrincipal } from "./identity";
import { type PauseReason, ScheduleRecord } from "./schedule";
import { type LakehouseDatabase, SCHEDULES_TABLE } from "./tables";

/** The schedule table's reads and writes. Every row is decoded through its Zod object on the way out. */
export interface ScheduleStore {
  get(id: string): Promise<ScheduleRecord | undefined>;
  /** Every schedule of one organization a person or an agent created, oldest first. Never a system schedule. */
  list(organizationId: string): Promise<ScheduleRecord[]>;
  /** Every schedule declared in code for one lakehouse, owned by the system, oldest first. */
  system(lakehouse: string): Promise<ScheduleRecord[]>;
  /** Write a schedule declared in code: insert it, or replace the row with its id. */
  putSystem(record: ScheduleRecord): Promise<void>;
  /** Every schedule that runs, oldest first: what a tick reads. */
  active(): Promise<ScheduleRecord[]>;
  insert(record: ScheduleRecord): Promise<void>;
  /** Pause a running schedule with the reason. Whether it was running. */
  pause(id: string, reason: PauseReason, at: Date): Promise<boolean>;
  /** Resume a schedule, making `owner` its owner. Whether there was one to resume. */
  resume(id: string, owner: QueryPrincipal, at: Date): Promise<boolean>;
  /** Delete a schedule, and its windows with it through the foreign key. Whether one was there. */
  remove(id: string): Promise<boolean>;
  /** Every schedule a person owns, or an agent owns on their behalf. */
  ownedBy(userId: string): Promise<ScheduleRecord[]>;
  /**
   * Replace a person's id as owner with `pseudonym`, and pause each schedule they owned, or an agent owned for them.
   * How many changed.
   */
  pseudonymizeOwner(userId: string, pseudonym: string, at: Date): Promise<number>;
}

export function scheduleStore(db: LakehouseDatabase): ScheduleStore {
  const decode = (rows: readonly unknown[]) => rows.map((row) => ScheduleRecord.parse(row));
  return {
    async get(id) {
      const row = await db.selectFrom(SCHEDULES_TABLE).selectAll().where("id", "=", id).executeTakeFirst();
      return row === undefined ? undefined : ScheduleRecord.parse(row);
    },

    async list(organizationId) {
      return decode(
        await db
          .selectFrom(SCHEDULES_TABLE)
          .selectAll()
          .where("organizationId", "=", organizationId)
          .where("ownerKind", "!=", "system")
          .orderBy("createdAt")
          .orderBy("id")
          .execute(),
      );
    },

    async system(lakehouse) {
      return decode(
        await db
          .selectFrom(SCHEDULES_TABLE)
          .selectAll()
          .where("ownerKind", "=", "system")
          .where("lakehouse", "=", lakehouse)
          .orderBy("createdAt")
          .orderBy("id")
          .execute(),
      );
    },

    async putSystem(record) {
      const row = ScheduleRecord.encode(record);
      const { id: _id, createdAt: _createdAt, ...replaced } = row;
      await db
        .insertInto(SCHEDULES_TABLE)
        .values(row)
        .onConflict((conflict) =>
          conflict.column("id").doUpdateSet(replaced).where(`${SCHEDULES_TABLE}.ownerKind`, "=", "system"),
        )
        .execute();
    },

    async active() {
      return decode(
        await db
          .selectFrom(SCHEDULES_TABLE)
          .selectAll()
          .where("status", "=", "active")
          .orderBy("createdAt")
          .orderBy("id")
          .execute(),
      );
    },

    async insert(record) {
      await db.insertInto(SCHEDULES_TABLE).values(ScheduleRecord.encode(record)).execute();
    },

    async pause(id, reason, at) {
      const result = await db
        .updateTable(SCHEDULES_TABLE)
        .set({ status: "paused", pausedReason: reason, pausedAt: at.getTime(), updatedAt: at.getTime() })
        .where("id", "=", id)
        .where("status", "=", "active")
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async resume(id, owner, at) {
      const result = await db
        .updateTable(SCHEDULES_TABLE)
        .set({
          status: "active",
          pausedReason: null,
          pausedAt: null,
          ownerKind: owner.kind,
          ownerId: owner.id,
          ownerOnBehalfOf: owner.kind === "agent" ? owner.onBehalfOf : null,
          updatedAt: at.getTime(),
        })
        .where("id", "=", id)
        .executeTakeFirst();
      return Number(result.numUpdatedRows) > 0;
    },

    async remove(id) {
      const result = await db.deleteFrom(SCHEDULES_TABLE).where("id", "=", id).executeTakeFirst();
      return Number(result.numDeletedRows) > 0;
    },

    async ownedBy(userId) {
      return decode(
        await db
          .selectFrom(SCHEDULES_TABLE)
          .selectAll()
          .where((eb) =>
            eb.or([
              eb.and([eb("ownerKind", "=", "person"), eb("ownerId", "=", userId)]),
              eb("ownerOnBehalfOf", "=", userId),
            ]),
          )
          .orderBy("createdAt")
          .orderBy("id")
          .execute(),
      );
    },

    async pseudonymizeOwner(userId, pseudonym, at) {
      const paused = { status: "paused" as const, pausedReason: "owner_purged" as const, pausedAt: at.getTime() };
      const people = await db
        .updateTable(SCHEDULES_TABLE)
        .set({ ownerId: pseudonym, ...paused, updatedAt: at.getTime() })
        .where("ownerKind", "=", "person")
        .where("ownerId", "=", userId)
        .executeTakeFirst();
      const agents = await db
        .updateTable(SCHEDULES_TABLE)
        .set({ ownerOnBehalfOf: pseudonym, ...paused, updatedAt: at.getTime() })
        .where("ownerOnBehalfOf", "=", userId)
        .executeTakeFirst();
      return Number(people.numUpdatedRows) + Number(agents.numUpdatedRows);
    },
  };
}
