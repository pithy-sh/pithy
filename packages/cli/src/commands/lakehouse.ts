// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { pithyCommand } from "@pithy-sh/core/src/cli/command";
import { PreconditionFailedError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { defineCommand } from "citty";
import { z } from "zod";
import { commandCredentials } from "../cloudflare/commandCredentials";
import { withContract } from "../contract/commandContract";
import { backfillPlan, lakehouseHolding, loadBackfill, readNdjson, renderBackfill } from "../lakehouse/backfill";
import { assertDeleteConfirmed } from "../lakehouse/confirm";
import { withLocalLakehouse } from "../lakehouse/local";
import { syncLocalLakehouses } from "../lakehouse/localSync";
import {
  chooseLakehouse,
  composedLakehouses,
  type LakehouseModule,
  loadLakehouse,
  requireComposed,
} from "../lakehouse/project";
import { readLock, syncSeams, writeLock } from "../lakehouse/remote";
import { DRY_RUN_ARG, emptyPlan, PlanKey } from "../plan/plan";
import { resolveWorkersFor } from "../project/composeFor";
import { loadProject, projectCloudflareAccount, requireProjectName } from "../project/config";
import { ENV_ARG, requireEnvironment } from "../project/environment";
import { readWranglerConfig, writeWranglerConfig } from "../project/wrangler";
import { stanzaFor } from "../project/wranglerInheritance";
import { assertResetConfirmed, resetConfirmPhrase } from "../seed/safety";
import { canceled } from "../terminal/exitClass";
import { mayPrompt } from "../terminal/inputMode";
import { formatDone, formatJsonLine, withErrorReporting } from "../terminal/output";

type SyncedTable = import("@pithy-sh/lakehouse/src/provision/sync").SyncedTable;
type LakehouseDefinition = import("@pithy-sh/lakehouse/src/define/lakehouse").LakehouseDefinition;
type DeleteRequest = import("@pithy-sh/lakehouse/src/ops/run").DeleteRequest;

/** A wrangler `pipelines` entry: the binding, and the stream it writes. */
interface StreamEntry {
  binding: string;
  stream: string;
}

/**
 * Point each synced table's stream binding at its newest stream, in one environment's stanza, in place. A binding of
 * the same name is replaced and every other `pipelines` entry is kept. Answers whether the stanza changed.
 */
export function applyStreamBindings(config: unknown, env: string, tables: readonly SyncedTable[]): boolean {
  const stanza = stanzaFor(config, env);
  const current = Array.isArray(stanza.pipelines) ? (stanza.pipelines as StreamEntry[]) : [];
  const ours = new Set(tables.map((table) => table.binding));
  const next = [
    ...current.filter((entry) => !ours.has(entry.binding)),
    ...tables.map((table) => ({ binding: table.binding, stream: table.stream })),
  ];
  const changed = JSON.stringify(current) !== JSON.stringify(next);
  if (changed) stanza.pipelines = next;
  return changed;
}

/** Everything both subcommands resolve before a Cloudflare call: the project, the credentials, the lakehouses. */
async function preflight(projectDir: string, env: string) {
  const project = requireProjectName(await loadProject(projectDir));
  const { accountId, apiToken } = commandCredentials(await projectCloudflareAccount(projectDir));
  const module = await loadLakehouse(projectDir);
  const lakehouses = requireComposed(composedLakehouses(await resolveWorkersFor(env, { projectDir })));
  const lock = await readLock(module, projectDir);
  const seams = await syncSeams(module, { accountId, apiToken });
  return { project, accountId, apiToken, module, lakehouses, lock, seams, env };
}

const SyncedTablePayload = z
  .object({
    table: z.string().describe("The table, as defineTable names it."),
    binding: z.string().describe("The stream binding written into each Worker's wrangler.jsonc."),
    stream: z.string().describe("The newest version's stream id, which the binding names."),
    tableName: z.string().describe("The newest version's physical table, `<table>__<hash>`."),
  })
  .describe("One table's write path.");

/**
 * The lines a human sync prints for one lakehouse: what changed, where a table still waiting for its first rows is
 * not a change, and whether this run turned snapshot expiration on.
 */
export function syncSummary(result: {
  readonly lakehouse: string;
  readonly bucket: string;
  readonly snapshotExpirationEnabled: boolean;
  readonly actions: readonly { readonly action: string }[];
}): string[] {
  const changes = result.actions.filter((action) => action.action !== "maintenance-waits-for-table").length;
  const made = changes === 0 ? "unchanged" : `${changes} change(s)`;
  return [
    `${result.lakehouse}: ${result.bucket}, ${made}.`,
    ...(result.snapshotExpirationEnabled
      ? [
          "  Snapshot expiration on. Erased rows leave R2 after each table's age, once Basin's maintenance runs, unless the table keeps every snapshot.",
        ]
      : []),
  ];
}

/** `pithy lakehouse sync --json`. `docs/commands/lakehouse.md`. */
const LakehouseSyncPayload = z
  .object({
    command: z.literal("lakehouse sync").describe('`"lakehouse sync"`.'),
    env: z.string().describe("The environment synced."),
    lockfile: z
      .string()
      .nullable()
      .describe("The lockfile written, relative to the project root. `null` under `--env dev`, which writes none."),
    lakehouses: z
      .array(
        z
          .object({
            lakehouse: z.string().describe("The lakehouse's name."),
            bucket: z.string().describe("Its bucket."),
            bucketCreated: z.boolean().describe("Whether this run created the bucket."),
            catalogEnabled: z.boolean().describe("Whether this run turned the bucket's Basin Catalog on."),
            snapshotExpirationEnabled: z
              .boolean()
              .describe(
                "Whether this run set snapshot expiration on the bucket's catalog: turned it on, or brought its age and count to seven days and one kept. `false` when it already was.",
              ),
            actions: z
              .array(
                z
                  .object({
                    table: z.string().describe("The table acted on."),
                    action: z.string().describe("What was done: `create-stream`, `mint-version`, `retire-sink`, …"),
                    name: z.string().describe("The resource or physical table it was done to."),
                  })
                  .describe("One action."),
              )
              .describe("Every action taken. Empty on a rerun, which is what idempotent looks like."),
            tables: z.array(SyncedTablePayload).describe("Each table's write path after the run."),
            workers: z
              .array(z.string().describe("A Worker."))
              .describe("The Workers whose wrangler.jsonc received the stream bindings."),
          })
          .describe("One lakehouse."),
      )
      .describe("Each lakehouse the project composes, on Basin. Empty under `--env dev`."),
    local: z
      .array(
        z
          .object({
            lakehouse: z.string().describe("The lakehouse's name."),
            bucket: z.string().describe("Its local bucket, and the name of its DuckDB file."),
            tables: z
              .array(
                z
                  .object({
                    table: z.string().describe("The table, as defineTable names it."),
                    tableName: z.string().describe("The newest version's physical table, `<table>__<hash>`."),
                    minted: z.boolean().describe("Whether this run minted the version."),
                  })
                  .describe("One table."),
              )
              .describe("Each table after the run."),
          })
          .describe("One lakehouse's local tables."),
      )
      .optional()
      .describe("Under `--env dev` only: each lakehouse's local tables, synced into the project's DuckDB store."),
  })
  .describe("What `pithy lakehouse sync` built.");

/**
 * `pithy lakehouse sync --env dev`: bring the local tables in line with the definitions on disk, through a running
 * `pithy dev`'s service or in a store opened here, and write no lockfile and no binding. `pithy dev` runs this in a
 * fresh process after a definition changes.
 */
async function syncLocal(projectDir: string, json: boolean): Promise<void> {
  const local = await syncLocalLakehouses(projectDir);
  if (json) {
    process.stdout.write(
      `${formatJsonLine({ command: "lakehouse sync", env: LOCAL_ENVIRONMENT, lockfile: null, lakehouses: [], local })}\n`,
    );
    return;
  }
  for (const report of local) {
    const minted = report.tables.filter((table) => table.minted);
    process.stdout.write(
      `${report.lakehouse}: local, ${minted.length === 0 ? "unchanged" : `${minted.length} new version(s)`}.\n`,
    );
    for (const table of minted) process.stdout.write(`  ${table.table} → ${table.tableName}.\n`);
  }
  process.stdout.write(`${formatDone()}\n`);
}

const sync = withContract(
  defineCommand({
    meta: {
      name: "sync",
      description:
        "Build each lakehouse table's stream, sink and pipeline, write the stream bindings and the lockfile. In dev, sync the local tables",
    },
    args: {
      env: ENV_ARG,
      "keep-superseded": {
        type: "boolean",
        default: false,
        description:
          "Keep a superseded version's stream, sink and pipeline while deployed Workers still write to it. Sync again after the deploy to retire them",
      },
      json: { type: "boolean", default: false, description: "Machine-readable output" },
    },
    run: ({ args }) =>
      withErrorReporting(args.json, async () => {
        const env = requireEnvironment(args.env);
        const projectDir = process.cwd();
        if (env === LOCAL_ENVIRONMENT) {
          await syncLocal(projectDir, args.json);
          return;
        }
        const context = await preflight(projectDir, env);
        let lock = context.lock;
        const results: z.input<typeof LakehouseSyncPayload>["lakehouses"] = [];

        for (const { definition, workers } of context.lakehouses.values()) {
          const synced = await context.module.syncLakehouse({
            project: context.project,
            env,
            accountId: context.accountId,
            token: context.apiToken,
            definition,
            lock,
            retire: !args["keep-superseded"],
            seams: context.seams,
          });
          // The lockfile after every lakehouse, so a run cut short keeps what it built.
          lock = synced.lock;
          await writeLock(context.module, projectDir, lock);
          for (const worker of workers) {
            const config = await readWranglerConfig(worker.dir);
            if (applyStreamBindings(config, env, synced.report.tables)) await writeWranglerConfig(worker.dir, config);
          }
          results.push({
            ...synced.report,
            actions: [...synced.report.actions],
            tables: [...synced.report.tables],
            workers: workers.map((worker) => worker.name),
          });
        }

        if (args.json) {
          process.stdout.write(
            `${formatJsonLine({ command: "lakehouse sync", env, lockfile: context.module.LOCKFILE_NAME, lakehouses: results })}\n`,
          );
          return;
        }
        for (const result of results) {
          for (const line of syncSummary(result)) process.stdout.write(`${line}\n`);
          for (const table of result.tables)
            process.stdout.write(`  ${table.table} → ${table.tableName}, ${table.binding}.\n`);
        }
        process.stdout.write(`Commit ${context.module.LOCKFILE_NAME}, then deploy.\n${formatDone()}\n`);
      }),
  }),
  {
    output: "document",
    schemaVersion: 2,
    payload: LakehouseSyncPayload,
    mutates: true,
    idempotent: true,
    needsNetwork: true,
  },
);

/** `pithy lakehouse backfill --json`. `docs/commands/lakehouse.md`. */
const LakehouseBackfillPayload = z
  .object({
    command: z.literal("lakehouse backfill").describe('`"lakehouse backfill"`.'),
    env: z.string().describe("The environment backfilled."),
    lakehouse: z.string().describe("The lakehouse the table belongs to."),
    bucket: z.string().describe("Its bucket."),
    table: z.string().describe("The table, as defineTable names it."),
    version: z.string().describe("The newest version's physical table, which every row went to, or would go to."),
    dryRun: z.boolean().describe("Whether this was a dry run, which writes nothing."),
    rowsWritten: z.number().int().describe("Rows written. 0 on a dry run."),
    rowsReplaced: z.number().int().describe("Rows of those days a written key replaced."),
    rowsSuperseded: z
      .number()
      .int()
      .describe("Rows not written because their day already held a copy of their key a read keeps over them."),
    olderRowsReplaced: z
      .number()
      .int()
      .describe(
        "Rows older versions held under a written key, removed so every read sees one copy. On a dry run, the rows a run would remove.",
      ),
    duplicates: z
      .number()
      .int()
      .describe("Rows dropped because another row of the file, on any day, carried the same key and a read keeps it."),
    days: z
      .array(
        z
          .object({
            day: z.string().describe("The UTC day, `YYYY-MM-DD`."),
            rows: z.number().int().describe("Rows for that day, one per key on a keyed table."),
            replacedRows: z.number().int().describe("Rows of that day a written key replaced. 0 on a dry run."),
            supersededRows: z
              .number()
              .int()
              .describe(
                "Rows of that day not written, because on a latest-wins table the day already held a copy of their key a read keeps over them. 0 on a dry run.",
              ),
            attempts: z.number().int().describe("Commits sent until that day's landed. 0 on a dry run."),
            olderRows: z
              .number()
              .int()
              .describe(
                "Rows of that day older versions held under a key the day wrote, now gone. On a dry run, the rows a run would remove.",
              ),
            olderVersions: z
              .array(
                z
                  .object({
                    tableName: z.string().describe("The older version's physical table."),
                    rows: z.number().int().describe("Rows of that day it held under a written key, now gone."),
                    attempts: z.number().int().describe("Commits sent until its clear landed. 0 on a dry run."),
                  })
                  .describe("One older version."),
              )
              .describe("Each older version that held such rows."),
          })
          .describe("One day."),
      )
      .describe("Each day, oldest first, one commit each."),
    plan: PlanKey,
  })
  .describe(
    "What `pithy lakehouse backfill` wrote, or would write. A rerun replaces what it wrote, in every version, so it is idempotent, except under `--append`, which writes every row again.",
  );

const backfill = withContract(
  defineCommand({
    meta: {
      name: "backfill",
      description: "Write history into a lakehouse table, each row into its own day, one commit per day",
    },
    args: {
      table: { type: "positional", required: true, description: "The table, as defineTable names it" },
      file: {
        type: "string",
        required: true,
        description: "An NDJSON file: one row per line, timestamps as ISO strings",
      },
      env: ENV_ARG,
      lakehouse: {
        type: "string",
        description: "The lakehouse holding the table. Needed only when two lakehouses declare a table of that name",
      },
      append: {
        type: "boolean",
        default: false,
        description:
          "Write into a table with no latest-wins or dedupe key. Not idempotent: a rerun writes every row again",
      },
      "dry-run": DRY_RUN_ARG,
      json: { type: "boolean", default: false, description: "Machine-readable output" },
    },
    run: ({ args }) =>
      withErrorReporting(args.json, async () => {
        const env = requireEnvironment(args.env);
        const projectDir = process.cwd();
        const dryRun = args["dry-run"];
        const rows = await readNdjson(projectDir, args.file);
        const module = await loadLakehouse(projectDir);
        const definition = lakehouseHolding(
          composedLakehouses(await resolveWorkersFor(env, { projectDir })),
          args.table,
          args.lakehouse,
        );
        const backfillModule = await loadBackfill(projectDir);
        const options = { env, definition, table: args.table, rows, append: args.append, dryRun };
        const report =
          env === LOCAL_ENVIRONMENT
            ? await withLocalLakehouse(projectDir, [definition], async (client) =>
                backfillModule.backfillLakehouseTable({ ...options, target: await client.target(definition) }),
              )
            : await backfillModule.backfillLakehouseTable({
                ...options,
                credentials: commandCredentials(await projectCloudflareAccount(projectDir)),
                lock: await readLock(module, projectDir),
              });
        if (!args.json) {
          process.stdout.write(renderBackfill(report));
          return;
        }
        process.stdout.write(
          `${formatJsonLine({
            command: "lakehouse backfill",
            env,
            lakehouse: report.lakehouse,
            bucket: report.bucket,
            table: report.table,
            version: report.version,
            dryRun: report.dryRun,
            rowsWritten: report.rowsWritten,
            rowsReplaced: report.rowsReplaced,
            rowsSuperseded: report.rowsSuperseded,
            olderRowsReplaced: report.olderRowsReplaced,
            duplicates: report.duplicates,
            days: report.days.map((day) => ({ ...day, olderVersions: [...day.olderVersions] })),
            plan: dryRun ? backfillPlan(report) : undefined,
          })}\n`,
        );
      }),
  }),
  {
    output: "document",
    schemaVersion: 1,
    payload: LakehouseBackfillPayload,
    mutates: true,
    idempotent: true,
    needsNetwork: true,
  },
);

/** `pithy lakehouse teardown --json`. */
const LakehouseTeardownPayload = z
  .object({
    command: z.literal("lakehouse teardown").describe('`"lakehouse teardown"`.'),
    env: z.string().describe("The environment torn down."),
    lakehouses: z
      .array(
        z
          .object({
            lakehouse: z.string().describe("The lakehouse's name."),
            bucket: z.string().nullable().describe("Its bucket, kept with its tables. Null when it was never synced."),
            deleted: z
              .array(z.string().describe("A stream, sink or pipeline id."))
              .describe("The streams, sinks and pipelines deleted."),
          })
          .describe("One lakehouse."),
      )
      .describe("Each lakehouse the project composes."),
  })
  .describe("What `pithy lakehouse teardown` removed.");

/** The interactive teardown prompt, naming what goes before asking for the phrase. */
function teardownPrompt(env: string): () => Promise<string> {
  return async () => {
    const { isCancel, text } = await import("@clack/prompts");
    const answer = await text({
      message: `DESTRUCTIVE: this deletes every lakehouse stream, sink and pipeline in ${env}. Type "${resetConfirmPhrase(env)}" to confirm:`,
    });
    if (isCancel(answer)) canceled();
    return answer;
  };
}

const teardown = withContract(
  defineCommand({
    meta: {
      name: "teardown",
      description: "DESTRUCTIVE: delete each lakehouse's streams, sinks and pipelines in an environment. Tables stay",
    },
    args: {
      env: ENV_ARG,
      "confirm-reset": {
        type: "string",
        description: 'Unlock a non-dev teardown non-interactively: "yes, i really want to reset <env>"',
      },
      json: { type: "boolean", default: false, description: "Machine-readable output" },
    },
    run: ({ args }) =>
      withErrorReporting(args.json, async () => {
        const env = requireEnvironment(args.env);
        const projectDir = process.cwd();
        const interactive = mayPrompt(args.json);
        await assertResetConfirmed({
          env,
          json: args.json,
          ...(args["confirm-reset"] !== undefined ? { confirmReset: args["confirm-reset"] } : {}),
          ...(interactive ? { prompt: teardownPrompt(env) } : {}),
        });
        const context = await preflight(projectDir, env);
        let lock = context.lock;
        const results: z.input<typeof LakehouseTeardownPayload>["lakehouses"] = [];
        for (const { definition, workers } of context.lakehouses.values()) {
          const done = await context.module.teardownLakehouse({
            project: context.project,
            env,
            lakehouse: definition.name,
            lock,
            seams: context.seams,
          });
          lock = done.lock;
          await writeLock(context.module, projectDir, lock);
          for (const worker of workers) {
            const config = await readWranglerConfig(worker.dir);
            const stanza = stanzaFor(config, env);
            if (Array.isArray(stanza.pipelines)) {
              const ours = new Set(
                definition.tables.map((table) => context.module.streamBindingName(definition.name, table.name)),
              );
              stanza.pipelines = (stanza.pipelines as StreamEntry[]).filter((entry) => !ours.has(entry.binding));
              await writeWranglerConfig(worker.dir, config);
            }
          }
          results.push({ ...done.report, deleted: [...done.report.deleted] });
        }
        if (args.json) {
          process.stdout.write(`${formatJsonLine({ command: "lakehouse teardown", env, lakehouses: results })}\n`);
          return;
        }
        for (const result of results) {
          process.stdout.write(`${result.lakehouse}: ${result.deleted.length} resource(s) deleted. Tables kept.\n`);
        }
        process.stdout.write(`${formatDone()}\n`);
      }),
  }),
  {
    output: "document",
    schemaVersion: 1,
    payload: LakehouseTeardownPayload,
    mutates: true,
    idempotent: true,
    needsNetwork: true,
  },
);

/** The lakehouse a materialization or a delete runs on, in one environment: its definition and where it runs. */
async function runOn<T>(
  projectDir: string,
  env: string,
  named: string | undefined,
  work: (
    target: import("@pithy-sh/lakehouse/src/ops/run").LakehouseTarget,
    definition: LakehouseDefinition,
    module: LakehouseModule,
  ) => Promise<T>,
  check: (definition: LakehouseDefinition, module: LakehouseModule) => void = () => {},
): Promise<T> {
  const { definition } = chooseLakehouse(composedLakehouses(await resolveWorkersFor(env, { projectDir })), named);
  const module = await loadLakehouse(projectDir);
  check(definition, module);
  if (env === LOCAL_ENVIRONMENT) {
    return withLocalLakehouse(projectDir, [definition], async (client) =>
      work(await client.target(definition), definition, module),
    );
  }
  const entry = module.lockEntry(await readLock(module, projectDir), env, definition.name);
  if (entry === undefined) {
    throw new PreconditionFailedError({
      message: `The ${definition.name} lakehouse is not synced in ${env}.`,
      action: `Run ${pithyCommand("lakehouse sync", { flags: { "--env": env } })} first.`,
    });
  }
  const { apiToken } = commandCredentials(await projectCloudflareAccount(projectDir));
  return work(module.basinTarget({ definition, entry, token: apiToken }), definition, module);
}

const LAKEHOUSE_ARG = {
  type: "string",
  description: "The lakehouse, as defineLakehouse names it. Needed only when the project composes more than one",
} as const;

/** `pithy lakehouse materialize --json`. `docs/commands/lakehouse.md`. */
const LakehouseMaterializePayload = z
  .object({
    command: z.literal("lakehouse materialize").describe('`"lakehouse materialize"`.'),
    env: z.string().describe("The environment it ran in."),
    lakehouse: z.string().describe("The lakehouse that declares it."),
    materialization: z.string().describe("The materialization, by name."),
    into: z.string().describe("The derived table its rows went into."),
    rowsWritten: z.number().int().describe("Rows written into the target's window."),
    rowsReplaced: z.number().int().describe("Rows the window held before, now replaced."),
    bytesScanned: z.number().describe("Bytes the query scanned, which Basin SQL bills on. 0 locally."),
    durationMs: z.number().describe("Wall time for the query, the write and the commit."),
  })
  .describe("What `pithy lakehouse materialize` wrote.");

/** `--params`, read as JSON. A value that does not parse is refused before anything else is read. */
function paramsOf(raw: string | undefined): unknown {
  if (raw === undefined) return {};
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ValidationError({
      message: "--params is not JSON.",
      action: `Pass a JSON object, such as --params '{"tenantId":"acme","from":"2026-11-01","to":"2026-11-02"}'.`,
    });
  }
}

