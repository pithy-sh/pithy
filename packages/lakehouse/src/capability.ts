// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { MemberStandingResolver } from "@pithy-sh/core/src/access/acting";
import { composedAuditEmit } from "@pithy-sh/core/src/audit/composed";
import type { BindingSpecInput } from "@pithy-sh/core/src/capability/bindings";
import { type Capability, defineCapability } from "@pithy-sh/core/src/capability/capability";
import type { LakehouseFactory } from "@pithy-sh/core/src/capability/lakehouse";
import { runtimeTokenRegistry } from "@pithy-sh/secrets/src/tokens/runtimeTokenRegistry";
import type { z } from "zod";
import {
  LakehouseConfig,
  type SavedQueriesConfig,
  type SystemJobsConfig,
  type SystemSchedulesConfig,
} from "./config/config";
import { lakehouseTables } from "./data/tables";
import { type LakehouseDefinition, streamBindingName } from "./define/lakehouse";
import { withSystemJobs } from "./define/systemJobs";
import { LAKEHOUSE_SYNC, LakehouseInvalidConfigError } from "./error/errors";
import { savedQueryRouteTable } from "./http/routeTable";
import { EMPTY_LOCKFILE, type Lockfile, parseLockfile } from "./lock/lockfile";
import { lakehouse_0001_init } from "./migrations/0001_init";
import { lakehouse_0002_system_schedules } from "./migrations/0002_system_schedules";
import { lakehousePurge } from "./purge/contribution";
import { QUERY_RUNS_NAMESPACE, QUERY_RUNS_TABLE } from "./queries/names";
import { createLakehouse, type Lakehouse } from "./runtime/createLakehouse";
import type { AgentPowers } from "./schedules/owner";
import { lakehouseScheduleWorkflows } from "./schedules/specs";
import { resolveSystemSchedules } from "./schedules/system";
import type { ScheduleWiring } from "./schedules/wiring";
import { LAKEHOUSE_CI_PERMISSIONS, lakehouseRuntimePermissions, readRuntimeToken } from "./secret/registry";
import { PACKAGE_NAME, PACKAGE_VERSION } from "./version.generated";

/** The capability's name, and the domain of its error codes. */
export const LAKEHOUSE_CAPABILITY = "lakehouse";

/**
 * Where this capability's migrations sort in the app database. Allocated in
 * `packages/cli/src/migrations/orders.test.ts`, the one place an order is handed out.
 */
export const LAKEHOUSE_MIGRATION_ORDER = 1800;

/** Each lakehouse's factory, keyed by its name: what `c.var.lakehouse` is typed from. */
export type LakehouseFactoriesOf<L extends readonly LakehouseDefinition[]> = {
  readonly [D in L[number] as D["name"]]: LakehouseFactory<Lakehouse<D["tables"]>>;
};

/** The lakehouse capability, with its lakehouses and parsed lockfile attached for the CLI. */
export type LakehouseCapability<L extends readonly LakehouseDefinition[] = readonly LakehouseDefinition[]> =
  Capability & {
    readonly lakehouses: LakehouseFactoriesOf<L>;
    readonly lakehouseConfig: { readonly lakehouses: L; readonly lock: Lockfile };
    /** What a scheduled run reads, when the lakehouse saved queries read declares `schedules: true`. */
    readonly lakehouseSchedules?: ScheduleWiring;
  };

/** How `lakehouse()` is configured. */
export interface LakehouseOptions<L extends readonly LakehouseDefinition[]> {
  /** The lakehouses this Worker reads and writes, each from `defineLakehouse()`. */
  readonly lakehouses?: L;
  /** The committed `lakehouse.lock.json`. `pithy lakehouse sync` writes it. */
  readonly lock?: unknown;
  /**
   * Turn on saved queries: a registry of named, typed queries in D1, run by name over REST and gated per record on a
   * power, and an ad-hoc path beside it. Names the lakehouse they read, whose tables must include `queryRuns`, and
   * the power that authors them. Needs `organization`, whose role catalog declares the powers.
   */
  readonly queries?: {
    readonly lakehouse: string;
    readonly authorPower: string;
    readonly maxAdHocBytes?: number;
    readonly basePath?: string;
    /**
     * For schedules an agent owns acting for no one: the powers that agent holds in an organization, or null once it is
     * revoked. Every scheduled run asks it first. Absent, such a schedule pauses at its next run, since nothing can say
     * the agent still holds the power. A person, and an agent acting for one, are checked through `organization`.
     */
    readonly agentPowers?: AgentPowers;
  };
  /**
   * The system jobs a materialization or a config-declared schedule may run under, to read a tenant-guarded table
   * across tenants in one query, every time bound still held. Each names the tables it reads and the tenants it
   * covers: `{ tables: ["pageViews"], tenants: "all" }`, or `{ tables, tenants: "listed", maxTenants }`. Every Basin
   * the capability builds over a lakehouse declares that lakehouse's jobs. None by default.
   */
  readonly systemJobs?: z.input<typeof SystemJobsConfig>;
  /**
   * Schedules declared in code: each runs a materialization of the lakehouse `queries` names, on a cadence, as the
   * system. Only these may run under a system job; no route, saved query or agent tool can create, change or name one.
   * Needs `queries`, on a lakehouse that declares `schedules: true`.
   */
  readonly schedules?: z.input<typeof SystemSchedulesConfig>;
}

