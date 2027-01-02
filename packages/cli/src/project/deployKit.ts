// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { basename, dirname } from "node:path";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { remedy as commandRemedy, isCommandPath, pithyCommand } from "@pithy-sh/core/src/cli/command";
import { messageOf, PithyError } from "@pithy-sh/core/src/error/pithyError";
import { FEATURE_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import type { FeatureIdentity } from "@pithy-sh/core/src/naming/feature";
import { featureWorkerScriptNames } from "@pithy-sh/core/src/naming/provisionScope";
import type { WorkflowHostTemplate } from "@pithy-sh/core/src/workflow/host";
import { workflowHostName } from "@pithy-sh/core/src/workflow/naming";
import { managerWorkerName, type OwnedVault } from "@pithy-sh/secrets/src/provision/resolveManagerConfig";
import { parse } from "comment-json";
import { z } from "zod";
import type { CliAuditEmit } from "../audit/cliAudit";
import { type AddPlan, addAction } from "../capabilities/addCommand";
import { projectEncryptedColumns } from "../capabilities/encryptedColumns";
import {
  deployHostWorker,
  type HostDeployOptions,
  kitPackageVersion,
  planHostDeploy,
  type RunHostDeploy,
} from "../capabilities/hostDeploy";
import { hostEntrySource } from "../capabilities/hostEntry";
import {
  hostTemplatePath,
  hostWorkflowNames,
  readHostTemplate as readHostTemplateDefault,
} from "../capabilities/hostRegistry";
import { composable } from "../capabilities/hostWorkflows";
import { resolveAdd } from "../capabilities/notComposed";
import { capabilityProvisionRemedy } from "../capabilities/provisionCommand";
import { ownedVaultOf } from "../capabilities/secretsOwner";
import { cloudflareClients, cloudflareWorkflows } from "../cloudflare/clients";
import { type CloudflareAccountSelection, cloudflareAccountConfirmation, cloudflareEnv } from "../cloudflare/config";
import { discoverHostWorkers, type HostWorker, hostWorkerDir, type LeftoverHost } from "../dev/hostWorkers";
import {
  assertNoFeatureHostCollision,
  type FeatureOwnedIds,
  featureHostNameLeaks,
  featureOwnedIds,
} from "../feature/hosts";
import { type ReadWorkerVars, readDeployedStamp, type WriteWorkerVar } from "../provision/deployStamp";
import { isSourceEnvironment, wranglerConfigPath } from "../provision/featureConfig";
import { provisionRemedy } from "../provision/provisionFix";
import { cloudflareProvisioners } from "../provision/resources";
import { settleStep } from "../terminal/progress";
import { red } from "../terminal/style";
import { workersVarsReader, workersVarWriter } from "./accountVars";
import { loadWorkerConfig, loadWorkerDomains, type WorkerConfig } from "./config";
import { type LeftoverAccount, removeLeftoverHost } from "./leftoverHost";
import { readOptionalFile } from "./readOptionalFile";
import { type AddressStanza, inheritAddressKeys, resolveWorkerAddress } from "./workerAddress";
import { workerDirName } from "./workerIdentity";
import { discoverWorkers, type WorkerTarget } from "./workers";
import { readOptionalWranglerConfig } from "./wrangler";

/**
 * **The kit's own Workers, deployed by the same command that deploys the adopter's.**
 *
 * A deploy is a deploy: `pithy deploy` ships everything the project deploys, and half of that is
 * Workers the adopter never wrote — one per composed capability that owns Workflows, and one more for each Worker
 * that owns a binding such a host binds. `pithy <capability> provision` also creates buckets, namespaces,
 * databases, secrets and Email Routing rules, which nobody wants on every merge; without this pass those Workers
 * would go stale, silently, holding a theme and a base URL and a locale catalog from the day they were provisioned.
 *
 * **It deletes one thing: a kit Worker the config no longer needs.** Leaderboard's rank worker is wanted only while a
 * board sets a retention limit or materializes its rank, and a worker left running after that keeps deleting windows
 * by the last config it was given. {@link removeLeftovers} finds it by its exact name, and deletes it only when the
 * deployed script says it is the kit's.
 *
 * **This creates nothing.** Every binding id it needs is read off the project's own tracked
 * `wrangler.jsonc` files — the same read `assertEnvironmentProvisioned` makes — and the two
 * account-scoped ids that are not in the repository at all (`SECRETS_STORE_ID`,
 * `CLOUDFLARE_ACCOUNT_ID`) are read from the resolved credentials. Anything with no resource behind it
 * becomes a **skipped** row naming what to run, never a resource this run brings into existence.
 * `pithy provision` writes ids into the repository and a per-capability `provision` creates account
 * resources; neither belongs in a job that runs on every push.
 *
 * **The set is discovered by composition, forever.** {@link discoverHostWorkers} intersects each app
 * Worker's composed capabilities with the registry, which is how `pithy dev` finds the same set. A
 * capability added to a project joins with no CI change; a capability added to the kit joins with one
 * registry entry.
 *
 * **And the configuration is the adopter's, from that same discovery.** Reading `apps/` yields the
 * composed `Capability` objects, not just their names, so each host resolves against the project's own
 * `media({ basePath })` or `vector({ indexes })`, composed for the environment being deployed, so a
 * config that varies by environment ships that environment's half. For one that does not, it is byte-identical to what
 * `pithy <capability> provision` would deploy. `hostConfigParity.test.ts` holds the two paths equal, so neither
 * overwrites the other's configuration of the same Worker.
 *
 * **`env` is always a deployed environment, never `dev`.** A kit Worker in `dev` is `pithy dev`'s: it
 * is materialized under `.wrangler/pithy/hosts/` and run locally, which is also why
 * `resolveWorkerAddress` answers `null` for `dev` and `pithy <capability> provision` fans out over the
 * managed environments only. Handed `dev`, this pass would skip every host for having no address and
 * report a run that shipped nothing — so `commands/deploy.ts` does not call it there, and says so.
 */

/** What one kit Worker's deploy did. The `--json` row and the terminal line both read from this. */
export const KitWorkerDeploy = z
  .object({
    capability: z.string().describe("The capability that owns the Worker — the row's label."),
    owner: z
      .string()
      .optional()
      .describe(
        "The apps/<owner> Worker this is the own host of, because it owns a binding the host binds. Absent for the host the other Workers share.",
      ),
    worker: z.string().nullable().describe("The deployed script name, or `null` when none was derived."),
    outcome: z
      .enum(["deployed", "unchanged", "deleted", "skipped", "failed"])
      .describe(
        "`deployed` — wrangler ran. `unchanged` — the stamp matched, so it did not. `deleted` — the config no longer needs it, so this run deleted it and its Workflows. `skipped` — this project cannot deploy it yet, and the reason names what to run. `failed` — it was attempted and did not work.",
      ),
    reason: z.string().describe("One sentence. Never empty: an outcome nobody can explain is a failure."),
    prunes: z
      .array(z.string().describe("One board or family and its rule, such as `daily-points keeps 7 windows`."))
      .optional()
      .describe(
        "What the Worker this run uploaded deletes on its first run, one line per rule: everything past each limit, for good. Present only when that Worker prunes and the run did not find it already there, deployed in full.",
      ),
  })
  .describe("What one kit Worker's deploy did.");
export type KitWorkerDeploy = z.infer<typeof KitWorkerDeploy>;

/**
 * What the kit half of one deploy did: a row per capability, and anything that stopped it saying more.
 *
 * **The second half is not decoration, and it is not a note in the `pithy dev` sense.** Discovery has
 * two ways to come back short — an app Worker whose `pithy.config.ts` will not load (its capabilities
 * are invisible, so its hosts never enter the set) and a composition that will not assemble (no hosts
 * at all) — and a `KitWorkerDeploy` row cannot carry either, because neither names a capability. Dropped, the run
 * would print nothing about the kit and exit 0, indistinguishable from a project that composes no kit Worker, so a
 * problem **fails the command**.
 * A skip is a fact about the project and names the command that answers it; a problem means this run
 * cannot say what it should have shipped.
 */
export interface KitDeployReport {
  /** One row per composed capability's Worker, in registry order. */
  workers: KitWorkerDeploy[];
  /** One sentence per thing that stopped this run knowing the set. Non-empty fails the command. */
  problems: string[];
  /**
   * **Under `dryRun` only: each Worker the run would upload, and why.** Not a row, because a row's
   * `deployed` says an upload happened. The rows that remain are the outcomes a run reaches without one.
   */
  planned?: PlannedKitUpload[];
  /** Under `dryRun` only, and only when there is one: each Worker the run would delete, and why. */
  deletions?: PlannedKitDeletion[];
}

/** One kit Worker `pithy deploy --dry-run` would delete, because the config no longer needs it. */
export interface PlannedKitDeletion {
  /** The capability that owned the Worker. */
  capability: string;
  /** The `apps/<owner>` Worker it was the own host of, when it was one. */
  owner?: string;
  /** The script it would delete. */
  worker: string;
  /** The Workflows it would delete with it. */
  workflows: string[];
  /** The sentence the run would print beside `deleted`. */
  reason: string;
}

/** One kit Worker `pithy deploy --dry-run` would upload. */
export interface PlannedKitUpload {
  /** The capability that owns the Worker. */
  capability: string;
  /** The `apps/<owner>` Worker this is the own host of, when it is one. */
  owner?: string;
  /** The script name the deploy would publish. */
  worker: string;
  /** The sentence the run would print beside `deployed`. */
  reason: string;
  /** What the Worker would delete on its first run, when it prunes and was not found already there. */
  prunes?: string[];
}

/** Options for {@link deployKitWorkers}. */
export interface DeployKitOptions {
  /** The project root — the parent of `apps/`. */
  projectDir: string;
  /** The project name, from `requireProjectName`. The leading segment of every derived name. */
  project: string;
  /** The environment being deployed. Required: a kit Worker is per environment, always. */
  env: string;
  /**
   * The project's declared environments, least production first. The secrets manager is stamped with the
   * last as the one environment that rotates a `global` secret; absent, none does.
   */
  environments?: readonly string[];
  /**
   * The project's `seed.productionEnvironments`, beyond `prod`: a skip naming a provision for one of them names it
   * as a person's decision, never a command to run.
   */
  productionEnvironments?: readonly string[];
  /** The account the project belongs to. Stated by the caller, never defaulted. */
  account: CloudflareAccountSelection | null;
  /** Ship every kit Worker regardless of its stamp. */
  force?: boolean;
  /**
   * `pithy deploy --dry-run`: every gate is asked and every stamp read, and no Worker is uploaded. A
   * Worker the run would upload lands in {@link KitDeployReport.planned} instead of `workers`.
   */
  dryRun?: boolean;
  /** Test seam: the app Workers. Defaults to `discoverWorkers`. */
  workers?: readonly WorkerTarget[];
  /** Test seam: the capabilities one Worker composes. Defaults to loading its `pithy.config.ts`. */
  capabilitiesFor?: (workerDir: string) => Promise<Capability[]>;
  /** Test seam: read a capability's committed template. Defaults to the file beside its worker entry. */
  readTemplate?: (projectDir: string, entry: string) => Promise<WorkflowHostTemplate>;
  /** Test seam: read a deployed Worker's vars. Defaults to the account's Workers REST client. */
  readVars?: ReadWorkerVars;
  /** Test seam: record a deployed Worker's stamp. Defaults to the account's Workers REST client. */
  writeVar?: WriteWorkerVar;
  /** Test seam: run one deploy. Defaults to `wrangler deploy --config`. */
  runDeploy?: RunHostDeploy;
  /**
   * **The feature being deployed, when `env` is `feature`** — `pithy deploy --env feature` reads it off
   * the branch, and `pithy provision --feature` has it in hand. **Every** composed kit Worker is deployed for a
   * feature, named for it; a host any of whose account-wide names is not the feature's fails rather than deploys
   * under a name every branch would share (`feature/hosts.ts`). Absent on a feature, the pass refuses: it cannot
   * say which feature's hosts these are.
   */
  feature?: FeatureIdentity;
  /**
   * The two account-scoped ids, when the caller already holds them — `pithy provision --feature` has the store
   * it just wrote the feature's keys into. Each one absent here is read from the resolved credentials, as before.
   */
  ids?: { storeId?: string; accountId?: string };
  /**
   * **The D1 databases and KV namespaces the feature owns, id → name** — what the host gate follows a bound
   * id to. Defaults to asking the account under the resolved credentials, by the feature's own names. With
   * neither, the feature owns nothing a config could bind by id, and a host binding one is refused.
   */
  featureOwned?: (
    identity: FeatureIdentity,
    capabilities: readonly Capability[],
    owners: readonly { worker: string; ownBindings: readonly string[] }[],
  ) => Promise<FeatureOwnedIds>;
  /**
   * Test seam: whether the account's Secrets Store holds an entry. Defaults to asking the store under the resolved
   * credentials; with none, nothing is asked and wrangler's own refusal is the check, as before.
   */
  secretEntryExists?: SecretEntryExists;
  /**
   * Test seam: the shared secrets manager's own vault id, when every Worker composing `secrets` owns `SECRETS` and so
   * no stanza names it. Defaults to asking the account for the D1 `pithy secrets provision` created under the
   * manager's name; with no credentials, nothing is asked and the shared manager is a skipped row saying it was not
   * checked.
   */
  sharedVaultId?: () => Promise<string | undefined>;
  /**
   * Test seam: the account a host the config no longer needs is looked for on. Defaults to the resolved credentials'.
   * With none, such a host is a skipped row saying it was not checked.
   */
  leftoverAccount?: LeftoverAccount;
  /** Records each Worker and Workflow this run deletes. Omitted, nothing is recorded. */
  audit?: CliAuditEmit;
}

/** Whether the Secrets Store `storeId` holds an entry named `name`. A read: it never writes. */
export type SecretEntryExists = (storeId: string, name: string) => Promise<boolean>;

/** The `env.<name>` stanza slice this reads: the resource bindings, and whatever names an address. */
interface KitStanza extends AddressStanza {
  d1_databases?: { binding?: string; database_id?: string }[];
  kv_namespaces?: { binding?: string; id?: string }[];
}

/**
 * Whether a `database_id` is one wrangler would deploy against.
 *
 * The same rule `provision/unprovisioned.ts` reports by, because it is the same question asked one
 * step later: a scaffold leaves `<database_id>` behind and an adopter leaves `""`, both of which look
 * filled in to a truthiness check and neither of which is an id.
 */
function isId(value: string | undefined): boolean {
  if (value === undefined) return false;
  const trimmed = value.trim();
  return trimmed !== "" && !/^<.+>$/.test(trimmed) && !/placeholder/i.test(trimmed);
}

/**
 * One Worker's stanza for this environment — the tracked `wrangler.jsonc` for a declared environment,
 * the generated config under `.wrangler/` for a feature.
 *
 * Provisioning writes a feature's ids into a generated config rather than into the tracked file. Reading the
 * tracked file for a feature would find placeholders and report every kit Worker as unprovisioned.
 *
 * **The same resolver decides which file, and that is the only thing this shares with the deploy argv.**
 * `pithy deploy` hands wrangler `--config <generated>` only for a Worker with no front end, because an explicit
 * `--config` beats the build-output redirect. A kit Worker is never built by Vite and has no redirect.
 */
async function stanzaFor(worker: WorkerTarget, env: string): Promise<KitStanza | undefined> {
  if (!isSourceEnvironment(env)) {
    // **`env.feature`, never the whole file.** The generated config is the tracked one with a feature
    // stanza added, so its top level is `dev`'s: its ids are the local binding names and its address is
    // nothing, and reading it had every kit Worker on a feature skipped for having no database. JSONC, as
    // every config the kit writes is — comments survive generation, and `JSON.parse` would refuse them.
    const raw = await readOptionalFile(wranglerConfigPath(worker.dir, env));
    if (raw === null) return undefined;
    try {
      const config = parse(raw) as unknown as (KitStanza & { env?: Record<string, KitStanza | undefined> }) | null;
      const stanza = config?.env?.[env];
      return stanza ? { ...stanza, ...inheritAddressKeys(config, stanza, env) } : undefined;
    } catch {
      return undefined;
    }
  }
  const config = (await readOptionalWranglerConfig(worker.dir).catch(() => null)) as {
    env?: Record<string, KitStanza | undefined>;
  } | null;
  return config?.env?.[env];
}

/**
 * Every D1 binding this environment has an id for, across the project's app Workers.
 *
 * The id is read off the tracked stanza, nothing is created to learn it, and the first declaration wins
 * — exactly as two Workers declaring `DB` are backed by one D1. A binding a Worker owns is not shared, so its id
 * never enters this set; that Worker's own host reads it ({@link ownedDatabaseIds}). No kit Worker binds a KV
 * namespace by id, so databases are the one kind there is to read.
 */
function collectDatabaseIds(
  declared: readonly { stanza: KitStanza; ownBindings?: readonly string[] }[],
): Record<string, string> {
  const ids: Record<string, string> = {};
  for (const { stanza, ownBindings } of declared) {
    const owned = new Set(ownBindings ?? []);
    for (const entry of stanza.d1_databases ?? []) {
      if (!entry.binding || owned.has(entry.binding)) continue;
      if (isId(entry.database_id) && ids[entry.binding] === undefined) ids[entry.binding] = entry.database_id as string;
    }
  }
  return ids;
}

/**
 * The ids a Worker's own host resolves against: the shared ones, with that Worker's own database in place of each
 * binding it owns. An owned binding its stanza gives no id is left out, so the host skips as unprovisioned rather
 * than binding the shared database.
 */
function ownedDatabaseIds(
  shared: Record<string, string>,
  stanza: KitStanza | undefined,
  owned: readonly string[],
): Record<string, string> {
  const ids = Object.fromEntries(Object.entries(shared).filter(([binding]) => !owned.includes(binding)));
  for (const entry of stanza?.d1_databases ?? []) {
    if (entry.binding && owned.includes(entry.binding) && isId(entry.database_id)) {
      ids[entry.binding] = entry.database_id as string;
    }
  }
  return ids;
}

/**
 * The public origin the composing app Worker answers on for this environment — what a callback link,
 * a tracked click and an unsubscribe URL in a message the kit Worker sends are built against.
 *
 * Through the one resolver, which prefers the `domains` declaration and falls back to the route and
 * then to `vars.BASE_URL`. `null` when the Worker declares no address at all, which is a skip rather
 * than a guess: a kit Worker resolved against an invented origin sends real links to nowhere.
 */
async function baseUrlFor(worker: WorkerTarget, env: string, stanza: KitStanza | undefined): Promise<string | null> {
  // The load may fail for a reason this reader forgives; a refused declaration is not one.
  let config: WorkerConfig | undefined;
  try {
    config = await loadWorkerConfig(worker.dir);
  } catch {
    config = undefined;
  }
  const domains = config === undefined ? undefined : loadWorkerDomains(config);
  return resolveWorkerAddress({ environment: env, domains, stanza })?.url ?? null;
}

/**
 * The reason a `failed` row carries.
 *
 * A `PithyError`'s **`message` and `action` both**, because the two failures that land here need
 * different halves of it: a `wrangler deploy` that exited non-zero is explained by its message, and a
 * capability whose package will not load is explained entirely by its action (`Run pithy add email.`).
 * Dropping either leaves one of them unactionable, and this row is the only place either is printed.
 *
 * `detail` is deliberately left out — it is the throw site's, for logs and audit (CLAUDE.md §Errors),
 * and wrangler's captured stderr is a paragraph rather than a row.
 */
function failureReason(error: unknown): string {
  if (!(error instanceof PithyError)) return messageOf(error);
  const { message, action } = error.payload;
  return action ? `${message} ${action}` : message;
}

/** The account's Secrets Store, asked whether an entry exists, under one client built on first use. */
function storeEntryReader(credentials: { accountId: string; apiToken: string }): SecretEntryExists {
  let clients: ReturnType<typeof cloudflareClients> | undefined;
  return async (storeId, name) => {
    clients ??= cloudflareClients(credentials);
    return (await clients).secrets(storeId).exists(name);
  };
}

/**
 * **Every Secrets Store entry a kit Worker's config binds must exist, or the Worker is not deployed.** Cloudflare
 * refuses a deploy whose `secrets_store_secrets` entry names a secret that is not there — `secretsStoreBindings`
 * states the same rule for an app Worker. Without this, a project that upgraded and ran `pithy deploy` redeployed
 * the secrets manager against `PITHY_FIELD_KEYS`, an entry only `pithy secrets provision` mints. The ids and
 * vars above are checked the same way, so this is a skip that names the command, never a failed upload.
 */
async function absentStoreEntries(
  config: WorkflowHostTemplate,
  exists: SecretEntryExists | undefined,
): Promise<string[]> {
  if (!exists) return [];
  const absent: string[] = [];
  for (const entry of config.secrets_store_secrets ?? []) {
    if (!isId(entry.store_id) || !isId(entry.secret_name)) continue;
    if (!(await exists(entry.store_id, entry.secret_name))) absent.push(entry.secret_name);
  }
  return [...new Set(absent)].sort();
}

/** What a row is labeled with: the capability, and the Worker it is the own host of, when it is one. */
type RowLabel = Pick<KitWorkerDeploy, "capability" | "owner">;

/** The row a capability gets when this project cannot deploy its Worker yet. */
function skipped(label: RowLabel, reason: string): KitWorkerDeploy {
  return { ...label, worker: null, outcome: "skipped", reason };
}

/**
 * Deploy every composed capability's Worker for one environment, gated.
 *
 * One capability's failure does not abort the batch — every one is attempted and reported, exactly as
 * `deployProject` treats the adopter's Workers, so a caller can exit non-zero on the rows rather than
 * on the first throw.
 *
 * **And it does not throw, either.** It runs after the adopter's Workers have already shipped, so a
 * throw from the pass itself — `apps/` unreadable, a Worker named after a capability's host, an
 * account client that will not build — would take the `--json` line down with it and leave a CI step with no
 * `workers[]` payload for Workers that are already live. Every such failure is a problem on the
 * report instead, beside whatever rows the run had reached. `--json` prints, and the exit code still
 * says it failed.
 */
export async function deployKitWorkers(options: DeployKitOptions): Promise<KitDeployReport> {
  const workers: KitWorkerDeploy[] = [];
  const problems: string[] = [];
  const planned: PlannedKitUpload[] = [];
  const deletions: PlannedKitDeletion[] = [];
  try {
    await runKitDeploy(options, { rows: workers, problems, planned, deletions });
  } catch (error) {
    problems.push(failureReason(error));
  }
  if (!options.dryRun) return { workers, problems };
  return { workers, problems, planned, ...(deletions.length > 0 ? { deletions } : {}) };
}

/** Where the pass puts what it reaches: the caller's arrays, so a throw never loses any of it. */
interface KitSinks {
  rows: KitWorkerDeploy[];
  problems: string[];
  planned: PlannedKitUpload[];
  deletions: PlannedKitDeletion[];
}

/** The pass itself: the hosts the composition needs, then the ones it no longer does. */
async function runKitDeploy(options: DeployKitOptions, sinks: KitSinks): Promise<void> {
  const workers = options.workers ?? (await discoverWorkers(options.projectDir));
  const { hosts, leftovers, notes } = await discoverHostWorkers({
    projectDir: options.projectDir,
    workers,
    env: options.env,
    ...(options.capabilitiesFor ? { capabilitiesFor: options.capabilitiesFor } : {}),
  });
  // Every note is a Worker whose capabilities this run could not read, so it is a problem here rather
  // than the line `pithy dev` prints: the hosts that Worker composes are missing from the set below,
  // and nothing else would ever say so.
  sinks.problems.push(...notes);
  if (hosts.length > 0) await deployHosts(options, workers, hosts, sinks);
  if (leftovers.length > 0) await removeLeftovers(options, workers, leftovers, sinks);
}

/** What resolves one Worker's credentials, once, for either half of the pass. */
function kitCredentials(options: DeployKitOptions): {
  vars: Record<string, string>;
  credentials: { accountId: string; apiToken: string } | undefined;
} {
  const vars = cloudflareEnv({ account: options.account });
  const credentials =
    vars.CLOUDFLARE_ACCOUNT_ID && vars.CLOUDFLARE_API_TOKEN
      ? { accountId: vars.CLOUDFLARE_ACCOUNT_ID, apiToken: vars.CLOUDFLARE_API_TOKEN }
      : undefined;
  return { vars, credentials };
}

/** Deploy every host the composition needs. */
async function deployHosts(
  options: DeployKitOptions,
  workers: readonly WorkerTarget[],
  hosts: HostWorker[],
  { rows, problems, planned }: KitSinks,
): Promise<void> {
  // A feature's hosts are named for the feature, so a pass that does not know which feature cannot name one.
  if (options.env === FEATURE_ENVIRONMENT && options.feature === undefined) {
    problems.push(
      "A feature's kit Workers are named for the feature. Run this from its feature/<issue>-<slug> branch.",
    );
    return;
  }
  // An app Worker named like a kit host would deploy over it, or it over the app.
  if (options.feature) {
    assertNoFeatureHostCollision(
      options.feature,
      workers.map((worker) => ({ app: basename(worker.dir), script: worker.name })),
      (spec) => spec.needed === undefined || hosts.some((host) => host.capability === spec.capability && !host.owner),
    );
  }

  const readTemplate = options.readTemplate ?? readHostTemplateDefault;
  const { vars, credentials } = kitCredentials(options);
  // No credentials means no stamp can be read, which the gate treats as doubt and therefore deploys —
  // wrangler still authenticates on its own OAuth login, exactly as `pithy deploy` always could.
  const readVars = options.readVars ?? (credentials ? await workersVarsReader(credentials) : undefined);
  const writeVar = options.writeVar ?? (credentials ? await workersVarWriter(credentials) : undefined);
  const secretEntryExists = options.secretEntryExists ?? (credentials ? storeEntryReader(credentials) : undefined);

  // What a feature's hosts may bind by id: its own databases and namespaces, and nothing else.
  let owned: FeatureOwnedIds | undefined;
  if (options.feature) {
    // Every host's composition, and each Worker that owns a binding: an owned host binds its owner's own database.
    const capabilities = hosts.flatMap((host) => [host.composed, ...host.siblings]);
    const owners = workers.flatMap((worker) =>
      (worker.ownBindings ?? []).length > 0
        ? [{ worker: basename(worker.dir), ownBindings: worker.ownBindings ?? [] }]
        : [],
    );
    owned = options.featureOwned
      ? await options.featureOwned(options.feature, capabilities, owners)
      : credentials
        ? await featureOwnedIds(
            cloudflareProvisioners(await cloudflareClients(credentials), {
              accountId: credentials.accountId,
              confirmation: cloudflareAccountConfirmation({ account: options.account }),
            }),
            options.feature,
            capabilities,
            owners,
          )
        : { d1: new Map(), kv: new Map() };
  }

  const stanzas = new Map<string, KitStanza | undefined>();
  for (const worker of workers) stanzas.set(worker.dir, await stanzaFor(worker, options.env));
  const declared = workers.flatMap((worker) => {
    const stanza = stanzas.get(worker.dir);
    return stanza ? [{ stanza, ownBindings: worker.ownBindings ?? [] }] : [];
  });
  const databaseIds = collectDatabaseIds(declared);
  // The script each app Worker deploys as here. One that is also a host's is the adopter's live Worker.
  const appScripts = new Map(
    workers
      .filter((worker) => worker.hasWrangler !== false)
      .map((worker) => [stanzas.get(worker.dir)?.name ?? `${worker.name}-${options.env}`, basename(worker.dir)]),
  );
  // **The shared secrets manager rotates every owned vault, so it ships whenever an owner's manager does.** With every
  // Worker composing `secrets` owning `SECRETS`, discovery finds no Worker sharing it, and its vault is named by no
  // stanza: it is the D1 `pithy secrets provision` created under the manager's own name.
  const sharedManager = options.feature ? undefined : sharedManagerFor(hosts, options.projectDir);
  let sharedManagerIds: Record<string, string> | undefined;
  if (sharedManager) {
    const name = managerWorkerName(options.project, options.env);
    const lookup =
      options.sharedVaultId ??
      (credentials
        ? async () =>
            (await (await cloudflareClients(credentials)).d1Provisioner().findDatabaseByName(name))?.uuid ?? undefined
        : undefined);
    // Wrangler deploys the owners' Workers on its own login, but finding the shared vault needs the API pair.
    const vaultId = lookup ? await lookup() : undefined;
    if (lookup === undefined) {
      const row = skipped(
        { capability: "secrets" },
        `${name} was not checked: finding its vault needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Export both and deploy again to redeploy it.`,
      );
      rows.push(row);
      settleStep(summarizeKitDeploy(row), { kit: row });
    } else if (vaultId === undefined) {
      problems.push(
        `${name} is not on the account, and it alone rotates the master key every owned vault is sealed under. ${provisionSecrets(options)}`,
      );
    } else {
      hosts.push(sharedManager);
      sharedManagerIds = { ...databaseIds, SECRETS: vaultId };
    }
  }
  // Each Worker's own vault, under the environment's one master key: the shared manager re-seals them all.
  const ownedVaults = hosts.flatMap((host) => {
    if (host.capability !== "secrets" || !host.owner?.bindings.includes("SECRETS")) return [];
    const vault = ownedVaultOf(host.owner.worker, stanzas.get(host.sourceDir));
    return vault ? [vault] : [];
  });

  for (const host of hosts) {
    const source = workers.find((worker) => worker.dir === host.sourceDir);
    const row = await deployOneKitWorker({
      host,
      source,
      options,
      readTemplate,
      readVars,
      writeVar,
      databaseIds: host.owner
        ? ownedDatabaseIds(databaseIds, stanzas.get(host.sourceDir), host.owner.bindings)
        : host === sharedManager && sharedManagerIds
          ? sharedManagerIds
          : databaseIds,
      ...(owned ? { owned } : {}),
      stanza: stanzas.get(host.sourceDir),
      appScripts,
      ownedVaults,
      storeId: options.ids?.storeId ?? vars.SECRETS_STORE_ID,
      accountId: options.ids?.accountId ?? vars.CLOUDFLARE_ACCOUNT_ID,
      ...(secretEntryExists ? { secretEntryExists } : {}),
    });
    if ("planned" in row) {
      planned.push(row.planned);
      settleStep(summarizePlannedKitDeploy(row.planned));
      continue;
    }
    rows.push(row);
    // **The row, as it settles.** The `▸` line for the ones that actually upload comes from
    // `deployHostWorker`, which is where the spawn is; this is the outcome, and it covers the three
    // that never reach a spawn at all — unchanged, skipped, failed — so every capability in the set
    // accounts for itself while the run is still going rather than in a block at the end.
    settleStep(summarizeKitDeploy(row), { kit: row });
  }
}

/**
 * Every script name one app Worker of this project deploys under here. A host that is not needed is not in the dev set,
 * so nothing has refused an app Worker that took its name, and that Worker is live and the adopter's.
 */
async function appScriptNames(options: DeployKitOptions, workers: readonly WorkerTarget[]): Promise<Set<string>> {
  const names = new Set<string>();
  for (const worker of workers) {
    names.add(worker.name);
    names.add(`${worker.name}-${options.env}`);
    const declared = (await stanzaFor(worker, options.env))?.name;
    if (declared !== undefined) names.add(declared);
    if (options.feature) {
      const scripts = { app: basename(worker.dir), script: worker.name };
      for (const name of featureWorkerScriptNames(options.feature, scripts)) names.add(name);
    }
  }
  return names;
}

/** The account a leftover host is looked for on, from the resolved credentials. */
async function leftoverAccount(
  options: DeployKitOptions,
  credentials: { accountId: string; apiToken: string },
): Promise<LeftoverAccount> {
  return {
    account: {
      accountId: credentials.accountId,
      confirmation: cloudflareAccountConfirmation({ account: options.account }),
    },
    workers: (await cloudflareClients(credentials)).workers(),
    workflows: await cloudflareWorkflows(credentials),
  };
}

/**
 * **Delete each host the configuration no longer needs, where one is deployed.** Under the exact names a deploy gave
 * it in this environment, never one an `apps/` Worker deploys under, and only a script that says it is that host.
 */
async function removeLeftovers(
  options: DeployKitOptions,
  workers: readonly WorkerTarget[],
  leftovers: readonly LeftoverHost[],
  { rows, deletions }: KitSinks,
): Promise<void> {
  // A feature's hosts are named for the feature. With no feature to name, there is none to look for, and
  // `pithy feature destroy` deletes every host the feature has.
  if (options.env === FEATURE_ENVIRONMENT && options.feature === undefined) return;
  const apps = await appScriptNames(options, workers);
  const { credentials } = kitCredentials(options);
  const on = options.leftoverAccount ?? (credentials ? await leftoverAccount(options, credentials) : undefined);
  for (const { spec, capability, owner, byOwnership } of leftovers) {
    if (on === undefined && byOwnership) continue;
    const label: RowLabel = { capability: spec.capability, ...(owner === undefined ? {} : { owner }) };
    const parts = {
      project: options.project,
      env: options.env,
      ...(options.feature ? { feature: options.feature } : {}),
      ...(owner === undefined ? {} : { owner }),
    };
    // A name the namer refuses is one no deploy could have given a host.
    const [script] = composable(() => workflowHostName({ ...parts, capability: spec.capability }));
    const [workflows] = composable(() => hostWorkflowNames(spec, capability, parts));
    if (script === undefined || workflows === undefined || apps.has(script)) continue;
    const settled =
      on === undefined
        ? uncheckedLeftover(label, script)
        : await removeLeftoverHost({
            label,
            script,
            workflows,
            env: options.env,
            on,
            ...(options.dryRun ? { dryRun: true } : {}),
            ...(options.audit ? { audit: options.audit } : {}),
          });
    if (settled === undefined) continue;
    if ("deletion" in settled) {
      deletions.push(settled.deletion);
      settleStep(summarizePlannedKitDeletion(settled.deletion));
      continue;
    }
    rows.push(settled);
    settleStep(summarizeKitDeploy(settled), { kit: settled });
  }
}

/** The row of a host the config does not need, on a run with no API credentials to look for one with. */
function uncheckedLeftover(label: RowLabel, script: string): KitWorkerDeploy {
  return {
    ...label,
    worker: script,
    outcome: "skipped",
    reason:
      "The config does not need this Worker. Whether one is still deployed was not checked: that needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.",
  };
}

/**
 * The shared secrets manager a run must also deploy, or `undefined` when discovery already found it or no Worker owns
 * `SECRETS`. Its composition is the first owner's, with the sibling capabilities of every owner: the shared manager
 * rotates every store-backed value and the master key for them all, and an owner's own manager rotates only its vault's
 * values.
 */
function sharedManagerFor(hosts: readonly HostWorker[], projectDir: string): HostWorker | undefined {
  const managers = hosts.filter((host) => host.capability === "secrets");
  if (managers.some((host) => host.owner === undefined)) return undefined;
  const [first] = managers;
  if (first === undefined) return undefined;
  const siblings = new Map<string, Capability>();
  for (const host of managers)
    for (const one of host.siblings) if (!siblings.has(one.name)) siblings.set(one.name, one);
  const { owner: _owner, ...shared } = first;
  return {
    ...shared,
    siblings: [...siblings.values()],
    worker: { ...first.worker, name: "secrets", dir: hostWorkerDir(projectDir, "secrets") },
  };
}

/** The provision that creates the shared secrets manager, as a command or, for production, a person's decision. */
function provisionSecrets(options: DeployKitOptions): string {
  return commandRemedy("secrets provision", {}, { productionEnvironments: options.productionEnvironments ?? [] }).say(
    (command) => `Run ${command}, then deploy again.`,
  );
}

/**
 * The two account-scoped ids a kit Worker's config can carry, and what a Worker deployed without one
 * would actually be.
 *
 * **These are the readiness holes a `database_id` check cannot see.** Passed through as `""`, either would
 * deploy a Worker bound to `store_id: ""`, unable to read the master key that decrypts every secret it holds,
 * and report it as a success. Both are account-scoped rather than per environment,
 * which is why neither is in the repository: `pithy add secrets` writes the store id into
 * `~/.config/pithy`, and a CI runner has no such file unless the job exports it — which is precisely
 * the job `pithy deploy --kit` exists for.
 *
 * A resolver asks for one by calling `storeId()` / `accountId()`, so the hosts that skip are exactly
 * the hosts that bind it: email, media, storage, payments and secrets ask; support, testers and vector
 * hold no credential at all and deploy unaffected.
 */
const REQUIRED_VARS: Record<string, (capability: string, recordWith: AddPlan) => string> = {
  // The Worker that composes the capability composes `secrets` too, as every host that asks for the store
  // declares it, so `pithy add secrets` on that Worker is the one that records it.
  SECRETS_STORE_ID: (capability, recordWith) =>
    `SECRETS_STORE_ID is not set, so ${capability}'s Worker would deploy unable to read its master key. ${addAction(recordWith, (add) => `Run ${add} on this machine, or export SECRETS_STORE_ID for this run.`)}`,
  CLOUDFLARE_ACCOUNT_ID: (capability, recordWith) =>
    `CLOUDFLARE_ACCOUNT_ID is not set, so ${capability}'s Worker would deploy naming no account to manage. ${addAction(recordWith, (add) => `Export CLOUDFLARE_ACCOUNT_ID for this run, or record it with ${add}.`)}`,
};

/**
 * The sentence a skip carries, from everything one resolution could not answer — or `undefined` when
 * it answered everything.
 *
 * One sentence per shortfall, in one row, because they are one fact about this environment and an
 * operator reading rows wants the whole of it. Names are sorted and de-duplicated throughout: the
 * order a resolver happens to ask its bindings in is an implementation detail, and a sentence that
 * reorders itself between releases is one nobody can grep a log for.
 */
function readinessReason(input: {
  missingIds: readonly { kind: "database"; binding: string }[];
  missingVars: readonly string[];
  capability: string;
  /** The `pithy add secrets` that records the account's values, on the Worker that composes it. */
  recordWith: AddPlan;
  env: string;
  provision: string;
}): string | undefined {
  const reasons: string[] = [];
  const databases = [...new Set(input.missingIds.map((one) => one.binding))].sort();
  if (databases.length > 0)
    reasons.push(`${input.env} has no ${databases.join(", ")} database yet. ${input.provision}`);
  for (const name of [...new Set(input.missingVars)].sort()) {
    reasons.push(REQUIRED_VARS[name]?.(input.capability, input.recordWith) ?? `${name} is not set.`);
  }
  return reasons.length > 0 ? reasons.join(" ") : undefined;
}

/** One capability's row: resolve, gate, deploy — or say which of those it could not get past. */
async function deployOneKitWorker(input: {
  host: HostWorker;
  /** The app Worker whose composition brought this host into the set — its address is the base URL. */
  source: WorkerTarget | undefined;
  options: DeployKitOptions;
  readTemplate: (projectDir: string, entry: string) => Promise<WorkflowHostTemplate>;
  readVars: ReadWorkerVars | undefined;
  writeVar: WriteWorkerVar | undefined;
  databaseIds: Record<string, string>;
  /** A feature's own databases and namespaces, id → name — what the host gate follows a bound id to. */
  owned?: FeatureOwnedIds;
  stanza: KitStanza | undefined;
  /** Each app Worker's directory name, by the script it deploys as in this environment. */
  appScripts: ReadonlyMap<string, string>;
  /** The vaults of the Workers that own `SECRETS`, which the shared secrets manager binds. */
  ownedVaults: readonly OwnedVault[];
  storeId: string | undefined;
  accountId: string | undefined;
  /** Whether a Secrets Store entry exists. Absent: nothing is asked. */
  secretEntryExists?: SecretEntryExists;
}): Promise<KitWorkerDeploy | { planned: PlannedKitUpload }> {
  const { host, options } = input;
  const capability = host.capability;
  const label: RowLabel = { capability, ...(host.owner ? { owner: host.owner.worker } : {}) };
  if (!input.source) return skipped(label, `No Worker in apps/ composes ${capability} any more.`);
  // The builder names `--env` only for a provision that declares it: most span every environment and would refuse
  // the flag, while `vector provision` acts on one and defaults to dev, so a staging skip that left it out
  // would name a provision of dev that never clears the skip. And the Worker that composes it, by name: in a
  // project with several, a bare provision is refused.
  // A capability with no provision of its own binds only what `pithy provision` creates.
  const remedy =
    options.env === FEATURE_ENVIRONMENT || !isCommandPath(`${capability} provision`)
      ? provisionRemedy(options.env, options.productionEnvironments ?? [])
      : capabilityProvisionRemedy(
          capability,
          workerDirName(input.source),
          options.env,
          options.productionEnvironments ?? [],
        );
  const provision = remedy.say((command) => `Run ${command}.`);
  const baseUrl = host.spec.linkless ? "" : await baseUrlFor(input.source, options.env, input.stanza);
  if (baseUrl === null) {
    return skipped(
      label,
      `${input.source.name} composes ${capability} and has no ${options.env} address, so the links it sends would go nowhere. Declare domains.${options.env} in its pithy.config.ts.`,
    );
  }

  // **Every id the resolver asks for must already be one, and asking is how it declares the need.**
  // It asks for exactly the bindings the capability declares as `requiredBindings` on the app Worker,
  // so a hole is provisioning that has not run for this environment — a skip naming the command, never
  // a Worker deployed against a database or a Secrets Store that does not exist.
  //
  // The three accessors below are the whole readiness check, and it is deliberately *not* a list of
  // things this file knows each capability needs: a tenth host asking for an eleventh id is covered by
  // the accessor it calls.
  const missingIds: { kind: "database"; binding: string }[] = [];
  const missingVars: string[] = [];
  const required = (kind: "database", ids: Record<string, string>, binding: string): string => {
    const id = ids[binding];
    if (id === undefined) {
      missingIds.push({ kind, binding });
      return "";
    }
    return id;
  };
  const requiredVar = (name: string, value: string | undefined): string => {
    if (!isId(value)) {
      missingVars.push(name);
      return "";
    }
    return value as string;
  };

  let config: WorkflowHostTemplate;
  try {
    host.assemble?.();
    const template = await input.readTemplate(options.projectDir, host.spec.entry);
    config = await host.spec.resolve(template, {
      projectDir: options.projectDir,
      project: options.project,
      env: options.env,
      baseUrl,
      databaseId: (binding) => required("database", input.databaseIds, binding),
      storeId: () => requiredVar("SECRETS_STORE_ID", input.storeId),
      accountId: () => requiredVar("CLOUDFLARE_ACCOUNT_ID", input.accountId),
      // The encrypted columns, for the secrets manager alone: derived from every app Worker's schemas, with
      // the database ids this environment's stanzas declare. A feature's manager is stamped with none.
      ...(options.feature || options.env === FEATURE_ENVIRONMENT
        ? {}
        : {
            encryptedColumns: () => projectEncryptedColumns({ projectDir: options.projectDir, env: options.env }),
            ownedVaults: async () => input.ownedVaults,
          }),
      // **The adopter's own composed capability, which is the entire point of reading `apps/`.**
      // `discoverHostWorkers` already loaded each Worker's `pithy.config.ts` to decide the host set, so
      // the configured object is right here — and passing it is what makes `pithy deploy --kit` ship
      // the same config `pithy <capability> provision` does rather than schema defaults.
      capability: host.composed,
      sharers: host.sharers,
      siblings: host.siblings,
      ...(host.owner ? { owner: host.owner } : {}),
      ...(options.environments === undefined ? {} : { environments: options.environments }),
      ...(options.feature ? { feature: options.feature } : {}),
    });
  } catch (error) {
    return { ...label, worker: null, outcome: "failed", reason: failureReason(error) };
  }
  const holder = input.appScripts.get(config.name);
  if (holder !== undefined) {
    // A rename moves only a script name that ends in the directory's, and refuses a live one without --force.
    const renames = config.name.endsWith(`-${holder}`);
    const rename = pithyCommand("worker rename", {
      flags: { "--from": holder, "--to": `${holder}-api`, "--force": true },
    });
    const free = renames
      ? `Rename it with ${rename}, then deploy again. --force renames a Worker that is already deployed: it`
      : `Change env.${options.env}.name in apps/${holder}/wrangler.jsonc, then deploy again. If it is already deployed, it`;
    return {
      ...label,
      worker: config.name,
      outcome: "failed",
      reason: `apps/${holder} deploys as ${config.name}, the name ${capability}'s own Worker takes. ${free} ships as a new script, and ${capability}'s own Worker replaces the old one.`,
    };
  }
  // **A feature's host is named for the feature, or it is not deployed.** A resolver that does not read
  // the feature composes `<project>-feature-<capability>`: one Worker, and one set of Workflows, buckets and keys,
  // that every open branch would deploy over every other's. Checked against every account-wide name the config
  // carries, not a list of resolvers that honor the feature, so a host added to the registry is held to it too.
  if (options.feature) {
    const leaks = featureHostNameLeaks(config, options.feature, input.owned);
    if (leaks.length > 0) {
      return {
        ...label,
        worker: null,
        outcome: "failed",
        reason: `${capability}'s Worker would bind what is not this feature's: ${leaks.join("; ")}. A feature's kit Worker binds only the feature's own.`,
      };
    }
  }
  const shortfall = readinessReason({
    missingIds,
    missingVars,
    capability,
    recordWith: resolveAdd("secrets", { projectDir: options.projectDir, workerDir: input.source.dir }),
    env: options.env,
    provision,
  });
  if (shortfall) return skipped(label, shortfall);

  try {
    const absent = await absentStoreEntries(config, input.secretEntryExists);
    if (absent.length > 0) {
      return skipped(
        label,
        `${capability}'s Worker binds ${absent.join(", ")}, and the Secrets Store has no such ${absent.length === 1 ? "entry" : "entries"} yet. ${provision}`,
      );
    }
    // The peers this composition hands a host that composes nothing — the ledger to payments' reconcile host,
    // auth to testers' — written as the entry it deploys from. Undefined for every other host.
    const entry = hostEntrySource(options.projectDir, host.spec, host.composed, host.siblings);
    const hostOptions: HostDeployOptions = {
      capability,
      pkg: host.spec.package,
      version: await kitPackageVersion(options.projectDir, host.spec.package),
      config,
      dir: dirname(hostTemplatePath(options.projectDir, host.spec.entry)),
      ...(entry === undefined ? {} : { entry }),
      env: options.env,
      readVars: input.readVars,
      writeVar: input.writeVar,
      runDeploy: options.runDeploy,
      // The **selection**, not `input.credentials`. It re-resolves to the same pair and carries the
      // `cloudflare.accountId` pin with it, so a pinned account the credentials contradict is still refused —
      // where a pair that resolved incomplete would arrive here as `null` and read the default credentials file.
      account: options.account,
      force: options.force,
    };
    const prunes = await prunesOf(hostOptions, host);
    if (options.dryRun) {
      // The gate, and nothing after it: the same verdict and the same refusals, no temporary config, no upload.
      const plan = await planHostDeploy(hostOptions);
      return plan.deploy
        ? { planned: { ...label, worker: plan.worker, reason: plan.reason, ...prunes } }
        : { ...label, worker: plan.worker, outcome: "unchanged", reason: plan.reason };
    }
    const { worker, outcome, reason } = await deployHostWorker(hostOptions);
    return { ...label, worker, outcome, reason, ...(outcome === "deployed" ? prunes : {}) };
  } catch (error) {
    return { ...label, worker: config.name, outcome: "failed", reason: failureReason(error) };
  }
}

/**
 * What an upload of this host will delete on its first run, as a row's own key. Nothing once the host is known to be
 * there and deployed in full. An account that does not answer, and a deploy that never finished, leave that unknown,
 * and a deletion nobody can undo is said rather than left out. Asked before the upload, and under `--force` too.
 */
async function prunesOf(options: HostDeployOptions, host: HostWorker): Promise<{ prunes?: string[] }> {
  const notes = host.sharers.flatMap((one) => [...(host.spec.createdNotes?.(one.capability) ?? [])]);
  if (notes.length === 0) return {};
  const { state } = await readDeployedStamp(options.readVars, options.config.name);
  return state === "read" || state === "unstamped" ? {} : { prunes: [...new Set(notes)] };
}

/** Whether this run should fail the command. */
export function kitDeployFailed(report: KitDeployReport): boolean {
  // A run that could not read the project cannot say what it should have shipped, which is worse than
  // a skip: a skip names a capability and the command that answers it.
  if (report.problems.length > 0) return true;
  if (report.workers.some((row) => row.outcome === "failed")) return true;
  // **A run that shipped nothing because nothing was ready is a failure, not a quiet success.** A CI
  // job whose kit half skipped every Worker has deployed no kit Worker at all, and the operator has
  // to learn that from the exit code rather than from reading rows nobody prints on a green build.
  // Under `--dry-run` a Worker it would upload is planned rather than a row, and it counts as shipping.
  if ((report.planned?.length ?? 0) > 0) return false;
  // A Worker the config does not need was never going to ship, whether it was deleted or could not be looked for. Its
  // skip is the one that names a Worker: every other skip stops before there is a name.
  const wanted = report.workers.filter(
    (row) => row.outcome !== "deleted" && !(row.outcome === "skipped" && row.worker !== null),
  );
  return wanted.length > 0 && wanted.every((row) => row.outcome === "skipped");
}

/** The lines under a Worker this run uploads, one per board or family it will prune. */
function pruneLines(prunes: readonly string[] | undefined): string {
  return (prunes ?? []).map((line) => `\n  ${line}.`).join("");
}

/** One kit row's human summary line — brand voice, the reason always beside the outcome. */
export function summarizeKitDeploy(row: KitWorkerDeploy): string {
  const name = row.worker ?? row.capability;
  const line = `${name}: ${row.outcome}. ${row.reason}${pruneLines(row.prunes)}`;
  // Red for the one outcome that fails the command on its own. A skip is a fact about the project,
  // not a fault of this run, and coloring it as one would train an operator to ignore both.
  return row.outcome === "failed" ? red(line) : line;
}

/** One planned kit upload's line, under `--dry-run`: what would happen, and the reason the run would give. */
export function summarizePlannedKitDeploy(planned: PlannedKitUpload): string {
  return `${planned.worker}: would deploy. ${planned.reason}${pruneLines(planned.prunes)}`;
}

/** One planned deletion's line, under `--dry-run`. */
export function summarizePlannedKitDeletion(planned: PlannedKitDeletion): string {
  return `${planned.worker}: would delete. ${planned.reason}`;
}

/**
 * One problem's line. Red, because it fails the command — the same rule the `failed` row follows, and
 * the reason a problem is not a note: the two look alike and only one of them lets a build stay green.
 */
export function summarizeKitProblem(problem: string): string {
  return red(problem);
}
