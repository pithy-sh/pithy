// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { runCommand } from "citty";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { DestroyReport } from "../feature/destroy";
import type { FeatureLakehouseTeardown } from "../lakehouse/feature";
import { captureStdout, commandAt, expectConforms } from "../test-utils/payloadContract";

/**
 * `pithy feature destroy` when R2 keeps a `--lakehouse` feature's bucket. The teardown itself is each module's own
 * and its own tests'; here it is replaced by what it reports, so what runs is the command's body: the lakehouse step
 * first, the rest of the teardown after it, and how a kept bucket is written and exited on.
 */

const BRANCH = "feature/12-media-cli";
const BUCKET = "acme-f12-media-cli--lakehouse-analytics-r2";

const state = vi.hoisted(() => ({
  lakehouse: { deleted: [], kept: [] } as FeatureLakehouseTeardown,
  destroyed: 0,
}));

vi.mock("../feature/identity", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../feature/identity")>()),
  branchIdentityWithoutWorkers: async () => ({
    branch: BRANCH,
    issue: "12",
    slug: "media-cli",
    project: "acme",
    spelled: "12",
  }),
  featureWorkerSet: async () => [],
}));
vi.mock("../feature/worktree", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../feature/worktree")>()),
  featureWorktree: async () => ({ dir: "/home/you/acme/.worktrees/12-media-cli", present: true }),
}));
vi.mock("../project/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../project/config")>()),
  projectCloudflareAccount: async () => null,
}));
vi.mock("../cloudflare/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../cloudflare/config")>()),
  cloudflareEnv: () => ({ CLOUDFLARE_ACCOUNT_ID: "acct", CLOUDFLARE_API_TOKEN: "token" }),
  cloudflareAccountConfirmation: () => undefined,
}));
vi.mock("../cloudflare/clients", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../cloudflare/clients")>()),
  cloudflareClients: async () => ({}),
  cloudflareWorkflows: async () => ({}),
}));
vi.mock("../provision/resources", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../provision/resources")>()),
  cloudflareProvisioners: () => ({}),
  cloudflareWorkerScripts: () => ({}),
  cloudflareWorkflowDefinitions: () => ({}),
  cloudflareFeatureRepos: () => ({}),
}));
vi.mock("../capabilities/vectorProvisioner", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../capabilities/vectorProvisioner")>()),
  cloudflareFeatureIndexes: () => ({}),
}));
vi.mock("../audit/cliAudit", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../audit/cliAudit")>()),
  createCliAudit: async () => async () => {},
}));
vi.mock("../lakehouse/feature", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lakehouse/feature")>()),
  destroyFeatureLakehouse: async () => state.lakehouse,
}));
vi.mock("../feature/destroy", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../feature/destroy")>()),
  destroyFeature: async (): Promise<DestroyReport> => {
    state.destroyed += 1;
    return {
      command: "feature.destroy",
      deleted: [{ kind: "d1", name: "acme-f12-media-cli--db", id: "d1-1" }],
      remote: true,
      portsFreed: true,
      branch: BRANCH,
      worktreePruned: true,
      branchDeleted: false,
      manifestRead: true,
      manifestPath: "/home/you/acme/.worktrees/12-media-cli/.pithy-feature.json",
    };
  },
}));

class Exited extends Error {
  constructor(readonly code: number | undefined) {
    super(`exit ${code}`);
  }
}

let stderr: string[];

beforeEach(() => {
  state.destroyed = 0;
  stderr = [];
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    throw new Exited(code);
  }) as never);
  vi.spyOn(process.stderr, "write").mockImplementation(((chunk: string) => {
    stderr.push(String(chunk));
    return true;
  }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const deletedStream = { kind: "lakehouse" as const, name: BUCKET, id: "stream-1" };

async function run(args: readonly string[]): Promise<{ stdout: string[]; exit: number | undefined }> {
  const stdout = captureStdout();
  let exit: number | undefined;
  try {
    await runCommand(await commandAt("feature destroy"), { rawArgs: [...args] });
  } catch (error) {
    if (!(error instanceof Exited)) throw error;
    exit = error.code;
  }
  return { stdout, exit };
}

describe("pithy feature destroy with a bucket R2 keeps", () => {
  test("tears everything else down, then exits non-zero naming the bucket and the rerun", async () => {
    state.lakehouse = { deleted: [deletedStream], kept: [{ kind: "r2", name: BUCKET, id: BUCKET }] };
    const { stdout, exit } = await run([]);
    const text = stdout.join("");
    expect(text).toContain(`Deleted stream-1 in ${BUCKET}.`);
    expect(text).toContain(`Kept ${BUCKET}.`);
    expect(text).not.toContain(`Deleted ${BUCKET}.`);
    expect(text).not.toContain("Done.");
    expect(state.destroyed).toBe(1);
    expect(exit).toBe(3);
    const error = stderr.join("");
    expect(error).toContain(BUCKET);
    expect(error).toContain("after a day, once R2 runs the rule");
    expect(error).toContain("pithy feature destroy");
    expect(error).toContain(`--branch ${BRANCH}`);
  });

  test("--json lists the bucket as kept, not deleted, and conforms", async () => {
    state.lakehouse = { deleted: [deletedStream], kept: [{ kind: "r2", name: BUCKET, id: BUCKET }] };
    const { stdout: captured, exit } = await run(["--json"]);
    expect(exit).toBe(3);
    const line = captured.join("").trim();
    const document = JSON.parse(line) as {
      deletedResources: { kind: string; name: string }[];
      keptResources: unknown;
    };
    expect(document.keptResources).toEqual([{ kind: "r2", name: BUCKET, id: BUCKET, reason: "incomplete-upload" }]);
    expect(document.deletedResources.some((resource) => resource.kind === "r2")).toBe(false);
    expect(document.deletedResources.map((resource) => resource.kind)).toEqual(["lakehouse", "d1"]);
    await expectConforms("feature destroy", `${line}\n`);
    expect(JSON.parse(stderr.join("").trim()).error.code).toBe("core/precondition_failed");
  });

  test("a run that keeps nothing exits 0 and writes no keptResources", async () => {
    state.lakehouse = { deleted: [{ kind: "r2", name: BUCKET, id: BUCKET }], kept: [] };
    const { stdout: captured, exit } = await run(["--json"]);
    expect(exit).toBeUndefined();
    const document = JSON.parse(captured.join("").trim()) as Record<string, unknown>;
    expect("keptResources" in document).toBe(false);
  });
});
