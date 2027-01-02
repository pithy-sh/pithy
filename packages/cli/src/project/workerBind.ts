// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { basename, join } from "node:path";
import type { BindingSpec } from "@pithy-sh/core/src/capability/bindings";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { commandName, workerDirOf } from "@pithy-sh/core/src/cli/command";
import {
  ConflictError,
  NotFoundError,
  PithyError,
  sentenceOf,
  ValidationError,
} from "@pithy-sh/core/src/error/pithyError";
import { LOCAL_ENVIRONMENT } from "@pithy-sh/core/src/naming/environment";
import { SELF_BINDING } from "@pithy-sh/core/src/worker/identity";
import { workflowBindings } from "@pithy-sh/core/src/workflow/bindings";
import { addAction, addPlan, workerAddFacts } from "../capabilities/addCommand";
import {
  HOST_WORKERS,
  type HostWorkerSpec,
  hostNeeded,
  hostOwnerFor,
  hostWorkerFor,
} from "../capabilities/hostRegistry";
import { writeFileAtomic } from "./atomic";
import { composeFor } from "./composeFor";
import {
  allCapabilities,
  BindingName,
  type LoadWorkerConfigOptions,
  loadProject,
  loadProjectEnvironments,
  requireProjectName,
  type WorkerConfig,
} from "./config";
import {
  addServiceBinding,
  declaredServiceBindings,
  removeServiceBinding,
  renderServiceBinding,
  type ServiceDeclaration,
} from "./configBindingSource";
import { readOptionalFile } from "./readOptionalFile";
import {
  bindingKindPhrase,
  closesLoop,
  defaultServiceBinding,
  loopSentence,
  renderPath,
  type ServiceEdge,
} from "./serviceGraph";
import {
  kitHostOwner,
  planServiceStanzas,
  type ServiceStanzaPlan,
  type ServiceWorkerNames,
  serviceEntryNamed,
  serviceScripts,
} from "./serviceStanzas";
import { discoverWorkers as discoverWorkersDefault, type WorkerTarget } from "./workers";

/**
 * **`pithy worker bind` and `unbind`: an app declares a service binding to another Worker of its project.**
 *
 * The declaration lives in the binding app's own `pithy.config.ts`, as an entry in its app capability's
 * `requiredBindings` — the shape a capability's service binding already has, so provisioning, `worker sync`,
 * `doctor` and `dev` read it the way they read any other. These two commands write and remove that entry, refuse
 * every binding that cannot work, and write its `services` entry into each stanza of the app's `wrangler.jsonc`.
 */

/** What a target is: another `apps/` Worker, or a kit Worker named by its capability. */
export type ServiceTargetKind = "app" | "kit";

/** A binding as the clash check reads it: what it is, by what name, and where a service binding points. */
type DeclaredBinding = Pick<BindingSpec, "type" | "name" | "service">;

/** One Worker of the project, with what it declares. */
export interface ServiceWorker extends ServiceWorkerNames {
  /**
   * Every binding its env already carries by name — its capabilities' `requiredBindings`, the app's included, and
   * each Workflow binding their jobs declare — or `null` when its config would not load. A new binding name is
   * checked for a clash against this.
   */
  bindings: DeclaredBinding[] | null;
  /** The service bindings its own app declares: from the loaded config, or from the source when that failed. */
  services: ServiceDeclaration[];
  /** The capabilities it composes, by name. Empty when its config would not load. */
  capabilities: string[];
  /** Why its config would not load, when it would not. */
  loadError?: unknown;
}

/** One environment as its own composition has it. */
export interface ServiceEnvironment {
  env: string;
  /** Each Worker, composed for it. */
  workers: ServiceWorker[];
  /** Every service binding each Worker's app declares there. */
  edges: ServiceEdge[];
}

/** The project as `bind` reasons about it: its Workers, every declared edge, and what each environment deploys. */
export interface ServiceProject {
  /** Each Worker, composed for `dev`. */
  workers: ServiceWorker[];
  /** Every service binding each Worker's app declares, composed for `dev`. */
  edges: ServiceEdge[];
  /**
   * Each deployed environment the project declares, composed for itself: a config may need a kit Worker in one and not
   * in another, and a deploy ships each by its own. `dev` alone when the declaration cannot be read.
   */
  environments: ServiceEnvironment[];
}

