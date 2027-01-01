// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { i18n } from "@better-auth/i18n";
import type { AuditEmit } from "@pithy-sh/core/src/audit/recorder";
import type { BetterAuthPlugin } from "better-auth";
import { anonymous } from "better-auth/plugins/anonymous";
import { bearer } from "better-auth/plugins/bearer";
import { emailOTP } from "better-auth/plugins/email-otp";
import { jwt } from "better-auth/plugins/jwt";
import { magicLink } from "better-auth/plugins/magic-link";
import { type AuthEmailDelivery, markMessageDelivery, SEND_FAULT } from "../audit/evidence";
import type { GuestFlow } from "../guest/flow";
import { heldIdentities } from "../guest/held";
import { authErrorTranslations } from "../i18n/errorCopy";
import type { VerificationLedger } from "../ledger/record";
import type { AuthEmailMessage, SendAuthEmail } from "./auth";
import { type HoldIdentity, providerSignInGate } from "./providerSignInGate";
import { ALL_SIGN_IN_METHODS, type SignInMethods } from "./signInMethods";

/** What the kit's own plugins need to be constructed. The subset of `AuthInstanceDeps` they read. */
export interface KitPluginDeps {
  /**
   * Which email sign-in methods to compose. Absent means both, which is what the schema baseline and an instance
   * built outside a config get.
   */
  methods?: SignInMethods;
  /** Magic-link / OTP token lifetime in seconds. */
  verificationExpiresIn: number;
  /** OTP length (digits). */
  otpLength: number;
  /** When true, sign-in never provisions a new user (existing accounts only). */
  disableSignUp: boolean;
  /** Deliver a magic link or OTP. Enqueues an email job; never sends inline. */
  sendEmail: SendAuthEmail;
  /**
   * The catalog locale this request negotiated, or `null`/absent when nothing did, which means English.
   *
   * Read from `c.var.locale`, the project's own configured chain. Better Auth must not negotiate a second one: the two
   * ask different signals in different orders, so a page could be Spanish with English refusals on it.
   */
  locale?: string | null;
  /**
   * Audit seam: where `./providerSignInGate` records which refusal it really was. The browser gets one code for an
   * address with an account and one without, so only the trail holds the distinction.
   */
  emit: AuditEmit;
  /**
   * This request's headers, for the `ip` and `user-agent` a refusal row carries. Absent where no request
   * built the instance — the schema baseline, a seed, a unit test. See `./providerSignInGate`.
   */
  requestHeaders?: Headers;
  /**
   * The verification ledger, told what each send was and which mail carries it once the email seam has answered. Absent
   * where no instance will ever send: the schema baseline in `../migrations/pluginTables.ts`.
   */
  ledger?: VerificationLedger;
  /** What a guest's provider sign-in does. Absent where guests are off and where no request built the instance. */
  flow?: GuestFlow;
  /** Keep a native sign-in's identity until the app trades its code. Present only with guests on. */
  holdIdentity?: HoldIdentity;
}

/**
 * The kit's own, as a **tuple** rather than an array. Better Auth infers a composed instance's whole
 * `$Infer` surface from the element types of its `plugins` list, so widening this to
 * `BetterAuthPlugin[]` here would erase the adopter's plugin types one line later, where `makeAuth`
 * spreads the two lists together.
 */
export type KitPlugins = [
  // Widened, and it costs nothing: the translator contributes no endpoints and no `$Infer` surface, so there is no
  // adopter-visible type to erase. Its own return type names an internal `MiddlewareOptions` that cannot be named from
  // here, which fails `makeAuth`'s declaration emit with TS4058.
  BetterAuthPlugin,
  ReturnType<typeof bearer>,
  ReturnType<typeof jwt>,
  ReturnType<typeof magicLink>,
  ReturnType<typeof emailOTP>,
  // Widened for the same reason the translator is: the gate contributes no endpoints, no schema and no
  // `$Infer` surface — it only decorates provider objects the context already holds — so there is no
  // adopter-visible type here to erase.
  BetterAuthPlugin,
];

/**
 * Build the kit's own plugins. **One definition, two readers**: `makeAuth` composes these into the live instance, and
 * the migration builder composes them into the baseline schema it diffs an adopter's plugins against. With two lists,
 * the baseline could claim a table the instance never created, or miss one it did.
 */
