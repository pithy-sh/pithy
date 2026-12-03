// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Materialization, MaterializeResult } from "@pithy-sh/basin/src/materialize/materialize";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import { messageOf, PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { TerminalErrorConstructor } from "@pithy-sh/core/src/workflow/faults";
import type { Kysely } from "kysely";
import { LakehouseAuditActions, recordScheduleAction } from "../audit/actions";
import { ERASED_PRINCIPAL } from "../data/identity";
import type { SavedQueryRecord } from "../data/records";
import { isSystemSchedule, ownerOf, type PauseReason, ScheduleRecord } from "../data/schedule";
import type { ScheduleStore } from "../data/scheduleStore";
import type { SavedQueryStore } from "../data/store";
import type { WindowLedger } from "../data/windowLedger";
import { isBasinError } from "../error/wrap";
import { type AnyTables, compileSpec } from "../queries/compile";
import { planEstimate } from "../queries/estimate";
import type { ParameterValue } from "../queries/parameters";
import type { QueryLakehouse } from "../queries/registry";
import type { QueryRun } from "../queries/runLog";
import { catchUpStart, type ScheduleWindow } from "./cadence";
import { effectiveCeiling, runValues } from "./check";
import { scheduledMaterialization } from "./materialization";
import type { OwnerCheck } from "./owner";
import type { ScheduleRunParams } from "./specs";
import { SYSTEM_OWNER, type SystemSchedule, systemRunParams } from "./system";

/** A step's retry policy, as the platform's `step.do(name, config, fn)` takes it. */
export interface StepRetries {
  readonly retries: {
    readonly limit: number;
    readonly delay: number;
    readonly backoff: "constant" | "linear" | "exponential";
  };
}

/** The half of a Workflow step a scheduled run uses: a named body, with the platform's retry policy when given one. */
export interface ScheduleStep {
  do<T>(name: string, fn: () => Promise<T>): Promise<T>;
  do<T>(name: string, config: StepRetries, fn: () => Promise<T>): Promise<T>;
}

/**
 * How a materialization step retries a failure `materialize()` marks retryable: five more attempts, 30 seconds apart
 * and doubling, about 15 minutes in all, inside one 15-minute tick. A final failure is returned, never thrown, so the
 * platform does not retry it.
 */
export const MATERIALIZE_RETRIES: StepRetries = { retries: { limit: 5, delay: 30_000, backoff: "exponential" } };

/** What a run needs, every one a seam a test fills. */
export interface ScheduleRunDeps {
  readonly schedules: ScheduleStore;
  /** The window ledger: a run acts only on the window its claim holds. */
  readonly windows: WindowLedger;
  readonly queries: SavedQueryStore;
  /** The tables of the lakehouse saved queries read. */
  readonly tables: readonly Table[];
  readonly owner: OwnerCheck;
  /** The lakehouse surface: the plan a ceiling reads, and the run log a run appends to. */
  readonly lakehouse: () => QueryLakehouse;
  /**
   * Run one materialization into its target, with its parameters: none for a saved query's, bound already, and the
   * window and fixed arguments for a declared one. Throws what `materialize()` throws, retryable or final.
   */
  readonly materialize: (
    materialization: Materialization,
    into: Table,
    params?: Record<string, unknown>,
  ) => Promise<MaterializeResult>;
  /** The schedule `lakehouse({ schedules })` declares that a system row is, or undefined when it declares none. */
  readonly system?: (row: ScheduleRecord) => SystemSchedule | undefined;
  readonly emit: AuditEmit;
  readonly now?: () => Date;
}

/** What a run did. */
export type ScheduleRunOutcome =
  | { readonly outcome: "success"; readonly rowsWritten: number; readonly bytesScanned: number }
  | { readonly outcome: "refused"; readonly reason: PauseReason | "over_ceiling" }
  | { readonly outcome: "failure"; readonly detail: string }
  /** The window spans periods older than the catch-up limit, recorded as skipped. */
  | { readonly outcome: "skipped"; readonly periods: number }
  /**
   * The run did nothing and recorded nothing. `paused`: its schedule is paused, so it handed its window back, open, for
   * the first tick after a resume to claim again. `superseded`: its window is settled, holds a later claim, or is gone
   * with its schedule.
   */
  | { readonly outcome: "idle"; readonly reason: "paused" | "superseded" };

