// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { SQLiteDate } from "@pithy-sh/core/src/data/codecs";
import { pii, secret } from "@pithy-sh/core/src/privacy/classes";
import { z } from "zod";

/**
 * A provider sign-in from a native app, held until the app that started it trades its handoff code.
 *
 * The browser that completes a native redirect carries no credential of the app's, so the callback cannot tell a guest
 * adding an email or joining an account from anybody else. The app's own request can, and until it does nothing is
 * written: no account, no link, no session. Stored sealed, for the code's minute.
 */
export const ProvenIdentity = z
  .object({
    providerId: z.string().describe("The provider the person signed in with, such as `google`."),
    accountId: z.string().describe("The person's id at that provider."),
    email: pii(z.string()).describe("The email the provider reported, in lower case."),
    emailVerified: z
      .boolean()
      .default(true)
      .describe("Whether the provider verified the email. An identity sealed without it was held because it did."),
    name: pii(z.string()).nullable().describe("The display name the provider sent, or null."),
    image: pii(z.string()).nullable().describe("The picture the provider sent, or null."),
    accessToken: secret(z.string()).nullable().describe("The provider's access token, or null."),
    refreshToken: secret(z.string()).nullable().describe("The provider's refresh token, or null."),
    idToken: secret(z.string()).nullable().describe("The provider's ID token, or null."),
    accessTokenExpiresAt: SQLiteDate.nullable().describe("When the access token lapses, or null. Ms-epoch."),
    refreshTokenExpiresAt: SQLiteDate.nullable().describe("When the refresh token lapses, or null. Ms-epoch."),
    scope: z.string().nullable().describe("The scopes the provider granted, comma-separated, or null."),
  })
  .describe("A provider identity waiting for the app that started the sign-in.");
export type ProvenIdentity = z.output<typeof ProvenIdentity>;
