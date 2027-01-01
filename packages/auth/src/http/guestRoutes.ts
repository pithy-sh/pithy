// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import { describeRoute } from "@pithy-sh/core/src/http/routeSpec";
import { requireSameOrigin } from "@pithy-sh/core/src/http/sameOrigin";
import { validate } from "@pithy-sh/core/src/http/validation";
import type { Context, Hono, MiddlewareHandler } from "hono";
import { z } from "zod";
import type { AuthWiring } from "../capability";
import { guestRequired } from "../guest/errors";
import { GUEST_EMAIL_CONFIRM_PATH, GUEST_EMAIL_REQUEST_PATH } from "../guest/paths";
import { guestSeam } from "../guest/seam";
import { requireAuthUnnarrowed } from "./middleware";
import { GuestEmailConfirmResponse, GuestEmailRequestResponse } from "./responses";
import { GuestEmailConfirmBody, GuestEmailRequestBody } from "./schemas";

type Ctx = Context<PithyHonoEnv>;

/** Runs one Better Auth endpoint for this request, with every check the catch-all makes. */
export type Delegate = (c: Ctx, request: Request) => Promise<Response>;

/** What Better Auth's code sign-in answers, as far as the confirm route reads it. */
const SignedIn = z
  .object({
    token: z.string().describe("The new session's token."),
    user: z
      .object({
        id: z.string().describe("The user id."),
        email: z.string().describe("The user's email."),
        name: z.string().describe("The user's display name."),
      })
      .describe("The user signed in."),
  })
  .describe("Better Auth's answer to a right code.");

/** This request again, aimed at another endpoint under `basePath`, with a JSON body when one is given. */
export function redirected(c: Ctx, wiring: AuthWiring, path: string, body?: unknown): Request {
  const url = new URL(`${wiring.config.basePath}${path}`, c.req.raw.url);
  if (body === undefined) return new Request(url, c.req.raw);
  const headers = new Headers(c.req.raw.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  return new Request(url, { method: "POST", headers, body: JSON.stringify(body) });
}

/** Refuse a caller whose account already has an email. Nothing may merge or delete that account. */
function requireGuest(wiring: AuthWiring): MiddlewareHandler<PithyHonoEnv> {
  return async (c, next) => {
    if ((await guestSeam(c, wiring).caller()) === null) throw guestRequired();
    await next();
  };
}

/**
 * The two routes that put an email on a guest. Each is a guest's own door onto Better Auth's code sign-in, which
 * does the same for a guest who calls it directly.
 */
export function registerGuestRoutes(wiring: AuthWiring, delegate: Delegate): (app: Hono<PithyHonoEnv>) => void {
  return (app) => {
    const base = wiring.config.basePath;
    const csrf = requireSameOrigin();
    app.post(
      `${base}${GUEST_EMAIL_REQUEST_PATH}`,
      describeRoute({
        summary: "Mail a guest a code that proves the email it wants to add.",
        description:
          "For a signed-in guest; an account that has an email is refused with `auth/guest_required`. It answers the same whether or not the address has an account. Gated like the routes that send a sign-in email: by native app attestation in an environment with an attestation block, and by Turnstile when it is composed.",
        verification: ["bearer", "session"],
        responses: { 200: GuestEmailRequestResponse },
      }),
      requireAuthUnnarrowed(),
      csrf,
      requireGuest(wiring),
      validate("json", GuestEmailRequestBody),
      async (c) => {
        const { email } = c.req.valid("json");
        const sent = await delegate(
          c,
          redirected(c, wiring, "/email-otp/send-verification-otp", { email, type: "sign-in" }),
        );
        if (!sent.ok) return sent;
        c.header("cache-control", "no-store");
        return c.json({ requested: true } satisfies GuestEmailRequestResponse);
      },
    );
    app.post(
      `${base}${GUEST_EMAIL_CONFIRM_PATH}`,
      describeRoute({
        summary: "Trade a guest's mailed code for an account with that email.",
        description:
          "An email nobody has goes on the guest, which keeps its user id and is a guest no longer: `added`. An email that belongs to an account signs the device in to that account, runs the app's `mergeGuest` hook and deletes the guest: `joined`. Either way the answer carries a new session token, and the guest's old one stops working. A wrong or expired code is Better Auth's own `INVALID_OTP` or `OTP_EXPIRED`. When the merge fails the answer is `auth/guest_merge_failed`, the guest is kept, and its session still works.",
        verification: ["bearer", "session"],
        responses: { 200: GuestEmailConfirmResponse },
      }),
      requireAuthUnnarrowed(),
      csrf,
      requireGuest(wiring),
      validate("json", GuestEmailConfirmBody),
      async (c) => {
        const { email, code } = c.req.valid("json");
        const guestId = c.var.auth?.userId;
        const answer = await delegate(c, redirected(c, wiring, "/sign-in/email-otp", { email, otp: code }));
        if (!answer.ok) return answer;
        const signedIn = SignedIn.safeParse(await answer.json());
        if (!signedIn.success) throw new InternalError({ detail: "the code sign-in answered without a session" });
        // A web page's session is its cookie, so the one the sign-in set goes back with the answer.
        for (const line of answer.headers.getSetCookie()) c.header("set-cookie", line, { append: true });
        const bearer = answer.headers.get("set-auth-token");
        if (bearer) c.header("set-auth-token", bearer);
        c.header("cache-control", "no-store");
        const { token, user } = signedIn.data;
        return c.json({
          outcome: user.id === guestId ? "added" : "joined",
          token,
          user: { id: user.id, email: user.email, name: user.name },
        } satisfies GuestEmailConfirmResponse);
      },
    );
  };
}
