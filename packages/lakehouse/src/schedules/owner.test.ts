// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import type { MemberLookup, MemberStanding } from "@pithy-sh/core/src/access/acting";
import { describe, expect, test } from "vitest";
import { ownerCheck } from "./owner";

const person = { kind: "person" as const, id: "user-1", onBehalfOf: null };

function standing(answer: MemberStanding) {
  const asked: MemberLookup[] = [];
  return {
    asked,
    resolver: async (_env: Record<string, unknown>, lookup: MemberLookup) => {
      asked.push(lookup);
      return answer;
    },
  };
}

const member = (powers: readonly string[]): MemberStanding => ({
  state: "member",
  acting: { organizationId: "org-1", roleAllows: (power) => powers.includes(power) },
});

describe("ownerCheck", () => {
  test("a person holding the power is allowed, asked in the schedule's organization", async () => {
    const { asked, resolver } = standing(member(["analytics:read"]));
    const check = ownerCheck({ env: {}, standing: resolver });
    expect(await check(person, "org-1", "analytics:read")).toEqual({ allowed: true });
    expect(asked).toEqual([{ userId: "user-1", organizationId: "org-1" }]);
    expect(await check(person, "org-1", "analytics:write")).toEqual({ allowed: false, reason: "owner_lacks_power" });
  });

  test("each refusal pauses with its own reason", async () => {
    const cases = [
      ["not_member", "owner_not_member"],
      ["account_inactive", "owner_inactive"],
      ["organization_inactive", "organization_inactive"],
    ] as const;
    for (const [refusal, reason] of cases) {
      const check = ownerCheck({ env: {}, standing: standing({ state: "refused", reason: refusal }).resolver });
      expect(await check(person, "org-1", "analytics:read")).toEqual({ allowed: false, reason });
    }
  });

  test("an agent acting for a person is checked as that person", async () => {
    const { asked, resolver } = standing(member(["analytics:read"]));
    const check = ownerCheck({ env: {}, standing: resolver });
    expect(await check({ kind: "agent", id: "explorer", onBehalfOf: "user-9" }, "org-1", "analytics:read")).toEqual({
      allowed: true,
    });
    expect(asked[0]?.userId).toBe("user-9");
  });

  test("an agent acting for no one is asked of the agent registry, and revoked without one", async () => {
    const agent = { kind: "agent" as const, id: "nightly", onBehalfOf: null };
    expect(await ownerCheck({ env: {}, standing: undefined })(agent, "org-1", "analytics:read")).toEqual({
      allowed: false,
      reason: "agent_revoked",
    });
    const registry = ownerCheck({
      env: {},
      standing: undefined,
      agentPowers: async (_env, { id }) => (id === "nightly" ? ["analytics:read"] : null),
    });
    expect(await registry(agent, "org-1", "analytics:read")).toEqual({ allowed: true });
    expect(await registry(agent, "org-1", "analytics:write")).toEqual({ allowed: false, reason: "owner_lacks_power" });
    expect(await registry({ ...agent, id: "gone" }, "org-1", "analytics:read")).toEqual({
      allowed: false,
      reason: "agent_revoked",
    });
  });

  test("a person with no member check composed is refused, never allowed", async () => {
    expect(await ownerCheck({ env: {}, standing: undefined })(person, "org-1", "analytics:read")).toEqual({
      allowed: false,
      reason: "owner_not_member",
    });
  });
});
