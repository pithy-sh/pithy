// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  type Expression,
  expressionBuilder,
  type KyselyPlugin,
  type OperationNode,
  type PluginTransformQueryArgs,
  type PluginTransformResultArgs,
  type QueryId,
  type QueryResult,
  RawNode,
  type RootOperationNode,
  SelectQueryNode,
  type UnknownRow,
} from "kysely";
import { BasinSqlError } from "kysely-basin/src/error";
import {
  type GuardedTable,
  RequiredPredicatePlugin,
  type TenantRelaxation,
} from "kysely-basin/src/guard/requiredPredicate";
import { z } from "zod";
import { BasinError } from "../error";

declare module "kysely" {
  interface SelectQueryBuilder<DB, TB extends keyof DB, O> {
    /**
     * Run this query under a system job declared on `createBasin({ systemJobs })`, so it may read across
     * tenants as the job's mode allows. Every time bound still holds. Name it on the outermost query: it
     * covers that query's subqueries, CTEs and union branches, and nothing outside it.
     */
    $systemJob(name: string): SelectQueryBuilder<DB, TB, O>;
  }
}

/** What a refusal for a missing tenant filter adds, so an ordinary query's author finds the opt-in. */
export const SYSTEM_JOB_HINT =
  "A query that must read across tenants names a system job declared on createBasin({ systemJobs }) with .$systemJob(name).";

/** The cap a `listed` job takes when it declares none. */
export const DEFAULT_MAX_TENANTS = 1000;

const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** The tables a job covers, by the name each was defined with. A job that names none covers every guarded table. */
const JobTables = z
  .array(z.string().min(1).describe("A table's name, as defineTable({ name }) gives it."))
  .min(1)
  .optional()
  .describe(
    "The tables a query under the job may read across tenants. Every other guarded table still takes tenantField = ?. Omitted, the job covers every guarded table.",
  );

/** One system job's declaration: how many tenants a query run under it may read, and in which tables. */
export const SystemJob = z
  .discriminatedUnion("tenants", [
    z
      .strictObject({
        tenants: z.literal("all").describe("Every tenant: a query under the job takes no tenant filter."),
        tables: JobTables,
      })
      .describe("A job that reads every tenant."),
    z
      .strictObject({
        tenants: z
          .literal("listed")
          .describe("The tenants a query names: a tenantField IN (…) list, or tenantField = ?."),
        maxTenants: z
          .number()
          .int()
          .positive()
          .default(DEFAULT_MAX_TENANTS)
          .describe("The longest IN (…) list a query under the job may name."),
        tables: JobTables,
      })
      .describe("A job that reads a list of tenants, capped."),
  ])
  .describe("A background job that may read several tenants in one query.");
export type SystemJob = z.output<typeof SystemJob>;

/** Every system job a Basin declares, by name. */
export const SystemJobsOptions = z
  .record(
    z.string().regex(NAME, "a system job's name is kebab-case, such as session-closure").describe("The job's name."),
    SystemJob,
  )
  .describe("The system jobs a Basin declares, by kebab-case name.");
export type SystemJobsOptions = z.input<typeof SystemJobsOptions>;

/** Validate a Basin's `systemJobs`, filling each `listed` job's default cap. */
export function parseSystemJobs(declared: SystemJobsOptions | undefined): Readonly<Record<string, SystemJob>> {
  const parsed = SystemJobsOptions.safeParse(declared ?? {});
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const path = issue?.path.join(".") ?? "";
  throw new BasinError(
    "refused",
    `systemJobs is refused${path === "" ? "" : ` at ${path}`}: ${issue?.message ?? "invalid"}. Declare each job as { tenants: "all", tables? } or { tenants: "listed", maxTenants?, tables? }.`,
  );
}

/** Marks a node as naming a system job. `Symbol.for`, so two copies of this package read each other's marks. */
const JOB = Symbol.for("@pithy-sh/basin/systemJob");

type Marker = RawNode & { readonly [JOB]: string };

function isMarker(node: unknown): node is Marker {
  return typeof node === "object" && node !== null && typeof (node as { [JOB]?: unknown })[JOB] === "string";
}

/** An end modifier that compiles to nothing and names the job, read and dropped before any other plugin runs. */
function markerOf(name: string): Expression<unknown> {
  const node: Marker = Object.freeze({ ...RawNode.createWithSql(""), [JOB]: name });
  return { expressionType: undefined, toOperationNode: () => node } as unknown as Expression<unknown>;
}

function isNode(value: unknown): value is OperationNode {
  return typeof value === "object" && value !== null && typeof (value as { kind?: unknown }).kind === "string";
}

/** A node with its system-job marks dropped, rebuilt only where something changed, and the names they held. */
function strip(node: OperationNode, names: string[]): OperationNode {
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (Array.isArray(value)) {
      const kept = value.filter((item) => {
        if (typeof item !== "object" || item === null) return true;
        const raw = (item as { rawModifier?: unknown }).rawModifier;
        if (!isMarker(raw)) return true;
        names.push(raw[JOB]);
        return false;
      });
      const mapped = kept.map((item) => (isNode(item) ? strip(item, names) : item));
      if (mapped.length !== value.length || mapped.some((item, index) => item !== value[index])) changed = true;
      next[key] = mapped.length === 0 && key === "endModifiers" ? undefined : Object.freeze(mapped);
    } else if (isNode(value)) {
      const mapped = strip(value, names);
      if (mapped !== value) changed = true;
      next[key] = mapped;
    } else {
      next[key] = value;
    }
  }
  if (!changed) return node;
  if (next.endModifiers === undefined) delete next.endModifiers;
  return Object.freeze(next) as unknown as OperationNode;
}

