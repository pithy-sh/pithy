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
