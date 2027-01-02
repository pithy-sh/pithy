// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import type { PithyHonoEnv } from "@pithy-sh/core/src/capability/capability";
import type { Context } from "hono";
import { AuthAuditActions } from "../audit/actions";
import { correlation } from "../audit/emit";
import type { AuthWiring } from "../capability";
import { resolveDb } from "../data/binding";
import { authDatabase } from "../data/tables";
import type { HookRuntime } from "../hooks/runtime";
import { requestRuntime } from "../hooks/runtime";
import { lifecycleDeps } from "../lifecycle/request";
import { deleteUser } from "../lifecycle/transitions";
import { isLiveGuest } from "./account";
import { guestMergeFailed } from "./errors";

/** The two accounts of one merge, handed to the app's hook. */
export interface GuestMerge {
  /** The guest about to be deleted. What the app keeps under this id is what to move. */
  readonly guestId: string;
  /** The account the guest joins. Its id is the one the device holds from now on. */
  readonly accountId: string;
}

/**
 * Move what a guest held to the account it joins. Runs before a provider is added to that account, a session opens or
 * anything is deleted, and its failure stops the merge: nothing changes and the caller gets `auth/guest_merge_failed`.
 * It can run more than once for one pair, since a failure after it returns sends the person round again, so it must be
 * safe to repeat.
 */
export type GuestMergeHook<Env = Record<string, unknown>> = (
  merge: GuestMerge,
  d1: D1Database,
  runtime: HookRuntime<Env>,
) => void | Promise<void>;

/** What the auth instance asks of the request about its guest. Built per request, as the instance is. */
export interface GuestSeam {
  /** The guest whose credential this request carries, or null when there is none or it is a full account. */
  caller(): Promise<string | null>;
  /** Run the app's hook. Throws `auth/guest_merge_failed` when it fails. */
  move(merge: GuestMerge): Promise<void>;
  /** Delete the guest, softly. Throws `auth/guest_merge_failed` unless the guest is gone into this same account. */
  retire(merge: GuestMerge): Promise<void>;
  /** Record that a guest gained an email and kept its account. */
  emailAdded(guestId: string): Promise<void>;
}

/** The seam over one request. */
export function guestSeam(c: Context<PithyHonoEnv>, wiring: AuthWiring): GuestSeam {
  const d1 = resolveDb(c.env, wiring.config.database);
  const db = authDatabase(d1);
  const correlated = correlation(c.req.raw.headers);
  const failed = (merge: GuestMerge, step: string, cause: unknown) => {
    c.var.log?.child("auth").error("a guest could not be merged; the guest was kept", {
      guestId: merge.guestId,
      accountId: merge.accountId,
      step,
      reason: cause instanceof Error ? cause.message : String(cause),
    });
    return guestMergeFailed(`guest ${merge.guestId} into ${merge.accountId}: ${step} failed`, cause);
  };
  return {
    caller: async () => {
      const userId = c.var.auth?.userId;
      return userId !== undefined && (await isLiveGuest(db, userId)) ? userId : null;
    },
    move: async (merge) => {
      if (!wiring.mergeGuest) return;
      try {
        await wiring.mergeGuest(merge, d1, requestRuntime(c));
      } catch (cause) {
        throw failed(merge, "mergeGuest", cause);
      }
    },
    retire: async (merge) => {
      try {
        const deleted = await deleteUser(
          lifecycleDeps(c, wiring, { ...correlated, requestId: c.req.header("cf-ray") }),
          {
            userId: merge.guestId,
            actor: { type: "user", id: merge.accountId },
            reason: null,
            mergedInto: merge.accountId,
          },
        );
        if (deleted.changed) return;
        // Somebody else's deletion landed first. The same account's is this merge, done by a request beside it.
        const last = await db
          .selectFrom("pithyAuthUserLifecycle")
          .select("actorId")
          .where("userId", "=", merge.guestId)
          .where("action", "=", "deleted")
          .orderBy("id", "desc")
          .limit(1)
          .executeTakeFirst();
        if (last?.actorId === merge.accountId) return;
      } catch (cause) {
        throw failed(merge, "deletion", cause);
      }
      throw failed(merge, "deletion", "the guest was already deleted");
    },
    emailAdded: async (guestId) => {
      try {
        await c.var.emit({
          action: AuthAuditActions.guestEmailAdded,
          outcome: "success",
          actorType: "user",
          actorId: guestId,
          resourceType: "user",
          resourceId: guestId,
          ...correlated,
        });
      } catch {
        // The email is on the account by now. A trail that cannot be written never undoes what it records.
      }
    },
  };
}
