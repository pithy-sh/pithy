// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { AuditAction, type AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { describe, expect, test } from "vitest";
import {
  AUTHORING_ACTIONS,
  LakehouseAuditActions,
  MAX_AUDITED_STATEMENT,
  recordLakehouseAction,
  recordScheduleAction,
} from "./actions";

describe("recordLakehouseAction", () => {
  test("records a person's act against the saved query and its tenant", async () => {
    const events: AuditEventInput[] = [];
    await recordLakehouseAction(async (event) => void events.push(event), {
      action: LakehouseAuditActions.querySaved,
      actor: { kind: "person", id: "user-1", onBehalfOf: null },
      query: "top-pages",
      tenant: "org-1",
      facts: { power: "analytics:read" },
    });
    expect(events).toEqual([
      {
        action: "lakehouse/query_saved",
        outcome: "success",
        severity: "info",
        actorType: "user",
        actorId: "user-1",
        resourceType: "lakehouse_saved_query",
        resourceId: "top-pages",
        tenant: "org-1",
        metadata: { power: "analytics:read" },
      },
    ]);
  });

  test("records an agent as an agent, with the person it acted for", async () => {
    const events: AuditEventInput[] = [];
    await recordLakehouseAction(async (event) => void events.push(event), {
      action: LakehouseAuditActions.queryRun,
      actor: { kind: "agent", id: "explorer", onBehalfOf: "user-1" },
      query: "top-pages",
      tenant: null,
    });
    expect(events[0]).toMatchObject({ actorId: "explorer", actorKind: "agent", metadata: { onBehalfOf: "user-1" } });
  });

  test("records an ad-hoc run against no saved query, its statement cut short, a refusal at warning", async () => {
    const events: AuditEventInput[] = [];
    await recordLakehouseAction(async (event) => void events.push(event), {
      action: LakehouseAuditActions.adhocRun,
      outcome: "denied",
      actor: { kind: "person", id: "user-1", onBehalfOf: null },
      query: null,
      tenant: "org-1",
      facts: { statement: "x".repeat(MAX_AUDITED_STATEMENT + 10) },
    });
    expect(events[0]).toMatchObject({ resourceType: "lakehouse_adhoc_query", resourceId: null, severity: "warning" });
    expect(String(events[0]?.metadata?.statement)).toHaveLength(MAX_AUDITED_STATEMENT);
  });

  test("authoring and running are distinct actions, every one a valid lakehouse code", () => {
    const codes = Object.values(LakehouseAuditActions);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code.startsWith("lakehouse/")).toBe(true);
      expect(AuditAction.safeParse(code).success).toBe(true);
    }
    expect(AUTHORING_ACTIONS).not.toContain(LakehouseAuditActions.queryRun);
    expect(AUTHORING_ACTIONS).not.toContain(LakehouseAuditActions.adhocRun);
  });
});

describe("recordScheduleAction", () => {
  test("records a run as the schedule, a service principal, on its owner's behalf", async () => {
    const events: AuditEventInput[] = [];
    await recordScheduleAction(async (event) => void events.push(event), {
      action: LakehouseAuditActions.scheduleRun,
      actor: { kind: "schedule", owner: { kind: "agent", id: "explorer", onBehalfOf: "user-1" } },
      schedule: "sch-1",
      query: "daily-pages",
      tenant: "org-1",
      facts: { rowsWritten: 12 },
    });
    expect(events).toEqual([
      {
        action: "lakehouse/schedule_run",
        outcome: "success",
        severity: "info",
        actorType: "service",
        actorId: "schedule:sch-1",
        resourceType: "lakehouse_schedule",
        resourceId: "sch-1",
        tenant: "org-1",
        metadata: {
          rowsWritten: 12,
          query: "daily-pages",
          onBehalfOf: "explorer",
          ownerKind: "agent",
          ownerOnBehalfOf: "user-1",
        },
      },
    ]);
  });

  test("records a run of a schedule declared in code as the system, naming the job it ran under", async () => {
    const events: AuditEventInput[] = [];
    await recordScheduleAction(async (event) => void events.push(event), {
      action: LakehouseAuditActions.scheduleRun,
      actor: { kind: "system", job: "daily-rollup" },
      schedule: "sch-2",
      query: "daily-pages-all",
      tenant: null,
      facts: { materialization: "allTenantsPages", rowsWritten: 40 },
    });
    expect(events).toEqual([
      {
        action: "lakehouse/schedule_run",
        outcome: "success",
        severity: "info",
        actorType: "system",
        actorId: null,
        resourceType: "lakehouse_schedule",
        resourceId: "sch-2",
        tenant: null,
        metadata: {
          materialization: "allTenantsPages",
          rowsWritten: 40,
          query: "daily-pages-all",
          systemJob: "daily-rollup",
        },
      },
    ]);
  });

  test("records a person managing a schedule as that person, a refusal at warning", async () => {
    const events: AuditEventInput[] = [];
    await recordScheduleAction(async (event) => void events.push(event), {
      action: LakehouseAuditActions.schedulePaused,
      outcome: "denied",
      actor: { kind: "agent", id: "helper", onBehalfOf: "user-2" },
      schedule: "sch-1",
      query: "daily-pages",
      tenant: "org-1",
    });
    expect(events[0]).toMatchObject({
      actorType: "user",
      actorId: "helper",
      actorKind: "agent",
      severity: "warning",
      metadata: { onBehalfOf: "user-2", query: "daily-pages" },
    });
  });
});
