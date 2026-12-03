// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { BindingSpec } from "@pithy-sh/core/src/capability/bindings";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { appliedTestBindings } from "@pithy-sh/core/src/capability/testBinding";
import { ConflictError, InternalError } from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { PRESENCE_ROOM_CLASS, PRESENCE_ROOM_MODULE } from "@pithy-sh/core/src/presence/declaration";
import type { CliAuditEmit } from "../audit/cliAudit";
import type { CloudflareAccountSelection } from "../cloudflare/config";
import { clearLocalLakehouse } from "../lakehouse/local";
import { type DatabaseRun, dropCapabilityTables } from "../migrations/run";
import { appendDeletedClassMigration, type WranglerStanza } from "../project/bindingEntries";
import { installedPackageBase, uninstallDirFor } from "../project/installedPackage";
import { type InstallRunner, syncLockfile, uninstallPackage } from "../project/packageManager";
import { readOptionalFile } from "../project/readOptionalFile";
import type { LockfileSync } from "../project/rootConfigImports";
import { removeScaffoldPath } from "../project/scaffold";
import { discoverWorkers } from "../project/workers";
import { removeTestBindings, WORKERS_TEST_CONFIG } from "../project/workersTestConfig";
import { removeEnvBindings } from "../project/workersTestEnv";
import { readWranglerConfig, workerEntryPath, writeWranglerConfig } from "../project/wrangler";
import { CAPABILITY_SCOPE, capabilityPackageName, isSharedCapabilityPackage } from "./catalog";
import { exportsName, findNamedImport, isCapabilityImport, withoutBinding } from "./configImports";
import { EJECT_DIR, ejectImportPath, ejectSpecifierFromDir, isEjected } from "./eject";
import { durableObjectExports, withoutDurableObjectExports } from "./entryExports";
import { composedManifests } from "./manifests";
import { type DeletedOwnHost, deleteOwnHosts, type OwnHostDeletion, ownHostNames } from "./ownHostRemoval";
import { locateRegistration } from "./reconcile";

/** The subset of a manifest/capability the binding helpers read — both shapes carry it. */
type HasBindings = { requiredBindings: readonly BindingSpec[] };

/** Escape a capability name for use inside a `RegExp` (names are simple, but be safe). */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Remove a capability's import and registration from a Worker's `pithy.config.ts` — the inverse of `add`'s
 * managed-region wiring. Drops the capability's binding (imported from the package
 * `@pithy-sh/<cap>/src/index` **or** the ejected `./capabilities/<cap>`), then the `<cap>(),`
 * registration — a one-liner, or the whole block form (`<cap>({ … }),`) when the capability carries
 * config options. Idempotent: a config that never had the capability is returned unchanged. Matches
 * only the exact factory call, never a shared-prefix name (`authpro` is left alone when removing
 * `auth`).
 *
 * A block registration whose closing `}),` line can't be found (a hand-edited or reformatted config)
 * **throws** rather than deleting to end-of-file — the function never returns a truncated config, so a
 * malformed input leaves `pithy.config.ts` untouched.
 */
export function unwireConfig(source: string, name: string, pkg: string): string {
  const lines = source.split("\n");

  const registered = new RegExp(`^${escapeRegExp(name)}\\(`);
  const startIndex = lines.findIndex((line) => registered.test(line.trimStart()));
  if (startIndex !== -1) {
    let endIndex = startIndex;
    // A block form opens with `<cap>({` and closes on a `}),` line; a one-liner is `<cap>(),`.
    if (lines[startIndex]?.trimEnd().endsWith("({")) {
      while (endIndex < lines.length && lines[endIndex]?.trim() !== "}),") endIndex += 1;
      if (endIndex >= lines.length) {
        throw new InternalError({
          message: `Couldn't find the end of the ${name}() registration in pithy.config.ts.`,
          action: `Remove the ${name} import and registration by hand.`,
        });
      }
    }
    lines.splice(startIndex, endIndex - startIndex + 1);
  }

  // The import is found by binding and taken out only if it comes from the capability itself — the
  // same rule `add` writes by. Matching two exact lines instead left a hand-edited deep import
  // standing while `removeCapability` uninstalled the package under it, which is a config that cannot
  // load: the failure this command exists to undo. An import of the same name from the adopter's own
  // module is not ours and stays.
  // Every one of them, not the first: a config wrecked by the old `add` — a hand-corrected specifier
  // and the broken one put back beside it — carries two, and leaving one is still unloadable once the
  // package goes.
  // Only the capability's own binding goes with it. `import { auth, hashPassword } from …` is one
  // statement holding two answers, and deleting it took the adopter's other name with it.
  const ejectPath = ejectImportPath(name);
  let rest = lines.join("\n");
  for (;;) {
    const found = findNamedImport(rest, name);
    if (!found || !isCapabilityImport(found.specifier, pkg, ejectPath)) return rest;
    const next = withoutBinding(rest, found);
    if (next === rest) return rest; // nothing was taken out; never spin on it
    rest = next;
  }
}