/** The seams every reader here takes, so a test fixes the Worker set and its configs. */
export interface ServiceProjectOptions {
  projectDir: string;
  discoverWorkers?: (projectDir: string) => Promise<WorkerTarget[]>;
  loadConfig?: (workerDir: string, options?: LoadWorkerConfigOptions) => Promise<WorkerConfig>;
}

/** The service bindings an app capability declares. */
function appServices(config: WorkerConfig): ServiceDeclaration[] {
  return (config.app?.requiredBindings ?? []).flatMap((binding) =>
    binding.type === "service" && binding.service !== undefined
      ? [{ binding: binding.name, target: binding.service }]
      : [],
  );
}

/**
 * Each Workflow binding a composed capability's jobs declare. They reach the env through `app.workflows` and
 * `pithy worker sync`, never through `requiredBindings`, so a clash check that read only those would miss them.
 */
function jobBindings(capabilities: readonly Capability[]): DeclaredBinding[] {
  return capabilities.flatMap((capability) => workflowBindings(capability.workflows ?? {}));
}

/** A config's literal service declarations, read off the file, for a Worker whose config would not load. */
async function sourceServices(dir: string): Promise<ServiceDeclaration[]> {
  const source = await readOptionalFile(join(dir, "pithy.config.ts"));
  return source === null ? [] : declaredServiceBindings(source);
}

/** Every Worker in `targets` with what it declares, composed for `env`, each service target by directory name. */
async function composeServiceWorkers(
  env: string,
  targets: readonly WorkerTarget[],
  options: ServiceProjectOptions,
): Promise<ServiceWorker[]> {
  const workers = await composeFor(env, async (load) => {
    const read = options.loadConfig ?? load;
    const found: ServiceWorker[] = [];
    for (const target of targets) {
      const names = {
        app: basename(target.dir),
        dir: target.dir,
        deployedAs: target.name,
        ...(target.ownBindings && target.ownBindings.length > 0 ? { ownBindings: target.ownBindings } : {}),
      };
      try {
        // Fresh: `bind` writes this file and `unbind` may read it back in the same process.
        const config = await read(target.dir, { fresh: true });
        const capabilities = allCapabilities(config);
        found.push({
          ...names,
          bindings: [
            ...capabilities.flatMap((capability) => capability.requiredBindings),
            ...jobBindings(capabilities),
          ],
          services: appServices(config),
          capabilities: capabilities.map((capability) => capability.name),
          composed: capabilities,
        });
      } catch (error) {
        // No `pithy.config.ts` at all is a Worker with nothing declared. Anything else is a config that broke.
        const missing = error instanceof PithyError && error.payload.code === "core/not_found";
        found.push({
          ...names,
          bindings: missing ? [] : null,
          services: missing ? [] : await sourceServices(target.dir),
          capabilities: [],
          ...(missing ? {} : { loadError: error }),
        });
      }
    }
    return found;
  });
  // **A target named by its deploy name is the same Worker.** `pithy provision` has always resolved a
  // service binding by either name, so every reader here sees one: the directory name, which is what `bind`
  // writes, what the loop check and the deploy order key on, and what `worker remove` asks about.
  const directoryOf = (target: string): string =>
    workers.find((worker) => worker.app === target || worker.deployedAs === target)?.app ?? target;
  for (const worker of workers) {
    worker.services = worker.services.map((service) => ({ ...service, target: directoryOf(service.target) }));
  }
  return workers;
}

/** Every service binding these Workers declare. */
function edgesOf(workers: readonly ServiceWorker[]): ServiceEdge[] {
  return workers.flatMap((worker) =>
    worker.services.map((service) => ({ from: worker.app, binding: service.binding, to: service.target })),
  );
}

/** One environment, read off its composition. */
function serviceEnvironment(env: string, workers: ServiceWorker[]): ServiceEnvironment {
  return { env, workers, edges: edgesOf(workers) };
}

/** The deployed environments the project declares, or none when its root config does not say. */
async function deployedEnvironments(projectDir: string): Promise<string[]> {
  try {
    return loadProjectEnvironments(await loadProject(projectDir)).filter((env) => env !== LOCAL_ENVIRONMENT);
  } catch {
    return [];
  }
}