/** What the check step decided, as plain JSON for the journal. */
type Decision =
  | { readonly state: "run"; readonly estimate: number | null; readonly ceiling: number | null }
  | { readonly state: "stop"; readonly reason: "paused" | "superseded" }
  | { readonly state: "skip"; readonly periods: number }
  | { readonly state: "refused"; readonly reason: PauseReason; readonly pause: true; readonly detail: string }
  | {
      readonly state: "refused";
      readonly reason: "over_ceiling";
      readonly pause: false;
      readonly detail: string;
      readonly estimate: number;
      readonly ceiling: number;
    }
  | { readonly state: "failed"; readonly detail: string };

/** What the materialize step returned, as plain JSON for the journal. */
type Written =
  | {
      readonly state: "written";
      readonly rowsWritten: number;
      readonly bytesScanned: number;
      readonly durationMs: number;
    }
  | { readonly state: "failed"; readonly detail: string };

/** Whether a failure is one a later attempt can get past: one `materialize()` or Basin's client marks retryable. */
export function isRetryable(error: unknown): boolean {
  if (isBasinError(error)) return error.retryable === true;
  if (error instanceof PithyError) {
    return error.payload.code === "core/upstream_failed" || error.payload.code === "core/upstream_timeout";
  }
  return false;
}

/** Why a check refused, in a sentence for the operator. */
function refusalDetail(reason: PauseReason, schedule: ScheduleRecord, record: SavedQueryRecord | undefined): string {
  switch (reason) {
    case "query_deleted":
      return `The saved query ${schedule.queryName} no longer exists.`;
    case "owner_lacks_power":
      return `The owner ${schedule.ownerId} no longer holds ${record?.power ?? "the saved query's power"}.`;
    case "owner_not_member":
      return `The owner ${schedule.ownerId} is no longer a member of the organization.`;
    case "owner_inactive":
      return `The owner ${schedule.ownerId}'s account is deleted or suspended.`;
    case "organization_inactive":
      return "The organization is suspended.";
    case "agent_revoked":
      return `The agent ${schedule.ownerId} is revoked, or nothing can say what it holds.`;
    default:
      return `The schedule was paused: ${reason}.`;
  }
}

/**
 * A scheduled run's id in the run log: its schedule, its window and its claim. Every append of one claim's row carries
 * it, so the run log's deduped read counts the claim once however often the append was retried.
 */
export function scheduledRunId(params: ScheduleRunParams): string {
  return `${params.scheduleId}/${params.windowStart}/${params.attempt}`;
}

/**
 * Who a scheduled run is recorded as in the run log: the schedule's owner, or for a schedule declared in code the
 * system, under the system job it runs under, with no saved query and no organization.
 */
export function runCaller(
  schedule: ScheduleRecord,
): Pick<QueryRun, "queryName" | "callerKind" | "callerId" | "organizationId"> {
  if (isSystemSchedule(schedule)) {
    return {
      queryName: null,
      callerKind: "system",
      callerId: schedule.systemJob ?? SYSTEM_OWNER,
      organizationId: null,
    };
  }
  return {
    queryName: schedule.queryName,
    callerKind: schedule.ownerKind,
    callerId: schedule.ownerId,
    organizationId: schedule.organizationId,
  };
}

/** The run-log row for periods a schedule skipped: one row spanning them, run as the schedule's owner. */
export function skippedRun(
  schedule: ScheduleRecord,
  span: ScheduleWindow,
  periods: number,
  at: Date,
  runId: string,
): QueryRun {
  return {
    runId,
    ...runCaller(schedule),
    kind: "scheduled",
    outcome: "skipped",
    bytesScanned: 0,
    durationMs: 0,
    requestId: null,
    ranAt: at,
    scheduleId: schedule.id,
    windowStart: span.start,
    windowEnd: span.end,
    rowsWritten: null,
    detail: `${periods} ${periods === 1 ? "period was" : "periods were"} older than the last seven, so ${periods === 1 ? "it was" : "they were"} skipped.`,
  };
}

function spanOf(params: ScheduleRunParams): ScheduleWindow {
  return { start: new Date(params.windowStart), end: new Date(params.windowEnd) };
}