/**
 * The bindings that are safe to remove when this capability goes: the ones no other installed
 * capability still requires. A shared binding (e.g. the app `DB` used by auth, email, and audit) stays
 * — removing it would break the capabilities that remain. The mirror of `add` not duplicating a
 * shared binding.
 */
export function removableBindings(target: HasBindings, others: readonly HasBindings[]): BindingSpec[] {
  const kept = new Set(others.flatMap((other) => other.requiredBindings.map((b) => `${b.type}:${b.name}`)));
  return target.requiredBindings.filter((binding) => !kept.has(`${binding.type}:${binding.name}`));
}

/** One binding entry as wrangler writes it — only `binding` identifies it for removal. */
interface BindingEntry {
  binding: string;
}

/**
 * A wrangler stanza's binding arrays — the keys `remove` touches.
 *
 * Wider than `add`'s writer by two: `vectorize` and `workflows` are written by the capability's own
 * provisioner rather than by `add` (they carry required fields only provisioning knows —
 * `capabilities/add.ts` and `project/appBindings.ts` explain why), and removing a capability has to take
 * them out whoever wrote them. Remove is the inverse of *the project's wiring*, not of one command.
 */
interface WranglerBindings {
  d1_databases?: BindingEntry[];
  kv_namespaces?: BindingEntry[];
  r2_buckets?: BindingEntry[];
  vectorize?: BindingEntry[];
  ai?: BindingEntry;
  workflows?: BindingEntry[];
  durable_objects?: { bindings: { name: string; class_name: string }[] };
  migrations?: { tag: string; new_sqlite_classes?: string[]; deleted_classes?: string[] }[];
  env?: Record<string, WranglerBindings | undefined>;
}

/**
 * Drop every matching entry from an array **in place**. comment-json keeps an array's comments as
 * symbol-keyed properties on the array object itself, so a `filter()` — a fresh, plain array —
 * silently deletes them, and `pithy remove` would strip the adopter's notes along with the binding.
 * Splice back-to-front so the surviving indices (and their comments) never shift under the loop.
 * `feature/wranglerEnv.ts` documents the same rule for the id writer.
 */
function spliceWhere<Entry>(entries: Entry[], matches: (entry: Entry) => boolean): void {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry !== undefined && matches(entry)) entries.splice(index, 1);
  }
}

/** Drop a set of bindings from one stanza in place (the per-environment keys). */
function stripBindings(stanza: WranglerBindings, bindings: BindingSpec[]): void {
  const named = (type: BindingSpec["type"]): Set<string> =>
    new Set(bindings.filter((binding) => binding.type === type).map((binding) => binding.name));

  const d1 = named("d1");
  const kv = named("kv");
  const r2 = named("r2");
  const vectorize = named("vectorize");
  const workflows = named("workflow");
  const ai = named("ai");
  const durableObjects = named("durable_object");

  if (stanza.d1_databases) spliceWhere(stanza.d1_databases, (entry) => d1.has(entry.binding));
  if (stanza.kv_namespaces) spliceWhere(stanza.kv_namespaces, (entry) => kv.has(entry.binding));
  if (stanza.r2_buckets) spliceWhere(stanza.r2_buckets, (entry) => r2.has(entry.binding));
  if (stanza.vectorize) spliceWhere(stanza.vectorize, (entry) => vectorize.has(entry.binding));
  if (stanza.workflows) spliceWhere(stanza.workflows, (entry) => workflows.has(entry.binding));
  // `ai` is a single object, not an array — the mirror of add's `??=` is dropping the key outright.
  if (stanza.ai && ai.has(stanza.ai.binding)) stanza.ai = undefined;
  if (stanza.durable_objects?.bindings) {
    spliceWhere(stanza.durable_objects.bindings, (entry) => durableObjects.has(entry.name));
  }
}

/**
 * Strip removed Durable Object classes from the **top-level** `migrations` tags — the mirror of
 * `appendDurableObjectMigrations`, including the DO binding and its migration tag (the acceptance
 * criterion that remove is the clean inverse). A tag left with no classes is dropped, and an empty
 * `migrations` array is removed entirely, so a project with no DOs looks exactly as it did before add.
 */
function stripDurableObjectMigrations(config: WranglerBindings, bindings: BindingSpec[]): void {
  const classes = new Set(
    bindings.filter((b) => b.type === "durable_object" && b.className).map((b) => b.className as string),
  );
  // Core's presence room is retired, never spliced: it stores nothing, so a `deleted_classes` step
  // costs no data, and a Worker that deployed with it holds its creation tag and has instances that depend
  // on it, so splicing the tag out would make the next deploy fail.
  if (classes.delete(PRESENCE_ROOM_CLASS)) appendDeletedClassMigration(config as WranglerStanza, [PRESENCE_ROOM_CLASS]);
  if (classes.size === 0 || !config.migrations) return;

  for (const migration of config.migrations) {
    if (migration.new_sqlite_classes) spliceWhere(migration.new_sqlite_classes, (className) => classes.has(className));
  }
  spliceWhere(config.migrations, (migration) => (migration.new_sqlite_classes?.length ?? 0) === 0);
  if (config.migrations.length === 0) config.migrations = undefined;
}