const materialize = withContract(
  defineCommand({
    meta: {
      name: "materialize",
      description:
        "Run a materialization the lakehouse declares: its query for one window, written into its derived table",
    },
    args: {
      name: {
        type: "positional",
        required: true,
        description: "The materialization, as defineMaterialization names it",
      },
      params: {
        type: "string",
        description: "Its parameters, as a JSON object its Zod object takes. Dates as ISO strings",
      },
      lakehouse: LAKEHOUSE_ARG,
      env: ENV_ARG,
      json: { type: "boolean", default: false, description: "Machine-readable output" },
    },
    run: ({ args }) =>
      withErrorReporting(args.json, async () => {
        const env = requireEnvironment(args.env);
        const params = paramsOf(args.params);
        const projectDir = process.cwd();
        const run = await runOn(
          projectDir,
          env,
          args.lakehouse,
          (target, definition, module) => module.runMaterialize(target, definition, args.name, params),
          (definition, module) => void module.checkMaterialize(definition, args.name, params),
        );
        if (args.json) {
          process.stdout.write(`${formatJsonLine({ command: "lakehouse materialize", env, ...run })}\n`);
          return;
        }
        process.stdout.write(
          `${run.materialization}: ${run.rowsWritten} row(s) into ${run.lakehouse}.${run.into}, ${run.rowsReplaced} replaced.\n${formatDone()}\n`,
        );
      }),
  }),
  {
    output: "document",
    schemaVersion: 1,
    payload: LakehouseMaterializePayload,
    mutates: true,
    idempotent: true,
    needsNetwork: true,
  },
);

