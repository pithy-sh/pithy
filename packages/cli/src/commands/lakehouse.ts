// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PermissionKey } from "@pithy-sh/cloudflare/src/tokens/permissions";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { commandName } from "@pithy-sh/core/src/cli/command";
import { PreconditionFailedError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { defineCommand } from "citty";
import { z } from "zod";
import { capabilityLoadError } from "../capabilities/loadFailure";
import { cloudflareClients } from "../cloudflare/clients";
import { commandCredentials } from "../cloudflare/commandCredentials";
import { withContract } from "../contract/commandContract";
import { resolveWorkersFor } from "../project/composeFor";
import { loadProject, projectCloudflareAccount, requireProjectName } from "../project/config";
import { ENV_ARG, requireEnvironment } from "../project/environment";
import { kitImport } from "../project/kitResolve";
import { readOptionalFile } from "../project/readOptionalFile";
import type { ResolvedWorker } from "../project/workerScope";
import { readWranglerConfig, writeWranglerConfig } from "../project/wrangler";
import { stanzaFor } from "../project/wranglerInheritance";
import { assertResetConfirmed, resetConfirmPhrase } from "../seed/safety";
import { canceled } from "../terminal/exitClass";
import { mayPrompt } from "../terminal/inputMode";
import { formatDone, formatJsonLine, withErrorReporting } from "../terminal/output";

type LakehouseCapabilityModule = typeof import("@pithy-sh/lakehouse/src/capability");
type LakehouseSyncModule = typeof import("@pithy-sh/lakehouse/src/provision/sync");
type LakehouseClientsModule = typeof import("@pithy-sh/lakehouse/src/provision/clients");
type LakehouseLockModule = typeof import("@pithy-sh/lakehouse/src/lock/lockfile");
type LakehouseDefineModule = typeof import("@pithy-sh/lakehouse/src/define/lakehouse");
type LakehouseDefinition = import("@pithy-sh/lakehouse/src/define/lakehouse").LakehouseDefinition;
type LakehouseCapability = import("@pithy-sh/lakehouse/src/capability").LakehouseCapability;
type SyncedTable = import("@pithy-sh/lakehouse/src/provision/sync").SyncedTable;

/** Everything `pithy lakehouse` loads out of the optional package, in one guarded import. */
export type LakehouseModule = LakehouseCapabilityModule &
  LakehouseSyncModule &
  LakehouseClientsModule &
  LakehouseLockModule &
  LakehouseDefineModule;

/**
 * Load `@pithy-sh/lakehouse` from the project's own install. The one place the optional dependency is resolved, so a
 * project that has not added lakehouse gets one clear instruction instead of a module error.
 */
export async function loadLakehouse(projectDir: string): Promise<LakehouseModule> {
  try {
    const [capability, sync, clients, lock, define] = await Promise.all([
      kitImport<LakehouseCapabilityModule>(projectDir, "@pithy-sh/lakehouse/src/capability"),
      kitImport<LakehouseSyncModule>(projectDir, "@pithy-sh/lakehouse/src/provision/sync"),
      kitImport<LakehouseClientsModule>(projectDir, "@pithy-sh/lakehouse/src/provision/clients"),
      kitImport<LakehouseLockModule>(projectDir, "@pithy-sh/lakehouse/src/lock/lockfile"),
      kitImport<LakehouseDefineModule>(projectDir, "@pithy-sh/lakehouse/src/define/lakehouse"),
    ]);
    return { ...capability, ...sync, ...clients, ...lock, ...define };
  } catch (error) {
    throw await capabilityLoadError("lakehouse", "@pithy-sh/lakehouse", error, projectDir);
  }
}

/** One lakehouse the project composes: its definition, and every Worker that composes it. */
export interface ComposedLakehouse {
  readonly definition: LakehouseDefinition;
  readonly workers: readonly ResolvedWorker[];
}

function isLakehouse(capability: Capability): capability is LakehouseCapability {
  return capability.name === "lakehouse" && "lakehouseConfig" in capability;
}

/**
 * Every lakehouse composed in the project, by name, with the Workers that compose it. Two Workers naming one lakehouse
 * share it, as two Workers binding one `DB` share a database, so they must declare the same tables: a lakehouse
 * declared differently by two Workers is refused rather than synced as whichever came first.
 */
export function composedLakehouses(workers: readonly ResolvedWorker[]): Map<string, ComposedLakehouse> {
  const found = new Map<string, ComposedLakehouse>();
  for (const worker of workers) {
    for (const capability of worker.capabilities.filter(isLakehouse)) {
      for (const definition of capability.lakehouseConfig.lakehouses) {
        const seen = found.get(definition.name);
        if (seen === undefined) {
          found.set(definition.name, { definition, workers: [worker] });
          continue;
        }
        const tables = (one: LakehouseDefinition) => one.tables.map((table) => `${table.name}:${table.namespace}`);
        if (JSON.stringify(tables(seen.definition)) !== JSON.stringify(tables(definition))) {
          throw new ValidationError({
            message: `${seen.workers[0]?.name} and ${worker.name} declare the ${definition.name} lakehouse with different tables.`,
            action: "Declare the lakehouse once, in a module both Workers import.",
          });
        }
        found.set(definition.name, { definition: seen.definition, workers: [...seen.workers, worker] });
      }
    }
  }
  return found;
}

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

async function readLock(module: LakehouseModule, projectDir: string) {
  const text = await readOptionalFile(join(projectDir, module.LOCKFILE_NAME));
  if (text === null) return module.EMPTY_LOCKFILE;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = undefined;
  }
  return module.parseLockfile(raw);
}

