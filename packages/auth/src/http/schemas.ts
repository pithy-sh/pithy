// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { JsonDate } from "@pithy-sh/core/src/data/codecs";
import { MAX_PAGE_SIZE } from "@pithy-sh/core/src/data/cursor";
import { freeText } from "@pithy-sh/core/src/http/freeText";
import { pii } from "@pithy-sh/core/src/privacy/classes";
import { z } from "zod";
import { DevicePlatform } from "../data/device";
import { VerificationState, VerificationType } from "../data/verificationOutcome";
import { MAX_REASON } from "../lifecycle/reason";

/**
 * The request schemas for the auth routes Pithy owns. Validation happens at the HTTP boundary
 * (CLAUDE.md §Zod), declared on the route line with `validate(target, Schema)` — so
 * reading `routes.ts` and `adminRoutes.ts` tells you what each route accepts without opening a handler.
 *
 * Only Pithy's own routes appear here. Everything under `basePath` that Better Auth owns validates
 * itself, behind a catch-all that must hand it an unread request body.
 *
 * Every schema below the first is a bound on something a **management client** chose. Verified is not
 * the same as trusted: a control-plane credential proves who is calling, not that their pagination is
 * sane, and a client with a bug asks for a million user rows exactly as easily as a hostile one does.
 */

/**
 * The body of `POST /devices/revoke` and of the admin `POST /admin/users/:userId/devices/revoke`.
 * `deviceId` is client-minted (it arrives as the `x-pithy-device-id` header at sign-in), so it is
 * bounded rather than shape-checked: a well-formed id that matches no row must still reach the handler,
 * which answers `{ revoked: 0 }`.
 */
export const RevokeDeviceBody = z
  .object({
    deviceId: z
      .string()
      .min(1)
      .max(256)
      .describe("The id of the device to revoke — the client-generated id it registered at sign-in."),
  })
  .describe("The body identifying which device to revoke — the caller's own, or an admin-named user's.");
export type RevokeDeviceBody = z.output<typeof RevokeDeviceBody>;

/**
 * The body of `POST /handoff`: the one-time code a redirect sign-in left on the app's link, and the verifier whose
 * challenge the sign-in carried. Bounded rather than shape-checked, so a malformed code or verifier is refused, and
 * the code spent, by the same trade that refuses a spent code, with the same answer.
 */
export const HandoffExchangeBody = z
  .object({
    code: z
      .string()
      .min(1)
      .max(256)
      .describe("The one-time code from the `code` parameter of the deep link the sign-in returned to."),
    verifier: z
      .string()
      .min(1)
      .max(256)
      .describe(
        "The random verifier the app made before the sign-in started: 43 to 128 characters from `A-Z a-z 0-9 - . _ ~`, as RFC 7636 shapes it. Its S256 digest is the `handoff_challenge` the sign-in's `callbackURL` carried.",
      ),
  })
  .describe("The code a native app trades for its session after a redirect sign-in, with the verifier that binds it.");
export type HandoffExchangeBody = z.output<typeof HandoffExchangeBody>;

/** `POST {base}/guest/email/request`: the email a guest wants on its account. */
export const GuestEmailRequestBody = z
  .object({
    email: pii(z.email()).describe("The email to add. A code is mailed to it."),
  })
  .describe("The email a guest wants to add.");
export type GuestEmailRequestBody = z.output<typeof GuestEmailRequestBody>;

/** `POST {base}/guest/email/confirm`: the email again, and the code mailed to it. */
export const GuestEmailConfirmBody = z
  .object({
    email: pii(z.email()).describe("The email the code was mailed to."),
    code: z.string().min(1).max(32).describe("The one-time code from the mail."),
  })
  .describe("The email a guest is adding and the code that proves it.");
export type GuestEmailConfirmBody = z.output<typeof GuestEmailConfirmBody>;

