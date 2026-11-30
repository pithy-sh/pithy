// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import type { D1Database } from "@cloudflare/workers-types";
import { createBackend } from "@pithy-sh/core/src/createBackend";
import { routeRateLimitBinding } from "@pithy-sh/core/src/http/routeRateLimit";
import type { ModerationConfig } from "@pithy-sh/core/src/moderation/config";
import { email } from "@pithy-sh/email/src/capability";
import { secrets } from "@pithy-sh/secrets/src/capability";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { z } from "zod";
import { auth } from "../capability";
import {
  prepareScopedBackend,
  SCOPED_ORIGIN,
  SCOPED_REGISTRY,
  scopedWorkerEnv,
  signInScoped,
} from "../test-utils/scopedBackend";
import { HANDLE_LOOKUP_RATE_LIMIT } from "./handleRoutes";
import { HandleLookupResponse, OwnHandleResponse } from "./responses";

/**
 * The handle routes through a real `auth({ handles: true })`: a real `createBackend`, real D1, a person signed in
 * the way a reader signs in, and the text moderator the Worker composes. Every answer is parsed with the schema a
 * client validates it with, and must parse back to itself.
 */

const LIMITER = routeRateLimitBinding(HANDLE_LOOKUP_RATE_LIMIT);

/** Every key the lookup's limiter was asked about, and whether it should refuse. */
let limited: string[];
let refuse: boolean;

function buildApp(moderation?: ModerationConfig) {
  return createBackend({
    capabilities: [
      secrets({ registry: SCOPED_REGISTRY }),
      email({ fromAddress: "no@reply.test", fromName: "Test", baseUrl: SCOPED_ORIGIN }),
      auth({ baseURL: SCOPED_ORIGIN, basePath: "/auth", trustedOrigins: [SCOPED_ORIGIN], handles: true }),
    ],
    ...(moderation ? { moderation } : {}),
  });
}

function workerEnv(): Record<string, unknown> {
  return {
    ...scopedWorkerEnv(env as unknown as Record<string, unknown>),
    [LIMITER]: {
      limit: async ({ key }: { key: string }) => {
        limited.push(key);
        return { success: !refuse };
      },
    },
  };
}

async function call(
  app: ReturnType<typeof buildApp>,
  method: string,
  path: string,
  options: { token?: string; body?: unknown; ip?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.ip) headers["cf-connecting-ip"] = options.ip;
  return app.request(
    path,
    { method, headers, ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) },
    workerEnv(),
  );
}

async function conforming<Schema extends z.ZodType>(res: Response, schema: Schema): Promise<z.output<Schema>> {
  const body: unknown = await res.json();
  expect(schema.parse(body)).toEqual(body);
  return body as z.output<Schema>;
}

async function refusal(res: Response): Promise<{ status: number; code: string; params?: unknown }> {
  const body = (await res.json()) as { error: { code: string; params?: unknown } };
  return { status: res.status, code: body.error.code, ...(body.error.params ? { params: body.error.params } : {}) };
}

let ada: { token: string; userId: string };
let grace: { token: string; userId: string };

beforeEach(async () => {
  limited = [];
  refuse = false;
  await prepareScopedBackend(env, [], { handles: true });
  ada = await signInScoped(env.DB as unknown as D1Database, "ada@test.com");
  grace = await signInScoped(env.DB as unknown as D1Database, "grace@test.com");
});

afterEach(() => {
  resetSharedSecrets();
});

