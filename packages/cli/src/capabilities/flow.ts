// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import type { CapabilityManifest, ConfigOption } from "@pithy-sh/core/src/capability/manifest";
import { type Caller, commandName, settledBy } from "@pithy-sh/core/src/cli/command";
import { messageOf, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import type { CliAuditEmit } from "../audit/cliAudit";
import type { CloudflareAccountSelection } from "../cloudflare/config";
import { type DatabaseRun, migrateProject } from "../migrations/run";
import type { ProposedName } from "../project/bindingEntries";
import { writeCapabilityTestBindings } from "../project/capabilityTestBindings";
import { composeFor } from "../project/composeFor";
import { allCapabilities } from "../project/config";
import { declareOnWorker, installPackage } from "../project/packageManager";
import { readFileOutcome } from "../project/readOptionalFile";
import type { LockfileSync } from "../project/rootConfigImports";
import { addRouteRateLimits } from "../project/routeRateLimits";
import { type WorkerIdentity, workerDirName, workerIdentity } from "../project/workerIdentity";
import { addCapability, type ConfigValue } from "./add";
import { type AddBootstrapOptions, bootstrapAdd } from "./addBootstrap";
import { addAgain, addCallerOf, composedBy, projectAddFacts } from "./addCommand";
import { capabilityPackageName } from "./catalog";
import { type EjectCapabilityOptions, type EjectResult, ejectCapability } from "./eject";
import { addLocalDevDependencies } from "./localDevDependencies";
import { composedManifests, loadManifest } from "./manifests";
import { MCP_CAPABILITY, mcpConfigValues, mcpNotes, mcpPromptOptions } from "./mcpAdd";
import { optionForm } from "./optionForms";
import { prerequisiteClosure } from "./prerequisiteClosure";
import { prerequisiteRefusal, prerequisiteRequired } from "./prerequisites";
import { locateRegistration } from "./reconcile";
import { requiredOptionRefusal, unsettledOptions } from "./requiredOptions";

/**
 * Whether this option's value is one only the adopter can write — a registry of secrets, a set of
 * boards — rather than a scalar a flag or a prompt can carry.
 *
 * The manifest states it as an empty literal so the generated config compiles (see `ConfigOptionValue`),
 * and that is the whole of what the CLI can do for it. Both input paths ask this before touching such an
 * option: `String({})` is `"[object Object]"`, and a prompt that offered it as a default would take a
 * config that merely failed to typecheck and turn it into one that composed a string as a registry.
 */
export function isHandWritten(option: ConfigOption): boolean {
  // An **absent** default is not this. `typeof undefined` is `"undefined"`, so it falls out correctly
  // already, and it must: an option with no default is a question to ask, not a registry to leave empty.
  // The two look alike from a distance and want opposite treatment — this one is skipped by the prompt,
  // that one is the only thing the prompt is for.
  return typeof option.default === "object";
}

/** Coerce a raw string (a `--set` value or a prompt answer) to its option's type. */
export function coerceConfigValue(option: ConfigOption, raw: string, capability: string): ConfigValue {
  const form = optionForm(capability, option.key);
  if (form !== undefined) return form.parse(raw, capability);
  if (isHandWritten(option)) {
    throw new ValidationError({
      message: `${capability} option "${option.key}" is not settable from the command line.`,
      action: `Edit ${option.key} in the worker's pithy.config.ts — ${commandName("add")} scaffolds it empty.`,
      detail: `${option.key} takes an object or an array; --set and the prompt both carry strings.`,
    });
  }
  // Checked ahead of the type branches, because it is the type branch for an option with no default: a
  // closed set is stated as strings, so `choices` is what says this value is a string and which strings.
  // It applies to an option that has a default too — a manifest offering three values does not stop
  // meaning it because it also picked one.
  if (option.choices) {
    // **A choice the CLI must not write, refused here rather than later.** `pithy add` renders JSON into
    // `pithy.config.ts` and cannot render a function, so a choice whose validity depends on a seam is one
    // it can write and the kit will then refuse to load — and every later command begins by loading it.
    const needsCode = option.choicesNeedingCode?.[raw];
    if (needsCode !== undefined) {
      throw new ValidationError({
        message: `${capability} cannot be added with "${option.key}" set to "${raw}".`,
        action: needsCode,
        detail: `${option.key}="${raw}" composes only alongside code ${commandName("add")} cannot write, so writing it would leave a config this project cannot load.`,
      });
    }
    if (option.choices.includes(raw)) return raw;
    throw new ValidationError({
      message: `${capability} option "${option.key}" does not take "${raw}".`,
      action: `Pass one of: ${option.choices.join(", ")}.`,
    });
  }
  if (typeof option.default === "boolean") {
    if (raw === "true") return true;
    if (raw === "false") return false;
    throw new ValidationError({
      message: `${capability} option "${option.key}" is a boolean.`,
      action: "Pass true or false.",
    });
  }
  if (typeof option.default === "number") {
    const value = Number(raw);
    if (!Number.isFinite(value)) {
      throw new ValidationError({
        message: `${capability} option "${option.key}" is a number.`,
        action: `Pass a number, not "${raw}".`,
      });
    }
    return value;
  }
  return raw;
}

/**
 * Parse `--set key=value` flags against a manifest's options, coercing each value
 * to its option's type. An unknown key fails with the valid keys — agents and
 * humans get the same correction.
 */
export function coerceSetFlags(manifest: CapabilityManifest, sets: string[]): Record<string, ConfigValue> {
  const byKey = new Map(manifest.configOptions.map((option) => [option.key, option]));
  const values: Record<string, ConfigValue> = {};
  for (const entry of sets) {
    const eq = entry.indexOf("=");
    if (eq === -1) {
      throw new ValidationError({
        message: `--set expects key=value, got "${entry}".`,
        action: "Pass --set key=value.",
      });
    }
    const key = entry.slice(0, eq);
    const option = byKey.get(key);
    if (!option) {
      const valid = [...byKey.keys()];
      throw new ValidationError({
        message: `${manifest.name} has no config option "${key}".`,
        action: valid.length ? `Valid keys: ${valid.join(", ")}.` : `${manifest.name} takes no options.`,
      });
    }
    values[key] = coerceConfigValue(option, entry.slice(eq + 1), manifest.name);
  }
  return values;
}

/**
 * Collect every `--set key=value` from the raw argv. citty (0.2.2) keeps only the
 * last occurrence of a repeated string flag, so a multi-option non-interactive run
 * would silently drop all but the last `--set` — we read the raw args instead.
 * Handles both `--set k=v` and `--set=k=v`.
 */
export function collectSetFlags(rawArgs: string[]): string[] {
  const sets: string[] = [];
  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    if (arg === "--set") {
      const value = rawArgs[i + 1];
      if (value !== undefined) {
        sets.push(value);
        i++;
      }
    } else if (arg?.startsWith("--set=")) {
      sets.push(arg.slice("--set=".length));
    }
  }
  return sets;
}