/**
 * One scheduled run, as a Workflow's steps. **The owner first**: the schedule's owner must still hold its saved
 * query's power, through the same member check a route's power gate asks; losing it, a deleted account or a revoked
 * agent pauses the schedule with the reason and runs nothing. **Then the ceiling**: an `EXPLAIN FORMAT JSON` estimate
 * above the lower of the query's and the schedule's ceilings refuses the run, recorded. **Then `materialize()`**, its
 * values bound from the schedule — the window, the fixed arguments, the owner and the organization for the
 * caller-bound parameters — so nothing a request sets reaches a run. A failure `materialize()` marks retryable is
 * retried by the platform with backoff; a final one is recorded and the instance ends with the terminal error. So is
 * a check the platform retried until it gave up.
 *
 * **The window ledger decides whether it runs at all.** A run acts only while its window holds its claim: one settled
 * already, or claimed again since, does nothing, so no window is materialized twice. A run that finds its schedule
 * paused hands the window back, open, and the first tick after a resume claims it again. A window spanning periods
 * older than the catch-up limit, or one that fell behind it before its run began, is recorded as skipped, with no
 * owner check and no query.
 *
 * **Then three steps, each journaled on its own:** settle the window in the ledger, append one row to the run log
 * under the claim's run id, and audit the run as the schedule, on its owner's behalf. A retried append can store a
 * row twice, which the deduped read counts once; one that fails through every retry leaves the window settled and
 * the run log without it.
 */
