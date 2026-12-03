// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { DEFAULT_MAX_TENANTS } from "@pithy-sh/basin/src/read/systemJob";
import { z } from "zod";
import { QUERY_NAME } from "../data/identity";
import { ScheduleArguments } from "../data/schedule";
import { isLakehouseDefinition, type LakehouseDefinition } from "../define/lakehouse";
import { CadenceInput } from "../schedules/cadence";

/** The ad-hoc cap's default: one GiB scanned. */
export const DEFAULT_MAX_ADHOC_BYTES = 1024 ** 3;

/** The `queries` block: the saved-query registry, its routes, and the ad-hoc path. */
export const SavedQueriesConfig = z
  .object({
    lakehouse: z
      .string()
      .min(1)
      .describe(
        "The lakehouse saved queries read, by name. Its tables must include queryRuns, the run log every run appends to.",
      ),
    authorPower: z
      .string()
      .min(1)
      .describe(
        "The power that lets a caller save, change and delete queries, and run ad-hoc ones. Your role catalog must declare it.",
      ),
    maxAdHocBytes: z
      .int()
      .min(1)
      .default(DEFAULT_MAX_ADHOC_BYTES)
      .describe("The most bytes an ad-hoc query may scan, by its EXPLAIN estimate. One GiB by default."),
    basePath: z
      .string()
      .regex(/^\/[a-z0-9/-]*[a-z0-9]$/)
      .default("/lakehouse")
      .describe("Where the saved-query routes mount. `/lakehouse` by default."),
  })
  .describe("Saved queries: named, typed, power-gated queries callable over REST, and an ad-hoc path beside them.");
export type SavedQueriesConfig = z.output<typeof SavedQueriesConfig>;

/** What a system job's name may be: kebab-case, as `.$systemJob(name)` and a materialization's `systemJob` name it. */
export const SYSTEM_JOB_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const systemJobFields = {
  lakehouse: z
    .string()
    .min(1)
    .optional()
    .describe("The lakehouse whose tables the job reads, by name. Needed only when the Worker composes more than one."),
  tables: z
    .array(z.string().min(1).describe("A table the job reads, as defineTable names it."))
    .min(1)
    .describe(
      "The tables a query under the job reads across tenants. Each is one of the lakehouse's tables, and a materialization naming the job reads no other.",
    ),
};

/** One system job: the tables it reads across tenants, and how many tenants one query under it covers. */
export const SystemJobConfig = z
  .discriminatedUnion("tenants", [
    z
      .strictObject({
        ...systemJobFields,
        tenants: z.literal("all").describe("Every tenant: a query under the job takes no tenant filter."),
      })
      .describe("A job that reads every tenant."),
    z
      .strictObject({
        ...systemJobFields,
        tenants: z
          .literal("listed")
          .describe("The tenants a query names: a tenantField IN (…) list, or tenantField = ?."),
        maxTenants: z
          .int()
          .positive()
          .default(DEFAULT_MAX_TENANTS)
          .describe("The longest IN (…) list a query under the job may name. 1000 by default."),
      })
      .describe("A job that reads a capped list of tenants."),
  ])
  .describe("A background job that reads several tenants in one query, declared in code and never in a request.");
export type SystemJobConfig = z.output<typeof SystemJobConfig>;

/** Every system job a Worker declares, by name. */
export const SystemJobsConfig = z
  .record(
    z
      .string()
      .regex(SYSTEM_JOB_NAME, "A system job's name is kebab-case, such as daily-rollup.")
      .describe("The job's name, as a materialization's systemJob names it."),
    SystemJobConfig,
  )
  .describe(
    "The system jobs this Worker declares, by kebab-case name. Each lakehouse's Basin is built with the jobs that read its tables.",
  );
export type SystemJobsConfig = z.output<typeof SystemJobsConfig>;

/** One schedule declared in code: a materialization run on a cadence, owned by the system. */
export const SystemScheduleConfig = z
  .strictObject({
    materialization: z
      .string()
      .regex(/^[a-z][a-zA-Z0-9]*$/)
      .describe(
        "The materialization each run runs, as defineMaterialization names it. One the saved-query lakehouse declares.",
      ),
    cadence: CadenceInput.describe("When it runs."),
    window: z
      .strictObject({
        from: z.string().min(1).describe("The date parameter bound to the window's first instant."),
        to: z.string().min(1).describe("The date parameter bound to the instant after the window."),
      })
      .optional()
      .describe("The materialization's parameters each run binds to its window. `from` and `to` by default."),
    arguments: ScheduleArguments.default({}).describe(
      "Fixed values for the materialization's other parameters, bound on every run. A date is its ISO-8601 string.",
    ),
  })
  .describe(
    "A schedule declared in code: a materialization run into its derived table on a cadence, owned by the system. Only such a schedule runs under a system job.",
  );
export type SystemScheduleConfig = z.output<typeof SystemScheduleConfig>;

/** Every schedule a Worker declares in code, by name. */
export const SystemSchedulesConfig = z
  .record(
    z
      .string()
      .max(64)
      .regex(QUERY_NAME, "A schedule's name is kebab-case, such as daily-pages-all.")
      .describe("The schedule's name, unique in the Worker."),
    SystemScheduleConfig,
  )
  .describe("The schedules this Worker declares in code, by kebab-case name.");
export type SystemSchedulesConfig = z.output<typeof SystemSchedulesConfig>;

/** The `lakehouse({ … })` block of a Worker's `pithy.config.ts`. */
export const LakehouseConfig = z
  .object({
    lakehouses: z
      .array(
        z
          .custom<LakehouseDefinition>(isLakehouseDefinition, "Expected a lakehouse from defineLakehouse().")
          .describe("One lakehouse, from defineLakehouse()."),
      )
      .default([])
      .describe("The lakehouses this Worker reads and writes, each served on c.var.lakehouse.<name>."),
    lock: z
      .unknown()
      .optional()
      .describe(
        'The committed lakehouse.lock.json, imported with `with { type: "json" }`. `pithy lakehouse sync` writes it. Absent, every lakehouse answers lakehouse/not_synced.',
      ),
    queries: SavedQueriesConfig.optional().describe(
      "Turn on saved queries. Absent, the capability mounts no route and needs no D1.",
    ),
    systemJobs: SystemJobsConfig.default({}).describe(
      "The system jobs a materialization or a schedule declared here may run under, to read across tenants. Every Basin the capability builds over a lakehouse receives that lakehouse's jobs. None by default, so every cross-tenant read is refused.",
    ),
    schedules: SystemSchedulesConfig.default({}).describe(
      "Schedules declared in code, each a materialization of the saved-query lakehouse run on a cadence as the system. Only these may run under a system job. The scheduler writes each as a schedule row no request can create, change or name.",
    ),
  })
  .describe("The lakehouse capability's configuration.");
export type LakehouseConfig = z.output<typeof LakehouseConfig>;
