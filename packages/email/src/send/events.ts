// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import type { EmailEventType } from "../data/enums";
import type { EmailDatabase } from "../data/tables";

/** The `error` a job carries when its recipient is a placeholder address, which no mailbox stands behind. */
export const NO_MAILBOX_ERROR = "recipient has no mailbox";

/** The `detail` on the `suppressed` event the same job writes. Not a `SuppressionReason`: no list holds the address. */
export const NO_MAILBOX_DETAIL = "no_mailbox";

/** A per-recipient event to append to `pithy_email_events`. */
export interface EventInput {
  jobId: string;
  recipient: string;
  type: EmailEventType;
  linkLabel?: string | null;
  linkUrl?: string | null;
  campaignId?: string | null;
  detail?: string | null;
}

/** Append one event row. The history/attribution log written by the send path, callbacks, and bounce handler. */
export async function recordEvent(db: EmailDatabase, event: EventInput, now: Date): Promise<void> {
  await db
    .insertInto("pithyEmailEvents")
    .values({
      jobId: event.jobId,
      recipient: event.recipient,
      type: event.type,
      linkLabel: event.linkLabel ?? null,
      linkUrl: event.linkUrl ?? null,
      campaignId: event.campaignId ?? null,
      detail: event.detail ?? null,
      createdAt: SQLiteDate.encode(now),
    })
    .execute();
}