const DELETE_OPERATIONS = ["purge", "expire", "erase"] as const;
type DeleteOperation = (typeof DELETE_OPERATIONS)[number];

/** `pithy lakehouse delete --json`. `docs/commands/lakehouse.md`. */
const LakehouseDeletePayload = z
  .object({
    command: z.literal("lakehouse delete").describe('`"lakehouse delete"`.'),
    operation: z.enum(DELETE_OPERATIONS).describe("The delete run: `purge`, `expire` or `erase`."),
    env: z.string().describe("The environment it ran in."),
    lakehouse: z.string().describe("The lakehouse."),
    table: z.string().describe("The table, as defineTable names it."),
    dryRun: z.boolean().describe("Whether this was `--dry-run`. Nothing was deleted when it is `true`."),
    deletedRows: z.number().int().describe("Rows deleted, or under `--dry-run` the rows that would be."),
    versions: z
      .array(
        z
          .object({
            tableName: z.string().describe("The version's physical table."),
            deletedRows: z.number().int().describe("Rows deleted from it, or that would be."),
            deletedFiles: z.number().int().describe("Data files dropped whole. 0 locally and under `--dry-run`."),
            rewrittenFiles: z
              .number()
              .int()
              .describe("Data files rewritten without their rows. 0 locally and under `--dry-run`."),
            attempts: z
              .number()
              .int()
              .describe("Commits sent until one landed. 0 when nothing matched, and under `--dry-run`."),
            skipped: z
              .enum(["no-table", "no-column", "column-type"])
              .optional()
              .describe("Why the version was passed over: it has no table yet, or none of its rows can match."),
          })
          .describe("One version of the table."),
      )
      .describe("Every version of the table, retired ones included."),
    snapshotExpiration: z
      .object({
        maxSnapshotAge: z.string().describe("Snapshots older than this are expired, such as `7d`."),
        minSnapshotsToKeep: z.number().int().describe("The newest snapshots always kept, whatever their age."),
      })
      .nullable()
      .optional()
      .describe(
        "The snapshot expiration sync applied to every version of the table. `null` when it keeps every snapshot, so the deleted bytes stay in R2. Absent when the lockfile records none, so no age is claimed.",
      ),
    bytes: z
      .string()
      .describe(
        "What happens to the deleted rows' bytes in R2: when they leave, that they stay, or that they may stay when no expiration is recorded. Under a dry run, what a real delete would do. In `dev`, that no R2 holds them. One sentence.",
      ),
    plan: PlanKey,
  })
  .describe("What `pithy lakehouse delete` removed, or under `--dry-run` would remove.");