describe("the caller's own handle", () => {
  test("needs a signed-in caller", async () => {
    const app = buildApp();
    expect((await call(app, "GET", "/auth/handle")).status).toBe(401);
    expect((await call(app, "PUT", "/auth/handle", { body: { handle: "Ada" } })).status).toBe(401);
  });

  test("is null until set, then reads back as typed", async () => {
    const app = buildApp();
    expect(await conforming(await call(app, "GET", "/auth/handle", { token: ada.token }), OwnHandleResponse)).toEqual({
      handle: null,
      changeableAt: null,
    });
    const set = await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Ada_Lovelace" } });
    expect(set.status).toBe(200);
    expect(await conforming(set, OwnHandleResponse)).toEqual({ handle: "Ada_Lovelace", changeableAt: null });
    expect(await conforming(await call(app, "GET", "/auth/handle", { token: ada.token }), OwnHandleResponse)).toEqual({
      handle: "Ada_Lovelace",
      changeableAt: null,
    });
  });

  test("is refused with a code naming the rule it broke", async () => {
    const app = buildApp();
    expect(await refusal(await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "ab" } }))).toEqual(
      {
        status: 400,
        code: "auth/handle_length",
        params: { minLength: 3, maxLength: 20 },
      },
    );
    expect(
      await refusal(await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "ada lovelace" } })),
    ).toEqual({ status: 400, code: "auth/handle_charset" });
  });

  test("cannot take a handle another account holds in another case or look-alike", async () => {
    const app = buildApp();
    await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "B0b" } });
    expect(
      await refusal(await call(app, "PUT", "/auth/handle", { token: grace.token, body: { handle: "bob" } })),
    ).toEqual({ status: 409, code: "auth/handle_taken" });
  });

  test("a handle the moderator rejects is refused with its reason", async () => {
    const app = buildApp({ words: ["crate"] });
    expect(
      await refusal(await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Crate" } })),
    ).toEqual({ status: 400, code: "auth/handle_rejected", params: { reason: "blocklist" } });
    expect(await conforming(await call(app, "GET", "/auth/handle", { token: ada.token }), OwnHandleResponse)).toEqual({
      handle: null,
      changeableAt: null,
    });
  });

  test("a handle the moderator holds for review is not set, and answers its own code", async () => {
    const seen: string[] = [];
    const app = buildApp({
      moderator: {
        check: async (text, context) => {
          seen.push(`${context}:${text}`);
          return { verdict: "review", reason: "classifier_unsure" };
        },
      },
    });
    expect(
      await refusal(await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Maybe" } })),
    ).toEqual({ status: 400, code: "auth/handle_in_review" });
    expect(seen).toEqual(["handle:Maybe"]);
    expect(await conforming(await call(app, "GET", "/auth/handle", { token: ada.token }), OwnHandleResponse)).toEqual({
      handle: null,
      changeableAt: null,
    });
  });

  test("the first set is free, and a second change inside the cooldown names when it may change", async () => {
    const app = buildApp();
    await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Ada" } });
    const changed = await conforming(
      await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Countess" } }),
      OwnHandleResponse,
    );
    expect(changed.handle).toBe("Countess");
    expect(changed.changeableAt).not.toBeNull();
    const again = await refusal(await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Lady" } }));
    expect(again).toEqual({
      status: 409,
      code: "auth/handle_cooldown",
      params: { changeableAt: changed.changeableAt },
    });
    // The one given up is held for its owner: nobody else may take it, and its owner may take it back.
    expect(
      await refusal(await call(app, "PUT", "/auth/handle", { token: grace.token, body: { handle: "ada" } })),
    ).toEqual({ status: 409, code: "auth/handle_taken" });
    expect((await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Ada" } })).status).toBe(200);
  });
});

describe("the public lookup", () => {
  test("answers the handle on a hit, never an account id, and 404 on a miss", async () => {
    const app = buildApp();
    await call(app, "PUT", "/auth/handle", { token: ada.token, body: { handle: "Ada_Lovelace" } });
    const hit = await call(app, "POST", "/auth/handles/lookup", { body: { handle: "ADA_LOVELACE" } });
    expect(hit.status).toBe(200);
    const text = await hit.clone().text();
    expect(text).not.toContain(ada.userId);
    expect(await conforming(hit, HandleLookupResponse)).toEqual({ handle: "Ada_Lovelace", held: false });
    expect(await refusal(await call(app, "POST", "/auth/handles/lookup", { body: { handle: "nobody" } }))).toEqual({
      status: 404,
      code: "core/not_found",
    });
  });

  test("carries its own rate limit, per client address", async () => {
    const app = buildApp();
    await call(app, "POST", "/auth/handles/lookup", { body: { handle: "nobody" }, ip: "203.0.113.7" });
    expect(limited).toEqual(["POST /auth/handles/lookup ip:203.0.113.7"]);
    refuse = true;
    expect(
      await refusal(await call(app, "POST", "/auth/handles/lookup", { body: { handle: "nobody" }, ip: "203.0.113.7" })),
    ).toEqual({ status: 429, code: "rate_limit/exceeded" });
  });
});
