// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { InternalError, NotFoundError } from "@pithy-sh/core/src/error/pithyError";
import type { RouteRateLimit } from "@pithy-sh/core/src/http/routeRateLimit";
import { describeRoute } from "@pithy-sh/core/src/http/routeSpec";
import { requireSameOrigin } from "@pithy-sh/core/src/http/sameOrigin";
import { validate } from "@pithy-sh/core/src/http/validation";
import type { Context, Hono } from "hono";
import type { AuthWiring } from "../capability";
import { resolveDb } from "../data/binding";
import { handleDatabase } from "../data/tables";
import type { HandleSettings } from "../handle/config";
import { lookupHandle, type OwnHandle, readOwnHandle, setHandle } from "../handle/store";
import { HANDLE_PATHS } from "./handlePaths";
import { requireAuthUnnarrowed } from "./middleware";
import { HandleLookupResponse, OwnHandleResponse } from "./responses";
import { LookupHandleBody, SetHandleBody } from "./schemas";

/** How often one client address may look a handle up. */
export const HANDLE_LOOKUP_RATE_LIMIT: RouteRateLimit = { key: "ip", limit: 30, period: 60 };

function view(own: OwnHandle): OwnHandleResponse {
  return { handle: own.handle, changeableAt: own.changeableAt?.toISOString() ?? null };
}

function signedIn(c: Context<PithyHonoEnv>): string {
  const auth = c.var.auth;
  if (!auth) throw new InternalError({ detail: "a handle route ran without requireAuthUnnarrowed()" });
  return auth.userId;
}

/**
 * The handle routes, mounted under `auth({ handles })` ahead of Better Auth's catch-all:
 *
 * | Route                   | Verification   | Input                      |
 * | ----------------------- | -------------- | -------------------------- |
 * | `GET  /handle`          | bearer/session | none                       |
 * | `PUT  /handle`          | bearer/session | json `SetHandleBody`       |
 * | `POST /handles/lookup`  | public         | json `LookupHandleBody`    |
 */
export function registerHandleRoutes(wiring: AuthWiring, settings: HandleSettings): (app: Hono<PithyHonoEnv>) => void {
  const base = wiring.config.basePath;
  const db = (c: Context<PithyHonoEnv>) => {
    const d1 = resolveDb(c.env, wiring.config.database);
    return { d1, db: handleDatabase(d1) };
  };
  return (app) => {
    const csrf = requireSameOrigin();
    app.get(
      `${base}${HANDLE_PATHS.own}`,
      describeRoute({
        summary: "Read the caller's own public handle.",
        verification: ["bearer", "session"],
        responses: { 200: OwnHandleResponse },
      }),
      requireAuthUnnarrowed(),
      async (c) =>
        c.json(view(await readOwnHandle(db(c).db, signedIn(c), settings, new Date())) satisfies OwnHandleResponse),
    );
    app.put(
      `${base}${HANDLE_PATHS.own}`,
      describeRoute({
        summary: "Set the caller's own public handle.",
        description:
          "A handle is letters, digits, `_` and `-`, starts with a letter or a digit, and is 3 to 20 characters unless configured otherwise: `auth/handle_length` and `auth/handle_charset` name the rule it broke. It is unique after folding case and the ASCII look-alikes, so one another account holds, one held after a change or an erasure, or one an operator blocked, is `auth/handle_taken`. The text moderator checks every write: `reject` is `auth/handle_rejected` with the reason in `params.reason`, and `review` is `auth/handle_in_review`, leaving the handle as it was. The first set is free; after it, a handle changes once per cooldown, and a change inside it is `auth/handle_cooldown` with `params.changeableAt`. A handle given up is held for its previous owner for the cooldown, and taking it back is never refused for the cooldown. A take-back holds the handle it gives up for nobody until that hold would have ended, so it cannot be taken back in turn.",
        verification: ["bearer", "session"],
        responses: { 200: OwnHandleResponse },
      }),
      requireAuthUnnarrowed(),
      csrf,
      validate("json", SetHandleBody),
      async (c) => {
        const { d1, db: database } = db(c);
        const own = await setHandle(database, d1, {
          userId: signedIn(c),
          handle: c.req.valid("json").handle,
          settings,
          now: new Date(),
          moderate: (text) => c.var.moderator.check(text, "handle"),
        });
        return c.json(view(own) satisfies OwnHandleResponse);
      },
    );
    app.post(
      `${base}${HANDLE_PATHS.lookup}`,
      describeRoute({
        summary: "Check whether a public handle is taken.",
        description:
          "Folds case and the ASCII look-alikes, as uniqueness does. A hit answers the handle and nothing else, never an account id; a miss is 404 `core/not_found`. Rate limited per client address.",
        verification: ["public"],
        rateLimit: HANDLE_LOOKUP_RATE_LIMIT,
        responses: { 200: HandleLookupResponse },
      }),
      validate("json", LookupHandleBody),
      async (c) => {
        const found = await lookupHandle(db(c).db, c.req.valid("json").handle, new Date());
        if (!found) throw new NotFoundError({ message: "No one has that handle.", detail: "handle lookup missed" });
        return c.json(found satisfies HandleLookupResponse);
      },
    );
  };
}
