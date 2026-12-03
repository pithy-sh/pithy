// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { SystemSchedulesConfig } from "../config/config";
import type { ScheduleArguments, ScheduleRecord } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import { type LakehouseDefinition, type LakehouseMaterialization, materializationOf } from "../define/lakehouse";
import { LakehouseInvalidConfigError } from "../error/errors";
import { reviveParams, takesDate } from "../ops/run";
import { type Cadence, latestDueStart, offsetMinutes, PERIOD_MS, type ScheduleWindow } from "./cadence";
import { DEFAULT_WINDOW, type WindowParameters } from "./check";

/** The owner id a schedule declared in code is stored under. */
export const SYSTEM_OWNER = "system";

/** One schedule `lakehouse({ schedules })` declares, resolved against the lakehouse saved queries read. */
export interface SystemSchedule {
  /** The lakehouse it runs on, by name: with its name, its identity, so two lakehouses on one database keep two rows. */
  readonly lakehouse: string;
  readonly name: string;
  /** The materialization each run runs, and the derived table it writes. */
  readonly declared: LakehouseMaterialization;
  readonly cadence: Cadence;
  readonly offsetMinutes: number;
  /** The materialization's date parameters each run binds to its window. */
  readonly window: WindowParameters;
  /** Fixed values for its other parameters, as JSON carries them. */
  readonly arguments: ScheduleArguments;
  /** The system job the materialization names, or null when it names none. */
  readonly systemJob: string | null;
}

function refuse(name: string, message: string, action: string): never {
  throw new LakehouseInvalidConfigError({ message: `Schedule ${name}: ${message}`, action });
}

/** A whole period of the cadence, as a run binds it: the first one on a Monday, so a weekly window starts on its day. */
function samplePeriod(cadence: Cadence): ScheduleWindow {
  const start = new Date("2024-01-01T00:00:00.000Z");
  return { start, end: new Date(start.getTime() + PERIOD_MS[cadence]) };
}

/** A run's parameters: the fixed arguments, dates revived, and the window bound to its two date parameters. */
export function systemRunParams(schedule: SystemSchedule, span: ScheduleWindow): Record<string, unknown> {
  const params = schedule.declared.materialization.params;
  const fixed = reviveParams(params, schedule.arguments) as Record<string, unknown>;
  return { ...fixed, [schedule.window.from]: span.start, [schedule.window.to]: span.end };
}

/**
 * Hold one declared schedule to what a run needs of its materialization: two distinct date parameters for the window,
 * arguments that leave them out and that the parameters' Zod object takes, and a window that covers exactly the period
 * a run binds, so a settled window is the one written.
 */
function check(schedule: SystemSchedule): void {
  const { name, window } = schedule;
  const { materialization } = schedule.declared;
  const shape = materialization.params.shape as Record<string, unknown>;
  if (window.from === window.to) refuse(name, "the window's two parameters must differ.", "Name two parameters.");
  for (const parameter of [window.from, window.to]) {
    if (!takesDate(shape[parameter])) {
      refuse(
        name,
        `${materialization.name} takes no date parameter ${parameter} for the window.`,
        "Name its date parameters in window: { from, to }, or declare them as z.date() on the materialization.",
      );
    }
    if (Object.hasOwn(schedule.arguments, parameter)) {
      refuse(name, `${parameter} is the window's. Each run binds it.`, "Leave it out of the arguments.");
    }
  }
  const span = samplePeriod(schedule.cadence);
  const parsed = materialization.params.safeParse(systemRunParams(schedule, span));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    refuse(
      name,
      `${materialization.name} refuses its arguments at ${issue?.path.join(".") || "the top"}: ${issue?.message ?? "invalid"}.`,
      "Give every other parameter a fixed value in arguments.",
    );
  }
  const covered = materialization.window(parsed.data);
  if (covered.from?.getTime() !== span.start.getTime() || covered.to?.getTime() !== span.end.getTime()) {
    refuse(
      name,
      `${materialization.name}'s window is not the period a run binds, so the run would write a window it does not settle.`,
      "Return { from, to } from window() as the parameters give them.",
    );
  }
}

/**
 * Resolve the schedules `lakehouse({ schedules })` declares against the lakehouse saved queries read, which must
 * declare `schedules: true`: each one's materialization, target and window, refused at config time when any of them
 * cannot run. The lakehouse is the one `lakehouse()` serves, its system jobs attached and checked against each
 * materialization already.
 */