/**
 * Every Worker under `apps/` with what it declares, composed for `dev`, and what each deployed environment ships,
 * composed for it. A Worker whose config will not load is still listed — it can still be bound, and its literal
 * declarations still count — with the reason kept, so the one command that needs its config can refuse with it.
 */
export async function readServiceProject(options: ServiceProjectOptions): Promise<ServiceProject> {
  const targets = (await (options.discoverWorkers ?? discoverWorkersDefault)(options.projectDir)).filter(
    (worker) => worker.hasWrangler !== false,
  );
  const workers = await composeServiceWorkers(LOCAL_ENVIRONMENT, targets, options);
  const environments: ServiceEnvironment[] = [];
  for (const env of await deployedEnvironments(options.projectDir)) {
    environments.push(serviceEnvironment(env, await composeServiceWorkers(env, targets, options)));
  }
  if (environments.length === 0) environments.push(serviceEnvironment(LOCAL_ENVIRONMENT, workers));
  return { workers, edges: edgesOf(workers), environments };
}

/**
 * Why a kit Worker is not there to answer: nothing composes its capability, or the config needs none.
 */
export interface KitHostGap {
  kind: "uncomposed" | "unneeded";
  /**
   * Which host is the one missing, where others of the capability may ship: `own` when the caller owns a binding the
   * host binds and so calls its own, `shared` when only other Workers' own hosts are there. `null` when none is.
   */
  host: "own" | "shared" | null;
}

/**
 * **Whether the one host `from` would reach for `spec` ships in an environment**: the shared one, or its own. `unread`
 * when a config that would not load could be the one that ships it.
 *
 * A host every composition needs is there once any Worker composes its capability, whichever host the caller reaches.
 */
function kitHostIn(
  { workers }: ServiceEnvironment,
  from: string,
  spec: HostWorkerSpec,
): KitHostGap | "shipped" | "unread" {
  const anyUnread = workers.some((worker) => worker.loadError !== undefined);
  const composing = workers.flatMap((worker) => {
    const capability = worker.composed?.find((one) => one.name === spec.capability);
    if (capability === undefined) return [];
    const owner = hostOwnerFor(spec, capability, worker, { refuseSplit: false })?.worker;
    return [{ owner, needed: hostNeeded(spec, capability) === true }];
  });
  if (spec.needed === undefined) {
    if (composing.length > 0) return "shipped";
    return anyUnread ? "unread" : { kind: "uncomposed", host: null };
  }
  const caller = workers.find((worker) => worker.app === from);
  if (caller?.loadError !== undefined) return "unread";
  const owner = caller && kitHostOwner(spec, caller, { refuseSplit: false });
  const reached = composing.filter((one) => one.owner === owner);
  if (reached.some((one) => one.needed)) return "shipped";
  if (owner !== undefined) return { kind: reached.length > 0 ? "unneeded" : "uncomposed", host: "own" };
  if (anyUnread) return "unread";
  if (composing.length === 0) return { kind: "uncomposed", host: null };
  return { kind: "unneeded", host: composing.some((one) => one.needed) ? "shared" : null };
}

/** One reason the host a binding reaches is missing, and the environments it holds in. */
export interface KitHostAbsence extends KitHostGap {
  /** `null` when it holds in every environment the project deploys. */
  environments: string[] | null;
}

/** What the project's environments say about the host one Worker would reach. */
export interface KitHostReach {
  /** Each reason it is missing somewhere, in the order first met. Empty when no environment is known to lack it. */
  absences: KitHostAbsence[];
  /** The environments whose composition could not say. */
  unread: ServiceEnvironment[];
  /** Whether some environment ships it. */
  shipped: boolean;
}

/** Judge the host `from` reaches for `target` in each of `environments`. */
export function kitHostReach(
  project: ServiceProject,
  from: string,
  target: string,
  environments: readonly ServiceEnvironment[] = project.environments,
): KitHostReach {
  const reach: KitHostReach = { absences: [], unread: [], shipped: false };
  const spec = hostWorkerFor(target);
  if (spec === undefined) return reach;
  const gaps = new Map<string, KitHostGap & { environments: string[] }>();
  for (const environment of environments) {
    const answer = kitHostIn(environment, from, spec);
    if (answer === "shipped") reach.shipped = true;
    else if (answer === "unread") reach.unread.push(environment);
    else {
      const key = `${answer.kind} ${answer.host}`;
      const gap = gaps.get(key) ?? { ...answer, environments: [] };
      gap.environments.push(environment.env);
      gaps.set(key, gap);
    }
  }
  reach.absences = [...gaps.values()].map((gap) => ({
    ...gap,
    environments: gap.environments.length === project.environments.length ? null : gap.environments,
  }));
  return reach;
}

