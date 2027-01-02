// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * The audit action codes `@pithy-sh/auth` emits, as `domain/reason` strings under the `auth` domain.
 *
 * Auth emits through core's `emit` seam (`c.var.emit`), so it never imports `@pithy-sh/audit` — audit
 * is an optional capability (principle 4: depend on core seams, not other capabilities). When audit is
 * absent the seam is a no-op; when present these land in `pithy_audit_events`. Every code matches core's
 * `AuditAction` pattern; `actions.test.ts` asserts it.
 */
export const AuthAuditActions = {
  /** A sign-in completed (magic link, OTP, or OAuth). Outcome `denied` for a blocked attempt. */
  signin: "auth/signin",
  /**
   * A sign-out / session revocation completed — and **completed** is the load-bearing word.
   *
   * `/sign-out` answers `200 {"success":true}` whether or not it found a session to delete: an expired
   * cookie, a bearer token (which it does not read) or a bare `curl` all get the same body, so the path is
   * no evidence that anybody was signed out. The evidence is a session row
   * disappearing, which `../instance/auth.ts`'s `session.delete.after` observes and `../audit/evidence.ts`
   * carries to the emitter; with no session gone there is no event, because nothing happened.
   */
  signout: "auth/signout",
  /**
   * A session was exchanged for a fresh access token, rotating the refresh credential. The evidence is
   * the token in the response — an endpoint's own payload is what it claims to have made — rather than
   * the 200 around it.
   */
  tokenRefresh: "auth/token_refresh",
  /** A consumed (already-rotated) refresh token was replayed — reuse detected, the family revoked. Outcome `denied`. */
  tokenReuseDetected: "auth/token_reuse_detected",
  /**
   * A magic link was requested and **enqueued for delivery** — the second half is the claim, and it is
   * not what the status says. Both send endpoints answer 200 whether or not a message was made, so the
   * evidence is the email seam's own answer about the message; with none, the row is `denied`, because a
   * send this deployment declined to make is an attempt worth counting and never a send.
   */
  magicLinkSent: "auth/magic_link_sent",
  /**
   * An email OTP was requested and enqueued for delivery. Same claim, same evidence.
   *
   * It declines twice over and answers `200 {"success":true}` both times. Better Auth drops the
   * verification row and returns success rather than confirm that an address is registered, which is the
   * whole reason the response is shaped that way; and the kit's own `sendVerificationOTP` returns without
   * queuing for any `type` but `sign-in`, because an OTP is a sign-in credential here. The status says
   * nothing about whether a message was made.
   *
   * **Two more declines sit under the send callback rather than over it, and they are not the same
   * thing as each other.** `@pithy-sh/email` withholds a message to a suppressed address — a hard bounce,
   * a complaint — which is that capability working exactly as designed, so the row is `denied` and carries
   * the reason in `metadata.reason`. An enqueue that *fails* is `failure`, severity `warning`: nothing
   * declined it, something broke, and `runInBackgroundOrAwait` swallows the error so the endpoint answers
   * `200 {"success":true}` over it. Recording a fault as a decline sends an operator hunting an abuser
   * when a binding is missing.
   *
   * **The trail records all of it; the response still does not.** None of these outcomes changes anything
   * a caller can see — the status, the body and the headers are the endpoint's — and the row names an
   * action, an outcome, an actor, a correlation and at most a reason from a closed vocabulary, never an
   * address. The enumeration guard survives the audit trail knowing better.
   */
  otpSent: "auth/otp_sent",
  /**
   * A social account row was created — from here on that provider can sign in as this user.
   *
   * **Emitted from the row, not from `/link-social`.** Minting the provider redirect is a request; the
   * account row is created later at `/callback/:id` and may never be created at all — the person abandons
   * the consent screen, the provider refuses, the linking gate rejects it. Only the row answers "which
   * providers can sign in as this account today".
   *
   * **A first social sign-up writes this too, deliberately.** This event claims a provider can now sign in
   * as this user, and a first social sign-up is exactly when that becomes true.
   * Pinned by `emit.workers.test.ts`, so the decision is asserted rather than inferred from the absence
   * of a branch.
   */
  oauthLinked: "auth/oauth_linked",
  /**
   * A social account row was removed — that provider can no longer sign in as this user.
   *
   * The other half of the same question. Emitted from the row for the same reason its twin is, which also
   * means it covers every way a link ends — `/unlink-account`, and the cascade when a user is deleted —
   * rather than the one endpoint somebody remembered to wire. Both are driven in `emit.workers.test.ts`:
   * a sentence claiming a class is covered is not the same as a test that reddens when it stops being.
   *
   * **The actor is whoever caused it, which on a cascade is whoever drove the cascade.** `delete.after`
   * fires for the cascade as readily as for an unlink, so attributing the row to the account's owner
   * would say that person detached their own providers when an operator deleted them — from the
   * operator's address. The owner is the *subject* and rides in `metadata.userId`; `actorId` is the
   * caller. An operator reaching the cascade through an endpoint **is** that caller and is named, which
   * is right, and is what `../audit/emit.ts`'s three cases mean: `system` is the row with no request
   * behind it at all, not the row a cascade wrote.
   */
  oauthUnlinked: "auth/oauth_unlinked",
  /**
   * A redirect sign-in ended on a native app's deep link, and the session it made was left there as a one-time code
   * instead of a cookie. Attributed to the account; `sessionId` names the session the code stands for. With guests on,
   * a provider sign-in waits for its app with no session yet, and the event names neither. Outcome `denied`, severity
   * `warning`, when the deep link carried no challenge to bind a code to: no code is issued and the session is deleted.
   */
  handoffIssued: "auth/handoff_issued",
  /**
   * A native app traded a one-time code for its session. Outcome `denied`, severity `warning`, for a code that was
   * spent, expired, never issued or presented with the wrong verifier, with which of those in `metadata.reason` as
   * `expired`, `unknown` or `mismatch`.
   */
  handoffExchanged: "auth/handoff_exchanged",
  /** A device was registered or updated from sign-in metadata. */
  deviceRegistered: "auth/device_registered",
  /** A device was revoked (its session(s) signed out). */
  deviceRevoked: "auth/device_revoked",
  /**
   * Somebody tried to sign in with a provider this deployment enables and cannot serve — its credential
   * would not resolve, so the instance was built without it. Outcome `denied`, severity
   * `warning`.
   *
   * **This is the operator's channel, and it is why degrading is not the same as degrading silently.**
   * The refusal the caller gets names the provider, but a caller is not who fixes this; nobody at the
   * adopter learns a sign-in method is down from a browser somebody else is holding. The trail carries
   * one row per attempt, naming the provider, so the question "since when, and how many people has it
   * cost" is answerable from the same place every other auth question is.
   */
  providerUnavailable: "auth/provider_unavailable",
  /**
   * Somebody signed in tried to attach a social provider without having authenticated recently enough.
   * Outcome `denied`, severity `warning`.
   *
   * Attaching an identity grants permanent access — after it, sign-in resolves by account id and the email
   * stops mattering — so this is the row that answers "was somebody walking a stolen credential at the
   * account-takeover step". One is a person who left a tab open; a run of them against one user id is the
   * incident, and without the row there is nothing to count.
   *
   * Mirrors the error code.
   */
  sessionNotFresh: "auth/session_not_fresh",
  /**
   * Somebody signed in reached an app route gated by `requireRecentSignIn` without having signed in within
   * that route's window. Outcome `denied`, severity `warning`, with the route's `purpose` in
   * `metadata.purpose`.
   *
   * One action for every gated route, so one filter finds every refusal and the purpose says which route.
   * A run of them against one user id is a stolen credential being walked toward something the app
   * protects.
   */
  recentSignInRefused: "auth/recent_sign_in_refused",

  /**
   * The admin actions, emitted only from the control-plane surface (`http/adminRoutes.ts`) and always
   * with `actorType: "control-plane"` — a management client is not a user of the adopter's app, so its
   * actions must be answerable separately from their users'.
   *
   * **The reads are audited too, and that is not padding.** Listing the user table hands a management
   * client every customer's email address; reading one user hands over where they signed in from and on
   * what. If only the writes were recorded, the trail would show a compromised dashboard credential
   * revoking one session and say nothing at all about the customer list it walked on the way there —
   * and the exfiltration is the larger incident.
   */

  /** The user table was listed or searched from the management surface. A read of other people's data. */
  adminUsersListed: "auth/admin_users_listed",
  /** One user was read from the management surface, with their sessions and devices. */
  adminUserRead: "auth/admin_user_read",
  /** The device registry was walked from the management surface. */
  adminDevicesListed: "auth/admin_devices_listed",
  /** The verification ledger was read from the management surface: counts and rows over a window. */
  adminVerificationsListed: "auth/admin_verifications_listed",
  /** One named session was revoked from the management surface. */
  adminSessionRevoked: "auth/admin_session_revoked",
  /** Every session a user held was revoked from the management surface — signed out everywhere. */
  adminUserSessionsRevoked: "auth/admin_user_sessions_revoked",
  /** One of a user's devices was signed out and its registration dropped, from the management surface. */
  adminDeviceRevoked: "auth/admin_device_revoked",

  /**
   * The account lifecycle. Each is written by the transition in `../lifecycle/transitions.ts`, beside
   * the `pithy_auth_user_lifecycle` row that records the same fact — the trail answers "who, from where", the
   * table answers "what happened to this account". The admin ones carry `actorType: "control-plane"`; the
   * self-service deletion carries the account's own holder, and the purge `system`.
   *
   * The dashboard's own `customer/user_suspended` and `customer/user_restored` are the client side of the
   * same events, recorded where the operator pressed the button.
   *
   * **The suspend and reinstate routes record every call under the same action**, the ones the
   * transition did not write included: a refusal as `denied` with its code in `metadata.code`, and a
   * reinstatement that found nothing to lift as a `success` with `metadata.changed: false`. A restated
   * suspension is the transition's own event, with `metadata.updated: true`. So one filter on the action
   * finds every attempt on one account. `../lifecycle/audited.ts` writes the route's half.
   */

  /** An account was suspended from the management surface. Carries the reason and any end date. */
  adminUserSuspended: "auth/admin_user_suspended",
  /** A suspended account was reinstated from the management surface. */
  adminUserReinstated: "auth/admin_user_reinstated",
  /** An account was deleted from the management surface, with its purge window starting now. */
  adminUserSoftDeleted: "auth/admin_user_soft_deleted",
  /**
   * An account was deleted from the management surface with no window — its purge starts now. Also
   * written when a hard deletion brings an already-deleted account's purge forward, with
   * `metadata.broughtForward: true`. Never written by omission: the route reaches it only for `mode: "hard"`.
   */
  adminUserHardDeleted: "auth/admin_user_hard_deleted",
  /** A deleted account was restored inside its purge window, from the management surface. */
  adminUserRestored: "auth/admin_user_restored",
  /** A deleted account's data was erased. Recorded once, when the last purge step has run. */
  adminUserPurged: "auth/admin_user_purged",
  /**
   * One purge step answered for a capability's rows: erased them, or kept them under a stated basis.
   * `metadata.step` names the capability and `metadata.disposition` says which. The erasure attestation cites it
   * by event id and chain position.
   */
  adminUserPurgeStep: "auth/admin_user_purge_step",
  /**
   * A purge gave up at the step `metadata.step` names, until the next daily pass starts it again. The
   * erasure attestation cites it, and names every failed purge in a period.
   */
  adminUserPurgeFailed: "auth/admin_user_purge_failed",
  /** The account's own holder deleted their account. Always a soft deletion, on the configured window. */
  userSelfDeleted: "auth/user_self_deleted",
  /** A guest proved an email nobody had and kept its account. Carries no address: the user row holds it. */
  guestEmailAdded: "auth/guest_email_added",
  /**
   * A guest proved an email that belongs to an account, joined it, and was deleted: soft, on the configured window.
   * The resource is the guest, the actor is the account, and `metadata` names both as `guestId` and `mergedInto`.
   */
  guestMerged: "auth/guest_merged",
  /**
   * Everything the kit holds about one account was exported from the management surface — an access request
   * answered. A **disclosure**, and the largest one on this surface: it carries every composed
   * capability's rows about the person. Recorded with the caller, the reason they gave, and which capabilities
   * answered; never with any of the data.
   */
  adminUserExported: "auth/admin_user_exported",
  /**
   * An operator reset a user's handle: the user has a random one, and the old one is blocked. Carries the reason and
   * the user's id, and never the handle. A refused reset is `denied` under the same action, with its code.
   */
  adminHandleReset: "auth/admin_handle_reset",
  /**
   * An operator unblocked a handle, which is the resource, folded as the block holds it. Carries the reason. A call
   * that found no block has `metadata.changed: false` and no resource id. A refused body is `denied`, with its code.
   * Names no user.
   */
  adminHandleUnblocked: "auth/admin_handle_unblocked",
  /** The blocked handles were listed from the management surface. */
  adminHandleBlocksListed: "auth/admin_handle_blocks_listed",
  /**
   * A user let an MCP client act as them in this application. The one decision the consent screen asks,
   * recorded with the client's id and the redirect it will send tokens to — the thing that identifies it, since
   * its name is whatever it said. Asking again is a new consent and a new row.
   */
  mcpGrantApproved: "auth/mcp_grant_approved",
  /** A user refused an MCP client on the consent screen. */
  mcpGrantDenied: "auth/mcp_grant_denied",
  /**
   * A user revoked an MCP client from their connected applications. Its consent and refresh tokens are gone
   * and its next call is refused. Revocation is the only narrowing the user has, so it is recorded like a grant.
   */
  mcpGrantRevoked: "auth/mcp_grant_revoked",
} as const;

/** One of the auth audit action codes. */
export type AuthAuditAction = (typeof AuthAuditActions)[keyof typeof AuthAuditActions];