export function resolveSystemSchedules(
  declared: SystemSchedulesConfig,
  definition: LakehouseDefinition | undefined,
): SystemSchedule[] {
  const entries = Object.entries(declared);
  if (entries.length === 0) return [];
  const [first] = entries[0] as [string, unknown];
  if (definition === undefined) {
    refuse(
      first,
      "a schedule declared in code runs through saved queries' schedule store, and saved queries are off.",
      "Turn on lakehouse({ queries }) on a lakehouse that declares schedules: true.",
    );
  }
  if (definition.schedules !== true) {
    refuse(
      first,
      `the ${definition.name} lakehouse does not declare schedules: true, so nothing runs a schedule.`,
      `Declare schedules: true on defineLakehouse({ name: "${definition.name}" }) and rotate runtime.`,
    );
  }
  return entries.map(([name, config]) => {
    const found = materializationOf(definition, config.materialization);
    if (found === undefined) {
      refuse(
        name,
        `the ${definition.name} lakehouse declares no materialization named ${config.materialization}.`,
        "Declare it in defineLakehouse({ materializations }).",
      );
    }
    const schedule: SystemSchedule = {
      lakehouse: definition.name,
      name,
      declared: found,
      cadence: config.cadence.every,
      offsetMinutes: offsetMinutes(config.cadence),
      window: config.window ?? DEFAULT_WINDOW,
      arguments: config.arguments,
      systemJob: found.materialization.systemJob ?? null,
    };
    check(schedule);
    return schedule;
  });
}

/**
 * A declared schedule's id: a UUID from its lakehouse and its name, version 8, the same on every Worker and every tick,
 * so two ticks writing one lakehouse's schedule write one row, and two lakehouses on one database that give a schedule
 * the same name write two. The lakehouse name is JSON-quoted, so no pair of names spells another pair's input.
 */
export async function systemScheduleId(lakehouse: string, name: string): Promise<string> {
  const input = `pithy-lakehouse-schedule:${JSON.stringify(lakehouse)}:${name}`;
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input))).slice(0, 16);
  digest[6] = ((digest[6] as number) & 0x0f) | 0x80;
  digest[8] = ((digest[8] as number) & 0x3f) | 0x80;
  const hex = [...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The declared schedule a system row is, matched by its lakehouse and its name, or undefined when none declares it. */
export function declaredFor(schedules: readonly SystemSchedule[], row: ScheduleRecord): SystemSchedule | undefined {
  return schedules.find((schedule) => schedule.lakehouse === row.lakehouse && schedule.name === row.queryName);
}

/** The fields of a system row that come from its declaration. A row whose fields all match needs no write. */
function declaredFields(schedule: SystemSchedule) {
  return {
    queryName: schedule.name,
    target: schedule.declared.into.name,
    cadence: schedule.cadence,
    offsetMinutes: schedule.offsetMinutes,
    windowFrom: schedule.window.from,
    windowTo: schedule.window.to,
    arguments: schedule.arguments,
    materialization: schedule.declared.materialization.name,
    systemJob: schedule.systemJob,
    lakehouse: schedule.lakehouse,
  };
}

/**
 * Write the declared schedules as rows owned by the system. A new row runs from the latest period due. A row whose
 * declaration changed is rewritten, and a changed cadence or offset moves its next window to the latest period due
 * under the new one; a window already in the ledger keeps its row, so none runs twice. A system row this Worker does
 * not declare is left as it is: Workers sharing the database may declare different schedules, and a tick runs only
 * the ones its own Worker declares. A row no request created is the only kind this touches, and only the rows of the
 * lakehouses declared are read: another lakehouse's schedule of the same name is another row.
 */
export async function reconcileSystemSchedules(
  store: ScheduleStore,
  schedules: readonly SystemSchedule[],
  now: Date,
): Promise<void> {
  const existing = new Map<string, ScheduleRecord>();
  for (const lakehouse of new Set(schedules.map((schedule) => schedule.lakehouse))) {
    for (const row of await store.system(lakehouse)) existing.set(row.id, row);
  }
  for (const schedule of schedules) {
    const id = await systemScheduleId(schedule.lakehouse, schedule.name);
    const fields = declaredFields(schedule);
    const row = existing.get(id);
    if (row !== undefined && JSON.stringify(fields) === JSON.stringify(pick(row))) continue;
    const moved = row === undefined || row.cadence !== schedule.cadence || row.offsetMinutes !== schedule.offsetMinutes;
    const record: ScheduleRecord = {
      id,
      ...fields,
      organizationId: "",
      ownerKind: "system",
      ownerId: SYSTEM_OWNER,
      ownerOnBehalfOf: null,
      maxBytesScanned: null,
      status: "active",
      pausedReason: null,
      pausedAt: null,
      nextWindowStart: moved ? latestDueStart(schedule.cadence, schedule.offsetMinutes, now) : row.nextWindowStart,
      createdAt: row?.createdAt ?? now,
      updatedAt: now,
    };
    await store.putSystem(record);
  }
}

function pick(row: ScheduleRecord): ReturnType<typeof declaredFields> {
  return {
    queryName: row.queryName,
    target: row.target,
    cadence: row.cadence,
    offsetMinutes: row.offsetMinutes,
    windowFrom: row.windowFrom,
    windowTo: row.windowTo,
    arguments: row.arguments,
    materialization: row.materialization ?? "",
    systemJob: row.systemJob,
    lakehouse: row.lakehouse ?? "",
  };
}
