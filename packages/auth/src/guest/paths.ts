// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { SignInMethods } from "../instance/signInMethods";

/** Better Auth's guest sign-in, the one endpoint that may create a user with no verified email. */
export const GUEST_SIGN_IN_PATH = "/sign-in/anonymous";

/** Where a guest asks for a code to the email it wants to add, under `basePath`. */
export const GUEST_EMAIL_REQUEST_PATH = "/guest/email/request";

/** Where it sends the code back. */
export const GUEST_EMAIL_CONFIRM_PATH = "/guest/email/confirm";

/** Whether a guest can add an email by code: guests are on, and so are mailed codes. */
export function guestEmailComposed(methods: SignInMethods): boolean {
  return methods.guest && methods.emailOtp;
}
