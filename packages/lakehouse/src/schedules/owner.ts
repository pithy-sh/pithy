// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { MemberRefusal, MemberStandingResolver } from "@pithy-sh/core/src/access/acting";
import type { QueryPrincipal } from "../data/identity";
import type { PauseReason } from "../data/schedule";

/** What an owner check found: the owner holds the power, or the reason the schedule pauses. */
export type OwnerStanding = { readonly allowed: true } | { readonly allowed: false; readonly reason: PauseReason };

/** Checks a schedule's owner holds a power in its organization, at the start of a run. */
export type OwnerCheck = (owner: QueryPrincipal, organizationId: string, power: string) => Promise<OwnerStanding>;

/**
 * An agent acting for no one: the powers it holds in an organization, or null when it is revoked or unknown. The
 * adopter's own registry of agents answers it, through `lakehouse({ queries: { agentPowers } })`.
 */
export type AgentPowers = (
  env: Record<string, unknown>,
  agent: { readonly id: string; readonly organizationId: string },
) => Promise<readonly string[] | null>;

const REFUSALS: Readonly<Record<MemberRefusal, PauseReason>> = {
  not_member: "owner_not_member",
  account_inactive: "owner_inactive",
  organization_inactive: "organization_inactive",
};

/**
 * The owner check over the composed member check, the same membership and role catalog a route's power gate asks. A
 * person is checked as themselves, and an agent acting for a person as that person, since the agent's claim grants
 * nothing the person's role does not. An agent acting for no one is checked through `agentPowers`, and with none
 * composed it is refused as revoked: nothing can say it still holds the power.
 */
export function ownerCheck(options: {
  readonly env: Record<string, unknown>;
  readonly standing: MemberStandingResolver | undefined;
  readonly agentPowers?: AgentPowers;
  readonly now?: () => Date;
}): OwnerCheck {
  return async (owner, organizationId, power) => {
    const person = owner.kind === "person" ? owner.id : owner.onBehalfOf;
    if (person === null) {
      const powers = options.agentPowers
        ? await options.agentPowers(options.env, { id: owner.id, organizationId })
        : null;
      if (powers === null) return { allowed: false, reason: "agent_revoked" };
      return powers.includes(power) ? { allowed: true } : { allowed: false, reason: "owner_lacks_power" };
    }
    if (options.standing === undefined) return { allowed: false, reason: "owner_not_member" };
    const found = await options.standing(options.env, {
      userId: person,
      organizationId,
      ...(options.now === undefined ? {} : { now: options.now() }),
    });
    if (found.state === "refused") return { allowed: false, reason: REFUSALS[found.reason] };
    return found.acting.roleAllows(power) ? { allowed: true } : { allowed: false, reason: "owner_lacks_power" };
  };
}
