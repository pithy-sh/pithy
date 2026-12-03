// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import {
  exportRows,
  type PurgeContext,
  type PurgeContribution,
  purgeBinding,
} from "@pithy-sh/core/src/capability/purge";
import { remedy } from "@pithy-sh/core/src/cli/command";
import type { Kysely } from "kysely";
import { ERASED_PRINCIPAL } from "../data/identity";
import { SavedQueryRecord } from "../data/records";
import { scheduleStore } from "../data/scheduleStore";
import {
  type D1Binding,
  type LakehouseDatabase,
  lakehouseDatabase,
  SAVED_QUERIES_TABLE,
  SCHEDULES_TABLE,
} from "../data/tables";
import { appliedSnapshotExpiration, deletedBytesSentence, type SnapshotExpiration } from "../define/expiration";
import type { LakehouseDefinition } from "../define/lakehouse";
import { LakehouseInvalidConfigError, LakehouseNotSyncedError, syncAction } from "../error/errors";
import { type Lockfile, lockEntry } from "../lock/lockfile";
import type { LakehouseTarget } from "../ops/run";
import type { AnyTables } from "../queries/compile";
import { QUERY_RUNS_TABLE } from "../queries/names";
import { devOriginFor } from "../runtime/devOrigin";

/** The most run-log rows one export carries, newest first. */
export const MAX_EXPORTED_RUNS = 10_000;

/** The sentence the purge records with the saved-query step. */
export const SAVED_QUERIES_PURGE_SUMMARY =
  "Replaces the person's id on every saved query they created, or an agent created for them, with erased-user. The queries stay callable.";

/** The sentence the purge records with the schedule step. */
export const SCHEDULES_PURGE_SUMMARY =
  "Replaces the person's id on every schedule they owned, or an agent owned for them, with erased-user, and pauses each.";

/**
 * The run log's snapshot expiration, when every environment the lockfile holds the lakehouse in records the same one
 * applied to every version of it. `undefined` otherwise, which claims no age.
 */
function runLogExpiration(definition: LakehouseDefinition, lock: Lockfile): SnapshotExpiration | null | undefined {
  const entries = Object.keys(lock.environments).flatMap((env) => lockEntry(lock, env, definition.name) ?? []);
  const each = entries.map((entry) => appliedSnapshotExpiration(entry.snapshotExpiration, QUERY_RUNS_TABLE));
  const [first] = each;
  if (first === undefined || each.some((one) => one === undefined || JSON.stringify(one) !== JSON.stringify(first))) {
    return undefined;
  }
  return first;
}

/**
 * The sentence the purge records with the run-log step, which the erasure attestation carries: the runs go from reads
 * at once, and the bytes leave R2 within the snapshot expiration the lockfile records sync applied to the whole run log
 * in every environment, stay when the run log keeps every snapshot, or may stay when nothing is recorded.
 */
export function runsPurgeSummary(definition: LakehouseDefinition, lock: Lockfile): string {
  const expiration = runLogExpiration(definition, lock);
  return `Erases the person's runs from the saved-query run log, in every version. Reads stop returning them at once. ${deletedBytesSentence(expiration)}`;
}

/** The sentence the organization purge records with the schedule step. */
export const ORGANIZATION_SCHEDULES_PURGE_SUMMARY =
  "Deletes every schedule the organization ran, and each one's window ledger.";

/** How the lakehouse capability's purge is wired. */
export interface LakehousePurgeOptions {
  /** The lakehouse saved queries read, which holds the run log. */
  readonly definition: LakehouseDefinition;
  readonly lock: Lockfile;
  /** The lakehouse's surface over one purge's env, for the export's read of the run log. */
  readonly surface: (env: Record<string, unknown>) => unknown;
  /** The runtime token, read through the secrets reader, for the erasure's commits. */
  readonly token: (env: Record<string, unknown>) => Promise<string>;
  /** Where the run-log erasure commits. Defaults to Basin, or the local lakehouse under `pithy dev`. */
  readonly target?: (env: Record<string, unknown>) => Promise<LakehouseTarget>;
  readonly now?: () => Date;
}

