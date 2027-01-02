// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import type { CliAuditEvent } from "../audit/cliAudit";
import { DEPLOY_STAMP_VAR, KIT_HOST_VAR, UNFINISHED_STAMP } from "../provision/deployStamp";
import { type FakeLeftoverAccount, fakeLeftoverAccount } from "../test-utils/leftoverAccount";
import { type LeftoverHostRemoval, removeLeftoverHost } from "./leftoverHost";

/** A kit Worker the config no longer needs, looked for and deleted by its exact names. */

const SCRIPT = "acme-prod-leaderboard";
const WORKFLOW = "acme-prod-leaderboard-rank";
const LIVE = { workers: [SCRIPT], workflows: [{ name: WORKFLOW, script_name: SCRIPT }] };

function remove(cf: FakeLeftoverAccount, options: Partial<LeftoverHostRemoval> = {}) {
  return removeLeftoverHost({
    label: { capability: "leaderboard" },
    script: SCRIPT,
    workflows: [WORKFLOW],
    env: "prod",
    on: cf.on,
    ...options,
  });
}

describe("removeLeftoverHost", () => {
  test("nothing on the account is nothing to say", async () => {
    const cf = fakeLeftoverAccount();
    expect(await remove(cf)).toBeUndefined();
    expect(cf.deleted).toEqual([]);
  });

  test("deletes the Workflow, then the Worker, records both, and a second run finds nothing", async () => {
    const cf = fakeLeftoverAccount(LIVE);
    const events: CliAuditEvent[] = [];
    const audit = async (event: CliAuditEvent) => void events.push(event);
    expect(await remove(cf, { audit })).toEqual({
      capability: "leaderboard",
      worker: SCRIPT,
      outcome: "deleted",
      reason: `The config no longer needs it. Its Workflow goes with it: ${WORKFLOW}.`,
    });
    expect(cf.deleted).toEqual([`workflow ${WORKFLOW}`, `worker ${SCRIPT}`]);
    expect(events.map((event) => [event.action, event.resourceId, event.environment])).toEqual([
      ["leaderboard/workflow_deleted", WORKFLOW, "prod"],
      ["leaderboard/worker_removed", SCRIPT, "prod"],
    ]);
    expect(await remove(cf, { audit })).toBeUndefined();
    expect(cf.deleted).toHaveLength(2);
  });

  test("leaves every other name alone, and a Workflow of the same name another script hosts", async () => {
    const cf = fakeLeftoverAccount({
      workers: [SCRIPT, "acme-staging-leaderboard", "acme-prod-two---leaderboard", "other-prod-leaderboard"],
      workflows: [
        { name: WORKFLOW, script_name: "somebody-elses" },
        { name: "acme-prod-leaderboard-mine", script_name: SCRIPT },
        { name: "acme-staging-leaderboard-rank", script_name: "acme-staging-leaderboard" },
      ],
    });
    expect(await remove(cf)).toMatchObject({ outcome: "deleted", reason: "The config no longer needs it." });
    expect(cf.deleted).toEqual([`worker ${SCRIPT}`]);
  });

  test("a Workflow whose script is gone is left alone: nothing proves whose it was", async () => {
    const cf = fakeLeftoverAccount({ workflows: LIVE.workflows });
    expect(await remove(cf)).toBeUndefined();
    expect(cf.deleted).toEqual([]);
  });

  test.each<[string, Record<string, string>]>([
    ["with no vars", {}],
    ["an app deploy stamped", { [DEPLOY_STAMP_VAR]: "0123456789abcdef0123456789abcdef" }],
    ["an app deploy left unfinished", { [DEPLOY_STAMP_VAR]: UNFINISHED_STAMP }],
    ["that runs the rank Workflow itself", { LEADERBOARD_CONFIG: "{}", ENVIRONMENT: "prod" }],
    ["another capability's Worker", { [KIT_HOST_VAR]: "email" }],
  ])("a script of the name %s is never touched, nor its Workflow, and nothing is said", async (_case, vars) => {
    const cf = fakeLeftoverAccount({ others: { [SCRIPT]: vars }, workflows: LIVE.workflows });
    expect(await remove(cf)).toBeUndefined();
    expect(await remove(cf, { dryRun: true })).toBeUndefined();
    expect(cf.deleted).toEqual([]);
  });

  test("a retry after the Worker's deletion failed still knows the host, and finishes", async () => {
    const failures = { deleteWorker: new InternalError({ message: "Refused." }) as Error | undefined };
    const cf = fakeLeftoverAccount(LIVE, failures as never);
    expect(await remove(cf)).toMatchObject({ outcome: "failed" });
    failures.deleteWorker = undefined;
    expect(await remove(cf)).toMatchObject({ outcome: "deleted", reason: "The config no longer needs it." });
    expect(cf.deleted).toEqual([`workflow ${WORKFLOW}`, `worker ${SCRIPT}`]);
  });

  test.each(["getWorkerVars", "listWorkflows"] as const)(
    "a %s that fails is a failed row, and deletes nothing",
    async (seam) => {
      const cf = fakeLeftoverAccount(LIVE, { [seam]: new InternalError({ message: "The account did not answer." }) });
      expect(await remove(cf)).toEqual({
        capability: "leaderboard",
        worker: SCRIPT,
        outcome: "failed",
        reason:
          "The config does not need this Worker, and the account did not say whether one is deployed. The account did not answer.",
      });
      expect(cf.deleted).toEqual([]);
    },
  );

  test("a Workflow deletion that fails is a failed row, and nothing is gone", async () => {
    const cf = fakeLeftoverAccount(LIVE, { deleteWorkflow: new InternalError({ message: "Refused." }) });
    expect(await remove(cf)).toMatchObject({
      outcome: "failed",
      reason: "The config no longer needs it, and it was not deleted. Refused.",
    });
    expect(cf.deleted).toEqual([]);
  });

  test("a Worker deletion refused after its Workflow went says what was deleted and what is left", async () => {
    const cf = fakeLeftoverAccount(LIVE, { deleteWorker: new InternalError({ message: "Refused." }) });
    expect(await remove(cf)).toMatchObject({
      worker: SCRIPT,
      outcome: "failed",
      reason: `The config no longer needs it, and only part of it was deleted. Deleted: the ${WORKFLOW} Workflow. Not deleted: the ${SCRIPT} Worker. Refused.`,
    });
    expect(cf.deleted).toEqual([`workflow ${WORKFLOW}`]);
  });

  test("a second Workflow that is refused leaves itself and the Worker, and the row names both", async () => {
    const second = `${WORKFLOW}-two`;
    const cf = fakeLeftoverAccount({
      workers: [SCRIPT],
      workflows: [...LIVE.workflows, { name: second, script_name: SCRIPT }],
    });
    const { deleteWorkflow } = cf.on.workflows;
    cf.on.workflows.deleteWorkflow = async (name) => {
      if (name === second) throw new InternalError({ message: "Refused." });
      return deleteWorkflow(name);
    };
    expect(await remove(cf, { workflows: [WORKFLOW, second] })).toMatchObject({
      outcome: "failed",
      reason: `The config no longer needs it, and only part of it was deleted. Deleted: the ${WORKFLOW} Workflow. Not deleted: the ${second} Workflow, the ${SCRIPT} Worker. Refused.`,
    });
  });

  test("an account nothing vouches for is never deleted from", async () => {
    const cf = fakeLeftoverAccount(LIVE, {}, "ambient");
    expect(await remove(cf)).toMatchObject({ worker: SCRIPT, outcome: "failed" });
    expect(cf.deleted).toEqual([]);
    // With nothing there, there is nothing to refuse.
    expect(await remove(fakeLeftoverAccount({}, {}, "ambient"))).toBeUndefined();
  });

  test("a dry run names what it would delete, and deletes nothing", async () => {
    const cf = fakeLeftoverAccount(LIVE);
    expect(await remove(cf, { dryRun: true })).toEqual({
      deletion: {
        capability: "leaderboard",
        worker: SCRIPT,
        workflows: [WORKFLOW],
        reason: `The config no longer needs it. Its Workflow goes with it: ${WORKFLOW}.`,
      },
    });
    expect(cf.deleted).toEqual([]);
  });
});
