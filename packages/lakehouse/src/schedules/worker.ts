// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Materialization, MaterializeResult } from "@pithy-sh/basin/src/materialize/materialize";
import type { Table } from "@pithy-sh/basin/src/table/define";
import { composedCapability } from "@pithy-sh/core/src/capability/composition";
import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import type { Logger } from "@pithy-sh/core/src/logger/logger";
import { bindWorkflowContext, createWorkerLogger } from "@pithy-sh/core/src/logger/worker";
import { workflowBindingFor } from "@pithy-sh/core/src/workflow/dispatch";
import type { TerminalErrorConstructor } from "@pithy-sh/core/src/workflow/faults";
import { isLakehouseCapability, type LakehouseCapability } from "../capability";
import { scheduleStore } from "../data/scheduleStore";
import { savedQueryStore } from "../data/store";
import { type D1Binding, lakehouseDatabase } from "../data/tables";
import { windowLedger } from "../data/windowLedger";
import { LakehouseInvalidConfigError, LakehouseNotSyncedError, syncAction } from "../error/errors";
import { lockEntry } from "../lock/lockfile";
import type { LakehouseTarget } from "../ops/run";
import type { QueryLakehouse } from "../queries/registry";
import { devOriginFor } from "../runtime/devOrigin";
import { readRuntimeToken } from "../secret/registry";
import { ownerCheck } from "./owner";
import { runSchedule, type ScheduleRunOutcome, type ScheduleStep } from "./run";
import { LAKEHOUSE_SCHEDULE_RUN_BINDING, ScheduleRunParams } from "./specs";
import { declaredFor } from "./system";
import { startRun, type TickOutcome, tickSchedules } from "./tick";
import type { ScheduleWiring } from "./wiring";
import type { ScheduleEvent } from "./workflow";

/** The composed lakehouse's schedule wiring, or the wiring fault naming why there is none. */
function wiringOf(): ScheduleWiring {
  const capability = composedCapability<LakehouseCapability>("lakehouse", isLakehouseCapability);
  if (capability.lakehouseSchedules === undefined) {
    throw new LakehouseInvalidConfigError({
      message: "No lakehouse in this Worker runs saved queries on a schedule.",
      action:
        "Declare schedules: true on the lakehouse lakehouse({ queries }) names, or remove the schedule Workflows from this Worker.",
    });
  }
  return capability.lakehouseSchedules;
}

function d1Of(env: Record<string, unknown>): D1Binding {
  const d1 = env.DB as D1Binding | undefined;
  if (!d1) throw new InternalError({ detail: "A scheduled run requires the `DB` D1 binding saved queries live in." });
  return d1;
}

function runLog(env: Record<string, unknown>, event: ScheduleEvent, name: string): Logger {
  return bindWorkflowContext(createWorkerLogger({ name }), {
    workflow: event.workflowName ?? name,
    instance: event.instanceId ?? "unknown",
    env: typeof env.ENVIRONMENT === "string" ? env.ENVIRONMENT : "unknown",
  });
}

/**
 * Where a run's materialization writes: the local lakehouse service under `pithy dev`, and Basin otherwise, through
 * Basin Catalog with the runtime token `schedules: true` widened. Imported on first use: the writer brings icebird.
 */
async function targetOf(env: Record<string, unknown>, wiring: ScheduleWiring): Promise<LakehouseTarget> {
  const dev = devOriginFor(env);
  if (dev !== undefined) {
    const { localTarget } = await import("../runtime/localTarget");
    return localTarget(dev, wiring.definition);
  }
  const environment = typeof env.ENVIRONMENT === "string" ? env.ENVIRONMENT : undefined;
  const entry = environment === undefined ? undefined : lockEntry(wiring.lock, environment, wiring.definition.name);
  if (entry === undefined) {
    throw new LakehouseNotSyncedError({
      message: `The ${wiring.definition.name} lakehouse is not synced in this environment.`,
      action: syncAction(environment),
    });
  }
  const { basinTarget } = await import("../ops/target");
  return basinTarget({ definition: wiring.definition, entry, token: await readRuntimeToken(env) });
}

/** The tick, over this Worker's composition. A Worker that has not bound the run Workflow starts nothing, and says so. */
export async function tickFromComposition(
  env: Record<string, unknown>,
  event: ScheduleEvent,
  step: ScheduleStep,
): Promise<TickOutcome> {
  const wiring = wiringOf();
  const log = runLog(env, event, "lakehouse:schedule-tick");
  const binding = workflowBindingFor(env, LAKEHOUSE_SCHEDULE_RUN_BINDING);
  if (binding === undefined) {
    log.warn("workflow skipped", {
      binding: LAKEHOUSE_SCHEDULE_RUN_BINDING,
      reason: "binding absent: the scheduled-run Workflow is not bound, so no schedule moves",
    });
    return { started: 0, existing: 0, skipped: 0 };
  }
  const d1 = d1Of(env);
  const db = lakehouseDatabase(d1);
  return tickSchedules(
    {
      schedules: scheduleStore(db),
      windows: windowLedger(d1),
      start: (id, params) => startRun(binding, id, params),
      system: wiring.systemSchedules,
    },
    step,
  );
}

/** One scheduled run, over this Worker's composition. */
export async function runFromComposition(
  env: Record<string, unknown>,
  event: ScheduleEvent,
  step: ScheduleStep,
  terminalError: TerminalErrorConstructor,
): Promise<ScheduleRunOutcome> {
  const params = ScheduleRunParams.parse(event.payload ?? {});
  const wiring = wiringOf();
  const d1 = d1Of(env);
  const db = lakehouseDatabase(d1);
  let target: Promise<LakehouseTarget> | undefined;
  return runSchedule(
    {
      schedules: scheduleStore(db),
      windows: windowLedger(d1),
      queries: savedQueryStore(db),
      tables: wiring.tables,
      owner: ownerCheck({
        env,
        standing: wiring.standing(),
        ...(wiring.agentPowers === undefined ? {} : { agentPowers: wiring.agentPowers }),
      }),
      lakehouse: () => wiring.surface(env) as unknown as QueryLakehouse,
      materialize: async (
        materialization: Materialization,
        into: Table,
        params?: Record<string, unknown>,
      ): Promise<MaterializeResult> => {
        target ??= targetOf(env, wiring);
        return (await target).basin.materialize(materialization as never, { into, params: (params ?? {}) as never });
      },
      system: (row) => declaredFor(wiring.systemSchedules, row),
      emit: wiring.auditFor(env),
    },
    step,
    terminalError,
    params,
  );
}
