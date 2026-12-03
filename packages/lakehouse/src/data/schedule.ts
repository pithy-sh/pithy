// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteDate, sqliteJson } from "@pithy-sh/core/src/data/codecs";
import { z } from "zod";
import { Cadence } from "../schedules/cadence";
import { PrincipalKind, QueryName, type QueryPrincipal } from "./identity";

/** Whether a schedule runs. */
export const ScheduleStatus = z
  .enum(["active", "paused"])
  .describe("Whether a schedule runs (`active`) or is held until someone with the power resumes it (`paused`).");
export type ScheduleStatus = z.infer<typeof ScheduleStatus>;

/** Why a schedule was paused. */
export const PauseReason = z
  .enum([
    "paused",
    "owner_lacks_power",
    "owner_not_member",
    "owner_inactive",
    "organization_inactive",
    "agent_revoked",
    "owner_purged",
    "query_deleted",
  ])
  .describe(
    "Why a schedule was paused: by a person (`paused`), or by a run that found its owner without the saved query's power (`owner_lacks_power`), no longer a member (`owner_not_member`), with a deleted or suspended account (`owner_inactive`), in a suspended organization (`organization_inactive`), an agent revoked (`agent_revoked`), an owner erased by the account purge (`owner_purged`), or its saved query deleted (`query_deleted`).",
  );
export type PauseReason = z.infer<typeof PauseReason>;

/** A value a schedule binds to a parameter, as JSON carries it: a timestamp is its ISO-8601 string. */
const ArgumentValue = z
  .union([z.string(), z.number(), z.boolean()])
  .describe("One argument, as JSON carries it. A timestamp is its ISO-8601 string.");

/** The arguments a schedule binds on every run, by parameter name. */
export const ScheduleArguments = z
  .record(z.string().describe("A declared parameter's name."), ArgumentValue)
  .describe("The fixed arguments every run binds. The window and caller-bound parameters are never among them.");
export type ScheduleArguments = z.infer<typeof ScheduleArguments>;

/** One schedule: the row in `pithy_lakehouse_schedules`. */
export const ScheduleRecord = z
  .object({
    id: z.uuid().describe("The schedule's id, a random UUID, and the primary key."),
    queryName: QueryName.describe("The saved query each run runs."),
    target: z
      .string()
      .min(1)
      .max(64)
      .describe("The derived table each run writes its window into, by its name in the lakehouse."),
    cadence: Cadence.describe("How often it runs."),
    offsetMinutes: z
      .int()
      .min(0)
      .describe("Minutes into each period the run starts. For weekly, counted from Monday 00:00 UTC."),
    windowFrom: z.string().describe("The timestamp parameter a run binds to its window's first instant."),
    windowTo: z.string().describe("The timestamp parameter a run binds to the instant after its window."),
    arguments: sqliteJson(ScheduleArguments).describe("The fixed arguments every run binds, stored as JSON."),
    organizationId: z.string().describe("The organization the schedule runs for: every run's tenant."),
    ownerKind: PrincipalKind.describe("Whether a person or an agent owns it."),
    ownerId: z.string().describe("Who owns it: a person's user id, or an agent's id. Each run runs as them."),
    ownerOnBehalfOf: z
      .string()
      .nullable()
      .describe("For an agent owner, the person it acted for, whose power each run checks. Null otherwise."),
    maxBytesScanned: z
      .int()
      .nullable()
      .describe("A ceiling of the schedule's own, never above the saved query's. Null for the saved query's alone."),
    status: ScheduleStatus.describe("Whether it runs."),
    pausedReason: PauseReason.nullable().describe("Why it was paused, or null while it runs."),
    pausedAt: SQLiteDate.nullable().describe("When it was paused, or null while it runs."),
    nextWindowStart: SQLiteDate.describe(
      "The start of the first window no tick has found due yet. Every window before it is in the window ledger, or was pruned from it once settled.",
    ),
    createdAt: SQLiteDate.describe("When it was created."),
    updatedAt: SQLiteDate.describe("When it last changed."),
  })
  .describe("A schedule: a saved query run into a derived table on a cadence, as its owner, within its ceiling.");
export type ScheduleRecord = z.output<typeof ScheduleRecord>;

/** The schedule's owner, as a principal. */
export function ownerOf(record: ScheduleRecord): QueryPrincipal {
  return { kind: record.ownerKind, id: record.ownerId, onBehalfOf: record.ownerOnBehalfOf };
}

/**
 * Whether a principal is a schedule's owner: the same kind and id, and for an agent, acting for the same person. An
 * agent's id is self-asserted, so it is the person it acts for, who signed in, that makes an agent claim the owner.
 */
export function isOwner(record: ScheduleRecord, principal: QueryPrincipal): boolean {
  if (record.ownerKind !== principal.kind || record.ownerId !== principal.id) return false;
  return (
    record.ownerKind !== "agent" || (record.ownerOnBehalfOf !== null && record.ownerOnBehalfOf === principal.onBehalfOf)
  );
}
