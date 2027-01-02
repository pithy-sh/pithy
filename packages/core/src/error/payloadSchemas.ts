// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";
import { MessageParams } from "../i18n/catalog";

/**
 * The error object model. One Zod schema is the whole definition of every failure Pithy
 * can emit: the discriminated union `KitErrorPayload` is the kit's closed taxonomy, keyed on a
 * machine-readable `code`, and a new capability's codes go there. `ErrorPayload` is that plus
 * one open member for an adopter's own domains — see the seam at the foot of this file, and
 * never switch exhaustively over it. The `PithyError` class (./pithyError) is only the
 * throw/catch vehicle that carries one of these payloads; the surfaces (HTTP, terminal) are
 * encoders over this schema. `.describe()` on every field feeds the generated error catalog.
 */

/** The `domain` half of a `domain/reason` code — everything before the first slash. */
export function domainOf(code: string): string {
  const slash = code.indexOf("/");
  return slash === -1 ? code : code.slice(0, slash);
}

/** Builds every error schema. Called once, by {@link errorSchemas}. */
function build() {
  /** A single field-level validation failure, mirrored from a Zod issue for the wire. */
  const ValidationIssue = z
    .object({
      path: z
        .array(z.union([z.string(), z.number()]).describe("One step of the path: an object key, or an array index."))
        .describe("Path to the offending field, e.g. ['user', 0, 'email']."),
      message: z.string().describe("Human-readable reason this field failed."),
      code: z.string().describe("Zod issue code, e.g. 'invalid_type', 'too_small'."),
    })
    .describe("A single field-level validation failure, mirrored from a ZodIssue.");

  /**
   * Fields safe to expose to clients. Present on every member, public and wire alike.
   *
   * **`params` is here because the server never localizes an error.** `message` is English permanently:
   * it is the operator's diagnostic in the log line and the audit row *and* the fallback for every client
   * that does not translate, and translating it server-side trades the first for the second against a
   * locale the caller may never have declared. So the wire carries the two halves a translation needs and
   * nothing more — the `code`, which is already the discriminator and *is* the catalog key
   * (`../i18n/catalog`), and the values its placeholders take. A translating client renders
   * `t.maybe(payload.code, payload.params) ?? payload.message`.
   *
   * Optional and absent rather than `.default({})`, so an error that names no placeholder puts no key on
   * the wire and every client already deployed parses exactly the bytes it parsed yesterday.
   */
  const publicFields = {
    message: z.string().describe("Public, safe-to-expose summary. Sent to clients and shown in the terminal."),
    params: MessageParams.optional().describe(
      "Values a translating client interpolates into its own wording for this code. Client-facing, so it crosses the boundary with `message` — unlike `action` and `detail`, which the HTTP codec strips.",
    ),
  };

  /**
   * The operator-only fields. On `ErrorPayload`, never on the public/wire shape.
   *
   * **`action` is a remedy for somebody with the project checked out.** Read the ones the kit ships and
   * that is unmistakable: they name `pithy` commands, files in the adopter's repository, wrangler
   * bindings, D1 databases, provider consoles. Sent to a browser, that is a description of the
   * deployment — so it travels with `detail`, on the surfaces an operator reads: the terminal, the CLI's
   * `--json` line, a log, an audit row. A remedy the *caller* needs is not a third audience; it is
   * `message`, the field whose whole definition is "safe to expose".
   *
   * Grouped with `detail` rather than checked at each throw site on purpose. A throw site is where this
   * codebase has repeatedly fixed one instance and left its siblings; there is nothing here for a throw
   * site to get right, because the wire shape has no such key to fill.
   */
  const internalFields = {
    action: z
      .string()
      .optional()
      .describe(
        "Operator remediation hint. Becomes the CLI action line. NEVER serialized to clients — the HTTP codec strips it.",
      ),
    detail: z
      .string()
      .optional()
      .describe("Internal context for logs + audit. NEVER serialized to clients — the HTTP codec strips it."),
  };

  // One public member per code. The `code` literal is the discriminator; `status` is pinned
  // to the one HTTP status that code maps to, so a mismatched pair fails validation.
  const InvalidInputPublic = z
    .object({
      code: z.literal("validation/invalid_input").describe("Input failed validation at a boundary."),
      status: z.literal(400).describe("Bad Request."),
      issues: z.array(ValidationIssue).describe("Field-level validation failures."),
      ...publicFields,
    })
    .describe("Input failed validation at a boundary (400).");

  const InputRequiredPublic = z
    .object({
      code: z
        .literal("input/required")
        .describe(
          "A run that may not prompt reached a question with no answer. `PITHY_NONINTERACTIVE=1`, `--no-input` and `--json` each forbid a prompt; this is what one turns into, so an agent is told what to pass rather than left waiting on a question nobody will answer.",
        ),
      status: z.literal(400).describe("Bad Request — the call left out something it has to say."),
      flag: z
        .string()
        .nullable()
        .describe(
          "The flag that answers the question, as it is typed (`--worker`). `null` when no flag can: only a person, or a document piped to stdin, answers it.",
        ),
      choices: z
        .array(z.string().describe("One value the flag takes."))
        .optional()
        .describe("Every value the flag takes, when the set is known. Absent when it is open, such as a name."),
      ...publicFields,
    })
    .describe("A run that may not prompt needed an answer it was not given (400).");

  const PreconditionFailedPublic = z
    .object({
      code: z
        .literal("core/precondition_failed")
        .describe(
          "The call is well formed, and the state it needs is not there yet: no credentials, an environment that is not provisioned, a resource nothing has created. Distinct from `validation/invalid_input` because the remedy is a different step run first, not a different call.",
        ),
      status: z.literal(412).describe("Precondition Failed — the request is valid, and what it depends on is missing."),
      ...publicFields,
    })
    .describe("The state this request depends on is not there yet (412).");

  const PersonRequiredPublic = z
    .object({
      code: z
        .literal("core/person_required")
        .describe(
          "The step is one only a person may take: a typed confirmation phrase, or a command that is manual by design. Distinct from `input/required` because no flag value an automated caller could choose is the right answer — the right move is to stop and ask.",
        ),
      status: z
        .literal(403)
        .describe("Forbidden — the caller may not take this step for a person, however the call is phrased."),
      ...publicFields,
    })
    .describe("A step only a person may take (403).");

  const InvalidTokenPublic = z
    .object({
      code: z.literal("auth/invalid_token").describe("The bearer/session credential is missing, expired, or invalid."),
      status: z.literal(401).describe("Unauthorized."),
      ...publicFields,
    })
    .describe("The caller's credential is missing, expired, or invalid (401).");

  const ForbiddenPublic = z
    .object({
      code: z.literal("auth/forbidden").describe("The caller is authenticated but not allowed to do this."),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("The caller is authenticated but lacks permission (403).");

  const AuthProviderUnavailablePublic = z
    .object({
      code: z
        .literal("auth/provider_unavailable")
        .describe(
          "A social sign-in provider this deployment enables could not be served, because its credential would not resolve for this environment. The other sign-in methods are unaffected — that is the whole reason this is not a 500. It is a separate code from `core/not_found` on purpose: Better Auth answers a provider nobody configured with a 404, and a caller who signs in with that provider every day must be able to tell 'nobody enabled this' from 'this is broken right now'.",
        ),
      status: z
        .literal(503)
        .describe(
          "Service Unavailable — one of this service's own dependencies, the provider's credential, could not be read. Not 502/504: nothing was asked of the provider, so no hop failed or timed out.",
        ),
      ...publicFields,
    })
    .describe("An enabled social sign-in provider could not be served (503).");

  const AuthSessionNotFreshPublic = z
    .object({
      code: z
        .literal("auth/session_not_fresh")
        .describe(
          "The caller is signed in, but has not authenticated recently enough to attach a social provider to their account. Attaching one grants permanent access — after it, sign-in resolves by account id and the email stops mattering — so it is gated on a recent authentication the way unlinking already is. A separate code from `auth/forbidden` because the remedy is specific and cheap: sign in again, then retry. Nothing was changed.",
        ),
      status: z
        .literal(403)
        .describe(
          "Forbidden — a real, current credential was presented and is not sufficient for this particular decision. Not 401, which is what a caller with no credential gets: a client that cannot tell the two apart does not know whether to re-authenticate or to retry.",
        ),
      ...publicFields,
    })
    .describe("The session is authentic but the holder authenticated too long ago to attach a provider (403).");

  const AuthRecentSignInRequiredPublic = z
    .object({
      code: z
        .literal("auth/recent_sign_in_required")
        .describe(
          "The caller is signed in, but not recently enough for this route, which the app gated with `requireRecentSignIn`. The window is the app's, per route. The remedy is the same for every client and every such route: sign in again, which starts a session with a new sign-in time, then retry. A separate code from `auth/forbidden` because that remedy is specific and cheap. Nothing was changed.",
        ),
      status: z
        .literal(403)
        .describe(
          "Forbidden — a real, current credential was presented and is not sufficient for this route. Not 401, which is what a caller with no credential gets: a client that cannot tell the two apart does not know whether to sign in again or to retry.",
        ),
      ...publicFields,
    })
    .describe("The session is authentic but the holder signed in too long ago for this route (403).");

  const AuthAccountSuspendedPublic = z
    .object({
      code: z
        .literal("auth/account_suspended")
        .describe(
          "The account this credential belongs to is suspended, so the request is refused whatever it carries. An operator suspended it on purpose, with a reason, and the reason is the `message`. When the suspension has an end, `params.suspendedUntil` names it as ISO-8601; a suspension past its end is no longer one, and nothing has to clear it. `params.guest` is `true` when the account is a guest: nobody emailed it the reason, and its session works again when the suspension ends, so a client keeps the credential. A separate code from `auth/forbidden` so a client can render the screen that says what happened rather than a generic refusal.",
        ),
      status: z
        .literal(403)
        .describe(
          "Forbidden — the credential is genuine and the account behind it may not act. Not 401: signing in again cannot help, and a client that read it as an expired token would loop.",
        ),
      ...publicFields,
    })
    .describe("The account is suspended (403).");

  const AuthAccountDeletedPublic = z
    .object({
      code: z
        .literal("auth/account_deleted")
        .describe(
          "The account this credential belongs to is deleted and inside its purge window: it cannot sign in or act, and it can still be restored until the window closes. After the purge there is no account, and the credential is simply invalid.",
        ),
      status: z
        .literal(403)
        .describe(
          "Forbidden — the account exists and may not act. Not 404, because until the purge runs it can come back, and not 401, because signing in again cannot help.",
        ),
      ...publicFields,
    })
    .describe("The account is deleted and awaiting its purge (403).");

  const AuthHandoffInvalidPublic = z
    .object({
      code: z
        .literal("auth/handoff_invalid")
        .describe(
          "The one-time code a native app trades for its session after a redirect sign-in is spent, expired, was never issued, or came with the wrong verifier. One code for all four, so the answer says nothing about which codes exist or why a trade failed. The remedy is the same for each: sign in again.",
        ),
      status: z
        .literal(400)
        .describe("Bad Request — the code presented cannot be traded. Not 401: no credential was presented to refuse."),
      ...publicFields,
    })
    .describe("A sign-in handoff code that is spent, expired, unknown or presented with the wrong verifier (400).");

  const AuthAttestationMissingPublic = z
    .object({
      code: z
        .literal("auth/attestation_missing")
        .describe(
          "A send route whose only gate is a native app attestation was called without one. The request carried no `x-pithy-attestation` header, and no Turnstile gate is composed to take it instead.",
        ),
      status: z.literal(400).describe("Bad Request — the attestation this route requires is absent."),
      ...publicFields,
    })
    .describe("A native app attestation was required and the request carried none (400).");

  const AuthAttestationFailedPublic = z
    .object({
      code: z
        .literal("auth/attestation_failed")
        .describe(
          "The native app attestation did not verify: its challenge was stale, reused or never issued, its assertion did not check out for an allowed app, or it was a test assertion where none is accepted. A failed attestation never falls through to Turnstile.",
        ),
      status: z.literal(403).describe("Forbidden — the attestation did not pass; the request is denied."),
      ...publicFields,
    })
    .describe("A native app attestation did not verify (403).");

  const AuthAttestationConfigPublic = z
    .object({
      code: z
        .literal("auth/attestation_config")
        .describe(
          "The attestation gate is misconfigured on the server: this environment declares no attestation block, or no verifier is available for the platform the request named.",
        ),
      status: z.literal(500).describe("Internal Server Error — a configuration fault, not a client request."),
      ...publicFields,
    })
    .describe("The native app attestation gate is misconfigured (500).");

  const AuthGuestRequiredPublic = z
    .object({
      code: z
        .literal("auth/guest_required")
        .describe(
          "A route that adds an email to a guest account was called by an account that already has one. Only a guest can add an email this way, and only a guest is ever merged into another account.",
        ),
      status: z.literal(403).describe("Forbidden — the account is real and already past being a guest."),
      ...publicFields,
    })
    .describe("The caller is not a guest (403).");

  const AuthGuestMergeFailedPublic = z
    .object({
      code: z
        .literal("auth/guest_merge_failed")
        .describe(
          "A guest proved an email that belongs to an account, and the app's own `mergeGuest` hook or the guest's deletion failed. The device stays signed in as the guest and the guest is kept. The proof is spent: ask for a new code, or sign in with the provider again.",
        ),
      status: z
        .literal(500)
        .describe("Internal Server Error — the app's own hook or this Worker's database failed, not the request."),
      ...publicFields,
    })
    .describe("A guest could not be merged into the account its email belongs to (500).");

  const AuthHandleLengthPublic = z
    .object({
      code: z
        .literal("auth/handle_length")
        .describe(
          "A handle is shorter or longer than this Worker allows: 3 to 20 characters unless `auth({ handles })` sets another range. `params.minLength` and `params.maxLength` name the range.",
        ),
      status: z.literal(400).describe("Bad Request — the handle breaks the length rule."),
      ...publicFields,
    })
    .describe("A handle outside the allowed length (400).");

  const AuthHandleCharsetPublic = z
    .object({
      code: z
        .literal("auth/handle_charset")
        .describe(
          "A handle holds a character outside the rule, or does not start with a letter or a digit. A handle is ASCII letters, digits, `_` and `-`, starting with a letter or a digit.",
        ),
      status: z.literal(400).describe("Bad Request — the handle breaks the character rule."),
      ...publicFields,
    })
    .describe("A handle with a character outside the rule (400).");

  const AuthHandleTakenPublic = z
    .object({
      code: z
        .literal("auth/handle_taken")
        .describe(
          "Somebody else holds that handle, or one that differs from it only by case or an ASCII look-alike (`0` and `o`, `1`, `l` and `i`), or it is held for its previous owner after a change or for nobody after an account was erased, or an operator blocked it.",
        ),
      status: z.literal(409).describe("Conflict — the handle is not free."),
      ...publicFields,
    })
    .describe("That handle is taken or held (409).");

  const AuthHandleRejectedPublic = z
    .object({
      code: z
        .literal("auth/handle_rejected")
        .describe(
          "The text moderator refused the handle. `params.reason` is the moderator's short reason, such as `blocklist`. Nothing was stored.",
        ),
      status: z.literal(400).describe("Bad Request — the handle may not be shown."),
      ...publicFields,
    })
    .describe("The moderator refused the handle (400).");

  const AuthHandleInReviewPublic = z
    .object({
      code: z
        .literal("auth/handle_in_review")
        .describe(
          "The text moderator asked for a person to look at the handle, so it was not set. The account keeps the handle it had, or none. Choosing another is the remedy.",
        ),
      status: z.literal(400).describe("Bad Request — the handle cannot be set as it stands."),
      ...publicFields,
    })
    .describe("The moderator held the handle for review, and it was not set (400).");

  const AuthHandleCooldownPublic = z
    .object({
      code: z
        .literal("auth/handle_cooldown")
        .describe(
          "The handle changed too recently to change again. The first set is free; after it, a handle changes at most once per cooldown, 24 hours unless `auth({ handles })` sets another. `params.changeableAt` names when it may change, as ISO-8601. Taking back a handle you gave up inside its hold is never refused for this.",
        ),
      status: z.literal(409).describe("Conflict — the handle cannot change yet."),
      ...publicFields,
    })
    .describe("The handle changed too recently to change again (409).");

  const AuthHandleNotSetPublic = z
    .object({
      code: z.literal("auth/handle_not_set").describe("An operator asked to reset the handle of a user who has none."),
      status: z.literal(409).describe("Conflict — the user has no handle."),
      ...publicFields,
    })
    .describe("That user has no handle (409).");

  const AuthHandleChangedPublic = z
    .object({
      code: z
        .literal("auth/handle_changed")
        .describe(
          "An operator asked to reset a handle the user no longer has, because they changed it since or an earlier reset replaced it. Nothing changed. Reading the user again gives the handle they have now.",
        ),
      status: z.literal(409).describe("Conflict — the user shows another handle."),
      ...publicFields,
    })
    .describe("The handle to reset has changed (409).");

  const AuthHandleNoneFreePublic = z
    .object({
      code: z
        .literal("auth/handle_none_free")
        .describe(
          "A reset found no free random handle inside the configured length range, so nothing changed. Only a very short `handles.maxLength` runs out.",
        ),
      status: z.literal(409).describe("Conflict — no replacement handle is free."),
      ...publicFields,
    })
    .describe("No free handle to give the user (409).");

  const NotFoundPublic = z
    .object({
      code: z.literal("core/not_found").describe("The requested resource does not exist."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("The requested resource does not exist (404).");

  const ConflictPublic = z
    .object({
      code: z.literal("core/conflict").describe("The request conflicts with current state (e.g. a duplicate)."),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("The request conflicts with current state (409).");

  const PayloadTooLargePublic = z
    .object({
      code: z
        .literal("core/payload_too_large")
        .describe(
          "The request body is larger than this route accepts. Distinct from `validation/invalid_input`: nothing in the body was wrong but its size, so a smaller body is the fix, not a different one.",
        ),
      status: z.literal(413).describe("Content Too Large."),
      ...publicFields,
    })
    .describe("The request body is larger than this route accepts (413).");

  const RateLimitPublic = z
    .object({
      code: z.literal("rate_limit/exceeded").describe("The caller has sent too many requests."),
      status: z.literal(429).describe("Too Many Requests."),
      ...publicFields,
    })
    .describe("The caller has exceeded a rate limit (429).");

  const InternalPublic = z
    .object({
      code: z.literal("core/internal").describe("An unexpected server-side failure."),
      status: z.literal(500).describe("Internal Server Error."),
      ...publicFields,
    })
    .describe("An unexpected server-side failure (500).");

  const UpstreamFailedPublic = z
    .object({
      code: z
        .literal("core/upstream_failed")
        .describe(
          "A service this one depends on and does not control failed: the connection was refused, the answer carried an error status, or the body could not be read as what it claimed to be. Deliberately distinct from `core/internal` — a 500 says this service broke, and reporting someone else's outage that way sends the operator to read the wrong logs.",
        ),
      status: z.literal(502).describe("Bad Gateway — the fault is upstream of this service."),
      ...publicFields,
    })
    .describe("A dependency this service does not control failed (502).");

  const UpstreamTimeoutPublic = z
    .object({
      code: z
        .literal("core/upstream_timeout")
        .describe(
          "A service this one depends on did not answer inside its deadline. Separate from `core/upstream_failed` because the two say different things to a caller: a failed call is answered, a timed-out one may still be applied upstream, so only this one makes a blind retry a question worth asking.",
        ),
      status: z
        .literal(504)
        .describe(
          "Gateway Timeout — the hop ran out of time. Not 503: `Service Unavailable` claims *this* service is the one that cannot serve, which sends a caller (and every retry heuristic that reads it) at the wrong system. 503 stays for a dependency the capability cannot work without at all — see `payments/provider_unavailable`.",
        ),
      ...publicFields,
    })
    .describe("A dependency this service does not control did not answer in time (504).");

  // --- @pithy-sh/core: durable-job (Cloudflare Workflow) dispatch codes ---

  const InvalidWorkflowParamsPublic = z
    .object({
      code: z
        .literal("core/invalid_workflow_params")
        .describe(
          "The parameters passed to a workflow failed its declared schema. Raised at the call site, before the binding is touched, so a malformed trigger never becomes a failed step inside a running instance.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("Workflow dispatch parameters failed validation (400).");

  const MissingWorkflowBindingPublic = z
    .object({
      code: z
        .literal("core/missing_workflow_binding")
        .describe(
          "A registered workflow's binding is absent from the Worker env — the host worker is not deployed or not bound.",
        ),
      status: z.literal(500).describe("Internal Server Error."),
      ...publicFields,
    })
    .describe("A declared workflow binding is missing from the Worker env (500).");

  const UnknownWorkflowPublic = z
    .object({
      code: z
        .literal("core/unknown_workflow")
        .describe("Dispatch named a `<capability>/<job>` key that no composed capability registers."),
      status: z.literal(500).describe("Internal Server Error."),
      ...publicFields,
    })
    .describe("No registered workflow answers to the dispatch key (500).");

  const WorkflowFailedPublic = z
    .object({
      code: z
        .literal("core/workflow_failed")
        .describe(
          "A dispatched Workflow instance reached a terminal state without completing, and the fault that ended it could not be attributed to a code of its own. **Terminal, and that is the whole reason it is not `cloudflare/request_failed`**: the dispatch was delivered, the instance ran, and the run is over — re-driving the same request reaches the same end. A step that raised a code the kit pins a status for does not arrive here at all; it arrives under that code (pithy-sh/pithy#365).",
        ),
      status: z
        .literal(500)
        .describe(
          "Internal Server Error — the durable job is the kit's own code in the operator's Worker, and its step journal is where the answer is. Deliberately not 502: that says the hop to Cloudflare failed and invites a retry of a request that was delivered and answered.",
        ),
      ...publicFields,
    })
    .describe("A dispatched Workflow ran and ended without completing, with no attributable code (500).");

  // --- @pithy-sh/core: the `signed-webhook` verification strategy ---

  const WebhookUnverifiedPublic = z
    .object({
      code: z
        .literal("core/webhook_unverified")
        .describe(
          "An inbound webhook did not prove it came from the sender that holds the signing secret. Deliberately one code for every failing step — no header, an unreadable one, a delivery outside the freshness window, or an HMAC that does not match these bytes — so a forger cannot use the response to learn which check it tripped. `detail` names the step for the log, and the HTTP codec strips it.",
        ),
      status: z.literal(401).describe("Unauthorized — the delivery did not prove its origin."),
      ...publicFields,
    })
    .describe("An inbound webhook failed its signature check (401).");

  // --- @pithy-sh/core: presence rooms ---

  const PresenceTicketInvalidPublic = z
    .object({
      code: z
        .literal("core/presence_ticket_invalid")
        .describe(
          "A presence socket was opened without a ticket this Worker accepts. Deliberately one code for every failing step — no ticket, a bad signature, an expired one, one already spent, or one minted for another room — so a caller holding a stolen ticket learns nothing about which check it tripped. `detail` names the step for the log, and the codec strips it.",
        ),
      status: z.literal(401).describe("Unauthorized — mint a fresh ticket and open the socket with it."),
      ...publicFields,
    })
    .describe("A presence socket upgrade carried no valid ticket (401).");

  const PresenceRoomFullPublic = z
    .object({
      code: z
        .literal("core/presence_room_full")
        .describe("A presence room already holds as many participants as its room kind allows."),
      status: z.literal(409).describe("Conflict — the room is at its participant cap. Try again when someone leaves."),
      ...publicFields,
    })
    .describe("A presence room is at its participant cap (409).");

  // --- @pithy-sh/cloudflare: out-of-Worker CF REST client codes ---

  const CloudflareNotConfiguredPublic = z
    .object({
      code: z
        .literal("cloudflare/not_configured")
        .describe("The CF REST client is missing required configuration (token, account, or a resource id)."),
      status: z.literal(500).describe("Internal Server Error — a configuration fault, not a client request."),
      ...publicFields,
    })
    .describe("The Cloudflare REST client is not fully configured (500).");

  const CloudflareRequestFailedPublic = z
    .object({
      code: z.literal("cloudflare/request_failed").describe("A call to the Cloudflare REST API failed."),
      status: z.literal(502).describe("Bad Gateway — the upstream Cloudflare API returned an error."),
      ...publicFields,
    })
    .describe("A Cloudflare REST API call failed (502).");

  const CloudflareInvalidResponsePublic = z
    .object({
      code: z
        .literal("cloudflare/invalid_response")
        .describe("A Cloudflare REST API response failed validation against its expected shape."),
      status: z.literal(502).describe("Bad Gateway — the upstream Cloudflare API returned an unexpected shape."),
      ...publicFields,
    })
    .describe("A Cloudflare REST API response did not match its expected shape (502).");

  // --- @pithy-sh/secrets: encrypted secret store + CLI codes ---

  const SecretNotFoundPublic = z
    .object({
      code: z.literal("secrets/not_found").describe("A requested secret is not present in the store."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested secret does not exist in the store (404).");

  const SecretAlreadyExistsPublic = z
    .object({
      code: z
        .literal("secrets/already_exists")
        .describe("A secret with this name already exists; `create` refuses to overwrite it."),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("A secret with this name already exists (409).");

  const SecretInvalidValuePublic = z
    .object({
      code: z
        .literal("secrets/invalid_value")
        .describe("A secret value failed validation against its registry schema."),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A secret value failed validation against its registry schema (400).");

  const SecretCryptoFailedPublic = z
    .object({
      code: z
        .literal("secrets/crypto_failed")
        .describe("Encrypting or decrypting a secret failed (a missing key version, or unreadable ciphertext)."),
      status: z.literal(500).describe("Internal Server Error — a crypto or key-configuration fault."),
      ...publicFields,
    })
    .describe("Encrypting or decrypting a secret failed (500).");

  const SecretRotationUnrecordedPublic = z
    .object({
      code: z
        .literal("secrets/rotation_unrecorded")
        .describe(
          "A secret's issuer rolled the credential and the store did not take its successor. The previous value is dead where it was issued, the new one was never recorded, and no retry repairs it — rolling again produces a third value and loses the second. Its own code because the operator's next move is unlike every other secrets failure: a human, in the issuer's console, now.",
        ),
      status: z
        .literal(500)
        .describe("Internal Server Error — this side failed to record what a third party successfully did."),
      ...publicFields,
    })
    .describe("A credential was rolled at its issuer and its successor was not stored (500).");

  const SecretRotationUnsupportedPublic = z
    .object({
      code: z
        .literal("secrets/rotation_unsupported")
        .describe(
          "This secret cannot be rotated through the surface that was asked. Not a refusal of the caller and not a fault: a Worker holds one environment's store and its own master key, so a secret whose value lives in Cloudflare's account-level Secrets Store, or whose value must be identical across every environment, is outside what any single Worker can replace. The `pithy secrets rotate` command holds the whole project and can. Its own code so a client can tell 'ask somewhere else' from 'you may not' and from 'it broke'.",
        ),
      status: z
        .literal(409)
        .describe(
          "Conflict — the request is well-formed and authorized, and this secret's own declaration is what puts it out of reach here.",
        ),
      ...publicFields,
    })
    .describe("This secret cannot be rotated through the surface that was asked (409).");

  // --- @pithy-sh/email: job-table email platform codes ---

  const EmailTemplateNotFoundPublic = z
    .object({
      code: z.literal("email/template_not_found").describe("The requested email template id is not registered."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("The requested email template does not exist (404).");

  const EmailInvalidPayloadPublic = z
    .object({
      code: z
        .literal("email/invalid_payload")
        .describe("A template's input variables failed validation against its payload schema."),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("Email template payload failed validation against its schema (400).");

  const EmailInvalidTokenPublic = z
    .object({
      code: z
        .literal("email/invalid_token")
        .describe(
          "A callback token (click/open/unsubscribe) is malformed, expired, forged, or signed by an unknown key.",
        ),
      status: z.literal(400).describe("Bad Request — the signed token did not verify."),
      ...publicFields,
    })
    .describe("An email callback token failed verification (400).");

  const EmailSuppressedPublic = z
    .object({
      code: z
        .literal("email/suppressed")
        .describe("The recipient address is on the suppression list and cannot be sent to."),
      status: z.literal(409).describe("Conflict — the address is suppressed."),
      ...publicFields,
    })
    .describe("The recipient is suppressed and was not sent to (409).");

  const EmailRateLimitedPublic = z
    .object({
      code: z
        .literal("email/rate_limited")
        .describe("The Email Service rejected the send for a rate or daily-quota limit; the send is retryable."),
      status: z.literal(429).describe("Too Many Requests."),
      ...publicFields,
    })
    .describe("The Email Service rate or daily limit was hit (429).");

  const EmailSendFailedPublic = z
    .object({
      code: z
        .literal("email/send_failed")
        .describe(
          "A send through the Email Service binding failed for a non-retryable reason (validation, sender, content).",
        ),
      status: z.literal(502).describe("Bad Gateway — the upstream Email Service returned a terminal error."),
      ...publicFields,
    })
    .describe("A send through the Email Service failed terminally (502).");

  // --- @pithy-sh/turnstile: humanity-check middleware codes ---

  const TurnstileMissingTokenPublic = z
    .object({
      code: z
        .literal("turnstile/missing_token")
        .describe("The request carried no Turnstile response token where one was required."),
      status: z.literal(400).describe("Bad Request — the humanity-check token is absent."),
      ...publicFields,
    })
    .describe("A required Turnstile token was missing from the request (400).");

  const TurnstileFailedPublic = z
    .object({
      code: z
        .literal("turnstile/failed")
        .describe("The Turnstile token did not pass siteverify, or the check could not complete (fail closed)."),
      status: z.literal(403).describe("Forbidden — the humanity check did not pass; the request is denied."),
      ...publicFields,
    })
    .describe("A Turnstile humanity check failed or could not complete (403).");

  const TurnstileConfigPublic = z
    .object({
      code: z
        .literal("turnstile/config")
        .describe("The Turnstile middleware is misconfigured — the secret-key binding is missing or empty."),
      status: z.literal(500).describe("Internal Server Error — a configuration fault, not a client request."),
      ...publicFields,
    })
    .describe("The Turnstile middleware is misconfigured (500).");

  const TurnstileAnalyticsWindowPublic = z
    .object({
      code: z
        .literal("turnstile/analytics_window")
        .describe(
          "The requested challenge window reaches past what Cloudflare keeps, or is wider than one read may ask for.",
        ),
      status: z.literal(400).describe("Bad Request — narrow the window or move it later."),
      ...publicFields,
    })
    .describe("A Turnstile-analytics window outside Cloudflare's retention or range (400).");

  const TurnstileAnalyticsUnavailablePublic = z
    .object({
      code: z
        .literal("turnstile/analytics_unavailable")
        .describe("Cloudflare does not serve Turnstile analytics to this account, so no outcome can be read."),
      status: z.literal(409).describe("Conflict — the account's configuration rules the read out."),
      ...publicFields,
    })
    .describe("Turnstile analytics are not served to this account (409).");

  const TurnstileAnalyticsForbiddenPublic = z
    .object({
      code: z
        .literal("turnstile/analytics_forbidden")
        .describe(
          "Cloudflare refused the Turnstile analytics read because this Worker's `runtime` token lacks the permission it needs. `params.permission` names it, and `message` names the rotate that re-scopes the token.",
        ),
      status: z.literal(409).describe("Conflict — the account's token configuration rules the read out."),
      ...publicFields,
    })
    .describe("The runtime token lacks the permission Turnstile analytics need (409).");

  // --- @pithy-sh/audit: audit-trail recorder codes ---

  const AuditInvalidEventPublic = z
    .object({
      code: z
        .literal("audit/invalid_event")
        .describe("An audit event failed validation against the AuditEvent schema (bad action, outcome, or actor)."),
      status: z.literal(400).describe("Bad Request — the event did not match its schema."),
      ...publicFields,
    })
    .describe("An audit event failed validation against its schema (400).");

  const AuditWriteFailedPublic = z
    .object({
      code: z
        .literal("audit/write_failed")
        .describe(
          "Persisting an audit event to D1 failed after retries; the failure is logged, never thrown to a client.",
        ),
      status: z.literal(500).describe("Internal Server Error — the audit write could not be durably persisted."),
      ...publicFields,
    })
    .describe("Persisting an audit event failed (500). Recorded non-fatally; never breaks the audited action.");

  // --- @pithy-sh/media: configurable media storage + AI enrichment codes ---

  const MediaNotFoundPublic = z
    .object({
      code: z.literal("media/not_found").describe("A requested media record does not exist or was soft-deleted."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested media record does not exist (404).");

  const MediaForbiddenPublic = z
    .object({
      code: z
        .literal("media/forbidden")
        .describe(
          "The caller may read the media record but not change it: only its owner, acting for the record's organization, or a role holding `media:manage` there may edit, delete or re-scope it.",
        ),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("The caller may read the record but not change it (403).");

  const MediaUnsupportedPublic = z
    .object({
      code: z
        .literal("media/unsupported")
        .describe("The media type, extension, or backend is not supported for the requested operation."),
      status: z.literal(400).describe("Bad Request — the operation does not apply to this media."),
      ...publicFields,
    })
    .describe("The media type or format is unsupported for this operation (400).");

  const MediaStorageFailedPublic = z
    .object({
      code: z
        .literal("media/storage_failed")
        .describe("A storage operation failed — minting a direct-upload URL, or reading/deleting a stored object."),
      status: z.literal(502).describe("Bad Gateway — the upstream storage backend returned an error."),
      ...publicFields,
    })
    .describe("A media storage operation failed (502).");

  const MediaEnrichmentFailedPublic = z
    .object({
      code: z
        .literal("media/enrichment_failed")
        .describe("An AI enrichment step (image-to-text, transcription, or extraction) failed."),
      status: z.literal(500).describe("Internal Server Error — an enrichment step could not complete."),
      ...publicFields,
    })
    .describe("A media AI-enrichment step failed (500).");

  const MediaAnalyticsWindowPublic = z
    .object({
      code: z
        .literal("media/analytics_window")
        .describe(
          "The requested delivery window reaches past what Cloudflare keeps, or is wider than one read may ask for.",
        ),
      status: z.literal(400).describe("Bad Request — narrow the window or move it later."),
      ...publicFields,
    })
    .describe("A delivery-analytics window outside Cloudflare's retention or range (400).");

  const MediaAnalyticsUnavailablePublic = z
    .object({
      code: z
        .literal("media/analytics_unavailable")
        .describe(
          "Cloudflare does not serve the delivery analytics this read needs to this account — a Customer Metadata Boundary outside the US carries none of them.",
        ),
      status: z.literal(409).describe("Conflict — the account's configuration rules the read out."),
      ...publicFields,
    })
    .describe("Delivery analytics are not served to this account (409).");

  const MediaAnalyticsForbiddenPublic = z
    .object({
      code: z
        .literal("media/analytics_forbidden")
        .describe(
          "Cloudflare refused the delivery analytics read because this Worker's `runtime` token lacks the permission it needs. `params.permission` names it, and `message` names the rotate that re-scopes the token.",
        ),
      status: z.literal(409).describe("Conflict — the account's token configuration rules the read out."),
      ...publicFields,
    })
    .describe("The runtime token lacks the permission delivery analytics need (409).");

  // --- @pithy-sh/leaderboard: optional ranking capability codes ---

  const LeaderboardBoardNotFoundPublic = z
    .object({
      code: z
        .literal("leaderboard/board_not_found")
        .describe(
          "No board with that key is configured. Board keys come from `pithy.config.ts`, not from the database.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested board key is not configured (404).");

  const LeaderboardEntryNotFoundPublic = z
    .object({
      code: z
        .literal("leaderboard/entry_not_found")
        .describe(
          "The player has no entry on this board in this window — they have never submitted, or it was removed.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A player has no entry on this board and window (404).");

  const LeaderboardScoreRejectedPublic = z
    .object({
      code: z
        .literal("leaderboard/score_rejected")
        .describe(
          "The submitted score failed the board's server-side `min`/`max` validation — the anti-cheat baseline.",
        ),
      status: z.literal(400).describe("Bad Request — the score is outside the board's configured bounds."),
      ...publicFields,
    })
    .describe("A submitted score failed the board's bounds validation (400).");

  const LeaderboardSubmitForbiddenPublic = z
    .object({
      code: z
        .literal("leaderboard/submit_forbidden")
        .describe(
          "The caller lacks the board's submit scope. Server-authoritative writes are the default, so a player's own token cannot post a score.",
        ),
      status: z.literal(403).describe("Forbidden — the session is authenticated but not trusted to write scores."),
      ...publicFields,
    })
    .describe("The caller may not submit scores to this board (403).");

  const LeaderboardBoardImmutablePublic = z
    .object({
      code: z
        .literal("leaderboard/board_immutable")
        .describe(
          "A board's `direction`, `aggregation`, or `window` changed after entries existed. Those fields are immutable across every vendor surveyed, and changing one would silently reinterpret stored scores.",
        ),
      status: z.literal(409).describe("Conflict — the config contradicts the recorded board definition."),
      ...publicFields,
    })
    .describe("A board's immutable definition changed after it started recording entries (409).");

  const LeaderboardInvalidSchedulePublic = z
    .object({
      code: z
        .literal("leaderboard/invalid_schedule")
        .describe("A board's `window` CRON expression is malformed or never fires, so no window key could be derived."),
      status: z.literal(500).describe("Internal Server Error — the adopter's config is invalid, not the request."),
      ...publicFields,
    })
    .describe("A board's window CRON schedule is invalid (500).");

  // --- @pithy-sh/multiplayer: authoritative session capability codes ---

  const MultiplayerGameNotFoundPublic = z
    .object({
      code: z
        .literal("multiplayer/game_not_found")
        .describe("No game with that key is configured. Game keys come from `pithy.config.ts`, not from the database."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested game key is not configured (404).");

  const MultiplayerSessionNotFoundPublic = z
    .object({
      code: z
        .literal("multiplayer/session_not_found")
        .describe("No session with that id exists, or it has been evicted. Session ids address a Durable Object."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested session does not exist (404).");

  const MultiplayerNotAMemberPublic = z
    .object({
      code: z
        .literal("multiplayer/not_a_member")
        .describe(
          "The authenticated player is not a member of this session. Membership binds to the AuthContext user id, never to a client-supplied id.",
        ),
      status: z.literal(403).describe("Forbidden — authenticated, but not a participant in this session."),
      ...publicFields,
    })
    .describe("The caller is not a member of this session (403).");

  const MultiplayerSessionFullPublic = z
    .object({
      code: z
        .literal("multiplayer/session_full")
        .describe("The session already has its full roster; no further players may join."),
      status: z.literal(409).describe("Conflict — the session's seats are taken."),
      ...publicFields,
    })
    .describe("The session roster is full (409).");

  const MultiplayerInvalidTransitionPublic = z
    .object({
      code: z
        .literal("multiplayer/invalid_transition")
        .describe(
          "The requested action is not legal in the session's current phase — committing outside the commit phase, committing twice, or acting on a terminal (resolved/abandoned) session.",
        ),
      status: z.literal(409).describe("Conflict — the action contradicts the session's current state."),
      ...publicFields,
    })
    .describe("An action is illegal in the session's current phase (409).");

  const MultiplayerInvalidMovePublic = z
    .object({
      code: z
        .literal("multiplayer/invalid_move")
        .describe(
          "A committed move failed the game's server-side validation — wrong shape, an unknown move, or a count outside the game's rules. The server never trusts or persists it.",
        ),
      status: z.literal(400).describe("Bad Request — the move is malformed or against the game's rules."),
      ...publicFields,
    })
    .describe("A committed move failed the game's server-side validation (400).");

  // --- @pithy-sh/ledger: balance-ledger capability codes ---

  const LedgerCurrencyNotFoundPublic = z
    .object({
      code: z
        .literal("ledger/currency_not_found")
        .describe(
          "No currency with that code is configured. Currency codes come from `pithy.config.ts`, not the database.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested currency code is not configured (404).");

  const LedgerAccountNotFoundPublic = z
    .object({
      code: z
        .literal("ledger/account_not_found")
        .describe("The player has no account in this currency yet — no funds have ever moved through it."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A player has no account in this currency (404).");

  const LedgerHoldNotFoundPublic = z
    .object({
      code: z.literal("ledger/hold_not_found").describe("No hold with that reference exists."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A referenced hold does not exist (404).");

  const LedgerInsufficientFundsPublic = z
    .object({
      code: z
        .literal("ledger/insufficient_funds")
        .describe(
          "The account's available balance cannot cover the debit or hold. The overdraft guard rejected it — no funds moved.",
        ),
      status: z.literal(409).describe("Conflict — the balance cannot cover the request."),
      ...publicFields,
    })
    .describe("An account cannot cover a debit or hold (409).");

  const LedgerHoldNotOpenPublic = z
    .object({
      code: z
        .literal("ledger/hold_not_open")
        .describe("The hold has already been released or captured, so it cannot be resolved again."),
      status: z.literal(409).describe("Conflict — the hold is already in a terminal state."),
      ...publicFields,
    })
    .describe("A hold that is already resolved cannot be resolved again (409).");

  const LedgerInvalidAmountPublic = z
    .object({
      code: z
        .literal("ledger/invalid_amount")
        .describe(
          "An amount was not a positive integer in the currency's minor unit. Amounts are never zero, negative, or fractional.",
        ),
      status: z.literal(400).describe("Bad Request — the amount is not a positive integer."),
      ...publicFields,
    })
    .describe("An amount is not a positive integer (400).");

  const LedgerEntryNotFoundPublic = z
    .object({
      code: z
        .literal("ledger/entry_not_found")
        .describe(
          "No ledger entry with that reference exists on the account named. An entry on another account is answered the same way, so a reversal can never reach past the account its path names.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A referenced ledger entry does not exist on that account (404).");

  const LedgerEntryNotReversiblePublic = z
    .object({
      code: z
        .literal("ledger/entry_not_reversible")
        .describe(
          "Only a credit or a debit reverses, and never one that is itself a reversal. A hold has release; a capture spends escrow and a transfer touches a second account, so both are refused. `params.kind` names the entry's kind, and `params.reverses` the entry a reversal reversed. Nothing was written.",
        ),
      status: z.literal(409).describe("Conflict — the entry's kind does not reverse."),
      ...publicFields,
    })
    .describe("A ledger entry of a kind that does not reverse (409).");

  const LedgerRefConflictPublic = z
    .object({
      code: z
        .literal("ledger/ref_conflict")
        .describe(
          "The ref a control-plane write would be written under is already held by a different entry, so the write cannot be recorded and is not a replay either: a credit's or a debit's key already used for another account, the other act, another amount or a hold, or the derived ref of a reversal or a hold's resolution held by an unrelated entry. Nothing moved; the entry stays unreversed, or the hold stays open.",
        ),
      status: z.literal(409).describe("Conflict — the ref belongs to another entry."),
      ...publicFields,
    })
    .describe("A write whose ref another entry already holds (409).");

  // --- @pithy-sh/rating: skill-rating + experience tracker codes ---

  const RatingUnknownAlgorithmPublic = z
    .object({
      code: z
        .literal("rating/unknown_algorithm")
        .describe(
          "A game wires a rating algorithm id that no one registered. Algorithm ids come from the built-ins (`elo`/`glicko`/`trueskill`) or `registerRatingAlgorithm`, not the database.",
        ),
      status: z.literal(400).describe("Bad Request — the adopter's config names an unregistered algorithm."),
      ...publicFields,
    })
    .describe("A game references an unregistered rating algorithm (400).");

  const RatingUnsupportedPlayerCountPublic = z
    .object({
      code: z
        .literal("rating/unsupported_player_count")
        .describe(
          "A game's roster or team format is outside the algorithm's support — e.g. a 1v1-only algorithm (`elo`/`glicko`) wired to an N-player game, or a team format on an algorithm that cannot rate teams.",
        ),
      status: z.literal(400).describe("Bad Request — the algorithm cannot rate this game's shape."),
      ...publicFields,
    })
    .describe("An algorithm cannot rate a game's player count or team format (400).");

  const RatingInvalidParamsPublic = z
    .object({
      code: z
        .literal("rating/invalid_params")
        .describe("A game's `algoParams` block failed the chosen algorithm's own validation."),
      status: z.literal(400).describe("Bad Request — the algorithm's tuning block is invalid."),
      ...publicFields,
    })
    .describe("A game's algorithm parameters failed validation (400).");

  const RatingGameNotFoundPublic = z
    .object({
      code: z
        .literal("rating/game_not_found")
        .describe("No game with that key is configured. Game keys come from `pithy.config.ts`, not the database."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested rating game key is not configured (404).");

  const RatingPoolNotFoundPublic = z
    .object({
      code: z.literal("rating/pool_not_found").describe("No rating pool with that name is configured by any game."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested rating pool is not configured (404).");

  const RatingRecordForbiddenPublic = z
    .object({
      code: z
        .literal("rating/record_forbidden")
        .describe(
          "Recording a game's outcome requires the server-authoritative record scope. The authenticated caller does not hold it.",
        ),
      status: z.literal(403).describe("Forbidden — the caller may not record outcomes."),
      ...publicFields,
    })
    .describe("The caller lacks the scope to record a rated outcome (403).");

  // --- @pithy-sh/consent: purposes, grants and withdrawals ---

  const ConsentUnknownPurposePublic = z
    .object({
      code: z
        .literal("consent/unknown_purpose")
        .describe(
          "No consent purpose with that id is declared by a composed capability or in `consent({ purposes })`.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A consent purpose that is not declared (404).");

  const ConsentStaleNoticePublic = z
    .object({
      code: z
        .literal("consent/stale_notice")
        .describe(
          "The grant names a notice version that is not the purpose's current one. A person agrees to the notice in force, so the screen showing an older one has to be reloaded.",
        ),
      status: z.literal(409).describe("Conflict — the notice has moved on."),
      ...publicFields,
    })
    .describe("A grant against a notice version that is not current (409).");

  const ConsentMethodBelowMinimumPublic = z
    .object({
      code: z
        .literal("consent/method_below_minimum")
        .describe(
          "The grant was given by a method below the purpose's minimum — a click where the purpose needs a typed name, a drawn signature or a provider's envelope.",
        ),
      status: z.literal(400).describe("Bad Request — the method is below the purpose's minimum."),
      ...publicFields,
    })
    .describe("A grant below the purpose's minimum method (400).");

  const ConsentWithdrawalBelowGrantPublic = z
    .object({
      code: z
        .literal("consent/withdrawal_below_grant")
        .describe(
          "The purpose requires a withdrawal at least at the grade of the grant it withdraws, as a HIPAA revocation must be in writing, and this one is below it.",
        ),
      status: z.literal(400).describe("Bad Request — the withdrawal is below the grant's method."),
      ...publicFields,
    })
    .describe("A withdrawal below the grade its purpose requires (400).");

  const ConsentEvidenceMissingPublic = z
    .object({
      code: z
        .literal("consent/evidence_missing")
        .describe(
          "The method names evidence the request did not carry: a typed name for `typed`, a drawn image for `drawn`, a provider and envelope for `provider`, or the document a signed grant is given against.",
        ),
      status: z.literal(400).describe("Bad Request — the evidence for the method is missing."),
      ...publicFields,
    })
    .describe("A grant or withdrawal missing the evidence its method needs (400).");

  const ConsentExpiryPassedPublic = z
    .object({
      code: z
        .literal("consent/expiry_passed")
        .describe("The grant's expiry is not in the future, so it would answer no from the moment it was recorded."),
      status: z.literal(400).describe("Bad Request — the expiry has already passed."),
      ...publicFields,
    })
    .describe("A grant whose expiry has already passed (400).");

  const ConsentDocumentNotFoundPublic = z
    .object({
      code: z.literal("consent/document_not_found").describe("No signed document with that content hash is kept."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A signed document that is not kept (404).");

  const ConsentEvidenceStoreMissingPublic = z
    .object({
      code: z
        .literal("consent/evidence_store_missing")
        .describe(
          "A drawn signature or a provider's certificate is stored in R2, and the Worker has no `CONSENT_EVIDENCE` bucket bound. A binding we never got, so the answer is in this Worker's wiring.",
        ),
      status: z.literal(500).describe("Internal Server Error — the evidence bucket is not bound."),
      ...publicFields,
    })
    .describe("The evidence bucket is not bound (500).");

  // --- @pithy-sh/matchmaking: pairing + presence capability codes ---

  const MatchmakingRoomNotFoundPublic = z
    .object({
      code: z
        .literal("matchmaking/room_not_found")
        .describe("No open room has that code — it never existed, expired, or was already used up."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A room code resolves to no open room (404).");

  const MatchmakingRoomFullPublic = z
    .object({
      code: z
        .literal("matchmaking/room_full")
        .describe("The room's code has already been redeemed its maximum number of times."),
      status: z.literal(409).describe("Conflict — the room code is spent."),
      ...publicFields,
    })
    .describe("A room code has no redemptions left (409).");

  const MatchmakingInvalidCodePublic = z
    .object({
      code: z
        .literal("matchmaking/invalid_code")
        .describe("The supplied room code is malformed — wrong shape or length."),
      status: z.literal(400).describe("Bad Request — the code is not a valid room code."),
      ...publicFields,
    })
    .describe("A supplied room code is malformed (400).");

  const MatchmakingInviteNotFoundPublic = z
    .object({
      code: z
        .literal("matchmaking/invite_not_found")
        .describe("No pending invite with that id exists, or it was already accepted, declined, or expired."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested invite does not exist (404).");

  const MatchmakingInviteForbiddenPublic = z
    .object({
      code: z
        .literal("matchmaking/invite_forbidden")
        .describe("The authenticated user is neither the inviter nor the invitee of this invite."),
      status: z.literal(403).describe("Forbidden — the invite is not yours to act on."),
      ...publicFields,
    })
    .describe("The caller may not act on this invite (403).");

  const MatchmakingUserNotFoundPublic = z
    .object({
      code: z
        .literal("matchmaking/user_not_found")
        .describe(
          "The invited email or screen name resolves to no single user — no match, or an ambiguous display name. Invite by email for a unique identity.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("An invite target resolves to no single user (404).");

  const MatchmakingAlreadyFriendsPublic = z
    .object({
      code: z
        .literal("matchmaking/already_friends")
        .describe("The two users are already connected, or a request between them is already pending."),
      status: z.literal(409).describe("Conflict — the friendship or request already exists."),
      ...publicFields,
    })
    .describe("A friend connection or request already exists (409).");

  const MatchmakingFriendRequestNotFoundPublic = z
    .object({
      code: z
        .literal("matchmaking/friend_request_not_found")
        .describe("No pending friend request exists between these users for the caller to accept or decline."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No pending friend request exists (404).");

  const MatchmakingNotQueuedPublic = z
    .object({
      code: z
        .literal("matchmaking/not_queued")
        .describe("The player is not currently waiting in this game's matchmaking queue."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("The player is not in the queue (404).");

  // --- @pithy-sh/storage: object store, quota, and share-link codes ---

  const StorageNotFoundPublic = z
    .object({
      code: z
        .literal("storage/not_found")
        .describe("No object row matches, or the object exists but this caller may not read it."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("The object does not exist, or is not visible to the caller (404).");

  const StorageForbiddenPublic = z
    .object({
      code: z
        .literal("storage/forbidden")
        .describe(
          "The caller may read the object but not change it: only its owner, acting for the object's organization, or a role holding `storage:manage` there may.",
        ),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("The caller may read the object but not change it (403).");

  const StorageQuotaExceededPublic = z
    .object({
      code: z
        .literal("storage/quota_exceeded")
        .describe(
          "The declared upload size would push the owner past the configured `bytesPerOwner` quota. Checked at init against pending and stored rows together, so concurrent inits cannot race past the limit. Where the `storageBytes` meter is enforced, the same refusal is `payments/quota_exceeded` (402).",
        ),
      status: z.literal(413).describe("Content Too Large."),
      ...publicFields,
    })
    .describe("The upload would exceed the owner's byte quota (413).");

  const StorageUploadIncompletePublic = z
    .object({
      code: z
        .literal("storage/upload_incomplete")
        .describe("The object is still pending — its bytes have not been uploaded, so it cannot be read or copied."),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("The object's upload has not completed (409).");

  const StorageMultipartFailedPublic = z
    .object({
      code: z
        .literal("storage/multipart_failed")
        .describe("R2 rejected the multipart completion — most often an ETag that does not match the uploaded part."),
      status: z.literal(500).describe("Internal Server Error."),
      ...publicFields,
    })
    .describe("A multipart upload could not be completed (500).");

  const StorageShareExpiredPublic = z
    .object({
      code: z.literal("storage/share_expired").describe("The share token is past its expiry."),
      status: z.literal(410).describe("Gone."),
      ...publicFields,
    })
    .describe("The share token has expired (410).");

  const StorageShareRevokedPublic = z
    .object({
      code: z
        .literal("storage/share_revoked")
        .describe(
          "The share token was revoked. A presigned URL cannot be revoked, only expired — which is why shares are rows.",
        ),
      status: z.literal(410).describe("Gone."),
      ...publicFields,
    })
    .describe("The share token has been revoked (410).");

  // --- @pithy-sh/vector: index, metadata, and query-boundary codes ---

  const VectorMetadataIndexDriftPublic = z
    .object({
      code: z
        .literal("vector/metadata_index_drift")
        .describe(
          "A field declared filterable has no live metadata index. Fatal at boot: Vectorize does not error on such a filter, it silently omits every vector written before the index existed.",
        ),
      status: z.literal(500).describe("Internal Server Error."),
      ...publicFields,
    })
    .describe("A declared filterable field has no live metadata index (500).");

  const VectorDimensionMismatchPublic = z
    .object({
      code: z
        .literal("vector/dimension_mismatch")
        .describe("The supplied vector's length does not match the index's configured dimensions."),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("The vector length does not match the index dimensions (400).");

  const VectorTopKExceededPublic = z
    .object({
      code: z
        .literal("vector/topk_exceeded")
        .describe("topK is above Vectorize's ceiling — 50 when values or metadata are returned, 100 when neither is."),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("topK exceeds the limit for this query mode (400).");

  const VectorFilterTooLargePublic = z
    .object({
      code: z
        .literal("vector/filter_too_large")
        .describe("The filter's compact JSON representation reaches Vectorize's 2,048-byte ceiling."),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("The metadata filter is too large (400).");

  const VectorMetadataTooLargePublic = z
    .object({
      code: z
        .literal("vector/metadata_too_large")
        .describe(
          "One vector's metadata reaches Vectorize's 10 KiB ceiling. Long content belongs in D1, not in metadata.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A vector's metadata exceeds the size limit (400).");

  const VectorIndexNotFoundPublic = z
    .object({
      code: z
        .literal("vector/index_not_found")
        .describe("The named index is not present in the vector capability's configuration."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("The named index is not configured (404).");

  const VectorUnfilterableFieldPublic = z
    .object({
      code: z
        .literal("vector/unfilterable_field")
        .describe(
          "A filter names a field that is not marked filterable. The runtime guard behind the compile-time type error, for untyped callers.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("The filter names a field with no metadata index (400).");

  // --- @pithy-sh/payments: purchase, entitlement, and rail codes ---

  const PaymentsInvalidReceiptPublic = z
    .object({
      code: z
        .literal("payments/invalid_receipt")
        .describe(
          "The submitted receipt or transaction is malformed — not a JWS, not a token the rail issues, or missing the fields the rail's own format requires. Nothing was asked of the provider.",
        ),
      status: z.literal(400).describe("Bad Request — the receipt could not be read."),
      ...publicFields,
    })
    .describe("A submitted receipt is malformed (400).");

  const PaymentsVerificationFailedPublic = z
    .object({
      code: z
        .literal("payments/verification_failed")
        .describe(
          "The rail was asked and said no: a signature that does not verify against the provider's keys, or a transaction the provider does not acknowledge. Distinct from `provider_unavailable`, which is the rail failing to answer at all.",
        ),
      status: z.literal(400).describe("Bad Request — the provider rejected the receipt."),
      ...publicFields,
    })
    .describe("The provider rejected the receipt (400).");

  const PaymentsWebhookUnverifiedPublic = z
    .object({
      code: z
        .literal("payments/webhook_unverified")
        .describe(
          "An inbound provider notification failed its authenticity check — Apple's JWS chain, Google's OIDC token, or Stripe's HMAC. Separate from `verification_failed` because this is the `signed-webhook` strategy denying an unauthenticated caller, not a verdict about a purchase.",
        ),
      status: z.literal(401).describe("Unauthorized — the notification did not prove it came from the provider."),
      ...publicFields,
    })
    .describe("An inbound webhook failed signature verification (401).");

  const PaymentsRailNotConfiguredPublic = z
    .object({
      code: z
        .literal("payments/rail_not_configured")
        .describe(
          "The request names a payment rail this project has not enabled. Rails come from `pithy.config.ts`, not the database — so a Stripe checkout on an Apple-only project is a missing resource, not a malformed request.",
        ),
      status: z.literal(404).describe("Not Found — the rail is not enabled for this project."),
      ...publicFields,
    })
    .describe("A named rail is not enabled (404).");

  const PaymentsReconcileNotProvisionedPublic = z
    .object({
      code: z
        .literal("payments/reconcile_not_provisioned")
        .describe(
          "A reconciliation pass was asked for on a deployment whose Workflow host is not deployed or not bound. The route exists and the caller's scope was right, so this is a provisioning fact rather than a bad request — and the fix is a deploy the adopter performs.",
        ),
      status: z.literal(501).describe("Not Implemented — this deployment cannot start a pass yet."),
      ...publicFields,
    })
    .describe("Reconciliation has no Workflow host here (501).");

  const PaymentsProductNotFoundPublic = z
    .object({
      code: z
        .literal("payments/product_not_found")
        .describe(
          "No catalog product maps the rail's SKU or price id. The catalog lives in `pithy.config.ts` and is deliberately not runtime-mutable, so a new SKU needs a deploy.",
        ),
      status: z.literal(404).describe("Not Found — no catalog product maps that SKU."),
      ...publicFields,
    })
    .describe("A provider SKU maps to no catalog product (404).");

  const PaymentsEnvironmentMismatchPublic = z
    .object({
      code: z
        .literal("payments/environment_mismatch")
        .describe(
          "A sandbox purchase reached a production deployment, or the reverse. Rejected outright: granting a real entitlement from a sandbox transaction is the most common in-app-purchase security defect, so the environment travels with every purchase and never widens.",
        ),
      status: z.literal(400).describe("Bad Request — the purchase belongs to a different environment."),
      ...publicFields,
    })
    .describe("A purchase belongs to a different store environment (400).");

  const PaymentsReceiptAlreadyOwnedPublic = z
    .object({
      code: z
        .literal("payments/receipt_already_owned")
        .describe(
          "The transaction is already projected against a different user. A replay by its own owner is a 200 — the write path is idempotent — but a receipt lifted from another account is refused rather than silently rebound, which is what makes a stolen receipt worthless.",
        ),
      status: z.literal(409).describe("Conflict — the transaction belongs to another user."),
      ...publicFields,
    })
    .describe("A submitted transaction belongs to another user (409).");

  const PaymentsProviderUnavailablePublic = z
    .object({
      code: z
        .literal("payments/provider_unavailable")
        .describe(
          "The rail could not be reached or answered with a server error. The purchase is neither granted nor refused — the reconciliation Workflow repairs it, so the caller may retry.",
        ),
      status: z.literal(503).describe("Service Unavailable — the provider did not answer."),
      ...publicFields,
    })
    .describe("The provider could not be reached (503).");

  const PaymentsEntitlementRequiredPublic = z
    .object({
      code: z
        .literal("payments/entitlement_required")
        .describe(
          "The caller does not hold an entitlement the route requires. Also what a gate returns when no entitlement provider is composed at all — the seam fails closed, and which of the two it was is in `detail`, never in the response.",
        ),
      status: z.literal(403).describe("Forbidden — the caller is not entitled."),
      ...publicFields,
    })
    .describe("The caller lacks a required entitlement (403).");

  const PaymentsClawbackFailedPublic = z
    .object({
      code: z
        .literal("payments/clawback_failed")
        .describe(
          "A refund's clawback debit was refused because the balance no longer covers it. The refusal is correct — routing around it would mean either a negative balance or a silent write-off — so the refund still stands and this is the record of the shortfall, usually written to the audit trail rather than returned to a caller.",
        ),
      status: z.literal(409).describe("Conflict — the balance cannot cover the reversal."),
      ...publicFields,
    })
    .describe("A refund could not be clawed back from a spent balance (409).");

  const PaymentsDiscountInvalidPublic = z
    .object({
      code: z
        .literal("payments/discount_invalid")
        .describe(
          "A discount code the store would not accept — unknown, expired, exhausted, or not valid for what is being bought. Its own code rather than a generic checkout failure, because a customer told 'something went wrong' concludes their card was declined and stops trying, where one told their code was not accepted removes it and buys.",
        ),
      status: z.literal(400).describe("Bad Request — the store refused the code, not the payment."),
      ...publicFields,
    })
    .describe("A discount code the store would not accept (400).");

  const PaymentsEntitlementNotInCatalogPublic = z
    .object({
      code: z
        .literal("payments/entitlement_not_in_catalog")
        .describe(
          "A control-plane grant named an entitlement key this project does not define — no product lists it and the adopter did not declare it grantable by hand. 400 rather than 404 because a grant names a vocabulary, not a resource: `pr` for `pro` is a malformed request, and left unchecked it is a success, a row, and a customer who stays locked out.",
        ),
      status: z.literal(400).describe("Bad Request — no product grants that key and none was declared."),
      ...publicFields,
    })
    .describe("A manual grant named an entitlement key the catalog does not define (400).");

  const PaymentsSubjectUnresolvedPublic = z
    .object({
      code: z
        .literal("payments/subject_unresolved")
        .describe(
          "A payments write path — submitting a purchase, restoring, opening checkout, opening the billing portal — reached the capability with no answer to which subject the caller acts for. Under organization billing that answer comes from the adopter's own resolver, because the capability never learns what an organization is. 403 rather than 400 or 500: the caller is authenticated and the request is well-formed, and an operator reading our logs cannot fix a seam of the adopter's that returned nothing. On a read an unanswered seam holds nothing and the gate denies, which needs no code; on a write there is nothing to write the row against, and doing nothing quietly is a purchase that disappears.",
        ),
      status: z.literal(403).describe("Forbidden — the caller is known, but who they are acting for is not."),
      ...publicFields,
    })
    .describe("A write path could not resolve which subject the caller acts for (403).");

  const PaymentsSubscriptionChangeRefusedPublic = z
    .object({
      code: z
        .literal("payments/subscription_change_refused")
        .describe(
          "A subscription write — a plan change, a cancellation, or the withdrawal of a scheduled one — that the subscription's own state forbids, not the request. Three states reach it. A subscription carrying more than one item, or a quantity above one, because a store's update replaces the items array whole: sending back only the item the caller named would silently delete the rest, and inventing a quantity would re-price a line nobody asked about, so a shape the rail cannot reproduce exactly is refused rather than guessed at. A subscription already ended, which has nothing left to change. And a request that contradicts the state it arrived at — moving the plan on a subscription whose cancellation is already scheduled, where honoring one instruction means discarding the other. 409 rather than 400 because the request is well-formed and the same request against the same subscription in another state would be accepted, and rather than 500 because nothing has failed: refusing is the correct answer and the caller's move is to re-read the subscription, not to re-word the call. Which of the three fired is in `detail` and never in the response, because the branch names the store's identifiers, the item count and the price ids on them — the shape of somebody's billing. A request whose outcome already holds is not this code: a change to the plan already held, or a cancellation already scheduled, is a success that calls no provider, which is what makes a retried write safe.",
        ),
      status: z.literal(409).describe("Conflict — the subscription's present state forbids the change asked of it."),
      ...publicFields,
    })
    .describe("A subscription's state forbids the change asked of it (409).");

  const PaymentsOverrideStalePublic = z
    .object({
      code: z
        .literal("payments/override_stale")
        .describe(
          "A control-plane override write named a version behind the subject's override row. Two operators share one customer: both opened the same allowance, and the second would silently overwrite the first while the first believed they had succeeded. So the write is refused and nothing is written. 409, because the request is well-formed and the same request against the version it now holds would be accepted — the caller re-reads, and tries again.",
        ),
      status: z.literal(409).describe("Conflict — the override changed since the caller read it."),
      ...publicFields,
    })
    .describe("An override write named a stale version (409).");

  const PaymentsQuotaExceededPublic = z
    .object({
      code: z
        .literal("payments/quota_exceeded")
        .describe(
          "An enforced kit meter — emails enqueued, bytes stored, media items held — would pass the subject's effective quota for the period. Nothing was written. 402 Payment Required, because it is the honest status: the plan does not allow more and the remedy is a purchase, a bigger tier, or a number pinned for this subject from the control plane. A meter refuses and never bills — the kit does not sell overage.",
        ),
      status: z.literal(402).describe("Payment Required — the plan's allowance for this period is used up."),
      ...publicFields,
    })
    .describe("An enforced meter is at its quota for this period (402).");

  // --- @pithy-sh/core: the `control-plane` verification strategy ---
  //
  // NOT Cloudflare's control plane. Everywhere else in this repo "control plane" means the Cloudflare
  // REST API `@pithy-sh/cloudflare` calls to provision D1, KV, and Workers — outbound, CF-authenticated,
  // provisioning, and carrying the `cloudflare/*` codes above. These are the inverse: **inbound** calls
  // from a management client the adopter registered, authenticated by a key the adopter trusts. Two
  // meanings, one word, one tree. See `docs/CONTROL-PLANE.md`.

  const ControlPlaneNotConnectedPublic = z
    .object({
      code: z
        .literal("controlplane/not_connected")
        .describe(
          "No management-client connection is registered for this environment. The shipped default: the seam is present and denies everything until the adopter provisions a credential. There is no backdoor.",
        ),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("No control-plane connection is registered for this environment (403).");

  const ControlPlaneInvalidCredentialPublic = z
    .object({
      code: z
        .literal("controlplane/invalid_credential")
        .describe(
          "The presented credential failed verification. Deliberately one code for every failing step — malformed token, unknown `kid`, bad signature, wrong `aud`, wrong environment, expired, outside clock skew, replayed `jti`, mismatched body digest — so a caller cannot use the response to learn which check it tripped. `detail` names the step for the log, and the HTTP codec strips it.",
        ),
      status: z.literal(401).describe("Unauthorized."),
      ...publicFields,
    })
    .describe("The control-plane credential failed verification (401).");

  const ControlPlaneInsufficientScopePublic = z
    .object({
      code: z
        .literal("controlplane/insufficient_scope")
        .describe(
          "The credential verified, but the token's scope does not cover this operation, or the connection was never granted it. Scopes are stored and enforced on the adopter's side — enforced only by the caller, they would not be a limit at all. Default deny on anything unscoped.",
        ),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("The control-plane credential lacks the scope this operation requires (403).");

  const ControlPlaneKeyNotFoundPublic = z
    .object({
      code: z
        .literal("controlplane/key_not_found")
        .describe("The `keyId` named for expiry is not registered on this connection."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No registered key answers to that key id (404).");

  const ControlPlaneKeyConflictPublic = z
    .object({
      code: z
        .literal("controlplane/key_conflict")
        .describe(
          "A key operation conflicts with the connection's current state: the `keyId` is already registered, or expiring it would leave the connection with no live key. The second case is the lockout this seam exists to make impossible — a connection whose every key is expired has no authenticated path back.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("A key operation conflicts with the connection's current state (409).");

  // --- @pithy-sh/organization: tenancy, roles, invitations and ownership codes ---

  const OrganizationNotFoundPublic = z
    .object({
      code: z
        .literal("organization/not_found")
        .describe(
          "The named organization does not exist, **or** the caller is not a member of it. One code for two facts, deliberately: a distinguishable refusal is an existence oracle, and iterating it produces the customer list. Which of the two it was survives in `detail`, which the HTTP codec strips and the log keeps.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No such organization, or none this caller belongs to — the same answer for both (404).");

  const OrganizationForbiddenPublic = z
    .object({
      code: z
        .literal("organization/forbidden")
        .describe(
          "The caller is a proved member whose role does not hold the power the route asked for. A 403 rather than the 404 above, and the difference is earned: by the time this is raised they already know the organization exists, because they belong to it.",
        ),
      status: z.literal(403).describe("Forbidden — a member, but not one who may do this."),
      ...publicFields,
    })
    .describe("A member's role does not hold the required power (403).");

  const OrganizationInvalidRoleCatalogPublic = z
    .object({
      code: z
        .literal("organization/invalid_role_catalog")
        .describe(
          "A role catalog failed validation. Raised by `defineRoles` at author time — a redeclared kit power, an `administrativePower` nobody holds, a kit power no role holds, or a claimed nesting that does not hold — so a mistake fails where the catalog is written rather than the first time somebody is refused by it.",
        ),
      status: z.literal(400).describe("Bad Request — the catalog declaration is malformed."),
      ...publicFields,
    })
    .describe("A role catalog declaration is invalid (400).");

  const OrganizationInvitationInvalidPublic = z
    .object({
      code: z
        .literal("organization/invitation_invalid")
        .describe(
          "An invitation cannot be redeemed: no such token, already used, withdrawn, past its date, or presented by a session whose own address is not the one invited. One code for all five, because telling somebody which it was tells whoever forwarded the link the same thing.",
        ),
      status: z.literal(400).describe("Bad Request — the offer is not redeemable by this caller."),
      ...publicFields,
    })
    .describe("An invitation is not redeemable (400).");

  const OrganizationLastAdministratorPublic = z
    .object({
      code: z
        .literal("organization/last_administrator")
        .describe(
          "The write would leave the account with nobody holding `administrativePower`. Counted over the power rather than over a role spelled `admin`, so a catalog where an owner also administers does not become unadministrable when its one admin leaves.",
        ),
      status: z.literal(409).describe("Conflict — an account nobody can administer is not a state to arrive at."),
      ...publicFields,
    })
    .describe("The last administrator cannot be demoted, removed, or leave (409).");

  const OrganizationSlugTakenPublic = z
    .object({
      code: z
        .literal("organization/slug_taken")
        .describe("Another organization already holds that slug. A slug addresses one account, so it is unique."),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("That slug is already in use (409).");

  const OrganizationNominationInvalidPublic = z
    .object({
      code: z
        .literal("organization/nomination_invalid")
        .describe(
          "An ownership offer cannot be accepted: none stands, it was replaced, it has expired, or it was made to somebody else. Ownership moves only by offer and acceptance, so a refusal here is the transfer declining to happen rather than a permission being short.",
        ),
      status: z.literal(400).describe("Bad Request — no offer this caller may accept."),
      ...publicFields,
    })
    .describe("No standing ownership offer this caller may accept (400).");

  const OrganizationLastOwnerPublic = z
    .object({
      code: z
        .literal("organization/last_owner")
        .describe(
          "An operator write would leave the account with nobody holding the role a transfer of ownership confers: removing or demoting its only owner. An account with no owner is the unadministrable state membership administration exists to get out of, so the way out is to force ownership onto somebody else first, which `params.ownershipRoute` names.",
        ),
      status: z.literal(409).describe("Conflict — an account nobody owns is not a state to arrive at."),
      ...publicFields,
    })
    .describe("The last owner cannot be removed or demoted (409).");

  const OrganizationAlreadyMemberPublic = z
    .object({
      code: z
        .literal("organization/already_member")
        .describe(
          "An operator tried to add somebody who already holds a membership in the account. One membership per person per organization, so this is a refusal rather than a second row — and `params.role` names the role they already hold, because the next step is a role change rather than an add.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("That person is already a member (409).");

  const OrganizationSeatLimitReachedPublic = z
    .object({
      code: z
        .literal("organization/seat_limit_reached")
        .describe(
          "The account holds as many members as its seat limit allows, so another one would exceed it. `params.seatLimit` names the limit. An operator add may override it, and the override is recorded; an invitation accepted against a full account is refused until a seat frees.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("The account has no free seat (409).");

  const OrganizationSuspendedPublic = z
    .object({
      code: z
        .literal("organization/organization_suspended")
        .describe(
          "The organization this request acts in is suspended by an operator, so nobody can act in it until it is reinstated (#623). The caller's own account is not affected, and their other organizations are not either. `params.suspendedUntil`, when present, is when the suspension ends by itself, ISO-8601. Not `organization/forbidden`, because no role would let them, and not `organization/not_found`, because the caller is a proved member and already knows the organization exists.",
        ),
      status: z.literal(403).describe("Forbidden — the organization may not be acted in, whoever asks."),
      ...publicFields,
    })
    .describe("The organization is suspended (403).");

  const OrganizationIdempotencyKeyReusedPublic = z
    .object({
      code: z
        .literal("organization/idempotency_key_reused")
        .describe(
          "A founding sent an idempotency key the same person already founded an organization with, and asked for a different name or slug. A repeat asking for the same ones is answered with the organization the key founded, so this is a client reusing a key for a second organization. Nothing was founded.",
        ),
      status: z.literal(409).describe("Conflict — the key is spent on another request."),
      ...publicFields,
    })
    .describe("That idempotency key founded a different organization (409).");

  // --- @pithy-sh/artifacts: Git repositories, ownership, grants and short-lived tokens ---

  const ArtifactsNotFoundPublic = z
    .object({
      code: z
        .literal("artifacts/not_found")
        .describe(
          "No such repository, **or** one the caller holds no grant on and does not own. One code for both, byte for byte: a repository's name is in its clone URL, and a refusal that told the two apart would hand it over. Also what the credential route answers for a repository with remote access off. Which it was survives in `detail`, which the HTTP codec strips.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No such repository, or none this caller may see — the same answer for both (404).");

  const ArtifactsForbiddenPublic = z
    .object({
      code: z
        .literal("artifacts/forbidden")
        .describe(
          "The caller can see the repository and may not do this to it: a grant holder asking for what only an owner may do, or a member of an organization whose role lacks the configured `managePower`. A 403 rather than the 404 above, because by then the caller already knows the repository exists.",
        ),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("The caller may see this repository and may not do this (403).");

  const ArtifactsInvalidNamePublic = z
    .object({
      code: z
        .literal("artifacts/invalid_name")
        .describe(
          "A supplied repository name is outside Cloudflare's charset or the 2-to-63 cap. Refused and never shortened: a name somebody chose is in every clone URL, and a silently different one is a repository nobody can find.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A repository name breaks the naming rule (400).");

  const ArtifactsNameTakenPublic = z
    .object({
      code: z
        .literal("artifacts/name_taken")
        .describe(
          "The owner already holds a repository with that display name, or a supplied physical name is already in the namespace. The second happens only where the adopter supplies names, so uniqueness is theirs.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("That repository name is already in use (409).");

  const ArtifactsInvalidConfigPublic = z
    .object({
      code: z
        .literal("artifacts/invalid_config")
        .describe(
          "The capability's configuration cannot be honored: a `tokenTtlSeconds` above the ceiling, or `organization` composed with no `managePower` named. Raised at boot, so a mistake fails on deploy rather than at the first mint.",
        ),
      status: z.literal(400).describe("Bad Request — the configuration is malformed."),
      ...publicFields,
    })
    .describe("The artifacts configuration is invalid (400).");

  // --- @pithy-sh/lakehouse: typed Basin tables behind `c.var.lakehouse` ---

  const LakehouseInvalidRowPublic = z
    .object({
      code: z
        .literal("lakehouse/invalid_row")
        .describe(
          "A row its table's Zod object refuses, caught before anything was sent. One refused row refuses the batch, because a row the stream schema refuses is accepted at ingest and dropped later, silently.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A lakehouse row failed its table's schema, and nothing was sent (400).");

  const LakehouseQueryRefusedPublic = z
    .object({
      code: z
        .literal("lakehouse/query_refused")
        .describe(
          "A query Basin SQL cannot run: refused by the guard before sending, by Basin's own guard, parser or planner, or cut off at the byte guard. The query is the Worker's own, so resending it changes nothing.",
        ),
      status: z.literal(500).describe("Internal Server Error — the query is this Worker's."),
      ...publicFields,
    })
    .describe("A lakehouse query Basin cannot run (500).");

  const LakehouseNotSyncedPublic = z
    .object({
      code: z
        .literal("lakehouse/not_synced")
        .describe(
          "A lakehouse or table this environment has no synced version of, or a write to a table whose Zod object changed after the last sync, which nothing was sent for. `pithy lakehouse sync` makes the missing version.",
        ),
      status: z.literal(503).describe("Service Unavailable — the lakehouse is not set up in this environment."),
      ...publicFields,
    })
    .describe("The lakehouse is not synced in this environment (503).");

  const LakehouseInvalidConfigPublic = z
    .object({
      code: z
        .literal("lakehouse/invalid_config")
        .describe(
          "The capability's configuration or its lockfile cannot be honored: a lakehouse or table name outside the rule, two tables with one name, or a lockfile that does not parse. Raised at boot or at sync.",
        ),
      status: z.literal(500).describe("Internal Server Error — the configuration is malformed."),
      ...publicFields,
    })
    .describe("The lakehouse configuration is invalid (500).");

  const LakehouseQueryNotFoundPublic = z
    .object({
      code: z
        .literal("lakehouse/query_not_found")
        .describe(
          "No saved query has the name in the path. A name is the query's address, and a deleted one answers this too.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No saved lakehouse query has that name (404).");

  const LakehouseQueryNameTakenPublic = z
    .object({
      code: z
        .literal("lakehouse/query_name_taken")
        .describe(
          "A saved query already holds the name a save asked for. A name is unique, because it is the address a caller runs the query by.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("A saved lakehouse query already has that name (409).");

  const LakehouseUndeclaredPowerPublic = z
    .object({
      code: z
        .literal("lakehouse/undeclared_power")
        .describe(
          "A saved query names a required power the role catalog does not declare, so no role could ever hold it. Refused when the record is saved rather than at the first refused run.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A saved lakehouse query names an undeclared power (400).");

  const LakehouseInvalidQueryPublic = z
    .object({
      code: z
        .literal("lakehouse/invalid_query")
        .describe(
          "A saved or ad-hoc query names a table, column or parameter the lakehouse does not have, or reads a guarded table without binding its tenant and both ends of its time range to parameters. Nothing ran.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A lakehouse query cannot run on this lakehouse (400).");

  const LakehouseInvalidArgumentsPublic = z
    .object({
      code: z
        .literal("lakehouse/invalid_arguments")
        .describe(
          "Arguments a query's declared parameters refuse: a missing or ill-typed value, a name the query does not declare, or a value for a parameter bound from the caller, which a request body may never set. Nothing ran.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("Arguments do not fit a lakehouse query's parameters (400).");

  const LakehouseOverCapPublic = z
    .object({
      code: z
        .literal("lakehouse/over_cap")
        .describe(
          "A query whose estimate, read from `EXPLAIN FORMAT JSON` before anything ran, scans more bytes than its cap. Nothing ran and nothing was billed.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A lakehouse query's estimated scan is above its cap (400).");

  const LakehouseScheduleNotFoundPublic = z
    .object({
      code: z
        .literal("lakehouse/schedule_not_found")
        .describe(
          "No schedule has the id in the acting organization, or the caller may neither manage it nor holds its saved query's power.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No lakehouse schedule has that id (404).");

  const LakehouseInvalidSchedulePublic = z
    .object({
      code: z
        .literal("lakehouse/invalid_schedule")
        .describe(
          "A schedule its saved query or the lakehouse cannot honor: a target that is not a declared derived table, window parameters the query does not declare as timestamps, no organization-bound tenant, arguments for the window or a caller-bound parameter, or a ceiling above the saved query's.",
        ),
      status: z.literal(400).describe("Bad Request."),
      ...publicFields,
    })
    .describe("A lakehouse schedule cannot be honored (400).");

  // --- @pithy-sh/support: inbound inbox, taxonomy, and classification codes ---

  const SupportNotFoundPublic = z
    .object({
      code: z
        .literal("support/not_found")
        .describe("A requested support thread, message, or attachment does not exist."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("A requested support thread does not exist (404).");

  const SupportInvalidCategoryPublic = z
    .object({
      code: z
        .literal("support/invalid_category")
        .describe(
          "A support category key or its description failed validation. Raised by `defineSupportCategories` at author time, so a typo fails where the constant is written rather than the first time a model happens to return it.",
        ),
      status: z.literal(400).describe("Bad Request — the taxonomy declaration is malformed."),
      ...publicFields,
    })
    .describe("A support category declaration is invalid (400).");

  const SupportUnparseableMessagePublic = z
    .object({
      code: z
        .literal("support/unparseable_message")
        .describe(
          "An inbound message could not be read as email, or carried no sender to thread and reply to. Expected traffic on a public address rather than an exceptional condition — inbound mail is attacker-controlled.",
        ),
      status: z.literal(400).describe("Bad Request — the message was not usable as email."),
      ...publicFields,
    })
    .describe("An inbound support message could not be parsed (400).");

  const SupportRejectedPublic = z
    .object({
      code: z
        .literal("support/rejected")
        .describe(
          "An inbound message was refused by the guard before anything was persisted — over the size bound, or over a per-sender or global rate bound. A public support address is a public write endpoint into the adopter's D1, and this is the code that says the bound held.",
        ),
      status: z.literal(429).describe("Too Many Requests — a size or rate bound refused the message."),
      ...publicFields,
    })
    .describe("An inbound support message was refused by the volume guard (429).");

  const SupportClassificationFailedPublic = z
    .object({
      code: z
        .literal("support/classification_failed")
        .describe(
          "The Workers AI classification step could not complete — the binding is absent, or the model was unavailable. A model that answers badly is not this: an unusable answer becomes `uncategorized`, because a thread with no classification is a legitimate state and a retry budget should not burn on a model that will say the same thing again.",
        ),
      status: z.literal(500).describe("Internal Server Error — classification could not run."),
      ...publicFields,
    })
    .describe("A support classification step failed (500).");

  const SupportReplyFailedPublic = z
    .object({
      code: z
        .literal("support/reply_failed")
        .describe(
          "A reply could not be enqueued: `@pithy-sh/email` is not composed, or it refused the job. Support never sends mail itself — every reply goes through the email capability's durable send path so it carries the adopter's domain, their DKIM, and the threading headers that keep the customer's view of the conversation intact.",
        ),
      status: z.literal(502).describe("Bad Gateway — the send path refused or is absent."),
      ...publicFields,
    })
    .describe("A support reply could not be enqueued (502).");
  // --- @pithy-sh/testers: cohort, roster, opt-in, and nudge codes ---

  const TestersCohortNotFoundPublic = z
    .object({
      code: z
        .literal("testers/cohort_not_found")
        .describe(
          "No cohort answers to that id. Cohort ids are opaque and server-generated, so a miss is a typo or a deleted cohort.",
        ),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No cohort answers to that id (404).");

  const TestersMemberNotFoundPublic = z
    .object({
      code: z.literal("testers/member_not_found").describe("No member of that cohort answers to that id or address."),
      status: z.literal(404).describe("Not Found."),
      ...publicFields,
    })
    .describe("No roster member answers to that id or address (404).");

  const TestersInvalidTokenPublic = z
    .object({
      code: z
        .literal("testers/invalid_token")
        .describe(
          "The opt-in link could not be honored. Deliberately one code for every failing step — malformed shape, a token matching no member, a member who has withdrawn or been removed, or an invitation older than the configured link lifetime — so someone holding a guess cannot use the response to learn which check it tripped, nor whether the tester they named exists. `detail` names the step for the log, and the HTTP codec strips it.",
        ),
      status: z.literal(400).describe("Bad Request — the link could not be honored."),
      ...publicFields,
    })
    .describe("An opt-in link failed verification (400).");

  const TestersRosterFullPublic = z
    .object({
      code: z
        .literal("testers/roster_full")
        .describe(
          "The cohort is at its roster cap. Raise `maxRosterSize` on the cohort, or remove a lapsed member first.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("The cohort's roster is at its cap (409).");

  const TestersAlreadyOnRosterPublic = z
    .object({
      code: z
        .literal("testers/already_on_roster")
        .describe(
          "That address is already on the cohort's roster in a live state. Re-inviting is not an error worth swallowing: the caller either meant `resend`, which preserves the existing member's history, or is about to lose the opt-in date that the whole streak rests on.",
        ),
      status: z.literal(409).describe("Conflict."),
      ...publicFields,
    })
    .describe("That address is already on the roster (409).");

  const TestersNudgeCooldownPublic = z
    .object({
      code: z
        .literal("testers/nudge_cooldown")
        .describe(
          "Every selected tester is inside the per-tester nudge cooldown, so nothing was sent. Not a partial success: a request that mails none of its targets should say so rather than return an empty success a dashboard renders as 'sent'.",
        ),
      status: z.literal(429).describe("Too Many Requests."),
      ...publicFields,
    })
    .describe("Every selected tester is inside the nudge cooldown (429).");

  const TestersCopyNotAllowedPublic = z
    .object({
      code: z
        .literal("testers/copy_not_allowed")
        .describe(
          "The caller supplied nudge copy, but this deployment pins the shipped defaults. Copy override is a deliberate per-project decision, because supplied words go out over the adopter's own DKIM signature.",
        ),
      status: z.literal(403).describe("Forbidden."),
      ...publicFields,
    })
    .describe("Caller-supplied nudge copy is disabled for this deployment (403).");

  const TestersWithdrawnPublic = z
    .object({
      code: z
        .literal("testers/withdrawn")
        .describe(
          "That address withdrew from this cohort itself, and a withdrawal is the tester's own decision rather than a roster state the developer may reverse. Re-inviting them would restart the chase against somebody who asked to be left alone, so it is refused. Removing a tester is the developer's own act and stays reversible; this is not.",
        ),
      status: z.literal(409).describe("Conflict — the tester's own decision forbids this, not the request."),
      ...publicFields,
    })
    .describe("An invitation to an address that withdrew from this cohort (409).");

  const TestersCohortClosedPublic = z
    .object({
      code: z
        .literal("testers/cohort_closed")
        .describe(
          "The cohort is closed. A closed cohort keeps its history and stays readable, but stops accruing snapshots and stops sending — so inviting onto it, chasing it, or running a pass over it are all refused rather than quietly honored.",
        ),
      status: z.literal(409).describe("Conflict — the cohort's state forbids this, not the request."),
      ...publicFields,
    })
    .describe("An operation that would write to or send from a closed cohort (409).");

  const TestersNotConfiguredPublic = z
    .object({
      code: z
        .literal("testers/not_configured")
        .describe(
          "The capability is composed but cannot complete this operation: no `baseUrl` to build an opt-in link from, or a required binding is absent. An adopter-fixable wiring gap rather than a bug, so it names the missing piece in its action line.",
        ),
      status: z.literal(500).describe("Internal Server Error — the deployment is incomplete."),
      ...publicFields,
    })
    .describe("The testers capability is composed but incompletely configured (500).");

  /**
   * The public projection of every error **the kit itself defines**: the wire shape clients receive.
   * No `detail`. Parsing strips any stray `detail` (Zod drops unknown keys), so this schema is itself
   * a guard against internal context leaking outward. `PublicErrorPayload` below widens it by the
   * adopter seam; this one stays closed, because the code set is what makes it discriminated.
   */
  const KitPublicErrorPayload = z
    .discriminatedUnion("code", [
      InvalidInputPublic,
      InputRequiredPublic,
      PreconditionFailedPublic,
      PersonRequiredPublic,
      InvalidTokenPublic,
      ForbiddenPublic,
      AuthProviderUnavailablePublic,
      AuthSessionNotFreshPublic,
      AuthRecentSignInRequiredPublic,
      AuthAccountSuspendedPublic,
      AuthAccountDeletedPublic,
      AuthHandoffInvalidPublic,
      AuthAttestationMissingPublic,
      AuthAttestationFailedPublic,
      AuthAttestationConfigPublic,
      AuthGuestRequiredPublic,
      AuthGuestMergeFailedPublic,
      AuthHandleLengthPublic,
      AuthHandleCharsetPublic,
      AuthHandleTakenPublic,
      AuthHandleRejectedPublic,
      AuthHandleInReviewPublic,
      AuthHandleCooldownPublic,
      AuthHandleNotSetPublic,
      AuthHandleChangedPublic,
      AuthHandleNoneFreePublic,
      NotFoundPublic,
      ConflictPublic,
      PayloadTooLargePublic,
      RateLimitPublic,
      InternalPublic,
      UpstreamFailedPublic,
      UpstreamTimeoutPublic,
      InvalidWorkflowParamsPublic,
      MissingWorkflowBindingPublic,
      UnknownWorkflowPublic,
      WorkflowFailedPublic,
      WebhookUnverifiedPublic,
      PresenceTicketInvalidPublic,
      PresenceRoomFullPublic,
      CloudflareNotConfiguredPublic,
      CloudflareRequestFailedPublic,
      CloudflareInvalidResponsePublic,
      SecretNotFoundPublic,
      SecretAlreadyExistsPublic,
      SecretInvalidValuePublic,
      SecretCryptoFailedPublic,
      SecretRotationUnrecordedPublic,
      SecretRotationUnsupportedPublic,
      EmailTemplateNotFoundPublic,
      EmailInvalidPayloadPublic,
      EmailInvalidTokenPublic,
      EmailSuppressedPublic,
      EmailRateLimitedPublic,
      EmailSendFailedPublic,
      TurnstileMissingTokenPublic,
      TurnstileFailedPublic,
      TurnstileConfigPublic,
      TurnstileAnalyticsWindowPublic,
      TurnstileAnalyticsUnavailablePublic,
      TurnstileAnalyticsForbiddenPublic,
      AuditInvalidEventPublic,
      AuditWriteFailedPublic,
      MediaNotFoundPublic,
      MediaForbiddenPublic,
      MediaUnsupportedPublic,
      MediaStorageFailedPublic,
      MediaEnrichmentFailedPublic,
      MediaAnalyticsWindowPublic,
      MediaAnalyticsUnavailablePublic,
      MediaAnalyticsForbiddenPublic,
      LeaderboardBoardNotFoundPublic,
      LeaderboardEntryNotFoundPublic,
      LeaderboardScoreRejectedPublic,
      LeaderboardSubmitForbiddenPublic,
      LeaderboardBoardImmutablePublic,
      LeaderboardInvalidSchedulePublic,
      MultiplayerGameNotFoundPublic,
      MultiplayerSessionNotFoundPublic,
      MultiplayerNotAMemberPublic,
      MultiplayerSessionFullPublic,
      MultiplayerInvalidTransitionPublic,
      MultiplayerInvalidMovePublic,
      LedgerCurrencyNotFoundPublic,
      LedgerAccountNotFoundPublic,
      LedgerHoldNotFoundPublic,
      LedgerInsufficientFundsPublic,
      LedgerHoldNotOpenPublic,
      LedgerInvalidAmountPublic,
      LedgerEntryNotFoundPublic,
      LedgerEntryNotReversiblePublic,
      LedgerRefConflictPublic,
      RatingUnknownAlgorithmPublic,
      RatingUnsupportedPlayerCountPublic,
      RatingInvalidParamsPublic,
      RatingGameNotFoundPublic,
      RatingPoolNotFoundPublic,
      RatingRecordForbiddenPublic,
      ConsentUnknownPurposePublic,
      ConsentStaleNoticePublic,
      ConsentMethodBelowMinimumPublic,
      ConsentWithdrawalBelowGrantPublic,
      ConsentEvidenceMissingPublic,
      ConsentExpiryPassedPublic,
      ConsentDocumentNotFoundPublic,
      ConsentEvidenceStoreMissingPublic,
      MatchmakingRoomNotFoundPublic,
      MatchmakingRoomFullPublic,
      MatchmakingInvalidCodePublic,
      MatchmakingInviteNotFoundPublic,
      MatchmakingInviteForbiddenPublic,
      MatchmakingUserNotFoundPublic,
      MatchmakingAlreadyFriendsPublic,
      MatchmakingFriendRequestNotFoundPublic,
      MatchmakingNotQueuedPublic,
      StorageNotFoundPublic,
      StorageForbiddenPublic,
      StorageQuotaExceededPublic,
      StorageUploadIncompletePublic,
      StorageMultipartFailedPublic,
      StorageShareExpiredPublic,
      StorageShareRevokedPublic,
      VectorMetadataIndexDriftPublic,
      VectorDimensionMismatchPublic,
      VectorTopKExceededPublic,
      VectorFilterTooLargePublic,
      VectorMetadataTooLargePublic,
      VectorIndexNotFoundPublic,
      VectorUnfilterableFieldPublic,
      PaymentsInvalidReceiptPublic,
      PaymentsVerificationFailedPublic,
      PaymentsWebhookUnverifiedPublic,
      PaymentsRailNotConfiguredPublic,
      PaymentsReconcileNotProvisionedPublic,
      PaymentsProductNotFoundPublic,
      PaymentsEnvironmentMismatchPublic,
      PaymentsReceiptAlreadyOwnedPublic,
      PaymentsProviderUnavailablePublic,
      PaymentsEntitlementRequiredPublic,
      PaymentsClawbackFailedPublic,
      PaymentsDiscountInvalidPublic,
      PaymentsEntitlementNotInCatalogPublic,
      PaymentsSubjectUnresolvedPublic,
      PaymentsSubscriptionChangeRefusedPublic,
      PaymentsOverrideStalePublic,
      PaymentsQuotaExceededPublic,
      ControlPlaneNotConnectedPublic,
      ControlPlaneInvalidCredentialPublic,
      ControlPlaneInsufficientScopePublic,
      ControlPlaneKeyNotFoundPublic,
      ControlPlaneKeyConflictPublic,
      OrganizationNotFoundPublic,
      OrganizationForbiddenPublic,
      OrganizationInvalidRoleCatalogPublic,
      OrganizationInvitationInvalidPublic,
      OrganizationLastAdministratorPublic,
      OrganizationSlugTakenPublic,
      OrganizationNominationInvalidPublic,
      OrganizationLastOwnerPublic,
      OrganizationAlreadyMemberPublic,
      OrganizationSeatLimitReachedPublic,
      OrganizationSuspendedPublic,
      OrganizationIdempotencyKeyReusedPublic,
      ArtifactsNotFoundPublic,
      ArtifactsForbiddenPublic,
      ArtifactsInvalidNamePublic,
      ArtifactsNameTakenPublic,
      ArtifactsInvalidConfigPublic,
      LakehouseInvalidRowPublic,
      LakehouseQueryRefusedPublic,
      LakehouseNotSyncedPublic,
      LakehouseInvalidConfigPublic,
      LakehouseQueryNotFoundPublic,
      LakehouseQueryNameTakenPublic,
      LakehouseUndeclaredPowerPublic,
      LakehouseInvalidQueryPublic,
      LakehouseInvalidArgumentsPublic,
      LakehouseOverCapPublic,
      LakehouseScheduleNotFoundPublic,
      LakehouseInvalidSchedulePublic,
      SupportNotFoundPublic,
      SupportInvalidCategoryPublic,
      SupportUnparseableMessagePublic,
      SupportRejectedPublic,
      SupportClassificationFailedPublic,
      SupportReplyFailedPublic,
      TestersCohortNotFoundPublic,
      TestersMemberNotFoundPublic,
      TestersInvalidTokenPublic,
      TestersRosterFullPublic,
      TestersAlreadyOnRosterPublic,
      TestersNudgeCooldownPublic,
      TestersCopyNotAllowedPublic,
      TestersCohortClosedPublic,
      TestersWithdrawnPublic,
      TestersNotConfiguredPublic,
    ])
    .describe("The public shape of every error the kit defines — the closed set, safe for the wire.");

  // The full members: each public member plus the operator-only `action` and `detail`. Built as explicit consts
  // (not mapped) so the `code`-literal discriminated-union types survive for `Extract` narrowing.
  const InvalidInput = InvalidInputPublic.extend(internalFields).describe(InvalidInputPublic.description ?? "");
  const InputRequired = InputRequiredPublic.extend(internalFields).describe(InputRequiredPublic.description ?? "");
  const PreconditionFailed = PreconditionFailedPublic.extend(internalFields).describe(
    PreconditionFailedPublic.description ?? "",
  );
  const PersonRequired = PersonRequiredPublic.extend(internalFields).describe(PersonRequiredPublic.description ?? "");
  const InvalidToken = InvalidTokenPublic.extend(internalFields).describe(InvalidTokenPublic.description ?? "");
  const Forbidden = ForbiddenPublic.extend(internalFields).describe(ForbiddenPublic.description ?? "");
  const AuthProviderUnavailable = AuthProviderUnavailablePublic.extend(internalFields).describe(
    AuthProviderUnavailablePublic.description ?? "",
  );
  const AuthSessionNotFresh = AuthSessionNotFreshPublic.extend(internalFields).describe(
    AuthSessionNotFreshPublic.description ?? "",
  );
  const AuthRecentSignInRequired = AuthRecentSignInRequiredPublic.extend(internalFields).describe(
    AuthRecentSignInRequiredPublic.description ?? "",
  );
  const AuthAccountSuspended = AuthAccountSuspendedPublic.extend(internalFields).describe(
    AuthAccountSuspendedPublic.description ?? "",
  );
  const AuthAccountDeleted = AuthAccountDeletedPublic.extend(internalFields).describe(
    AuthAccountDeletedPublic.description ?? "",
  );
  const AuthHandoffInvalid = AuthHandoffInvalidPublic.extend(internalFields).describe(
    AuthHandoffInvalidPublic.description ?? "",
  );
  const AuthAttestationMissing = AuthAttestationMissingPublic.extend(internalFields).describe(
    AuthAttestationMissingPublic.description ?? "",
  );
  const AuthAttestationFailed = AuthAttestationFailedPublic.extend(internalFields).describe(
    AuthAttestationFailedPublic.description ?? "",
  );
  const AuthAttestationConfig = AuthAttestationConfigPublic.extend(internalFields).describe(
    AuthAttestationConfigPublic.description ?? "",
  );
  const AuthGuestRequired = AuthGuestRequiredPublic.extend(internalFields).describe(
    AuthGuestRequiredPublic.description ?? "",
  );
  const AuthGuestMergeFailed = AuthGuestMergeFailedPublic.extend(internalFields).describe(
    AuthGuestMergeFailedPublic.description ?? "",
  );
  const AuthHandleLength = AuthHandleLengthPublic.extend(internalFields).describe(
    AuthHandleLengthPublic.description ?? "",
  );
  const AuthHandleCharset = AuthHandleCharsetPublic.extend(internalFields).describe(
    AuthHandleCharsetPublic.description ?? "",
  );
  const AuthHandleTaken = AuthHandleTakenPublic.extend(internalFields).describe(
    AuthHandleTakenPublic.description ?? "",
  );
  const AuthHandleRejected = AuthHandleRejectedPublic.extend(internalFields).describe(
    AuthHandleRejectedPublic.description ?? "",
  );
  const AuthHandleInReview = AuthHandleInReviewPublic.extend(internalFields).describe(
    AuthHandleInReviewPublic.description ?? "",
  );
  const AuthHandleCooldown = AuthHandleCooldownPublic.extend(internalFields).describe(
    AuthHandleCooldownPublic.description ?? "",
  );
  const AuthHandleNotSet = AuthHandleNotSetPublic.extend(internalFields).describe(
    AuthHandleNotSetPublic.description ?? "",
  );
  const AuthHandleChanged = AuthHandleChangedPublic.extend(internalFields).describe(
    AuthHandleChangedPublic.description ?? "",
  );
  const AuthHandleNoneFree = AuthHandleNoneFreePublic.extend(internalFields).describe(
    AuthHandleNoneFreePublic.description ?? "",
  );
  const NotFound = NotFoundPublic.extend(internalFields).describe(NotFoundPublic.description ?? "");
  const Conflict = ConflictPublic.extend(internalFields).describe(ConflictPublic.description ?? "");
  const PayloadTooLarge = PayloadTooLargePublic.extend(internalFields).describe(
    PayloadTooLargePublic.description ?? "",
  );
  const RateLimit = RateLimitPublic.extend(internalFields).describe(RateLimitPublic.description ?? "");
  const Internal = InternalPublic.extend(internalFields).describe(InternalPublic.description ?? "");
  const UpstreamFailed = UpstreamFailedPublic.extend(internalFields).describe(UpstreamFailedPublic.description ?? "");
  const UpstreamTimeout = UpstreamTimeoutPublic.extend(internalFields).describe(
    UpstreamTimeoutPublic.description ?? "",
  );
  const InvalidWorkflowParams = InvalidWorkflowParamsPublic.extend(internalFields).describe(
    InvalidWorkflowParamsPublic.description ?? "",
  );
  const MissingWorkflowBinding = MissingWorkflowBindingPublic.extend(internalFields).describe(
    MissingWorkflowBindingPublic.description ?? "",
  );
  const UnknownWorkflow = UnknownWorkflowPublic.extend(internalFields).describe(
    UnknownWorkflowPublic.description ?? "",
  );
  const WorkflowFailed = WorkflowFailedPublic.extend(internalFields).describe(WorkflowFailedPublic.description ?? "");
  const WebhookUnverified = WebhookUnverifiedPublic.extend(internalFields).describe(
    WebhookUnverifiedPublic.description ?? "",
  );
  const PresenceTicketInvalid = PresenceTicketInvalidPublic.extend(internalFields).describe(
    PresenceTicketInvalidPublic.description ?? "",
  );
  const PresenceRoomFull = PresenceRoomFullPublic.extend(internalFields).describe(
    PresenceRoomFullPublic.description ?? "",
  );
  const CloudflareNotConfigured = CloudflareNotConfiguredPublic.extend(internalFields).describe(
    CloudflareNotConfiguredPublic.description ?? "",
  );
  const CloudflareRequestFailed = CloudflareRequestFailedPublic.extend(internalFields).describe(
    CloudflareRequestFailedPublic.description ?? "",
  );
  const CloudflareInvalidResponse = CloudflareInvalidResponsePublic.extend(internalFields).describe(
    CloudflareInvalidResponsePublic.description ?? "",
  );
  const SecretNotFound = SecretNotFoundPublic.extend(internalFields).describe(SecretNotFoundPublic.description ?? "");
  const SecretAlreadyExists = SecretAlreadyExistsPublic.extend(internalFields).describe(
    SecretAlreadyExistsPublic.description ?? "",
  );
  const SecretInvalidValue = SecretInvalidValuePublic.extend(internalFields).describe(
    SecretInvalidValuePublic.description ?? "",
  );
  const SecretCryptoFailed = SecretCryptoFailedPublic.extend(internalFields).describe(
    SecretCryptoFailedPublic.description ?? "",
  );
  const SecretRotationUnrecorded = SecretRotationUnrecordedPublic.extend(internalFields).describe(
    SecretRotationUnrecordedPublic.description ?? "",
  );
  const SecretRotationUnsupported = SecretRotationUnsupportedPublic.extend(internalFields).describe(
    SecretRotationUnsupportedPublic.description ?? "",
  );
  const EmailTemplateNotFound = EmailTemplateNotFoundPublic.extend(internalFields).describe(
    EmailTemplateNotFoundPublic.description ?? "",
  );
  const EmailInvalidPayload = EmailInvalidPayloadPublic.extend(internalFields).describe(
    EmailInvalidPayloadPublic.description ?? "",
  );
  const EmailInvalidToken = EmailInvalidTokenPublic.extend(internalFields).describe(
    EmailInvalidTokenPublic.description ?? "",
  );
  const EmailSuppressed = EmailSuppressedPublic.extend(internalFields).describe(
    EmailSuppressedPublic.description ?? "",
  );
  const EmailRateLimited = EmailRateLimitedPublic.extend(internalFields).describe(
    EmailRateLimitedPublic.description ?? "",
  );
  const EmailSendFailed = EmailSendFailedPublic.extend(internalFields).describe(
    EmailSendFailedPublic.description ?? "",
  );
  const TurnstileMissingToken = TurnstileMissingTokenPublic.extend(internalFields).describe(
    TurnstileMissingTokenPublic.description ?? "",
  );
  const TurnstileFailed = TurnstileFailedPublic.extend(internalFields).describe(
    TurnstileFailedPublic.description ?? "",
  );
  const TurnstileConfig = TurnstileConfigPublic.extend(internalFields).describe(
    TurnstileConfigPublic.description ?? "",
  );
  const TurnstileAnalyticsWindow = TurnstileAnalyticsWindowPublic.extend(internalFields).describe(
    TurnstileAnalyticsWindowPublic.description ?? "",
  );
  const TurnstileAnalyticsUnavailable = TurnstileAnalyticsUnavailablePublic.extend(internalFields).describe(
    TurnstileAnalyticsUnavailablePublic.description ?? "",
  );
  const TurnstileAnalyticsForbidden = TurnstileAnalyticsForbiddenPublic.extend(internalFields).describe(
    TurnstileAnalyticsForbiddenPublic.description ?? "",
  );
  const AuditInvalidEvent = AuditInvalidEventPublic.extend(internalFields).describe(
    AuditInvalidEventPublic.description ?? "",
  );
  const AuditWriteFailed = AuditWriteFailedPublic.extend(internalFields).describe(
    AuditWriteFailedPublic.description ?? "",
  );
  const MediaNotFound = MediaNotFoundPublic.extend(internalFields).describe(MediaNotFoundPublic.description ?? "");
  const MediaForbidden = MediaForbiddenPublic.extend(internalFields).describe(MediaForbiddenPublic.description ?? "");
  const MediaUnsupported = MediaUnsupportedPublic.extend(internalFields).describe(
    MediaUnsupportedPublic.description ?? "",
  );
  const MediaStorageFailed = MediaStorageFailedPublic.extend(internalFields).describe(
    MediaStorageFailedPublic.description ?? "",
  );
  const MediaEnrichmentFailed = MediaEnrichmentFailedPublic.extend(internalFields).describe(
    MediaEnrichmentFailedPublic.description ?? "",
  );
  const MediaAnalyticsWindow = MediaAnalyticsWindowPublic.extend(internalFields).describe(
    MediaAnalyticsWindowPublic.description ?? "",
  );
  const MediaAnalyticsUnavailable = MediaAnalyticsUnavailablePublic.extend(internalFields).describe(
    MediaAnalyticsUnavailablePublic.description ?? "",
  );
  const MediaAnalyticsForbidden = MediaAnalyticsForbiddenPublic.extend(internalFields).describe(
    MediaAnalyticsForbiddenPublic.description ?? "",
  );
  const LeaderboardBoardNotFound = LeaderboardBoardNotFoundPublic.extend(internalFields).describe(
    LeaderboardBoardNotFoundPublic.description ?? "",
  );
  const LeaderboardEntryNotFound = LeaderboardEntryNotFoundPublic.extend(internalFields).describe(
    LeaderboardEntryNotFoundPublic.description ?? "",
  );
  const LeaderboardScoreRejected = LeaderboardScoreRejectedPublic.extend(internalFields).describe(
    LeaderboardScoreRejectedPublic.description ?? "",
  );
  const LeaderboardSubmitForbidden = LeaderboardSubmitForbiddenPublic.extend(internalFields).describe(
    LeaderboardSubmitForbiddenPublic.description ?? "",
  );
  const LeaderboardBoardImmutable = LeaderboardBoardImmutablePublic.extend(internalFields).describe(
    LeaderboardBoardImmutablePublic.description ?? "",
  );
  const LeaderboardInvalidSchedule = LeaderboardInvalidSchedulePublic.extend(internalFields).describe(
    LeaderboardInvalidSchedulePublic.description ?? "",
  );
  const MultiplayerGameNotFound = MultiplayerGameNotFoundPublic.extend(internalFields).describe(
    MultiplayerGameNotFoundPublic.description ?? "",
  );
  const MultiplayerSessionNotFound = MultiplayerSessionNotFoundPublic.extend(internalFields).describe(
    MultiplayerSessionNotFoundPublic.description ?? "",
  );
  const MultiplayerNotAMember = MultiplayerNotAMemberPublic.extend(internalFields).describe(
    MultiplayerNotAMemberPublic.description ?? "",
  );
  const MultiplayerSessionFull = MultiplayerSessionFullPublic.extend(internalFields).describe(
    MultiplayerSessionFullPublic.description ?? "",
  );
  const MultiplayerInvalidTransition = MultiplayerInvalidTransitionPublic.extend(internalFields).describe(
    MultiplayerInvalidTransitionPublic.description ?? "",
  );
  const MultiplayerInvalidMove = MultiplayerInvalidMovePublic.extend(internalFields).describe(
    MultiplayerInvalidMovePublic.description ?? "",
  );
  const LedgerCurrencyNotFound = LedgerCurrencyNotFoundPublic.extend(internalFields).describe(
    LedgerCurrencyNotFoundPublic.description ?? "",
  );
  const LedgerAccountNotFound = LedgerAccountNotFoundPublic.extend(internalFields).describe(
    LedgerAccountNotFoundPublic.description ?? "",
  );
  const LedgerHoldNotFound = LedgerHoldNotFoundPublic.extend(internalFields).describe(
    LedgerHoldNotFoundPublic.description ?? "",
  );
  const LedgerInsufficientFunds = LedgerInsufficientFundsPublic.extend(internalFields).describe(
    LedgerInsufficientFundsPublic.description ?? "",
  );
  const LedgerHoldNotOpen = LedgerHoldNotOpenPublic.extend(internalFields).describe(
    LedgerHoldNotOpenPublic.description ?? "",
  );
  const LedgerInvalidAmount = LedgerInvalidAmountPublic.extend(internalFields).describe(
    LedgerInvalidAmountPublic.description ?? "",
  );
  const LedgerEntryNotFound = LedgerEntryNotFoundPublic.extend(internalFields).describe(
    LedgerEntryNotFoundPublic.description ?? "",
  );
  const LedgerEntryNotReversible = LedgerEntryNotReversiblePublic.extend(internalFields).describe(
    LedgerEntryNotReversiblePublic.description ?? "",
  );
  const LedgerRefConflict = LedgerRefConflictPublic.extend(internalFields).describe(
    LedgerRefConflictPublic.description ?? "",
  );
  const RatingUnknownAlgorithm = RatingUnknownAlgorithmPublic.extend(internalFields).describe(
    RatingUnknownAlgorithmPublic.description ?? "",
  );
  const RatingUnsupportedPlayerCount = RatingUnsupportedPlayerCountPublic.extend(internalFields).describe(
    RatingUnsupportedPlayerCountPublic.description ?? "",
  );
  const RatingInvalidParams = RatingInvalidParamsPublic.extend(internalFields).describe(
    RatingInvalidParamsPublic.description ?? "",
  );
  const RatingGameNotFound = RatingGameNotFoundPublic.extend(internalFields).describe(
    RatingGameNotFoundPublic.description ?? "",
  );
  const RatingPoolNotFound = RatingPoolNotFoundPublic.extend(internalFields).describe(
    RatingPoolNotFoundPublic.description ?? "",
  );
  const RatingRecordForbidden = RatingRecordForbiddenPublic.extend(internalFields).describe(
    RatingRecordForbiddenPublic.description ?? "",
  );
  const ConsentUnknownPurpose = ConsentUnknownPurposePublic.extend(internalFields).describe(
    ConsentUnknownPurposePublic.description ?? "",
  );
  const ConsentStaleNotice = ConsentStaleNoticePublic.extend(internalFields).describe(
    ConsentStaleNoticePublic.description ?? "",
  );
  const ConsentMethodBelowMinimum = ConsentMethodBelowMinimumPublic.extend(internalFields).describe(
    ConsentMethodBelowMinimumPublic.description ?? "",
  );
  const ConsentWithdrawalBelowGrant = ConsentWithdrawalBelowGrantPublic.extend(internalFields).describe(
    ConsentWithdrawalBelowGrantPublic.description ?? "",
  );
  const ConsentEvidenceMissing = ConsentEvidenceMissingPublic.extend(internalFields).describe(
    ConsentEvidenceMissingPublic.description ?? "",
  );
  const ConsentExpiryPassed = ConsentExpiryPassedPublic.extend(internalFields).describe(
    ConsentExpiryPassedPublic.description ?? "",
  );
  const ConsentDocumentNotFound = ConsentDocumentNotFoundPublic.extend(internalFields).describe(
    ConsentDocumentNotFoundPublic.description ?? "",
  );
  const ConsentEvidenceStoreMissing = ConsentEvidenceStoreMissingPublic.extend(internalFields).describe(
    ConsentEvidenceStoreMissingPublic.description ?? "",
  );
  const MatchmakingRoomNotFound = MatchmakingRoomNotFoundPublic.extend(internalFields).describe(
    MatchmakingRoomNotFoundPublic.description ?? "",
  );
  const MatchmakingRoomFull = MatchmakingRoomFullPublic.extend(internalFields).describe(
    MatchmakingRoomFullPublic.description ?? "",
  );
  const MatchmakingInvalidCode = MatchmakingInvalidCodePublic.extend(internalFields).describe(
    MatchmakingInvalidCodePublic.description ?? "",
  );
  const MatchmakingInviteNotFound = MatchmakingInviteNotFoundPublic.extend(internalFields).describe(
    MatchmakingInviteNotFoundPublic.description ?? "",
  );
  const MatchmakingInviteForbidden = MatchmakingInviteForbiddenPublic.extend(internalFields).describe(
    MatchmakingInviteForbiddenPublic.description ?? "",
  );
  const MatchmakingUserNotFound = MatchmakingUserNotFoundPublic.extend(internalFields).describe(
    MatchmakingUserNotFoundPublic.description ?? "",
  );
  const MatchmakingAlreadyFriends = MatchmakingAlreadyFriendsPublic.extend(internalFields).describe(
    MatchmakingAlreadyFriendsPublic.description ?? "",
  );
  const MatchmakingFriendRequestNotFound = MatchmakingFriendRequestNotFoundPublic.extend(internalFields).describe(
    MatchmakingFriendRequestNotFoundPublic.description ?? "",
  );
  const MatchmakingNotQueued = MatchmakingNotQueuedPublic.extend(internalFields).describe(
    MatchmakingNotQueuedPublic.description ?? "",
  );
  const StorageNotFound = StorageNotFoundPublic.extend(internalFields).describe(
    StorageNotFoundPublic.description ?? "",
  );
  const StorageForbidden = StorageForbiddenPublic.extend(internalFields).describe(
    StorageForbiddenPublic.description ?? "",
  );
  const StorageQuotaExceeded = StorageQuotaExceededPublic.extend(internalFields).describe(
    StorageQuotaExceededPublic.description ?? "",
  );
  const StorageUploadIncomplete = StorageUploadIncompletePublic.extend(internalFields).describe(
    StorageUploadIncompletePublic.description ?? "",
  );
  const StorageMultipartFailed = StorageMultipartFailedPublic.extend(internalFields).describe(
    StorageMultipartFailedPublic.description ?? "",
  );
  const StorageShareExpired = StorageShareExpiredPublic.extend(internalFields).describe(
    StorageShareExpiredPublic.description ?? "",
  );
  const StorageShareRevoked = StorageShareRevokedPublic.extend(internalFields).describe(
    StorageShareRevokedPublic.description ?? "",
  );
  const VectorMetadataIndexDrift = VectorMetadataIndexDriftPublic.extend(internalFields).describe(
    VectorMetadataIndexDriftPublic.description ?? "",
  );
  const VectorDimensionMismatch = VectorDimensionMismatchPublic.extend(internalFields).describe(
    VectorDimensionMismatchPublic.description ?? "",
  );
  const VectorTopKExceeded = VectorTopKExceededPublic.extend(internalFields).describe(
    VectorTopKExceededPublic.description ?? "",
  );
  const VectorFilterTooLarge = VectorFilterTooLargePublic.extend(internalFields).describe(
    VectorFilterTooLargePublic.description ?? "",
  );
  const VectorMetadataTooLarge = VectorMetadataTooLargePublic.extend(internalFields).describe(
    VectorMetadataTooLargePublic.description ?? "",
  );
  const VectorIndexNotFound = VectorIndexNotFoundPublic.extend(internalFields).describe(
    VectorIndexNotFoundPublic.description ?? "",
  );
  const VectorUnfilterableField = VectorUnfilterableFieldPublic.extend(internalFields).describe(
    VectorUnfilterableFieldPublic.description ?? "",
  );
  const PaymentsInvalidReceipt = PaymentsInvalidReceiptPublic.extend(internalFields).describe(
    PaymentsInvalidReceiptPublic.description ?? "",
  );
  const PaymentsVerificationFailed = PaymentsVerificationFailedPublic.extend(internalFields).describe(
    PaymentsVerificationFailedPublic.description ?? "",
  );
  const PaymentsWebhookUnverified = PaymentsWebhookUnverifiedPublic.extend(internalFields).describe(
    PaymentsWebhookUnverifiedPublic.description ?? "",
  );
  const PaymentsRailNotConfigured = PaymentsRailNotConfiguredPublic.extend(internalFields).describe(
    PaymentsRailNotConfiguredPublic.description ?? "",
  );
  const PaymentsReconcileNotProvisioned = PaymentsReconcileNotProvisionedPublic.extend(internalFields).describe(
    PaymentsReconcileNotProvisionedPublic.description ?? "",
  );
  const PaymentsProductNotFound = PaymentsProductNotFoundPublic.extend(internalFields).describe(
    PaymentsProductNotFoundPublic.description ?? "",
  );
  const PaymentsEnvironmentMismatch = PaymentsEnvironmentMismatchPublic.extend(internalFields).describe(
    PaymentsEnvironmentMismatchPublic.description ?? "",
  );
  const PaymentsReceiptAlreadyOwned = PaymentsReceiptAlreadyOwnedPublic.extend(internalFields).describe(
    PaymentsReceiptAlreadyOwnedPublic.description ?? "",
  );
  const PaymentsProviderUnavailable = PaymentsProviderUnavailablePublic.extend(internalFields).describe(
    PaymentsProviderUnavailablePublic.description ?? "",
  );
  const PaymentsEntitlementRequired = PaymentsEntitlementRequiredPublic.extend(internalFields).describe(
    PaymentsEntitlementRequiredPublic.description ?? "",
  );
  const PaymentsClawbackFailed = PaymentsClawbackFailedPublic.extend(internalFields).describe(
    PaymentsClawbackFailedPublic.description ?? "",
  );
  const PaymentsDiscountInvalid = PaymentsDiscountInvalidPublic.extend(internalFields).describe(
    PaymentsDiscountInvalidPublic.description ?? "",
  );

  const PaymentsEntitlementNotInCatalog = PaymentsEntitlementNotInCatalogPublic.extend(internalFields).describe(
    PaymentsEntitlementNotInCatalogPublic.description ?? "",
  );
  const PaymentsSubjectUnresolved = PaymentsSubjectUnresolvedPublic.extend(internalFields).describe(
    PaymentsSubjectUnresolvedPublic.description ?? "",
  );
  const PaymentsSubscriptionChangeRefused = PaymentsSubscriptionChangeRefusedPublic.extend(internalFields).describe(
    PaymentsSubscriptionChangeRefusedPublic.description ?? "",
  );
  const PaymentsOverrideStale = PaymentsOverrideStalePublic.extend(internalFields).describe(
    PaymentsOverrideStalePublic.description ?? "",
  );
  const PaymentsQuotaExceeded = PaymentsQuotaExceededPublic.extend(internalFields).describe(
    PaymentsQuotaExceededPublic.description ?? "",
  );
  const ControlPlaneNotConnected = ControlPlaneNotConnectedPublic.extend(internalFields).describe(
    ControlPlaneNotConnectedPublic.description ?? "",
  );
  const ControlPlaneInvalidCredential = ControlPlaneInvalidCredentialPublic.extend(internalFields).describe(
    ControlPlaneInvalidCredentialPublic.description ?? "",
  );
  const ControlPlaneInsufficientScope = ControlPlaneInsufficientScopePublic.extend(internalFields).describe(
    ControlPlaneInsufficientScopePublic.description ?? "",
  );
  const ControlPlaneKeyNotFound = ControlPlaneKeyNotFoundPublic.extend(internalFields).describe(
    ControlPlaneKeyNotFoundPublic.description ?? "",
  );
  const ControlPlaneKeyConflict = ControlPlaneKeyConflictPublic.extend(internalFields).describe(
    ControlPlaneKeyConflictPublic.description ?? "",
  );
  const TestersCohortNotFound = TestersCohortNotFoundPublic.extend(internalFields).describe(
    TestersCohortNotFoundPublic.description ?? "",
  );
  const TestersMemberNotFound = TestersMemberNotFoundPublic.extend(internalFields).describe(
    TestersMemberNotFoundPublic.description ?? "",
  );
  const TestersInvalidToken = TestersInvalidTokenPublic.extend(internalFields).describe(
    TestersInvalidTokenPublic.description ?? "",
  );
  const TestersRosterFull = TestersRosterFullPublic.extend(internalFields).describe(
    TestersRosterFullPublic.description ?? "",
  );
  const TestersWithdrawn = TestersWithdrawnPublic.extend(internalFields).describe(
    TestersWithdrawnPublic.description ?? "",
  );

  const TestersCohortClosed = TestersCohortClosedPublic.extend(internalFields).describe(
    TestersCohortClosedPublic.description ?? "",
  );

  const TestersAlreadyOnRoster = TestersAlreadyOnRosterPublic.extend(internalFields).describe(
    TestersAlreadyOnRosterPublic.description ?? "",
  );
  const TestersNudgeCooldown = TestersNudgeCooldownPublic.extend(internalFields).describe(
    TestersNudgeCooldownPublic.description ?? "",
  );
  const TestersCopyNotAllowed = TestersCopyNotAllowedPublic.extend(internalFields).describe(
    TestersCopyNotAllowedPublic.description ?? "",
  );
  const TestersNotConfigured = TestersNotConfiguredPublic.extend(internalFields).describe(
    TestersNotConfiguredPublic.description ?? "",
  );

  const OrganizationNotFound = OrganizationNotFoundPublic.extend(internalFields).describe(
    OrganizationNotFoundPublic.description ?? "",
  );
  const OrganizationForbidden = OrganizationForbiddenPublic.extend(internalFields).describe(
    OrganizationForbiddenPublic.description ?? "",
  );
  const OrganizationInvalidRoleCatalog = OrganizationInvalidRoleCatalogPublic.extend(internalFields).describe(
    OrganizationInvalidRoleCatalogPublic.description ?? "",
  );
  const OrganizationInvitationInvalid = OrganizationInvitationInvalidPublic.extend(internalFields).describe(
    OrganizationInvitationInvalidPublic.description ?? "",
  );
  const OrganizationLastAdministrator = OrganizationLastAdministratorPublic.extend(internalFields).describe(
    OrganizationLastAdministratorPublic.description ?? "",
  );
  const OrganizationSlugTaken = OrganizationSlugTakenPublic.extend(internalFields).describe(
    OrganizationSlugTakenPublic.description ?? "",
  );
  const OrganizationNominationInvalid = OrganizationNominationInvalidPublic.extend(internalFields).describe(
    OrganizationNominationInvalidPublic.description ?? "",
  );
  const OrganizationLastOwner = OrganizationLastOwnerPublic.extend(internalFields).describe(
    OrganizationLastOwnerPublic.description ?? "",
  );
  const OrganizationAlreadyMember = OrganizationAlreadyMemberPublic.extend(internalFields).describe(
    OrganizationAlreadyMemberPublic.description ?? "",
  );
  const OrganizationSeatLimitReached = OrganizationSeatLimitReachedPublic.extend(internalFields).describe(
    OrganizationSeatLimitReachedPublic.description ?? "",
  );
  const OrganizationSuspended = OrganizationSuspendedPublic.extend(internalFields).describe(
    OrganizationSuspendedPublic.description ?? "",
  );
  const OrganizationIdempotencyKeyReused = OrganizationIdempotencyKeyReusedPublic.extend(internalFields).describe(
    OrganizationIdempotencyKeyReusedPublic.description ?? "",
  );

  const ArtifactsNotFound = ArtifactsNotFoundPublic.extend(internalFields).describe(
    ArtifactsNotFoundPublic.description ?? "",
  );
  const ArtifactsForbidden = ArtifactsForbiddenPublic.extend(internalFields).describe(
    ArtifactsForbiddenPublic.description ?? "",
  );
  const ArtifactsInvalidName = ArtifactsInvalidNamePublic.extend(internalFields).describe(
    ArtifactsInvalidNamePublic.description ?? "",
  );
  const ArtifactsNameTaken = ArtifactsNameTakenPublic.extend(internalFields).describe(
    ArtifactsNameTakenPublic.description ?? "",
  );
  const ArtifactsInvalidConfig = ArtifactsInvalidConfigPublic.extend(internalFields).describe(
    ArtifactsInvalidConfigPublic.description ?? "",
  );

  const LakehouseInvalidRow = LakehouseInvalidRowPublic.extend(internalFields).describe(
    LakehouseInvalidRowPublic.description ?? "",
  );
  const LakehouseQueryRefused = LakehouseQueryRefusedPublic.extend(internalFields).describe(
    LakehouseQueryRefusedPublic.description ?? "",
  );
  const LakehouseNotSynced = LakehouseNotSyncedPublic.extend(internalFields).describe(
    LakehouseNotSyncedPublic.description ?? "",
  );
  const LakehouseInvalidConfig = LakehouseInvalidConfigPublic.extend(internalFields).describe(
    LakehouseInvalidConfigPublic.description ?? "",
  );
  const LakehouseQueryNotFound = LakehouseQueryNotFoundPublic.extend(internalFields).describe(
    LakehouseQueryNotFoundPublic.description ?? "",
  );
  const LakehouseQueryNameTaken = LakehouseQueryNameTakenPublic.extend(internalFields).describe(
    LakehouseQueryNameTakenPublic.description ?? "",
  );
  const LakehouseUndeclaredPower = LakehouseUndeclaredPowerPublic.extend(internalFields).describe(
    LakehouseUndeclaredPowerPublic.description ?? "",
  );
  const LakehouseInvalidQuery = LakehouseInvalidQueryPublic.extend(internalFields).describe(
    LakehouseInvalidQueryPublic.description ?? "",
  );
  const LakehouseInvalidArguments = LakehouseInvalidArgumentsPublic.extend(internalFields).describe(
    LakehouseInvalidArgumentsPublic.description ?? "",
  );
  const LakehouseOverCap = LakehouseOverCapPublic.extend(internalFields).describe(
    LakehouseOverCapPublic.description ?? "",
  );
  const LakehouseScheduleNotFound = LakehouseScheduleNotFoundPublic.extend(internalFields).describe(
    LakehouseScheduleNotFoundPublic.description ?? "",
  );
  const LakehouseInvalidSchedule = LakehouseInvalidSchedulePublic.extend(internalFields).describe(
    LakehouseInvalidSchedulePublic.description ?? "",
  );

  const SupportNotFound = SupportNotFoundPublic.extend(internalFields).describe(
    SupportNotFoundPublic.description ?? "",
  );
  const SupportInvalidCategory = SupportInvalidCategoryPublic.extend(internalFields).describe(
    SupportInvalidCategoryPublic.description ?? "",
  );
  const SupportUnparseableMessage = SupportUnparseableMessagePublic.extend(internalFields).describe(
    SupportUnparseableMessagePublic.description ?? "",
  );
  const SupportRejected = SupportRejectedPublic.extend(internalFields).describe(
    SupportRejectedPublic.description ?? "",
  );
  const SupportClassificationFailed = SupportClassificationFailedPublic.extend(internalFields).describe(
    SupportClassificationFailedPublic.description ?? "",
  );
  const SupportReplyFailed = SupportReplyFailedPublic.extend(internalFields).describe(
    SupportReplyFailedPublic.description ?? "",
  );

  /**
   * Every error **the kit itself defines**, in full: the public fields plus the operator-only `action` and `detail`.
   * The closed taxonomy, and the only union anything may switch over exhaustively. `ErrorPayload`
   * below is this plus the adopter seam, and that is what a `PithyError` carries.
   */
  const KitErrorPayload = z
    .discriminatedUnion("code", [
      InvalidInput,
      InputRequired,
      PreconditionFailed,
      PersonRequired,
      InvalidToken,
      Forbidden,
      AuthProviderUnavailable,
      AuthSessionNotFresh,
      AuthRecentSignInRequired,
      AuthAccountSuspended,
      AuthAccountDeleted,
      AuthHandoffInvalid,
      AuthAttestationMissing,
      AuthAttestationFailed,
      AuthAttestationConfig,
      AuthGuestRequired,
      AuthGuestMergeFailed,
      AuthHandleLength,
      AuthHandleCharset,
      AuthHandleTaken,
      AuthHandleRejected,
      AuthHandleInReview,
      AuthHandleCooldown,
      AuthHandleNotSet,
      AuthHandleChanged,
      AuthHandleNoneFree,
      NotFound,
      Conflict,
      PayloadTooLarge,
      RateLimit,
      Internal,
      UpstreamFailed,
      UpstreamTimeout,
      InvalidWorkflowParams,
      MissingWorkflowBinding,
      UnknownWorkflow,
      WorkflowFailed,
      WebhookUnverified,
      PresenceTicketInvalid,
      PresenceRoomFull,
      CloudflareNotConfigured,
      CloudflareRequestFailed,
      CloudflareInvalidResponse,
      SecretNotFound,
      SecretAlreadyExists,
      SecretInvalidValue,
      SecretCryptoFailed,
      SecretRotationUnrecorded,
      SecretRotationUnsupported,
      EmailTemplateNotFound,
      EmailInvalidPayload,
      EmailInvalidToken,
      EmailSuppressed,
      EmailRateLimited,
      EmailSendFailed,
      TurnstileMissingToken,
      TurnstileFailed,
      TurnstileConfig,
      TurnstileAnalyticsWindow,
      TurnstileAnalyticsUnavailable,
      TurnstileAnalyticsForbidden,
      AuditInvalidEvent,
      AuditWriteFailed,
      MediaNotFound,
      MediaForbidden,
      MediaUnsupported,
      MediaStorageFailed,
      MediaEnrichmentFailed,
      MediaAnalyticsWindow,
      MediaAnalyticsUnavailable,
      MediaAnalyticsForbidden,
      LeaderboardBoardNotFound,
      LeaderboardEntryNotFound,
      LeaderboardScoreRejected,
      LeaderboardSubmitForbidden,
      LeaderboardBoardImmutable,
      LeaderboardInvalidSchedule,
      MultiplayerGameNotFound,
      MultiplayerSessionNotFound,
      MultiplayerNotAMember,
      MultiplayerSessionFull,
      MultiplayerInvalidTransition,
      MultiplayerInvalidMove,
      LedgerCurrencyNotFound,
      LedgerAccountNotFound,
      LedgerHoldNotFound,
      LedgerInsufficientFunds,
      LedgerHoldNotOpen,
      LedgerInvalidAmount,
      LedgerEntryNotFound,
      LedgerEntryNotReversible,
      LedgerRefConflict,
      RatingUnknownAlgorithm,
      RatingUnsupportedPlayerCount,
      RatingInvalidParams,
      RatingGameNotFound,
      RatingPoolNotFound,
      RatingRecordForbidden,
      ConsentUnknownPurpose,
      ConsentStaleNotice,
      ConsentMethodBelowMinimum,
      ConsentWithdrawalBelowGrant,
      ConsentEvidenceMissing,
      ConsentExpiryPassed,
      ConsentDocumentNotFound,
      ConsentEvidenceStoreMissing,
      MatchmakingRoomNotFound,
      MatchmakingRoomFull,
      MatchmakingInvalidCode,
      MatchmakingInviteNotFound,
      MatchmakingInviteForbidden,
      MatchmakingUserNotFound,
      MatchmakingAlreadyFriends,
      MatchmakingFriendRequestNotFound,
      MatchmakingNotQueued,
      StorageNotFound,
      StorageForbidden,
      StorageQuotaExceeded,
      StorageUploadIncomplete,
      StorageMultipartFailed,
      StorageShareExpired,
      StorageShareRevoked,
      VectorMetadataIndexDrift,
      VectorDimensionMismatch,
      VectorTopKExceeded,
      VectorFilterTooLarge,
      VectorMetadataTooLarge,
      VectorIndexNotFound,
      VectorUnfilterableField,
      PaymentsInvalidReceipt,
      PaymentsVerificationFailed,
      PaymentsWebhookUnverified,
      PaymentsRailNotConfigured,
      PaymentsReconcileNotProvisioned,
      PaymentsProductNotFound,
      PaymentsEnvironmentMismatch,
      PaymentsReceiptAlreadyOwned,
      PaymentsProviderUnavailable,
      PaymentsEntitlementRequired,
      PaymentsClawbackFailed,
      PaymentsDiscountInvalid,
      PaymentsEntitlementNotInCatalog,
      PaymentsSubjectUnresolved,
      PaymentsSubscriptionChangeRefused,
      PaymentsOverrideStale,
      PaymentsQuotaExceeded,
      ControlPlaneNotConnected,
      ControlPlaneInvalidCredential,
      ControlPlaneInsufficientScope,
      ControlPlaneKeyNotFound,
      ControlPlaneKeyConflict,
      OrganizationNotFound,
      OrganizationForbidden,
      OrganizationInvalidRoleCatalog,
      OrganizationInvitationInvalid,
      OrganizationLastAdministrator,
      OrganizationSlugTaken,
      OrganizationNominationInvalid,
      OrganizationLastOwner,
      OrganizationAlreadyMember,
      OrganizationSeatLimitReached,
      OrganizationSuspended,
      OrganizationIdempotencyKeyReused,
      ArtifactsNotFound,
      ArtifactsForbidden,
      ArtifactsInvalidName,
      ArtifactsNameTaken,
      ArtifactsInvalidConfig,
      LakehouseInvalidRow,
      LakehouseQueryRefused,
      LakehouseNotSynced,
      LakehouseInvalidConfig,
      LakehouseQueryNotFound,
      LakehouseQueryNameTaken,
      LakehouseUndeclaredPower,
      LakehouseInvalidQuery,
      LakehouseInvalidArguments,
      LakehouseOverCap,
      LakehouseScheduleNotFound,
      LakehouseInvalidSchedule,
      SupportNotFound,
      SupportInvalidCategory,
      SupportUnparseableMessage,
      SupportRejected,
      SupportClassificationFailed,
      SupportReplyFailed,
      TestersCohortNotFound,
      TestersMemberNotFound,
      TestersInvalidToken,
      TestersRosterFull,
      TestersAlreadyOnRoster,
      TestersCohortClosed,
      TestersWithdrawn,
      TestersNudgeCooldown,
      TestersCopyNotAllowed,
      TestersNotConfigured,
    ])
    .describe("Every error the kit defines, with the operator's action and detail. The closed taxonomy.");

  /**
   * The HTTP status the kit pins to a code, or `undefined` for a code it does not define.
   *
   * **Every kit member pins `status` to one literal, so a code recovered on its own carries its status
   * with it** — that is what this reads. It exists for the one place a code arrives without the payload
   * it came from: a `PithyError` raised inside a durable Workflow step, whose only channel out is the
   * text the engine records (`../workflow/stepMessage`). Nothing but `code`, `message` and `action`
   * survives that boundary, so the status has to come back from the code.
   *
   * **The status is recovered, never invented.** A code this does not know — an adopter's own, a
   * `d1/*` fault class, a typo — answers `undefined`, and the caller says so with a code of its own
   * rather than guessing a number. Derived from the union rather than listed for the same reason
   * {@link KIT_ERROR_DOMAINS} is: a second table is a second thing to forget.
   */
  const KIT_ERROR_STATUSES: ReadonlyMap<string, number> = new Map(
    KitErrorPayload.options.map((member) => [member.shape.code.value, member.shape.status.value] as const),
  );

  // --- The adopter seam: codes the kit does not (and should not) define ---
  //
  // The taxonomy above is closed on purpose — a pinned `status` per `code`, a discriminator TypeScript
  // can narrow on, no way to typo a member into existence. But closed is not the same as complete. An
  // adopter's own domains (`connect/device_code_expired`, `keys/rotation_locked`) are unrepresentable
  // in it, and the choice we left them was to reuse a kit code that means something else or to abandon
  // `PithyError`. Both are worse than widening the union here.
  //
  // So `ErrorPayload` is the kit union **plus** one open member, and three properties keep the seam
  // from costing what the closed set bought:
  //
  //  1. **The operator's fields still never reach a client.** An adopter member carries `action` and
  //     `detail` exactly like a kit member, and the public projection has neither — so
  //     `PublicErrorPayload` strips them on parse and the HTTP codec drops them on encode, per code and
  //     without exception. That is the whole security boundary, and it is not per-member policy.
  //  2. **The kit's domains are reserved, exactly like the `pithy_` table prefix.** The open member
  //     refuses any code under a domain the closed union uses — not merely the codes it spells today.
  //     Refusing only the exact set would leave `auth/forbidden` with the wrong status failing, but
  //     `payments/verifcation_failed` passing: a capability's typo would stop being a hard failure and
  //     start shipping as a valid adopter code with a status nobody pinned. Reserving the domain also
  //     leaves the kit free to add codes under its own in a minor release without landing on top of
  //     an adopter's. So an adopter picks their own domain, and both sides stay out of each other's.
  //  3. **Kit narrowing survives.** The open code is branded, so `payload.code === "core/not_found"`
  //     still narrows to exactly that member. An unbranded `` `${string}/${string}` `` would sit in
  //     every narrowed union and break `.issues` on the validation member for every consumer.

  /**
   * Every `domain` the kit's own codes live under, at runtime. Derived from the union rather than
   * listed, so a new capability's domain is reserved the moment its first code lands — there is no
   * second list to forget. Read off `KitErrorPayload`, the union the open member is actually checked
   * against; the public projection is kept in step by a parity test rather than by being the source.
   */
  const KIT_ERROR_DOMAINS: ReadonlySet<string> = new Set(
    KitErrorPayload.options.map((member) => domainOf(member.shape.code.value)),
  );

  /** One `domain` or `reason` segment: lower snake_case, opening on a letter. */
  const codeSegment = z.string().regex(/^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/);

  /**
   * The most a `domain/reason` code may run to. Every kit code is a literal, so its length was fixed
   * by construction; an adopter's is not, and this schema also runs on the **decode** side — on an
   * error body parsed back from a service we do not control. Unbounded, a hostile or merely broken
   * peer would choose how many bytes land in our log lines and audit rows. Sixty-four per segment is
   * already twice the longest code the kit spells.
   */
  const MAX_ERROR_CODE_LENGTH = 129;

  /**
   * An adopter's code. Same `domain/reason` grammar the kit's own codes follow (CLAUDE.md §Errors),
   * under a domain the kit does not use. Branded so the only way to hold one is to have parsed it —
   * which is what keeps a kit literal out of the open member and every `code ===` narrow honest.
   */
  const ExtendedErrorCode = z
    .templateLiteral([codeSegment, "/", codeSegment])
    // The segment schemas above compile to a regex, and a regex has no length opinion — so the bound
    // is a check on the whole code rather than a `.max()` on each half, which would be silently lost.
    .check(z.maxLength(MAX_ERROR_CODE_LENGTH))
    .refine((code) => !KIT_ERROR_DOMAINS.has(domainOf(code)), {
      error: "That domain is the kit's. Namespace your codes under a domain of your own.",
    })
    .describe("An adopter-defined `domain/reason` code, outside the set the kit defines.")
    .brand<"ExtendedErrorCode">();

  const ExtendedPublic = z
    .object({
      code: ExtendedErrorCode,
      status: z
        .int()
        .min(400)
        .max(599)
        .describe(
          "The HTTP status this code maps to. A kit member pins one literal status; an adopter's member cannot, so the bound is the range — an error is a 4xx or a 5xx, and nothing else may ride this union to the wire.",
        ),
      ...publicFields,
    })
    .describe("An error an adopter defined under their own domain, in the wire shape (no action, no detail).");

  /**
   * Every error that can reach a client, from the kit or from the adopter. `action` and `detail` are
   * absent from both branches, so parsing a payload here strips them whatever defined the code.
   */
  const PublicErrorPayload = z
    .union([KitPublicErrorPayload, ExtendedPublic])
    .describe("The public shape of every error Pithy emits — kit and adopter alike, safe for the wire.");

  /** An adopter's own error, in full: their public fields plus the same operator-only `action` and `detail`. */
  const ExtendedErrorPayload = ExtendedPublic.extend(internalFields).describe(
    "An error an adopter defined under their own domain, with the operator's action and detail.",
  );

  /**
   * Every error Pithy can carry, in full: the public fields plus the operator-only `action` and `detail`. This is
   * what a `PithyError` carries in memory; the HTTP codec encodes it down to `PublicErrorPayload`.
   * The kit branch is tried first, so a kit code is always validated against its pinned status.
   */
  const ErrorPayload = z
    .union([KitErrorPayload, ExtendedErrorPayload])
    .describe(
      "Every error Pithy can emit, with the operator's action and detail. The in-memory shape a PithyError carries.",
    );

  return {
    ValidationIssue,
    KitPublicErrorPayload,
    KitErrorPayload,
    KIT_ERROR_STATUSES,
    ExtendedErrorCode,
    PublicErrorPayload,
    ExtendedErrorPayload,
    ErrorPayload,
  };
}

/** The error schemas, all of them. */
export type ErrorSchemas = ReturnType<typeof build>;

let built: ErrorSchemas | undefined;

/**
 * Every error schema, built on first use. A Worker throws its first `PithyError` long after it starts, if
 * at all, so building several hundred schemas at module load would put them on every Worker's startup.
 * `./payload` exports each of them by name for whoever needs the schema itself.
 */
export function errorSchemas(): ErrorSchemas {
  built ??= build();
  return built;
}

/**
 * The HTTP status the kit pins to a code, or `undefined` for a code it does not define. Every kit member pins
 * `status` to one literal, so a code recovered on its own, such as one a durable Workflow step recorded as
 * text, carries its status with it. A code the kit does not know answers `undefined`, never a guess.
 */
export function kitErrorStatus(code: string): number | undefined {
  return errorSchemas().KIT_ERROR_STATUSES.get(code);
}

/** Every code the kit defines. */
export function kitErrorCodes(): ReadonlySet<string> {
  codes ??= new Set(errorSchemas().KIT_ERROR_STATUSES.keys());
  return codes;
}

let codes: ReadonlySet<string> | undefined;
