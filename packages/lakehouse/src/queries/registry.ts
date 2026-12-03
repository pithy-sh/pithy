// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { ExecuteResult } from "@pithy-sh/basin/src/basin";
import type { Table } from "@pithy-sh/basin/src/table/define";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import { ForbiddenError, PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { Compilable, CompiledQuery, Kysely } from "kysely";
import { type LakehouseAuditAction, LakehouseAuditActions, recordLakehouseAction } from "../audit/actions";
import type { QueryPrincipal } from "../data/identity";
import type { SavedQueryRecord } from "../data/records";
import type { SavedQueryStore } from "../data/store";
import { namedSystemJob, SYSTEM_JOB_REFUSAL } from "../define/systemJobs";
import {
  LakehouseInvalidQueryError,
  LakehouseOverCapError,
  LakehouseQueryNotFoundError,
  LakehouseUndeclaredPowerError,
} from "../error/errors";
import { checkSpec } from "./check";
import { type AnyTables, compileSpec, type SpecQuery } from "./compile";
import type { ParameterDeclarations } from "./declarations";
import { type CostEstimate, planEstimate } from "./estimate";
import { bindArguments, type ParameterValue, sampleArguments } from "./parameters";
import { type QueryRun, UNSCHEDULED } from "./runLog";
import type { QuerySpec } from "./spec";
import { foldStats, type RunStats, type RunWindow, statsQuery } from "./stats";

/** Who calls the registry: the principal, the organization it acts for, and what its role there allows. */
export interface QueryCaller {
  readonly principal: QueryPrincipal;
  readonly organizationId: string | null;
  /** Whether the caller's role holds a power. False for every power when no organization is in force. */
  roleAllows(power: string): boolean;
}

/**
 * The id a `bind: "caller"` parameter takes: the signed-in person an agent acts for, or the principal's own id when it
 * acts for no one. An agent id a request names is the person's claim, never proof of who runs the query.
 */
function boundCallerId(principal: QueryPrincipal): string {
  return principal.onBehalfOf ?? principal.id;
}

/** The part of a lakehouse surface the registry runs queries on and writes the run log through. */
export interface QueryLakehouse {
  readonly db: unknown;
  execute<Row>(query: Compilable<Row>): Promise<ExecuteResult<Row>>;
  /** The statement `execute` would send, through every guard. A refused query throws `lakehouse/query_refused`. */
  compile<Row>(query: Compilable<Row>): Promise<CompiledQuery<Row>>;
  readonly queryRuns: { insert(rows: readonly QueryRun[]): Promise<unknown> };
}

/** What a save or an update carries. */
export interface SaveQueryInput {
  readonly name: string;
  readonly purpose: string;
  readonly power: string;
  readonly query: QuerySpec;
  readonly parameters: ParameterDeclarations;
  readonly maxBytesScanned?: number | null;
}

/** An ad-hoc query: the same shape a saved one holds, with no name. */
export interface AdHocQuery {
  readonly query: QuerySpec;
  readonly parameters: ParameterDeclarations;
}

/** What a run returned and what it cost. */
export interface QueryResult {
  readonly rows: Record<string, unknown>[];
  readonly bytesScanned: number;
  readonly durationMs: number;
  readonly requestId: string;
}

/** An ad-hoc run's result, with the estimate it was let through on. */
export interface AdHocResult extends QueryResult {
  readonly estimate: CostEstimate;
}

/** How the registry is configured. */
export interface SavedQueriesOptions {
  readonly store: SavedQueryStore;
  /** The lakehouse queries read, with the run log among its tables. Built on first use. */
  readonly lakehouse: () => QueryLakehouse;
  /** That lakehouse's tables, which a query may read. */
  readonly tables: readonly Table[];
  /** Every power the role catalog declares. A record naming any other is refused at save. */
  readonly declaredPowers: readonly string[];
  /** The power that lets a caller save, change and delete queries, and run ad-hoc ones. */
  readonly authorPower: string;
  /** The most bytes an ad-hoc query's estimate may reach. */
  readonly maxAdHocBytes: number;
  readonly emit: AuditEmit;
  readonly now?: () => Date;
  /** Told of a run-log row that could not be written. The run's answer still goes back. */
  readonly onRunLogFailure?: (error: unknown) => void;
}

/** The saved-query registry, and the ad-hoc path beside it. */
export interface SavedQueries {
  save(input: SaveQueryInput, caller: QueryCaller): Promise<SavedQueryRecord>;
  update(input: SaveQueryInput, caller: QueryCaller): Promise<SavedQueryRecord>;
  remove(name: string, caller: QueryCaller): Promise<void>;
  get(name: string, caller: QueryCaller): Promise<SavedQueryRecord>;
  /** Every record the caller may run or author. An agent reads this as its tool list. */
  list(caller: QueryCaller): Promise<SavedQueryRecord[]>;
  run(name: string, args: unknown, caller: QueryCaller): Promise<QueryResult>;
  stats(name: string, window: RunWindow, caller: QueryCaller): Promise<RunStats>;
  estimate(adHoc: AdHocQuery, args: unknown, caller: QueryCaller): Promise<CostEstimate>;
  runAdHoc(adHoc: AdHocQuery, args: unknown, caller: QueryCaller): Promise<AdHocResult>;
}

function requireAuthor(caller: QueryCaller, authorPower: string, what: string): void {
  if (caller.roleAllows(authorPower)) return;
  throw new ForbiddenError({
    message: `Your role does not allow \`${authorPower}\`.`,
    detail: `${caller.principal.kind} ${caller.principal.id} asked to ${what} without ${authorPower}`,
  });
}

function notFound(name: string, detail: string): never {
  throw new LakehouseQueryNotFoundError({ detail: `${name}: ${detail}` });
}

/**
 * The registry over a store and a lakehouse. Every check is here rather than in a route, so an agent calling it in
 * the Worker is held to exactly what an HTTP caller is: authoring takes the author power, a run takes the record's
 * power, arguments are validated and inlined through the literal encoder, every run appends one row to the Basin run
 * log and writes nothing to D1, and every act is audited, authoring and running as distinct actions.
 */
/** Refuse input that names a system job: a saved or ad-hoc query is held to its tenant, always. */
function refuseSystemJob(input: unknown, what: string): void {
  const key = namedSystemJob(input);
  if (key === undefined) return;
  throw new LakehouseInvalidQueryError({ message: SYSTEM_JOB_REFUSAL, detail: `asked to ${what} naming ${key}` });
}

export function createSavedQueries(options: SavedQueriesOptions): SavedQueries {
  const now = options.now ?? (() => new Date());
  const db = () => options.lakehouse().db as Kysely<AnyTables>;

  const record = (
    action: LakehouseAuditAction,
    caller: QueryCaller,
    query: string | null,
    facts: Record<string, string | number | boolean | null> = {},
    outcome: "success" | "failure" | "denied" = "success",
  ) =>
    recordLakehouseAction(options.emit, {
      action,
      outcome,
      actor: caller.principal,
      query,
      tenant: caller.organizationId,
      facts,
    });

  /**
   * Hold a query to the lakehouse, and prove the guard passes it once its parameters are bound. The proof is the
   * lakehouse's own compile, so a local lakehouse refuses exactly what Basin's guards refuse.
   */
  async function checkQuery(query: QuerySpec, parameters: ParameterDeclarations): Promise<void> {
    checkSpec(query, options.tables, parameters);
    try {
      await options.lakehouse().compile(compileSpec(db(), query, sampleArguments(parameters)));
    } catch (error) {
      if (error instanceof PithyError && error.payload.code === "lakehouse/query_refused") {
        throw new LakehouseInvalidQueryError(
          {
            message:
              "The guard refuses this query. Filter the tenant with = and bound the time from both sides, each on a parameter.",
            detail: error.payload.detail,
          },
          { cause: error },
        );
      }
      throw error;
    }
  }

  function checkPower(power: string): void {
    if (options.declaredPowers.includes(power)) return;
    throw new LakehouseUndeclaredPowerError({
      message: `${power} is not a power your role catalog declares, so no role could run this query.`,
      detail: `declared powers: ${options.declaredPowers.join(", ") || "none"}`,
    });
  }

  function visible(found: SavedQueryRecord, caller: QueryCaller): boolean {
    return caller.roleAllows(found.power) || caller.roleAllows(options.authorPower);
  }

  async function find(name: string, caller: QueryCaller): Promise<SavedQueryRecord> {
    const found = await options.store.get(name);
    if (found === undefined) notFound(name, "no such record");
    if (!visible(found, caller))
      notFound(name, `${caller.principal.id} holds neither ${found.power} nor the author power`);
    return found;
  }

  async function appendRun(row: QueryRun): Promise<void> {
    try {
      await options.lakehouse().queryRuns.insert([row]);
    } catch (error) {
      options.onRunLogFailure?.(error);
    }
  }

  /** Run a built query, appending its row to the run log whether it answered or failed. */
  async function execute(
    query: SpecQuery,
    caller: QueryCaller,
    name: string | null,
  ): Promise<QueryResult & { readonly ranAt: Date }> {
    const ranAt = now();
    const base = {
      runId: crypto.randomUUID(),
      queryName: name,
      kind: name === null ? ("adhoc" as const) : ("named" as const),
      callerKind: caller.principal.kind,
      callerId: caller.principal.id,
      organizationId: caller.organizationId,
      ranAt,
      ...UNSCHEDULED,
    };
    let result: ExecuteResult<Record<string, unknown>>;
    try {
      result = await options.lakehouse().execute(query);
    } catch (error) {
      await appendRun({
        ...base,
        outcome: "failure",
        bytesScanned: 0,
        durationMs: Math.max(0, Math.round(now().getTime() - ranAt.getTime())),
        requestId: null,
      });
      throw error;
    }
    const durationMs = Math.round(result.durationMs);
    await appendRun({
      ...base,
      outcome: "success",
      bytesScanned: result.bytesScanned,
      durationMs,
      requestId: result.requestId,
    });
    return { rows: result.rows, bytesScanned: result.bytesScanned, durationMs, requestId: result.requestId, ranAt };
  }

  async function estimateOf(query: SpecQuery): Promise<CostEstimate> {
    return planEstimate((await query.explain("json")) as Record<string, unknown>[]);
  }

  async function build(adHoc: AdHocQuery, args: unknown, caller: QueryCaller): Promise<SpecQuery> {
    await checkQuery(adHoc.query, adHoc.parameters);
    const values: Record<string, ParameterValue> = bindArguments(adHoc.parameters, args ?? {}, {
      id: boundCallerId(caller.principal),
      organizationId: caller.organizationId,
    });
    return compileSpec(db(), adHoc.query, values);
  }

  function written(input: SaveQueryInput, caller: QueryCaller, at: Date): SavedQueryRecord {
    return {
      name: input.name,
      purpose: input.purpose,
      power: input.power,
      query: input.query,
      parameters: input.parameters,
      maxBytesScanned: input.maxBytesScanned ?? null,
      createdByKind: caller.principal.kind,
      createdById: caller.principal.id,
      createdOnBehalfOf: caller.principal.kind === "agent" ? caller.principal.onBehalfOf : null,
      createdAt: at,
      updatedAt: at,
    };
  }

  return {
    async save(input, caller) {
      requireAuthor(caller, options.authorPower, `save ${input.name}`);
      refuseSystemJob(input, `save ${input.name}`);
      checkPower(input.power);
      await checkQuery(input.query, input.parameters);
      const saved = written(input, caller, now());
      await options.store.insert(saved);
      await record(LakehouseAuditActions.querySaved, caller, saved.name, {
        power: saved.power,
        creatorKind: saved.createdByKind,
      });
      return saved;
    },

    async update(input, caller) {
      requireAuthor(caller, options.authorPower, `change ${input.name}`);
      refuseSystemJob(input, `change ${input.name}`);
      const existing = await options.store.get(input.name);
      if (existing === undefined) notFound(input.name, "no such record");
      checkPower(input.power);
      await checkQuery(input.query, input.parameters);
      const changed: SavedQueryRecord = {
        ...existing,
        purpose: input.purpose,
        power: input.power,
        query: input.query,
        parameters: input.parameters,
        maxBytesScanned: input.maxBytesScanned ?? null,
        updatedAt: now(),
      };
      if (!(await options.store.replace(changed))) notFound(input.name, "deleted while it was being changed");
      await record(LakehouseAuditActions.queryUpdated, caller, changed.name, {
        power: changed.power,
        previousPower: existing.power,
      });
      return changed;
    },

    async remove(name, caller) {
      requireAuthor(caller, options.authorPower, `delete ${name}`);
      if (!(await options.store.remove(name))) notFound(name, "no such record");
      await record(LakehouseAuditActions.queryDeleted, caller, name);
    },

    get: find,

    async list(caller) {
      return (await options.store.list()).filter((each) => visible(each, caller));
    },

    async run(name, args, caller) {
      const found = await find(name, caller);
      if (!caller.roleAllows(found.power)) {
        await record(LakehouseAuditActions.queryRun, caller, name, { power: found.power }, "denied");
        throw new ForbiddenError({
          message: `Your role does not allow \`${found.power}\`.`,
          detail: `${caller.principal.id} may see ${name} as an author but does not hold ${found.power}`,
        });
      }
      const values = bindArguments(found.parameters, args ?? {}, {
        id: boundCallerId(caller.principal),
        organizationId: caller.organizationId,
      });
      const query = compileSpec(db(), found.query, values);
      if (found.maxBytesScanned !== null) {
        const estimate = await estimateOf(query);
        if (estimate.bytes > found.maxBytesScanned) {
          await record(
            LakehouseAuditActions.queryRun,
            caller,
            name,
            { estimatedBytes: estimate.bytes, ceiling: found.maxBytesScanned },
            "denied",
          );
          throw new LakehouseOverCapError({
            message: `${name} would scan about ${estimate.bytes} bytes, above its ceiling of ${found.maxBytesScanned}. Nothing ran.`,
            detail: `estimate ${estimate.bytes} bytes, ${estimate.rowsEstimate} rows`,
          });
        }
      }
      try {
        const result = await execute(query, caller, name);
        await record(LakehouseAuditActions.queryRun, caller, name, {
          bytesScanned: result.bytesScanned,
          durationMs: result.durationMs,
        });
        return {
          rows: result.rows,
          bytesScanned: result.bytesScanned,
          durationMs: result.durationMs,
          requestId: result.requestId,
        };
      } catch (error) {
        await record(LakehouseAuditActions.queryRun, caller, name, {}, "failure");
        throw error;
      }
    },

    async stats(name, window, caller) {
      await find(name, caller);
      const rows = (await statsQuery(db(), name, window).execute()) as Record<string, unknown>[];
      return foldStats(rows);
    },

    async estimate(adHoc, args, caller) {
      requireAuthor(caller, options.authorPower, "estimate an ad-hoc query");
      refuseSystemJob(adHoc, "estimate an ad-hoc query");
      return estimateOf(await build(adHoc, args, caller));
    },

    async runAdHoc(adHoc, args, caller) {
      requireAuthor(caller, options.authorPower, "run an ad-hoc query");
      refuseSystemJob(adHoc, "run an ad-hoc query");
      const query = await build(adHoc, args, caller);
      const statement = (await options.lakehouse().compile(query)).sql;
      const estimate = await estimateOf(query);
      if (estimate.bytes > options.maxAdHocBytes) {
        await record(
          LakehouseAuditActions.adhocRun,
          caller,
          null,
          { statement, estimatedBytes: estimate.bytes, cap: options.maxAdHocBytes },
          "denied",
        );
        throw new LakehouseOverCapError({
          message: `This query would scan about ${estimate.bytes} bytes, above the ad-hoc cap of ${options.maxAdHocBytes}. Nothing ran.`,
          detail: `estimate ${estimate.bytes} bytes, ${estimate.rowsEstimate} rows`,
        });
      }
      try {
        const result = await execute(query, caller, null);
        await record(LakehouseAuditActions.adhocRun, caller, null, {
          statement,
          estimatedBytes: estimate.bytes,
          bytesScanned: result.bytesScanned,
          durationMs: result.durationMs,
        });
        return {
          rows: result.rows,
          bytesScanned: result.bytesScanned,
          durationMs: result.durationMs,
          requestId: result.requestId,
          estimate,
        };
      } catch (error) {
        await record(LakehouseAuditActions.adhocRun, caller, null, { statement }, "failure");
        throw error;
      }
    },
  };
}
