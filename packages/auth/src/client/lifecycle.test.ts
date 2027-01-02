// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { clientError } from "@pithy-sh/core/src/error/client";
import { KitErrorPayload } from "@pithy-sh/core/src/error/payload";
import { describe, expect, test } from "vitest";
import { lifecycleRefusal } from "../lifecycle/state";
import { ACCOUNT_DELETED, ACCOUNT_SUSPENDED, accountRefusal, heldAccount, suspensionOf } from "./lifecycle";

describe("the account refusal codes a screen branches on", () => {
  test("are the kit's own codes, both in the taxonomy at 403", () => {
    const members = KitErrorPayload.options.map((member) => [member.shape.code.value, member.shape.status.value]);
    expect(members).toContainEqual([ACCOUNT_SUSPENDED, 403]);
    expect(members).toContainEqual([ACCOUNT_DELETED, 403]);
  });

  test("accountRefusal names which, and nothing else", () => {
    expect(accountRefusal(ACCOUNT_SUSPENDED)).toBe("suspended");
    expect(accountRefusal(ACCOUNT_DELETED)).toBe("deleted");
    for (const other of [null, undefined, "", "auth/forbidden", "provider_sign_in_refused", "AUTH/ACCOUNT_DELETED"]) {
      expect(accountRefusal(other)).toBeNull();
    }
  });
});

describe("what a refusal says about the suspension", () => {
  const UNTIL = new Date("2030-01-02T03:04:05.000Z");
  /** A suspension's refusal as a client reads it: through the Worker's own constructor and the public projection. */
  function refused(until: Date | null, reason: string | null, guest: boolean) {
    const refusal = lifecycleRefusal("u1", { state: "suspended", until }, reason, guest);
    if (!refusal) throw new Error("expected a refusal");
    return { action: null, ...clientError(refusal.payload) };
  }

  test("is its reason, its end and whether the account is a guest", () => {
    expect(suspensionOf(refused(UNTIL, "Under review.", true))).toEqual({
      guest: true,
      reason: "Under review.",
      suspendedUntil: UNTIL.toISOString(),
    });
    expect(suspensionOf(refused(null, "Under review.", false))).toEqual({
      guest: false,
      reason: "Under review.",
      suspendedUntil: null,
    });
  });

  test("has no reason when nobody wrote one, rather than the kit's stand-in", () => {
    expect(suspensionOf(refused(null, null, true))?.reason).toBeNull();
  });

  test("drops an end that is no date, and is null for any other failure", () => {
    const failure = { code: ACCOUNT_SUSPENDED, message: "No.", action: null, params: { suspendedUntil: "soon" } };
    expect(suspensionOf(failure)).toEqual({ guest: false, reason: "No.", suspendedUntil: null });
    expect(suspensionOf({ code: ACCOUNT_DELETED, message: "No.", action: null })).toBeNull();
  });
});

describe("whose session this device holds", () => {
  const answering = (status: number, body: unknown) => ({
    fetch: async () => ({ ok: status === 200, status, json: async () => body }),
  });
  const refusing = (code: string, params?: Record<string, unknown>) =>
    answering(403, { error: { code, status: 403, message: "Under review.", ...(params ? { params } : {}) } });

  test("a live guest, a live account, and nobody", async () => {
    const guest = { id: "g1", email: "x@anonymous.placeholder.invalid", isAnonymous: true };
    const ada = { id: "u1", email: "ada@example.com" };
    expect(await heldAccount(answering(200, { user: guest }))).toEqual({
      ok: true,
      value: { guest: true, live: true, suspension: null },
    });
    expect(await heldAccount(answering(200, { user: ada }))).toEqual({
      ok: true,
      value: { guest: false, live: true, suspension: null },
    });
    expect(await heldAccount(answering(200, null))).toEqual({
      ok: true,
      value: { guest: false, live: false, suspension: null },
    });
  });

  test("a suspended guest, a suspended account, and a deleted one", async () => {
    expect(await heldAccount(refusing(ACCOUNT_SUSPENDED, { guest: true }))).toMatchObject({
      value: { guest: true, live: false, suspension: { reason: "Under review." } },
    });
    expect(await heldAccount(refusing(ACCOUNT_SUSPENDED))).toMatchObject({
      value: { guest: false, live: false, suspension: { guest: false } },
    });
    expect(await heldAccount(refusing(ACCOUNT_DELETED))).toEqual({
      ok: true,
      value: { guest: false, live: false, suspension: null },
    });
  });

  test("a Worker that cannot say is a failure, never nobody", async () => {
    const offline = async () => {
      throw new TypeError("Network request failed");
    };
    expect(await heldAccount({ fetch: offline })).toMatchObject({ ok: false });
    const broken = answering(503, { error: { code: "core/internal", status: 503, message: "No." } });
    expect(await heldAccount(broken)).toMatchObject({ ok: false, failure: { code: "core/internal" } });
  });
});