/** Fill any option the caller didn't set — interactively, when a human is attached. */
export type ConfigPrompt = (
  manifest: CapabilityManifest,
  provided: Record<string, ConfigValue>,
) => Promise<Record<string, ConfigValue>>;

/** What a prerequisite prompt is asked: the capability wanted, the Worker, and what it lacks — deepest first. */
export interface PrerequisiteQuestion {
  /** The capability the adopter asked for. */
  capability: string;
  /** The Worker it is being wired into. */
  worker: string;
  /** The prerequisites to compose first, in the order they would be composed. */
  missing: string[];
}

/**
 * Ask whether to compose a capability's missing prerequisites too.
 *
 * Supplied **only** when a human is attached, the same rule `targetWorker`'s Worker picker and
 * `askDomains` follow. A run that cannot answer a question is never asked one: it either carries
 * `withPrerequisites` and resolves deterministically, or it is refused naming the exact commands.
 */
export type PrerequisitePrompt = (question: PrerequisiteQuestion) => Promise<boolean>;

/**
 * Install the package with the project's package manager, in the Worker when it is a workspace member and at the
 * root otherwise. Injectable for tests.
 */
export type InstallStep = (input: { projectDir: string; workerDir: string; pkg: string }) => Promise<{
  packageManager: string;
}>;

/**
 * Declare the capability, and the peers it requires, on the Worker whose config imports it, at the range the
 * install wrote. A separate step from the install because the install's own write is the package manager's, and
 * the peers are read from the installed package after it. Injectable for tests.
 */
export type DeclareStep = (input: { projectDir: string; workerDir: string; pkg: string }) => Promise<string[]>;