/** A composed capability's declared powers, read by shape: the organization capability's catalog. */
function declaredPowers(capability: Capability): readonly string[] | undefined {
  const roles = (capability as { organizationRoles?: { powers?: unknown } }).organizationRoles;
  const powers = roles?.powers;
  return Array.isArray(powers) && powers.every((power) => typeof power === "string") ? powers : undefined;
}

/** The lakehouse saved queries read, refused unless it is one of this Worker's and holds the run log. */
function queriesLakehouse(
  definitions: readonly LakehouseDefinition[],
  queries: SavedQueriesConfig,
): LakehouseDefinition {
  const definition = definitions.find((candidate) => candidate.name === queries.lakehouse);
  if (definition === undefined) {
    throw new LakehouseInvalidConfigError({
      message: `queries names the lakehouse ${queries.lakehouse}, which this Worker does not declare.`,
      action: "Name one of the lakehouses passed to lakehouse({ lakehouses }).",
    });
  }
  const log = definition.tables.find((table) => table.name === QUERY_RUNS_TABLE);
  if (log === undefined || log.namespace !== QUERY_RUNS_NAMESPACE) {
    throw new LakehouseInvalidConfigError({
      message: `The ${definition.name} lakehouse has no run log, so saved queries cannot record a run.`,
      action: `Add queryRuns from @pithy-sh/lakehouse/src/queries/runLog to defineLakehouse({ name: "${definition.name}", tables }), then run \`${LAKEHOUSE_SYNC}\`.`,
    });
  }
  return definition;
}

/**
 * The lakehouse capability: event and telemetry tables on Cloudflare Basin, each declared once as a Zod object.
 *
 * It serves each lakehouse on `c.var.lakehouse.<name>`, one surface per table: typed inserts into the newest version
 * through the Worker's stream binding, and typed queries over every version through Basin SQL. Queries and HTTP writes
 * use the application's one `runtime` token, read through `@pithy-sh/secrets` on the first call that needs it, so the
 * secrets capability is required and this capability adds Basin SQL Read, R2 Read and Pipelines Send to that token.
 * `pithy lakehouse sync` builds each table's stream, sink and pipeline, writes the stream bindings, and records every
 * version in the lockfile the Worker reads here.
 */