/**
 * The lines a human delete prints: the rows each version lost, then, after a real delete on Basin, where their bytes
 * go. A dry run deleted nothing, and the local store is not R2.
 */
export function deleteSummary(
  result: {
    readonly lakehouse: string;
    readonly table: string;
    readonly deletedRows: number;
    readonly versions: readonly {
      readonly tableName: string;
      readonly deletedRows: number;
      readonly skipped?: string;
    }[];
    readonly bytes: string;
  },
  options: { readonly dryRun: boolean; readonly local: boolean },
): string[] {
  const verb = options.dryRun ? "would delete" : "deleted";
  return [
    `${result.lakehouse}.${result.table}: ${result.deletedRows} row(s) ${verb}.`,
    ...result.versions.map((version) => {
      const note = version.skipped === undefined ? "" : `, passed over: ${version.skipped}`;
      return `  ${version.tableName}: ${version.deletedRows}${note}.`;
    }),
    ...(options.dryRun || options.local ? [] : [`Reads stop returning them now. ${result.bytes}`]),
  ];
}

/** The interactive yes before a real delete. */
function deletePrompt(what: string): () => Promise<boolean> {
  return async () => {
    const { confirm, isCancel } = await import("@clack/prompts");
    const answer = await confirm({ message: `Delete ${what}? This cannot be undone.`, initialValue: false });
    if (isCancel(answer)) canceled();
    return answer === true;
  };
}

