// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { createCutoverProbe } from "@pithy-sh/basin/src/sync/cutover";
import { pageViews, pageViewsDaily } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { afterEach, describe, expect, test } from "vitest";
import type { ResolvedWorker } from "../project/workerScope";
import {
  assertFeatureLakehouseRoom,
  destroyFeatureLakehouse,
  type FeatureLakehouseDeps,
  isFeatureLakehouseBucket,
  provisionFeatureLakehouse,
} from "./feature";
import { composedLakehouses, type LakehouseModule } from "./project";

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, pageViewsDaily] });
const workers = [
  { name: "api", dir: "/p/apps/api", capabilities: [lakehouse({ lakehouses: [analytics] })] },
] as unknown as ResolvedWorker[];

async function workspaceLakehouse(): Promise<LakehouseModule> {
  const modules = await Promise.all([
    import("@pithy-sh/lakehouse/src/provision/feature"),
    import("@pithy-sh/lakehouse/src/provision/sync"),
    import("@pithy-sh/lakehouse/src/lock/lockfile"),
  ]);
  return Object.assign({}, ...modules) as LakehouseModule;
}

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

function harness() {
  const account = fakeAccount();
  const buckets = new Map<string, number>();
  const disabled: string[] = [];
  const tokens = new Set<string>();
  const uploads = new Set<string>();
  const expiring: string[] = [];
  const marked = new Set<string>();
  const catalogsDisabled: string[] = [];
  const bucketOps = {
    emptyBucket: async (name: string) => {
      const held = buckets.get(name);
      if (held === undefined) return 0;
      buckets.set(name, 0);
      return held;
    },
    deleteBucket: async (name: string) => {
      if (uploads.has(name)) return "not_empty" as const;
      return buckets.delete(name) ? ("deleted" as const) : ("missing" as const);
    },
    expireIncompleteUploads: async (name: string) => {
      expiring.push(name);
      marked.add(name);
    },
  };
  const deps: FeatureLakehouseDeps = {
    r2Permitted: () => true,
    buckets: async () => ({
      ...bucketOps,
      listBuckets: async () => [...buckets.keys(), "shop-f1087-local-dev--lakehouse-analytics-r2", "unrelated"],
      marked: async (name: string) => marked.has(name),
      disableCatalog: async (name: string) => void catalogsDisabled.push(name),
    }),
    lakehouse: workspaceLakehouse,
    composed: async () => composedLakehouses(workers),
    project: async () => "shop",
    credentials: async () => ({ accountId: ACCOUNT, apiToken: "operator" }),
    seams: async () => ({
      ensureBucket: async (name) => {
        const created = !buckets.has(name);
        buckets.set(name, 3);
        return created;
      },
      catalog: () => ({
        ...createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: account.fetch }),
        disable: async () => void disabled.push("disabled"),
      }),
      pipelines: createPipelinesClient({ accountId: ACCOUNT, token: "operator", fetch: account.fetch }),
      cutover: (bucket) => createCutoverProbe({ accountId: ACCOUNT, bucket, token: "operator", fetch: account.fetch }),
      tokenId: async (name) => (tokens.has(name) ? `id-${name}` : null),
      mintToken: async (name) => {
        tokens.add(name);
        return { id: `id-${name}`, value: `value-${name}` };
      },
      deleteToken: async (name) => void tokens.delete(name),
      ...bucketOps,
    }),
  };
  return { account, buckets, disabled, tokens, uploads, expiring, marked, catalogsDisabled, deps };
}

async function worktree(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "pithy-feature-lakehouse-"));
  dirs.push(dir);
  return dir;
}

const BUCKET_NAME = "shop-f1086-local-dev--lakehouse-analytics-r2";