/** `POST {base}/attestation/ios/keys`: an App Attest key and Apple's attestation of it. */
export const AppAttestKeyBody = z
  .object({
    challenge: z
      .string()
      .min(1)
      .max(128)
      .describe(
        "A challenge from `POST {base}/attestation/challenge`. The app passes SHA-256 of its characters to `attestKey` as the client data hash. Spent by this request, pass or fail.",
      ),
    keyId: z
      .string()
      .min(1)
      .max(256)
      .describe("The key identifier `generateKey` returned, base64 as Apple hands it over."),
    attestation: z
      .string()
      .min(1)
      .max(16_384)
      .describe("The attestation object `attestKey` returned, base64 as Apple hands it over."),
  })
  .describe("A new App Attest key for this server to verify and register before the app makes assertions with it.");
export type AppAttestKeyBody = z.output<typeof AppAttestKeyBody>;

/** The providers a native app can sign in with through the system browser: every redirect provider auth offers. */
export const RedirectProvider = z
  .enum(["apple", "facebook", "github", "google", "microsoft"])
  .describe(
    "A sign-in provider that completes in the browser, by redirect. Whether this Worker enables it is its config's call.",
  );
export type RedirectProvider = z.output<typeof RedirectProvider>;

/**
 * The query of `GET /sign-in/social/start`, the address a native app opens in the system browser's sign-in sheet.
 * Bounded rather than shape-checked: the handler holds `callbackURL` to `trustedOrigins` and to carrying a
 * `handoff_challenge`, and Better Auth checks both URLs again when the sign-in starts.
 */
export const SocialSignInStartQuery = z
  .object({
    provider: RedirectProvider,
    callbackURL: z
      .string()
      .min(1)
      .max(2048)
      .describe(
        "The app's own link, in `trustedOrigins`, carrying the `handoff_challenge` the app made: where the sign-in returns with a one-time code.",
      ),
    errorCallbackURL: z
      .string()
      .min(1)
      .max(2048)
      .optional()
      .describe(
        "Where a refused sign-in returns, with an `error` parameter. In `trustedOrigins`. Absent, a refusal lands on the auth error page.",
      ),
  })
  .describe(
    "A native redirect sign-in, started in the system browser so the provider's state cookie lands in its jar.",
  );
export type SocialSignInStartQuery = z.output<typeof SocialSignInStartQuery>;

/**
 * The user id in the path of every single-user admin route.
 *
 * Bounded rather than `.uuid()`: Better Auth's id generator is configurable and its default is not a
 * UUID, so a UUID shape here would 404 — as a 400 — every user in a project that changed it. The schema
 * constrains the string; the handler still does the lookup and raises its own `core/not_found`.
 */
export const UserIdParam = z
  .object({
    userId: z.string().min(1).max(255).describe("The user's id, as `pithy_auth_users.id` stores it."),
  })
  .describe("The path parameters of every admin route that names one user.");
export type UserIdParam = z.output<typeof UserIdParam>;

/** How many rows a paged admin listing returns, when the caller names a number. */
const PageLimit = z.coerce
  .number()
  .int()
  .min(1)
  .max(MAX_PAGE_SIZE)
  .optional()
  .describe("How many rows to return. Bounded, because a verified client can still have a bug.");

/** Where a paged admin listing resumes. */
const PageCursorParam = z
  .string()
  .max(512)
  .optional()
  .describe("Where to resume, from the previous page's `nextCursor`. Opaque; a malformed one is a first page.");

/** A signup-window bound, as ISO-8601, decoded to a `Date` by the schema so the handler takes a typed value. */
const SignupBound = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

/** Where an account stands now, as a listing or a search narrows to it. */
const UserStateFilter = z
  .enum(["active", "suspended", "deleted"])
  .describe(
    "Narrow to where the account stands now: `active`, `suspended` or `deleted`. A suspension whose end has passed reads `active`, as enforcement reads it.",
  );

/** The narrowing a listing and a search share, beside `verified`, which a query and a body spell differently. */
const userFilterFields = {
  state: UserStateFilter.optional().describe(
    "Narrow to where the account stands now: `active`, `suspended` or `deleted`. A suspension whose end has passed reads `active`, as enforcement reads it.",
  ),
  since: SignupBound.optional().describe("Created at or after this instant, ISO-8601. Inclusive."),
  until: SignupBound.optional().describe("Created before this instant, ISO-8601. Exclusive."),
  cursor: PageCursorParam,
};

