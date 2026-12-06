// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createCatalogClient } from "@pithy-sh/basin/src/catalog/client";
import { createPipelinesClient } from "@pithy-sh/basin/src/pipelines/client";
import { createCutoverProbe } from "@pithy-sh/basin/src/sync/cutover";
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { fakeAccount } from "@pithy-sh/basin/src/testing/fakeAccount";
import { ACCOUNT, BUCKET } from "@pithy-sh/basin/src/testing/probe";
import {
  PERMISSION_GROUPS,
  type PermissionKey,
  resolvePermissionKeys,
} from "@pithy-sh/cloudflare/src/tokens/permissions";
import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { DEFAULT_SNAPSHOT_EXPIRATION } from "../define/expiration";
import { defineLakehouse } from "../define/lakehouse";
import { isBasinError } from "../error/wrap";
import { EMPTY_LOCKFILE, lockEntry, withLockEntry } from "../lock/lockfile";
import { queryRuns } from "../queries/runLog";
import { LAKEHOUSE_WRITER_PERMISSIONS } from "../secret/registry";
import {
  type LakehouseSyncSeams,
  lakehouseBucket,
  lakehousePrefix,
  maintenanceTokenName,
  sinkTokenName,
  syncLakehouse,
  TOKEN_PROPAGATION_RETRY,
  teardownLakehouse,
} from "./sync";

const Span = z
  .object({
    service: z.string().describe("The service."),
    durationMs: z.int().describe("How long it took."),
    occurredAt: z.date().describe("When it started."),
  })
  .describe("One span.");
const SpanWithRoute = Span.extend({ route: z.string().nullable().describe("The route, when there was one.") });

const spans = defineTable({ name: "spans", namespace: "telemetry", schema: Span, timeField: "occurredAt" });
const telemetry = defineLakehouse({ name: "productTelemetry", tables: [spans] });
const maintained = defineLakehouse({
  name: "productTelemetry",
  tables: [
    defineTable({
      name: "spans",
      namespace: "telemetry",
      schema: Span,
      timeField: "occurredAt",
      maintenance: { compaction: { targetSizeMb: 128 } },
    }),
  ],
});

/**
 * A fake account, and seams over it that record every bucket, token mint and token delete. Its tokens behave as
 * Cloudflare's do: a mint over a token of that name rolls its value in place, keeping its id and its permissions, and
 * only a delete and a fresh mint gives a token a new id and a new permission set.
 */
function harness() {
  const account = fakeAccount();
  const minted: string[] = [];
  const deletedTokens: string[] = [];
  const tokens = new Map<string, { id: string; value: string; permissions: readonly PermissionKey[] }>();
  let issued = 0;
  const buckets = new Set<string>();
  const seams: LakehouseSyncSeams = {
    tokenId: async (name) => tokens.get(name)?.id ?? null,
    ensureBucket: async (name) => {
      const created = !buckets.has(name);
      buckets.add(name);
      return created;
    },
    catalog: () => createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: account.fetch }),
    pipelines: createPipelinesClient({ accountId: ACCOUNT, token: "operator", fetch: account.fetch }),
    cutover: () => createCutoverProbe({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch: account.fetch }),
    mintToken: async (name, permissions) => {
      minted.push(name);
      issued += 1;
      const held = tokens.get(name);
      const token = {
        id: held?.id ?? `id-${issued}`,
        value: `value-of-${name}`,
        permissions: held?.permissions ?? permissions,
      };
      if (held !== undefined) token.value = `value-of-${name}-${issued}`;
      tokens.set(name, token);
      return { id: token.id, value: token.value };
    },
    deleteToken: async (name) => {
      deletedTokens.push(name);
      tokens.delete(name);
    },
  };
  return { account, seams, minted, deletedTokens, tokens };
}

const base = { project: "shop", env: "prod", accountId: ACCOUNT, token: "operator", lock: EMPTY_LOCKFILE };

/** What Basin answers a sink created with a token it does not honor yet: the catalog check behind it got a 403. */
function freshTokenRefusal(BasinError: typeof import("@pithy-sh/basin/src/error").BasinError, sink: string): Error {
  return new BasinError(
    "rejected",
    `Create sink ${sink} failed: failed to validate Basin Catalog table: Unexpected, context: { status: 403 Forbidden, json: Forbidden }`,
    { status: 422, code: 1012 },
  );
}