describe("a --lakehouse feature", () => {
  test("provisions under feature names with a feature lockfile entry, and destroy removes all of it", async () => {
    const harnessed = harness();
    const { account, buckets, disabled, tokens, deps } = harnessed;
    const dir = await worktree();
    const provisioned = await provisionFeatureLakehouse({ projectDir: dir, issue: "1086", slug: "local-dev", deps });
    expect(provisioned).toEqual([
      {
        lakehouse: "analytics",
        bucket: BUCKET_NAME,
        tables: [{ table: "pageViews", tableName: expect.stringMatching(/^page_views__/) }],
      },
    ]);
    const lock = JSON.parse(await readFile(join(dir, "lakehouse.lock.json"), "utf8")) as {
      environments: Record<string, Record<string, { bucket: string }>>;
    };
    expect(Object.keys(lock.environments)).toEqual(["feature"]);
    expect(lock.environments.feature?.analytics?.bucket).toBe(BUCKET_NAME);
    expect(account.streams.size).toBe(1);
    expect([...account.ingested.values()].flat()).toHaveLength(1);
    expect(harnessed.expiring).toEqual([BUCKET_NAME]);
    expect([...tokens].every((name) => name.startsWith("shop-f1086-local-dev--lakehouse-"))).toBe(true);

    const { deleted, kept } = await destroyFeatureLakehouse({
      projectDir: dir,
      lockDir: dir,
      project: "shop",
      issue: "1086",
      slug: "local-dev",
      workers,
      deps,
    });
    expect(kept).toEqual([]);
    expect(deleted.filter((one) => one.kind === "lakehouse")).toHaveLength(3);
    expect(deleted.at(-1)).toEqual({ kind: "r2", name: BUCKET_NAME, id: BUCKET_NAME });
    expect(account.streams.size).toBe(0);
    expect(tokens.size).toBe(0);
    expect(disabled).toEqual(["disabled"]);
    expect(buckets.has(BUCKET_NAME)).toBe(false);
    expect(JSON.parse(await readFile(join(dir, "lakehouse.lock.json"), "utf8"))).toEqual({
      environments: {},
      format: 1,
    });
  });

  test("a bucket a sink left an upload in is kept, never reported deleted, and found by name by a rerun from any checkout", async () => {
    const { buckets, uploads, expiring, catalogsDisabled, deps } = harness();
    const dir = await worktree();
    await provisionFeatureLakehouse({ projectDir: dir, issue: "1086", slug: "local-dev", deps });
    uploads.add(BUCKET_NAME);
    const destroy = (lockDir: string | null) =>
      destroyFeatureLakehouse({
        projectDir: dir,
        lockDir,
        project: "shop",
        issue: "1086",
        slug: "local-dev",
        workers,
        deps,
      });

    const first = await destroy(dir);
    expect(first.kept).toEqual([{ kind: "r2", name: BUCKET_NAME, id: BUCKET_NAME }]);
    expect(first.deleted.filter((one) => one.kind === "lakehouse")).toHaveLength(3);
    expect(first.deleted.some((one) => one.kind === "r2")).toBe(false);
    expect(buckets.has(BUCKET_NAME)).toBe(true);
    expect(expiring.at(-1)).toBe(BUCKET_NAME);
    const lock = JSON.parse(await readFile(join(dir, "lakehouse.lock.json"), "utf8")) as {
      environments: Record<string, unknown>;
    };
    expect(lock.environments).toEqual({});

    // The worktree, and the lockfile in it, are gone by the rerun, and the checkout it runs from may compose no
    // lakehouse at all: the bucket is still found by its name in the account, and nothing is loaded for it.
    await rm(dir, { recursive: true, force: true });
    const rerun = () =>
      destroyFeatureLakehouse({
        projectDir: dir,
        lockDir: null,
        project: "shop",
        issue: "1086",
        slug: "local-dev",
        workers: [],
        deps: {
          ...deps,
          lakehouse: async () => {
            throw new Error("loaded");
          },
        },
      });
    expect(await rerun()).toEqual({ deleted: [], kept: [{ kind: "r2", name: BUCKET_NAME, id: BUCKET_NAME }] });
    expect(buckets.has(BUCKET_NAME)).toBe(true);

    uploads.delete(BUCKET_NAME);
    catalogsDisabled.length = 0;
    expect(await rerun()).toEqual({ deleted: [{ kind: "r2", name: BUCKET_NAME, id: BUCKET_NAME }], kept: [] });
    expect(catalogsDisabled).toEqual([BUCKET_NAME]);
    expect(buckets.has(BUCKET_NAME)).toBe(false);
    expect(buckets.has("shop-f1087-local-dev--lakehouse-analytics-r2")).toBe(false);
    expect(await rerun()).toEqual({ deleted: [], kept: [] });
  });

  test("the sweep leaves this feature's other R2 buckets alone, empty or not, and takes only a bucket it marked", async () => {
    const { buckets, marked, deps } = harness();
    const exports = "shop-f1086-local-dev--lakehouse-exports-r2";
    const owned = "shop-f1086-local-dev--lakehouse---media-r2";
    const leftover = "shop-f1086-local-dev--lakehouse-old-events-r2";
    buckets.set(exports, 5);
    buckets.set(owned, 5);
    buckets.set(leftover, 2);
    marked.add(leftover);
    const result = await destroyFeatureLakehouse({
      projectDir: "/p",
      lockDir: null,
      project: "shop",
      issue: "1086",
      slug: "local-dev",
      workers: [],
      deps: {
        ...deps,
        lakehouse: async () => {
          throw new Error("loaded");
        },
      },
    });
    expect(result).toEqual({ deleted: [{ kind: "r2", name: leftover, id: leftover }], kept: [] });
    expect(buckets.get(exports)).toBe(5);
    expect(buckets.get(owned)).toBe(5);
  });

  test("a project whose tokens carry no R2 permission lists no buckets", async () => {
    const { deps } = harness();
    const listed: string[] = [];
    const result = await destroyFeatureLakehouse({
      projectDir: "/p",
      lockDir: null,
      project: "shop",
      issue: "1086",
      slug: "local-dev",
      workers: [],
      deps: {
        ...deps,
        r2Permitted: undefined,
        buckets: async () => {
          listed.push("listed");
          throw new Error("built");
        },
      },
    });
    expect(result).toEqual({ deleted: [], kept: [] });
    expect(listed).toEqual([]);
  });

  test("a list Cloudflare refuses for want of permission reads as no buckets, and the teardown goes on", async () => {
    const { deps } = harness();
    const refused = Object.assign(new Error("Unauthorized"), {
      status: 403,
      errors: [{ code: 10000, message: "Authentication error" }],
    });
    const result = await destroyFeatureLakehouse({
      projectDir: "/p",
      lockDir: null,
      project: "shop",
      issue: "1086",
      slug: "local-dev",
      workers: [],
      deps: {
        ...deps,
        buckets: async () => ({
          listBuckets: async () =>
            Promise.reject(
              new PithyError(
                {
                  code: "cloudflare/request_failed",
                  status: 502,
                  message: "Cloudflare request failed: list R2 buckets.",
                },
                { cause: refused },
              ),
            ),
          emptyBucket: async () => 0,
          deleteBucket: async () => "deleted" as const,
          expireIncompleteUploads: async () => {},
          marked: async () => true,
          disableCatalog: async () => {},
        }),
      },
    });
    expect(result).toEqual({ deleted: [], kept: [] });
  });

  test("a slug too long to compose a lakehouse bucket owns none, and the teardown goes on", async () => {
    const slug = "a-slug-of-exactly-forty-characters-long-x";
    expect(isFeatureLakehouseBucket("acme", { issue: "12", slug }, `acme-f12-${slug}--lakehouse-a-r2`)).toBe(false);
    const { deps } = harness();
    const result = await destroyFeatureLakehouse({
      projectDir: "/p",
      lockDir: null,
      project: "acme",
      issue: "12",
      slug,
      workers: [],
      deps,
    });
    expect(result).toEqual({ deleted: [], kept: [] });
  });

  test("the bucket name it searches the account for is the one the lakehouse names", async () => {
    const { featureLakehouseNames } = await import("@pithy-sh/lakehouse/src/provision/sync");
    for (const lakehouse of ["analytics", "pageViews", "a"]) {
      const bucket = featureLakehouseNames("shop", { issue: "1086", slug: "local-dev" }, lakehouse).bucket;
      expect(isFeatureLakehouseBucket("shop", { issue: "1086", slug: "local-dev" }, bucket)).toBe(true);
      expect(isFeatureLakehouseBucket("shop", { issue: "1087", slug: "local-dev" }, bucket)).toBe(false);
      expect(isFeatureLakehouseBucket("shop", { issue: "1086", slug: "local" }, bucket)).toBe(false);
    }
    expect(
      isFeatureLakehouseBucket(
        "shop",
        { issue: "1086", slug: "local-dev" },
        "shop-f1086-local-dev--lakehouse---media-r2",
      ),
    ).toBe(false);
    expect(
      isFeatureLakehouseBucket("shop", { issue: "1086", slug: "local-dev" }, "shop-f1086-local-dev--lakehouse-a--b-r2"),
    ).toBe(false);
  });

  test("refuses at the account's stream limit before creating anything", async () => {
    const { account, buckets, deps } = harness();
    const pipelines = createPipelinesClient({ accountId: ACCOUNT, token: "operator", fetch: account.fetch });
    for (let index = 0; index < 20; index += 1) {
      await pipelines.createStream(`other_${index}_stream`, [{ name: "id", type: "string", required: true }]);
    }
    const refused = await assertFeatureLakehouseRoom("/p", { issue: "1086", slug: "local-dev" }, deps).catch(
      (error) => error,
    );
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.message).toBe(
      "The account holds 20 streams and this feature needs 1 more. An account holds 20.",
    );
    expect(buckets.size).toBe(0);
  });

  test("refuses a slug too long for a lakehouse name before creating anything", async () => {
    const { account, buckets, deps } = harness();
    const writesBefore = account.writes().length;
    const slug = "a-slug-long-enough-that-the-lakehouse-bucket-name-passes-its-cap";
    const refused = await assertFeatureLakehouseRoom("/p", { issue: "1086", slug }, deps).catch((error) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect(buckets.size).toBe(0);
    expect(account.writes().length).toBe(writesBefore);
  });

  test("destroying a feature that never had a lakehouse reports no bucket deleted", async () => {
    const { buckets, deps } = harness();
    const dir = await worktree();
    const deleted = await destroyFeatureLakehouse({
      projectDir: dir,
      lockDir: dir,
      project: "shop",
      issue: "7",
      slug: "x",
      workers,
      deps,
    });
    expect(deleted).toEqual({ deleted: [], kept: [] });
    expect(buckets.size).toBe(0);
  });

  test("a feature whose Workers compose no lakehouse, and that left no bucket, loads nothing and deletes nothing", async () => {
    const dir = await worktree();
    const deleted = await destroyFeatureLakehouse({
      projectDir: dir,
      lockDir: dir,
      project: "shop",
      issue: "1",
      slug: "x",
      workers: [],
      deps: {
        r2Permitted: () => true,
        credentials: async () => ({ accountId: ACCOUNT, apiToken: "operator" }),
        buckets: async () => ({
          listBuckets: async () => ["shop-f2-x--lakehouse-analytics-r2"],
          emptyBucket: async () => 0,
          deleteBucket: async () => "deleted" as const,
          expireIncompleteUploads: async () => {},
          marked: async () => true,
          disableCatalog: async () => {},
        }),
        lakehouse: async () => {
          throw new Error("loaded");
        },
      },
    });
    expect(deleted).toEqual({ deleted: [], kept: [] });
    expect(existsSync(join(dir, "lakehouse.lock.json"))).toBe(false);
  });
});