/** A signup window that ends before it starts holds nothing. */
const SIGNUP_WINDOW_ORDER = {
  message: "`since` must be before `until`. A window that ends before it starts holds nothing.",
};

/** Whether a signup window is in order: either bound may be absent. */
function windowInOrder(query: { since?: Date | undefined; until?: Date | undefined }): boolean {
  return query.since === undefined || query.until === undefined || query.since < query.until;
}

/**
 * The user listing query. Strict, and there is no `search`: a search term is usually somebody's address, and
 * a query string is written to every request log, so a search is {@link SearchUsersBody}, in a body. A
 * client still sending `?search=` is refused as `validation/invalid_input` rather than handed every user as
 * though they were the match.
 */
export const ListUsersQuery = z
  .object({
    ...userFilterFields,
    verified: z
      .enum(["true", "false"])
      .describe("`true` or `false`.")
      .transform((value) => value === "true")
      .optional()
      .describe("`true` for the users whose address is verified, `false` for those whose is not. Both when absent."),
    limit: PageLimit,
  })
  .strict()
  .refine(windowInOrder, SIGNUP_WINDOW_ORDER)
  .describe(
    "The user listing query: which standing, verification and signup window to narrow to, how many to return, and where to resume. To search by address or name, POST to `/admin/users/search`.",
  );
export type ListUsersQuery = z.output<typeof ListUsersQuery>;

/**
 * The body of `POST {base}/admin/users/search`: the term, the listing's filters, and the cursor, all in a body
 * so the term never reaches a request log. Pages exactly as the listing does.
 */
export const SearchUsersBody = z
  .object({
    search: freeText(z.string().trim().min(1).max(200)).describe(
      "Free text matched against email and display name. `%` and `_` are escaped rather than treated as wildcards, so an address containing an underscore matches itself and nothing else.",
    ),
    ...userFilterFields,
    cursor: z
      .string()
      .max(512)
      .nullish()
      .transform((value) => value ?? undefined)
      .describe(
        "Where to resume, from the previous page's `nextCursor`, passed back as it came: `null` or absent is a first page. Opaque; a malformed one is a first page.",
      ),
    verified: z
      .boolean()
      .optional()
      .describe("`true` for the users whose address is verified, `false` for those whose is not. Both when absent."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_PAGE_SIZE)
      .optional()
      .describe("How many rows to return. Bounded, because a verified client can still have a bug."),
  })
  .strict()
  .refine(windowInOrder, SIGNUP_WINDOW_ORDER)
  .describe(
    "A user search: the term, which standing, verification and signup window to narrow to, how many to return, and where to resume.",
  );
export type SearchUsersBody = z.output<typeof SearchUsersBody>;

/** The device-registry listing query. */
export const ListDevicesQuery = z
  .object({
    userId: z
      .string()
      .min(1)
      .max(255)
      .optional()
      .describe("Narrow to one user's devices. Absent walks the whole fleet, most-recently-seen first."),
    platform: DevicePlatform.optional().describe("Narrow to one platform."),
    cursor: PageCursorParam,
    limit: PageLimit,
  })
  .describe("The device-registry query: what to filter by, how many to return, and where to resume.");
export type ListDevicesQuery = z.output<typeof ListDevicesQuery>;

/** A window bound on the verification read: ISO-8601 with an offset, decoded to a `Date` here so no handler parses it. */
const WindowBound = z.iso.datetime({ offset: true }).transform((value) => new Date(value));

/**
 * The verification ledger read's query: a window of issue times, what to narrow it to, and where to resume.
 * Both bounds are optional — the last 30 days, ending now — and a window that ends before it starts is refused by
 * the handler, which is where the default is known.
 */
export const ListVerificationsQuery = z
  .object({
    since: WindowBound.optional().describe(
      "The window's start, inclusive, on issue time, ISO-8601. Defaults to 30 days before `until`.",
    ),
    until: WindowBound.optional().describe("The window's end, exclusive, on issue time, ISO-8601. Defaults to now."),
    type: VerificationType.optional().describe("Narrow the rows to one type. The counts always cover every type."),
    state: VerificationState.optional().describe(
      "Narrow the rows to one state, judged at the moment of the read. The counts always cover every state.",
    ),
    cursor: PageCursorParam,
    limit: PageLimit,
  })
  .describe("The verification ledger query: the window, what to narrow the rows to, how many, and where to resume.");