/** What the migrate step is told: the persistence root, the one Worker just wired, and who owns the data. */
export interface MigrateTarget {
  /** The project root — the owner of the `.wrangler/state` store every Worker's local D1 lives in. */
  projectDir: string;
  /** The target Worker's directory — its `wrangler.jsonc` supplies the D1 bindings. */
  workerDir: string;
  /** The target Worker's name. */
  worker: string;
  /** The project name every database this run touches is claimed for — `add` writes, so it must name itself. */
  project: string;
  /**
   * The Cloudflare account this project belongs to, or `null` when it names none. `add`'s migrate is a
   * `dev` run today, so `null` costs it nothing; it is threaded because the step it feeds
   * (`migrateProject`) can reach a live schema and must never do so under an account nobody named.
   */
  account: CloudflareAccountSelection | null;
}

/** Run the target Worker's dev migrations. Injectable for tests. */
export type MigrateStep = (target: MigrateTarget) => Promise<DatabaseRun[]>;

/** Eject a capability's source into the repo. Injectable for tests. */
export type EjectStep = (options: EjectCapabilityOptions) => Promise<EjectResult>;

/** Finish the add for the values it cannot write: dev secrets, the store id. Returns the notes to print. */
export type BootstrapStep = (options: AddBootstrapOptions) => Promise<string[]>;

const defaultInstall: InstallStep = (input) => installPackage(input);

const defaultDeclare: DeclareStep = ({ projectDir, workerDir, pkg }) => declareOnWorker(projectDir, workerDir, pkg);

/**
 * Migrate the Worker just wired, and only it: its own `pithy.config.ts` names the capabilities and its
 * own `wrangler.jsonc` the D1 bindings, while the local Miniflare store stays under the project root —
 * the one `wrangler dev` uses. The config is re-read here, after wiring, so the migration that just
 * arrived is in the registry.
 */
const defaultMigrate: MigrateStep = async ({ projectDir, workerDir, worker, project, account }) => {
  // `fresh`, and it is the whole point of the sentence above. The wiring was written moments ago, and
  // this process has already imported this config — `pithy add` resolves the target Worker's capabilities
  // before it wires anything. Taking the cache here returned the module from *before* the write, so the
  // registry was built without the capability just added and its migrations were never applied. `add`
  // reported a clean run and `pithy dev` served 500s off tables nothing had created.
  //
  // And composed for `dev`, the environment it migrates.
  const config = await composeFor(LOCAL_ENVIRONMENT, (load) => load(workerDir, { fresh: true }));
  const runs = await migrateProject({
    projectDir,
    env: LOCAL_ENVIRONMENT,
    project,
    account,
    workers: [{ name: worker, dir: workerDir, capabilities: allCapabilities(config) }],
  });
  return runs[0]?.databases ?? [];
};

