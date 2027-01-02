// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { type Command, commandName, pithyCommand } from "@pithy-sh/core/src/cli/command";
import { hostWorkerFor } from "../capabilities/hostRegistry";
import { loopSentence, type ServiceEdge, serviceLoops } from "../project/serviceGraph";
import {
  absenceRemedy,
  type KitHostAbsence,
  kitHostReach,
  readServiceProject,
  type ServiceProjectOptions,
} from "../project/workerBind";

/**
 * **Does every service binding an app declares reach a Worker that will be there?**
 *
 * `pithy worker bind` refuses the faults below before it writes anything. A `pithy.config.ts` edited by
 * hand is refused by nothing, so this is where they surface, from files alone:
 *
 * - **A loop.** `app-a -> app-b -> app-a`, or longer. Printed with the same path and in the same words the bind
 *   refusal uses, because it is the same finding arriving later. A self binding is never a loop here.
 * - **A target that is no Worker.** A declared `service` naming neither an `apps/` Worker nor a kit Worker: the
 *   rename that left a binding behind, or a typo. Provisioning refuses it; this says so first.
 * - **A kit Worker nothing composes, or whose config needs none.** Its host is not deployed, so the binding names a
 *   script nobody ships. Judged per deployed environment, by what that environment's own composition declares and
 *   needs, because that is what each deploy ships by. `dev` is not one of them. An environment whose config will not
 *   load is not known to lack the host, so it is no fault.
 *
 * Each fails the exit: the consequence of every one is a deploy that refuses or a call that cannot land, and the
 * project's own files establish it.
 */
export type ServiceBindingFaultKind = "loop" | "missing-target" | "uncomposed" | "unneeded";

/** One fault, anchored on the Worker holding the binding. */
export interface ServiceBindingFault {
  kind: ServiceBindingFaultKind;
  /** The `apps/` Worker holding the binding — for a loop, the first Worker of its path. */
  worker: string;
  /** The binding name, or `null` for a loop, which is several. */
  binding: string | null;
  /** The Worker the binding calls, or `null` for a loop. */
  target: string | null;
  /** The loop, closed on itself, or `null` for every other kind. */
  path: string[] | null;
  /** The environments without the kit Worker, when others have it. `null` when it holds in every one. */
  environments: string[] | null;
  /**
   * Which kit Worker is missing, where others of the capability may be there: the binding Worker's `own`, or the
   * `shared` one when only other Workers' own are deployed. `null` for every other fault.
   */
  host: KitHostAbsence["host"];
}

/** What `doctor` learned about the project's service bindings. */
export interface ServiceBindingsCheck {
  state: "ok" | "faulty" | "could-not-check";
  faults: ServiceBindingFault[];
}

const edgeKey = (edge: ServiceEdge): string => JSON.stringify([edge.from, edge.binding, edge.to]);

/** Each binding once, however many environments declare it, in the order first met. */
function distinctEdges(edges: readonly ServiceEdge[]): ServiceEdge[] {
  return [...new Map(edges.map((edge) => [edgeKey(edge), edge])).values()];
}

/**
 * Check every declared service binding. Never throws: an unreadable project is `could-not-check`, which never
 * fails the exit, and so is one with no fault whose kit Worker an unloadable config could be the one to ship. A Worker
 * whose config will not load still counts, through the literal declarations in its file.
 */