export type ListVerificationsQuery = z.output<typeof ListVerificationsQuery>;

/**
 * The body of `POST /admin/sessions/revoke`.
 *
 * A session **id**, never a session token. The token is the live credential — a management client that
 * could name one would be holding the thing it is revoking, and a route that accepted one would be an
 * oracle for whether a captured token is still valid. The id is the row's public handle, which is what
 * the read routes project.
 */
export const RevokeSessionBody = z
  .object({
    sessionId: z
      .string()
      .min(1)
      .max(255)
      .describe("The session's id, as the admin read routes report it. Not the session token."),
  })
  .describe("The body identifying which single session to revoke.");
export type RevokeSessionBody = z.output<typeof RevokeSessionBody>;

/**
 * Why an account's access is changing — required on both lifecycle routes.
 *
 * Trimmed, then bounded by the same constant the transition enforces, so a reason the transition would refuse
 * is a 400 here rather than a conflict later. Required rather than defaulted: a suspension nobody explained is
 * a lockout the person cannot answer, and the trail would record nothing about why.
 */
const LifecycleReason = freeText(z.string().trim().min(1).max(MAX_REASON)).describe(
  "Why, in a sentence written for the person. A suspension's reason is what every refused sign-in shows them.",
);

/** Whether the person is mailed. */
const Notify = z
  .boolean()
  .optional()
  .describe(
    "Whether to mail the person. Absent is true. The config can turn a lifecycle mail off for every call; this turns it off for one.",
  );

/** The body of `POST /admin/users/:userId/suspend`. */
export const SuspendUserBody = z
  .object({
    reason: LifecycleReason,
    until: JsonDate.optional().describe(
      "When the suspension ends by itself, as an ISO-8601 timestamp. Must be in the future. Absent lasts until a reinstatement. Nothing is written when it passes.",
    ),
    notify: Notify,
  })
  .describe(
    "A suspension: why, until when, and whether to tell the person. Suspending a suspended account restates the reason and the end.",
  );
export type SuspendUserBody = z.output<typeof SuspendUserBody>;

/** The body of `POST /admin/users/:userId/reinstate`. */
export const ReinstateUserBody = z
  .object({ reason: LifecycleReason, notify: Notify })
  .describe("A reinstatement: why, and whether to tell the person. It restores no session.");
export type ReinstateUserBody = z.output<typeof ReinstateUserBody>;

/**
 * How a deletion runs. `soft` is the default and the only thing an omission reaches: the account is shut
 * now and erased once the window closes, restorable until then. `hard` starts the purge at once, with no
 * window, and is reached only by naming it — a typo is a 400, never either mode.
 */
export const DeletionMode = z
  .enum(["soft", "hard"])
  .describe(
    "`soft` (the default): the account is shut now and its data erased once `retention.purgeAfterDays` have passed; it can be restored until then. `hard`: the purge starts now, with no window and nothing to restore.",
  );
export type DeletionMode = z.output<typeof DeletionMode>;

/** The body of `DELETE /admin/users/:userId`. */
export const DeleteUserBody = z
  .object({
    mode: DeletionMode.default("soft").describe(
      "`soft` unless named: the window, then the purge. `hard` purges now. Anything else is refused.",
    ),
    reason: LifecycleReason,
    notify: z
      .boolean()
      .optional()
      .describe(
        "Whether to mail the person. Absent is true. It silences the mail this call sends: the deletion-scheduled notice for `soft`, the deletion-complete notice for `hard`.",
      ),
  })
  .describe("A deletion: soft or hard, why, and whether to tell the person.");
export type DeleteUserBody = z.output<typeof DeleteUserBody>;

/** The body of `POST /admin/users/:userId/restore`. */
export const RestoreUserBody = z
  .object({ reason: LifecycleReason })
  .describe("A restoration inside the purge window: why. It restores no session; the person signs in again.");
export type RestoreUserBody = z.output<typeof RestoreUserBody>;

