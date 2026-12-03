// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { SystemJobsOptions } from "@pithy-sh/basin/src/read/systemJob";
import type { SystemJobsConfig } from "../config/config";
import { LakehouseInvalidConfigError } from "../error/errors";
import type { LakehouseDefinition, LakehouseSystemJob } from "./lakehouse";

function refuse(message: string, action: string): never {
  throw new LakehouseInvalidConfigError({ message, action });
}

/** The lakehouse a job reads: the one it names, or the Worker's only one. */
function lakehouseOf(
  name: string,
  named: string | undefined,
  definitions: readonly LakehouseDefinition[],
): LakehouseDefinition {
  if (named === undefined) {
    if (definitions.length === 1) return definitions[0] as LakehouseDefinition;
    refuse(
      `System job ${name} names no lakehouse, and this Worker declares ${definitions.length}.`,
      `Name one in lakehouse({ systemJobs: { "${name}": { lakehouse } } }): ${definitions.map((one) => one.name).join(", ") || "none declared"}.`,
    );
  }
  const found = definitions.find((one) => one.name === named);
  if (found === undefined) {
    refuse(
      `System job ${name} names the lakehouse ${named}, which this Worker does not declare.`,
      "Name one of the lakehouses passed to lakehouse({ lakehouses }).",
    );
  }
  return found;
}

/** Hold each materialization that names a job to the jobs its lakehouse declares and to the tables each reads. */
function checkMaterializationJobs(definition: LakehouseDefinition): void {
  const jobs = definition.systemJobs ?? {};
  for (const { materialization } of definition.materializations) {
    const name = materialization.systemJob;
    if (name === undefined) continue;
    const job = jobs[name];
    if (job === undefined) {
      refuse(
        `Materialization ${materialization.name} of lakehouse ${definition.name} names system job ${name}, which lakehouse({ systemJobs }) does not declare for it.`,
        `Declare it: lakehouse({ systemJobs: { "${name}": { lakehouse: "${definition.name}", tables, tenants: "all" } } }).`,
      );
    }
    const outside = materialization.tables.find((table) => !job.tables.includes(table.name));
    if (outside !== undefined) {
      refuse(
        `Materialization ${materialization.name} reads ${outside.name}, which system job ${name} does not name.`,
        `Add ${outside.name} to the job's tables, or read it under another job.`,
      );
    }
  }
}

/**
 * Each lakehouse, with the system jobs that read its tables attached as `systemJobs`. A job naming a lakehouse the
 * Worker does not declare, a table its lakehouse does not declare, or no lakehouse when the Worker declares several,
 * is refused; so is a materialization naming a job its lakehouse does not declare, or reading a table its job does not
 * name. The definitions given are not changed: each one returned is a copy.
 */
export function withSystemJobs(
  definitions: readonly LakehouseDefinition[],
  declared: SystemJobsConfig,
): LakehouseDefinition[] {
  const byLakehouse = new Map<string, Record<string, LakehouseSystemJob>>(
    definitions.map((definition) => [definition.name, {}]),
  );
  for (const [name, job] of Object.entries(declared)) {
    const definition = lakehouseOf(name, job.lakehouse, definitions);
    const unknown = job.tables.find((table) => !definition.tables.some((candidate) => candidate.name === table));
    if (unknown !== undefined) {
      refuse(
        `System job ${name} names ${unknown}, which the ${definition.name} lakehouse does not declare.`,
        `Name one of its tables: ${definition.tables.map((table) => table.name).join(", ")}.`,
      );
    }
    const { lakehouse: _lakehouse, ...resolved } = job;
    (byLakehouse.get(definition.name) as Record<string, LakehouseSystemJob>)[name] = resolved;
  }
  return definitions.map((definition) => {
    const served: LakehouseDefinition = { ...definition, systemJobs: byLakehouse.get(definition.name) ?? {} };
    checkMaterializationJobs(served);
    return served;
  });
}

/**
 * A lakehouse's system jobs in the shape `createBasin({ systemJobs })` takes, each with the tables it names, so a
 * query under a job reads every other tenant-guarded table one tenant at a time. Empty when it declares none.
 */
export function basinSystemJobs(definition: LakehouseDefinition): SystemJobsOptions {
  return Object.fromEntries(
    Object.entries(definition.systemJobs ?? {}).map(([name, job]) => [
      name,
      job.tenants === "all"
        ? { tenants: "all", tables: [...job.tables] }
        : { tenants: "listed", maxTenants: job.maxTenants, tables: [...job.tables] },
    ]),
  );
}

/** The keys a request would name a system job under. No route, saved query or agent tool reads one. */
const SYSTEM_JOB_KEYS: readonly string[] = ["systemJob", "systemJobs"];

/**
 * The key a caller's input names a system job under, at its top level or in the query it carries, or undefined when
 * it names none. A system job is named in code alone, so a registry refuses input that names one rather than drop it.
 */
export function namedSystemJob(input: unknown): string | undefined {
  const keysOf = (value: unknown): readonly string[] =>
    typeof value === "object" && value !== null ? Object.keys(value) : [];
  const query = typeof input === "object" && input !== null ? (input as { query?: unknown }).query : undefined;
  return [...keysOf(input), ...keysOf(query)].find((key) => SYSTEM_JOB_KEYS.includes(key));
}

/** What a registry says to input that names a system job. */
export const SYSTEM_JOB_REFUSAL =
  "A system job is named in code, on a materialization or in lakehouse({ schedules }), never in a request.";