describe("naming", () => {
  test("the bucket, the prefix and the tokens are project- and environment-scoped", () => {
    expect(lakehouseBucket("shop", "prod", "productTelemetry")).toBe("shop-prod-lakehouse-product-telemetry");
    expect(lakehousePrefix("my-shop", "staging", "productTelemetry")).toBe("my_shop_staging_product_telemetry");
    expect(sinkTokenName("shop", "prod", "shop_prod_x_sink")).toMatch(/^shop-prod-lakehouse-shop-prod-x-sink$/);
    expect(maintenanceTokenName("shop", "prod", "analytics")).toBe("shop-prod-lakehouse-analytics-maintenance");
  });
});

describe("syncLakehouse", () => {
  test("a first run makes the bucket, a stream, a sink with its own token and a pipeline, and locks the version", async () => {
    const { account, seams, minted } = harness();
    const { lock, report } = await syncLakehouse({ ...base, definition: telemetry, seams });

    expect(report.bucket).toBe("shop-prod-lakehouse-product-telemetry");
    expect(report.bucketCreated).toBe(true);
    expect(report.actions.map((action) => action.action)).toEqual([
      "create-stream",
      "create-sink",
      "create-pipeline",
      "send-marker",
      "mint-version",
      "maintenance-waits-for-table",
    ]);
    const sinkBody = account.writes().find((request) => request.url.endsWith("/pipelines/v1/sinks"))?.body as
      | { name: string; config: { token: string } }
      | undefined;
    const sinkName = sinkBody?.name ?? "";
    expect(sinkName.startsWith("shop_prod_product_telemetry_telemetry_spans__")).toBe(true);
    expect(minted).toEqual([
      maintenanceTokenName("shop", "prod", "productTelemetry"),
      sinkTokenName("shop", "prod", sinkName),
    ]);
    expect(sinkBody?.config.token).toBe(`value-of-${sinkTokenName("shop", "prod", sinkName)}`);

    const entry = lockEntry(lock, "prod", "productTelemetry");
    expect(entry).toMatchObject({ accountId: ACCOUNT, bucket: report.bucket, prefix: "shop_prod_product_telemetry" });
    const newest = entry?.versions.tables.spans?.versions.at(-1);
    expect(report.tables).toEqual([
      {
        table: "spans",
        binding: "LAKEHOUSE_PRODUCT_TELEMETRY_SPANS",
        stream: newest?.streamId,
        tableName: newest?.tableName,
      },
    ]);
  });

  test("is idempotent: a second run against the lock it wrote does nothing and mints nothing", async () => {
    const { account, seams, minted } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    const writes = account.writes().length;
    const second = await syncLakehouse({ ...base, lock: first.lock, definition: telemetry, seams });
    expect(second.report.actions.map((action) => action.action)).toEqual(["maintenance-waits-for-table"]);
    expect(second.report.bucketCreated).toBe(false);
    expect(second.lock).toEqual(first.lock);
    expect(account.writes()).toHaveLength(writes);
    expect(minted).toHaveLength(2);
    account.land();
    const landed = await syncLakehouse({ ...base, lock: second.lock, definition: telemetry, seams });
    const third = await syncLakehouse({ ...base, lock: landed.lock, definition: telemetry, seams });
    expect(third.report.actions).toEqual([]);
  });

  test("a schema change keeps a stable-stream table's stream, so the binding the report names does not change", async () => {
    const { account, seams } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    account.land();
    const changed = defineLakehouse({
      name: "productTelemetry",
      tables: [defineTable({ name: "spans", namespace: "telemetry", schema: SpanWithRoute, timeField: "occurredAt" })],
    });
    const second = await syncLakehouse({ ...base, lock: first.lock, definition: changed, seams });
    expect(second.report.actions.map((action) => action.action)).toContain("cutover");
    expect(second.report.tables[0]?.stream).toBe(first.report.tables[0]?.stream);
    expect(second.report.tables[0]?.binding).toBe(first.report.tables[0]?.binding);
    expect(second.report.tables[0]?.tableName).not.toBe(first.report.tables[0]?.tableName);
    expect(account.streams.size).toBe(1);
  });

  test("a schema change mints a version, and retiring the old sink deletes the old sink's token", async () => {
    const { account, seams, deletedTokens } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    account.land();
    const oldSink = [...account.sinks.values()][0]?.name as string;
    const changed = defineLakehouse({
      name: "productTelemetry",
      tables: [defineTable({ name: "spans", namespace: "telemetry", schema: SpanWithRoute, timeField: "occurredAt" })],
    });
    const second = await syncLakehouse({ ...base, lock: first.lock, definition: changed, seams });
    expect(second.report.actions.map((action) => action.action)).toContain("mint-version");
    expect(second.report.actions.map((action) => action.action)).toContain("retire-sink");
    expect(deletedTokens).toEqual([sinkTokenName("shop", "prod", oldSink)]);
    expect(lockEntry(second.lock, "prod", "productTelemetry")?.versions.tables.spans?.versions).toHaveLength(2);
  });

  test("the sync after --keep-superseded retires the old sink and deletes its token", async () => {
    const { account, seams, deletedTokens } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    account.land();
    const oldSink = [...account.sinks.values()][0]?.name as string;
    const changed = defineLakehouse({
      name: "productTelemetry",
      tables: [defineTable({ name: "spans", namespace: "telemetry", schema: SpanWithRoute, timeField: "occurredAt" })],
    });
    const kept = await syncLakehouse({ ...base, lock: first.lock, definition: changed, seams, retire: false });
    expect(deletedTokens).toEqual([]);
    const after = await syncLakehouse({ ...base, lock: kept.lock, definition: changed, seams });
    expect(after.report.actions.map((action) => action.action)).toContain("retire-sink");
    expect(deletedTokens).toEqual([sinkTokenName("shop", "prod", oldSink)]);
  });

  test("a sink refused while its fresh token propagates is retried with the same token until Basin takes it", async () => {
    const { seams, minted } = harness();
    const { BasinError } = await import("@pithy-sh/basin/src/error");
    const tokensSeen: string[] = [];
    let refusals = 2;
    const waits: number[] = [];
    const { lock, report } = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: {
        ...seams,
        wait: async (ms) => void waits.push(ms),
        pipelines: {
          ...seams.pipelines,
          createSink: async (sink) => {
            tokensSeen.push(sink.catalogToken);
            if (refusals > 0) {
              refusals -= 1;
              throw freshTokenRefusal(BasinError, sink.name);
            }
            return seams.pipelines.createSink(sink);
          },
        },
      },
    });
    expect(report.actions.map((action) => action.action)).toContain("create-sink");
    expect(lockEntry(lock, "prod", "productTelemetry")?.versions.tables.spans?.versions).toHaveLength(1);
    expect(minted).toHaveLength(2);
    expect(tokensSeen).toHaveLength(3);
    expect(new Set(tokensSeen).size).toBe(1);
    expect(waits).toEqual([TOKEN_PROPAGATION_RETRY.intervalMs, TOKEN_PROPAGATION_RETRY.intervalMs]);
  });

  test("a sink still refused once its token has had time to propagate fails the sync as an upstream failure", async () => {
    const { seams } = harness();
    const { BasinError } = await import("@pithy-sh/basin/src/error");
    let attempts = 0;
    const waits: number[] = [];
    const failure = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: {
        ...seams,
        wait: async (ms) => void waits.push(ms),
        pipelines: {
          ...seams.pipelines,
          createSink: async (sink) => {
            attempts += 1;
            throw freshTokenRefusal(BasinError, sink.name);
          },
        },
      },
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect((failure as PithyError).payload.code).toBe("core/upstream_failed");
    expect(attempts).toBe(TOKEN_PROPAGATION_RETRY.attempts);
    expect(waits).toHaveLength(TOKEN_PROPAGATION_RETRY.attempts - 1);
  });

  test("any other sink refusal is not retried", async () => {
    const { seams } = harness();
    const { BasinError } = await import("@pithy-sh/basin/src/error");
    let attempts = 0;
    const waits: number[] = [];
    const failure = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: {
        ...seams,
        wait: async (ms) => void waits.push(ms),
        pipelines: {
          ...seams.pipelines,
          createSink: async (sink) => {
            attempts += 1;
            throw new BasinError("rejected", `Create sink ${sink.name} failed: bucket not found`, { status: 422 });
          },
        },
      },
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect(attempts).toBe(1);
    expect(waits).toEqual([]);
  });

  test("a catalog-check refusal that is not a 403 is not retried", async () => {
    const { seams } = harness();
    const { BasinError } = await import("@pithy-sh/basin/src/error");
    let attempts = 0;
    const failure = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: {
        ...seams,
        wait: async () => undefined,
        pipelines: {
          ...seams.pipelines,
          createSink: async (sink) => {
            attempts += 1;
            throw new BasinError(
              "rejected",
              `Create sink ${sink.name} failed: failed to validate Basin Catalog table: Unexpected, context: { status: 404 Not Found }`,
              { status: 422 },
            );
          },
        },
      },
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect(attempts).toBe(1);
  });

  /**
   * The harness's account, with `POST /r2-catalog/{bucket}/credential` answering `status` and `code` the first
   * `refusals` times, as Cloudflare answers a token minted seconds before. Records the token each store sent.
   */
  function refusingCredential(refusals: number, status = 400, code = 30004) {
    const { account, seams, minted } = harness();
    const sent: string[] = [];
    let left = refusals;
    const fetch = async (url: string, init?: RequestInit): Promise<Response> => {
      if (init?.method === "POST" && url.endsWith("/credential")) {
        sent.push((JSON.parse(String(init.body)) as { token: string }).token);
        if (left > 0) {
          left -= 1;
          const message = `The provided credential for warehouse=${ACCOUNT}_${BUCKET} is not valid`;
          return Response.json({ success: false, errors: [{ code, message }], messages: [], result: null }, { status });
        }
      }
      return account.fetch(url, init);
    };
    const catalog = () => createCatalogClient({ accountId: ACCOUNT, bucket: BUCKET, token: "operator", fetch });
    return { seams: { ...seams, catalog }, minted, sent };
  }

  test("a maintenance credential refused while its fresh token propagates is stored once it has", async () => {
    const { seams, minted, sent } = refusingCredential(2);
    const waits: number[] = [];
    const { lock } = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: { ...seams, wait: async (ms) => void waits.push(ms) },
    });
    const name = maintenanceTokenName("shop", "prod", "productTelemetry");
    expect(minted.filter((token) => token === name)).toHaveLength(1);
    expect(sent).toHaveLength(3);
    expect(new Set(sent).size).toBe(1);
    expect(waits.slice(0, 2)).toEqual([TOKEN_PROPAGATION_RETRY.intervalMs, TOKEN_PROPAGATION_RETRY.intervalMs]);
    expect(lockEntry(lock, "prod", "productTelemetry")?.maintenance).toBeDefined();
  });

  test("a maintenance credential still refused once its token has had time to propagate fails the sync", async () => {
    const { seams, sent } = refusingCredential(Number.POSITIVE_INFINITY);
    const waits: number[] = [];
    const failure = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: { ...seams, wait: async (ms) => void waits.push(ms) },
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect((failure as PithyError).payload.code).toBe("core/upstream_failed");
    expect(sent).toHaveLength(TOKEN_PROPAGATION_RETRY.attempts);
    expect(waits).toHaveLength(TOKEN_PROPAGATION_RETRY.attempts - 1);
  });

  test("any other credential refusal is not retried", async () => {
    const { seams, sent } = refusingCredential(1, 400, 10000);
    const waits: number[] = [];
    const failure = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: { ...seams, wait: async (ms) => void waits.push(ms) },
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect(sent).toHaveLength(1);
    expect(waits).toEqual([]);
  });

  test("every catalog stores a maintenance token, which snapshot expiration runs with", async () => {
    const { seams, minted } = harness();
    const stored: string[] = [];
    const catalog = seams.catalog;
    await syncLakehouse({
      ...base,
      definition: maintained,
      seams: {
        ...seams,
        catalog: (bucket) => ({ ...catalog(bucket), storeCredential: async (token) => void stored.push(token) }),
      },
    });
    const name = maintenanceTokenName("shop", "prod", "productTelemetry");
    expect(minted[0]).toBe(name);
    expect(stored).toEqual([`value-of-${name}`]);
  });

  test("a maintained catalog's token is minted once: a rerun mints and stores nothing", async () => {
    const { seams, minted } = harness();
    const stored: string[] = [];
    const catalog = seams.catalog;
    const storing = {
      ...seams,
      catalog: (bucket: string) => ({
        ...catalog(bucket),
        storeCredential: async (token: string) => void stored.push(token),
      }),
    };
    const first = await syncLakehouse({ ...base, definition: maintained, seams: storing });
    const mintedBefore = minted.length;
    await syncLakehouse({ ...base, lock: first.lock, definition: maintained, seams: storing });
    expect(minted).toHaveLength(mintedBefore);
    expect(stored).toHaveLength(1);
  });

  test("a maintenance token deleted, or a catalog holding none, is minted and stored again", async () => {
    const { seams, minted, tokens } = harness();
    const stored: string[] = [];
    const name = maintenanceTokenName("shop", "prod", "productTelemetry");
    const catalog = seams.catalog;
    let credential: string | undefined = "present";
    const storing = {
      ...seams,
      catalog: (bucket: string) => {
        const client = catalog(bucket);
        return {
          ...client,
          get: async () => ({ ...(await client.get()), credential_status: credential }),
          storeCredential: async (token: string) => {
            stored.push(token);
            credential = "present";
          },
        };
      },
    };
    const first = await syncLakehouse({ ...base, definition: maintained, seams: storing });
    tokens.delete(name);
    const second = await syncLakehouse({ ...base, lock: first.lock, definition: maintained, seams: storing });
    expect(minted.filter((one) => one === name)).toHaveLength(2);
    credential = undefined;
    await syncLakehouse({ ...base, lock: second.lock, definition: maintained, seams: storing });
    expect(minted.filter((one) => one === name)).toHaveLength(3);
    expect(stored).toHaveLength(3);
  });

  test("a credential stored after a failed store is repaired: the catalog ends on the token the account holds", async () => {
    const { seams, tokens } = harness();
    const name = maintenanceTokenName("shop", "prod", "productTelemetry");
    const stored: string[] = [];
    let failures = 0;
    const catalog = seams.catalog;
    const storing = {
      ...seams,
      catalog: (bucket: string) => {
        const client = catalog(bucket);
        return {
          ...client,
          get: async () => ({ ...(await client.get()), credential_status: stored.length > 0 ? "present" : undefined }),
          storeCredential: async (token: string) => {
            if (failures > 0) {
              failures -= 1;
              throw new Error("storeCredential failed");
            }
            stored.push(token);
          },
        };
      },
    };
    const first = await syncLakehouse({ ...base, definition: maintained, seams: storing });
    const torn = await teardownLakehouse({
      project: "shop",
      env: "prod",
      lakehouse: "productTelemetry",
      lock: first.lock,
      seams,
    });
    expect(tokens.has(name)).toBe(false);

    failures = 1;
    const failed = await syncLakehouse({ ...base, lock: torn.lock, definition: maintained, seams: storing }).catch(
      (error: unknown) => error,
    );
    expect(failed).toBeInstanceOf(Error);
    expect(tokens.has(name)).toBe(true);

    const healed = await syncLakehouse({ ...base, lock: torn.lock, definition: maintained, seams: storing });
    expect(stored.at(-1)).toBe(tokens.get(name)?.value);
    const quiet = stored.length;
    await syncLakehouse({ ...base, lock: healed.lock, definition: maintained, seams: storing });
    expect(stored).toHaveLength(quiet);
  });

  test("a maintenance token minted with an older permission set is replaced with the current one", async () => {
    const { seams, tokens } = harness();
    const name = maintenanceTokenName("shop", "prod", "productTelemetry");
    const stored: string[] = [];
    const catalog = seams.catalog;
    const storing = {
      ...seams,
      catalog: (bucket: string) => {
        const client = catalog(bucket);
        return {
          ...client,
          get: async () => ({ ...(await client.get()), credential_status: stored.length > 0 ? "present" : undefined }),
          storeCredential: async (token: string) => void stored.push(token),
        };
      },
    };
    const first = await syncLakehouse({ ...base, definition: maintained, seams: storing });
    const older: readonly PermissionKey[] = ["r2:write"];
    const held = tokens.get(name);
    if (held === undefined) throw new Error("no maintenance token");
    tokens.set(name, { ...held, permissions: older });
    const entry = lockEntry(first.lock, "prod", "productTelemetry");
    if (entry?.maintenance === undefined) throw new Error("the lock records no maintenance token");
    const olderLock = withLockEntry(first.lock, "prod", "productTelemetry", {
      ...entry,
      maintenance: { ...entry.maintenance, permissions: resolvePermissionKeys([...older]) },
    });

    const second = await syncLakehouse({ ...base, lock: olderLock, definition: maintained, seams: storing });
    expect(tokens.get(name)?.permissions).toEqual(LAKEHOUSE_WRITER_PERMISSIONS);
    expect(tokens.get(name)?.id).not.toBe(held.id);
    expect(stored.at(-1)).toBe(tokens.get(name)?.value);
    expect(lockEntry(second.lock, "prod", "productTelemetry")?.maintenance).toEqual({
      tokenId: tokens.get(name)?.id,
      permissions: resolvePermissionKeys([...LAKEHOUSE_WRITER_PERMISSIONS]),
    });
  });

  test("a maintenance token whose permission keys now grant other Cloudflare groups is replaced", async () => {
    const { seams, tokens, minted } = harness();
    const name = maintenanceTokenName("shop", "prod", "productTelemetry");
    const stored: string[] = [];
    const catalog = seams.catalog;
    const storing = {
      ...seams,
      catalog: (bucket: string) => {
        const client = catalog(bucket);
        return {
          ...client,
          get: async () => ({ ...(await client.get()), credential_status: stored.length > 0 ? "present" : undefined }),
          storeCredential: async (token: string) => void stored.push(token),
        };
      },
    };
    const first = await syncLakehouse({ ...base, definition: maintained, seams: storing });
    expect(lockEntry(first.lock, "prod", "productTelemetry")?.maintenance?.permissions).toEqual(
      resolvePermissionKeys([...LAKEHOUSE_WRITER_PERMISSIONS]),
    );
    const held = tokens.get(name);
    if (held === undefined) throw new Error("no maintenance token");

    const groups = PERMISSION_GROUPS as unknown as Record<string, readonly string[]>;
    const writeGroups = groups["r2:write"];
    groups["r2:write"] = [...(writeGroups ?? []), "Workers R2 Storage Bucket Item Write"];
    try {
      const mintsBefore = minted.filter((token) => token === name).length;
      const second = await syncLakehouse({ ...base, lock: first.lock, definition: maintained, seams: storing });
      expect(minted.filter((token) => token === name)).toHaveLength(mintsBefore + 1);
      expect(tokens.get(name)?.id).not.toBe(held.id);
      expect(stored.at(-1)).toBe(tokens.get(name)?.value);
      expect(lockEntry(second.lock, "prod", "productTelemetry")?.maintenance).toEqual({
        tokenId: tokens.get(name)?.id,
        permissions: resolvePermissionKeys([...LAKEHOUSE_WRITER_PERMISSIONS]),
      });
    } finally {
      groups["r2:write"] = writeGroups ?? [];
    }
  });

  test("no Basin error escapes a sync", async () => {
    const { seams } = harness();
    const failure = await syncLakehouse({
      ...base,
      definition: telemetry,
      seams: {
        ...seams,
        sync: async () => {
          const { BasinError } = await import("@pithy-sh/basin/src/error");
          throw new BasinError("refused", "spans moved from namespace a to b. A table cannot move.");
        },
      },
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(PithyError);
    expect(isBasinError(failure)).toBe(false);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_config");
  });
});

