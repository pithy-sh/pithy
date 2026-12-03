// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { ResolvedWorker } from "../project/workerScope";
import {
  assertSnappyAliasesDeployable,
  checkSnappyAliases,
  composesSchedulingLakehouse,
  describeMissingSnappyAlias,
  missingSnappyAliases,
  reconcileSnappyAlias,
  SNAPPY_STAND_IN,
  snappyAliasFix,
} from "./snappyAlias";

const scheduling = lakehouse({
  lakehouses: [defineLakehouse({ name: "analytics", tables: [pageViews], schedules: true })],
}) as Capability;
const plain = lakehouse({ lakehouses: [defineLakehouse({ name: "analytics", tables: [pageViews] })] }) as Capability;

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "pithy-snappy-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function wrangler(config: unknown): Promise<void> {
  await writeFile(join(dir, "wrangler.jsonc"), JSON.stringify(config));
}

async function aliasOf(): Promise<unknown> {
  return (JSON.parse(await readFile(join(dir, "wrangler.jsonc"), "utf8")) as { alias?: unknown }).alias;
}

function worker(capabilities: Capability[]): ResolvedWorker {
  return { name: "api", dir, capabilities, config: { capabilities }, target: {} } as unknown as ResolvedWorker;
}

describe("composesSchedulingLakehouse", () => {
  test("is true only for a Worker composing a lakehouse with schedules: true", () => {
    expect(composesSchedulingLakehouse([scheduling])).toBe(true);
    expect(composesSchedulingLakehouse([plain])).toBe(false);
    expect(composesSchedulingLakehouse([])).toBe(false);
  });
});

describe("reconcileSnappyAlias", () => {
  test("writes the alias for a scheduling Worker, once, keeping every other alias", async () => {
    await wrangler({ name: "api", alias: { other: "./other" } });
    expect(await reconcileSnappyAlias({ workerDir: dir, needed: true })).toBe("written");
    expect(await aliasOf()).toEqual({ other: "./other", hysnappy: SNAPPY_STAND_IN });
    expect(await reconcileSnappyAlias({ workerDir: dir, needed: true })).toBe("unchanged");
  });

  test("removes it once no lakehouse schedules, and leaves an alias the adopter pointed elsewhere", async () => {
    await wrangler({ name: "api", alias: { hysnappy: SNAPPY_STAND_IN } });
    expect(await reconcileSnappyAlias({ workerDir: dir, needed: false })).toBe("removed");
    expect(await aliasOf()).toBeUndefined();
    await wrangler({ name: "api", alias: { hysnappy: "./mine" } });
    expect(await reconcileSnappyAlias({ workerDir: dir, needed: false })).toBe("unchanged");
    expect(await aliasOf()).toEqual({ hysnappy: "./mine" });
  });

  test("a Worker with no wrangler.jsonc has nothing to reconcile", async () => {
    expect(await reconcileSnappyAlias({ workerDir: dir, needed: true })).toBe("unchanged");
  });
});

describe("the doctor and deploy checks", () => {
  test("find a scheduling Worker without the alias, and name the fix", async () => {
    await wrangler({ name: "api" });
    const missing = await missingSnappyAliases([worker([scheduling])]);
    expect(missing).toEqual([{ worker: "api", dir }]);
    expect(String(snappyAliasFix(missing[0] as (typeof missing)[number]))).toMatch(/worker sync --worker /);
    expect(describeMissingSnappyAlias(missing[0] as (typeof missing)[number])).toMatch(/does not alias hysnappy/);
    expect(await checkSnappyAliases(dir, async () => [worker([scheduling])])).toEqual({ state: "missing", missing });
    expect(await checkSnappyAliases(dir, async () => [worker([plain])])).toEqual({
      state: "not-composed",
      missing: [],
    });
    await reconcileSnappyAlias({ workerDir: dir, needed: true });
    expect(await checkSnappyAliases(dir, async () => [worker([scheduling])])).toEqual({ state: "ok", missing: [] });
  });

  test("deploy refuses a scheduling Worker without the alias, naming the fix", async () => {
    await wrangler({ name: "api" });
    let thrown: unknown;
    try {
      await assertSnappyAliasesDeployable(dir, "staging", async () => [worker([scheduling])]);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(PithyError);
    expect((thrown as PithyError).payload.message).toMatch(/api composes a lakehouse with schedules: true/);
    expect((thrown as PithyError).payload.action).toMatch(/worker sync --worker/);
    await reconcileSnappyAlias({ workerDir: dir, needed: true });
    await expect(
      assertSnappyAliasesDeployable(dir, "staging", async () => [worker([scheduling])]),
    ).resolves.toBeUndefined();
    await expect(
      assertSnappyAliasesDeployable(dir, "staging", async () => Promise.reject(new Error("no config"))),
    ).resolves.toBeUndefined();
  });
});
