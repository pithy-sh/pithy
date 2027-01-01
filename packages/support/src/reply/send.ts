// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { isPlaceholderAddress, normalizeAddress } from "@pithy-sh/core/src/address/address";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import { commandName } from "@pithy-sh/core/src/cli/command";
import type { Logger } from "@pithy-sh/core/src/logger/logger";
import { SupportAuditActions } from "../audit/actions";
import type { SupportConfig } from "../config/config";
import { SupportMessage } from "../data/message";
import { SUPPORT_MESSAGES_TABLE, SUPPORT_THREADS_TABLE, type SupportDatabase } from "../data/tables";
import { SupportNotFoundError, SupportReplyFailedError } from "../error/errors";
import { buildReferencesHeader, replySubject } from "../mime/threading";
import { claimedSenders, replyFromName } from "./fromName";

/**
 * Sending a reply — through `@pithy-sh/email`'s durable send path, never directly.
 *
 * ## Why the reply is composed here and not in the dashboard
 *
 * Three things have to be true of an answer, and a dashboard can guarantee none of them. It has to
 * leave from the adopter's domain carrying the adopter's DKIM, so it is not filtered as a forgery.
 * It has to be durable and retryable, which is what the email capability's job row and Workflow buy.
 * And it has to set `In-Reply-To` and `References` correctly — which only the Worker can do, because
 * only the Worker holds the thread's chain. Implemented dashboard-side, threading breaks in the
 * customer's mail client and every conversation fragments into one message per answer.
 *
 * So the dashboard POSTs a body. That is the entire contract, and it is why the reply route is small.
 *
 * ## The sent Message-ID is not ours to know
 *
 * Cloudflare assigns the real `Message-ID` at send time and does not tell the enqueuer, so the
 * outbound row stores `emailJobId` and leaves `mimeMessageId` null. Threading back still works, and
 * this is the part worth being clear about: when the customer replies, their `References` carries the
 * whole ancestry — including the *inbound* ids this capability stored itself — so `parentCandidates`
 * finds the thread through one of those even though it has never seen the id of its own reply.
 *
 * ## Storing the answer and sending it are two steps, and one of them is optional
 *
 * Everything above describes mail. An `app` thread has a second destination that already exists:
 * `readOwnThread` hands the submitter every message on their own conversation, outbound ones
 * included, so an answer stored and never sent is an answer they will read next time they open it.
 *
 * That is the whole shape of in-app delivery — the outbound row, the thread counters and the audit
 * event are written exactly as they are for mail, and only the `enqueue` is skipped. It is taken in
 * two situations, and they are different in kind:
 *
 * - **The adopter chose it.** `reply.deliverInApp` on a project whose mail works perfectly well.
 *   Email Routing takes over a zone's MX, so a project already running mail on that domain cannot
 *   receive support replies without disturbing everything else on it — and a fallback conditioned on
 *   mail being *impossible* is unreachable by exactly the adopter who most wants this.
 * - **Mail cannot carry it.** No address a reply could come back to, no email capability composed at
 *   all, or a submitter whose account address is a placeholder with no mailbox behind it. Storing the
 *   answer beats refusing it, because the person can still read it.
 *
 * An `email` thread never takes it. Its sender has no read-back — there is no session, only an
 * address — so an answer stored there is one nobody would ever see, and a missing reply address on a
 * mail thread stays the misconfiguration it always was.
 *
 * **The two are never rendered the same.** "Sent by email" and "waiting in the app" are different
 * promises about when somebody will read the answer, and `ReplyResult` is a union rather than an
 * object with an optional `jobId` so that a console has to say which one it is showing.
 */

