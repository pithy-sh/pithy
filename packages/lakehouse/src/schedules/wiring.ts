// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Table } from "@pithy-sh/basin/src/table/define";
import type { MemberStandingResolver } from "@pithy-sh/core/src/access/acting";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import type { LakehouseFactory } from "@pithy-sh/core/src/capability/lakehouse";
import type { SavedQueriesConfig } from "../config/config";
import type { LakehouseDefinition } from "../define/lakehouse";
import type { Lockfile } from "../lock/lockfile";
import type { AgentPowers } from "./owner";
import type { SystemSchedule } from "./system";

/**
 * What a scheduled run reads off the composed lakehouse capability: the lakehouse saved queries read and its
 * lockfile, the saved-query config, the member check and audit recorder composition found, and the adopter's agent
 * registry, and the schedules declared in code. Attached by `lakehouse()` when its saved-query lakehouse declares
 * `schedules: true`.
 */
export interface ScheduleWiring {
  readonly definition: LakehouseDefinition;
  readonly lock: Lockfile;
  readonly config: SavedQueriesConfig;
  readonly tables: readonly Table[];
  /** The lakehouse's surface over one run's env: the plan a ceiling reads, and the run log. */
  readonly surface: LakehouseFactory;
  /** The member check composition found, or undefined before `compose` or with no tenancy composed. */
  readonly standing: () => MemberStandingResolver | undefined;
  readonly agentPowers?: AgentPowers;
  /** The schedules `lakehouse({ schedules })` declares, which each tick writes as rows owned by the system. */
  readonly systemSchedules: readonly SystemSchedule[];
  /** The audit recorder for code with no request, over one run's env. */
  readonly auditFor: (env: Record<string, unknown>) => AuditEmit;
}
