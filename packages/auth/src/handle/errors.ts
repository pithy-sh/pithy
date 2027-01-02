// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import type { MessageParams } from "@pithy-sh/core/src/i18n/catalog";
import type { UnmarkedString } from "@pithy-sh/core/src/privacy/types";

/** What each refusal takes. `detail` says why, for the operator's log; it never reaches the client. */
interface HandleErrorArgs {
  /** Override the public, safe-to-expose message. */
  message?: UnmarkedString;
  /** The operator's remedy (CLI action line). */
  action?: UnmarkedString;
  /** Why it was refused, for logs. Never serialized to clients. */
  detail?: UnmarkedString;
  /** Values a translating client interpolates into its own wording for this code, beside the ones the code sets. */
  params?: MessageParams;
}

/** `auth/handle_length` (400): the handle is outside the allowed length. */
export class HandleLengthError extends PithyError {
  constructor(args: HandleErrorArgs & { minLength: number; maxLength: number }) {
    super({
      code: "auth/handle_length",
      status: 400,
      message: args.message ?? `A handle is ${args.minLength} to ${args.maxLength} characters.`,
      action: args.action,
      detail: args.detail,
      params: { ...args.params, minLength: args.minLength, maxLength: args.maxLength },
    });
  }
}

/** `auth/handle_charset` (400): the handle holds a character outside the rule. */
export class HandleCharsetError extends PithyError {
  constructor(args: HandleErrorArgs = {}) {
    super({
      code: "auth/handle_charset",
      status: 400,
      message: args.message ?? "A handle is letters, digits, `_` and `-`, and starts with a letter or a digit.",
      action: args.action,
      detail: args.detail,
      params: args.params,
    });
  }
}

/** `auth/handle_taken` (409): somebody holds the handle or one that looks like it, or it is held. */
export class HandleTakenError extends PithyError {
  constructor(args: HandleErrorArgs = {}) {
    super({
      code: "auth/handle_taken",
      status: 409,
      message: args.message ?? "That handle is taken.",
      action: args.action,
      detail: args.detail,
      params: args.params,
    });
  }
}

/** `auth/handle_rejected` (400): the moderator refused the handle. */
export class HandleRejectedError extends PithyError {
  constructor(args: HandleErrorArgs & { reason: string }) {
    super({
      code: "auth/handle_rejected",
      status: 400,
      message: args.message ?? "That handle is not allowed. Pick another.",
      action: args.action,
      detail: args.detail,
      params: { ...args.params, reason: args.reason },
    });
  }
}

/** `auth/handle_in_review` (400): the moderator asked for a person to look, so the handle was not set. */
export class HandleInReviewError extends PithyError {
  constructor(args: HandleErrorArgs = {}) {
    super({
      code: "auth/handle_in_review",
      status: 400,
      message: args.message ?? "That handle could not be accepted right now. Pick another.",
      action: args.action,
      detail: args.detail,
      params: args.params,
    });
  }
}

/** `auth/handle_cooldown` (409): the handle changed too recently to change again. */
export class HandleCooldownError extends PithyError {
  constructor(args: HandleErrorArgs & { changeableAt: Date }) {
    const at = args.changeableAt.toISOString();
    super({
      code: "auth/handle_cooldown",
      status: 409,
      message: args.message ?? `Your handle can change again at ${at}.`,
      action: args.action,
      detail: args.detail,
      params: { ...args.params, changeableAt: at },
    });
  }
}

/** `auth/handle_not_set` (409): an operator asked to reset the handle of an account that has none. */
export class HandleNotSetError extends PithyError {
  constructor(args: HandleErrorArgs = {}) {
    super({
      code: "auth/handle_not_set",
      status: 409,
      message: args.message ?? "That user has no handle.",
      action: args.action,
      detail: args.detail,
      params: args.params,
    });
  }
}

/** `auth/handle_changed` (409): the account no longer has the handle an operator asked to reset. */
export class HandleChangedError extends PithyError {
  constructor(args: HandleErrorArgs = {}) {
    super({
      code: "auth/handle_changed",
      status: 409,
      message: args.message ?? "That user's handle has changed. Read it again.",
      action: args.action,
      detail: args.detail,
      params: args.params,
    });
  }
}

/** `auth/handle_none_free` (409): a reset found no free handle inside the configured length range. */
export class HandleNoneFreeError extends PithyError {
  constructor(args: HandleErrorArgs = {}) {
    super({
      code: "auth/handle_none_free",
      status: 409,
      message: args.message ?? "No free handle was found to give that user. Nothing changed.",
      action: args.action ?? "Raise `handles.maxLength` in `auth()`, then reset the handle again.",
      detail: args.detail,
      params: args.params,
    });
  }
}