function database(context: PurgeContext): LakehouseDatabase {
  return lakehouseDatabase(purgeBinding<D1Binding>(context.env, "DB", "lakehouse"));
}

/** The saved queries a person created, or an agent created for them. */
function createdBy(db: LakehouseDatabase, userId: string) {
  return db
    .selectFrom(SAVED_QUERIES_TABLE)
    .selectAll()
    .where((eb) =>
      eb.or([
        eb.and([eb("createdByKind", "=", "person"), eb("createdById", "=", userId)]),
        eb("createdOnBehalfOf", "=", userId),
      ]),
    )
    .orderBy("name");
}

/**
 * Whether this env has a run log at all: under `pithy dev`, or in an environment the lockfile names. A Worker refuses
 * every insert into a lakehouse its lockfile does not reach, so an environment with no entry holds no run of anyone's.
 */
function holdsRunLog(options: LakehousePurgeOptions, env: Record<string, unknown>): boolean {
  if (devOriginFor(env) !== undefined) return true;
  const environment = typeof env.ENVIRONMENT === "string" ? env.ENVIRONMENT : undefined;
  return environment !== undefined && lockEntry(options.lock, environment, options.definition.name) !== undefined;
}

/** The two ways to erase a run log the Worker cannot: let the Worker write, or erase from CI. */
function writableRunLogAction(lakehouse: string, environment: string | undefined, subjectId: string): string {
  const env = environment === undefined ? {} : { "--env": environment };
  const rotate = remedy("token rotate", { args: ["runtime"], flags: env }).say((command) => command);
  const erase = remedy("lakehouse delete", {
    args: ["erase"],
    flags: {
      "--table": "queryRuns",
      "--where": JSON.stringify({ callerId: subjectId }),
      "--lakehouse": lakehouse,
      ...env,
    },
  }).say((command) => `Run ${command}.`);
  return `Declare schedules: true on ${lakehouse} and run ${rotate}. Or erase the person's runs from CI instead: ${erase}`;
}

/** Whether the run log still holds a run of the person's, read through the read-only SQL path, which writes nothing. */
async function holdsRunsOf(options: LakehousePurgeOptions, env: Record<string, unknown>, subjectId: string) {
  const surface = options.surface(env) as { readonly db: Kysely<AnyTables> };
  const rows = await surface.db
    .selectFrom(QUERY_RUNS_TABLE)
    .select("callerId")
    .where("callerId", "=", subjectId)
    .limit(1)
    .execute();
  return rows.length > 0;
}

/**
 * The run log's target in this env: the local lakehouse under `pithy dev`, Basin with the runtime token otherwise.
 * Erasing writes R2, which the runtime token holds only when a lakehouse declares `schedules: true`, and the writer
 * loads icebird, which a Worker runs only with the `hysnappy` alias `pithy worker sync` writes for a scheduling
 * lakehouse. So a lakehouse that does not schedule first reads whether any run of the person's is left: none, made or
 * erased from CI, is `undefined`, nothing to erase. Any left is refused here, naming the fix, before the writer loads.
 */
async function defaultTarget(
  options: LakehousePurgeOptions,
  env: Record<string, unknown>,
  subjectId: string,
): Promise<LakehouseTarget | undefined> {
  const dev = devOriginFor(env);
  if (dev !== undefined) {
    const { localTarget } = await import("../runtime/localTarget");
    return localTarget(dev, options.definition);
  }
  const environment = typeof env.ENVIRONMENT === "string" ? env.ENVIRONMENT : undefined;
  const entry = environment === undefined ? undefined : lockEntry(options.lock, environment, options.definition.name);
  if (entry === undefined) {
    throw new LakehouseNotSyncedError({
      message: `The ${options.definition.name} lakehouse is not synced in this environment, so its run log could not be erased.`,
      action: syncAction(environment),
    });
  }
  if (options.definition.schedules !== true) {
    if (!(await holdsRunsOf(options, env, subjectId))) return undefined;
    throw new LakehouseInvalidConfigError({
      message: `The ${options.definition.name} lakehouse does not declare schedules: true, so its Worker cannot erase its run log: erasing writes R2, which takes the widened runtime token and the hysnappy alias a scheduling lakehouse brings.`,
      action: writableRunLogAction(options.definition.name, environment, subjectId),
    });
  }
  const { basinTarget } = await import("../ops/target");
  return basinTarget({ definition: options.definition, entry, token: await options.token(env) });
}

