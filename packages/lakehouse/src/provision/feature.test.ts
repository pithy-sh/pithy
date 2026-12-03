// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { createCutoverProbe } from "@pithy-sh/basin/src/sync/cutover";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { pageViews, pageViewsDaily, sessions } from "@pithy-sh/basin/src/testing/exampleTables";
import { fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { defineLakehouse } from "../define/lakehouse";
import { EMPTY_LOCKFILE, lockEntry } from "../lock/lockfile";
import {
  ACCOUNT_STREAM_LIMIT,
  assertFeatureLakehouseNames,
  assertStreamRoom,
  destroyFeatureLakehouse,
  provisionFeatureLakehouses,
  streamsNeeded,
} from "./feature";
import { featureLakehouseNames, type LakehouseSyncSeams } from "./sync";

type ProvisionSeams = LakehouseSyncSeams & { expireIncompleteUploads(name: string): Promise<void> };

const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, sessions, pageViewsDaily] });
const feature = { issue: "1086", slug: "local-dev" };

function harness() {
  const account = fakeAccount();
  const tokens = new Map<string, string>();
  const deletedTokens: string[] = [];
  const buckets = new Set<string>();
  const log: string[] = [];
  const seams: ProvisionSeams = {
    expireIncompleteUploads: async (name) => void log.push(`expire ${name}`),
    tokenId: async (name) => (tokens.has(name) ? `id-${name}` : null),
    ensureBucket: async (name) => {
      log.push(`ensure ${name}`);
      const created = !buckets.has(name);
      buckets.add(name);
      return created;
    },
    catalog: () => createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: account.fetch }),
    pipelines: createPipelinesClient({ accountId: ACCOUNT, token: "operator", fetch: account.fetch }),
    cutover: () => createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: account.fetch }),
    mintToken: async (name) => {
      tokens.set(name, `value-of-${name}`);
      return { id: `id-${name}`, value: `value-of-${name}` };
    },
    deleteToken: async (name) => {
      deletedTokens.push(name);
      tokens.delete(name);
    },
  };
  return { account, seams, tokens, deletedTokens, buckets, log };
}

/** Fill the account with streams until it holds `count`. */
async function holding(seams: LakehouseSyncSeams, count: number) {
  for (let index = 0; index < count; index += 1) {
    await seams.pipelines.createStream(`other_${index}_stream`, [{ name: "id", type: "string", required: true }]);
  }
}

const base = { project: "shop", feature, accountId: ACCOUNT, token: "operator", definitions: [analytics] };

describe("streamsNeeded", () => {
  test("counts a stream for each table that writes through one, and none for a derived table", () => {
    expect(streamsNeeded([analytics], EMPTY_LOCKFILE)).toBe(2);
  });
});

