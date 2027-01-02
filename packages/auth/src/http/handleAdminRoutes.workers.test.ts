// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import type { D1Database } from "@cloudflare/workers-types";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { type Capability, defineCapability } from "@pithy-sh/core/src/capability/capability";
import { controlplane } from "@pithy-sh/core/src/controlPlane/capability";
import { ControlPlaneConnection } from "@pithy-sh/core/src/controlPlane/data/connection";
import { CONTROL_PLANE_CONNECTIONS_TABLE, controlPlaneDatabase } from "@pithy-sh/core/src/controlPlane/data/tables";
import { MANIFEST_READ_SCOPE } from "@pithy-sh/core/src/controlPlane/scope/scope";
import { exportPublicJwk, mintControlPlaneToken } from "@pithy-sh/core/src/controlPlane/token/mint";
import { CONTROL_PLANE_HEADER } from "@pithy-sh/core/src/controlPlane/wire";
import { createBackend } from "@pithy-sh/core/src/createBackend";
import { routeRateLimitBinding } from "@pithy-sh/core/src/http/routeRateLimit";
import { email } from "@pithy-sh/email/src/capability";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { secrets } from "@pithy-sh/secrets/src/capability";
import { resetSharedSecrets } from "@pithy-sh/secrets/src/sharedSecretsStore";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { z } from "zod";
import { auth } from "../capability";
import { handleDatabase } from "../data/tables";
import { HandleSettings } from "../handle/config";
import { MAX_REASON } from "../lifecycle/reason";
import { authPurgeContribution } from "../purge/contribution";
import {
  type ExtraMigrations,
  prepareScopedBackend,
  SCOPED_ORIGIN,
  SCOPED_REGISTRY,
  scopedWorkerEnv,
  signInScoped,
} from "../test-utils/scopedBackend";
import { AUTH_CONTROL_PLANE_SCOPES, AUTH_HANDLES_MODERATE_SCOPE, AUTH_USERS_READ_SCOPE } from "./guards";
import { HANDLE_LOOKUP_RATE_LIMIT } from "./handleRoutes";
import {
  AdminHandleBlocksResponse,
  AdminHandleLookupResponse,
  AdminHandleResetResponse,
  AdminHandleUnblockResponse,
  AdminUserResponse,
  HandleLookupResponse,
  OwnHandleResponse,
} from "./responses";

/**
 * The operator's handle routes through a real `createBackend`: the control-plane seam verifying tokens signed here,
 * real D1, players signed in the way a reader signs in, and the real leaderboard reading handles through the seam.
 * Every answer is parsed with the schema a client validates it with, and must parse back to itself.
 */

const ISSUER = "https://app.pithy.sh";
const CONNECTION_ID = "3f2504e0-4f89-41d3-9a0c-0305e82c3399";
const KEY_ID = "cpk_handles_1";
const OPERATOR = "ops@dashboard.test";

const d1 = env.DB as unknown as D1Database;

let signingKey: CryptoKey;
let emitted: AuditEventInput[];
let ada: { token: string; userId: string };
let grace: { token: string; userId: string };

/** Composed as the app, so it replaces the audit seam, and answers what `c.var.publicIdentity` resolves. */
const probe = defineCapability({
  name: "probe",
  requiredBindings: [],
  middleware: [
    (app) => {
      app.use("*", async (c, next) => {
        c.set("emit", async (event: AuditEventInput) => void emitted.push(event));
        if (c.req.path === "/probe/identity") {
          return c.json(Object.fromEntries(await c.var.publicIdentity.handlesOf([ada.userId, grace.userId])));
        }
        await next();
      });
    },
  ],
});

const beside = (): Capability[] => [
  leaderboard({ boards: [{ key: "b1", direction: "desc" }] }),
  controlplane() as Capability,
];

function migrationsBeside(): ExtraMigrations[] {
  return beside().flatMap((capability) =>
    Object.values(capability.databases ?? {}).map((spec) => ({
      namespace: capability.name,
      order: spec.migrationOrder ?? 0,
      migrations: spec.migrations ?? {},
    })),
  );
}