/**
 * What the lakehouse capability erases and exports for a purged person, in three steps: the saved queries they
 * created, pseudonymized because others still call them; the schedules they owned, pseudonymized and paused; and
 * their runs, erased from the Basin run log in every version through `@pithy-sh/basin`'s `erase()`. For a purged
 * organization, its schedules are deleted. Every step is idempotent: run again, it finds nothing of the subject's.
 */
export function lakehousePurge(options: LakehousePurgeOptions): PurgeContribution[] {
  const now = options.now ?? (() => new Date());
  return [
    {
      subject: "user",
      step: "saved-queries",
      summary: SAVED_QUERIES_PURGE_SUMMARY,
      erase: async (context) => {
        const db = database(context);
        const userId = context.subject.id;
        await db
          .updateTable(SAVED_QUERIES_TABLE)
          .set({ createdById: ERASED_PRINCIPAL })
          .where("createdByKind", "=", "person")
          .where("createdById", "=", userId)
          .execute();
        await db
          .updateTable(SAVED_QUERIES_TABLE)
          .set({ createdOnBehalfOf: ERASED_PRINCIPAL })
          .where("createdOnBehalfOf", "=", userId)
          .execute();
      },
      export: async (context) => {
        const rows = await createdBy(database(context), context.subject.id).execute();
        return { savedQueries: exportRows(rows.map((row) => SavedQueryRecord.parse(row))) };
      },
    },
    {
      subject: "user",
      step: "schedules",
      summary: SCHEDULES_PURGE_SUMMARY,
      erase: async (context) => {
        await scheduleStore(database(context)).pseudonymizeOwner(context.subject.id, ERASED_PRINCIPAL, now());
      },
      export: async (context) => ({
        schedules: exportRows(await scheduleStore(database(context)).ownedBy(context.subject.id)),
      }),
    },
    {
      subject: "user",
      step: "runs",
      summary: runsPurgeSummary(options.definition, options.lock),
      erase: async (context) => {
        if (options.target === undefined && !holdsRunLog(options, context.env)) return;
        const target = await (options.target ?? ((env) => defaultTarget(options, env, context.subject.id)))(
          context.env,
        );
        if (target === undefined) return;
        const { runDelete } = await import("../ops/run");
        await runDelete(
          target,
          options.definition,
          { operation: "erase", table: QUERY_RUNS_TABLE, where: { callerId: context.subject.id } },
          { dryRun: false },
        );
      },
      export: async (context) => {
        if (options.target === undefined && !holdsRunLog(options, context.env)) return { runs: [] };
        const surface = options.surface(context.env) as { readonly db: Kysely<AnyTables> };
        const rows = (await surface.db
          .selectFrom(QUERY_RUNS_TABLE)
          .selectAll()
          .where("callerId", "=", context.subject.id)
          .orderBy("ranAt", "desc")
          .limit(MAX_EXPORTED_RUNS + 1)
          .execute()) as Record<string, unknown>[];
        return {
          runs: exportRows(rows.slice(0, MAX_EXPORTED_RUNS)),
          ...(rows.length > MAX_EXPORTED_RUNS ? { truncated: true } : {}),
        };
      },
    },
    {
      subject: "organization",
      step: "schedules",
      summary: ORGANIZATION_SCHEDULES_PURGE_SUMMARY,
      erase: async (context) => {
        await database(context).deleteFrom(SCHEDULES_TABLE).where("organizationId", "=", context.subject.id).execute();
      },
      export: async (context) => ({
        schedules: exportRows(await scheduleStore(database(context)).list(context.subject.id)),
      }),
    },
  ];
}