describe("provisionFeatureLakehouses", () => {
  test("names the bucket, streams, sinks and tokens through the feature facade, under the feature lockfile entry", async () => {
    const { seams, tokens, log } = harness();
    const { lock, reports } = await provisionFeatureLakehouses({ ...base, lock: EMPTY_LOCKFILE, seams });
    const names = featureLakehouseNames("shop", feature, "analytics");
    expect(names.bucket).toBe("shop-f1086-local-dev--lakehouse-analytics-r2");
    expect(reports[0]?.bucket).toBe(names.bucket);
    expect(log).toEqual([`ensure ${names.bucket}`, `expire ${names.bucket}`]);
    const entry = lockEntry(lock, "feature", "analytics");
    expect(entry?.bucket).toBe(names.bucket);
    expect(entry?.prefix).toBe("shop_f1086_local_dev_lakehouse_analytics_r2");
    expect(entry?.versions.tables.pageViews?.versions.at(-1)?.streamName?.startsWith(entry?.prefix ?? "-")).toBe(true);
    expect([...tokens.keys()].every((name) => name.startsWith("shop-f1086-local-dev--lakehouse-"))).toBe(true);
    expect(lockEntry(lock, "dev", "analytics")).toBeUndefined();
  });

  test("refuses before anything is created when the account would pass 20 streams, naming the count and the limit", async () => {
    const { account, seams, log } = harness();
    await holding(seams, ACCOUNT_STREAM_LIMIT - 1);
    const writesBefore = account.writes().length;
    const refused = await provisionFeatureLakehouses({ ...base, lock: EMPTY_LOCKFILE, seams }).catch((error) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect((refused as PithyError).payload.code).toBe("core/precondition_failed");
    expect((refused as PithyError).payload.message).toBe(
      "The account holds 19 streams and this feature needs 2 more. An account holds 20.",
    );
    expect(log).toEqual([]);
    expect(account.writes().length).toBe(writesBefore);
  });

  test("lets a feature take the account to exactly 20, and a rerun needs no more room", async () => {
    const { seams } = harness();
    await holding(seams, ACCOUNT_STREAM_LIMIT - 2);
    const first = await provisionFeatureLakehouses({ ...base, lock: EMPTY_LOCKFILE, seams });
    expect(await assertStreamRoom({ pipelines: seams.pipelines, definitions: [analytics], lock: first.lock })).toEqual({
      existing: 20,
      needed: 0,
    });
    await provisionFeatureLakehouses({ ...base, lock: first.lock, seams });
  });
});

describe("destroyFeatureLakehouse", () => {
  test("deletes each write path and token, then the catalog, every object and the bucket, and the lock entry", async () => {
    const { account, seams, deletedTokens, tokens } = harness();
    const { lock } = await provisionFeatureLakehouses({ ...base, lock: EMPTY_LOCKFILE, seams });
    const minted = [...tokens.keys()];
    const steps: string[] = [];
    const { lock: after, report } = await destroyFeatureLakehouse({
      project: "shop",
      feature,
      lakehouse: "analytics",
      lock,
      seams: {
        ...seams,
        catalog: (bucket) => ({ disable: async () => void steps.push(`disable ${bucket}`) }),
        emptyBucket: async (name) => {
          steps.push(`empty ${name}`);
          return 7;
        },
        deleteBucket: async (name) => {
          steps.push(`delete ${name}`);
          return "deleted" as const;
        },
      },
    });
    const bucket = "shop-f1086-local-dev--lakehouse-analytics-r2";
    expect(steps).toEqual([`disable ${bucket}`, `empty ${bucket}`, `delete ${bucket}`]);
    expect(report).toMatchObject({ lakehouse: "analytics", bucket, objectsDeleted: 7, bucketDeleted: true });
    expect(report.deleted).toHaveLength(6);
    expect(account.streams.size).toBe(0);
    expect(new Set(deletedTokens)).toEqual(
      new Set([...minted, featureLakehouseNames("shop", feature, "analytics").maintenanceToken]),
    );
    expect(lockEntry(after, "feature", "analytics")).toBeUndefined();
  });
});

describe("destroyFeatureLakehouse when a sink left an incomplete upload", () => {
  test("leaves the bucket, sets its abort rule, never reports it deleted, and a rerun deletes only the bucket", async () => {
    const { account, seams } = harness();
    const { lock } = await provisionFeatureLakehouses({ ...base, lock: EMPTY_LOCKFILE, seams });
    const bucket = featureLakehouseNames("shop", feature, "analytics").bucket;
    const expired: string[] = [];
    let held = true;
    const bucketSeams = {
      ...seams,
      expireIncompleteUploads: async (name: string) => void expired.push(name),
      catalog: () => ({ disable: async () => {} }),
      emptyBucket: async () => 0,
      deleteBucket: async () => (held ? ("not_empty" as const) : ("deleted" as const)),
    };
    const destroy = (from: typeof lock) =>
      destroyFeatureLakehouse({ project: "shop", feature, lakehouse: "analytics", lock: from, seams: bucketSeams });

    const first = await destroy(lock);
    expect(first.report).toMatchObject({ bucket, bucketDeleted: false, bucketKept: true });
    expect(first.report.deleted).toHaveLength(6);
    expect(expired).toEqual([bucket]);
    expect(account.streams.size).toBe(0);
    expect(lockEntry(first.lock, "feature", "analytics")).toBeUndefined();

    held = false;
    const second = await destroy(first.lock);
    expect(second.report).toMatchObject({ bucket, bucketDeleted: true, bucketKept: false, deleted: [] });

    const failing = await destroyFeatureLakehouse({
      project: "shop",
      feature,
      lakehouse: "analytics",
      lock: EMPTY_LOCKFILE,
      seams: {
        ...bucketSeams,
        deleteBucket: async () => "not_empty" as const,
        expireIncompleteUploads: async () => Promise.reject(new Error("rule refused")),
      },
    });
    expect(failing.report).toMatchObject({ bucketKept: true });

    const third = await destroyFeatureLakehouse({
      project: "shop",
      feature,
      lakehouse: "analytics",
      lock: second.lock,
      seams: { ...bucketSeams, deleteBucket: async () => "missing" as const },
    });
    expect(third.report).toMatchObject({ bucketDeleted: false, bucketKept: false, deleted: [] });
  });
});

describe("destroyFeatureLakehouse with no lockfile entry", () => {
  test("still finds and deletes everything named with the feature's prefix, and nothing else", async () => {
    const { account, seams, deletedTokens } = harness();
    await provisionFeatureLakehouses({ ...base, lock: EMPTY_LOCKFILE, seams });
    await holding(seams, 1);
    const other = await provisionFeatureLakehouses({
      ...base,
      feature: { issue: "1087", slug: "local-dev" },
      lock: EMPTY_LOCKFILE,
      seams,
    });
    const bucket = {
      catalog: () => ({ disable: async () => {} }),
      emptyBucket: async () => 0,
      deleteBucket: async () => "missing" as const,
    };
    const { report } = await destroyFeatureLakehouse({
      project: "shop",
      feature,
      lakehouse: "analytics",
      lock: EMPTY_LOCKFILE,
      seams: { ...seams, ...bucket },
    });
    expect(report.deleted).toHaveLength(6);
    const left = [...account.streams.values()].map((stream) => stream.name);
    expect(left).toHaveLength(3);
    expect(left.filter((name) => name.startsWith("shop_f1087_local_dev_"))).toHaveLength(2);
    expect(lockEntry(other.lock, "feature", "analytics")).toBeDefined();
    expect(deletedTokens.every((name) => name.startsWith("shop-f1086-local-dev--"))).toBe(true);
  });
});

describe("a feature lockfile entry another feature made", () => {
  const first = { issue: "1", slug: "first" };
  const second = { issue: "2", slug: "second" };
  const bucket = {
    catalog: () => ({ disable: async () => {} }),
    emptyBucket: async () => 0,
    deleteBucket: async () => "deleted" as const,
  };

  test("is neither built on nor torn down: the second feature makes its own streams and deletes only them", async () => {
    const { account, seams } = harness();
    const inherited = await provisionFeatureLakehouses({ ...base, feature: first, lock: EMPTY_LOCKFILE, seams });
    const firstStreams = [...account.streams.values()].map((stream) => stream.name);
    expect(firstStreams).toHaveLength(2);

    const { lock } = await provisionFeatureLakehouses({ ...base, feature: second, lock: inherited.lock, seams });
    const entry = lockEntry(lock, "feature", "analytics");
    expect(entry?.bucket).toBe(featureLakehouseNames("shop", second, "analytics").bucket);
    const secondPrefix = featureLakehouseNames("shop", second, "analytics").prefix;
    for (const table of Object.values(entry?.versions.tables ?? {})) {
      for (const version of table.versions) {
        if (version.streamName !== null) expect(version.streamName.startsWith(`${secondPrefix}_`)).toBe(true);
      }
    }
    expect(account.streams.size).toBe(4);

    await destroyFeatureLakehouse({
      project: "shop",
      feature: second,
      lakehouse: "analytics",
      lock: inherited.lock,
      seams: { ...seams, ...bucket },
    });
    expect([...account.streams.values()].map((stream) => stream.name).sort()).toEqual([...firstStreams].sort());
  });

  test("counts no stream as already made when checking the account's room", async () => {
    const { seams } = harness();
    const inherited = await provisionFeatureLakehouses({ ...base, feature: first, lock: EMPTY_LOCKFILE, seams });
    await holding(seams, ACCOUNT_STREAM_LIMIT - 3);
    const refused = await provisionFeatureLakehouses({ ...base, feature: second, lock: inherited.lock, seams }).catch(
      (error) => error,
    );
    expect((refused as PithyError).payload.message).toBe(
      "The account holds 19 streams and this feature needs 2 more. An account holds 20.",
    );
  });
});

describe("a feature's sink token", () => {
  const sessionEvents = defineTable({
    name: "sessionEvents",
    namespace: "telemetry",
    schema: z
      .object({
        tenantId: z.string().describe("The site."),
        occurredAt: z.date().describe("When it happened."),
      })
      .describe("One session event."),
    timeField: "occurredAt",
    tenantField: "tenantId",
  });
  const telemetry = defineLakehouse({ name: "productTelemetry", tables: [sessionEvents] });
  const checkout = { issue: "1086", slug: "checkout-flow" };

  test("spells the feature once, so an ordinary project, slug, lakehouse and table provision", async () => {
    const { seams, tokens } = harness();
    await provisionFeatureLakehouses({
      ...base,
      project: "storefront",
      feature: checkout,
      definitions: [telemetry],
      lock: EMPTY_LOCKFILE,
      seams,
    });
    const sinkTokens = [...tokens.keys()].filter((name) => name.endsWith("-sink"));
    expect(sinkTokens).toHaveLength(1);
    expect(sinkTokens[0]).toMatch(
      /^storefront-f1086-checkout-flow--lakehouse-product-telemetry-telemetry-session-events-[a-z0-9]+-sink$/,
    );
  });

  test("refuses a name too long for a sink's token before anything is created", async () => {
    const { account, seams, log } = harness();
    const wide = defineLakehouse({
      name: "productTelemetry",
      tables: [
        defineTable({
          name: "sessionEventsRecordedForEveryCheckoutStepAndEveryRetry",
          namespace: "telemetry_checkout_sessions",
          schema: sessionEvents.schema,
          timeField: "occurredAt",
          tenantField: "tenantId",
        }),
      ],
    });
    expect(() => assertFeatureLakehouseNames("storefront", checkout, [wide])).toThrow(PithyError);
    const writesBefore = account.writes().length;
    const refused = await provisionFeatureLakehouses({
      ...base,
      project: "storefront",
      feature: checkout,
      definitions: [wide],
      lock: EMPTY_LOCKFILE,
      seams,
    }).catch((error) => error);
    expect(refused).toBeInstanceOf(PithyError);
    expect(log).toEqual([]);
    expect(account.writes().length).toBe(writesBefore);
  });
});