export interface RunAddOptions {
  /** The project root — where the lockfile lives, and where the package installs when the Worker is no workspace member. */
  projectDir: string;
  /** The target Worker's directory (`apps/<name>`) — its `pithy.config.ts` and `wrangler.jsonc`. */
  workerDir: string;
  /** The target Worker's name, for the result and the audit trail. Defaults to `workerDir`'s basename. */
  worker?: string;
  /**
   * The project name, resolved by the **caller** from the root `pithy.config.ts` (`requireProjectName`)
   * and handed over as a plain string. It is the first segment of every resource name `add` proposes —
   * and, because `add` finishes by running the Worker's dev migrations, the name that database is
   * claimed for. Required for exactly that reason: the proposal can degrade to nothing, a write to a
   * database cannot. A project with no `name` is told to set one before `add` installs anything.
   *
   * `runAdd` deliberately never loads the root config itself. `loadProject` imports it live, and vitest
   * can only transform a TS config that lives under the project root — the add-flow suites scaffold into
   * the OS tmpdir, so an import there fails with an error about the config rather than about the test.
   */
  project: string;
  /**
   * The Cloudflare account this project belongs to, from `projectCloudflareAccount(projectDir)`, or
   * `null` when it names none. Required, because `pithy add secrets` records this account's one
   * `SECRETS_STORE_ID`, and a defaulted account would record another's.
   */
  account: CloudflareAccountSelection | null;
  /** The capability name, e.g. `auth`. */
  capability: string;
  /** Raw `--set key=value` overrides; coerced against the manifest's options. */
  setFlags?: string[];
  /** Interactive fill for un-set options; omitted in non-interactive / `--json` runs. */
  prompt?: ConfigPrompt;
  /** Override the install step (tests inject a stub). */
  install?: InstallStep;
  /** Declare the capability on the target Worker (default: {@link defaultDeclare}). */
  declare?: DeclareStep;
  /** Override the migrate step (tests inject a stub). */
  migrate?: MigrateStep;
  /**
   * Write the capability's local development packages as root devDependencies (default:
   * {@link addLocalDevDependencies}). Answers the notes to print.
   */
  localDevDependencies?: typeof addLocalDevDependencies;
  /**
   * Bring the lockfile in step after a test binding's import was declared at the root (default:
   * `syncLockfile`, the project's `<pm> install` at the root).
   */
  sync?: LockfileSync;
  /** Copy the capability's source into the repo and repoint the wiring at it (`--eject`). */
  eject?: boolean;
  /** With `eject`, overwrite an existing local copy (`--force`). */
  force?: boolean;
  /**
   * This run is a plan (`pithy add --dry-run`, which {@link planAdd} runs in a shadow): a line naming it again
   * carries `--dry-run`, so the command a refusal hands back writes nothing either.
   */
  dryRun?: boolean;
  /**
   * The caller asked for one JSON document (`--json`): a line naming this run again carries it, so the fix an agent
   * runs answers the way its own call did.
   */
  json?: boolean;
  /**
   * The project's `seed.productionEnvironments`, read by the command. A provision a note names for one of them is a
   * person's decision, as `prod` is. Omitted, the project names none beyond `prod` and `production`.
   */
  productionEnvironments?: readonly string[];
  /** Override the eject step (tests inject a stub). */
  ejectStep?: EjectStep;
  /**
   * Override the closing bootstrap (default: {@link bootstrapAdd}). `pithy add --dry-run` plans it here
   * instead of minting, which is why a prerequisite's nested add is handed the same one.
   */
  bootstrap?: BootstrapStep;
  /** Audit emitter. Defaults to recording nothing, so a caller without audit wiring still works. */
  audit?: CliAuditEmit;
  /**
   * Compose the capability's declared prerequisites too, without asking (`--with-prerequisites`).
   *
   * The deterministic answer a non-interactive run needs. Left unset, a run with a human attached is
   * asked ({@link RunAddOptions.askPrerequisites}) and any other run is refused, naming the commands —
   * because composing a capability nobody asked for is not something to do behind an adopter's back, and
   * neither is reporting `Done.` on a project that cannot boot.
   */
  withPrerequisites?: boolean;
  /** Ask a human whether to compose the missing prerequisites. Omitted in non-interactive / `--json` runs. */
  askPrerequisites?: PrerequisitePrompt;
  /**
   * **The run every line naming this one again names** — set by a prerequisite's nested add to its outer
   * run, so a refusal raised while composing `secrets` for `pithy add auth --json` sends the caller back to their
   * own `pithy add auth … --json`, not to an add of `secrets` that drops their flags and composes only it. Absent,
   * it is this run's own context ({@link addRunCaller}).
   */
  caller?: Caller<"add">;
}

export interface AddResult extends WorkerIdentity {
  capability: string;
  package: string;
  packageManager: string;
  /**
   * Whether the Worker's `pithy.config.ts` registered the capability before this run. A run that finds it there
   * wires nothing new: what it writes, if anything, is a binding or a declaration the config has since lost.
   */
  alreadyWired: boolean;
  databases: DatabaseRun[];
  /**
   * The KV namespace titles to create, `<project>-<env>-<binding>`, one per environment that gained the
   * binding. Reported rather than written because a `kv_namespaces` entry has no title field; D1's
   * proposal goes straight into `wrangler.jsonc` as `database_name`. Empty when the capability needs no
   * KV, when no project name was resolved, or on a re-run.
   */
  kvNamespaces: ProposedName[];
  /**
   * What `add` finished, and what it could not — one line each, printed in order.
   *
   * A binding whose entry carries a provisioned value is never written into `wrangler.jsonc`, so the
   * adopter is otherwise told about it by a 500 on their first request. These lines say it at add time:
   * the dev master key `pithy add secrets` just minted, or the provision command a Workflow needs.
   * Empty for a capability every one of whose bindings `add` writes.
   */
  notes: string[];
  /**
   * The prerequisites composed on the way to this one, in the order they were composed — deepest first,
   * so `pithy add auth` on a bare Worker reports `["secrets", "email"]`.
   *
   * Empty when the capability declares none, and empty on a re-run into a Worker that already composes
   * them. Each of them was a full `pithy add` of its own: package installed, config and bindings wired,
   * dev secrets minted, audited as `capability/added` in its own right.
   */
  prerequisites: string[];
  /** Present when `--eject` ran: what was copied and which deps were promoted. */
  eject?: EjectResult;
}

