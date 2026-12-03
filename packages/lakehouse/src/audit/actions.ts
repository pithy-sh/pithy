// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import type { QueryPrincipal } from "../data/identity";

/**
 * Every act on the saved-query registry, as an audit action code. **Authoring and running are distinct actions**:
 * saving, changing or deleting a query changes what the organization can ask of its data, and running one spends
 * against the bill, and the trail answers each question without the other in the way. Emitted through core's
 * `emit()` seam, so with no audit capability composed it is a no-op. A code is stable forever once a row holds one.
 */
export const LakehouseAuditActions = {
  /** A query was saved under a new name. */
  querySaved: "lakehouse/query_saved",
  /** A saved query's purpose, power, query, parameters or ceiling changed. */
  queryUpdated: "lakehouse/query_updated",
  /** A saved query was deleted. */
  queryDeleted: "lakehouse/query_deleted",
  /** A saved query ran by name, or was refused at its ceiling. */
  queryRun: "lakehouse/query_run",
  /** An ad-hoc query ran, or was refused at the cap. Records the statement. */
  adhocRun: "lakehouse/adhoc_run",
  /** A schedule was created. */
  scheduleCreated: "lakehouse/schedule_created",
  /** A schedule was paused: by a person, or by a run whose owner lost the power. */
  schedulePaused: "lakehouse/schedule_paused",
  /** A paused schedule was resumed, and the resumer became its owner. */
  scheduleResumed: "lakehouse/schedule_resumed",
  /** A schedule was deleted. */
  scheduleDeleted: "lakehouse/schedule_deleted",
  /** A schedule ran its saved query for one window, failed, or was refused before anything was sent. */
  scheduleRun: "lakehouse/schedule_run",
} as const;

/** One of the registry's audit actions. */
export type LakehouseAuditAction = (typeof LakehouseAuditActions)[keyof typeof LakehouseAuditActions];

/** The authoring actions, as opposed to the running ones. */
export const AUTHORING_ACTIONS: readonly LakehouseAuditAction[] = [
  LakehouseAuditActions.querySaved,
  LakehouseAuditActions.queryUpdated,
  LakehouseAuditActions.queryDeleted,
];

/** The longest statement an ad-hoc row records. */
export const MAX_AUDITED_STATEMENT = 4000;

/** One recorded act on the registry. */
export interface LakehouseAuditEntry {
  readonly action: LakehouseAuditAction;
  readonly outcome?: "success" | "failure" | "denied";
  /** Who acted: a person, or an agent. */
  readonly actor: QueryPrincipal;
  /** The saved query's name, or null for an ad-hoc run. */
  readonly query: string | null;
  /** The organization the act was for, or null when none was in force. */
  readonly tenant: string | null;
  /** Short, flat facts: bytes, a duration, an estimate, the statement of an ad-hoc run. */
  readonly facts?: Record<string, string | number | boolean | null>;
}

/**
 * Record one act. An agent is recorded as `actorKind: "agent"` with its own id, and the person it acted for, if any,
 * in `metadata.onBehalfOf`. A statement is cut to {@link MAX_AUDITED_STATEMENT} characters.
 */
export async function recordLakehouseAction(emit: AuditEmit, entry: LakehouseAuditEntry): Promise<void> {
  const facts: Record<string, string | number | boolean | null> = { ...(entry.facts ?? {}) };
  if (typeof facts.statement === "string") facts.statement = facts.statement.slice(0, MAX_AUDITED_STATEMENT);
  if (entry.actor.kind === "agent") facts.onBehalfOf = entry.actor.onBehalfOf;
  const outcome = entry.outcome ?? "success";
  await emit({
    action: entry.action,
    outcome,
    severity: outcome === "denied" ? "warning" : "info",
    actorType: "user",
    actorId: entry.actor.id,
    ...(entry.actor.kind === "agent" ? { actorKind: "agent" as const } : {}),
    resourceType: entry.query === null ? "lakehouse_adhoc_query" : "lakehouse_saved_query",
    resourceId: entry.query,
    tenant: entry.tenant,
    metadata: facts,
  });
}

/** One recorded act on a schedule: by a person or an agent managing it, or by the schedule itself running. */
export interface ScheduleAuditEntry {
  readonly action: LakehouseAuditAction;
  readonly outcome?: "success" | "failure" | "denied";
  /**
   * Who acted: a person or an agent managing the schedule, `schedule`, the schedule itself on its owner's behalf, for a
   * run and for the pause a run makes, or `system`, for a run of a schedule declared in code, with the system job it
   * ran under.
   */
  readonly actor:
    | QueryPrincipal
    | { readonly kind: "schedule"; readonly owner: QueryPrincipal }
    | { readonly kind: "system"; readonly job: string | null };
  readonly schedule: string;
  /** The saved query it runs, or for a schedule declared in code, its name. */
  readonly query: string;
  /** The organization the schedule runs for, or null for a schedule declared in code. */
  readonly tenant: string | null;
  readonly facts?: Record<string, string | number | boolean | null>;
}

/**
 * Record one act on a schedule, against the schedule as the resource. A run is recorded as the schedule acting, a
 * `service` principal named `schedule:<id>`, with its owner in `metadata.onBehalfOf` and `metadata.ownerKind`, so the
 * trail says the run was the schedule's and whose power it ran on. A run of a schedule declared in code is recorded as
 * the system, `actorType: "system"` with no id, and the system job it ran under in `metadata.systemJob`, since no
 * person's power stands behind it. A person or an agent managing it is recorded as
 * {@link recordLakehouseAction} records them.
 */
export async function recordScheduleAction(emit: AuditEmit, entry: ScheduleAuditEntry): Promise<void> {
  const facts: Record<string, string | number | boolean | null> = { ...(entry.facts ?? {}), query: entry.query };
  const outcome = entry.outcome ?? "success";
  const actor = entry.actor;
  const who =
    actor.kind === "system"
      ? { actorType: "system" as const, actorId: null }
      : actor.kind === "schedule"
        ? { actorType: "service" as const, actorId: `schedule:${entry.schedule}` }
        : {
            actorType: "user" as const,
            actorId: actor.id,
            ...(actor.kind === "agent" ? { actorKind: "agent" as const } : {}),
          };
  if (actor.kind === "system") {
    facts.systemJob = actor.job;
  } else if (actor.kind === "schedule") {
    facts.onBehalfOf = actor.owner.id;
    facts.ownerKind = actor.owner.kind;
    if (actor.owner.kind === "agent") facts.ownerOnBehalfOf = actor.owner.onBehalfOf;
  } else if (actor.kind === "agent") {
    facts.onBehalfOf = actor.onBehalfOf;
  }
  await emit({
    action: entry.action,
    outcome,
    severity: outcome === "denied" ? "warning" : "info",
    ...who,
    resourceType: "lakehouse_schedule",
    resourceId: entry.schedule,
    tenant: entry.tenant,
    metadata: facts,
  });
}