/** What a reply needs, all injectable. */
export interface ReplyDeps {
  /** The support tables. */
  db: SupportDatabase;
  /** The resolved config. */
  config: SupportConfig;
  /**
   * The email capability's `enqueue`, already bound to the request env. Support never assembles the
   * send infrastructure — it hands over a recipient, a template id, and a payload.
   *
   * **Optional, because a project can compose support without composing email.** Absent, an `app`
   * thread is answered in the app rather than refused, and only a mail thread has nothing left to
   * try. The refusal is raised here rather than by the caller so that the one place that knows
   * whether mail is needed is the one that asks for it.
   */
  enqueue?: (input: {
    to: string;
    template: string;
    payload: unknown;
    replyTo?: string;
    /**
     * Who the reply is sent as: the thread's inbox, under `reply.fromName` with the agent's name written in.
     * `name` is absent when no agent name was given, and the email capability's `fromName` is used. The seam
     * `compose` binds refuses an address support does not claim.
     */
    from?: { address: string; name?: string };
    /** The language to write the shell in — the reporter's, taken off their submission context. */
    locale?: string;
    inReplyTo?: string;
    references?: string;
  }) => Promise<{ jobId: string }>;
  /** The audit seam. */
  emit: AuditEmit;
  /** The request logger. */
  log: Logger;
  /** Generate a row id. */
  newId: () => string;
  /** Now. */
  now: () => Date;
}

/** What the operator is sending. */
export interface ReplyInput {
  /** The thread being answered. */
  threadId: string;
  /** The reply text, as a human wrote and edited it. */
  body: string;
  /** Who is answering: signed at the bottom, and written into the From line through `reply.fromName`. Optional. */
  agentName?: string;
  /** The verified control-plane subject sending it — the audit actor. */
  viewer: string;
}

/**
 * What the reply produced, discriminated on the channel it was delivered over.
 *
 * A union rather than one object with an optional `jobId`, because the two outcomes are different
 * promises about when the customer reads the answer — and an optional field is exactly what lets a
 * console render "sent" over both of them.
 */
export type ReplyResult =
  | {
      /** Handed to the email capability's durable send path. */
      channel: "email";
      /** The outbound `pithy_support_messages.id`. */
      messageId: string;
      /** The `pithy_email_jobs.id` the send was enqueued as. */
      jobId: string;
    }
  | {
      /** Stored for the submitter to read in the app. No mail was sent, and there is no job. */
      channel: "app";
      /** The outbound `pithy_support_messages.id`. */
      messageId: string;
    };