/**
 * The prerequisites this Worker lacks for the capability being added, deepest first, and what it composes.
 *
 * A peer's manifest is read when its package is already on disk — every capability's peers are its own
 * npm dependencies, so installing `@pithy-sh/auth` brings `@pithy-sh/email` and `@pithy-sh/secrets` with
 * it — and treated as a leaf when it is not. Either way the answer is complete enough to act on: each
 * prerequisite is composed by a full `runAdd` of its own, which resolves *its* peers against a tree that
 * now has them.
 *
 * What the Worker composes is its config's registrations of the installed capabilities — the source is read,
 * never imported, because the config this is asked about is routinely one that cannot boot.
 */
async function missingFor(
  projectDir: string,
  workerDir: string,
  manifest: CapabilityManifest,
): Promise<{ missing: string[]; composed: Set<string> }> {
  if (manifest.peerCapabilities.length === 0) return { missing: [], composed: new Set() };
  const { manifests } = await composedManifests(projectDir, workerDir);
  const composed = composedBy(
    workerDir,
    manifests.map((found) => found.name),
  );
  const byName = new Map(manifests.map((found) => [found.name, found]));
  return { missing: prerequisiteClosure({ manifest, composed, manifestFor: (name) => byName.get(name) }), composed };
}

/**
 * **This run of `pithy add`, as its own context** — the one input every line naming it again is built from:
 * the caller's own when a nested add was handed one, else this run's flags, its `--set`, and the options its
 * Worker's config already states for the capability (`keys` are the options to ask about; the kit's facts when the
 * manifest is not read yet). Read before the run writes, so what the config answered is what the caller relied on.
 */
export function addRunCaller(
  options: Pick<
    RunAddOptions,
    | "capability"
    | "projectDir"
    | "workerDir"
    | "setFlags"
    | "withPrerequisites"
    | "eject"
    | "force"
    | "dryRun"
    | "json"
    | "caller"
  >,
  keys: readonly string[] = projectAddFacts(
    options.projectDir,
    options.workerDir,
  )(options.capability)?.requiredOptions.map((option) => option.key) ?? [],
): Caller<"add"> {
  return options.caller ?? addCallerOf(options, statedKeys(options.workerDir, options.capability, keys));
}

/**
 * The keys of `keys` a Worker's `pithy.config.ts` states for `capability` — read synchronously, as `pithy add`'s own
 * check reads them ({@link answeredConfigKeys}). None when the config cannot be read or does not compose it yet.
 */
function statedKeys(workerDir: string, capability: string, keys: readonly string[]): string[] {
  let source: string;
  try {
    source = readFileSync(join(workerDir, "pithy.config.ts"), "utf8");
  } catch {
    return [];
  }
  const location = locateRegistration(source, capability);
  return location === null ? [] : keys.filter((key) => location.statesKey(key));
}

/** What composing a capability's prerequisites produced — merged into the result the adopter reads. */
interface ComposedPrerequisites {
  /** The prerequisite names, in the order composed. */
  names: string[];
  /** Their `notes`, in order, ahead of this capability's own. */
  notes: string[];
  /** Their KV namespace proposals, in order, ahead of this capability's own. */
  kvNamespaces: ProposedName[];
}

/**
 * Compose whatever this capability declares and this Worker lacks — or refuse, naming the commands.
 *
 * **The decision is made once, and then it is carried.** A run that says yes to `auth` is not asked
 * again about `email`'s own `secrets`: the nested add inherits `withPrerequisites` and no prompt. One
 * intent, one question.
 *
 * **Each prerequisite is a real `pithy add`.** Not a config line written by this function — the same
 * install, the same manifest read, the same bindings in every environment stanza, the same dev secrets,
 * the same audit event. A cheaper "just add the import" is how the wiring for a capability composed this
 * way would differ from the wiring for one composed by name, and that difference is a second defect
 * waiting in the same place as the first.
 *
 * Their config options take manifest defaults. The adopter asked for one capability, not for an
 * interview about three; `pithy add email --set …` re-runs against the same registration afterwards.
 */
