// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import { createDatabase, type DatabaseSchema } from "@pithy-sh/core/src/data/db";
import type { Kysely } from "kysely";
import { AppAttestKey } from "./appAttestKey";
import { AttestationChallenge } from "./attestationChallenge";
import { Account, Jwks, RateLimit, Session, User, Verification } from "./betterAuth";
import { Device } from "./device";
import { HandleBlock, HandleHold, UserHandle } from "./handle";
import { RotatedToken } from "./rotatedToken";
import { UserLifecycleEvent } from "./userLifecycle";
import { VerificationOutcome } from "./verificationOutcome";

/**
 * The auth capability's table map: camelCase keys, so `CamelCasePlugin` emits the snake_case
 * `pithy_auth_*` SQL. One source of truth shared by the capability wiring, the Better-Auth instance
 * (whose Kysely adapter wraps this same Kysely), the device registry, and the migration.
 *
 * The first six tables are Better-Auth-managed; `pithyAuthDevices`, `pithyAuthRotatedTokens`,
 * `pithyAuthUserLifecycle`, `pithyAuthVerificationOutcomes`, `pithyAuthAttestationChallenges` and `pithyAuthAppAttestKeys` are ours. Setting Better Auth's `modelName` to these exact camelCase keys lets the one `CamelCasePlugin`
 * own the camelCase ↔ snake_case boundary uniformly for both Better Auth's queries and our migration DDL.
 */
export const authTables = {
  pithyAuthUsers: User,
  pithyAuthSessions: Session,
  pithyAuthAccounts: Account,
  pithyAuthVerifications: Verification,
  pithyAuthJwks: Jwks,
  pithyAuthRateLimit: RateLimit,
  pithyAuthDevices: Device,
  pithyAuthRotatedTokens: RotatedToken,
  pithyAuthUserLifecycle: UserLifecycleEvent,
  pithyAuthVerificationOutcomes: VerificationOutcome,
  pithyAuthAttestationChallenges: AttestationChallenge,
  pithyAuthAppAttestKeys: AppAttestKey,
};
export type AuthTables = typeof authTables;

/** The typed Kysely view over the auth tables — shared by the Better-Auth adapter and the device registry. */
export type AuthDatabase = Kysely<DatabaseSchema<AuthTables>>;

/** Build the auth Kysely over a D1 binding. Carries `CamelCasePlugin`, so query code stays camelCase. */
export function authDatabase(d1: D1Database): AuthDatabase {
  return createDatabase(d1, authTables);
}

/**
 * The tables `auth({ handles })` adds: each account's handle, the handles held after a change or an
 * erasure, and the handles an operator blocked.
 * Declared and migrated only while handles are on.
 */
export const authHandleTables = {
  pithyAuthHandles: UserHandle,
  pithyAuthHandleHolds: HandleHold,
  pithyAuthHandleBlocks: HandleBlock,
};
export type AuthHandleTables = typeof authHandleTables;

/** The auth Kysely with the handle tables beside the rest. */
export type HandleDatabase = Kysely<DatabaseSchema<AuthTables & AuthHandleTables>>;

/** Build the auth Kysely with the handle tables, over a D1 binding. */
export function handleDatabase(d1: D1Database): HandleDatabase {
  return createDatabase(d1, { ...authTables, ...authHandleTables });
}
