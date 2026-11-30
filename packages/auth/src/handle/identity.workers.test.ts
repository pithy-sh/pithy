// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import type { D1Database } from "@cloudflare/workers-types";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { createBackend } from "@pithy-sh/core/src/createBackend";
import { routeRateLimitBinding } from "@pithy-sh/core/src/http/routeRateLimit";
import { email } from "@pithy-sh/email/src/capability";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { secrets } from "@pithy-sh/secrets/src/capability";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { auth } from "../capability";
import { HANDLE_LOOKUP_RATE_LIMIT } from "../http/handleRoutes";
import {
  type ExtraMigrations,
  prepareScopedBackend,
  SCOPED_ORIGIN,
  SCOPED_REGISTRY,
  scopedWorkerEnv,
  signInScoped,
} from "../test-utils/scopedBackend";

/**
 * Auth filling core's `PublicIdentity` seam, read by the real leaderboard: one `createBackend` composing
 * `auth({ handles: true })` and `leaderboard`, real D1, players signed in the way a reader signs in. A handle set
 * through `PUT /auth/handle` comes back beside its entry on `include=handle`, through the seam and nothing else.
 *
 * The Worker's `DB` binding records every statement prepared on it, so the suite also sees the batch the seam reads.
 */

/** Every statement prepared on the Worker's `DB` binding. */
let prepared: string[];

function board(): Capability {
  return leaderboard({ boards: [{ key: "b1", direction: "desc" }] });
}

function boardMigrations(): ExtraMigrations[] {
  return Object.values(board().databases ?? {}).map((spec) => ({
    namespace: "leaderboard",
    order: spec.migrationOrder ?? 0,
    migrations: spec.migrations ?? {},
  }));
}

function buildApp(handles: boolean) {
  return createBackend({
    capabilities: [
      secrets({ registry: SCOPED_REGISTRY }),
      email({ fromAddress: "no@reply.test", fromName: "Test", baseUrl: SCOPED_ORIGIN }),
      auth({
        baseURL: SCOPED_ORIGIN,
        basePath: "/auth",
        trustedOrigins: [SCOPED_ORIGIN],
        handles,
        // Every caller may submit: the scope gate is not what this suite is about.
        resolveScopes: async () => ["leaderboard:submit"],
      }),
      board(),
    ],
  });
}

/** The test database, recording what is prepared on it. */
function recordingBinding(): D1Database {
  const db = env.DB as unknown as D1Database;
  return new Proxy(db, {
    get(target, property) {
      if (property === "prepare") {
        return (query: string) => {
          prepared.push(query);
          return target.prepare(query);
        };
      }
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function call(
  app: ReturnType<typeof buildApp>,
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<Response> {
  return app.request(
    path,
    {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    {
      ...scopedWorkerEnv(env as unknown as Record<string, unknown>, recordingBinding()),
      [routeRateLimitBinding(HANDLE_LOOKUP_RATE_LIMIT)]: { limit: async () => ({ success: true }) },
    },
  );
}

type Entries = { entries: { userId: string; score: number; handle?: string | null }[] };

let ada: { token: string; userId: string };
let grace: { token: string; userId: string };

async function seed(app: ReturnType<typeof buildApp>): Promise<void> {
  expect((await call(app, "POST", "/leaderboard/b1", ada.token, { score: 30 })).status).toBe(201);
  expect((await call(app, "POST", "/leaderboard/b1", grace.token, { score: 10 })).status).toBe(201);
}

afterEach(() => {
  resetSharedSecrets();
});

describe("with handles on", () => {
  beforeEach(async () => {
    prepared = [];
    await prepareScopedBackend(env, boardMigrations(), { handles: true });
    ada = await signInScoped(env.DB as unknown as D1Database, "ada@test.com");
    grace = await signInScoped(env.DB as unknown as D1Database, "grace@test.com");
  });

  test("a handle set through auth comes back beside its entry, and null for a player with none", async () => {
    const app = buildApp(true);
    await seed(app);
    expect((await call(app, "PUT", "/auth/handle", ada.token, { handle: "Ada_Lovelace" })).status).toBe(200);
    prepared = [];

    const top = await call(app, "GET", "/leaderboard/b1/top?include=handle", grace.token);
    expect(top.status).toBe(200);
    const body = await top.json<Entries>();
    expect(body.entries.map(({ userId, handle }) => ({ userId, handle }))).toEqual([
      { userId: ada.userId, handle: "Ada_Lovelace" },
      { userId: grace.userId, handle: null },
    ]);
    // One statement for the whole page.
    expect(prepared.filter((query) => /from "pithy_auth_handles"/.test(query))).toHaveLength(1);

    const own = await call(app, "GET", "/leaderboard/b1/me?include=handle", ada.token);
    expect(await own.json<{ handle?: string | null }>()).toMatchObject({ handle: "Ada_Lovelace" });
  });
});

describe("with handles off", () => {
  beforeEach(async () => {
    prepared = [];
    await prepareScopedBackend(env, boardMigrations());
    ada = await signInScoped(env.DB as unknown as D1Database, "ada@test.com");
    grace = await signInScoped(env.DB as unknown as D1Database, "grace@test.com");
  });

  test("include=handle is not an error, and no entry carries the field", async () => {
    const app = buildApp(false);
    await seed(app);
    const top = await call(app, "GET", "/leaderboard/b1/top?include=handle", ada.token);
    expect(top.status).toBe(200);
    for (const entry of (await top.json<Entries>()).entries) expect(entry).not.toHaveProperty("handle");
    expect(prepared.some((query) => /pithy_auth_handles/.test(query))).toBe(false);
  });
});