async function composePrerequisites(
  options: RunAddOptions & { worker: string; manifest: CapabilityManifest; caller: Caller<"add"> },
): Promise<ComposedPrerequisites> {
  const { projectDir, workerDir, worker, manifest } = options;
  const empty: ComposedPrerequisites = { names: [], notes: [], kvNamespaces: [] };

  const { missing, composed: alreadyComposed } = await missingFor(projectDir, workerDir, manifest);
  if (missing.length === 0) return empty;

  // Named by its `apps/` directory, never by its deployed script name: every command in the sentence
  // takes `--worker <dir>`, and a refusal that names `replay-board` sends the adopter to a flag value
  // that does not resolve.
  const refusal = {
    capability: manifest.name,
    worker: workerDirName({ dir: workerDir }),
    missing,
    factsFor: projectAddFacts(projectDir, workerDir),
    composed: alreadyComposed,
    // The caller's own run: a fix that dropped --eject composes from the package what the caller asked to
    // eject, one that dropped a dry run's --dry-run writes what the caller asked only to see, and one that ignored
    // what the Worker's config answers names a choice the config already made.
    caller: options.caller,
  };
  if (options.withPrerequisites !== true) {
    // Nobody to ask is `input/required`; somebody asked who said no is a refusal of its own.
    if (options.askPrerequisites === undefined) throw prerequisiteRequired(refusal);
    if (!(await options.askPrerequisites(refusal))) throw prerequisiteRefusal(refusal);
  }

  const composed: ComposedPrerequisites = { names: [], notes: [], kvNamespaces: [] };
  for (const name of missing) {
    const result = await runAdd({
      projectDir,
      workerDir,
      worker,
      project: options.project,
      account: options.account,
      capability: name,
      withPrerequisites: true,
      // A refusal inside it sends the caller back to their own run, not to this one.
      caller: options.caller,
      // The run's mode, which a note naming this add again carries: its own rerun is a dry run that answers in JSON
      // when the caller's was.
      ...(options.dryRun === undefined ? {} : { dryRun: options.dryRun }),
      ...(options.json === undefined ? {} : { json: options.json }),
      ...(options.install === undefined ? {} : { install: options.install }),
      ...(options.migrate === undefined ? {} : { migrate: options.migrate }),
      ...(options.sync === undefined ? {} : { sync: options.sync }),
      ...(options.audit === undefined ? {} : { audit: options.audit }),
      ...(options.bootstrap === undefined ? {} : { bootstrap: options.bootstrap }),
      ...(options.productionEnvironments === undefined
        ? {}
        : { productionEnvironments: options.productionEnvironments }),
    });
    composed.names.push(...result.prerequisites, result.capability);
    composed.notes.push(...result.notes);
    composed.kvNamespaces.push(...result.kvNamespaces);
  }
  return composed;
}

/**
 * Whether a Worker's `pithy.config.ts` already states a config key for one capability — or might, because
 * its registration spreads or computes keys the text cannot name. Nothing is stated when it does not compose
 * the capability yet.
 *
 * Reads through {@link locateRegistration}'s `statesKey`, the answer `pithy upgrade` uses to decide which
 * keys are missing — so `add` and `upgrade` cannot disagree about it, and a registration that supplies a
 * required option through a spread is not refused for lacking it. A config that cannot be read is treated as
 * stating nothing: the capability is about to be written into it, and a read failure here must not become a
 * refusal about a required option.
 */
async function answeredConfigKeys(workerDir: string, capability: string): Promise<(key: string) => boolean> {
  const outcome = await readFileOutcome(join(workerDir, "pithy.config.ts"));
  const location = outcome.state === "read" ? locateRegistration(outcome.text, capability) : null;
  return (key) => location?.statesKey(key) ?? false;
}

/** The manifest a person is asked about: mcp's without the `database` auth's registration already answers. */
async function promptedManifest(workerDir: string, manifest: CapabilityManifest): Promise<CapabilityManifest> {
  if (manifest.name !== MCP_CAPABILITY) return manifest;
  const outcome = await readFileOutcome(join(workerDir, "pithy.config.ts"));
  if (outcome.state !== "read" || locateRegistration(outcome.text, MCP_CAPABILITY) !== null) return manifest;
  return { ...manifest, configOptions: [...mcpPromptOptions(outcome.text, manifest.configOptions)] };
}

/** mcp's values against the Worker's config as it stands, or the caller's own where mcp is already registered. */
async function mcpValues(
  workerDir: string,
  values: Record<string, ConfigValue>,
  again: string,
): Promise<Record<string, ConfigValue>> {
  const outcome = await readFileOutcome(join(workerDir, "pithy.config.ts"));
  if (outcome.state !== "read" || locateRegistration(outcome.text, MCP_CAPABILITY) !== null) return values;
  return mcpConfigValues({ source: outcome.text, values, again });
}