/** Rewrite one Worker's `pithy.config.ts` with the capability's import + registration removed. */
export async function removeFromConfig(workerDir: string, name: string, pkg: string): Promise<void> {
  const path = join(workerDir, "pithy.config.ts");
  const source = await readFile(path, "utf8");
  await writeFile(path, unwireConfig(source, name, pkg));
}

/**
 * Remove the capability's bindings from every environment of one Worker's `wrangler.jsonc`,
 * comment-preserving — keeping any binding another capability wired into **that Worker** still needs
 * ({@link removableBindings}). Returns the binding names actually removed. A sibling Worker that wires
 * the same capability keeps its own bindings; each Worker's wrangler.jsonc is independent.
 */
export async function removeFromWrangler(
  workerDir: string,
  target: HasBindings,
  others: readonly HasBindings[],
): Promise<string[]> {
  const bindings = removableBindings(target, others);
  if (bindings.length === 0) return [];

  const config = (await readWranglerConfig(workerDir)) as WranglerBindings;
  stripBindings(config, bindings);
  for (const stanza of Object.values(config.env ?? {})) {
    if (stanza) stripBindings(stanza, bindings);
  }
  // DO class migrations are top-level only — strip them once, not per env.
  stripDurableObjectMigrations(config, bindings);
  await writeWranglerConfig(workerDir, config);
  return bindings.map((binding) => binding.name);
}

/**
 * Take the capability's Durable Object exports out of the Worker's entry — the inverse of the half of a
 * DO binding that lives in the adopter's code.
 *
 * Necessary rather than tidy: the export names a module this command is about to delete — the package it
 * uninstalls, or the `capabilities/<cap>` fork it removes whole — so leaving it behind is a Worker that no
 * longer builds, the same failure a left-behind import is, one file over. Returns the classes taken out.
 *
 * **Both spellings, by the rule the config's import already uses.** `pithy add` writes the export against
 * the package and `pithy add --eject` repoints it into the fork, so the specifier that is ours to remove
 * is either — which is exactly what {@link isCapabilityImport} answers, and why the capability's name is a
 * parameter here. Anything else pointing at the same class is the adopter's own line and stays.
 *
 * A class another capability wired into **this** Worker still binds stays too, by
 * {@link removableBindings}.
 */
export async function removeFromEntry(
  workerDir: string,
  capability: string,
  target: HasBindings,
  others: readonly HasBindings[],
): Promise<string[]> {
  const exports = durableObjectExports(removableBindings(target, others));
  if (exports.length === 0) return [];

  // Nothing to unwire is not a failure here, unlike in `add`: a removal runs against whatever state the
  // project is in, and stopping because the entry has already gone would strand the capability
  // half-removed. An entry that is *there* and will not open is still a refusal — `readOptionalFile`
  // draws that line, and this does not draw its own.
  const path = await workerEntryPath(workerDir);
  if (path === null) return [];
  const source = await readOptionalFile(path);
  if (source === null) return [];

  // The fork as **the entry** reaches it — `../capabilities/<cap>` from the `src/` an entry usually sits
  // in, where `pithy.config.ts` says `./capabilities/<cap>`. `--eject` writes each file its own spelling,
  // so a predicate built from the Worker's directory would read the ejected line as somebody else's and
  // leave a re-export of a directory this command is about to delete.
  // Core's presence room is the one class a capability binds without shipping: its export points at
  // core, and it is this capability's to take out when no other capability left in the Worker declares rooms
  // — which `removableBindings` has already decided.
  const written = withoutDurableObjectExports(
    source,
    exports,
    (specifier) =>
      specifier === PRESENCE_ROOM_MODULE ||
      isCapabilityImport(
        specifier,
        capabilityPackageName(capability),
        ejectSpecifierFromDir(workerDir, dirname(path), capability),
      ),
  );
  if (written === source) return [];
  await writeFile(path, written);
  return exports.filter((entry) => !exportsName(written, entry.className)).map((entry) => entry.className);
}

/**
 * Whether a Worker's `pithy.config.ts` still imports the capability's package. Matches the module
 * specifier itself, not only the import line `add` writes, so a hand-added deep import
 * (`@pithy-sh/auth/src/routes`) counts too — uninstalling the package would break that Worker just the
 * same. Ejected wiring (`./capabilities/<cap>`) never matches: that Worker owns its copy and needs no
 * package.
 */
export function importsPackage(source: string, pkg: string): boolean {
  return new RegExp(`["']${escapeRegExp(pkg)}(["']|/)`).test(source);
}

