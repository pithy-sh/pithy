// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { LifecycleUpdateParams } from "cloudflare/resources/r2/buckets/lifecycle";
import { z } from "zod";
import { cloudflareApiErrors, cloudflareRequest, decodeResponse, isNotFoundError, statusOf } from "../client/errors";
import { CloudflareManager } from "../client/manager";

/** An R2 bucket's identity, decoded from the create/list response. Buckets are addressed by name, not id. */
export const R2BucketInfo = z
  .object({
    name: z.string().describe("The bucket name — R2's sole address for a bucket (no separate uuid id)."),
  })
  .describe("A Cloudflare R2 bucket's identity, as returned by the create/list endpoints.");
export type R2BucketInfo = z.output<typeof R2BucketInfo>;

/** One R2 bucket lock rule: objects under `prefix` cannot be overwritten or deleted while its condition holds. */
export const R2LockRule = z
  .object({
    id: z.string().describe("The rule's id, unique within the bucket."),
    enabled: z.boolean().describe("Whether the rule is in force."),
    prefix: z.string().optional().describe("The key prefix it covers. Absent or empty covers every object."),
    condition: z
      .discriminatedUnion("type", [
        z
          .object({
            type: z.literal("Age").describe("Locked for a time after each object is written."),
            maxAgeSeconds: z.number().describe("How long, in seconds."),
          })
          .describe("Locked for an age."),
        z
          .object({
            type: z.literal("Date").describe("Locked until a date."),
            date: z.string().describe("The date, ISO-8601."),
          })
          .describe("Locked until a date."),
        z.object({ type: z.literal("Indefinite").describe("Locked for ever.") }).describe("Locked for ever."),
      ])
      .describe("How long the objects stay locked."),
  })
  .describe("An R2 bucket lock rule.");
export type R2LockRule = z.output<typeof R2LockRule>;

/** One R2 object lifecycle rule. Only the fields an abort rule needs are read; the rest are kept as they came. */
const R2LifecycleRule = z
  .looseObject({
    id: z.string().describe("The rule's id, unique within the bucket."),
    enabled: z.boolean().describe("Whether the rule is in force."),
    conditions: z
      .looseObject({
        prefix: z.string().optional().describe("The key prefix it covers. Absent or empty covers every object."),
      })
      .describe("What the rule applies to."),
    abortMultipartUploadsTransition: z
      .looseObject({
        condition: z
          .looseObject({
            type: z.string().describe("The condition's kind, `Age`."),
            maxAge: z.number().describe("Seconds after an upload starts."),
          })
          .optional()
          .describe("When an upload is aborted."),
      })
      .optional()
      .describe("Aborts incomplete multipart uploads."),
  })
  .describe("An R2 object lifecycle rule.");
type R2LifecycleRule = z.output<typeof R2LifecycleRule>;

/** What asking for an abort rule did. */
export type R2LifecycleOutcome = "set" | "already";

/** What deleting a bucket found. */
export type R2BucketDeletion = "deleted" | "missing" | "not_empty";

/** Cloudflare's code for a bucket delete refused because the bucket still holds something. */
const BUCKET_NOT_EMPTY = 10008;

/** What asking for an indefinite lock did. */
export type R2LockOutcome = "locked" | "already";

/** One page of a bucket's objects, as the Cloudflare API lists them. */
const R2ObjectPage = z
  .object({
    result: z
      .array(z.looseObject({ key: z.string().describe("The object's key.") }).describe("One object."))
      .describe("The page's objects."),
    result_info: z
      .looseObject({
        cursor: z.string().nullish().describe("Where the next page starts."),
        is_truncated: z.boolean().nullish().describe("Whether another page follows."),
      })
      .nullish()
      .describe("Paging."),
  })
  .describe("One page of an R2 bucket's objects.");

/**
 * Account-level R2 control plane: **create and delete buckets**. Customers use this to stand up and
 * tear down per-environment buckets (e.g. ephemeral staging), and worktree teardown uses it to
 * reconcile/prune feature-scoped buckets. Unlike {@link CloudflareR2Manager}, which operates within
 * one already-provisioned bucket (presigned object URLs), this manager is account-scoped and
 * addresses buckets **by name** — R2 buckets carry no separate uuid id the way D1 databases do.
 */
export class CloudflareR2Provisioner extends CloudflareManager {
  getServiceType(): string {
    return "Cloudflare R2 (control plane)";
  }

  /** Prove access by listing buckets — a read, never a destructive create/delete. Never throws. */
  async validateServiceAccess(): Promise<boolean> {
    try {
      await this.getClient().r2.buckets.list({ account_id: this.accountId });
      return true;
    } catch {
      return false;
    }
  }

  /** Find a bucket by exact name in the account, or `null` — for idempotent provisioning. */
  async findBucketByName(name: string): Promise<R2BucketInfo | null> {
    const buckets = await this.listBuckets();
    return buckets.find((bucket) => bucket.name === name) ?? null;
  }