/**
 * The whole of `pithy add <capability> [--worker <name>]`: install the package, read its real
 * manifest, wire **one Worker's** config + bindings, scaffold its config options, and run that
 * Worker's dev migrations. Handler logic stays in the package (principle 3) — only the thin
 * registration lands in the user's repo. Idempotent: a second run changes nothing.
 *
 * The package is a dependency of the Worker that composes it, installed in that Worker's workspace member
 * (at the root when it is none), and the wiring is per-Worker. Adding the same capability to a second Worker
 * declares it there too and writes only that Worker's config and bindings.
 *
 * Audited on success and on failure as `capability/added` — routine (`info`) severity, since adding a
 * capability is reversible and never touches production data. The whole run is wrapped rather than
 * pinpointing which step failed: install, manifest load, wiring, eject, and migrate are a single
 * logical action from the audit trail's point of view.
 */
export async function runAdd(options: RunAddOptions): Promise<AddResult> {
  const { projectDir, workerDir, capability } = options;
  const worker = options.worker ?? basename(workerDir);
  const install = options.install ?? defaultInstall;
  const declare = options.declare ?? defaultDeclare;
  const migrate = options.migrate ?? defaultMigrate;
  const audit = options.audit ?? (async () => {});

  try {
    // Resolved through the catalog, never interpolated from the name: `controlplane` ships inside
    // `@pithy-sh/core`, so `@pithy-sh/controlplane` is a package that has never existed and the install
    // would fail before the manifest was ever read.
    const pkg = capabilityPackageName(capability);
    const { packageManager } = await install({ projectDir, workerDir, pkg });

    // The Worker composing it is what depends on it. Immediately after the install, because the range
    // to mirror is the one the install just wrote — and before any refusal below, so a run that stops
    // at a missing option still leaves the manifest agreeing with what is on disk.
    await declare({ projectDir, workerDir, pkg });

    const manifest = await loadManifest(capability, projectDir, workerDir);
    // Read before a byte of the wiring is written, so a run that writes it is not mistaken for one that found it.
    const alreadyWired = composedBy(workerDir, [manifest.name]).has(manifest.name);

    // Before a byte of this capability's wiring is written: what it composes against, and whether this
    // Worker has it. Refusing here leaves an installed package and nothing else, never a config half-wired
    // around an absent peer.
    // This run as its context, read before anything is written: the one input every line naming it again
    // is built from, whatever raises it — the prerequisite refusal, a nested add, `add.ts`, the bootstrap's notes.
    const caller = addRunCaller(
      options,
      manifest.configOptions.map((option) => option.key),
    );

    const prerequisites = await composePrerequisites({ ...options, worker, manifest, caller });

    // What the Worker's own config already states for this capability, read once. A key present in the
    // registration is a settled question whatever this run was given.
    const alreadyAnswered = await answeredConfigKeys(workerDir, manifest.name);

    let configValues = coerceSetFlags(manifest, options.setFlags ?? []);
    if (options.prompt && manifest.configOptions.length > 0) {
      configValues = await options.prompt(await promptedManifest(workerDir, manifest), configValues);
    }

    // The seam, and it is after both input paths on purpose: `--set` and a prompt are two ways of
    // settling the same question, and a run with a human attached has already been asked. What is left
    // here is a run that could not be asked and did not say — and the one thing it must not do is pick.
    // An option with no default is a decision the capability declared too expensive to guess at.
    // Minus whatever this Worker's config already answers. `runAdd` is idempotent by contract — CI re-runs
    // it, and a script re-applying a manifest runs it over a project that already composes the capability —
    // and a re-run has no `--set` because the answer is already committed to `pithy.config.ts`. Asking for
    // it again, after `install()` has run, would make the second run fail where the first succeeded.
    const unsettled = unsettledOptions(manifest.configOptions, configValues).filter(
      (option) => !alreadyAnswered(option.key),
    );
    if (unsettled.length > 0) throw requiredOptionRefusal({ capability: manifest.name, missing: unsettled });

    // This run, as a line names it to run again: every option it settled, by `--set` or by a prompt, so the rerun is
    // asked nothing this run was not. A refusal stops the caller's run, so it names the caller's — a nested
    // add's caller is the outer run, whose options are not this capability's. A note names this capability's own add,
    // a nested one included: its notes — the store id to record, the master key to mint — are righted only by a run
    // that reaches this bootstrap, and the caller's rerun finds this capability composed and never adds it again.
    const settled = Object.fromEntries(
      Object.entries(configValues).map(([key, value]) => [
        key,
        optionForm(manifest.name, key)?.spell(value) ?? String(value),
      ]),
    );
    const own =
      options.caller === undefined
        ? caller
        : addRunCaller(
            { ...options, caller: undefined, withPrerequisites: undefined },
            manifest.configOptions.map((option) => option.key),
          );
    const where = { workerDir, projectDir };
    const ownAgain = addAgain(settledBy(own, settled), where);
    const again = options.caller === undefined ? ownAgain : addAgain(caller, where);
    if (manifest.name === MCP_CAPABILITY) configValues = await mcpValues(workerDir, configValues, again);
    const { kvNamespaces, notes: wired } = await addCapability({
      workerDir,
      manifest,
      configValues,
      project: options.project,
      again,
    });
    // The capability as the Worker's config now builds it, for an optional binding that config may require.
    const tested = await writeCapabilityTestBindings({
      projectDir,
      workerDir,
      manifest,
      ...(options.sync ? { sync: options.sync } : {}),
      composed: async () =>
        allCapabilities(await composeFor(LOCAL_ENVIRONMENT, (load) => load(workerDir, { fresh: true }))).find(
          (capability) => capability.name === manifest.name,
        ),
    });
    // A capability's local development tools, as root devDependencies: lakehouse's DuckDB, which `pithy dev` runs.
    const localTools = await (options.localDevDependencies ?? addLocalDevDependencies)({
      projectDir,
      capability: manifest.name,
      ...(options.sync ? { sync: options.sync } : {}),
    });
    // The routes the Worker now composes may declare rate limits, the new capability's among them.
    const limited = await addRouteRateLimits({
      projectDir,
      workerDir,
      project: options.project,
      config: () => composeFor(LOCAL_ENVIRONMENT, (load) => load(workerDir, { fresh: true })),
    });

    // Eject before migrating: eject repoints the config import to the local copy and promotes the
    // capability's deps, so the migrate step loads the ejected config with everything it imports present.
    let eject: EjectResult | undefined;
    if (options.eject) {
      const runEject = options.ejectStep ?? ejectCapability;
      eject = await runEject({
        projectDir,
        workerDir,
        capability: manifest.name,
        package: manifest.package,
        force: options.force,
      });
    }

    const databases = await migrate({
      projectDir,
      workerDir,
      worker,
      project: options.project,
      account: options.account,
    });

    // Last, after every step that can fail: a dev key is minted only into a project the add finished
    // on. It is absent-only anyway, so an earlier failure costs a re-run rather than a stranded value.
    const bootstrapped = await (options.bootstrap ?? bootstrapAdd)({
      projectDir,
      manifest,
      account: options.account,
      worker: workerDirName({ dir: workerDir }),
      again: ownAgain,
      productionEnvironments: options.productionEnvironments ?? [],
    });

    await audit({
      action: "capability/added",
      outcome: "success",
      severity: "info",
      resourceType: "capability",
      resourceId: manifest.name,
      metadata: { targetWorker: worker, package: manifest.package, packageManager, ejected: Boolean(eject) },
    });

    return {
      capability: manifest.name,
      // Both names, and the audit trail above keeps using the deployed one deliberately: an audit event
      // records what was acted on in the account, where `dash-board` is the identifier that means
      // something. The result is read by a human or a script holding the checkout, where the directory
      // is. See `workerIdentity` for why the two are not interchangeable.
      ...workerIdentity({ name: worker, dir: workerDir }),
      package: manifest.package,
      packageManager,
      alreadyWired,
      // One run, not four. The closing migrate re-reads the config and migrates everything this Worker
      // now composes, prerequisites included, so merging each nested run's databases would report the
      // same migrations several times over.
      databases,
      // Merged, and theirs first, because the order is the order things happened. A prerequisite's notes
      // are the ones an adopter most needs to see and least expects to be given — the dev master key
      // `add secrets` mints is a line printed once, and swallowing it costs them the key.
      kvNamespaces: [...prerequisites.kvNamespaces, ...kvNamespaces],
      // The wiring's notes ahead of the bootstrap's, in the order the steps ran. A scaffolded seam is the
      // one line here that says the Worker will not boot, and it is not a line to bury.
      notes: [
        ...prerequisites.notes,
        ...wired,
        ...tested,
        ...localTools,
        ...limited,
        ...bootstrapped,
        ...(manifest.name === MCP_CAPABILITY ? mcpNotes() : []),
      ],
      prerequisites: prerequisites.names,
      eject,
    };
  } catch (error) {
    await audit({
      action: "capability/added",
      outcome: "failure",
      severity: "info",
      resourceType: "capability",
      resourceId: capability,
      metadata: { targetWorker: worker, error: messageOf(error) },
    });
    throw error;
  }
}