/** `--where`, read as a JSON object of field to value. */
function whereOf(raw: string): Record<string, string | number | boolean> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    parsed = undefined;
  }
  const values = z
    .record(z.string().describe("A field, camelCase."), z.union([z.string(), z.number(), z.boolean()]))
    .safeParse(parsed);
  if (!values.success || Object.keys(values.data).length === 0) {
    throw new ValidationError({
      message: "--where is not a JSON object of fields to match.",
      action: `Pass one, such as --where '{"userId":"u_123"}'.`,
    });
  }
  return values.data;
}

/** The flag an operation cannot run without, refused by name before anything is read. */
function required(value: string | undefined, flag: string, operation: DeleteOperation): string {
  if (value === undefined || value === "") {
    throw new ValidationError({
      message: `delete ${operation} needs ${flag}.`,
      action: `Pass ${flag}.`,
    });
  }
  return value;
}

/** The arguments of one delete, as its request and the phrase a confirmation names it by. */
interface DeleteArgs {
  readonly operation: DeleteOperation;
  readonly table: string;
  readonly tenant: string | undefined;
  readonly before: string | undefined;
  readonly where: string | undefined;
}

function operationOf(raw: string): DeleteOperation {
  if (!(DELETE_OPERATIONS as readonly string[]).includes(raw)) {
    throw new ValidationError({
      message: `"${raw}" is not a delete.`,
      action: `Name one of ${DELETE_OPERATIONS.join(", ")}.`,
    });
  }
  return raw as DeleteOperation;
}

