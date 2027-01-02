// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import { requireControlPlane } from "@pithy-sh/core/src/controlPlane/http/guard";
import { NotFoundError, PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describeRoute } from "@pithy-sh/core/src/http/routeSpec";
import { type InvalidRequestListener, validate } from "@pithy-sh/core/src/http/validation";
import type { Hono } from "hono";
import { getUser } from "../admin/users";
import { AuthAuditActions } from "../audit/actions";
import { emitControlPlaneAction } from "../audit/emit";
import type { AuthWiring } from "../capability";
import { resolveDb } from "../data/binding";
import { handleDatabase } from "../data/tables";
import { listHandleBlocks, unblockHandle } from "../handle/blocks";
import type { HandleSettings } from "../handle/config";
import { resetHandle } from "../handle/reset";
import { findByHandle } from "../handle/store";
import { auditedLifecycleCall } from "../lifecycle/audited";
import { requirePresent } from "../lifecycle/transitions";
import { type Ctx, context, controlPlaneCaller, lifecycleCall, recordRefusedBody, refusedReason } from "./adminRoutes";
import { AUTH_HANDLES_MODERATE_SCOPE, AUTH_USERS_READ_SCOPE } from "./guards";
import {
  AdminHandleBlocksResponse,
  AdminHandleLookupResponse,
  AdminHandleResetResponse,
  AdminHandleUnblockResponse,
} from "./responses";
import {
  AdminLookupHandleBody,
  ListHandleBlocksQuery,
  ResetHandleBody,
  UnblockHandleBody,
  UserIdParam,
} from "./schemas";
import { handleBlockView, userView } from "./views";

/** Records a refused unblock body as `denied`, with its reason and never the handle it asked for. */
const recordRefusedUnblock: InvalidRequestListener = async (c: Ctx, error, body) => {
  const caller = controlPlaneCaller(c);
  await emitControlPlaneAction(c.var.emit, {
    action: AuthAuditActions.adminHandleUnblocked,
    subject: caller.subject,
    connectionId: caller.connectionId,
    resourceType: "handle",
    outcome: "denied",
    ...context(c),
    metadata: {
      reason: refusedReason(body),
      changed: false,
      // A body that is not JSON is refused by Hono, whose error has no code. The client sees this one.
      code: error instanceof PithyError ? error.payload.code : "validation/invalid_input",
    },
  });
};

/**
 * The control-plane handle routes, mounted under `auth({ handles })` ahead of Better Auth's catch-all. `adminRoutes.ts`
 * states the rules they share with the rest of the admin surface: the gate first, then the validators.
 *
 *   POST {base}/admin/handles/lookup              auth:users:read        json:  AdminLookupHandleBody
 *   GET  {base}/admin/handles/blocks              auth:users:read        query: ListHandleBlocksQuery
 *   POST {base}/admin/handles/unblock             auth:handles:moderate  json:  UnblockHandleBody
 *   POST {base}/admin/users/:userId/handle/reset  auth:handles:moderate  param + json: ResetHandleBody
 */