describe("snapshot expiration", () => {
  const catalogMaintenance = (account: ReturnType<typeof fakeAccount>) =>
    account.writes().filter((request) => request.url.endsWith(`/r2-catalog/${BUCKET}/maintenance-configs`));
  const expiring = (age: string, keep: number) => ({
    snapshot_expiration: { state: "enabled", max_snapshot_age: age, min_snapshots_to_keep: keep },
  });

  test("turns it on for the catalog after storing the maintenance credential, reports it, and a rerun leaves it", async () => {
    const { account, seams } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    expect(first.report.snapshotExpirationEnabled).toBe(true);
    const writes = account.writes().map((request) => request.url);
    const stored = writes.findIndex((url) => url.endsWith("/credential"));
    const enabled = writes.findIndex((url) => url.endsWith(`/r2-catalog/${BUCKET}/maintenance-configs`));
    expect(stored).toBeGreaterThanOrEqual(0);
    expect(enabled).toBeGreaterThan(stored);
    expect(catalogMaintenance(account).map((request) => request.body)).toEqual([expiring("7d", 1)]);

    const second = await syncLakehouse({ ...base, lock: first.lock, definition: telemetry, seams });
    expect(second.report.snapshotExpirationEnabled).toBe(false);
    expect(catalogMaintenance(account)).toHaveLength(1);
  });

  test("turns the catalog's back on when it was turned off since", async () => {
    const { account, seams } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    account.catalogExpiry = false;
    const second = await syncLakehouse({ ...base, lock: first.lock, definition: telemetry, seams });
    expect(second.report.snapshotExpirationEnabled).toBe(true);
    expect(account.catalogExpiry).toBe(true);
  });

  test("brings a catalog whose expiration is on at another age or count to seven days and one kept", async () => {
    const { account, seams } = harness();
    account.catalogExpiry = true;
    account.catalogExpiryAge = "30d";
    account.catalogExpiryKeep = 5;
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    expect(first.report.snapshotExpirationEnabled).toBe(true);
    expect(catalogMaintenance(account).map((request) => request.body)).toEqual([expiring("7d", 1)]);
    expect([account.catalogExpiryAge, account.catalogExpiryKeep]).toEqual(["7d", 1]);
    const second = await syncLakehouse({ ...base, lock: first.lock, definition: telemetry, seams });
    expect(second.report.snapshotExpirationEnabled).toBe(false);
    expect(catalogMaintenance(account)).toHaveLength(1);
  });

  test("every table, the run log included, expires snapshots after seven days, keeping one", async () => {
    const { account, seams } = harness();
    const definition = defineLakehouse({ name: "productTelemetry", tables: [spans, queryRuns] });
    const first = await syncLakehouse({ ...base, definition, seams });
    account.land();
    const second = await syncLakehouse({ ...base, lock: first.lock, definition, seams });
    expect(second.report.actions.filter((action) => action.action === "set-maintenance").map((a) => a.table)).toEqual([
      "spans",
      "queryRuns",
    ]);
    expect(DEFAULT_SNAPSHOT_EXPIRATION).toEqual({ maxSnapshotAge: "7d", minSnapshotsToKeep: 1 });
    expect([...account.maintenance.values()]).toEqual([expiring("7d", 1), expiring("7d", 1)]);
    const third = await syncLakehouse({ ...base, lock: second.lock, definition, seams });
    expect(third.report.actions).toEqual([]);
  });

  test("records each table's expiration in the lockfile only once every version of it has its own", async () => {
    const { account, seams } = harness();
    const keeping = defineTable({
      name: "traces",
      namespace: "telemetry",
      schema: Span,
      timeField: "occurredAt",
      maintenance: { snapshotExpiration: false },
    });
    const definition = defineLakehouse({ name: "productTelemetry", tables: [spans, keeping] });
    const first = await syncLakehouse({ ...base, definition, seams });
    expect(lockEntry(first.lock, "prod", "productTelemetry")?.snapshotExpiration).toEqual({});
    account.land();
    const second = await syncLakehouse({ ...base, lock: first.lock, definition, seams });
    expect(lockEntry(second.lock, "prod", "productTelemetry")?.snapshotExpiration).toEqual({
      spans: DEFAULT_SNAPSHOT_EXPIRATION,
      traces: null,
    });

    const widened = defineLakehouse({
      name: "productTelemetry",
      tables: [
        defineTable({ name: "spans", namespace: "telemetry", schema: SpanWithRoute, timeField: "occurredAt" }),
        keeping,
      ],
    });
    const third = await syncLakehouse({ ...base, lock: second.lock, definition: widened, seams });
    expect(lockEntry(third.lock, "prod", "productTelemetry")?.snapshotExpiration).toEqual({
      spans: DEFAULT_SNAPSHOT_EXPIRATION,
      traces: null,
    });
    expect(lockEntry(third.lock, "prod", "productTelemetry")?.versions.tables.spans?.versions).toHaveLength(2);
    const spanTables = [...account.maintenance.entries()].filter(([key]) => key.includes(".spans__"));
    expect(spanTables.map(([, value]) => value)).toEqual([expiring("7d", 1), expiring("7d", 1)]);
  });

  test("applies a table's own age and count, and its opt-out, exactly as declared", async () => {
    const { account, seams } = harness();
    const definition = defineLakehouse({
      name: "productTelemetry",
      tables: [
        defineTable({
          name: "spans",
          namespace: "telemetry",
          schema: Span,
          timeField: "occurredAt",
          maintenance: { snapshotExpiration: { maxSnapshotAge: "30d", minSnapshotsToKeep: 3 } },
        }),
        defineTable({
          name: "traces",
          namespace: "telemetry",
          schema: Span,
          timeField: "occurredAt",
          maintenance: { compaction: { targetSizeMb: 128 }, snapshotExpiration: false },
        }),
      ],
    });
    const first = await syncLakehouse({ ...base, definition, seams });
    account.land();
    await syncLakehouse({ ...base, lock: first.lock, definition, seams });
    const byTable = Object.fromEntries(
      [...account.maintenance.entries()].map(([key, value]) => [key.split(".")[1]?.split("__")[0], value]),
    );
    expect(byTable).toEqual({
      spans: expiring("30d", 3),
      traces: { compaction: { state: "enabled", target_size_mb: "128" }, snapshot_expiration: { state: "disabled" } },
    });
  });

  test("an environment synced before expiration existed picks it up on its next sync, with no other step", async () => {
    const { account, seams, minted } = harness();
    const earlier = await syncLakehouse({ ...base, definition: telemetry, seams });
    const entry = lockEntry(earlier.lock, "prod", "productTelemetry");
    if (entry === undefined) throw new Error("no lock entry");
    const { maintenance: _dropped, ...unmaintained } = entry;
    const lock = withLockEntry(earlier.lock, "prod", "productTelemetry", unmaintained);
    account.catalogExpiry = false;
    account.land();
    const mintedBefore = minted.length;

    const next = await syncLakehouse({ ...base, lock, definition: telemetry, seams });
    expect(next.report.snapshotExpirationEnabled).toBe(true);
    expect(minted.slice(mintedBefore)).toEqual([maintenanceTokenName("shop", "prod", "productTelemetry")]);
    expect(lockEntry(next.lock, "prod", "productTelemetry")?.maintenance).toBeDefined();
    expect(next.report.actions.map((action) => action.action)).toEqual(["set-maintenance"]);
    expect([...account.maintenance.values()]).toEqual([expiring("7d", 1)]);
  });
});