function buildApp(handles = true) {
  return createBackend({
    capabilities: [
      secrets({ registry: SCOPED_REGISTRY }),
      email({ fromAddress: "no@reply.test", fromName: "Test", baseUrl: SCOPED_ORIGIN }),
      auth({
        baseURL: SCOPED_ORIGIN,
        basePath: "/auth",
        trustedOrigins: [SCOPED_ORIGIN],
        handles,
        resolveScopes: async () => ["leaderboard:submit"],
      }),
      ...beside(),
    ],
    app: probe,
  });
}

function workerEnv(): Record<string, unknown> {
  const seen = new Map<string, string>();
  return {
    ...scopedWorkerEnv(env as unknown as Record<string, unknown>),
    [routeRateLimitBinding(HANDLE_LOOKUP_RATE_LIMIT)]: { limit: async () => ({ success: true }) },
    CONTROL_PLANE: {
      get: async (name: string) => seen.get(name) ?? null,
      put: async (name: string, value: string) => void seen.set(name, value),
    },
  };
}

/** A player's own call. */
async function as(token: string, method: string, path: string, body?: unknown): Promise<Response> {
  return buildApp().request(
    path,
    {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    workerEnv(),
  );
}

/** An operator's call, under one scope. */
async function operator(
  method: string,
  path: string,
  scope: string,
  body?: unknown,
  app = buildApp(),
): Promise<Response> {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const token = await mintControlPlaneToken({
    privateKey: signingKey,
    keyId: KEY_ID,
    issuer: ISSUER,
    connectionId: CONNECTION_ID,
    subject: OPERATOR,
    scope,
    body: payload === undefined ? undefined : new TextEncoder().encode(payload),
  });
  return app.request(
    path,
    { method, headers: { "content-type": "application/json", [CONTROL_PLANE_HEADER]: token }, body: payload },
    workerEnv(),
  );
}

async function conforming<Schema extends z.ZodType>(res: Response, schema: Schema): Promise<z.output<Schema>> {
  expect(res.status).toBe(200);
  const body: unknown = await res.json();
  expect(schema.parse(body)).toEqual(body);
  return body as z.output<Schema>;
}

async function refusal(res: Response): Promise<{ status: number; code: string }> {
  return { status: res.status, code: (await res.json<{ error: { code: string } }>()).error.code };
}

async function grant(scopes: readonly string[]): Promise<void> {
  await env.DB.prepare("delete from pithy_controlplane_connections").run();
  const pair = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  signingKey = pair.privateKey;
  const now = new Date();
  await controlPlaneDatabase(env.DB)
    .insertInto(CONTROL_PLANE_CONNECTIONS_TABLE)
    .values(
      ControlPlaneConnection.encode({
        id: CONNECTION_ID,
        environment: "dev",
        issuer: ISSUER,
        workerUrl: "https://worker.example.test",
        basePath: "/control-plane",
        managementOrigin: null,
        authorizedBy: "ada@example.com",
        actorKind: "dashboard",
        purpose: "The hosted dashboard.",
        scopes: [...scopes],
        keys: [
          {
            keyId: KEY_ID,
            publicKey: await exportPublicJwk(pair.publicKey),
            validFrom: new Date(now.getTime() - 60_000),
            validUntil: null,
            revokedAt: null,
          },
        ],
        createdAt: now,
        updatedAt: now,
      }),
    )
    .execute();
}

const reset = (userId: string, body: unknown, scope: string = AUTH_HANDLES_MODERATE_SCOPE) =>
  operator("POST", `/auth/admin/users/${userId}/handle/reset`, scope, body);
const events = (action: string) => emitted.filter((event) => event.action === action);
const blocks = async () =>
  (await env.DB.prepare("select * from pithy_auth_handle_blocks").all<Record<string, unknown>>()).results;

beforeEach(async () => {
  emitted = [];
  await prepareScopedBackend(env, migrationsBeside(), { handles: true });
  await grant([...AUTH_CONTROL_PLANE_SCOPES, MANIFEST_READ_SCOPE]);
  ada = await signInScoped(d1, "ada@test.com");
  grace = await signInScoped(d1, "grace@test.com");
});

afterEach(() => {
  resetSharedSecrets();
});

describe("POST /auth/admin/users/:userId/handle/reset", () => {
  test("every read of the handle shows the new one, and the player can change it once at once", async () => {
    await as(ada.token, "POST", "/leaderboard/b1", { score: 30 });
    await as(ada.token, "PUT", "/auth/handle", { handle: "Ada" });
    await as(ada.token, "PUT", "/auth/handle", { handle: "Nasty" });

    const view = await conforming(
      await reset(ada.userId, { handle: "Nasty", reason: "A slur." }),
      AdminHandleResetResponse,
    );
    expect(view).toEqual({ userId: ada.userId, handle: expect.stringMatching(/^player-\d+$/), blocked: "Nasty" });

    const own = await conforming(await as(ada.token, "GET", "/auth/handle"), OwnHandleResponse);
    expect(own).toEqual({ handle: view.handle, changeableAt: null });
    expect(await (await as(ada.token, "GET", "/probe/identity")).json()).toEqual({ [ada.userId]: view.handle });
    const top = await as(grace.token, "GET", "/leaderboard/b1/top?include=handle");
    expect((await top.json<{ entries: { handle: string }[] }>()).entries.map((entry) => entry.handle)).toEqual([
      view.handle,
    ]);

    const chosen = await conforming(
      await as(ada.token, "PUT", "/auth/handle", { handle: "Countess" }),
      OwnHandleResponse,
    );
    expect(chosen.changeableAt).not.toBeNull();
    expect(await refusal(await as(ada.token, "PUT", "/auth/handle", { handle: "Lady" }))).toEqual({
      status: 409,
      code: "auth/handle_cooldown",
    });
  });

  test("blocks the old handle for its player and everyone else, and the public lookup calls it held", async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "Nasty" });
    await reset(ada.userId, { handle: "Nasty", reason: "A slur." });
    for (const token of [ada.token, grace.token]) {
      expect(await refusal(await as(token, "PUT", "/auth/handle", { handle: "nAsty" }))).toEqual({
        status: 409,
        code: "auth/handle_taken",
      });
    }
    const looked = await as(grace.token, "POST", "/auth/handles/lookup", { handle: "nasty" });
    expect(await conforming(looked, HandleLookupResponse)).toEqual({ handle: "nasty", held: true });
  });

  test("records the operator, the reason and the user, and never the handle beside them", async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "Nasty" });
    await reset(ada.userId, { handle: "Nasty", reason: "A slur." });
    expect(await blocks()).toEqual([expect.objectContaining({ handle: "Nasty", reason: "A slur." })]);
    expect(events("auth/admin_handle_reset")).toEqual([
      expect.objectContaining({
        outcome: "success",
        actorType: "control-plane",
        actorId: OPERATOR,
        resourceType: "user",
        resourceId: ada.userId,
        metadata: { connectionId: CONNECTION_ID, reason: "A slur.", changed: true },
      }),
    ]);
    expect(JSON.stringify(emitted)).not.toMatch(/nasty/i);
  });

  test("refuses a handle since changed, a user with none and an unknown user, each recorded as denied", async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "Ada" });
    const refused: [string, { status: number; code: string }][] = [
      [ada.userId, { status: 409, code: "auth/handle_changed" }],
      [grace.userId, { status: 409, code: "auth/handle_not_set" }],
      ["nobody", { status: 404, code: "core/not_found" }],
    ];
    for (const [userId, answer] of refused) {
      emitted = [];
      expect(await refusal(await reset(userId, { handle: "Nasty", reason: "A slur." }))).toEqual(answer);
      expect(events("auth/admin_handle_reset")).toEqual([
        expect.objectContaining({
          outcome: "denied",
          resourceId: userId,
          metadata: { connectionId: CONNECTION_ID, reason: "A slur.", changed: false, code: answer.code },
        }),
      ]);
    }
    expect(await blocks()).toEqual([]);
  });

  test("needs a reason, and takes no replacement", async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "Nasty" });
    for (const body of [
      { handle: "Nasty" },
      { handle: "Nasty", reason: " " },
      { handle: "Nasty", reason: "A slur.", replacement: "Daisy" },
    ]) {
      expect(await refusal(await reset(ada.userId, body))).toEqual({ status: 400, code: "validation/invalid_input" });
    }
    expect(events("auth/admin_handle_reset").map((event) => event.outcome)).toEqual(["denied", "denied", "denied"]);
    expect(await blocks()).toEqual([]);
  });

  test("the block outlives the purge of the player's account and names nobody", async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "Nasty" });
    await reset(ada.userId, { handle: "Nasty", reason: "A slur." });
    await authPurgeContribution("DB", [], HandleSettings.parse({})).erase({
      subject: { type: "user", id: ada.userId },
      env: env as unknown as Record<string, unknown>,
    });
    expect(await handleDatabase(d1).selectFrom("pithyAuthHandles").selectAll().execute()).toEqual([]);
    const kept = await blocks();
    expect(kept).toHaveLength(1);
    expect(JSON.stringify(kept)).not.toContain(ada.userId);
    expect((await as(grace.token, "PUT", "/auth/handle", { handle: "Nasty" })).status).toBe(409);
  });
});