/**
 * Whether `from` may bind the kit Worker `target`: no environment is known to lack it, and one that could not be read is
 * vouched for by another that ships it, or by a Worker composing it for `dev`.
 */
function kitBindable(project: ServiceProject, target: string, reach: KitHostReach): boolean {
  if (reach.absences.length > 0) return false;
  return reach.shipped || project.workers.some((worker) => worker.capabilities.includes(target));
}

/** The `apps/` Worker a name means — its directory name or its deploy name — or `undefined`. */
function appWorker(project: ServiceProject, name: string): ServiceWorker | undefined {
  return project.workers.find((worker) => worker.app === name || worker.deployedAs === name);
}

/** Every Worker `from` may bind: the other `apps/` Workers, then the kit Workers every environment deploys. */
export function bindableFrom(project: ServiceProject, from: string): string[] {
  const kit = HOST_WORKERS.map((spec) => spec.capability).filter((capability) =>
    kitBindable(project, capability, kitHostReach(project, from, capability)),
  );
  return [...project.workers.map((worker) => worker.app).filter((app) => app !== from), ...kit];
}

/** The `apps/` Worker `--from` names. A kit Worker is refused: a binding is held by the adopter's own Worker. */
export function resolveBinder(project: ServiceProject, from: string): ServiceWorker {
  const found = appWorker(project, from);
  if (found) return found;
  const apps = project.workers.map((worker) => worker.app).join(", ") || "none";
  if (hostWorkerFor(from)) {
    throw new ValidationError({
      message: `${from} is a kit Worker. A binding is held by one of your apps/ Workers.`,
      action: `Pass an apps/ Worker as --from: ${apps}.`,
    });
  }
  throw new ValidationError({
    message: `No Worker named ${from} under apps/.`,
    action: `Pass an apps/ Worker as --from: ${apps}.`,
  });
}

/** What `--to` resolves to: the name a binding declares it by, and which kind of Worker it is. */
export interface ResolvedTarget {
  name: string;
  kind: ServiceTargetKind;
}

/** Which kind of Worker a bound name is. An `apps/` Worker that holds a kit host's name is the app's. */
function kindOf(project: ServiceProject, target: string): ServiceTargetKind {
  return appWorker(project, target) === undefined && hostWorkerFor(target) ? "kit" : "app";
}

/** Why there is no kit Worker to bind, as one sentence or two. */
function absenceMessage(absence: KitHostAbsence, from: string, to: string): string {
  const named = absence.environments?.join(" and ");
  const where = named === undefined ? "" : ` in ${named}`;
  const there = named === undefined ? "" : " there";
  if (absence.host === "own") {
    const why = absence.kind === "unneeded" ? `Its ${to} config needs none` : `It does not compose ${to}`;
    return `${from} owns a binding the ${to} Worker reads, so it calls one of its own. ${why}${where}, so there is none to bind${there}.`;
  }
  if (absence.host === "shared") {
    return `Only other Workers' own ${to} Workers are deployed${where}, so there is no shared ${to} Worker for ${from} to bind${there}.`;
  }
  return absence.kind === "unneeded"
    ? `This project's ${to} config needs no Worker of its own${where}, so there is no ${to} Worker to bind${there}.`
    : `No Worker in this project composes ${to}${where}, so there is no ${to} Worker to bind${there}.`;
}

/**
 * What would put the missing host there, as an instruction without a period, for the binder `from`. Shared with
 * `doctor`, which finds the same absence in a config edited by hand.
 */