export function registerHandleAdminRoutes(
  wiring: AuthWiring,
  settings: HandleSettings,
): (app: Hono<PithyHonoEnv>) => void {
  const base = wiring.config.basePath;
  const database = (c: Ctx) => {
    const d1 = resolveDb(c.env, wiring.config.database);
    return { d1, db: handleDatabase(d1) };
  };
  return (app) => {
    app.post(
      `${base}/admin/handles/lookup`,
      describeRoute({
        summary: "Find the user who shows a handle.",
        description:
          "Folds case and the ASCII look-alikes, as uniqueness does, so a handle copied out of a report finds its player. A handle nobody shows, a held or blocked one included, is 404 `core/not_found`. The handle travels in the body, because a URL is written to every request log. Audited as a listing that searched, never with the handle. Read-only.",
        verification: "control-plane",
        scopes: [AUTH_USERS_READ_SCOPE],
        responses: { 200: AdminHandleLookupResponse },
      }),
      requireControlPlane(AUTH_USERS_READ_SCOPE),
      validate("json", AdminLookupHandleBody),
      async (c) => {
        const caller = controlPlaneCaller(c);
        const { db } = database(c);
        const found = await findByHandle(db, c.req.valid("json").handle);
        const user = found && (await getUser(db, found.userId));
        await emitControlPlaneAction(c.var.emit, {
          action: AuthAuditActions.adminUsersListed,
          subject: caller.subject,
          connectionId: caller.connectionId,
          resourceType: "user",
          resourceId: user?.id ?? null,
          ...context(c),
          metadata: { searched: true, by: "handle", returned: user ? 1 : 0 },
        });
        if (!found || !user) {
          throw new NotFoundError({ message: "No one has that handle.", detail: "admin handle lookup missed" });
        }
        return c.json({
          user: userView(user, new Date()),
          handle: found.handle,
        } satisfies AdminHandleLookupResponse);
      },
    );

    app.get(
      `${base}/admin/handles/blocks`,
      describeRoute({
        summary: "Page through the blocked handles, newest first, each with why it was blocked.",
        verification: "control-plane",
        scopes: [AUTH_USERS_READ_SCOPE],
        responses: { 200: AdminHandleBlocksResponse },
      }),
      requireControlPlane(AUTH_USERS_READ_SCOPE),
      validate("query", ListHandleBlocksQuery),
      async (c) => {
        const caller = controlPlaneCaller(c);
        const page = await listHandleBlocks(database(c).db, c.req.valid("query"));
        await emitControlPlaneAction(c.var.emit, {
          action: AuthAuditActions.adminHandleBlocksListed,
          subject: caller.subject,
          connectionId: caller.connectionId,
          resourceType: "handle",
          ...context(c),
          metadata: { returned: page.items.length },
        });
        return c.json({
          blocks: page.items.map(handleBlockView),
          nextCursor: page.nextCursor,
        } satisfies AdminHandleBlocksResponse);
      },
    );

    app.post(
      `${base}/admin/handles/unblock`,
      describeRoute({
        summary: "Unblock a handle, with a reason, so anyone can take it again.",
        description:
          "Folds case and the ASCII look-alikes, as the block does. A handle that is not blocked is `unchanged`. It is not given back to anyone.",
        verification: "control-plane",
        scopes: [AUTH_HANDLES_MODERATE_SCOPE],
        responses: { 200: AdminHandleUnblockResponse },
      }),
      requireControlPlane(AUTH_HANDLES_MODERATE_SCOPE),
      validate("json", UnblockHandleBody, recordRefusedUnblock),
      async (c) => {
        const { handle, reason } = c.req.valid("json");
        const caller = controlPlaneCaller(c);
        const lifted = await unblockHandle(database(c).db, handle);
        await emitControlPlaneAction(c.var.emit, {
          action: AuthAuditActions.adminHandleUnblocked,
          subject: caller.subject,
          connectionId: caller.connectionId,
          resourceType: "handle",
          // Only a handle that was blocked: anything else is whatever the operator typed.
          resourceId: lifted?.folded ?? null,
          ...context(c),
          metadata: { reason, changed: lifted !== null },
        });
        return c.json({
          handle: lifted?.handle ?? handle,
          outcome: lifted ? "unblocked" : "unchanged",
        } satisfies AdminHandleUnblockResponse);
      },
    );

    app.post(
      `${base}/admin/users/:userId/handle/reset`,
      describeRoute({
        summary: "Replace one user's handle with a random one and block the old one, with a reason.",
        description:
          "For an abusive handle. The user gets a random handle, such as `player-4821`, and can change it at once: the reset clears any cooldown, and the change after that one waits it out. The old handle, and every handle that folds to the same form, is blocked for everyone until an operator unblocks it. The body names the handle being reset, exactly as the user shows it: one they have changed since is `auth/handle_changed` and nothing changes. A user with no handle is `auth/handle_not_set`, and an unknown one is `core/not_found`. All of it is one transaction.",
        verification: "control-plane",
        scopes: [AUTH_HANDLES_MODERATE_SCOPE],
        responses: { 200: AdminHandleResetResponse },
      }),
      requireControlPlane(AUTH_HANDLES_MODERATE_SCOPE),
      validate("param", UserIdParam),
      validate("json", ResetHandleBody, recordRefusedBody(AuthAuditActions.adminHandleReset)),
      async (c) => {
        const { userId } = c.req.valid("param");
        const { handle, reason } = c.req.valid("json");
        const caller = controlPlaneCaller(c);
        const call = lifecycleCall(c, wiring, caller, userId, reason);
        const { d1, db } = database(c);

        const replaced = await auditedLifecycleCall(
          c.var.emit,
          { action: AuthAuditActions.adminHandleReset, ...call.audit },
          async () => {
            await requirePresent(db, userId);
            return resetHandle(db, d1, { userId, handle, reason, settings, now: new Date() });
          },
          () => false,
        );

        // Never the old handle: this event names the user, and the block that holds the handle names nobody.
        await emitControlPlaneAction(c.var.emit, {
          action: AuthAuditActions.adminHandleReset,
          subject: caller.subject,
          connectionId: caller.connectionId,
          resourceType: "user",
          resourceId: userId,
          ...context(c),
          metadata: { reason, changed: true },
        });
        return c.json({ userId, handle: replaced.handle, blocked: handle } satisfies AdminHandleResetResponse);
      },
    );
  };
}
