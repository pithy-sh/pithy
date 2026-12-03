// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import { ForbiddenError } from "@pithy-sh/core/src/error/pithyError";
import type { Kysely } from "kysely";
import { type LakehouseAuditAction, LakehouseAuditActions, recordScheduleAction } from "../audit/actions";
import type { SavedQueryRecord } from "../data/records";
import { isOwner, isSystemSchedule, ScheduleArguments, type ScheduleRecord } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import type { SavedQueryStore } from "../data/store";
import { namedSystemJob, SYSTEM_JOB_REFUSAL } from "../define/systemJobs";
import {
  LakehouseInvalidScheduleError,
  LakehouseQueryNotFoundError,
  LakehouseScheduleNotFoundError,
} from "../error/errors";
import type { AnyTables } from "../queries/compile";
import type { QueryCaller } from "../queries/registry";
import { foldStats, type RunStats, type RunWindow, statsQuery } from "../queries/stats";
import { type CadenceInput, latestDueStart, offsetMinutes } from "./cadence";
import {
  checkScheduledQuery,
  DEFAULT_WINDOW,
  runValues,
  scheduleCeiling,
  scheduleTarget,
  type WindowParameters,
} from "./check";

/** What creating a schedule takes. */
export interface CreateScheduleInput {
  /** The saved query each run runs, by name. */
  readonly query: string;
  /** The derived table each run writes, by its name in the lakehouse. */
  readonly target: string;
  readonly cadence: CadenceInput;
  /** The timestamp parameters each run binds to its window. `from` and `to` by default. */
  readonly window?: WindowParameters;
  /** Fixed arguments for every other parameter the caller supplies. Never the window's, never a caller-bound one. */
  readonly arguments?: Record<string, unknown>;
  /** A ceiling of the schedule's own, at or below the saved query's. */
  readonly maxBytesScanned?: number | null;
}

/** How the schedule registry is configured. */
export interface SchedulesOptions {
  readonly schedules: ScheduleStore;
  readonly queries: SavedQueryStore;
  /** The tables of the lakehouse saved queries read: a schedule's target is one of its derived tables. */
  readonly tables: readonly Table[];
  /** The power that authors saved queries. A creator holding neither it nor the query's power gets the 404. */
  readonly authorPower: string;
  readonly emit: AuditEmit;
  /** The lakehouse's Kysely, for the run log a schedule's stats are read from. Built on first use. */
  readonly db?: () => Kysely<AnyTables>;
  readonly now?: () => Date;
  readonly newId?: () => string;
}

/** Creating, reading, pausing, resuming and deleting schedules, each checked and audited. */
export interface Schedules {
  create(input: CreateScheduleInput, caller: QueryCaller): Promise<ScheduleRecord>;
  /** Every schedule of the caller's organization it may see: one whose saved query's power it holds, or its own. */
  list(caller: QueryCaller): Promise<ScheduleRecord[]>;
  get(id: string, caller: QueryCaller): Promise<ScheduleRecord>;
  pause(id: string, caller: QueryCaller): Promise<ScheduleRecord>;
  resume(id: string, caller: QueryCaller): Promise<ScheduleRecord>;
  remove(id: string, caller: QueryCaller): Promise<void>;
  /** A schedule's runs, bytes scanned and rows written, read from the run log. */
  stats(id: string, window: RunWindow, caller: QueryCaller): Promise<RunStats>;
}

/** The id a `bind: "caller"` parameter takes when the creator runs: the person an agent acts for, or its own. */
function boundId(caller: QueryCaller): string {
  return caller.principal.onBehalfOf ?? caller.principal.id;
}

/**
 * The schedule registry. Every check lives here, so code in the Worker calling it with an agent principal is held to
 * exactly what an HTTP caller is. Creating and resuming take the saved query's power; pausing and deleting take the
 * power or being the owner. A schedule belongs to the organization it was created in, and a caller acting for another
 * gets the 404 a missing one gets. A schedule declared in code is none of theirs: no caller creates one, and every
 * read, pause, resume, delete and stats of one is the 404 a missing one gets.
 */