export function lakehouse<const L extends readonly LakehouseDefinition[] = readonly []>(
  options: LakehouseOptions<L> = {},
): LakehouseCapability<L> {
  const config = LakehouseConfig.parse(options);
  const definitions = withSystemJobs(config.lakehouses, config.systemJobs) as unknown as L;
  const lock = config.lock === undefined ? EMPTY_LOCKFILE : parseLockfile(config.lock);

  const factories: Record<string, LakehouseFactory> = {};
  const bindings = new Map<string, string>();
  for (const definition of definitions) {
    if (definition.name in factories) {
      throw new LakehouseInvalidConfigError({
        message: `Two lakehouses are named ${definition.name}. Each name is one key on c.var.lakehouse.`,
      });
    }
    for (const table of definition.tables) {
      const binding = streamBindingName(definition.name, table.name);
      const owner = bindings.get(binding);
      if (owner !== undefined) {
        throw new LakehouseInvalidConfigError({
          message: `${owner} and ${definition.name}.${table.name} would both write through the stream binding ${binding}. Rename one of the tables or lakehouses.`,
        });
      }
      bindings.set(binding, `${definition.name}.${table.name}`);
    }
    factories[definition.name] = (env) =>
      createLakehouse(env, definition, { lock, token: () => readRuntimeToken(env) });
  }

  const queries = config.queries;
  const queried = queries === undefined ? undefined : queriesLakehouse(definitions, queries);
  const scheduling = queried?.schedules === true;
  const systemSchedules = resolveSystemSchedules(config.schedules, queried);
  const runtimePermissions = lakehouseRuntimePermissions(definitions);
  /** Filled by `compose`, which runs before any route mounts. */
  const wiring: {
    powers: readonly string[];
    standing: MemberStandingResolver | undefined;
    composition: readonly Capability[];
  } = { powers: [], standing: undefined, composition: [] };
  const requiredBindings: BindingSpecInput[] = [];
  // The app database the saved-query records live in. Only saved queries use D1.
  if (queries !== undefined) requiredBindings.push({ type: "d1", name: "DB" });

  const capability = defineCapability({
    name: LAKEHOUSE_CAPABILITY,
    version: PACKAGE_VERSION,
    package: PACKAGE_NAME,
    config: LakehouseConfig,
    dependsOn: ["secrets"],
    secretRegistry: runtimeTokenRegistry(runtimePermissions),
    runtimePermissions,
    ciPermissions: LAKEHOUSE_CI_PERMISSIONS,
    lakehouses: factories,
    requiredBindings,
    ...(queries === undefined || queried === undefined
      ? {}
      : {
          // The power that authors queries, declared so tenancy refuses a catalog that places it on no role.
          powers: [queries.authorPower],
          compose: ({ capabilities }: { capabilities: readonly Capability[] }) => {
            const tenancy = capabilities.find((candidate) => candidate.name === "organization");
            if (tenancy === undefined) {
              throw new LakehouseInvalidConfigError({
                message: "Saved queries are gated on powers, and organization is not composed.",
                action:
                  "Add organization() with a role catalog that declares queries.authorPower and each power a saved query names.",
              });
            }
            const powers = declaredPowers(tenancy) ?? [];
            if (!powers.includes(queries.authorPower)) {
              throw new LakehouseInvalidConfigError({
                message: `queries.authorPower \`${queries.authorPower}\` is not declared by your role catalog.`,
                action: "Declare it in defineRoles({ powers }) and give it to the role meant to author queries.",
                detail: `declared powers: ${powers.join(", ")}`,
              });
            }
            wiring.powers = powers;
            wiring.standing = capabilities.find((candidate) => candidate.memberStanding)?.memberStanding;
            wiring.composition = capabilities;
          },
          purge: lakehousePurge({
            definition: queried,
            lock,
            surface: (env: Record<string, unknown>) => factories[queried.name]?.(env),
            token: readRuntimeToken,
          }),
          ...(scheduling ? { workflows: lakehouseScheduleWorkflows } : {}),
          databases: {
            app: {
              binding: "DB",
              tables: lakehouseTables(),
              migrationOrder: LAKEHOUSE_MIGRATION_ORDER,
              migrations: {
                "0001_init": lakehouse_0001_init,
                "0002_system_schedules": lakehouse_0002_system_schedules,
              },
            },
          },
          routes: {
            declared: savedQueryRouteTable(queries.basePath, { schedules: scheduling }),
            load: async () =>
              (await import("./http/routes")).registerSavedQueryRoutes({
                config: queries,
                tables: queried.tables,
                declaredPowers: () => wiring.powers,
                schedules: scheduling,
              }),
          },
        }),
  });
  const schedules: ScheduleWiring | undefined =
    scheduling && queries !== undefined && queried !== undefined
      ? {
          definition: queried,
          lock,
          config: queries,
          tables: queried.tables,
          surface: (env) => (factories[queried.name] as LakehouseFactory)(env),
          standing: () => wiring.standing,
          ...(options.queries?.agentPowers === undefined ? {} : { agentPowers: options.queries.agentPowers }),
          systemSchedules,
          auditFor: (env) => composedAuditEmit(wiring.composition, env),
        }
      : undefined;
  return Object.assign(capability, {
    lakehouses: factories as LakehouseFactoriesOf<L>,
    lakehouseConfig: { lakehouses: definitions, lock },
    ...(schedules === undefined ? {} : { lakehouseSchedules: schedules }),
  });
}

/** Whether a composed capability is the lakehouse capability. */
export function isLakehouseCapability(capability: Capability): capability is LakehouseCapability {
  return capability.name === LAKEHOUSE_CAPABILITY && "lakehouseConfig" in capability;
}