export function kitPlugins(deps: KitPluginDeps): KitPlugins {
  const methods = deps.methods ?? ALL_SIGN_IN_METHODS;
  const composed: KitPlugins = [
    /**
     * Better Auth's own refusals, in the reader's language.
     *
     * **First in the list deliberately.** It wraps the error rendering of the plugins registered around it, so anything
     * composed before it answers in English regardless.
     *
     * `getLocale` is the whole integration. The plugin's own `header`/`cookie`/`session` strategies stay unused,
     * because each would be a second negotiation beside the project's.
     */
    i18n({
      translations: authErrorTranslations(),
      detection: ["callback"],
      getLocale: () => deps.locale ?? null,
    }),
    bearer(),
    jwt({ schema: { jwks: { modelName: "pithyAuthJwks" } } }),
    magicLink({
      expiresIn: deps.verificationExpiresIn,
      disableSignUp: deps.disableSignUp,
      /**
       * **The only place that knows whether a message exists**, hence `sendAndRecord`. The endpoint answers `200
       * {"status":true}` whether or not one was made, and the `after` hook that writes `auth/magic_link_sent` cannot
       * see the difference. See `../audit/evidence.ts`.
       */
      sendMagicLink: async ({ email, url, token }, ctx) => {
        await sendAndRecord(deps, { to: email, template: "magicLink", token, url }, ctx);
      },
    }),
    emailOTP({
      otpLength: deps.otpLength,
      expiresIn: deps.verificationExpiresIn,
      disableSignUp: deps.disableSignUp,
      /**
       * **A send can be declined four ways, and none shows on the wire.** Better Auth does not call this for an
       * unregistered address that is not signing up, and answers `200 {"success":true}` so a caller cannot tell it from
       * a registered one. The kit declines any `type` but a sign-in, because no other is a message it sends. The email
       * capability withholds a message to a suppressed address. And an enqueue can fail, which `runInBackgroundOrAwait`
       * only logs.
       *
       * So `sendAndRecord` comes after the early return, and records what `sendEmail` answered.
       */
      sendVerificationOTP: async ({ email, otp, type }, ctx) => {
        if (type !== "sign-in") return;
        await sendAndRecord(deps, { to: email, template: "otp", code: otp }, ctx);
      },
    }),
    /**
     * The provider sign-in gate. **Last in the list deliberately**: `runPluginInit` walks the plugins in order, so its
     * wrap of `getUserInfo` sits outside anything another kit plugin did to the same objects. The adopter's plugins
     * come after it in `makeAuth`; `./providerSignInGate` states what that leaves uncovered.
     */
    providerSignInGate({
      emit: deps.emit,
      headers: deps.requestHeaders,
      flow: deps.flow,
      holdIdentity: deps.holdIdentity,
    }),
  ];
  // Widened as the translator is. Its own route deletes the user row for good, so it stays off: a guest leaves
  // through the kit's lifecycle, like every other account. Its hooks stay out too. They only link accounts, which
  // `../guest/flow.ts` does, and the one after a sign-in looks up the request's old session cookie: when that session
  // has ended, Better Auth clears the cookie the sign-in has just set.
  const { hooks: _linking, ...guest }: BetterAuthPlugin = anonymous({
    disableDeleteAnonymousUser: true,
    schema: { user: { fields: { isAnonymous: "isGuest" } } },
  });
  const absent = new Set<string>([
    ...(methods.magicLink ? [] : ["magic-link"]),
    ...(methods.emailOtp ? [] : ["email-otp"]),
  ]);
  const set = methods.guest ? [...composed, guest, ...(deps.flow ? [heldIdentities(deps.flow)] : [])] : composed;
  if (absent.size === 0) return set as unknown as KitPlugins;
  // The tuple type stays the full set, so a composed instance's type surface still names an email method it left
  // out; the routes are what answer 404.
  return set.filter((plugin) => !absent.has(plugin.id)) as unknown as KitPlugins;
}

/**
 * Hand one message to the email seam and record what the seam answered.
 *
 * **After the await, and the answer rather than the attempt.** A message can be withheld or fail to queue under a 200,
 * and a mark made before the await would record a send that never happened.
 *
 * **A throw is marked and re-thrown, never swallowed.** `/sign-in/magic-link` awaits this callback and answers 500 when
 * it throws, so swallowing would change the response. The recorded reason is {@link SEND_FAULT} and never the error's
 * own text: an audit row is long-lived and queryable, and nobody has vetted a thrown message.
 */
async function sendAndRecord(
  deps: KitPluginDeps,
  message: AuthEmailMessage,
  ctx: { context?: unknown } | undefined,
): Promise<void> {
  const requestContext = ctx?.context;
  const type = message.template === "magicLink" ? "magic_link" : "otp";
  let delivery: AuthEmailDelivery;
  try {
    delivery = await deps.sendEmail(message);
  } catch (error) {
    markMessageDelivery(requestContext, { delivery: "failed", reason: SEND_FAULT });
    // The link exists whether or not its mail does, so the ledger counts it, with no job to join.
    await deps.ledger?.issued(requestContext, { type, email: message.to, emailJobId: null });
    throw error;
  }
  markMessageDelivery(requestContext, delivery);
  // A withheld message has a job too — the suppressed row — and that row is what a reader joins a
  // suppression on, so it is recorded exactly like a queued one.
  await deps.ledger?.issued(requestContext, {
    type,
    email: message.to,
    emailJobId: delivery.delivery === "failed" ? null : (delivery.jobId ?? null),
  });
}