describe("teardownLakehouse", () => {
  test("deletes every live write path and its tokens, drops the lock entry, and is safe to rerun", async () => {
    const { account, seams, deletedTokens } = harness();
    const { lock } = await syncLakehouse({ ...base, definition: telemetry, seams });
    const sinkName = [...account.sinks.values()][0]?.name as string;

    const first = await teardownLakehouse({ project: "shop", env: "prod", lakehouse: "productTelemetry", lock, seams });
    expect(first.report.deleted).toHaveLength(3);
    expect(account.streams.size + account.sinks.size + account.pipelines.size).toBe(0);
    expect(deletedTokens).toEqual([
      sinkTokenName("shop", "prod", sinkName),
      maintenanceTokenName("shop", "prod", "productTelemetry"),
    ]);
    expect(lockEntry(first.lock, "prod", "productTelemetry")).toBeUndefined();

    const again = await teardownLakehouse({ project: "shop", env: "prod", lakehouse: "productTelemetry", lock, seams });
    expect(again.report.deleted).toHaveLength(3);
  });

  test("deletes a stable stream two live versions share once, after both pipelines and sinks and their tokens", async () => {
    const { account, seams, deletedTokens } = harness();
    const first = await syncLakehouse({ ...base, definition: telemetry, seams });
    const changed = defineLakehouse({
      name: "productTelemetry",
      tables: [defineTable({ name: "spans", namespace: "telemetry", schema: SpanWithRoute, timeField: "occurredAt" })],
    });
    const { lock } = await syncLakehouse({ ...base, lock: first.lock, definition: changed, seams, retire: false });
    const sinks = [...account.sinks.values()].map((sink) => sink.name);
    expect(sinks).toHaveLength(2);

    const torn = await teardownLakehouse({ project: "shop", env: "prod", lakehouse: "productTelemetry", lock, seams });
    expect(torn.report.deleted).toHaveLength(5);
    expect(new Set(torn.report.deleted).size).toBe(5);
    expect(account.streams.size + account.sinks.size + account.pipelines.size).toBe(0);
    expect(deletedTokens).toEqual(expect.arrayContaining(sinks.map((sink) => sinkTokenName("shop", "prod", sink))));
  });
});