async function writeLock(
  module: LakehouseModule,
  projectDir: string,
  lock: Parameters<LakehouseModule["renderLockfile"]>[0],
) {
  await writeFile(join(projectDir, module.LOCKFILE_NAME), module.renderLockfile(lock));
}

/** Everything both subcommands resolve before a Cloudflare call: the project, the credentials, the lakehouses. */
async function preflight(projectDir: string, env: string) {
  const project = requireProjectName(await loadProject(projectDir));
  const { accountId, apiToken } = commandCredentials(await projectCloudflareAccount(projectDir));
  const module = await loadLakehouse(projectDir);
  const lakehouses = composedLakehouses(await resolveWorkersFor(env, { projectDir }));
  if (lakehouses.size === 0) {
    throw new PreconditionFailedError({
      message: "No Worker composes a lakehouse.",
      action: `Run ${commandName("add")} lakehouse, then declare a lakehouse with defineLakehouse().`,
    });
  }
  const lock = await readLock(module, projectDir);
  const clients = await cloudflareClients({ accountId, apiToken });
  const { runtimeTokenPermissions } = await import("../capabilities/secretsProvisioner");
  const basin = module.basinClients({ accountId, token: apiToken });
  const seams = {
    ensureBucket: async (name: string) => {
      if ((await clients.r2Provisioner().findBucketByName(name)) !== null) return false;
      await clients.r2Provisioner().createBucket(name);
      return true;
    },
    catalog: basin.catalog,
    pipelines: basin.pipelines,
    tokenId: async (name: string) => (await clients.accountTokens().findTokenByName(name))?.id ?? null,
    mintToken: async (name: string, permissions: readonly PermissionKey[]) => {
      const minted = await clients
        .accountTokens()
        .rollToken(name, await runtimeTokenPermissions(accountId, permissions));
      return { id: minted.id, value: minted.value };
    },
    deleteToken: async (name: string) => {
      await clients.accountTokens().deleteTokensByName(name);
    },
  };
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

/** `pithy lakehouse sync --json`. `docs/commands/lakehouse.md`. */
const LakehouseSyncPayload = z
  .object({
    command: z.literal("lakehouse sync").describe('`"lakehouse sync"`.'),
    env: z.string().describe("The environment synced."),
    lockfile: z.string().describe("The lockfile written, relative to the project root."),
    lakehouses: z
      .array(
        z
          .object({
            lakehouse: z.string().describe("The lakehouse's name."),
            bucket: z.string().describe("Its bucket."),
            bucketCreated: z.boolean().describe("Whether this run created the bucket."),
            catalogEnabled: z.boolean().describe("Whether this run turned the bucket's Basin Catalog on."),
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
      .describe("Each lakehouse the project composes."),
  })
  .describe("What `pithy lakehouse sync` built.");

const sync = withContract(
  defineCommand({
    meta: {
      name: "sync",
      description: "Build each lakehouse table's stream, sink and pipeline, write the stream bindings and the lockfile",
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
          const made = result.actions.length === 0 ? "unchanged" : `${result.actions.length} change(s)`;
          process.stdout.write(`${result.lakehouse}: ${result.bucket}, ${made}.\n`);
          for (const table of result.tables)
            process.stdout.write(`  ${table.table} → ${table.tableName}, ${table.binding}.\n`);
        }
        process.stdout.write(`Commit ${context.module.LOCKFILE_NAME}, then deploy.\n${formatDone()}\n`);
      }),
  }),
  {
    output: "document",
    schemaVersion: 1,
    payload: LakehouseSyncPayload,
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

export default defineCommand({
  meta: { name: "lakehouse", description: "Sync and tear down the lakehouse tables on Cloudflare Basin" },
  subCommands: { sync, teardown },
});