  /**
   * List every bucket in the account. R2's bucket list is cursor-paginated (a single call returns only
   * one page, unlike D1/KV whose SDK list auto-paginates), so this drains every page via `start_after` —
   * the name of the last bucket seen — until a page comes back empty, then returns them all. Skips entries
   * with no name.
   */
  async listBuckets(): Promise<R2BucketInfo[]> {
    return cloudflareRequest("list R2 buckets", async () => {
      const buckets: R2BucketInfo[] = [];
      let startAfter: string | undefined;
      for (;;) {
        const response = await this.getClient().r2.buckets.list({
          account_id: this.accountId,
          per_page: 1000,
          ...(startAfter ? { start_after: startAfter } : {}),
        });
        const page = response.buckets ?? [];
        if (page.length === 0) break;
        for (const bucket of page) {
          const parsed = R2BucketInfo.safeParse(bucket);
          if (parsed.success) buckets.push(parsed.data);
        }
        const last = page[page.length - 1]?.name;
        if (!last || last === startAfter) break; // no name to page past, or the cursor didn't advance.
        startAfter = last;
      }
      return buckets;
    });
  }

  /** Create an R2 bucket by name; returns its name. */
  async createBucket(name: string): Promise<R2BucketInfo> {
    const response = await cloudflareRequest(`create R2 bucket ${name}`, () =>
      this.getClient().r2.buckets.create({ account_id: this.accountId, name }),
    );
    return decodeResponse(R2BucketInfo, response, "R2 bucket create");
  }

  /** The bucket's lock rules. A bucket with none answers an empty list. */
  async bucketLockRules(name: string): Promise<R2LockRule[]> {
    const response = await cloudflareRequest(`read lock rules of R2 bucket ${name}`, () =>
      this.getClient().r2.buckets.locks.get(name, { account_id: this.accountId }),
    );
    return (
      decodeResponse(
        z.object({ rules: z.array(R2LockRule).optional() }).describe("A bucket's lock rules."),
        response,
        "R2 bucket lock rules",
      ).rules ?? []
    );
  }

  /** Whether some enabled rule locks every object under `prefix` indefinitely. */
  static locksPrefixIndefinitely(rules: readonly R2LockRule[], prefix: string): boolean {
    return rules.some(
      (rule) => rule.enabled && rule.condition.type === "Indefinite" && prefix.startsWith(rule.prefix ?? ""),
    );
  }

  /** Whether the bucket's rules lock every object under `prefix` indefinitely, read from the account. */
  async prefixLockedIndefinitely(name: string, prefix: string): Promise<boolean> {
    return CloudflareR2Provisioner.locksPrefixIndefinitely(await this.bucketLockRules(name), prefix);
  }

  /**
   * Lock every object under `prefix` indefinitely, beside whatever rules the bucket already has. Idempotent: a
   * rule already in force is left alone and answered `already`. The update replaces the bucket's whole rule set,
   * so the existing rules are read and written back with the new one — never dropped.
   */
  async lockPrefixIndefinitely(name: string, prefix: string, id: string): Promise<R2LockOutcome> {
    const rules = await this.bucketLockRules(name);
    if (CloudflareR2Provisioner.locksPrefixIndefinitely(rules, prefix)) return "already";
    const next = [
      ...rules.filter((rule) => rule.id !== id),
      { id, enabled: true, prefix, condition: { type: "Indefinite" as const } },
    ];
    await cloudflareRequest(`lock R2 bucket ${name}`, () =>
      this.getClient().r2.buckets.locks.update(name, { account_id: this.accountId, rules: next }),
    );
    return "locked";
  }

  /** The bucket's lifecycle rules. A bucket with none, or one R2 answers 404 for, has none. */
  private async lifecycleRules(name: string): Promise<R2LifecycleRule[]> {
    const response = await cloudflareRequest(`read lifecycle rules of R2 bucket ${name}`, async () => {
      try {
        return await this.getClient().r2.buckets.lifecycle.get(name, { account_id: this.accountId });
      } catch (error) {
        if (isNotFoundError(error)) return { rules: [] };
        throw error;
      }
    });
    return (
      decodeResponse(
        z.object({ rules: z.array(R2LifecycleRule).optional() }).describe("A bucket's lifecycle rules."),
        response,
        "R2 bucket lifecycle rules",
      ).rules ?? []
    );
  }

  /** The ids of the bucket's lifecycle rules: how a caller recognizes a bucket it set a rule on. */
  async lifecycleRuleIds(name: string): Promise<string[]> {
    return (await this.lifecycleRules(name)).map((rule) => rule.id);
  }

  /** Disable the bucket's R2 Data Catalog. A bucket or catalog already gone is not an error. */
  async disableDataCatalog(name: string): Promise<void> {
    await cloudflareRequest(`disable the data catalog of R2 bucket ${name}`, async () => {
      try {
        await this.getClient().r2DataCatalog.disable(name, { account_id: this.accountId });
      } catch (error) {
        if (!isNotFoundError(error)) throw error;
      }
    });
  }