export function absenceRemedy(absence: KitHostAbsence, from: string, to: string): string {
  const own = absence.host === "own" ? ` in apps/${from}` : "";
  const named = absence.environments?.join(" and ");
  if (absence.kind === "uncomposed") return `Compose ${to}${own}${named === undefined ? "" : ` in ${named} too`}`;
  const need = hostWorkerFor(to)?.neededBy ?? `Give ${to} a config that needs its Worker`;
  const place = absence.host === "shared" ? " in a Worker that shares its bindings" : own;
  return `${need}${place === "" ? "" : `,${place}`}${named === undefined ? "" : `, in ${named} too`}`;
}

/** The refusal for a kit Worker some environment is known to lack. */
function absentKitWorker(
  project: ServiceProject,
  from: ServiceWorker,
  to: string,
  absences: readonly KitHostAbsence[],
  projectDir: string,
): NotFoundError {
  const message = absences.map((absence) => absenceMessage(absence, from.app, to)).join(" ");
  const remedies = absences.map((absence) => `${absenceRemedy(absence, from.app, to)}.`).join(" ");
  if (absences.some((absence) => absence.environments !== null)) {
    return new NotFoundError({ message, action: `A binding is written to every environment. ${remedies}` });
  }
  if (absences.some((absence) => absence.kind === "unneeded")) {
    const bindable = bindableFrom(project, from.app).join(", ") || "none";
    return new NotFoundError({ message, action: `${remedies} Bindable: ${bindable}.` });
  }
  return new NotFoundError({
    message,
    action: addAction(
      addPlan({
        capability: to,
        workers: [workerDirOf(from)],
        factsFor: workerAddFacts(projectDir, workerDirOf(from)),
        composed: new Set(from.capabilities),
      }),
      (add) => `Run ${add} first.`,
    ),
  });
}

/** The refusal for a kit Worker no config that loads composes, while another would not load. Never an absence. */
function unreadKitWorker(to: string, [first]: readonly ServiceEnvironment[]): ValidationError {
  const broken = first?.workers.find((worker) => worker.loadError !== undefined);
  return new ValidationError({
    message: `Whether this project has ${/^[aeiou]/.test(to) ? "an" : "a"} ${to} Worker to bind is not known: apps/${broken?.app}/pithy.config.ts would not load for ${first?.env}.`,
    action: `${sentenceOf(broken?.loadError)} Then run this again.`,
  });
}

/**
 * The Worker `--to` names, from `from`'s side: never itself, and a kit Worker only when every deployed environment
 * ships the host `from` would reach. A binding is written to all of them, and an upload binding a script that is not
 * there is refused. An environment whose config will not load is not known to lack it, and never refuses on its own.
 */
export function resolveBindTarget(
  project: ServiceProject,
  from: ServiceWorker,
  to: string,
  projectDir: string,
): ResolvedTarget {
  const app = appWorker(project, to);
  if (app?.app === from.app) {
    throw new ValidationError({
      message: "A Worker does not bind itself here.",
      action:
        "Declare `administersItself: true` in the root pithy.config.ts instead. Provision then binds SELF in every environment (#616).",
    });
  }
  if (app) return { name: app.app, kind: "app" };
  if (hostWorkerFor(to)) {
    const reach = kitHostReach(project, from.app, to);
    if (kitBindable(project, to, reach)) return { name: to, kind: "kit" };
    if (reach.absences.length === 0) throw unreadKitWorker(to, reach.unread);
    throw absentKitWorker(project, from, to, reach.absences, projectDir);
  }
  throw new ValidationError({
    message: `No Worker named ${to}.`,
    action: `Bindable: ${bindableFrom(project, from.app).join(", ") || "none"}.`,
  });
}

/** What `bind` and `unbind` report. `to` and `kind` are `null` only for an `unbind --binding` that found nothing. */
export interface ServiceBindReport {
  from: string;
  to: string | null;
  binding: string;
  kind: ServiceTargetKind | null;
  changed: boolean;
}

/** Options for {@link bindWorker}. */
export interface BindWorkerOptions extends ServiceProjectOptions {
  from: string;
  to: string;
  /** The binding name. Defaults to `to` in upper snake case. */
  binding?: string;
}

/** The binder's config, or the reason it would not load, thrown. `bind` and `unbind` both edit it. */
function requireLoaded(worker: ServiceWorker): DeclaredBinding[] {
  if (worker.bindings !== null) return worker.bindings;
  throw worker.loadError instanceof PithyError
    ? worker.loadError
    : new ValidationError({
        message: `apps/${worker.app}/pithy.config.ts would not load, so its bindings cannot be checked.`,
        action: "Fix the file, then run this again.",
      });
}