/** Puts `$systemJob` on Kysely's select query builders. It adds a mark and nothing else; only a Basin's {@link SystemJobs} gives it meaning. */
function installSystemJob(): void {
  const prototype = Object.getPrototypeOf(expressionBuilder<Record<string, object>>().selectFrom("t")) as object;
  if (Object.hasOwn(prototype, "$systemJob")) return;
  Object.defineProperty(prototype, "$systemJob", {
    value: function systemJob(this: { modifyEnd(modifier: Expression<unknown>): unknown }, name: unknown) {
      if (typeof name !== "string" || name === "") {
        throw new BasinError("refused", "$systemJob() takes the name of a system job declared on createBasin.");
      }
      return this.modifyEnd(markerOf(name));
    },
  });
}

/**
 * The system jobs one Basin declares, and the plugins that carry a job from a query to the tenant guard.
 *
 * `.$systemJob(name)` adds a mark to its query. {@link reader}, installed before every other plugin,
 * drops every mark and keeps the outermost query's job by the id Kysely gave the query, so the guard
 * built by {@link guard} relaxes that query alone: `all` takes no tenant filter, `listed` takes an
 * `IN (…)` list up to the job's cap. A pass with no mark forgets what an earlier pass of the same id
 * kept. A job this Basin does not declare, a mark on a subquery alone, and two jobs in one query are
 * refused. {@link recorder}, installed last, ties the job to the query as compiled, for the cost report.
 */
export class SystemJobs {
  readonly #declared: Readonly<Record<string, SystemJob>>;
  readonly #byQuery = new WeakMap<QueryId, string>();
  readonly #byNode = new WeakMap<OperationNode, string>();

  /** Drops every system-job mark and keeps the query's job. Install it first. */
  readonly reader: KyselyPlugin;
  /** Ties the job to the node the compiler is handed. Install it last. */
  readonly recorder: KyselyPlugin;

  constructor(declared: Readonly<Record<string, SystemJob>>) {
    installSystemJob();
    this.#declared = declared;
    this.reader = {
      transformQuery: (args: PluginTransformQueryArgs) => this.#read(args),
      transformResult: async (args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> => args.result,
    };
    this.recorder = {
      transformQuery: (args: PluginTransformQueryArgs) => {
        const job = this.#byQuery.get(args.queryId);
        if (job !== undefined) this.#byNode.set(args.node, job);
        return args.node;
      },
      transformResult: async (args: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> => args.result,
    };
  }

  /** Whether this Basin declares a job by that name. */
  has(name: string): boolean {
    return Object.hasOwn(this.#declared, name);
  }

  /** The job a compiled query ran under, from the node the compiler was handed. */
  jobOf(node: OperationNode): string | undefined {
    return this.#byNode.get(node);
  }

  /**
   * The tenant guard over `tables`, relaxed for a query that names a declared job, in the guarded tables that job
   * covers. `owners` maps a guarded name to the table it reads, as a job names it; a name it leaves out is its own.
   */
  guard(
    tables: Readonly<Record<string, GuardedTable>>,
    owners: Readonly<Record<string, string>> = {},
  ): RequiredPredicatePlugin {
    const keys = Object.keys(tables);
    return new RequiredPredicatePlugin({
      tables,
      relaxation: (queryId) => this.#relaxation(queryId, keys, owners),
      tenantHint: SYSTEM_JOB_HINT,
    });
  }

  #relaxation(
    queryId: QueryId,
    keys: readonly string[],
    owners: Readonly<Record<string, string>>,
  ): TenantRelaxation | undefined {
    const name = this.#byQuery.get(queryId);
    const job = name === undefined ? undefined : this.#declared[name];
    if (name === undefined || job === undefined) return undefined;
    const covered = job.tables;
    const scope = covered === undefined ? {} : { tables: keys.filter((key) => covered.includes(owners[key] ?? key)) };
    return job.tenants === "all"
      ? { tenants: "any", name: `system job ${name}`, ...scope }
      : { tenants: "list", maxValues: job.maxTenants, name: `system job ${name}`, ...scope };
  }

  #read({ node, queryId }: PluginTransformQueryArgs): RootOperationNode {
    this.#byQuery.delete(queryId);
    const outer: string[] = [];
    const inner: string[] = [];
    let stripped: OperationNode = node;
    if (SelectQueryNode.is(node) && node.endModifiers?.some((modifier) => isMarker(modifier.rawModifier))) {
      const endModifiers = node.endModifiers.filter((modifier) => {
        if (!isMarker(modifier.rawModifier)) return true;
        outer.push(modifier.rawModifier[JOB]);
        return false;
      });
      const { endModifiers: _dropped, ...rest } = node;
      const unmarked: SelectQueryNode = endModifiers.length === 0 ? rest : { ...rest, endModifiers };
      stripped = unmarked;
    }
    stripped = strip(stripped, inner);
    const names = [...new Set([...outer, ...inner])];
    if (names.length === 0) return node;
    if (names.length > 1) {
      throw new BasinSqlError(`One query names two system jobs: ${names.join(" and ")}. Name one.`);
    }
    const [name] = names as [string];
    if (outer.length === 0) {
      throw new BasinSqlError(
        `System job ${name} is named on a subquery alone, which cannot widen the query around it. Name it on the outermost query.`,
      );
    }
    if (!this.has(name)) {
      const declared = Object.keys(this.#declared);
      throw new BasinSqlError(
        `"${name}" is not a system job this Basin declares. ${declared.length === 0 ? "It declares none." : `It declares ${declared.join(", ")}.`}`,
      );
    }
    this.#byQuery.set(queryId, name);
    return stripped as RootOperationNode;
  }
}
