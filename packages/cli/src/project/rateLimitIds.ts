// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { createHash } from "node:crypto";

/**
 * **The `namespace_id` a rate limiter is written with.**
 *
 * Cloudflare has the adopter choose this, and it is the counter's identity across the whole account: two bindings
 * on one id count together for a given key, in different Workers and different projects alike. So the id is derived
 * from everything that tells one limiter from another: the project, the environment, the Worker and the binding.
 *
 * Derived rather than counted, so it is **stable**: the same four always give the same id, across a re-add and
 * whatever order capabilities were composed in. A positional counter would renumber every limiter the moment one
 * was removed, silently merging two budgets.
 *
 * **Stable is not retrofitted.** An entry is written once and its id is never revisited, because changing one
 * re-partitions a counter under running traffic. Where an entry differs from what is derived here, `pithy doctor`
 * reports it and the adopter decides.
 */

/** The lowest id derived here: above every four-digit id a limiter may already hold. */
export const RATE_LIMIT_ID_MIN = 10_000;
/** The highest: the last one a feature can offset into its own range (`feature/ratelimits.ts`). */
export const RATE_LIMIT_ID_MAX = 999_999_999;

/** What tells one rate limiter from another in an account. */
export interface RateLimiterIdentity {
  /** The project's name. */
  project: string;
  /** The Worker's `apps/` directory name. */
  worker: string;
  /** The environment its stanza is: `dev` for the top-level one. */
  env: string;
  /** The binding's name. */
  binding: string;
}

/** The `namespace_id` for one rate limiter. The parts are encoded so that no two different limiters read the same. */
export function rateLimitNamespaceId({ project, worker, env, binding }: RateLimiterIdentity): string {
  const digest = createHash("sha256")
    .update(JSON.stringify([project, env, worker, binding]))
    .digest();
  return String(RATE_LIMIT_ID_MIN + (digest.readUIntBE(0, 6) % (RATE_LIMIT_ID_MAX - RATE_LIMIT_ID_MIN + 1)));
}