/**
 * The sibling Workers that still import `pkg`. A capability package declared at the project root is reached by
 * every Worker, so it is only uninstalled when no other Worker composes it — otherwise that Worker's
 * `pithy.config.ts` could stop loading and every command that reads it fail project-wide. The target Worker is
 * excluded: it is the one being unwired.
 *
 * Configs are read as text, never imported: this runs mid-removal, and executing a config to answer
 * "is the package still needed?" would be both slower and fragile.
 */
async function workersUsingPackage(projectDir: string, workerDir: string, pkg: string): Promise<string[]> {
  return siblingWorkersWhere(projectDir, workerDir, (source) => importsPackage(source, pkg));
}

/** The sibling Workers whose `pithy.config.ts` registers `capability` — a `<capability>(` call, not an import. */
async function workersRegistering(projectDir: string, workerDir: string, capability: string): Promise<string[]> {
  return siblingWorkersWhere(projectDir, workerDir, (source) => locateRegistration(source, capability) !== null);
}

/** The Workers other than `workerDir` whose config text satisfies `test`, read as text and never imported. */
async function siblingWorkersWhere(
  projectDir: string,
  workerDir: string,
  test: (source: string) => boolean,
): Promise<string[]> {
  return (await siblingConfigs(projectDir, workerDir)).filter(({ source }) => test(source)).map(({ name }) => name);
}

/** Every Worker other than `workerDir`, with its `pithy.config.ts` as text: empty when it cannot be read. */
async function siblingConfigs(projectDir: string, workerDir: string): Promise<{ name: string; source: string }[]> {
  const workers = await discoverWorkers(projectDir).catch(() => []);
  const configs: { name: string; source: string }[] = [];
  for (const worker of workers) {
    if (resolve(worker.dir) === resolve(workerDir)) continue;
    configs.push({
      name: worker.name,
      source: await readFile(join(worker.dir, "pithy.config.ts"), "utf8").catch(() => ""),
    });
  }
  return configs;
}

/**
 * Take `capability`'s test bindings out of the project's Workers test config and this Worker's `Cloudflare.Env`
 * declaration: the ones that applied to `composed`, the capability as this Worker built it. The declaration keeps a
 * binding another capability this Worker keeps applies. The Workers test config is shared by every Worker, so a binding stays while another
 * composition declares it: a capability this Worker keeps (`others`), by the test bindings that apply to it, or
 * one a sibling Worker registers, by every test binding it declares, since a sibling's config is read as text and
 * cannot say which optional ones it requires. A sibling registering `capability` itself keeps all of them. The
 * declarations are read from the installed manifests.
 */
async function removeOwnTestBindings(
  projectDir: string,
  workerDir: string,
  capability: string,
  others: readonly Capability[],
  composed: Capability | undefined,
  sync: LockfileSync,
): Promise<string[]> {
  const { manifests } = await composedManifests(projectDir, workerDir);
  const target = manifests.find((manifest) => manifest.name === capability);
  if (target === undefined) return [];
  const applied = appliedTestBindings(target, composed);
  const keptHere = new Set(
    others.flatMap((other) => {
      const manifest = manifests.find((candidate) => candidate.name === other.name);
      return manifest === undefined ? [] : appliedTestBindings(manifest, other).map((binding) => binding.name);
    }),
  );
  await removeEnvBindings(
    workerDir,
    applied.filter((binding) => !keptHere.has(binding.name)),
  );
  const siblings = await siblingConfigs(projectDir, workerDir);
  const registeredBySibling = (name: string) =>
    siblings.some(({ source }) => locateRegistration(source, name) !== null);
  if (registeredBySibling(capability)) return [];
  const kept = new Set([
    ...keptHere,
    ...manifests
      .filter(({ name }) => name !== capability && registeredBySibling(name))
      .flatMap((manifest) => manifest.testBindings.map((binding) => binding.name)),
  ]);
  return removeTestBindings(
    projectDir,
    applied.filter((binding) => !kept.has(binding.name)),
    sync,
  );
}

/** Whether the capability's tables outlive it — true unless a `--drop` reversed every migration. */
function tablesRemain(target: Capability | undefined, dropped: DatabaseRun[] | undefined): boolean {
  const declaresMigrations = Object.values(target?.databases ?? {}).some(
    (spec) => spec?.migrations && Object.keys(spec.migrations).length > 0,
  );
  if (!declaresMigrations) return false;
  return !dropped || dropped.every((run) => run.results.length === 0) ? declaresMigrations : false;
}

/**
 * Empty what a capability keeps locally outside D1, after a `dev` drop of its tables. Lakehouse keeps its local
 * tables in `v3/basin/`, beside the local D1, so its `dev` drop empties them too; no other capability keeps any.
 */
export async function dropLocalData(
  capability: Capability,
  env: string,
  projectDir: string,
  clear: (projectDir: string) => Promise<unknown> = clearLocalLakehouse,
): Promise<void> {
  if (capability.name === "lakehouse" && env === LOCAL_ENVIRONMENT) await clear(projectDir);
}

