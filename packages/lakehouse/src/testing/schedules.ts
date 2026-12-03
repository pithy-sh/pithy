// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Kysely } from "kysely";
import type { SavedQueryRecord } from "../data/records";
import { type ScheduleStore, scheduleStore } from "../data/scheduleStore";
import { type SavedQueryStore, savedQueryStore } from "../data/store";
import { type D1Binding, type LakehouseDatabase, lakehouseDatabase } from "../data/tables";
import { type WindowLedger, windowLedger } from "../data/windowLedger";
import { lakehouse_0001_init } from "../migrations/0001_init";
import { lakehouse_0002_system_schedules } from "../migrations/0002_system_schedules";
import { ParameterDeclarations } from "../queries/declarations";
import type { QueryCaller } from "../queries/registry";
import { QuerySpec } from "../queries/spec";
import { type SqliteConnection, sqliteD1 } from "./d1";

/**
 * A daily per-tenant, per-page rollup as a saved query: page views over a window, one organization's, grouped by page,
 * with the window's start returned as the day. Its rows are what `pageViewsDaily` in `@pithy-sh/basin`'s example
 * tables takes.
 */
export const dailyPagesRecord: SavedQueryRecord = {
  name: "daily-pages",
  purpose: "Each page's views and visits on one day, for one site.",
  power: "analytics:read",
  query: QuerySpec.parse({
    from: "pageViews",
    select: [
      { kind: "column", column: "tenantId" },
      { kind: "column", column: "page" },
      { kind: "parameter", param: "from", as: "day" },
      { kind: "aggregate", fn: "count", as: "views" },
      { kind: "aggregate", fn: "countDistinct", column: "sessionId", as: "sessions" },
    ],
    where: [
      { column: "tenantId", op: "=", value: { param: "tenantId" } },
      { column: "occurredAt", op: ">=", value: { param: "from" } },
      { column: "occurredAt", op: "<", value: { param: "to" } },
    ],
    groupBy: ["tenantId", "page"],
  }),
  parameters: ParameterDeclarations.parse({
    tenantId: { type: "string", description: "The site.", bind: "organization" },
    from: { type: "timestamp", description: "The window's first instant." },
    to: { type: "timestamp", description: "The instant after the window." },
  }),
  maxBytesScanned: 1_000_000,
  createdByKind: "person",
  createdById: "user-1",
  createdOnBehalfOf: null,
  createdAt: new Date("2026-11-01T00:00:00.000Z"),
  updatedAt: new Date("2026-11-01T00:00:00.000Z"),
};

/** A caller in `org-1` holding `powers`. */
export function scheduleCaller(
  powers: readonly string[],
  principal: QueryCaller["principal"] = { kind: "person", id: "user-1", onBehalfOf: null },
  organizationId: string | null = "org-1",
): QueryCaller {
  return { principal, organizationId, roleAllows: (power) => organizationId !== null && powers.includes(power) };
}

/** A migrated D1, its Kysely, and the stores over it, with the rollup saved. */
export interface ScheduleDatabase {
  readonly d1: D1Binding;
  readonly db: LakehouseDatabase;
  readonly queries: SavedQueryStore;
  readonly schedules: ScheduleStore;
  readonly windows: WindowLedger;
}

/** A migrated D1 over a SQLite connection, with the stores over it and the rollup saved. */
export async function scheduleDatabase(connection: SqliteConnection): Promise<ScheduleDatabase> {
  const d1 = sqliteD1(connection);
  const db = lakehouseDatabase(d1);
  await lakehouse_0001_init.up(db as unknown as Kysely<unknown>);
  await lakehouse_0002_system_schedules.up(db as unknown as Kysely<unknown>);
  const queries = savedQueryStore(db);
  await queries.insert(dailyPagesRecord);
  return { d1, db, queries, schedules: scheduleStore(db), windows: windowLedger(d1) };
}

/**
 * Open one window of a schedule in the ledger, leaving its next window where it is, and claim it as a tick does
 * before it starts the claim's run. The window's first attempt is 1.
 */
export async function claimWindow(
  world: Pick<ScheduleDatabase, "schedules" | "windows">,
  scheduleId: string,
  start: Date,
  end: Date,
): Promise<void> {
  const cursor = (await world.schedules.get(scheduleId))?.nextWindowStart ?? start;
  await world.windows.discover(scheduleId, cursor, cursor, [{ start, end, skippedPeriods: null }], start);
  await world.windows.claim(scheduleId, start, 0, null, start);
}