/** Send a reply on a thread. */
export async function sendReply(deps: ReplyDeps, input: ReplyInput): Promise<ReplyResult> {
  if (!deps.config.reply.enabled) {
    throw new SupportReplyFailedError({
      message: "Replying is disabled on this deployment.",
      action: "Set `reply.enabled` on the support capability in pithy.config.ts, then redeploy.",
      detail: "support config has reply.enabled = false",
    });
  }

  const thread = await deps.db
    .selectFrom(SUPPORT_THREADS_TABLE)
    .select(["id", "channel", "subject", "fromAddress", "fromName", "inboxAddress", "messageCount"])
    .where("id", "=", input.threadId)
    .executeTakeFirst();
  if (!thread) throw new SupportNotFoundError({ detail: `no support thread ${input.threadId}` });

  // The parent is the newest *inbound* message: the customer's last word is what an answer answers,
  // and threading against our own previous reply would chain the conversation to a message whose
  // real id we never learned.
  const parent = await deps.db
    .selectFrom(SUPPORT_MESSAGES_TABLE)
    .select(["mimeMessageId", "mimeReferences", "context"])
    .where("threadId", "=", input.threadId)
    .where("direction", "=", "inbound")
    .orderBy("receivedAt", "desc")
    // Tiebroken on id: two messages can share a millisecond (a redelivery burst, or a fixed clock in
    // a test), and without it "the latest inbound message" is whichever the database felt like —
    // so a reclassify or a reply could thread against the wrong parent.
    .orderBy("id", "desc")
    .limit(1)
    .executeTakeFirst();

  /**
   * The language to answer in: the one the reporter's app was rendering in when they wrote.
   *
   * **The customer's, never the agent's.** A reply is composed inside an operator's request, and that
   * request's negotiated locale is the operator's — so reading `c.var.t` here would answer a Spanish
   * customer in whatever language the support console happens to be open in. The submission context is
   * the only thing on this thread that says something about the *reader*, and it is already collected
   * because a locale-shaped bug is only reproducible in the reporter's locale.
   *
   * It moves the shell and not the letter. `supportReply`'s words are the adopter's — a human wrote
   * them, and a catalog cannot translate a sentence it has never seen — so what follows this tag is the
   * document's `lang` and `dir` and the footer. That is the honest half, and it is the half that decides
   * whether an Arabic reply lays out right-to-left.
   *
   * Absent on every mail-path message, which is most of them, and absent renders as it always has.
   */
  const parentContext = SupportMessage.shape.context.safeParse(parent?.context);
  const replyLocale = parentContext.success ? (parentContext.data?.locale ?? undefined) : undefined;

  const parentReferences = SupportMessage.shape.mimeReferences.safeParse(parent?.mimeReferences);
  const chain = parentReferences.success && Array.isArray(parentReferences.data) ? parentReferences.data : [];
  const references = buildReferencesHeader(chain, parent?.mimeMessageId ?? undefined);
  const subject = replySubject(thread.subject);
  const now = deps.now();

  // The customer's answer has to come back to an address this inbox actually claims, or the
  // conversation ends at the reply. Defaulting to the inbox the thread arrived on is right for every
  // deployment that has not deliberately configured otherwise.
  //
  // **Both can be absent, and only on an `app` thread**: a project collecting in-app feedback with no
  // mail configured has no address a thread arrived at and none to answer from.
  const replyTo = deps.config.reply.replyToAddress ?? thread.inboxAddress;
  // The reply leaves from the inbox the customer wrote to, under the name of whoever answered — or from
  // `reply.replyToAddress` when that inbox is not one support claims, or there is none. A domain that cannot send
  // fails the job naming it; nothing falls back to another sender then.
  const claimed = claimedSenders(deps.config);
  const inboxClaimed =
    typeof thread.inboxAddress === "string" && claimed.includes(normalizeAddress(thread.inboxAddress));
  const fromAddress = inboxClaimed
    ? thread.inboxAddress
    : (deps.config.reply.replyToAddress ?? thread.inboxAddress ?? null);
  const fromName = replyFromName(deps.config.reply.fromName, input.agentName);
  const enqueue = deps.enqueue;

  // The one decision in this function. An `app` thread has a second destination — the submitter's own
  // read-back — so it takes in-app delivery whenever the adopter asked for it, and whenever mail
  // cannot carry it: nothing to send with, or a placeholder address with no mailbox to send to. An
  // `email` thread has only the one, so a missing address there is still a misconfiguration to fail on
  // rather than an answer to file where its reader cannot reach it.
  const deliverable =
    enqueue !== undefined && replyTo !== null && replyTo !== undefined && !isPlaceholderAddress(thread.fromAddress);
  const inApp = thread.channel === "app" && (deps.config.reply.deliverInApp || !deliverable);

  // One branch, so that refusing and sending are the same decision. Split into a guard block and a
  // send block they could drift apart, and the drift would be a reply silently stored on a thread
  // whose reader has no way to see it.
  let jobId: string | null = null;
  if (!inApp) {
    if (!enqueue) {
      throw new SupportReplyFailedError({
        message: "This deployment cannot send mail.",
        action: `Compose the email capability into this Worker with \`${commandName("add")}\` and provision it, then retry.`,
        detail: `thread ${input.threadId} needs a mailed reply and no email capability is composed`,
      });
    }
    if (!replyTo) {
      // Reachable only on a mail thread now. Refused rather than sent from whatever the email
      // capability defaults to — a reply the customer cannot answer is worse than a refusal an
      // operator can read, because it looks like the conversation continued.
      throw new SupportReplyFailedError({
        message: "This deployment has no address a reply can come back to.",
        action: "Set `inboundAddresses` or `reply.replyToAddress` on the support capability, then retry.",
        detail: `thread ${input.threadId} has no inboxAddress and no reply.replyToAddress is configured`,
      });
    }
    if (fromAddress && !claimed.includes(normalizeAddress(fromAddress))) {
      // The seam would refuse it too. Said here, because only support knows why: the thread arrived at an inbox
      // this configuration no longer claims.
      throw new SupportReplyFailedError({
        message: `This thread's inbox, ${fromAddress}, is no longer an address support claims, so it cannot be answered from it.`,
        action: `Add ${fromAddress} back to \`inboundAddresses\`, or set \`reply.replyToAddress\` to an address support claims, then retry.`,
        detail: `thread ${input.threadId} arrived at ${fromAddress}, which is not among the claimed senders`,
      });
    }
    try {
      const enqueued = await enqueue({
        to: thread.fromAddress,
        template: "supportReply",
        payload: { subject, body: input.body, ...(input.agentName ? { agentName: input.agentName } : {}) },
        replyTo,
        ...(fromAddress ? { from: { address: fromAddress, ...(fromName ? { name: fromName } : {}) } } : {}),
        locale: replyLocale,
        inReplyTo: parent?.mimeMessageId ? `<${parent.mimeMessageId}>` : undefined,
        references: references.length > 0 ? references : undefined,
      });
      jobId = enqueued.jobId;
    } catch (cause) {
      throw new SupportReplyFailedError({ detail: `enqueue failed for thread ${input.threadId}` }, { cause });
    }
  }

  // The outbound row goes in after the enqueue succeeded, so the thread never shows a reply that was
  // never accepted for sending.
  const messageId = deps.newId();
  const message: SupportMessage = {
    id: messageId,
    threadId: input.threadId,
    direction: "outbound",
    // How the answer actually traveled, which is the whole reason this column is per message rather
    // than only per thread: one `app` thread can hold a reply that was mailed and a reply that was
    // stored, and those are different promises about when the person reads them.
    channel: inApp ? "app" : "email",
    submittedByUserId: null,
    context: null,
    mimeMessageId: null,
    mimeInReplyTo: parent?.mimeMessageId ?? null,
    mimeReferences: chain.length > 0 ? chain : null,
    // No envelope on an in-app answer. `replyTo` may even be set — a project that chose in-app
    // delivery can have perfectly good mail — but writing it here would claim a send that did not
    // happen.
    fromAddress: inApp ? null : (fromAddress ?? replyTo),
    fromName: inApp ? null : (fromName ?? null),
    toAddress: inApp ? null : thread.fromAddress,
    subject,
    textBody: input.body,
    htmlBody: null,
    emailJobId: jobId,
    rawKey: null,
    rawBytes: null,
    receivedAt: now,
    createdAt: now,
  };
  await deps.db.insertInto(SUPPORT_MESSAGES_TABLE).values(SupportMessage.encode(message)).execute();

  await deps.db
    .updateTable(SUPPORT_THREADS_TABLE)
    .set((eb) => ({
      messageCount: eb("messageCount", "+", 1),
      lastMessageAt: now.getTime(),
      updatedAt: now.getTime(),
    }))
    .where("id", "=", input.threadId)
    .execute();

  // Audited because it leaves under the adopter's domain and their DKIM: to the recipient it is
  // indistinguishable from the founder writing it, so who actually sent it is a security-relevant
  // fact with no other record. The body is never in the metadata — the trail is long-lived and
  // queryable, and a support reply is somebody's private correspondence.
  //
  // The same event on both paths, carrying the channel it went out on. A job id it does not have is
  // the one thing an in-app answer cannot record, and `channel` is what makes its absence readable
  // rather than a gap.
  await deps.emit({
    action: SupportAuditActions.replySent,
    outcome: "success",
    actorType: "control-plane",
    actorId: input.viewer,
    resourceType: "support_thread",
    resourceId: input.threadId,
    metadata: {
      channel: message.channel,
      messageId,
      threaded: Boolean(parent?.mimeMessageId),
      ...(jobId === null ? {} : { jobId }),
    },
  });

  return jobId === null ? { channel: "app", messageId } : { channel: "email", messageId, jobId };
}