/** Rewrite the binder's `pithy.config.ts`, or say what to paste where the writer could not place it. */
async function editConfig(
  worker: ServiceWorker,
  edit: (source: string) => string | null,
  paste: string,
): Promise<void> {
  const path = join(worker.dir, "pithy.config.ts");
  const source = (await readOptionalFile(path)) ?? "";
  const edited = edit(source);
  if (edited === null) {
    throw new ValidationError({
      message: `Could not find the app's requiredBindings array in apps/${worker.app}/pithy.config.ts.`,
      action: paste,
    });
  }
  await writeFileAtomic(path, edited);
}

/**
 * The binder's declared services, worked out for each stanza of its `wrangler.jsonc`, taking out `remove`.
 * Planned before `pithy.config.ts` is edited: every target is resolved here, so one that no longer resolves, or
 * a project with no name, refuses before either file is written.
 */
async function planStanzas(
  options: ServiceProjectOptions,
  project: ServiceProject,
  worker: ServiceWorker,
  services: readonly ServiceDeclaration[],
  remove: readonly string[] = [],
): Promise<ServiceStanzaPlan> {
  const name = requireProjectName(await loadProject(options.projectDir));
  return planServiceStanzas({
    workerDir: worker.dir,
    services,
    from: worker.app,
    scripts: await serviceScripts(name, project.workers),
    remove,
  });
}

/**
 * Bind `from` to `to` — the logic behind `pithy worker bind`.
 *
 * Refused, in this order: a `--from` that is not an `apps/` Worker; a binding to itself; a target that is not a
 * Worker of the project, or a kit Worker nothing composes; a binding name that is not one; a second binding to a
 * target already bound under another name; a name the Worker already binds to something else, a `services`
 * entry written by hand in its `wrangler.jsonc` included; a binding that would close a loop. A run that finds the binding already there changes nothing and says so.
 */
export async function bindWorker(options: BindWorkerOptions): Promise<ServiceBindReport> {
  const project = await readServiceProject(options);
  const from = resolveBinder(project, options.from);
  const target = resolveBindTarget(project, from, options.to, options.projectDir);
  const binding = options.binding ?? defaultServiceBinding(target.name);
  if (!BindingName.safeParse(binding).success) {
    throw new ValidationError({
      message: `${binding} is not a binding name.`,
      action: "Pass --binding in SCREAMING_SNAKE_CASE, like APP_B.",
    });
  }
  if (binding === SELF_BINDING) {
    throw new ConflictError({
      message: `${SELF_BINDING} is the binding ${commandName("provision")} writes for administersItself (#616).`,
      action: "Pass a different --binding.",
    });
  }
  const bindings = requireLoaded(from);
  const report = { from: from.app, to: target.name, kind: target.kind };

  const existing = from.services.find((service) => service.target === target.name);
  if (existing) {
    if (options.binding === undefined || existing.binding === binding) {
      return { ...report, binding: existing.binding, changed: false };
    }
    throw new ConflictError({
      message: `${from.app} already binds ${target.name} as ${existing.binding}.`,
      action: `A Worker binds another once. Use ${existing.binding}, or run ${commandName("worker unbind")} first.`,
    });
  }
  const clash = bindings.find((spec) => spec.name === binding);
  if (clash) {
    throw new ConflictError({
      message: `${from.app} already binds ${binding}, to ${bindingKindPhrase(clash)}.`,
      action: "Pass a different --binding.",
    });
  }
  // Not declared, so written by hand: the adopter's, and never retargeted under them.
  const handWritten = await serviceEntryNamed(from.dir, binding);
  if (handWritten) {
    throw new ConflictError({
      message: `${from.app} already binds ${binding}, to ${handWritten.service} in wrangler.jsonc.`,
      action: "Pass a different --binding.",
    });
  }
  const loop = closesLoop(project.edges, from.app, target.name);
  if (loop) {
    throw new ConflictError({
      message: loopSentence(from.app, target.name, loop).replace(" closes ", " would close "),
      action: "Remove one binding in that path first.",
      detail: `Loop: ${renderPath(loop)}.`,
    });
  }

  const declaration = { binding, target: target.name };
  const stanzas = await planStanzas(options, project, from, [...from.services, declaration]);
  await editConfig(
    from,
    (source) => addServiceBinding(source, declaration),
    `Add ${renderServiceBinding(declaration)} to the app's requiredBindings by hand.`,
  );
  await stanzas.write();
  return { ...report, binding, changed: true };
}

