// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { CloudflareClients } from "@pithy-sh/cloudflare/src/client/clients";
import type { CloudflareWorkflowsClient } from "@pithy-sh/cloudflare/src/workflows/workflowsClient";
import { sentenceOf } from "@pithy-sh/core/src/error/pithyError";
import type { CliAuditEmit } from "../audit/cliAudit";
import { deleteHostWorkflows } from "../capabilities/hostWorkflows";
import { type ConfirmedAccount, unconfirmedAccount } from "../cloudflare/accountAnswer";
import { KIT_HOST_VAR } from "../provision/deployStamp";
import { AUDIT_RESOURCE_TYPE } from "../provision/resources";
import type { KitWorkerDeploy, PlannedKitDeletion } from "./deployKit";

/** The account a leftover host is looked for on, and deleted from. */
export interface LeftoverAccount {
  /** The account, and what vouches for it. An unconfirmed one is never deleted from. */
  account: ConfirmedAccount;
  workers: Pick<ReturnType<CloudflareClients["workers"]>, "getWorkerVars" | "deleteWorker">;
  workflows: Pick<CloudflareWorkflowsClient, "listWorkflows" | "deleteWorkflow">;
}

/** One host the composition no longer needs, by the exact names a deploy gave it. */
export interface LeftoverHostRemoval {
  /** The capability, and the Worker it was the own host of. */
  label: Pick<KitWorkerDeploy, "capability" | "owner">;
  /** The host's script name in this environment. */
  script: string;
  /** The host's Workflow names in this environment. */
  workflows: readonly string[];
  env: string;
  on: LeftoverAccount;
  /** Look, and delete nothing. */
  dryRun?: boolean;
  /** One event per Worker and Workflow deleted. Omitted, nothing is recorded. */
  audit?: CliAuditEmit;
}

/**
 * **Delete a kit Worker the configuration no longer needs, and its Workflows.** `undefined` when the account holds no
 * script of the name, or one that is not this host: there is nothing to do and nothing to say.
 *
 * **A name proves nothing.** An app Worker's old script can hold this one after a rename or a removal, live and serving,
 * and can host the same Workflow. Only {@link KIT_HOST_VAR} naming this capability, read off the deployed script, makes
 * it the kit's to delete. It goes with the script, so it outlives a deletion that stopped after the Workflows.
 *
 * Only the names handed in are ever deleted, and a Workflow only when this exact script hosts it. Workflows first,
 * because deleting a Worker leaves its Workflows registered. A lookup that fails is a `failed` row, never an absence,
 * and so is a deletion that fails partway: the row names what went and what did not, and the next run finds the rest.
 * Cloudflare refuses to delete a Worker another still binds, and the deletion is not forced, so that binding keeps it.
 */
export async function removeLeftoverHost(
  removal: LeftoverHostRemoval,
): Promise<KitWorkerDeploy | { deletion: PlannedKitDeletion } | undefined> {
  const { label, script, env, on } = removal;
  let hosted: string[];
  try {
    const vars = await on.workers.getWorkerVars(script);
    if (vars?.[KIT_HOST_VAR] !== label.capability) return undefined;
    hosted = (await on.workflows.listWorkflows())
      .filter((one) => one.script_name === script && removal.workflows.includes(one.name))
      .map((one) => one.name);
  } catch (error) {
    const reason = `The config does not need this Worker, and the account did not say whether one is deployed. ${sentenceOf(error)}`;
    return { ...label, worker: script, outcome: "failed", reason };
  }

  const workerLabel = `the ${script} Worker`;
  const workflowLabel = (name: string) => `the ${name} Workflow`;
  const wanted = [...hosted.map(workflowLabel), workerLabel];
  const settled = new Set<string>();
  const gone: string[] = [];
  try {
    if (on.account.confirmation === "ambient") throw unconfirmedAccount(on.account.accountId, workerLabel);
    const reason = `The config no longer needs it.${hosted.length > 0 ? ` Its Workflow goes with it: ${hosted.join(", ")}.` : ""}`;
    if (removal.dryRun) {
      return { deletion: { ...label, worker: script, workflows: hosted, reason } };
    }
    const audit = removal.audit ?? (async () => {});
    await deleteHostWorkflows({
      workflows: {
        // Counted as each one answers, so a later failure still knows what went.
        deleteWorkflow: async (name) => {
          const existed = await on.workflows.deleteWorkflow(name);
          settled.add(workflowLabel(name));
          if (existed) gone.push(workflowLabel(name));
          return existed;
        },
      },
      account: on.account,
      capability: label.capability,
      env,
      names: hosted,
      audit,
    });
    await on.workers.deleteWorker(script);
    settled.add(workerLabel);
    gone.push(workerLabel);
    await audit({
      environment: env,
      action: `${label.capability}/worker_removed`,
      outcome: "success",
      severity: "warning",
      resourceType: AUDIT_RESOURCE_TYPE.worker,
      resourceId: script,
    });
    return { ...label, worker: script, outcome: "deleted", reason };
  } catch (error) {
    const left = wanted.filter((one) => !settled.has(one));
    const remains = left.length > 0 ? ` Not deleted: ${left.join(", ")}.` : "";
    const progress =
      gone.length > 0
        ? `${left.length > 0 ? ", and only part of it was deleted" : ""}. Deleted: ${gone.join(", ")}.${remains}`
        : ", and it was not deleted.";
    const reason = `The config no longer needs it${progress} ${sentenceOf(error)}`;
    return { ...label, worker: script, outcome: "failed", reason };
  }
}
