// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { D1Database } from "@cloudflare/workers-types";
import { authDatabase } from "@pithy-sh/auth/src/data/tables";
import { accountStanding, LifecycleColumns } from "@pithy-sh/auth/src/lifecycle/state";
import type { MemberStanding, MemberStandingResolver } from "@pithy-sh/core/src/access/acting";
import { InternalError } from "@pithy-sh/core/src/error/pithyError";
import { organizationDatabase } from "../data/tables";
import { OrganizationNotFoundError, OrganizationSuspendedError } from "../error/errors";
import type { RoleCatalog } from "../roles/roles";
import { resolveActingIn } from "./acting";

/**
 * The member check for code with no request, over the D1 binding the tenancy tables live in: the person's account
 * first, then the membership and role {@link resolveActingIn} proves for a route that names an organization. A
 * deleted or suspended account, no membership, a deleted organization and a role the catalog does not declare each
 * refuse with the reason, and a suspended organization refuses as inactive. `roleAllows` asks the catalog, exactly as
 * the request seam's does.
 */
export function memberStandingOf<Power extends string, Role extends string>(
  catalog: RoleCatalog<Power, Role>,
  binding = "DB",
): MemberStandingResolver {
  return async (env, lookup): Promise<MemberStanding> => {
    const d1 = env[binding];
    if (typeof d1 !== "object" || d1 === null) {
      throw new InternalError({
        message: "The organization database is not configured.",
        action: `Bind a D1 database named ${binding} in wrangler.jsonc, then redeploy.`,
        detail: `the member-standing check requires a "${binding}" D1 binding; none was present on env`,
      });
    }
    const now = lookup.now ?? new Date();
    const account = await authDatabase(d1 as D1Database)
      .selectFrom("pithyAuthUsers")
      .select(["id", "suspendedAt", "suspendedUntil", "deletedAt", "purgeAfter"])
      .where("id", "=", lookup.userId)
      .executeTakeFirst();
    if (account === undefined) return { state: "refused", reason: "not_member" };
    if (accountStanding(LifecycleColumns.parse(account), now).state !== "active") {
      return { state: "refused", reason: "account_inactive" };
    }
    let acting: Awaited<ReturnType<typeof resolveActingIn<Power, Role>>>;
    try {
      acting = await resolveActingIn(organizationDatabase(d1 as D1Database), catalog, {
        userId: lookup.userId,
        organizationId: lookup.organizationId,
        now,
      });
    } catch (error) {
      if (error instanceof OrganizationSuspendedError) return { state: "refused", reason: "organization_inactive" };
      if (error instanceof OrganizationNotFoundError) return { state: "refused", reason: "not_member" };
      throw error;
    }
    if (acting === null) return { state: "refused", reason: "not_member" };
    const role = acting.role;
    return {
      state: "member",
      acting: {
        organizationId: acting.organizationId,
        roleAllows: (power) =>
          (catalog.powers as readonly string[]).includes(power) && catalog.roleAllows(role, power as Power),
      },
    };
  };
}