/** Options for {@link unbindWorker}. Exactly one of `to` and `binding`; the command refuses both or neither. */
export interface UnbindWorkerOptions extends ServiceProjectOptions {
  from: string;
  to?: string;
  binding?: string;
}

/**
 * Take a service binding out of `from` — the logic behind `pithy worker unbind`. The entry is chosen by the
 * Worker it calls or by its binding name; one that is not there changes nothing, and that is not a failure.
 */
export async function unbindWorker(options: UnbindWorkerOptions): Promise<ServiceBindReport> {
  const project = await readServiceProject(options);
  const from = resolveBinder(project, options.from);
  requireLoaded(from);
  // `--to` by either name: `bind` stores the directory name, and `readServiceProject` normalized every target to it.
  const to = options.to === undefined ? null : (appWorker(project, options.to)?.app ?? options.to);
  const found = from.services.find((service) =>
    options.binding !== undefined ? service.binding === options.binding : service.target === to,
  );
  if (!found) {
    const kind: ServiceTargetKind | null = to === null ? null : kindOf(project, to);
    return {
      from: from.app,
      to,
      binding: options.binding ?? (to === null ? "" : defaultServiceBinding(to)),
      kind,
      changed: false,
    };
  }
  const rest = from.services.filter((service) => service.binding !== found.binding);
  const stanzas = await planStanzas(options, project, from, rest, [found.binding]);
  await editConfig(
    from,
    (source) => removeServiceBinding(source, { binding: found.binding }),
    `${from.app} declares ${found.binding} somewhere this cannot edit. Take it out of pithy.config.ts by hand.`,
  );
  await stanzas.write();
  return {
    from: from.app,
    to: found.target,
    binding: found.binding,
    kind: kindOf(project, found.target),
    changed: true,
  };
}

/**
 * The `apps/` Workers that bind `target`, by directory name, sorted — what `pithy worker remove` refuses over.
 * A Worker binding itself is not counted: the binding goes with it.
 */
export function bindersOf(project: ServiceProject, target: string): string[] {
  const names = new Set([target, appWorker(project, target)?.app]);
  return [
    ...new Set(project.edges.filter((edge) => names.has(edge.to) && !names.has(edge.from)).map((edge) => edge.from)),
  ].sort();
}

/** The refusal `pithy worker remove` gives while another Worker binds the one it would delete. */
export function boundRefusal(target: string, binders: readonly string[]): ConflictError {
  const named = binders.length === 1 ? binders[0] : `${binders.slice(0, -1).join(", ")} and ${binders.at(-1)}`;
  return new ConflictError({
    message: `${named} ${binders.length === 1 ? "binds" : "bind"} ${target}.`,
    action: `Run ${commandName("worker unbind")} for each first.`,
    detail: binders.map((binder) => `${binder} -> ${target}`).join("; "),
  });
}

/**
 * Whether any app binds a kit Worker — so `pithy deploy` ships the kit's Workers before the adopter's, since an
 * upload binding a host that has not been deployed yet is refused. Never throws: an unreadable project binds
 * nothing it can show, and keeps the order a deploy has always had.
 */
export async function bindsKitWorker(options: ServiceProjectOptions): Promise<boolean> {
  try {
    const project = await readServiceProject(options);
    return [project, ...project.environments].some(({ edges }) =>
      edges.some((edge) => kindOf(project, edge.to) === "kit"),
    );
  } catch {
    return false;
  }
}

/**
 * The service bindings one Worker's app declares, composed for `dev` — what `pithy dev` publishes each one's
 * local address for. Never throws: a config that will not load binds nothing here, and wrangler says why.
 */
export async function declaredServices(workerDir: string): Promise<ServiceDeclaration[]> {
  try {
    return await composeFor(LOCAL_ENVIRONMENT, async (load) => appServices(await load(workerDir)));
  } catch {
    return [];
  }
}
