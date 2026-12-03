// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { beforeEach, describe, expect, it, vi } from "vitest";
import { CloudflareRequestError } from "../client/errors";
import { CloudflareR2Provisioner } from "./r2Provisioner";

const mockCreate = vi.fn();
const mockDelete = vi.fn();
const mockList = vi.fn();
const mockLockGet = vi.fn();
const mockLockUpdate = vi.fn();
const mockLifecycleGet = vi.fn();
const mockLifecycleUpdate = vi.fn();
const mockCatalogDisable = vi.fn();
const mockGet = vi.fn();
const mockRawDelete = vi.fn();

vi.mock("cloudflare", () => ({
  Cloudflare: class {
    get = mockGet;
    delete = mockRawDelete;
    r2DataCatalog = { disable: mockCatalogDisable };
    r2 = {
      buckets: {
        create: mockCreate,
        delete: mockDelete,
        list: mockList,
        locks: { get: mockLockGet, update: mockLockUpdate },
        lifecycle: { get: mockLifecycleGet, update: mockLifecycleUpdate },
      },
    };
  },
}));

describe("CloudflareR2Provisioner", () => {
  const config = { accountId: "acct-1", apiToken: "tok-1" };
  let manager: CloudflareR2Provisioner;

  beforeEach(() => {
    vi.clearAllMocks();
    manager = new CloudflareR2Provisioner(config);
  });

  it("createBucket returns the new name (extra fields stripped)", async () => {
    mockCreate.mockResolvedValue({ name: "pithy-media-staging", creation_date: "2026-01-01", location: "wnam" });
    expect(await manager.createBucket("pithy-media-staging")).toEqual({ name: "pithy-media-staging" });
    expect(mockCreate).toHaveBeenCalledWith({ account_id: "acct-1", name: "pithy-media-staging" });
  });

  it("findBucketByName returns the matching bucket, or null", async () => {
    mockList
      .mockResolvedValueOnce({ buckets: [{ name: "alpha" }, { name: "beta" }] })
      .mockResolvedValue({ buckets: [] });
    expect(await manager.findBucketByName("beta")).toEqual({ name: "beta" });

    mockList.mockReset();
    mockList.mockResolvedValue({ buckets: [] });
    expect(await manager.findBucketByName("nope")).toBeNull();
  });

  it("listBuckets returns every bucket in the account, skipping entries with no name", async () => {
    mockList
      .mockResolvedValueOnce({ buckets: [{ name: "alpha" }, { name: "beta" }, { creation_date: "2026-01-01" }] })
      .mockResolvedValue({ buckets: [] });
    expect(await manager.listBuckets()).toEqual([{ name: "alpha" }, { name: "beta" }]);
    expect(mockList).toHaveBeenNthCalledWith(1, { account_id: "acct-1", per_page: 1000 });
  });

  it("listBuckets drains every page via start_after until a page comes back empty", async () => {
    mockList
      .mockResolvedValueOnce({ buckets: [{ name: "a" }, { name: "b" }] })
      .mockResolvedValueOnce({ buckets: [{ name: "c" }] })
      .mockResolvedValue({ buckets: [] });
    expect(await manager.listBuckets()).toEqual([{ name: "a" }, { name: "b" }, { name: "c" }]);
    // Page two and three page past the last-seen name.
    expect(mockList).toHaveBeenNthCalledWith(2, { account_id: "acct-1", per_page: 1000, start_after: "b" });
    expect(mockList).toHaveBeenNthCalledWith(3, { account_id: "acct-1", per_page: 1000, start_after: "c" });
  });

  it("bucketLockRules reads the bucket's lock rules, an absent list as none", async () => {
    mockLockGet.mockResolvedValueOnce({
      rules: [{ id: "keep", enabled: true, prefix: "checkpoints/", condition: { type: "Indefinite" } }],
    });
    expect(await manager.bucketLockRules("acme-prod-audit-checkpoints")).toEqual([
      { id: "keep", enabled: true, prefix: "checkpoints/", condition: { type: "Indefinite" } },
    ]);
    expect(mockLockGet).toHaveBeenCalledWith("acme-prod-audit-checkpoints", { account_id: "acct-1" });
    mockLockGet.mockResolvedValueOnce({});
    expect(await manager.bucketLockRules("b")).toEqual([]);
  });

  it("lockPrefixIndefinitely adds a rule beside the bucket's others, and leaves one already in force", async () => {
    const other = { id: "other", enabled: true, prefix: "logs/", condition: { type: "Age", maxAgeSeconds: 60 } };
    mockLockGet.mockResolvedValueOnce({ rules: [other] });
    mockLockUpdate.mockResolvedValueOnce({});
    expect(await manager.lockPrefixIndefinitely("b", "checkpoints/", "audit-checkpoints")).toBe("locked");
    expect(mockLockUpdate).toHaveBeenCalledWith("b", {
      account_id: "acct-1",
      rules: [
        other,
        { id: "audit-checkpoints", enabled: true, prefix: "checkpoints/", condition: { type: "Indefinite" } },
      ],
    });

    mockLockUpdate.mockClear();
    mockLockGet.mockResolvedValueOnce({
      rules: [{ id: "x", enabled: true, prefix: "", condition: { type: "Indefinite" } }],
    });
    expect(await manager.lockPrefixIndefinitely("b", "checkpoints/", "audit-checkpoints")).toBe("already");
    expect(mockLockUpdate).not.toHaveBeenCalled();
  });

  it("prefixLockedIndefinitely reads the rules and judges them", async () => {
    mockLockGet.mockResolvedValueOnce({ rules: [] });
    expect(await manager.prefixLockedIndefinitely("b", "checkpoints/")).toBe(false);
    mockLockGet.mockResolvedValueOnce({
      rules: [{ id: "k", enabled: true, prefix: "checkpoints/", condition: { type: "Indefinite" } }],
    });
    expect(await manager.prefixLockedIndefinitely("b", "checkpoints/")).toBe(true);
  });

  it("an indefinite rule that is disabled, or covers another prefix, does not count as in force", async () => {
    expect(
      CloudflareR2Provisioner.locksPrefixIndefinitely(
        [{ id: "x", enabled: false, prefix: "checkpoints/", condition: { type: "Indefinite" } }],
        "checkpoints/",
      ),
    ).toBe(false);
    expect(
      CloudflareR2Provisioner.locksPrefixIndefinitely(
        [{ id: "x", enabled: true, prefix: "other/", condition: { type: "Indefinite" } }],
        "checkpoints/",
      ),
    ).toBe(false);
    expect(
      CloudflareR2Provisioner.locksPrefixIndefinitely(
        [{ id: "x", enabled: true, prefix: "check", condition: { type: "Indefinite" } }],
        "checkpoints/",
      ),
    ).toBe(true);
  });

  it("deleteBucket deletes by name within the account", async () => {
    mockDelete.mockResolvedValue({});
    await manager.deleteBucket("pithy-media-staging");
    expect(mockDelete).toHaveBeenCalledWith("pithy-media-staging", { account_id: "acct-1" });
  });

  it("deleteBucket swallows a not-found error (idempotent teardown)", async () => {
    mockDelete.mockRejectedValue({ status: 404 });
    await expect(manager.deleteBucket("bucket-missing")).resolves.toBeUndefined();
  });

  it("abortIncompleteUploadsAfter adds an abort rule beside the bucket's others, and leaves one already in force", async () => {
    // As R2 answers for a new bucket: its default rule carries no prefix at all.
    const keep = {
      id: "Default Multipart Abort Rule",
      enabled: true,
      conditions: {},
      abortMultipartUploadsTransition: { condition: { type: "Age", maxAge: 604800 } },
    };
    mockLifecycleGet.mockResolvedValue({ rules: [keep] });
    mockLifecycleUpdate.mockResolvedValue({});
    expect(await manager.abortIncompleteUploadsAfter("lake", 86400, "pithy-abort-incomplete-uploads")).toBe("set");
    const ours = {
      id: "pithy-abort-incomplete-uploads",
      enabled: true,
      conditions: { prefix: "" },
      abortMultipartUploadsTransition: { condition: { type: "Age", maxAge: 86400 } },
    };
    expect(mockLifecycleGet).toHaveBeenCalledWith("lake", { account_id: "acct-1" });
    // Written back with the prefix R2's PUT is typed to take, which covers the same keys.
    expect(mockLifecycleUpdate).toHaveBeenCalledWith("lake", {
      account_id: "acct-1",
      rules: [{ ...keep, conditions: { prefix: "" } }, ours],
    });

    mockLifecycleUpdate.mockClear();
    mockLifecycleGet.mockResolvedValue({ rules: [keep, ours] });
    expect(await manager.abortIncompleteUploadsAfter("lake", 86400, "pithy-abort-incomplete-uploads")).toBe("already");
    expect(mockLifecycleUpdate).not.toHaveBeenCalled();
  });

  it("abortIncompleteUploadsAfter reads no rules, or a lifecycle R2 answers 404 for, as none", async () => {
    mockLifecycleUpdate.mockResolvedValue({});
    mockLifecycleGet.mockResolvedValueOnce({ rules: [] });
    expect(await manager.abortIncompleteUploadsAfter("lake", 86400, "ours")).toBe("set");
    mockLifecycleGet.mockRejectedValueOnce({ status: 404 });
    expect(await manager.abortIncompleteUploadsAfter("lake", 86400, "ours")).toBe("set");
    for (const call of mockLifecycleUpdate.mock.calls)
      expect(call[1].rules.map((rule: { id: string }) => rule.id)).toEqual(["ours"]);
  });

  it("lifecycleRuleIds names the bucket's rules, none for a bucket with none or gone", async () => {
    mockLifecycleGet.mockResolvedValueOnce({
      rules: [
        { id: "Default Multipart Abort Rule", enabled: true, conditions: {} },
        { id: "ours", enabled: true, conditions: { prefix: "" } },
      ],
    });
    expect(await manager.lifecycleRuleIds("lake")).toEqual(["Default Multipart Abort Rule", "ours"]);
    mockLifecycleGet.mockResolvedValueOnce({ rules: [] });
    expect(await manager.lifecycleRuleIds("lake")).toEqual([]);
    mockLifecycleGet.mockRejectedValueOnce({ status: 404 });
    expect(await manager.lifecycleRuleIds("lake")).toEqual([]);
  });

  it("disableDataCatalog disables the bucket's catalog, and a bucket or catalog already gone is not an error", async () => {
    mockCatalogDisable.mockResolvedValueOnce(undefined);
    await manager.disableDataCatalog("lake");
    expect(mockCatalogDisable).toHaveBeenCalledWith("lake", { account_id: "acct-1" });
    mockCatalogDisable.mockRejectedValueOnce({ status: 404 });
    await expect(manager.disableDataCatalog("lake")).resolves.toBeUndefined();
  });

  it("abortIncompleteUploadsAfter replaces its own rule when the age differs", async () => {
    const stale = {
      id: "pithy-abort-incomplete-uploads",
      enabled: true,
      conditions: { prefix: "" },
      abortMultipartUploadsTransition: { condition: { type: "Age", maxAge: 999 } },
    };
    mockLifecycleGet.mockResolvedValue({ rules: [stale] });
    mockLifecycleUpdate.mockResolvedValue({});
    expect(await manager.abortIncompleteUploadsAfter("lake", 86400, "pithy-abort-incomplete-uploads")).toBe("set");
    expect(mockLifecycleUpdate.mock.calls[0]?.[1].rules).toEqual([
      { ...stale, abortMultipartUploadsTransition: { condition: { type: "Age", maxAge: 86400 } } },
    ]);
  });

  it("deleteBucketIfEmpty answers deleted, missing, or not_empty on R2's 409 10008", async () => {
    mockDelete.mockResolvedValueOnce({});
    expect(await manager.deleteBucketIfEmpty("lake")).toBe("deleted");
    mockDelete.mockRejectedValueOnce({ status: 404 });
    expect(await manager.deleteBucketIfEmpty("lake")).toBe("missing");
    mockDelete.mockRejectedValueOnce({
      status: 409,
      errors: [{ code: 10008, message: "The bucket you tried to delete (lake) is not empty." }],
    });
    expect(await manager.deleteBucketIfEmpty("lake")).toBe("not_empty");
    mockDelete.mockRejectedValueOnce({ status: 409, errors: [{ code: 10999, message: "something else" }] });
    await expect(manager.deleteBucketIfEmpty("lake")).rejects.toBeInstanceOf(CloudflareRequestError);
  });

  it("emptyBucket deletes every object over the API, page by page, and answers how many", async () => {
    mockGet
      .mockResolvedValueOnce({
        result: [{ key: "a/1" }, { key: "a b/2" }],
        result_info: { cursor: "c1", is_truncated: true },
      })
      .mockResolvedValueOnce({ result: [{ key: "z" }], result_info: { is_truncated: false } });
    mockRawDelete.mockResolvedValue({});
    expect(await manager.emptyBucket("lake")).toBe(3);
    expect(mockGet).toHaveBeenNthCalledWith(1, "/accounts/acct-1/r2/buckets/lake/objects", {
      query: { per_page: 1000 },
    });
    expect(mockGet).toHaveBeenNthCalledWith(2, "/accounts/acct-1/r2/buckets/lake/objects", {
      query: { per_page: 1000, cursor: "c1" },
    });
    expect(mockRawDelete.mock.calls.map((call) => call[0])).toEqual([
      "/accounts/acct-1/r2/buckets/lake/objects/a%2F1",
      "/accounts/acct-1/r2/buckets/lake/objects/a%20b%2F2",
      "/accounts/acct-1/r2/buckets/lake/objects/z",
    ]);
  });

  it("emptyBucket counts a bucket already gone as empty", async () => {
    mockGet.mockRejectedValue({ status: 404 });
    expect(await manager.emptyBucket("gone")).toBe(0);
  });

  it("wraps an SDK failure as CloudflareRequestError", async () => {
    mockCreate.mockRejectedValue(new Error("rate limited"));
    await expect(manager.createBucket("x")).rejects.toBeInstanceOf(CloudflareRequestError);
  });

  it("validateServiceAccess is true on a successful list, false otherwise", async () => {
    mockList.mockResolvedValue({ buckets: [] });
    expect(await manager.validateServiceAccess()).toBe(true);
    mockList.mockRejectedValue(new Error("403"));
    expect(await manager.validateServiceAccess()).toBe(false);
  });

  it("reports its service type", () => {
    expect(manager.getServiceType()).toBe("Cloudflare R2 (control plane)");
  });
});
