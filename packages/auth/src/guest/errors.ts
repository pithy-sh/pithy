// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";

/** What a caller reads when the merge failed. Shared by the JSON refusal and the provider callback's redirect. */
export const GUEST_MERGE_FAILED_MESSAGE =
  "We couldn't move you to that account. Nothing was lost. Ask for a new code and try again.";

/** `auth/guest_required` (403): the caller's account already has an email, so it is never added to or merged. */
export function guestRequired(): PithyError {
  return new PithyError({
    code: "auth/guest_required",
    status: 403,
    message: "This account already has an email.",
  });
}

/** `auth/guest_merge_failed` (500): the app's hook or the guest's deletion failed, and the guest was kept. */
export function guestMergeFailed(detail: string, cause?: unknown): PithyError {
  return new PithyError(
    {
      code: "auth/guest_merge_failed",
      status: 500,
      message: GUEST_MERGE_FAILED_MESSAGE,
      action: "Read the failure logged beside this one. `mergeGuest` in auth's config is the usual cause.",
      detail,
    },
    { cause },
  );
}
