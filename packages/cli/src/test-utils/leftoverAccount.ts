// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { LeftoverAccount } from "../project/leftoverHost";
import { KIT_HOST_VAR } from "../provision/deployStamp";

/** One account holding the Workers and Workflows named, and what was deleted from it, in order. */
export interface FakeLeftoverAccount {
  on: LeftoverAccount;
  /** `worker <name>` or `workflow <name>`, in the order each was deleted. */
  deleted: string[];
}

/** What the account holds. */
export interface FakeAccountContents {
  /** Scripts the kit deployed as leaderboard's own Worker. */
  workers?: readonly string[];
  /** Every other script, by name, with the plain-text vars it carries. */
  others?: Readonly<Record<string, Record<string, string>>>;
  workflows?: readonly { name: string; script_name: string }[];
}

/** The calls a case makes fail, each with what it throws. */
export type FakeAccountFailures = Partial<
  Record<"getWorkerVars" | "deleteWorker" | "listWorkflows" | "deleteWorkflow", Error>
>;

/** An account a deploy looks for leftover hosts on, stateful, so a second run sees what the first deleted. */
export function fakeLeftoverAccount(
  contents: FakeAccountContents = {},
  failures: FakeAccountFailures = {},
  confirmation: LeftoverAccount["account"]["confirmation"] = "pinned",
): FakeLeftoverAccount {
  const workers = new Map<string, Record<string, string>>([
    ...(contents.workers ?? []).map((name) => [name, { [KIT_HOST_VAR]: "leaderboard" }] as const),
    ...Object.entries(contents.others ?? {}),
  ]);
  const workflows = new Map((contents.workflows ?? []).map((one) => [one.name, one.script_name]));
  const deleted: string[] = [];
  const failing = (call: keyof FakeAccountFailures): void => {
    const error = failures[call];
    if (error) throw error;
  };
  return {
    deleted,
    on: {
      account: { accountId: "acc", confirmation },
      workers: {
        getWorkerVars: async (name) => {
          failing("getWorkerVars");
          return workers.get(name) ?? null;
        },
        deleteWorker: async (name) => {
          failing("deleteWorker");
          workers.delete(name);
          deleted.push(`worker ${name}`);
        },
      },
      workflows: {
        listWorkflows: async () => {
          failing("listWorkflows");
          return [...workflows].map(([name, script_name]) => ({ name, script_name }) as never);
        },
        deleteWorkflow: async (name) => {
          failing("deleteWorkflow");
          if (!workflows.delete(name)) return false;
          deleted.push(`workflow ${name}`);
          return true;
        },
      },
    },
  };
}