export function createSchedules(options: SchedulesOptions): Schedules {
  const now = options.now ?? (() => new Date());
  const newId = options.newId ?? (() => crypto.randomUUID());

  const audit = (
    action: LakehouseAuditAction,
    caller: QueryCaller,
    schedule: ScheduleRecord,
    facts: Record<string, string | number | boolean | null> = {},
    outcome: "success" | "denied" = "success",
  ) =>
    recordScheduleAction(options.emit, {
      action,
      outcome,
      actor: caller.principal,
      schedule: schedule.id,
      query: schedule.queryName,
      tenant: schedule.organizationId,
      facts,
    });

  function organizationOf(caller: QueryCaller, what: string): string {
    if (caller.organizationId !== null) return caller.organizationId;
    throw new ForbiddenError({
      message: "No organization is in force.",
      detail: `${caller.principal.kind} ${caller.principal.id} asked to ${what} acting for no organization`,
    });
  }

  function requirePower(record: SavedQueryRecord, caller: QueryCaller, what: string): void {
    if (caller.roleAllows(record.power)) return;
    throw new ForbiddenError({
      message: `Your role does not allow \`${record.power}\`.`,
      detail: `${caller.principal.kind} ${caller.principal.id} asked to ${what} without ${record.power}`,
    });
  }

  /** A schedule the caller may see, with its saved query when the query still exists. */
  async function find(
    id: string,
    caller: QueryCaller,
  ): Promise<{ schedule: ScheduleRecord; record: SavedQueryRecord | undefined }> {
    const schedule = await options.schedules.get(id);
    const missing = (why: string) => new LakehouseScheduleNotFoundError({ detail: `${id}: ${why}` });
    if (schedule === undefined) throw missing("no such schedule");
    if (isSystemSchedule(schedule)) throw missing("declared in code, owned by the system");
    if (schedule.organizationId !== caller.organizationId) throw missing("in another organization");
    const record = await options.queries.get(schedule.queryName);
    const holds = record !== undefined && caller.roleAllows(record.power);
    if (!holds && !isOwner(schedule, caller.principal)) {
      throw missing(`${caller.principal.id} neither owns it nor holds its saved query's power`);
    }
    return { schedule, record };
  }

  async function reread(id: string): Promise<ScheduleRecord> {
    const found = await options.schedules.get(id);
    if (found === undefined) throw new LakehouseScheduleNotFoundError({ detail: `${id}: deleted meanwhile` });
    return found;
  }

  return {
    async create(input, caller) {
      const named = namedSystemJob(input);
      if (named !== undefined) {
        throw new LakehouseInvalidScheduleError({
          message: SYSTEM_JOB_REFUSAL,
          detail: `${caller.principal.kind} ${caller.principal.id} asked to create a schedule naming ${named}`,
        });
      }
      const organizationId = organizationOf(caller, "create a schedule");
      const record = await options.queries.get(input.query);
      if (record === undefined || !(caller.roleAllows(record.power) || caller.roleAllows(options.authorPower))) {
        throw new LakehouseQueryNotFoundError({
          detail: `${input.query}: ${record === undefined ? "no such record" : "the creator may neither run nor author it"}`,
        });
      }
      requirePower(record, caller, `schedule ${record.name}`);
      const target = scheduleTarget(options.tables, input.target);
      const window = input.window ?? DEFAULT_WINDOW;
      checkScheduledQuery(record, target, window);
      const stored = ScheduleArguments.safeParse(input.arguments ?? {});
      if (!stored.success) {
        throw new LakehouseInvalidScheduleError({
          message: "Each argument is a string, a number or a boolean. Send a timestamp as its ISO-8601 string.",
          detail: stored.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
        });
      }
      const at = now();
      const offset = offsetMinutes(input.cadence);
      const first = latestDueStart(input.cadence.every, offset, at);
      runValues(record, window, stored.data, { start: first, end: at }, { id: boundId(caller), organizationId });
      const ceiling = scheduleCeiling(record, input.maxBytesScanned);
      const schedule: ScheduleRecord = {
        id: newId(),
        queryName: record.name,
        target: target.name,
        cadence: input.cadence.every,
        offsetMinutes: offset,
        windowFrom: window.from,
        windowTo: window.to,
        arguments: stored.data,
        organizationId,
        ownerKind: caller.principal.kind,
        ownerId: caller.principal.id,
        ownerOnBehalfOf: caller.principal.kind === "agent" ? caller.principal.onBehalfOf : null,
        maxBytesScanned: ceiling,
        status: "active",
        pausedReason: null,
        pausedAt: null,
        nextWindowStart: first,
        materialization: null,
        systemJob: null,
        lakehouse: null,
        createdAt: at,
        updatedAt: at,
      };
      await options.schedules.insert(schedule);
      await audit(LakehouseAuditActions.scheduleCreated, caller, schedule, {
        target: schedule.target,
        cadence: schedule.cadence,
        offsetMinutes: schedule.offsetMinutes,
        ceiling,
      });
      return schedule;
    },

    async list(caller) {
      if (caller.organizationId === null) return [];
      const all = await options.schedules.list(caller.organizationId);
      const powers = new Map<string, string | undefined>();
      const visible: ScheduleRecord[] = [];
      for (const schedule of all) {
        if (!powers.has(schedule.queryName)) {
          powers.set(schedule.queryName, (await options.queries.get(schedule.queryName))?.power);
        }
        const power = powers.get(schedule.queryName);
        if ((power !== undefined && caller.roleAllows(power)) || isOwner(schedule, caller.principal)) {
          visible.push(schedule);
        }
      }
      return visible;
    },

    async get(id, caller) {
      return (await find(id, caller)).schedule;
    },

    async pause(id, caller) {
      const { schedule } = await find(id, caller);
      if (schedule.status === "paused") return schedule;
      await options.schedules.pause(id, "paused", now());
      await audit(LakehouseAuditActions.schedulePaused, caller, schedule, { reason: "paused" });
      return reread(id);
    },

    async resume(id, caller) {
      const { schedule, record } = await find(id, caller);
      if (record === undefined) {
        throw new LakehouseInvalidScheduleError({
          message: `${schedule.queryName} no longer exists, so the schedule cannot run. Delete it.`,
          detail: `resume of ${id}: saved query ${schedule.queryName} is gone`,
        });
      }
      if (!caller.roleAllows(record.power)) {
        await audit(LakehouseAuditActions.scheduleResumed, caller, schedule, { power: record.power }, "denied");
        requirePower(record, caller, `resume schedule ${id}`);
      }
      await options.schedules.resume(id, caller.principal, now());
      await audit(LakehouseAuditActions.scheduleResumed, caller, schedule, {
        previousOwner: schedule.ownerId,
        previousReason: schedule.pausedReason,
      });
      return reread(id);
    },

    async remove(id, caller) {
      const { schedule } = await find(id, caller);
      if (!(await options.schedules.remove(id))) {
        throw new LakehouseScheduleNotFoundError({ detail: `${id}: deleted meanwhile` });
      }
      await audit(LakehouseAuditActions.scheduleDeleted, caller, schedule);
    },

    async stats(id, window, caller) {
      await find(id, caller);
      if (options.db === undefined) {
        throw new LakehouseInvalidScheduleError({ detail: "the schedule registry was built with no run log to read" });
      }
      const rows = (await statsQuery(options.db(), { schedule: id }, window).execute()) as Record<string, unknown>[];
      return foldStats(rows);
    },
  };
}