/**
 * The body of `POST /admin/users/:userId/export`. A disclosure of everything the kit holds about one person
 * says why, like every lifecycle call: the reason goes on the trail beside who asked, and in a body, never a
 * URL, because a reason names the request it answers and often the person who made it.
 */
export const ExportUserBody = z
  .object({
    reason: LifecycleReason.describe(
      "Why this person's data is being exported — the access request it answers. Recorded on the audit trail.",
    ),
  })
  .strict()
  .describe("An export: why it is being made.");
export type ExportUserBody = z.output<typeof ExportUserBody>;

/**
 * The body of `DELETE /account`, the signed-in person deleting their own account.
 *
 * The confirmation is the literal `true`, so a client must say it on purpose: a stray `DELETE` with an empty
 * body, or a form posting `"false"`, deletes nothing. There is no field naming an account — the subject is the
 * session's own, always — and a key that tries is dropped.
 */
export const DeleteAccountBody = z
  .object({
    confirm: z
      .literal(true)
      .describe("Must be `true`. The person confirmed, in your app, that they want their account deleted."),
  })
  .describe("A self-service deletion: the person's own confirmation. Always soft, on the configured window.");
export type DeleteAccountBody = z.output<typeof DeleteAccountBody>;

/**
 * A handle as a caller sends one: bounded, and nothing more. The rule is the handler's, so a handle that breaks it
 * is refused with the code naming the rule (`auth/handle_length`, `auth/handle_charset`), never a bare 400.
 */
const HandleText = z.string().max(256).describe("The handle, as it should be shown.");

/** The body of `PUT /handle`, the signed-in person setting their own handle. */
export const SetHandleBody = z
  .object({ handle: HandleText })
  .describe("The handle to set. The subject is the session's own account; a key naming another is dropped.");
export type SetHandleBody = z.output<typeof SetHandleBody>;

/** The body of `POST /handles/lookup`. In a body, because a handle is something a person typed. */
export const LookupHandleBody = z
  .object({ handle: HandleText.describe("The handle to look up. Case and ASCII look-alikes are folded.") })
  .describe("A handle to check.");
export type LookupHandleBody = z.output<typeof LookupHandleBody>;

/** The body of `POST /admin/handles/lookup`. In a body, because a handle is something a person typed. */
export const AdminLookupHandleBody = z
  .object({ handle: HandleText.describe("The handle to find. Case and ASCII look-alikes are folded.") })
  .strict()
  .describe("The handle whose user an operator is looking for.");
export type AdminLookupHandleBody = z.output<typeof AdminLookupHandleBody>;

/** The query of `GET /admin/handles/blocks`. */
export const ListHandleBlocksQuery = z
  .object({ cursor: PageCursorParam, limit: PageLimit })
  .describe("The blocked handles: how many to return, and where to resume.");
export type ListHandleBlocksQuery = z.output<typeof ListHandleBlocksQuery>;

/** Why an operator acted on a handle. Free text, so it is in the body only. */
const HandleReason = freeText(z.string().trim().min(1).max(MAX_REASON));

/** The body of `POST /admin/users/:userId/handle/reset`. It takes no replacement: nobody types one. */
export const ResetHandleBody = z
  .object({
    handle: HandleText.describe(
      "The handle being reset, exactly as the user shows it. When they have changed it since, the reset is refused.",
    ),
    reason: HandleReason.describe(
      "Why the handle is being taken away. Kept on the block and on the audit trail. The block outlives the account, so leave the person's name out of it.",
    ),
  })
  .strict()
  .describe("A handle reset: which handle, and why.");
export type ResetHandleBody = z.output<typeof ResetHandleBody>;

/** The body of `POST /admin/handles/unblock`. */
export const UnblockHandleBody = z
  .object({
    handle: HandleText.describe(
      "The handle to unblock. Case and ASCII look-alikes are folded, as the block folds them.",
    ),
    reason: HandleReason.describe("Why the handle is free again. Recorded on the audit trail."),
  })
  .strict()
  .describe("A handle to unblock, and why.");
export type UnblockHandleBody = z.output<typeof UnblockHandleBody>;
