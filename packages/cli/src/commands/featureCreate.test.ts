// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PreconditionFailedError } from "@pithy-sh/core/src/error/pithyError";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { CreateReport } from "../feature/create";
import { expectConforms, runCaptured } from "../test-utils/payloadContract";

/**
 * **`pithy feature create` says that a worktree resolves packages from the main checkout, and how to check a
 * dependency change without it.** The worktree, the ports and the backend are stubbed by the report
 * `createFeature` returns, so what runs is the command's own body.
 */

const WORKTREE = "/home/you/acme/.worktrees/12-media-cli";

const lakehouse = vi.hoisted(() => ({ calls: [] as string[], room: undefined as Error | undefined }));
vi.mock("../lakehouse/feature", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lakehouse/feature")>()),
  assertFeatureLakehouseRoom: async (dir: string) => {
    lakehouse.calls.push(`room ${dir}`);
    if (lakehouse.room !== undefined) throw lakehouse.room;
  },
  provisionFeatureLakehouse: async (options: { projectDir: string; issue: string; slug: string }) => {
    lakehouse.calls.push(`provision ${options.projectDir} ${options.issue} ${options.slug}`);
    return [
      {
        lakehouse: "analytics",
        bucket: "acme-f12-media-cli--lakehouse-analytics-r2",
        tables: [{ table: "pageViews", tableName: "page_views__0badf00d" }],
      },
    ];
  },
}));

vi.mock("../feature/slugBudget", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../feature/slugBudget")>()),
  assertFeatureSlugFitsProject: async () => {},
}));
vi.mock("../feature/create", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../feature/create")>()),
  createFeature: async (): Promise<CreateReport> => {
    lakehouse.calls.push("create");
    return {
      command: "feature.create",
      branch: "feature/12-media-cli",
      worktree: WORKTREE,
      worktreeCreated: true,
      base: null,
      dev: {
        version: 1,
        branch: "feature/12-media-cli",
        ports: { index: 1, base: 8807, size: 20 },
        workers: {},
      },
    };
  },
}));
vi.mock("../feature/worktree", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../feature/worktree")>()),
  mainRepoRoot: async () => "/home/you/acme",
}));

afterEach(() => {
  vi.restoreAllMocks();
  lakehouse.calls.length = 0;
  lakehouse.room = undefined;
});

describe("pithy feature create", () => {
  test("warns that the worktree falls back to the checkout's node_modules, with the isolated check", async () => {
    const text = (await runCaptured("feature create", ["media-cli", "--issue", "12"])).join("");
    expect(text).toContain(
      "A package this worktree's node_modules lacks resolves from /home/you/acme/node_modules, so a dependency change can pass here and fail on a clean install. Verify one outside the checkout:\n",
    );
    expect(text).toContain(`  dir="$(mktemp -d)" && cp -R ${WORKTREE} "$dir" && cd "$dir/12-media-cli"\n`);
    expect(text).toContain("  npm ci\n");
    expect(text.indexOf("Verify one outside the checkout")).toBeLessThan(text.indexOf("Done."));
  });

  test("leaves the warning out of --json", async () => {
    const text = (await runCaptured("feature create", ["media-cli", "--issue", "12", "--json"])).join("");
    expect(text).not.toContain("node_modules");
  });

  test("by default touches no lakehouse resource: the feature uses the local store", async () => {
    await runCaptured("feature create", ["media-cli", "--issue", "12", "--json"]);
    expect(lakehouse.calls).toEqual(["create"]);
  });

  test("--lakehouse counts the account's streams before anything is created, then provisions in the worktree", async () => {
    const text = (await runCaptured("feature create", ["media-cli", "--issue", "12", "--lakehouse", "--json"])).join(
      "",
    );
    expect(lakehouse.calls).toEqual([`room ${process.cwd()}`, "create", `provision ${WORKTREE} 12 media-cli`]);
    await expectConforms("feature create", text);
    expect(JSON.parse(text).lakehouses).toEqual([
      {
        lakehouse: "analytics",
        bucket: "acme-f12-media-cli--lakehouse-analytics-r2",
        tables: [{ table: "pageViews", tableName: "page_views__0badf00d" }],
      },
    ]);
  });

  test("--lakehouse refused for the account's streams creates nothing", async () => {
    lakehouse.room = new PreconditionFailedError({
      message: "The account holds 19 streams and this feature needs 2 more. An account holds 20.",
    });
    const exit = vi.spyOn(process, "exit").mockImplementation((() => {
      throw new Error("exited");
    }) as never);
    await runCaptured("feature create", ["media-cli", "--issue", "12", "--lakehouse", "--json"]).catch(() => undefined);
    expect(exit).toHaveBeenCalledWith(3);
    expect(lakehouse.calls).toEqual([`room ${process.cwd()}`]);
  });
});