/** What a delete would remove, as one phrase. Checks each flag its operation needs. */
function deleteWhat(args: DeleteArgs): string {
  const scope = args.tenant === undefined ? "" : ` for tenant ${args.tenant}`;
  switch (args.operation) {
    case "purge":
      return `every row of tenant ${required(args.tenant, "--tenant", "purge")}`;
    case "expire":
      return `every row ingested before ${required(args.before, "--before", "expire")}${scope}`;
    case "erase":
      return `every row matching ${required(args.where, "--where", "erase")}${scope}`;
  }
}

function deleteRequest(args: DeleteArgs, definition: LakehouseDefinition, module: LakehouseModule): DeleteRequest {
  const tenant = (raw: string | undefined) =>
    raw === undefined ? {} : { tenant: module.tenantValue(definition, args.table, raw) };
  switch (args.operation) {
    case "purge":
      return {
        operation: "purge",
        table: args.table,
        tenant: module.tenantValue(definition, args.table, args.tenant as string),
      };
    case "expire":
      return { operation: "expire", table: args.table, before: args.before as string, ...tenant(args.tenant) };
    case "erase":
      return { operation: "erase", table: args.table, where: whereOf(args.where as string), ...tenant(args.tenant) };
  }
}

const deleteCommand = withContract(
  defineCommand({
    meta: {
      name: "delete",
      description:
        "DESTRUCTIVE: purge a tenant, expire rows ingested before a day, or erase rows by field, in every version of a table",
    },
    args: {
      operation: { type: "positional", required: true, description: "The delete: purge, expire or erase" },
      table: { type: "string", required: true, description: "The table, as defineTable names it" },
      tenant: {
        type: "string",
        description: "The tenant, as the table's tenantField holds it. Required for purge; scopes expire and erase",
      },
      before: {
        type: "string",
        description: "For expire: an ISO-8601 date. Rows ingested on any UTC day before its day go",
      },
      where: { type: "string", description: 'For erase: a JSON object of fields to match, such as {"userId":"u_123"}' },
      lakehouse: LAKEHOUSE_ARG,
      env: ENV_ARG,
      "dry-run": DRY_RUN_ARG,
      "confirm-delete": {
        type: "boolean",
        default: false,
        description: "Confirm a real delete without being asked. Required under --json",
      },
      json: { type: "boolean", default: false, description: "Machine-readable output" },
    },
    run: ({ args }) =>
      withErrorReporting(args.json, async () => {
        const env = requireEnvironment(args.env);
        const parsed: DeleteArgs = {
          operation: operationOf(args.operation),
          table: args.table,
          tenant: args.tenant,
          before: args.before,
          where: args.where,
        };
        const what = `${deleteWhat(parsed)} from ${parsed.table} in ${env}`;
        const dryRun = args["dry-run"] === true;
        if (!dryRun) {
          const interactive = mayPrompt(args.json);
          await assertDeleteConfirmed({
            what,
            confirmDelete: args["confirm-delete"] === true,
            json: args.json,
            ...(interactive ? { prompt: deletePrompt(what) } : {}),
          });
        }
        const result = await runOn(process.cwd(), env, args.lakehouse, (target, definition, module) =>
          module.runDelete(target, definition, deleteRequest(parsed, definition, module), { dryRun }),
        );
        const plan = dryRun
          ? {
              ...emptyPlan(),
              notes: [
                "The counts are read now. A row that lands before the real run and matches is deleted with the rest.",
              ],
            }
          : undefined;
        if (args.json) {
          process.stdout.write(
            `${formatJsonLine({ command: "lakehouse delete", env, ...result, versions: [...result.versions], ...(plan === undefined ? {} : { plan }) })}\n`,
          );
          return;
        }
        for (const line of deleteSummary(result, { dryRun, local: env === LOCAL_ENVIRONMENT }))
          process.stdout.write(`${line}\n`);
        process.stdout.write(dryRun ? "Dry run. Nothing deleted.\n" : `${formatDone()}\n`);
      }),
  }),
  {
    output: "document",
    schemaVersion: 1,
    payload: LakehouseDeletePayload,
    mutates: true,
    idempotent: true,
    needsNetwork: true,
  },
);

export default defineCommand({
  meta: {
    name: "lakehouse",
    description:
      "Sync, backfill and tear down the lakehouse tables on Cloudflare Basin, run materializations and deletes",
  },
  subCommands: { sync, backfill, teardown, materialize, delete: deleteCommand },
});