  /**
   * Abort every incomplete multipart upload in a bucket `maxAgeSeconds` after it starts, through a lifecycle rule
   * named `id` covering every key, beside whatever rules the bucket already has. Idempotent: a rule with that id and
   * age already in force is left alone and answered `already`. The update replaces the bucket's whole rule set, so the
   * existing rules are read and written back — never dropped.
   */
  async abortIncompleteUploadsAfter(name: string, maxAgeSeconds: number, id: string): Promise<R2LifecycleOutcome> {
    const rules = await this.lifecycleRules(name);
    const ours: R2LifecycleRule = {
      id,
      enabled: true,
      conditions: { prefix: "" },
      abortMultipartUploadsTransition: { condition: { type: "Age", maxAge: maxAgeSeconds } },
    };
    const existing = rules.find((rule) => rule.id === id);
    if (
      existing?.enabled === true &&
      (existing.conditions.prefix ?? "") === "" &&
      existing.abortMultipartUploadsTransition?.condition?.maxAge === maxAgeSeconds
    ) {
      return "already";
    }
    // R2 reads a rule covering every key back with `conditions: {}`, and its PUT is typed to take a prefix.
    const kept = rules.map((rule) => ({
      ...rule,
      conditions: { ...rule.conditions, prefix: rule.conditions.prefix ?? "" },
    }));
    const next =
      existing === undefined ? [...kept, ours] : kept.map((rule) => (rule.id === id ? { ...rule, ...ours } : rule));
    await cloudflareRequest(`set lifecycle rules of R2 bucket ${name}`, () =>
      this.getClient().r2.buckets.lifecycle.update(name, {
        account_id: this.accountId,
        rules: next as LifecycleUpdateParams["rules"],
      }),
    );
    return "set";
  }

  /**
   * Delete every object in a bucket through the Cloudflare API, one page of keys at a time, and answer how many went.
   * A bucket already gone counts as empty. It needs no S3 key pair, which `CloudflareR2Manager.emptyBucket` does, and
   * it aborts no multipart upload, which only the S3 protocol can list. A deleted Pipelines sink can leave one, so a
   * bucket a sink wrote may still refuse {@link deleteBucketIfEmpty} afterwards. Destructive and unrecoverable; the
   * caller owns the confirmation.
   */
  async emptyBucket(name: string): Promise<number> {
    const base = `/accounts/${this.accountId}/r2/buckets/${encodeURIComponent(name)}/objects`;
    let deleted = 0;
    let cursor: string | undefined;
    for (;;) {
      const listed = await cloudflareRequest(`list objects in R2 bucket ${name}`, async () => {
        try {
          return await this.getClient().get(base, {
            query: { per_page: 1000, ...(cursor === undefined ? {} : { cursor }) },
          });
        } catch (error) {
          if (isNotFoundError(error)) return null;
          throw error;
        }
      });
      if (listed === null) return deleted;
      const page = decodeResponse(R2ObjectPage, listed, "R2 object list");
      for (const object of page.result) {
        await cloudflareRequest(`delete R2 object ${object.key}`, async () => {
          try {
            await this.getClient().delete(`${base}/${encodeURIComponent(object.key)}`);
          } catch (error) {
            if (!isNotFoundError(error)) throw error;
          }
        });
        deleted += 1;
      }
      cursor = page.result_info?.cursor ?? undefined;
      if (page.result_info?.is_truncated !== true || cursor === undefined || page.result.length === 0) return deleted;
    }
  }

  /**
   * Delete an R2 bucket by name, and answer what it found: `deleted`, `missing` for a bucket already gone, or
   * `not_empty` when R2 refuses because the bucket still holds something, such as an incomplete multipart upload the
   * object listing does not show. Every other failure throws, as {@link deleteBucket} does.
   */
  async deleteBucketIfEmpty(name: string): Promise<R2BucketDeletion> {
    return cloudflareRequest(`delete R2 bucket ${name}`, async () => {
      try {
        await this.getClient().r2.buckets.delete(name, { account_id: this.accountId });
        return "deleted";
      } catch (error) {
        if (isNotFoundError(error)) return "missing";
        if (statusOf(error) === 409 && cloudflareApiErrors(error).some((entry) => entry.code === BUCKET_NOT_EMPTY)) {
          return "not_empty";
        }
        throw error;
      }
    });
  }

  /**
   * Delete an R2 bucket by name. Idempotent — a missing bucket is not an error, so teardown can re-run safely.
   *
   * **The bucket must already be empty.** R2 rejects the delete otherwise, and "empty" includes multipart
   * uploads that were never completed — parts nothing in this control plane can even see. Emptying is an
   * S3-protocol operation: call `CloudflareR2Manager.emptyBucket` first, which needs the S3 key pair.
   */
  async deleteBucket(name: string): Promise<void> {
    await cloudflareRequest(`delete R2 bucket ${name}`, async () => {
      try {
        await this.getClient().r2.buckets.delete(name, { account_id: this.accountId });
      } catch (error) {
        if (isNotFoundError(error)) return;
        throw error;
      }
    });
  }
}