/** Injectable side effects, so the orchestration is testable without a real drop/uninstall/delete. */
export interface RemoveSteps {
  /** Every capability wired into the target Worker (default: its loaded `pithy.config.ts`). */
  loadCapabilities: () => Promise<Capability[]>;
  /** Drop the removed capability's tables for an env (default: {@link dropCapabilityTables}). */
  dropTables: (capability: Capability, env: string) => Promise<DatabaseRun[]>;
  /**
   * Uninstall the package (default: {@link uninstallPackage}). `uninstalled` is false when the step
   * declined — a linked checkout provides the package, nothing declared it, and npm would prune the
   * whole scope if asked to remove it.
   */
  uninstall: (pkg: string) => Promise<{ packageManager: string; uninstalled: boolean }>;
  /**
   * Delete an ejected capability's local source tree — `apps/<worker>/capabilities/<cap>`, four segments
   * composed out of names (default: `removeScaffoldPath`, which refuses a symlink at any component and a
   * path resolving outside the project, then does the `rm` itself). A step handed in here is held to the
   * same gate: a plain recursive delete follows a link at `apps` outside the project.
   */
  deleteSource: (dir: string) => Promise<void>;
  /** Whether `@pithy-sh/<cap>` is installed where the Worker resolves it (default: {@link installedPackageBase}). */
  packageInstalled: (pkg: string) => Promise<boolean>;
  /**
   * Whether the uninstall runs at the project root (default: {@link uninstallDirFor} answers the root): the root is
   * where the package is declared, or the Worker is no workspace member. Only a root declaration is shared with
   * sibling Workers; removing a member's own declaration leaves every sibling's standing.
   */
  uninstallsAtRoot: (pkg: string) => Promise<boolean>;
  /**
   * The **other** Workers that still import the package, by name — the guard on uninstalling a root
   * declaration, and on `--drop` (default: a scan of `apps/*`). Empty means the package is free to go.
   */
  workersUsingPackage: (pkg: string) => Promise<string[]>;
  /**
   * The **other** Workers whose config registers the capability itself (default: a scan of `apps/*`). The
   * `--drop` guard for a capability that shares its package with others, where importing the package does
   * not mean wiring this capability.
   */
  workersRegistering: (capability: string) => Promise<string[]>;
  /**
   * Delete the target Worker's own host for the capability, and that host's Workflows, in every deployed
   * environment (default: {@link deleteOwnHosts}). Resolves empty, reaching no account, when the Worker owns
   * nothing the capability's host binds.
   */
  deleteOwnHosts: (capability: Capability) => Promise<DeletedOwnHost[]>;
  /**
   * Take the capability's test bindings out of the project-root Workers test config, keeping each one another
   * composition still declares; `others` is what the target Worker keeps and `composed` the capability as it built
   * it (default: the installed manifests and a scan of `apps/*`). A root `devDependency` only those bindings
   * imported goes with them. Resolves the names taken out.
   */
  removeTestBindings: (
    capability: string,
    others: readonly Capability[],
    composed: Capability | undefined,
  ) => Promise<string[]>;
  /** Whether the project-root Workers test config imports `pkg` (default: a read of that file as text). */
  testConfigImports: (pkg: string) => Promise<boolean>;
}

/** The account half of {@link OwnHostDeletion}: resolved only when the Worker has a host of its own to delete. */
export type OwnHostAccess = Pick<OwnHostDeletion, "account" | "workers" | "workflows" | "audit">;

/** What {@link defaultRemoveSteps} needs: the two directories a removal spans, and the wired set. */
export interface DefaultRemoveStepsOptions {
  /** The project root — where the lockfile lives, and the bound of every `node_modules` lookup. */
  projectDir: string;
  /** The target Worker's directory — its `wrangler.jsonc` names the D1 a `--drop` reverses. */
  workerDir: string;
  /** Every capability wired into the target Worker. */
  loadCapabilities: () => Promise<Capability[]>;
  /**
   * Empty the local lakehouse, which a `dev` `--drop` of lakehouse does with its local data (default:
   * {@link clearLocalLakehouse}).
   */
  clearLakehouse?: (projectDir: string) => Promise<unknown>;
  /**
   * The spawner the uninstall, and the root install after a root `devDependency` is taken out, run (tests inject a
   * stub); defaults to the real package manager.
   */
  run?: InstallRunner;
  /**
   * The project name, resolved by the caller from the root `pithy.config.ts` (`requireProjectName`,
   * never `resolveProjectName`) and handed over as a plain string. A `--drop` reverses migrations and
   * drops tables, so it is checked against the database's recorded owner first: without it, `pithy
   * remove --drop` reversed another project's migrations on a shared D1 and exited 0.
   */
  project: string;
  /**
   * The Cloudflare account this project belongs to, from `projectCloudflareAccount(projectDir)`, or
   * `null` when it names none. Required: `--drop --env staging` reverses migrations against a
   * live database, and `dropCapabilityTables`'s account was optional and omitted here, so it reversed
   * them in whichever account `<config>/cloudflare.json` happened to hold credentials for.
   */
  account: CloudflareAccountSelection | null;
  /**
   * `--destroy-retained <n>`: the exact rows in retained tables a `--drop` agrees to destroy. Dropping the
   * secrets or email capability's tables refuses while they hold rows, unless this equals them. The
   * typed `drop <cap> from <env>` phrase agrees to the drop; it does not agree to losing the vault.
   */
  destroyRetained?: number;
  /**
   * Where the target Worker's own hosts are deleted from. Absent, {@link RemoveSteps.deleteOwnHosts} deletes nothing:
   * a caller with no account to reach, such as a test of the unwiring alone.
   */
  ownHosts?: {
    /** The bindings the target Worker lists in `ownBindings`. They decide whether it has a host of its own. */
    ownBindings: readonly string[];
    /** Every deployed environment the project declares — where the Worker's own host may be deployed. */
    environments: OwnHostDeletion["environments"];
    /** The account the hosts are deleted from. Called only when there is one to delete. */
    access: () => Promise<OwnHostAccess>;
  };
}

