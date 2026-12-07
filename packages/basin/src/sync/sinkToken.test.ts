// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, it } from "vitest";
import { BasinError } from "../error";
import { type FakeReply, fakeFetch } from "../testing/fakeFetch";
import { ACCOUNT } from "../testing/probe";
import { verifySinkToken } from "./sinkToken";

const ACCOUNT_VERIFY = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/tokens/verify`;
const USER_VERIFY = "https://api.cloudflare.com/client/v4/user/tokens/verify";

const verified = (status: string, extra: Record<string, unknown> = {}): FakeReply => ({
  json: {
    success: true,
    errors: [],
    messages: [{ code: 10000, message: "This API Token is valid and active", type: null }],
    result: { id: "ed17574386854bf78a67040be0a770b0", status, ...extra },
  },
});
const invalid: FakeReply = {
  status: 401,
  json: { success: false, errors: [{ code: 1000, message: "Invalid API Token" }], messages: [], result: null },
};

function account(accountReply: FakeReply, userReply: FakeReply) {
  return fakeFetch(
    { method: "GET", url: ACCOUNT_VERIFY, reply: accountReply },
    { method: "GET", url: USER_VERIFY, reply: userReply },
  );
}

async function refusal(promise: Promise<unknown>): Promise<BasinError> {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(BasinError);
  return error as BasinError;
}

describe("verifySinkToken", () => {
  it("accepts a token the account endpoint reports active, and asks nothing more", async () => {
    const fake = account(verified("active"), invalid);
    await verifySinkToken({ accountId: ACCOUNT, token: "sink-token", fetch: fake.fetch });
    expect(fake.requests.map((request) => request.url)).toEqual([ACCOUNT_VERIFY]);
    expect(fake.requests[0]?.headers.authorization).toBe("Bearer sink-token");
  });

  it("accepts a token the user endpoint reports active once the account endpoint refuses it", async () => {
    const fake = account(invalid, verified("active"));
    await verifySinkToken({ accountId: ACCOUNT, token: "sink-token", fetch: fake.fetch });
    expect(fake.requests.map((request) => request.url)).toEqual([ACCOUNT_VERIFY, USER_VERIFY]);
    expect(fake.requests[1]?.headers.authorization).toBe("Bearer sink-token");
  });

  it("refuses a token neither endpoint accepts, such as an OAuth login, and says why it must be permanent", async () => {
    const fake = account(invalid, invalid);
    const error = await refusal(verifySinkToken({ accountId: ACCOUNT, token: "oauth-login", fetch: fake.fetch }));
    expect(error.kind).toBe("refused");
    expect(error.message).toContain("not an active API token");
    expect(error.message).toContain("keeps the token it was created with for life");
    expect(error.message).toContain("never expires");
    expect(error.message).not.toContain("oauth-login");
    expect(fake.requests).toHaveLength(2);
  });

  it("refuses an expired or revoked API token the same way", async () => {
    for (const [accountReply, userReply] of [
      [verified("expired"), verified("expired")],
      [invalid, verified("disabled")],
      [verified("disabled"), invalid],
    ] as const) {
      const fake = account(accountReply, userReply);
      const error = await refusal(verifySinkToken({ accountId: ACCOUNT, token: "t", fetch: fake.fetch }));
      expect(error.kind).toBe("refused");
      expect(error.message).toContain("not an active API token");
    }
  });

  it("refuses an active token that carries an expiry date, naming it", async () => {
    const fake = account(verified("active", { expires_on: "2027-01-01T00:00:00Z" }), invalid);
    const error = await refusal(verifySinkToken({ accountId: ACCOUNT, token: "t", fetch: fake.fetch }));
    expect(error.kind).toBe("refused");
    expect(error.message).toContain("expires on 2027-01-01T00:00:00Z");
    expect(error.message).toContain("keeps the token it was created with for life");
  });

  it("throws a failure that says nothing about the token, such as a 5xx, as it is", async () => {
    const fake = account({ status: 503, json: { success: false, errors: [{ code: 7000, message: "down" }] } }, invalid);
    const error = await refusal(verifySinkToken({ accountId: ACCOUNT, token: "t", fetch: fake.fetch }));
    expect(error.kind).toBe("edge");
    expect(fake.requests).toHaveLength(1);
  });

  it("throws a rate limit as it is, not as a refusal of the token", async () => {
    const limited: FakeReply = {
      status: 429,
      json: {
        success: false,
        errors: [{ code: 971, message: "Please wait and consider throttling your request speed" }],
      },
    };
    for (const [accountReply, userReply] of [
      [limited, limited],
      [invalid, limited],
    ] as const) {
      const fake = account(accountReply, userReply);
      const error = await refusal(verifySinkToken({ accountId: ACCOUNT, token: "t", fetch: fake.fetch }));
      expect(error.kind).toBe("rate_limited");
      expect(error.status).toBe(429);
      expect(error.message).not.toContain("not an active API token");
    }
  });

  it("reads a 400 from the account endpoint as no verdict there, and asks the user endpoint", async () => {
    const malformed: FakeReply = {
      status: 400,
      json: { success: false, errors: [{ code: 7003, message: "Could not route to /accounts/x/tokens/verify" }] },
    };
    const fake = account(malformed, verified("active"));
    await verifySinkToken({ accountId: ACCOUNT, token: "t", fetch: fake.fetch });
    expect(fake.requests.map((request) => request.url)).toEqual([ACCOUNT_VERIFY, USER_VERIFY]);
  });

  it("throws any other refusal from the user endpoint as it is", async () => {
    const malformed: FakeReply = {
      status: 400,
      json: { success: false, errors: [{ code: 6003, message: "Invalid request headers" }] },
    };
    const fake = account(invalid, malformed);
    const error = await refusal(verifySinkToken({ accountId: ACCOUNT, token: "t", fetch: fake.fetch }));
    expect(error.kind).toBe("rejected");
    expect(error.status).toBe(400);
  });
});
