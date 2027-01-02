// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { sqliteJson } from "@pithy-sh/core/src/data/codecs";
import type { AuthContext, BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { handleOAuthUserInfo } from "better-auth/oauth2";
import { z } from "zod";
import { NEUTRAL_PROVIDER_REFUSAL } from "../http/providerRefusal";
import type { AuthInstance } from "../instance/auth";
import { HELD_IDENTITY_PLUGIN_ID } from "../instance/pluginPolicy";
import type { GuestFlow } from "./flow";
import { ProvenIdentity } from "./identity";

const IdentityText = sqliteJson(ProvenIdentity);

/** Seal an identity under the session secret, for the handoff code's row. */
export async function sealIdentity(ctx: Pick<AuthContext, "secretConfig">, identity: ProvenIdentity): Promise<string> {
  return symmetricEncrypt({ key: ctx.secretConfig, data: z.string().parse(IdentityText.encode(identity)) });
}

/** Open a sealed identity. Throws when it was sealed under a secret this deployment no longer holds. */
async function openIdentity(ctx: Pick<AuthContext, "secretConfig">, sealed: string): Promise<ProvenIdentity> {
  return IdentityText.parse(await symmetricDecrypt({ key: ctx.secretConfig, data: sealed }));
}

/** The one answer for a provider that did not sign anybody in, which never says whether the email has an account. */
function refused(): APIError {
  return new APIError("FORBIDDEN", { code: NEUTRAL_PROVIDER_REFUSAL, message: "That provider did not sign you in." });
}

const CompletionBody = z
  .object({
    sealed: z.string().describe("The identity, as the handoff code's row held it."),
    guestId: z.string().nullable().describe("The guest whose bearer token came with the trade, or null."),
  })
  .describe("A held identity and the guest it belongs to.");

/** What completing a held identity answers: the session it opened. */
const Completed = z
  .object({
    sessionId: z.string().describe("The new session's id."),
    userId: z.string().describe("The account it belongs to."),
  })
  .describe("The session a held identity opened.");
export type Completed = z.output<typeof Completed>;

/**
 * The half of a native provider sign-in that waits for the app: an endpoint with no path, so nothing on the network
 * reaches it, which {@link completeIdentity} calls once the handoff code has been traded.
 *
 * It runs inside Better Auth, over the same function the provider's callback ends in, so the account row, the
 * session, the device and the audit trail are the ones any other provider sign-in leaves.
 */
export function heldIdentities(flow: GuestFlow): BetterAuthPlugin {
  return {
    id: HELD_IDENTITY_PLUGIN_ID,
    endpoints: {
      completeHeldIdentity: createAuthEndpoint.serverOnly({ method: "POST", body: CompletionBody }, async (ctx) => {
        const identity = await openIdentity(ctx.context, ctx.body.sealed);
        const { guestId } = ctx.body;
        const unproven =
          guestId !== null && (await flow.signInWithProvider(guestId, identity, ctx.context.internalAdapter)) !== null;
        if (unproven) throw refused();
        const provider = ctx.context.socialProviders.find((candidate) => candidate.id === identity.providerId);
        const result = await handleOAuthUserInfo(ctx, {
          userInfo: {
            id: identity.accountId,
            email: identity.email,
            emailVerified: identity.emailVerified,
            name: identity.name ?? "",
            image: identity.image,
          },
          account: {
            providerId: identity.providerId,
            accountId: identity.accountId,
            accessToken: identity.accessToken ?? undefined,
            refreshToken: identity.refreshToken ?? undefined,
            idToken: identity.idToken ?? undefined,
            accessTokenExpiresAt: identity.accessTokenExpiresAt ?? undefined,
            refreshTokenExpiresAt: identity.refreshTokenExpiresAt ?? undefined,
            scope: identity.scope ?? undefined,
          },
          // A provider that has gone since the callback creates nobody.
          disableSignUp: provider === undefined || provider.options?.disableSignUp === true,
        });
        if (!result.data) throw refused();
        // What the audit trail reads a sign-in off. The cookie goes nowhere: the caller answers with the token.
        await setSessionCookie(ctx, result.data);
        return ctx.json({ sessionId: result.data.session.id, userId: result.data.user.id });
      }),
    },
  };
}

/** Finish a held sign-in on behalf of the app that traded its code. Throws what the sign-in refused with. */
export async function completeIdentity(
  instance: AuthInstance,
  input: { sealed: string; guestId: string | null; headers: Headers },
): Promise<Completed> {
  // The plugin is composed only with guests on, so the instance's type does not name its endpoint.
  const api = instance.api as unknown as {
    completeHeldIdentity(call: { body: z.input<typeof CompletionBody>; headers: Headers }): Promise<unknown>;
  };
  return Completed.parse(
    await api.completeHeldIdentity({
      body: { sealed: input.sealed, guestId: input.guestId },
      headers: input.headers,
    }),
  );
}
