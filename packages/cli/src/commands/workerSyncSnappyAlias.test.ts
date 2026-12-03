// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "comment-json";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { SNAPPY_STAND_IN } from "../lakehouse/snappyAlias";
import { scaffoldProject } from "../project/scaffold";
import { linkKitPackages } from "../test-utils/linkKit";
import { expectConforms, runCaptured } from "../test-utils/payloadContract";

/** A Worker composing one lakehouse, scheduling or not. `secrets` stands in for the capability lakehouse needs. */
const config = (schedules: boolean): string => `import { pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { defineLakehouse, lakehouse } from "@pithy-sh/lakehouse/src/index";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews], schedules: ${schedules} });

export default {
  capabilities: [defineCapability({ name: "secrets", requiredBindings: [] }), lakehouse({ lakehouses: [analytics] })],
};
`;

let dir: string;
let worker: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "pithy-worker-sync-snappy-"));
  await scaffoldProject({ targetDir: dir, appName: "replay", worker: "api" });
  await linkKitPackages(dir, ["core", "basin", "lakehouse"]);
  worker = join(dir, "apps", "api");
  vi.spyOn(process, "cwd").mockReturnValue(dir);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const alias = async (): Promise<unknown> =>
  (parse(await readFile(join(worker, "wrangler.jsonc"), "utf8")) as unknown as { alias?: Record<string, unknown> })
    .alias?.hysnappy;

describe("pithy worker sync writes icebird's hysnappy alias for a Worker whose lakehouse schedules", () => {
  test("writes it, reports it, and changes nothing on a second run", async () => {
    await writeFile(join(worker, "pithy.config.ts"), config(true));
    const first = await runCaptured("worker sync", ["--worker", "api", "--json"]);
    await expectConforms("worker sync", first);
    expect((JSON.parse(first.join("")) as { snappyAlias: string }).snappyAlias).toBe("written");
    expect(await alias()).toBe(SNAPPY_STAND_IN);

    const second = await runCaptured("worker sync", ["--worker", "api", "--json"]);
    expect((JSON.parse(second.join("")) as { snappyAlias: string }).snappyAlias).toBe("unchanged");
  });

  test("removes it from a Worker whose lakehouse no longer schedules", async () => {
    await writeFile(join(worker, "pithy.config.ts"), config(false));
    const path = join(worker, "wrangler.jsonc");
    const wrangler = parse(await readFile(path, "utf8")) as unknown as Record<string, unknown>;
    await writeFile(path, JSON.stringify({ ...wrangler, alias: { hysnappy: SNAPPY_STAND_IN } }));
    const run = await runCaptured("worker sync", ["--worker", "api", "--json"]);
    expect((JSON.parse(run.join("")) as { snappyAlias: string }).snappyAlias).toBe("removed");
    expect(await alias()).toBeUndefined();
  });
});