export async function checkServiceBindings(options: ServiceProjectOptions): Promise<ServiceBindingsCheck> {
  let project: Awaited<ReturnType<typeof readServiceProject>>;
  try {
    project = await readServiceProject(options);
  } catch {
    return { state: "could-not-check", faults: [] };
  }
  const apps = new Set(project.workers.map((worker) => worker.app));
  const faults: ServiceBindingFault[] = [];
  let unread = false;
  const everywhere = [project, ...project.environments].flatMap(({ edges }) => edges);
  for (const edge of distinctEdges(everywhere)) {
    if (edge.from === edge.to || apps.has(edge.to)) continue;
    const fault = { worker: edge.from, binding: edge.binding, target: edge.to, path: null, host: null };
    if (hostWorkerFor(edge.to) === undefined) {
      faults.push({ kind: "missing-target", ...fault, environments: null });
      continue;
    }
    const declaring = project.environments.filter((one) => one.edges.some((other) => edgeKey(other) === edgeKey(edge)));
    const reach = kitHostReach(project, edge.from, edge.to, declaring);
    if (reach.unread.length > 0) unread = true;
    faults.push(...reach.absences.map((absence) => ({ ...fault, ...absence })));
  }
  for (const path of serviceLoops(project.edges)) {
    faults.push({
      kind: "loop",
      worker: path[0] as string,
      binding: null,
      target: null,
      path,
      environments: null,
      host: null,
    });
  }
  if (faults.length > 0) return { state: "faulty", faults };
  return { state: unread ? "could-not-check" : "ok", faults };
}

/** One fault in a sentence, without the Worker: the report puts it in the label column. A loop names its own. */
export function describeServiceBinding(fault: ServiceBindingFault): string {
  if (fault.kind === "loop" && fault.path) {
    const path = fault.path;
    return loopSentence(path[path.length - 2] as string, path[0] as string, path);
  }
  const named = fault.environments?.join(" and ");
  const where = named === undefined ? "" : ` in ${named}`;
  const there = named === undefined ? "" : " there";
  if (fault.host === "own") {
    const why = fault.kind === "unneeded" ? "which its config does not need" : `but does not compose ${fault.target}`;
    return `binds ${fault.binding} to ${fault.target}, and calls a ${fault.target} Worker of its own, ${why}${where}, so it is not deployed${there}.`;
  }
  if (fault.host === "shared") {
    return `binds ${fault.binding} to ${fault.target}, and only other Workers' own ${fault.target} Workers are deployed${where}, so the shared one it calls is not.`;
  }
  if (fault.kind === "uncomposed") {
    return `binds ${fault.binding} to ${fault.target}, and no Worker composes ${fault.target}${where}, so its Worker is not deployed${there}.`;
  }
  if (fault.kind === "unneeded") {
    return `binds ${fault.binding} to ${fault.target}, and this project's ${fault.target} config needs no Worker of its own${where}, so it is not deployed${there}.`;
  }
  return `binds ${fault.binding} to ${fault.target}, which is no Worker of this project.`;
}

/** One fault as a whole sentence, the Worker included — a fault's `detail` in `--json` and in the exit's list. */
export function serviceBindingDetail(fault: ServiceBindingFault): string {
  return fault.kind === "loop" ? describeServiceBinding(fault) : `${fault.worker} ${describeServiceBinding(fault)}`;
}

/**
 * The command that rights a fault, or `null` where the remedy is a choice: which binding of a loop goes, or
 * whether a kit Worker that is not deployed comes back. A binding to nothing is unbound.
 */
export function serviceBindingFix(fault: ServiceBindingFault): Command | null {
  if (fault.kind !== "missing-target" || fault.binding === null) return null;
  return pithyCommand("worker unbind", { flags: { "--from": fault.worker, "--binding": fault.binding } });
}

/** What rights a fault, as the sentence under its line: the command where there is one, and the choice where not. */
export function serviceBindingRemedy(fault: ServiceBindingFault): string {
  const fix = serviceBindingFix(fault);
  if (fix) return `Run ${fix}.`;
  const unbind = commandName("worker unbind");
  if (fault.kind === "loop") return `Run ${unbind} for one binding in that path.`;
  const named = fault.environments?.join(" and ");
  const orUnbind = `or unbind ${fault.binding} with ${unbind}.`;
  if (fault.kind === "unneeded" || fault.host === "own") {
    const { kind, host, environments } = fault as KitHostAbsence;
    return `${absenceRemedy({ kind, host, environments }, fault.worker, fault.target ?? "")}, ${orUnbind}`;
  }
  return named === undefined
    ? `Add ${fault.target} back, ${orUnbind}`
    : `Add ${fault.target} to ${named} too, ${orUnbind}`;
}