/**
 * Real side effects for a live `pithy remove`. **Wiring is per-Worker** (the tables dropped are the target
 * Worker's D1, resolved from its own `wrangler.jsonc`), and the uninstall runs where the package is declared:
 * the Worker's own member first, then the root. Only a root declaration is shared with
 * siblings, so only a root uninstall is gated on {@link RemoveSteps.workersUsingPackage}.
 */
export function defaultRemoveSteps(options: DefaultRemoveStepsOptions): RemoveSteps {
  const { projectDir, workerDir } = options;
  return {
    loadCapabilities: options.loadCapabilities,
    // The composition from the same loader the orchestration reads, never from the call site: the retained
    // count is taken over everything the Worker wires, and a caller handing over the capability alone would
    // count what it declares — nothing, beside a vault.
    dropTables: async (capability, env) => {
      const runs = await dropCapabilityTables({
        capability,
        composition: await options.loadCapabilities(),
        workerDir,
        persistRoot: projectDir,
        env,
        project: options.project,
        account: options.account,
        ...(options.destroyRetained !== undefined ? { destroyRetained: options.destroyRetained } : {}),
      });
      await dropLocalData(capability, env, projectDir, options.clearLakehouse);
      return runs;
    },
    uninstall: (pkg) =>
      uninstallPackage({ projectDir, workerDir, pkg, ...(options.run !== undefined ? { run: options.run } : {}) }),
    // Gated. This is `apps/<worker>/capabilities/<cap>` — four segments Pithy composed out of
    // names — handed to a recursive delete. A symlink at any of them carried the delete onto whatever
    // the link pointed at, outside the project, with nothing to recover afterwards. `removeScaffoldPath`
    // refuses a link at every component and refuses a path that resolves outside `projectDir`, then does
    // the `rm` itself, so the gate cannot be skipped by editing this line.
    deleteSource: (dir) => removeScaffoldPath(projectDir, dir),
    packageInstalled: async (pkg) => (await installedPackageBase(projectDir, workerDir, pkg)) !== null,
    uninstallsAtRoot: async (pkg) => (await uninstallDirFor(projectDir, workerDir, pkg)) === projectDir,
    workersUsingPackage: (pkg) => workersUsingPackage(projectDir, workerDir, pkg),
    workersRegistering: (capability) => workersRegistering(projectDir, workerDir, capability),
    removeTestBindings: (capability, others, composed) =>
      removeOwnTestBindings(projectDir, workerDir, capability, others, composed, (root) =>
        syncLockfile(root, options.run),
      ),
    testConfigImports: async (pkg) =>
      importsPackage((await readOptionalFile(join(projectDir, WORKERS_TEST_CONFIG))) ?? "", pkg),
    deleteOwnHosts: async (capability) => {
      const hosts = options.ownHosts;
      if (hosts === undefined) return [];
      const worker = { dir: workerDir, ownBindings: hosts.ownBindings };
      const owned = hosts.environments.some((env) => ownHostNames(options.project, env, capability, worker));
      if (!owned) return [];
      return deleteOwnHosts({
        project: options.project,
        capability,
        worker,
        environments: hosts.environments,
        ...(await hosts.access()),
      });
    },
  };
}

export interface RemoveCapabilityOptions {
  /**
   * The target Worker's directory (`apps/<name>`) — its `pithy.config.ts`, its `wrangler.jsonc`, and
   * its `capabilities/` fork directory. Only this Worker is unwired.
   */
  workerDir: string;
  capability: string;
  /**
   * Drop the capability's tables for this env before unwiring; omit to leave data. `confirm` is asked
   * once the capability is confirmed present and unblocked — a `false` return aborts with zero changes,
   * so the confirmation gates the first (and only) destructive step.
   */
  drop?: { env: string; confirm?: () => Promise<boolean> };
  steps: RemoveSteps;
  /** Audit emitter. Defaults to recording nothing, so a caller without audit wiring still works. */
  audit?: CliAuditEmit;
}

