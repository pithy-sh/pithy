// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT
//
// LOCALE es — an unreviewed first pass. Not American English by design.

/**
 * What this kit says in Spanish that `@better-auth/i18n` does not.
 *
 * **Only the gaps, and only the ones a reader meets.** The plugin's own `es` is maintained upstream, and copying it
 * here would fork it. This layers over it.
 *
 * The rest of the gap is misconfiguration an adopter causes rather than anything a reader can act on, and it stays
 * English deliberately. See `ENGLISH_ON_PURPOSE` in `./errorCopy`.
 */
export const AUTH_ERRORS_ES = {
  /** A one-time code that is not the one. The commonest refusal there is. */
  INVALID_OTP: "El código no es válido.",
  /** The code was right once. Codes are short-lived on purpose. */
  OTP_EXPIRED: "El código ha caducado. Pide uno nuevo.",
  /** Rate limiting on the verification attempt, not on the request for a code. */
  TOO_MANY_ATTEMPTS: "Demasiados intentos. Espera un momento y vuelve a intentarlo.",
  /**
   * The sign-in was reached by a cross-site navigation and refused.
   *
   * A person can meet this without doing anything wrong — an embedded browser, a link opened from
   * another site — so it says what to do rather than naming the mechanism.
   */
  CROSS_SITE_NAVIGATION_LOGIN_BLOCKED: "Por seguridad, abre el enlace directamente en tu navegador.",
  /** A guest who asked for a guest account again. */
  ANONYMOUS_USERS_CANNOT_SIGN_IN_AGAIN_ANONYMOUSLY: "Ya tienes una cuenta de invitado.",
} as const satisfies Record<string, string>;
