// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { Migration } from "kysely/migration";
import { auth_0001_init } from "./0001_init";
import { auth_0002_session_authenticated_at } from "./0002_session_authenticated_at";
import { auth_0003_account_issuer_nullable } from "./0003_account_issuer_nullable";
import { auth_0004_user_lifecycle } from "./0004_user_lifecycle";
import { auth_0005_purge_once } from "./0005_purge_once";
import { auth_0006_verification_outcomes } from "./0006_verification_outcomes";
import { auth_0007_erasure_record } from "./0007_erasure_record";
import { auth_0008_last_active } from "./0008_last_active";
import { auth_0009_attestation_challenges } from "./0009_attestation_challenges";
import { auth_0010_app_attest_keys } from "./0010_app_attest_keys";
import { auth_0011_retained_basis_key } from "./0011_retained_basis_key";
import { auth_0012_handles } from "./0012_handles";
import { auth_0013_guest } from "./0013_guest";
import { auth_0014_handle_blocks } from "./0014_handle_blocks";

/**
 * Every migration `@pithy-sh/auth` ships, keyed as `pithy migrate` composes them.
 *
 * **One definition, many readers, and the reason is a real failure.** `capability.ts` composes these into
 * the live registry, and five test harnesses each build a set to stand a schema up against — `liveApp`,
 * the route suites, the schema-drift gate, the admin suites. Every one of them had written
 * `{ "0001_init": auth_0001_init }` out by hand, which was correct for exactly as long as there was one
 * migration. Adding a `0002` turned all five into a schema one column short of the code, and the symptom
 * was `table pithy_auth_sessions has no column named authenticated_at` in thirteen unrelated tests.
 *
 * Every later migration is appended here and reaches every reader, which is the point. `0001_init.workers.test.ts` is deliberately not a reader:
 * its subject is that one migration's own `up` and `down`, so it names it directly.
 */
export const AUTH_MIGRATIONS = {
  "0001_init": auth_0001_init,
  "0002_session_authenticated_at": auth_0002_session_authenticated_at,
  "0003_account_issuer_nullable": auth_0003_account_issuer_nullable,
  "0004_user_lifecycle": auth_0004_user_lifecycle,
  "0005_purge_once": auth_0005_purge_once,
  "0006_verification_outcomes": auth_0006_verification_outcomes,
  "0007_erasure_record": auth_0007_erasure_record,
  "0008_last_active": auth_0008_last_active,
  "0009_attestation_challenges": auth_0009_attestation_challenges,
  "0010_app_attest_keys": auth_0010_app_attest_keys,
  "0011_retained_basis_key": auth_0011_retained_basis_key,
  "0013_guest": auth_0013_guest,
} as const;

/**
 * The migrations `auth({ handles })` adds, beside {@link AUTH_MIGRATIONS}. Composed only while handles are on, so a
 * project without them has none of their tables.
 */
export const AUTH_HANDLE_MIGRATIONS = {
  "0012_handles": auth_0012_handles,
  "0014_handle_blocks": auth_0014_handle_blocks,
} as const;

/** Every migration a composition runs: the kit's own, and the handle tables when handles are on. */
export function authMigrations(handles: boolean): Record<string, Migration> {
  return handles ? { ...AUTH_MIGRATIONS, ...AUTH_HANDLE_MIGRATIONS } : { ...AUTH_MIGRATIONS };
}
