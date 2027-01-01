// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { Locale } from "@pithy-sh/core/src/i18n/locale";

/**
 * The columns Pithy adds to Better Auth's own tables, declared **once**.
 *
 * Better Auth owns every read and write to `pithy_auth_users` and `pithy_auth_sessions` through its
 * Kysely adapter, and it writes only the fields its options declare. So a column that exists in the
 * migration and in the `User` Zod object and *not* here is null forever and absent from every user
 * object the instance returns — a migration and a schema field that silently did nothing.
 *
 * `makeAuth`'s live options (`../instance/auth.ts`) and `../migrations/kitSchema.ts` both import these objects, and
 * `kitSchema.test.ts` holds the baseline in `../migrations/pluginTables.ts` to the second. Leave a kit column out of
 * that baseline and it reads as something an adopter's plugin brought, so a plugin that also declares a user
 * `locale` emits `ALTER TABLE … ADD COLUMN locale` against a table that already has one. That fails part-way through
 * a migration D1 cannot roll back, because it has no transactional DDL.
 */

/**
 * The account-lifecycle columns on `pithy_auth_users`: whether this account is suspended or deleted, and until
 * when, and when it last opened a session.
 *
 * **Declared here so a session read already carries them.** Better Auth returns every declared field on
 * the user it resolves for a session, so the middleware that fills `AuthContext` reads the account's state
 * off the row it has already loaded — enforcement costs no query and no join. Left out of this object, the
 * columns would exist and every session would read as unrestricted.
 *
 * **`input: false` on all of them, and that is the security property.** An account's state is something done *to*
 * it, by an operator or by its owner through the kit's own deletion route, never a field its holder may write.
 * With `input: true`, one `updateUser({ suspendedAt: null })` would lift a suspension.
 *
 * **`type: "number"`, not `"date"`.** Only the kit writes these, through its own Kysely, in the house
 * ms-epoch convention (`../data/betterAuth.ts` says why they differ from their neighbors). `"date"` would
 * have Better Auth convert what it hands back, and a `"date"` that the adapter believes is ISO text while
 * the column holds an integer is a column that reads back as the wrong thing. As a number it arrives
 * exactly as stored, and `SQLiteDate` decodes it.
 */
const LIFECYCLE_FIELDS = {
  suspendedAt: { type: "number", required: false, input: false },
  suspendedUntil: { type: "number", required: false, input: false },
  deletedAt: { type: "number", required: false, input: false },
  purgeAfter: { type: "number", required: false, input: false },
  // When the account last opened a session, stamped by `session.create.after`, never by a caller.
  lastActiveAt: { type: "number", required: false, input: false },
} as const;

/**
 * The extra `pithy_auth_users` columns.
 *
 * **`locale` is `input: true`, deliberately, and that is the whole point of the column.** Every other
 * extra field the kit declares is server-set — {@link KIT_SESSION_FIELDS} is `input: false` because a
 * client that could name its own device or token family could name somebody else's. A locale is the
 * opposite: it is the reader's own preference, and the flow it exists for is a signed-in reader
 * switching language and having the choice follow them to their next device. Refusing client input
 * would leave an admin route as the only way to store a preference, which is not a thing a reader has.
 *
 * **What makes that safe is the validator, not the type.** `type: "string"` alone would let a caller
 * write any string into a column every read passes through `User.parse` — so one `updateUser` with a
 * megabyte of junk would poison that row, and the admin listing that reads a page of rows would then
 * throw for every operator rather than only for the author. Better Auth runs `validator.input` on the
 * supplied value and answers 400 on a failure (`parseInputData`), so the same schema that guards the
 * read guards the write, one hop earlier.
 *
 * **And it is `Locale.nullable()`, not `Locale`.** The column is nullable, the `User` field is
 * nullable, `AdminUserView` is nullable, and every one of those says the same thing: null is "this
 * reader has not chosen", which is what makes the server fall back to `Accept-Language`. A validator
 * that accepted a tag but refused `null` would let a reader pick a language and never take it back —
 * `updateUser({ locale: null })` answering 400 for the one state the schema calls ordinary.
 */
export const KIT_USER_FIELDS = {
  locale: { type: "string", required: false, input: true, validator: { input: Locale.nullable() } },
  ...LIFECYCLE_FIELDS,
  /**
   * Whether the account is a guest. Keyed as Better Auth's anonymous plugin writes it, over the kit's own column.
   * Server-set, so a guest cannot clear it and an account cannot claim it. It has no default here, since the column
   * has one: Better Auth writes a default on every sign-up, and a Worker running ahead of its migrations would then
   * sign nobody up.
   */
  isAnonymous: { type: "boolean", required: false, input: false, fieldName: "isGuest" },
} as const;

/**
 * The extra `pithy_auth_sessions` columns: the bound device, the refresh-token family carried across rotations, and
 * when the holder last authenticated.
 *
 * **`input: false` on all three.** These are server-set facts about a session. A client able to name its own device
 * id or token family could name somebody else's, and one able to name its own authentication time would defeat the
 * link-freshness gate outright.
 *
 * **`authenticatedAt` is `type: "date"`, not `"string"`.** The adapter converts `Date` to and from ISO-8601 only for
 * that type.
 *
 * **`authenticatedAt` has no `defaultValue`.** Better Auth's `createSession` spreads the defaults into the row after
 * the caller's override, so a default would overwrite the value `rotateToken` carries forward, and a stolen refresh
 * token could then refresh its own authentication time. The `session.create.before` hook stamps it instead.
 *
 * `authenticatedAt` is `required: false` because a session may have no recorded authentication time.
 */
export const KIT_SESSION_FIELDS = {
  deviceId: { type: "string", required: false, input: false },
  familyId: { type: "string", required: false, input: false },
  authenticatedAt: { type: "date", required: false, input: false },
} as const;
