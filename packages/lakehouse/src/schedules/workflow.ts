// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { TerminalErrorConstructor } from "@pithy-sh/core/src/workflow/faults";

/**
 * The two Workflow bodies a scheduling lakehouse runs, for classes **the adopter's own Worker** exports beside its
 * `createEntrypoint`, since a run reads the composed lakehouse, saved queries and member check:
 *
 *   // apps/api/src/index.ts
 *   import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
 *   import { NonRetryableError } from "cloudflare:workflows";
 *   import { runLakehouseSchedule, runLakehouseScheduleTick } from "@pithy-sh/lakehouse/src/schedules/workflow";
 *
 *   export class LakehouseScheduleTickWorkflow extends WorkflowEntrypoint<Record<string, unknown>> {
 *     override run(event: WorkflowEvent<unknown>, step: WorkflowStep) {
 *       return runLakehouseScheduleTick(this.env, event, step);
 *     }
 *   }
 *   export class LakehouseScheduleRunWorkflow extends WorkflowEntrypoint<Record<string, unknown>> {
 *     override run(event: WorkflowEvent<unknown>, step: WorkflowStep) {
 *       return runLakehouseSchedule(this.env, event, step, NonRetryableError);
 *     }
 *   }
 *
 * plus a `workflows` entry binding `LAKEHOUSE_SCHEDULE_TICK` and `LAKEHOUSE_SCHEDULE_RUN` to them, and the tick's
 * every-15-minutes cron, `LAKEHOUSE_SCHEDULE_CRON` in `./specs`. **This module loads nothing heavy**: each body imports the run's own code on its first call,
 * so a Worker that exports both classes pays nothing for them at startup.
 */

/** What a Workflow event hands a body. */
export interface ScheduleEvent {
  readonly payload?: unknown;
  readonly workflowName?: string;
  readonly instanceId?: string;
}

/** The step a body takes: the platform's `WorkflowStep`, of which a run uses `do` with and without a retry policy. */
export interface ScheduleWorkflowStep {
  do<T>(name: string, fn: () => Promise<T>): Promise<T>;
  do<T>(
    name: string,
    config: {
      readonly retries: {
        readonly limit: number;
        readonly delay: number;
        readonly backoff: "constant" | "linear" | "exponential";
      };
    },
    fn: () => Promise<T>,
  ): Promise<T>;
}

/** The tick: start every running schedule's due runs, one Workflow instance per schedule and window. */
export async function runLakehouseScheduleTick(
  env: Record<string, unknown>,
  event: ScheduleEvent,
  step: ScheduleWorkflowStep,
): Promise<{ started: number; existing: number; skipped: number }> {
  const { tickFromComposition } = await import("./worker");
  return tickFromComposition(env, event, step);
}

/** One scheduled run: the owner's power, the ceiling, then `materialize()`, recorded in the run log and audited. */
export async function runLakehouseSchedule(
  env: Record<string, unknown>,
  event: ScheduleEvent,
  step: ScheduleWorkflowStep,
  terminalError: TerminalErrorConstructor,
): Promise<unknown> {
  const { runFromComposition } = await import("./worker");
  return runFromComposition(env, event, step, terminalError);
}