export async function runSchedule(
  deps: ScheduleRunDeps,
  step: ScheduleStep,
  terminalError: TerminalErrorConstructor,
  params: ScheduleRunParams,
): Promise<ScheduleRunOutcome> {
  const now = deps.now ?? (() => new Date());
  const span = spanOf(params);

  async function load(): Promise<
    { schedule: undefined } | { schedule: ScheduleRecord; record: SavedQueryRecord | undefined }
  > {
    const schedule = await deps.schedules.get(params.scheduleId);
    if (schedule === undefined) return { schedule: undefined };
    if (isSystemSchedule(schedule)) return { schedule, record: undefined };
    return { schedule, record: await deps.queries.get(schedule.queryName) };
  }

  function bound(schedule: ScheduleRecord, record: SavedQueryRecord): Record<string, ParameterValue> {
    return runValues(record, { from: schedule.windowFrom, to: schedule.windowTo }, schedule.arguments, span, {
      id: schedule.ownerOnBehalfOf ?? schedule.ownerId,
      organizationId: schedule.organizationId,
    });
  }

  /** A schedule declared in code: its materialization, with the window and its fixed arguments, as the system. */
  async function materializeDeclared(schedule: ScheduleRecord): Promise<Written> {
    const declared = deps.system?.(schedule);
    if (declared === undefined) {
      return { state: "failed", detail: `${schedule.queryName} is no longer declared in lakehouse({ schedules }).` };
    }
    try {
      const { materialization, into } = declared.declared;
      const result = await deps.materialize(materialization, into, systemRunParams(declared, span));
      return {
        state: "written",
        rowsWritten: result.rowsWritten,
        bytesScanned: result.bytesScanned,
        durationMs: Math.round(result.durationMs),
      };
    } catch (error) {
      if (isRetryable(error)) throw error;
      return { state: "failed", detail: messageOf(error) };
    }
  }

  const decide = async (): Promise<Decision> => {
    const window = await deps.windows.get(params.scheduleId, span.start);
    if (window === undefined || window.state !== "claimed" || window.attempt !== params.attempt) {
      return { state: "stop", reason: "superseded" };
    }
    const loaded = await load();
    if (loaded.schedule === undefined) return { state: "stop", reason: "superseded" };
    if (window.skippedPeriods !== null) return { state: "skip", periods: window.skippedPeriods };
    if (span.start < catchUpStart(loaded.schedule.cadence, loaded.schedule.offsetMinutes, now())) {
      return { state: "skip", periods: 1 };
    }
    if (loaded.schedule.status !== "active") {
      await deps.windows.release(params.scheduleId, span.start, params.attempt, now());
      return { state: "stop", reason: "paused" };
    }
    const { schedule, record } = loaded;
    if (isSystemSchedule(schedule)) {
      return deps.system?.(schedule) === undefined
        ? { state: "failed", detail: `${schedule.queryName} is no longer declared in lakehouse({ schedules }).` }
        : { state: "run", estimate: null, ceiling: null };
    }
    if (record === undefined) {
      return {
        state: "refused",
        reason: "query_deleted",
        pause: true,
        detail: refusalDetail("query_deleted", schedule, record),
      };
    }
    const standing = await deps.owner(ownerOf(schedule), schedule.organizationId, record.power);
    if (!standing.allowed) {
      return {
        state: "refused",
        reason: standing.reason,
        pause: true,
        detail: refusalDetail(standing.reason, schedule, record),
      };
    }
    const ceiling = effectiveCeiling(record, schedule.maxBytesScanned);
    if (ceiling === null) return { state: "run", estimate: null, ceiling: null };
    let plan: Record<string, unknown>[];
    try {
      const db = deps.lakehouse().db as Kysely<AnyTables>;
      plan = (await compileSpec(db, record.query, bound(schedule, record)).explain("json")) as Record<
        string,
        unknown
      >[];
    } catch (error) {
      if (isRetryable(error)) throw error;
      return { state: "failed", detail: `The estimate failed, final: ${messageOf(error)}` };
    }
    try {
      const estimate = planEstimate(plan).bytes;
      if (estimate > ceiling) {
        return {
          state: "refused",
          reason: "over_ceiling",
          pause: false,
          estimate,
          ceiling,
          detail: `The estimate of ${estimate} bytes is above the ceiling of ${ceiling}. Nothing ran.`,
        };
      }
      return { state: "run", estimate, ceiling };
    } catch (error) {
      return {
        state: "failed",
        detail: `The plan holds no scan the ceiling can measure, so the run is refused rather than read as free. ${messageOf(error)}`,
      };
    }
  };
  const checked = await step
    .do("check", async () => ({ startedAt: now().toISOString(), decision: await decide() }))
    .catch((error: unknown) =>
      step.do(
        "check failed",
        async (): Promise<{ startedAt: string; decision: Decision }> => ({
          startedAt: now().toISOString(),
          decision: { state: "failed", detail: `The check was retried until the step gave up: ${messageOf(error)}` },
        }),
      ),
    );
  const decision = checked.decision;
  const started = new Date(checked.startedAt);
  if (decision.state === "stop") return { outcome: "idle", reason: decision.reason };

  const written: Written =
    decision.state === "run"
      ? await step
          .do("materialize", MATERIALIZE_RETRIES, async (): Promise<Written> => {
            const loaded = await load();
            if (loaded.schedule !== undefined && isSystemSchedule(loaded.schedule)) {
              return materializeDeclared(loaded.schedule);
            }
            if (loaded.schedule === undefined || loaded.record === undefined) {
              return { state: "failed", detail: "The schedule or its saved query was deleted during the run." };
            }
            const { schedule, record } = loaded;
            const into = deps.tables.find((table) => table.name === schedule.target);
            const source = deps.tables.find((table) => table.name === record.query.from);
            if (into === undefined || source === undefined) {
              return {
                state: "failed",
                detail: `${schedule.target} or ${record.query.from} is no longer in the lakehouse.`,
              };
            }
            try {
              const materialization = scheduledMaterialization({
                record,
                source,
                values: bound(schedule, record),
                window: span,
                tenant: schedule.organizationId,
              });
              const result = await deps.materialize(materialization, into);
              return {
                state: "written",
                rowsWritten: result.rowsWritten,
                bytesScanned: result.bytesScanned,
                durationMs: Math.round(result.durationMs),
              };
            } catch (error) {
              if (isRetryable(error)) throw error;
              return { state: "failed", detail: messageOf(error) };
            }
          })
          .catch(
            (error: unknown): Written => ({
              state: "failed",
              detail: `Retried until the step gave up: ${messageOf(error)}`,
            }),
          )
      : decision.state === "skip"
        ? { state: "failed", detail: "Nothing ran: the window is recorded as skipped." }
        : { state: "failed", detail: decision.detail };

  const refused = decision.state === "refused";
  const result: Exclude<ScheduleRunOutcome, { outcome: "idle" }> =
    decision.state === "skip"
      ? { outcome: "skipped", periods: decision.periods }
      : refused
        ? { outcome: "refused", reason: decision.reason }
        : written.state === "written"
          ? { outcome: "success", rowsWritten: written.rowsWritten, bytesScanned: written.bytesScanned }
          : { outcome: "failure", detail: written.detail };

  const settled = await step.do("settle", async () => {
    const won = await deps.windows.settle(params.scheduleId, span.start, params.attempt, result.outcome, now());
    const schedule = await deps.schedules.get(params.scheduleId);
    return {
      settled: won,
      endedAt: now().toISOString(),
      schedule: schedule === undefined ? null : ScheduleRecord.encode(schedule),
    };
  });
  if (!settled.settled) return { outcome: "idle", reason: "superseded" };
  const journaled = settled.schedule === null ? undefined : ScheduleRecord.parse(settled.schedule);

  /**
   * The schedule as the settle step read it, so a retried append writes the same row and the deduped read counts it
   * once; unless the account purge erased its owner since, whose erased id is written instead of theirs.
   */
  async function recordedSchedule(): Promise<ScheduleRecord | undefined> {
    if (journaled === undefined) return undefined;
    const current = await deps.schedules.get(params.scheduleId);
    if (current === undefined) return journaled;
    const erased = current.ownerId === ERASED_PRINCIPAL || current.ownerOnBehalfOf === ERASED_PRINCIPAL;
    return erased
      ? {
          ...journaled,
          ownerKind: current.ownerKind,
          ownerId: current.ownerId,
          ownerOnBehalfOf: current.ownerOnBehalfOf,
        }
      : journaled;
  }
  const runId = scheduledRunId(params);

  const paused =
    refused && decision.pause
      ? await step.do("pause", async () => deps.schedules.pause(params.scheduleId, decision.reason, now()))
      : false;

  await step.do("log", async () => {
    const schedule = await recordedSchedule();
    if (result.outcome === "skipped") {
      if (schedule !== undefined) {
        await deps.lakehouse().queryRuns.insert([skippedRun(schedule, span, result.periods, started, runId)]);
      }
      return;
    }
    const row: QueryRun = {
      runId,
      ...(schedule === undefined
        ? { queryName: "unknown", callerKind: "person", callerId: "unknown", organizationId: null }
        : runCaller(schedule)),
      kind: "scheduled",
      outcome: result.outcome,
      bytesScanned: written.state === "written" ? written.bytesScanned : 0,
      durationMs:
        written.state === "written"
          ? written.durationMs
          : Math.max(0, new Date(settled.endedAt).getTime() - started.getTime()),
      requestId: null,
      ranAt: started,
      scheduleId: params.scheduleId,
      windowStart: span.start,
      windowEnd: span.end,
      rowsWritten: written.state === "written" ? written.rowsWritten : null,
      detail: refused ? decision.detail : written.state === "failed" ? written.detail : null,
    };
    await deps.lakehouse().queryRuns.insert([row]);
  });

  if (result.outcome !== "skipped") {
    await step.do("audit", async () => {
      const schedule = await recordedSchedule();
      if (schedule === undefined) return;
      const system = isSystemSchedule(schedule);
      const actor = system
        ? { kind: "system" as const, job: schedule.systemJob }
        : { kind: "schedule" as const, owner: ownerOf(schedule) };
      if (paused && refused) {
        await recordScheduleAction(deps.emit, {
          action: LakehouseAuditActions.schedulePaused,
          actor,
          schedule: schedule.id,
          query: schedule.queryName,
          tenant: system ? null : schedule.organizationId,
          facts: { reason: decision.reason },
        });
      }
      await recordScheduleAction(deps.emit, {
        action: LakehouseAuditActions.scheduleRun,
        outcome: result.outcome === "success" ? "success" : refused ? "denied" : "failure",
        actor,
        schedule: params.scheduleId,
        query: schedule.queryName,
        tenant: system ? null : schedule.organizationId,
        facts: {
          ...(system ? { materialization: schedule.materialization } : {}),
          windowStart: params.windowStart,
          windowEnd: params.windowEnd,
          ...(written.state === "written"
            ? { rowsWritten: written.rowsWritten, bytesScanned: written.bytesScanned }
            : { reason: refused ? decision.reason : "failure" }),
          ...(decision.state === "refused" && decision.reason === "over_ceiling"
            ? { estimatedBytes: decision.estimate, ceiling: decision.ceiling }
            : {}),
        },
      });
    });
  }
  const outcome = result;

  if (outcome.outcome === "failure") {
    throw new terminalError(`Scheduled run ${params.scheduleId} for ${params.windowStart} failed: ${outcome.detail}`);
  }
  return outcome;
}