/** What `remove` did — surfaced to the user (this command has no `--json`). */
export interface RemoveResult {
  capability: string;
  /** The npm package the capability ships in, from the catalog. */
  package: string;
  /** False when nothing was wired or installed — a no-op. */
  present: boolean;
  ejected: boolean;
  packageManager?: string;
  dropped?: DatabaseRun[];
  removedBindings: string[];
  /**
   * The other Workers that still import the package. At a root install the shared package was **kept** for
   * them; a Worker that is a workspace member uninstalls its own declaration regardless. Empty when nothing
   * else needs it.
   */
  keptFor: string[];
  /**
   * True when the package stayed because a linked checkout provides it. Nothing declared it, so there is
   * nothing to uninstall — and npm, asked anyway, prunes every linked sibling with it. Distinct from
   * {@link RemoveResult.keptFor}, which is another Worker still needing a package that *is* declared.
   */
  keptLinked?: boolean;
  /** True when the package stayed because this Worker still imports it for another capability it ships. */
  keptHere?: boolean;
  /** True when the package stayed because the project-root Workers test config still imports it. */
  keptForTests?: boolean;
  /** The test bindings taken out of the project-root Workers test config. */
  removedTestBindings: string[];
  /** True when the capability's D1 tables were left in place (no `--drop`). */
  tablesRemain: boolean;
  /** True when a `--drop` confirmation was declined — nothing was changed. */
  aborted?: boolean;
  /** The Worker's own hosts for the capability this run deleted, one per environment it was deployed in. */
  deletedHosts?: DeletedOwnHost[];
}

/**
 * The precise inverse of `add` (and `add --eject`), for **one Worker**. Detects the capability's form
 * and reverses it: an optional `--drop` of its tables first (while its `down` code is still present),
 * then unwires that Worker's config import + registration and removes its bindings from every
 * `wrangler.jsonc` env, then uninstalls the package (package-served) or deletes the local source
 * (ejected). Never destroys data unless `drop` is set. Idempotent: an absent capability is a no-op.
 * Refuses when another capability wired into the same Worker depends on this one.
 *
 * The package is uninstalled where it is declared: the Worker's own `package.json` when it is a workspace member
 * that declares it, the root's otherwise. A root declaration is shared, so it goes only when **no Worker still imports it**; other
 * Workers holding it come back in {@link RemoveResult.keptFor}. Either way, this Worker holding it for another
 * capability the package ships keeps it and sets {@link RemoveResult.keptHere}.
 */
