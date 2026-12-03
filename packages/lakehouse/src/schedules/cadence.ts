// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/** How often a schedule runs: once an hour, a day or a week, each over the period before it, in UTC. */
export const Cadence = z
  .enum(["hourly", "daily", "weekly"])
  .describe(
    "How often a schedule runs: `hourly`, `daily` or `weekly`. Each run covers the whole UTC period before it: `daily` covers yesterday, 00:00 to 24:00 UTC.",
  );
export type Cadence = z.infer<typeof Cadence>;

/** The day a weekly schedule runs on. */
export const Weekday = z
  .enum(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"])
  .describe("The UTC day a weekly schedule runs on. A week runs Monday to Sunday.");
export type Weekday = z.infer<typeof Weekday>;

/** The most past periods one tick runs for a schedule. Older ones are recorded as skipped. */
export const MAX_CATCH_UP = 7;

/**
 * The least a window waits after its period ends before it is due. Basin shows a row about two minutes after it is
 * inserted, 95 to 130 seconds as measured, and a window that succeeded is never run again, so a run at the period's
 * end would miss its last rows for good. An offset shorter than this is lifted to it.
 */
export const SETTLE_MINUTES = 5;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Each cadence's period. */
export const PERIOD_MS: Readonly<Record<Cadence, number>> = { hourly: HOUR, daily: DAY, weekly: 7 * DAY };

/** Where periods start: the epoch for an hour and a day, the first Monday after it for a week. */
const ANCHOR_MS: Readonly<Record<Cadence, number>> = { hourly: 0, daily: 0, weekly: 4 * DAY };

/** `HH:MM`, 24-hour, UTC. */
const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** When in its period a schedule runs, as a request names it. */
export const CadenceInput = z
  .object({
    every: Cadence,
    at: z
      .string()
      .regex(CLOCK, "Use HH:MM, 24-hour UTC, such as 02:15.")
      .default("00:00")
      .describe(
        "When in its period the run starts, `HH:MM` in UTC: `02:15` for daily at 02:15. An hourly schedule takes the minutes alone, so its hour is `00`. `00:00` by default.",
      ),
    on: Weekday.optional().describe("The day a weekly schedule runs on. Required for weekly, refused otherwise."),
  })
  .strict()
  .superRefine((input, context) => {
    if (input.every === "weekly" && input.on === undefined) {
      context.addIssue({ code: "custom", path: ["on"], message: "A weekly schedule names the day it runs on." });
    }
    if (input.every !== "weekly" && input.on !== undefined) {
      context.addIssue({ code: "custom", path: ["on"], message: "Only a weekly schedule names a day." });
    }
    if (input.every === "hourly" && !input.at.startsWith("00:")) {
      context.addIssue({ code: "custom", path: ["at"], message: "An hourly schedule takes minutes alone: 00:MM." });
    }
  })
  .describe("When a schedule runs: its cadence, and its offset into each period.");
export type CadenceInput = z.output<typeof CadenceInput>;

/** A cadence's offset into each period, in minutes: what a schedule row stores. */
export function offsetMinutes(input: CadenceInput): number {
  const [, hours = "0", minutes = "0"] = CLOCK.exec(input.at) ?? [];
  const day = input.on === undefined ? 0 : Weekday.options.indexOf(input.on);
  return day * 24 * 60 + Number(hours) * 60 + Number(minutes);
}

/** A stored cadence and offset, as a request named it. */
export function cadenceOf(cadence: Cadence, offset: number): CadenceInput {
  const inDay = offset % (24 * 60);
  const at = `${String(Math.floor(inDay / 60)).padStart(2, "0")}:${String(inDay % 60).padStart(2, "0")}`;
  if (cadence !== "weekly") return { every: cadence, at };
  return { every: cadence, at, on: Weekday.options[Math.floor(offset / (24 * 60))] ?? "monday" };
}

/** One run's window: `[start, end)`, a whole UTC period. */
export interface ScheduleWindow {
  readonly start: Date;
  readonly end: Date;
}

/** The start of the period an instant falls in. */
function periodStart(cadence: Cadence, at: number): number {
  const period = PERIOD_MS[cadence];
  const anchor = ANCHOR_MS[cadence];
  return anchor + Math.floor((at - anchor) / period) * period;
}

/**
 * The start of the newest window due at `now`. A window is due once its period has ended and the offset has passed
 * into the next: a daily window at 02:15 covers yesterday, and is due from 02:15 today. An offset under
 * {@link SETTLE_MINUTES} counts as that, so a daily window at 00:00 is due from 00:05, which the 00:15 tick runs.
 */
export function latestDueStart(cadence: Cadence, offset: number, now: Date): Date {
  const wait = Math.max(offset, SETTLE_MINUTES);
  return new Date(periodStart(cadence, now.getTime() - wait * MINUTE) - PERIOD_MS[cadence]);
}

/**
 * The start of the oldest window a tick still runs at `now`: {@link MAX_CATCH_UP} periods back from the newest due.
 * A window owed a run that starts before it is recorded as skipped instead.
 */
export function catchUpStart(cadence: Cadence, offset: number, now: Date): Date {
  return new Date(latestDueStart(cadence, offset, now).getTime() - (MAX_CATCH_UP - 1) * PERIOD_MS[cadence]);
}

/** What one tick does for one schedule: the windows to run, oldest first, the span it skips, and where it resumes. */
export interface DueWindows {
  /** At most {@link MAX_CATCH_UP} windows, oldest first. */
  readonly run: readonly ScheduleWindow[];
  /** Every older due window, as one span, or null when nothing is skipped. */
  readonly skipped: (ScheduleWindow & { readonly periods: number }) | null;
  /** The start of the first window not yet due: the schedule's next window once these are opened. */
  readonly next: Date;
}

/**
 * The windows due for a schedule whose next window starts at `nextStart`: every whole period from there to the newest
 * one due, the newest {@link MAX_CATCH_UP} run oldest first, and older ones skipped. A next start in the future, or a
 * window not yet due, runs nothing and moves nothing.
 */
export function dueWindows(options: {
  readonly cadence: Cadence;
  readonly offset: number;
  readonly nextStart: Date;
  readonly now: Date;
}): DueWindows {
  const period = PERIOD_MS[options.cadence];
  const latest = latestDueStart(options.cadence, options.offset, options.now).getTime();
  const first = periodStart(options.cadence, options.nextStart.getTime());
  if (first > latest) return { run: [], skipped: null, next: new Date(first) };
  const periods = Math.floor((latest - first) / period) + 1;
  const kept = Math.min(periods, MAX_CATCH_UP);
  const runFrom = latest - (kept - 1) * period;
  const run: ScheduleWindow[] = [];
  for (let start = runFrom; start <= latest; start += period) {
    run.push({ start: new Date(start), end: new Date(start + period) });
  }
  const skippedPeriods = periods - kept;
  return {
    run,
    skipped: skippedPeriods === 0 ? null : { start: new Date(first), end: new Date(runFrom), periods: skippedPeriods },
    next: new Date(latest + period),
  };
}

/** `2026-12-01T00:00:00.000Z` → `20261201T0000`: an instant as an instance id carries it. */
function compactInstant(at: Date): string {
  return at.toISOString().slice(0, 16).replaceAll("-", "").replace(":", "");
}

/**
 * The Workflow instance id of one claim on one schedule's window: the schedule, the window's start and the claim's
 * attempt from the window ledger. Cloudflare holds one instance per id, so two ticks that start the same claim start
 * one run, and a window handed back and claimed again gets an id of its own. At most 100 characters of
 * `[A-Za-z0-9_-]`: a schedule id is a UUID.
 */
export function runInstanceId(scheduleId: string, window: ScheduleWindow, attempt: number): string {
  return `lakehouse-run-${scheduleId}-${compactInstant(window.start)}-${attempt}`;
}

/** The tick's instance id, from the cron's scheduled time: one tick per firing. */
export function tickInstanceId(firedAt: Date): string {
  return `lakehouse-tick-${compactInstant(firedAt)}`;
}
