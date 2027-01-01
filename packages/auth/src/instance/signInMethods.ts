// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { z } from "zod";

/**
 * Which of the kit's own sign-in methods this composition offers: the two email ones, and guest accounts. A method
 * switched off is never composed, so its routes are Better Auth's 404, its paths leave the OpenAPI document, and no
 * mail is sent for it.
 */
export const SignInMethods = z
  .object({
    magicLink: z
      .boolean()
      .default(true)
      .describe(
        "Whether a link mailed to the address signs it in. When false, `/sign-in/magic-link` and `/magic-link/verify` answer 404. A Microsoft work or school address Entra ID did not verify links by magic link, so it cannot link without it.",
      ),
    emailOtp: z
      .boolean()
      .default(true)
      .describe(
        "Whether a one-time code mailed to the address signs it in. When false, `/email-otp/send-verification-otp` and `/sign-in/email-otp` answer 404.",
      ),
    guest: z
      .boolean()
      .default(false)
      .describe(
        "Whether an app may open an account with no email, such as on first launch. Off by default. The guest route takes the same gate as the routes that send email: an attestation from a native app, or a Turnstile token from a web page. The guest adds an email later and keeps the account's id. When false, `/sign-in/anonymous` answers 404.",
      ),
  })
  .describe(
    "The sign-in methods to offer. Both email methods are on by default, and guest accounts are off. Branch on `compositionEnvironment()` to offer one in some environments only.",
  );
export type SignInMethods = z.output<typeof SignInMethods>;

/** The defaults: both email methods on and guests off. What an instance built outside a config gets. */
export const ALL_SIGN_IN_METHODS: SignInMethods = { magicLink: true, emailOtp: true, guest: false };

/** Whether any email method is composed, so every account can reach its own address. */
export function emailSignInComposed(methods: SignInMethods): boolean {
  return methods.magicLink || methods.emailOtp;
}