export async function removeCapability(options: RemoveCapabilityOptions): Promise<RemoveResult> {
  const { workerDir, capability, steps } = options;
  const audit = options.audit ?? (async () => {});
  // Resolved through the catalog, never interpolated from the name. `controlplane` ships inside
  // `@pithy-sh/core`, and the interpolated form built a package that has never existed — which made
  // `packageInstalled` and `workersUsingPackage` both answer for a phantom. The second is the dangerous
  // one: `keptFor` came back empty always, so the guard that refuses `--drop` while a sibling Worker
  // still wires the capability never fired, and dropping the seam's tables from one Worker would have
  // deleted every registered public key out from under another Worker still serving control-plane
  // routes against them.
  const pkg = capabilityPackageName(capability);

  const capabilities = await steps.loadCapabilities();
  const target = capabilities.find((c) => c.name === capability);
  const ejected = await isEjected(workerDir, capability);
  const installed = await steps.packageInstalled(pkg);

  if (!target && !ejected && !installed) {
    return {
      capability,
      package: pkg,
      present: false,
      ejected: false,
      removedBindings: [],
      removedTestBindings: [],
      keptFor: [],
      tablesRemain: false,
    };
  }

  const dependents = capabilities
    .filter((c) => c.name !== capability && c.dependsOn?.includes(capability))
    .map((c) => c.name);
  if (dependents.length > 0) {
    await audit({
      action: "capability/removed",
      outcome: "failure",
      severity: "warning",
      resourceType: "capability",
      resourceId: capability,
      metadata: { reason: "dependents", dependents },
    });
    throw new ConflictError({
      message: `Can't remove ${capability} — ${dependents.join(", ")} depend${dependents.length === 1 ? "s" : ""} on it.`,
      action: `Remove ${dependents.join(", ")} first, then remove ${capability}.`,
    });
  }

  // Which sibling Workers still wire this package. Resolved once, up front, because it gates BOTH the
  // drop and the uninstall: two Workers that both compose a capability against the same D1 share its
  // tables, so reversing its migrations for one Worker would delete data the other is still serving.
  // An ejected capability is that Worker's own forked copy, so no sibling can be relying on the package.
  const keptFor = ejected ? [] : await steps.workersUsingPackage(pkg);
  // A package that ships more than this capability is imported by Workers that never wire it, so the drop
  // is held only by a sibling that registers the capability itself.
  const sharesPackage = pkg !== `${CAPABILITY_SCOPE}/${capability}`;
  const wiredBy = !options.drop || ejected ? [] : sharesPackage ? await steps.workersRegistering(capability) : keptFor;

  if (options.drop && wiredBy.length > 0) {
    const plural = wiredBy.length === 1 ? "s" : "";
    await audit({
      environment: options.drop.env,
      action: "capability/tables_dropped",
      outcome: "failure",
      severity: "warning",
      resourceType: "capability",
      resourceId: capability,
      metadata: { reason: "shared_with_workers", keptFor: wiredBy },
    });
    throw new ConflictError({
      message: `Can't drop ${capability}'s tables — ${wiredBy.join(", ")} still wire${plural} it.`,
      action: `Remove ${capability} from ${wiredBy.join(", ")} first, or re-run without --drop to unwire this worker and keep the data.`,
    });
  }

  // Drop tables first: the down code lives in the source about to be unwired and uninstalled. The
  // confirmation gates it — a decline aborts here, before any file has changed.
  let dropped: DatabaseRun[] | undefined;
  if (options.drop && target) {
    if (options.drop.confirm && !(await options.drop.confirm())) {
      // `denied`, not `failure`: a human deliberately blocked a destructive action. First-class in the trail.
      await audit({
        environment: options.drop.env,
        action: "capability/tables_dropped",
        outcome: "denied",
        severity: "warning",
        resourceType: "capability",
        resourceId: capability,
      });
      return {
        capability,
        package: pkg,
        present: true,
        ejected,
        removedBindings: [],
        removedTestBindings: [],
        keptFor: [],
        tablesRemain: true,
        aborted: true,
      };
    }
    dropped = await steps.dropTables(target, options.drop.env);
    const migrationsReverted = dropped.reduce((sum, run) => sum + run.results.length, 0);
    await audit({
      environment: options.drop.env,
      action: "capability/tables_dropped",
      outcome: "success",
      severity: "warning",
      resourceType: "capability",
      resourceId: capability,
      metadata: { migrationsReverted },
    });
  }

  // Before the unwiring, so a run that fails here leaves the capability wired and a re-run finds the host by the
  // same composition. Nothing but this Worker reaches its own host.
  const deletedHosts = target ? await steps.deleteOwnHosts(target) : [];

  await removeFromConfig(workerDir, capability, pkg);
  const others = capabilities.filter((c) => c.name !== capability);
  const removedBindings = target ? await removeFromWrangler(workerDir, target, others) : [];
  if (target) await removeFromEntry(workerDir, capability, target, others);
  const removedTestBindings = await steps.removeTestBindings(capability, others, target);

  let packageManager: string | undefined;
  let keptLinked = false;
  // `mcp` ships inside `@pithy-sh/auth`: unwiring it leaves this Worker importing the package for `auth`.
  const keptHere = !ejected && importsPackage(await readFile(join(workerDir, "pithy.config.ts"), "utf8"), pkg);
  // The Workers test config loads for every Workers test in the project, so a package it still imports stays.
  const keptForTests = !ejected && !keptHere && keptFor.length === 0 && (await steps.testConfigImports(pkg));
  if (ejected) {
    await steps.deleteSource(join(workerDir, EJECT_DIR, capability));
  } else if (
    installed &&
    !keptHere &&
    !keptForTests &&
    !isSharedCapabilityPackage(pkg) &&
    (keptFor.length === 0 || !(await steps.uninstallsAtRoot(pkg)))
  ) {
    // A root declaration a sibling Worker still imports is the copy that Worker resolves: uninstalling it would
    // break its pithy.config.ts, and every command that loads it. A member's own declaration is its alone, and
    // the package manager keeps the package for any sibling that declares it too.
    //
    // A shared package is never uninstalled at all. `controlplane` lives in `@pithy-sh/core`, which is
    // every capability's dependency and the runtime the app is built on: removing the seam unwires it,
    // and uninstalling core would take the project with it.
    //
    // The step may still decline: a package a linked checkout provides has no declaration to remove, and
    // npm asked to remove one prunes every linked sibling as extraneous. Only a removal that happened is
    // reported as one — the manager is dropped rather than kept, so no surface can claim otherwise.
    const outcome = await steps.uninstall(pkg);
    if (outcome.uninstalled) packageManager = outcome.packageManager;
    else keptLinked = true;
  }

  await audit({
    action: "capability/removed",
    outcome: "success",
    severity: "info",
    resourceType: "capability",
    resourceId: capability,
    metadata: {
      ejected,
      packageManager: packageManager ?? null,
      removedBindings,
      keptFor,
      keptLinked,
      keptHere,
      keptForTests,
      removedTestBindings,
      deletedHosts: deletedHosts.map((host) => host.script),
    },
  });

  return {
    capability,
    package: pkg,
    present: true,
    ejected,
    packageManager,
    dropped,
    removedBindings,
    removedTestBindings,
    keptFor,
    keptLinked,
    keptHere,
    keptForTests,
    tablesRemain: tablesRemain(target, dropped),
    deletedHosts,
  };
}