describe("the blocked handles", () => {
  beforeEach(async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "Nasty" });
    await reset(ada.userId, { handle: "Nasty", reason: "A slur." });
    emitted = [];
  });

  test("are listed with their reasons, a page at a time, and the read is recorded", async () => {
    await as(grace.token, "PUT", "/auth/handle", { handle: "Rude" });
    await reset(grace.userId, { handle: "Rude", reason: "An insult." });
    const first = await conforming(
      await operator("GET", "/auth/admin/handles/blocks?limit=1", AUTH_USERS_READ_SCOPE),
      AdminHandleBlocksResponse,
    );
    expect(first.blocks).toEqual([{ handle: "Rude", reason: "An insult.", blockedAt: expect.any(String) }]);
    const second = await conforming(
      await operator(
        "GET",
        `/auth/admin/handles/blocks?cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
        AUTH_USERS_READ_SCOPE,
      ),
      AdminHandleBlocksResponse,
    );
    expect(second.blocks.map((block) => block.handle)).toEqual(["Nasty"]);
    expect(events("auth/admin_handle_blocks_listed")).toHaveLength(2);
  });

  test("one is unblocked by any look-alike, recorded with the operator and the reason, and can be taken again", async () => {
    const unblock = () =>
      operator("POST", "/auth/admin/handles/unblock", AUTH_HANDLES_MODERATE_SCOPE, {
        handle: "NASTY",
        reason: "Blocked by mistake.",
      });
    expect(await conforming(await unblock(), AdminHandleUnblockResponse)).toEqual({
      handle: "Nasty",
      outcome: "unblocked",
    });
    expect(await conforming(await unblock(), AdminHandleUnblockResponse)).toEqual({
      handle: "NASTY",
      outcome: "unchanged",
    });
    const event = (resourceId: string | null, changed: boolean) =>
      expect.objectContaining({
        outcome: "success",
        actorId: OPERATOR,
        resourceType: "handle",
        resourceId,
        metadata: { connectionId: CONNECTION_ID, reason: "Blocked by mistake.", changed },
      });
    expect(events("auth/admin_handle_unblocked")).toEqual([event("nasty", true), event(null, false)]);
    expect((await as(grace.token, "PUT", "/auth/handle", { handle: "Nasty" })).status).toBe(200);
  });

  test("unblocking text that is no blocked handle leaves the text off the trail", async () => {
    const res = await operator("POST", "/auth/admin/handles/unblock", AUTH_HANDLES_MODERATE_SCOPE, {
      handle: "ada@example.com",
      reason: "Pasted the wrong thing.",
    });
    expect((await conforming(res, AdminHandleUnblockResponse)).outcome).toBe("unchanged");
    expect(events("auth/admin_handle_unblocked")).toEqual([expect.objectContaining({ resourceId: null })]);
    expect(JSON.stringify(emitted)).not.toContain("ada@");
  });

  test("an unblock whose body is refused is recorded as denied, without the handle, and lifts nothing", async () => {
    const refused: [unknown, string | null][] = [
      [{ handle: "Nasty" }, null],
      [{ handle: 7, reason: "By mistake." }, "By mistake."],
      // No body at all, which is not JSON.
      [undefined, null],
      [{ handle: "Nasty", reason: "x".repeat(5000) }, "x".repeat(MAX_REASON)],
    ];
    for (const [body, reason] of refused) {
      emitted = [];
      expect(
        await refusal(await operator("POST", "/auth/admin/handles/unblock", AUTH_HANDLES_MODERATE_SCOPE, body)),
      ).toEqual({ status: 400, code: "validation/invalid_input" });
      expect(events("auth/admin_handle_unblocked")).toEqual([
        expect.objectContaining({
          outcome: "denied",
          actorId: OPERATOR,
          resourceType: "handle",
          resourceId: null,
          metadata: { connectionId: CONNECTION_ID, reason, changed: false, code: "validation/invalid_input" },
        }),
      ]);
    }
    expect(await blocks()).toHaveLength(1);
  });
});

describe("finding a user by handle", () => {
  test("folds as uniqueness folds, answers the handle as shown, and records no handle", async () => {
    await as(ada.token, "PUT", "/auth/handle", { handle: "B0b" });
    const path = "/auth/admin/handles/lookup";
    const found = await conforming(
      await operator("POST", path, AUTH_USERS_READ_SCOPE, { handle: "bob" }),
      AdminHandleLookupResponse,
    );
    expect(found).toMatchObject({ handle: "B0b", user: { id: ada.userId, email: "ada@test.com" } });
    expect(await refusal(await operator("POST", path, AUTH_USERS_READ_SCOPE, { handle: "nobody" }))).toEqual({
      status: 404,
      code: "core/not_found",
    });
    expect(events("auth/admin_users_listed").map((event) => event.metadata)).toEqual([
      { connectionId: CONNECTION_ID, searched: true, by: "handle", returned: 1 },
      { connectionId: CONNECTION_ID, searched: true, by: "handle", returned: 0 },
    ]);
    expect(JSON.stringify(emitted)).not.toMatch(/b0b|nobody/i);
  });
});

describe("GET /auth/admin/users/:userId", () => {
  const read = async (app?: ReturnType<typeof buildApp>) =>
    conforming(
      await operator("GET", `/auth/admin/users/${ada.userId}`, AUTH_USERS_READ_SCOPE, undefined, app),
      AdminUserResponse,
    );

  test("carries the handle, null for a user with none, and no key with handles off", async () => {
    expect((await read()).handle).toBeNull();
    await as(ada.token, "PUT", "/auth/handle", { handle: "Ada" });
    expect((await read()).handle).toBe("Ada");
    expect(await read(buildApp(false))).not.toHaveProperty("handle");
  });

  test("a handle that could not be read costs the handle and not the page", async () => {
    await env.DB.prepare("drop table pithy_auth_handles").run();
    const body = await read();
    expect(body.user.id).toBe(ada.userId);
    expect(body).not.toHaveProperty("handle");
  });
});

describe("the scopes, and the manifest", () => {
  const ROUTES = [
    ["POST", "/auth/admin/handles/lookup", AUTH_USERS_READ_SCOPE, { handle: "Ada" }],
    ["GET", "/auth/admin/handles/blocks", AUTH_USERS_READ_SCOPE, undefined],
    ["POST", "/auth/admin/handles/unblock", AUTH_HANDLES_MODERATE_SCOPE, { handle: "Ada", reason: "x" }],
    ["POST", "/auth/admin/users/u/handle/reset", AUTH_HANDLES_MODERATE_SCOPE, { handle: "Ada", reason: "x" }],
  ] as const;

  test.each(ROUTES)(
    "%s %s is refused to a connection holding every scope but its own",
    async (method, path, scope, body) => {
      const others = AUTH_CONTROL_PLANE_SCOPES.filter((other) => other !== scope);
      await grant(others);
      for (const other of [scope, ...others]) {
        expect((await operator(method, path, other, body)).status, other).toBe(403);
      }
    },
  );

  const advertised = async (app: ReturnType<typeof buildApp>) => {
    const res = await operator("GET", "/control-plane/manifest", MANIFEST_READ_SCOPE, undefined, app);
    expect(res.status).toBe(200);
    return await res.text();
  };

  test("the manifest names the routes with handles on, and nothing of them with handles off", async () => {
    const on = await advertised(buildApp());
    for (const operation of ["handles.lookup", "handles.blocks.list", "handles.unblock", "users.handle.reset"]) {
      expect(on).toContain(`"${operation}"`);
    }
    expect(on).toContain(AUTH_HANDLES_MODERATE_SCOPE);
    const off = await advertised(buildApp(false));
    expect(off).toContain("users.export");
    expect(off).not.toMatch(/"handles\.|"users\.handle|admin\/handles|handle\/reset/);
  });
});
