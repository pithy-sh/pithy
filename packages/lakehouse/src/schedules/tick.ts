// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { WorkflowBinding } from "@pithy-sh/core/src/workflow/spec";
import { isSystemSchedule } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import type { OpenWindow, WindowLedger } from "../data/windowLedger";
import { catchUpStart, dueWindows, runInstanceId } from "./cadence";
import { ScheduleRunParams } from "./specs";
import { declaredFor, reconcileSystemSchedules, type SystemSchedule } from "./system";

/** Whether a run was started, or its instance was already there. */
export type StartResult = "started" | "exists";

/** What a tick needs. */
export interface TickDeps {
  readonly schedules: ScheduleStore;
  readonly windows: WindowLedger;
  /** Start one run under its instance id. A taken id is `exists`: another tick started that claim. */
  readonly start: (id: string, params: ScheduleRunParams) => Promise<StartResult>;
  /**
   * The schedules declared in code, written as system rows before the tick reads which schedules are due. Absent, the
   * tick leaves system rows as they are.
   */
  readonly system?: readonly SystemSchedule[];
  readonly now?: () => Date;
}

/** The half of a Workflow step a tick uses. */
export interface TickStep {
  do<T>(name: string, fn: () => Promise<T>): Promise<T>;
}

/** What a tick did. */
export interface TickOutcome {
  /** Runs this tick started. */
  readonly started: number;
  /** Runs whose instance was already there: another tick started the same claim. */
  readonly existing: number;
  /** Periods this tick started a run to record as skipped, a claimed window fallen behind the catch-up limit among them. */
  readonly skipped: number;
}

/** One schedule's work for this tick, as plain JSON for the journal. */
interface Due {
  readonly id: string;
  readonly at: string;
  readonly from: string;
  readonly next: string;
  /** The oldest window start the tick still runs: an owed window before it is recorded as skipped. */
  readonly bound: string;
  /** Newly due windows to open in the ledger, a skipped span first. */
  readonly open: readonly { readonly start: string; readonly end: string; readonly skippedPeriods: number | null }[];
}

/**
 * Start every running schedule's owed runs, through the window ledger. A first step writes the schedules declared in
 * code as rows owned by the system. One step reads which schedules have work: a window newly due, or one in the ledger
 * not yet settled, among every schedule a request created and the system schedules this Worker declares. Then one step
 * per schedule opens a ledger row for each newly due window — the periods older than the catch-up limit as one span to
 * record as skipped — and moves the schedule's next window past them in the same D1 batch, only from where the first
 * step read it, so a retried or stale step opens nothing twice. It claims every open window by a compare-and-set on its
 * attempt, one older than the limit as a skip, and starts one Workflow instance per claimed window, under an id naming
 * the schedule, the window and the claim's attempt. A tick that fires twice, or two that overlap, start each claim
 * once; a claim whose start failed is started by a later tick, and a run that finds its window fallen behind the limit
 * records it as skipped.
 */
export async function tickSchedules(deps: TickDeps, step: TickStep): Promise<TickOutcome> {
  const now = deps.now ?? (() => new Date());
  const declared = deps.system;
  if (declared !== undefined) {
    await step.do("system schedules", async () => {
      await reconcileSystemSchedules(deps.schedules, declared, now());
      return null;
    });
  }
  const due = await step.do("due", async (): Promise<Due[]> => {
    const at = now();
    const owing = new Set(await deps.windows.owing());
    const found: Due[] = [];
    for (const schedule of await deps.schedules.active()) {
      if (isSystemSchedule(schedule) && declaredFor(declared ?? [], schedule) === undefined) continue;
      const windows = dueWindows({
        cadence: schedule.cadence,
        offset: schedule.offsetMinutes,
        nextStart: schedule.nextWindowStart,
        now: at,
      });
      if (windows.run.length === 0 && windows.skipped === null && !owing.has(schedule.id)) continue;
      found.push({
        id: schedule.id,
        at: at.toISOString(),
        from: schedule.nextWindowStart.toISOString(),
        next: windows.next.toISOString(),
        bound: catchUpStart(schedule.cadence, schedule.offsetMinutes, at).toISOString(),
        open: [
          ...(windows.skipped === null
            ? []
            : [
                {
                  start: windows.skipped.start.toISOString(),
                  end: windows.skipped.end.toISOString(),
                  skippedPeriods: windows.skipped.periods,
                },
              ]),
          ...windows.run.map((window) => ({
            start: window.start.toISOString(),
            end: window.end.toISOString(),
            skippedPeriods: null,
          })),
        ],
      });
    }
    return found;
  });

  let started = 0;
  let existing = 0;
  let skipped = 0;
  for (const schedule of due) {
    const result = await step.do(`schedule ${schedule.id}`, async () => {
      const counts = { started: 0, existing: 0, skipped: 0 };
      const at = new Date(schedule.at);
      const bound = new Date(schedule.bound);
      if (schedule.open.length > 0) {
        const opened: OpenWindow[] = schedule.open.map((window) => ({
          start: new Date(window.start),
          end: new Date(window.end),
          skippedPeriods: window.skippedPeriods,
        }));
        await deps.windows.discover(schedule.id, new Date(schedule.from), new Date(schedule.next), opened, at);
      }
      await deps.windows.prune(schedule.id, bound, at);
      for (const window of await deps.windows.owed(schedule.id)) {
        if (window.state !== "open") continue;
        const skip = window.skippedPeriods ?? (window.windowStart < bound ? 1 : null);
        await deps.windows.claim(schedule.id, window.windowStart, window.attempt, skip, at);
      }
      for (const window of await deps.windows.owed(schedule.id)) {
        if (window.state !== "claimed") continue;
        const span = { start: window.windowStart, end: window.windowEnd };
        const params = ScheduleRunParams.parse({
          scheduleId: schedule.id,
          windowStart: span.start.toISOString(),
          windowEnd: span.end.toISOString(),
          attempt: window.attempt,
        });
        if ((await deps.start(runInstanceId(schedule.id, span, window.attempt), params)) === "exists") {
          counts.existing += 1;
        } else if (window.skippedPeriods !== null) counts.skipped += window.skippedPeriods;
        else if (window.windowStart < bound) counts.skipped += 1;
        else counts.started += 1;
      }
      return counts;
    });
    started += result.started;
    existing += result.existing;
    skipped += result.skipped;
  }
  return { started, existing, skipped };
}

/** The half of a Workflow binding that looks an instance up: present on the real one. */
interface InstanceLookup {
  get(id: string): Promise<unknown>;
}

/**
 * Start one run on the binding, or find it started. A `create` refused because the id is taken is a run another tick
 * already started, so the binding is asked for the instance, and `exists` answers when it is there. Any other refusal
 * is thrown, for the tick's step to retry.
 */
export async function startRun(binding: WorkflowBinding, id: string, params: ScheduleRunParams): Promise<StartResult> {
  try {
    await binding.create({ id, params });
    return "started";
  } catch (error) {
    const lookup = binding as WorkflowBinding & Partial<InstanceLookup>;
    if (typeof lookup.get === "function") {
      const found = await lookup.get(id).then(
        () => true,
        () => false,
      );
      if (found) return "exists";
    }
    throw error;
  }
}
