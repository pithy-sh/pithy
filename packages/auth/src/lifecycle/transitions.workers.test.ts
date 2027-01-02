// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import type { AuditEventInput } from "@pithy-sh/core/src/audit/auditEvent";
import { ConflictError, NotFoundError } from "@pithy-sh/core/src/error/pithyError";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import { forgetRetention, recordRetention } from "@pithy-sh/core/src/retention/composed";
import { resolveRetention } from "@pithy-sh/core/src/retention/policy";
import { email } from "@pithy-sh/email/src/capability";
import { email_0001_init } from "@pithy-sh/email/src/migrations/0001_init";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { AuthConfig } from "../capability";
import { authDatabase } from "../data/tables";
import { UserLifecycleEvent } from "../data/userLifecycle";
import type { HookRuntime } from "../hooks/runtime";
import { AUTH_MIGRATION_ORDER } from "../migrations/0001_init";
import { AUTH_MIGRATIONS } from "../migrations/set";
import { deleteInactiveAccounts, purgeOps } from "../purge/run";
import { inactivityOps } from "../purge/workflow";
import { readLifecycleColumns, suspensionReason } from "./enforce";
import { userErasureReader } from "./erasure";
import { HELD_OPEN, heldExpiry, holdSessions, holdSuspendedGuest, releaseSessions } from "./heldSessions";
import type { UserLifecycleHookEvent, UserLifecycleHooks } from "./hooks";
import { inactiveAccounts, recordActivity } from "./inactivity";
import {
  completePurge,
  deleteUser,
  duePurges,
  type LifecycleDeps,
  mailPurgeComplete,
  purgeAddress,
  purgeSubject,
  recordPurgeFailure,
  recordPurgeStep,
  reinstateUser,
  requirePresent,
  restoreUser,
  suspendUser,
  userPurgeWindowDays,
} from "./transitions";

/**
 * The transitions every lifecycle action is built on. The admin routes and the purge
 * Workflow call these and nothing else, so what is proved here — the columns and the row written together,
 * the audit event, the mail, a hook fired once and only once, a throwing hook that changes nothing — holds
 * for every one of them.
 */

const TABLES = [
  "pithy_auth_accounts",
  "pithy_auth_app_attest_keys",
  "pithy_auth_attestation_challenges",
  "pithy_auth_devices",
  "pithy_auth_jwks",
  "pithy_auth_rate_limit",
  "pithy_auth_rotated_tokens",
  "pithy_auth_sessions",
  "pithy_auth_user_lifecycle",
  "pithy_auth_verification_outcomes",
  "pithy_auth_users",
  "pithy_auth_verifications",
  "pithy_email_jobs",
  "pithy_email_events",
];

const NOW = new Date("2026-10-20T12:00:00.000Z");
const DAY = 86_400_000;
/** No legal hold stands on anybody here; the hold cases are `../purge/run.test.ts`'s. */
const NO_HOLDS = { held: async () => false };
const OPERATOR = { type: "control-plane", id: "connection-1" } as const;

/** Everything a test reads back after a transition. */
interface Harness {
  deps: LifecycleDeps;
  events: AuditEventInput[];
  fired: { hook: keyof UserLifecycleHooks; event: UserLifecycleHookEvent; runtime: HookRuntime }[];
  warnings: string[];
  /** The runtime this harness hands its transitions. */
  runtime: HookRuntime;
}

function harness(
  options: { config?: Parameters<typeof AuthConfig.parse>[0]; hooks?: UserLifecycleHooks; throwing?: boolean } = {},
): Harness {
  const events: AuditEventInput[] = [];
  const fired: Harness["fired"] = [];
  const warnings: string[] = [];
  const record =
    (hook: keyof UserLifecycleHooks) =>
    (event: UserLifecycleHookEvent, _d1: unknown, runtime: HookRuntime): void => {
      fired.push({ hook, event, runtime });
      if (options.throwing) throw new Error(`the adopter's ${hook} broke`);
    };
  const emailCap = email({ fromAddress: "no@reply.test", fromName: "Acme", baseUrl: "http://localhost" });
  const config = AuthConfig.parse({ baseURL: "http://localhost", ...(options.config ?? {}) });
  const log = {
    debug: () => {},
    info: () => {},
    warn: (message: string) => {
      warnings.push(message);
    },
    error: () => {},
    child() {
      return log;
    },
  };
  const runtime: HookRuntime = { env: { ...env, MARKER: "this run" }, waitUntil: () => {} };
  return {
    events,
    fired,
    warnings,
    runtime,
    deps: {
      db: authDatabase(env.DB),
      d1: env.DB,
      emit: async (event) => {
        events.push(event);
      },
      config,
      hooks: options.hooks ?? {
        onUserSuspended: record("onUserSuspended"),
        onUserReinstated: record("onUserReinstated"),
        onUserDeleted: record("onUserDeleted"),
        onUserRestored: record("onUserRestored"),
        onUserPurged: record("onUserPurged"),
      },
      enqueueEmail: (input) => emailCap.enqueue(env, input),
      log,
      now: () => NOW,
      runtime,
    },
  };
}

async function seedUser(id = "u1", locale: string | null = null): Promise<void> {
  await env.DB.prepare(
    "insert into pithy_auth_users (id, name, email, email_verified, locale, created_at, updated_at) values (?, 'Sam', ?, 1, ?, ?, ?)",
  )
    .bind(id, `${id}@test.com`, locale, NOW.toISOString(), NOW.toISOString())
    .run();
}

/** The accounts `duePurges` lists, by id. */
async function dueIds(deps: LifecycleDeps, limit: number): Promise<string[]> {
  return (await duePurges(deps, limit)).map((due) => due.userId);
}

async function history(userId = "u1"): Promise<UserLifecycleEvent[]> {
  const rows = await authDatabase(env.DB)
    .selectFrom("pithyAuthUserLifecycle")
    .selectAll()
    .where("userId", "=", userId)
    .orderBy("id")
    .execute();
  return rows.map((row) => UserLifecycleEvent.parse(row));
}

async function jobs(): Promise<
  { template: string; to: string; payload: Record<string, unknown>; locale: string | null }[]
> {
  const rows = await env.DB.prepare(
    "select template, to_address, payload, locale from pithy_email_jobs order by rowid",
  ).all<{ template: string; to_address: string; payload: string; locale: string | null }>();
  return rows.results.map((row) => ({
    template: row.template,
    to: row.to_address,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
    locale: row.locale,
  }));
}

beforeEach(async () => {
  for (const table of [...TABLES, "pithy_migrations", "pithy_migrations_lock"]) {
    await env.DB.prepare(`drop table if exists ${table}`).run();
  }
  const provider = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: AUTH_MIGRATIONS },
    { database: "app", namespace: "email", order: 200, migrations: { "0001_init": email_0001_init } },
  ]).app;
  if (!provider) throw new Error('expected a provider for database "app"');
  await runMigrations(env.DB, provider);
});

describe("suspendUser", () => {
  test("writes the columns and the row together, emits the audit event, mails, and fires the hook once", async () => {
    await seedUser();
    const h = harness();
    const until = new Date(NOW.getTime() + 7 * DAY);
    const result = await suspendUser(h.deps, {
      userId: "u1",
      actor: OPERATOR,
      reason: "A payment is under review.",
      until,
    });
    expect(result.changed).toBe(true);

    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.suspendedAt?.getTime()).toBe(NOW.getTime());
    expect(columns?.suspendedUntil?.getTime()).toBe(until.getTime());

    const [row] = await history();
    expect(row).toMatchObject({
      action: "suspended",
      actorType: "control-plane",
      actorId: "connection-1",
      reason: "A payment is under review.",
    });
    expect(row?.suspendedUntil?.getTime()).toBe(until.getTime());

    expect(h.events).toEqual([
      expect.objectContaining({
        action: "auth/admin_user_suspended",
        outcome: "success",
        actorType: "control-plane",
        actorId: "connection-1",
        resourceType: "user",
        resourceId: "u1",
      }),
    ]);

    const [job] = await jobs();
    expect(job).toMatchObject({ template: "accountSuspended", to: "u1@test.com" });
    expect(job?.payload).toEqual({ name: "Sam", reason: "A payment is under review.", until: "October 27, 2026" });

    expect(h.fired.map((call) => call.hook)).toEqual(["onUserSuspended"]);
    expect(h.fired[0]?.event).toMatchObject({ userId: "u1", reason: "A payment is under review." });
  });

  test("suspending an account that is already suspended restates the reason and the end", async () => {
    await seedUser();
    const h = harness();
    const first = await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "First." });
    expect(first).toMatchObject({ changed: true, updated: false, mailed: true, suspendedUntil: null });
    expect(first.suspendedAt.getTime()).toBe(NOW.getTime());

    const until = new Date(NOW.getTime() + 3 * DAY);
    const again = await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Second.", until });
    // Not a transition — the account was suspended and still is — but its terms moved, and the call says so.
    expect(again).toMatchObject({ changed: false, updated: true, mailed: true });
    expect(again.suspendedAt.getTime()).toBe(NOW.getTime());
    expect(again.suspendedUntil?.getTime()).toBe(until.getTime());

    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.suspendedAt?.getTime()).toBe(NOW.getTime());
    expect(columns?.suspendedUntil?.getTime()).toBe(until.getTime());
    // A row for the restatement, so the reason the person is shown is the newest one.
    const rows = await history();
    expect(rows.map((row) => [row.action, row.reason])).toEqual([
      ["suspended", "First."],
      ["suspended", "Second."],
    ]);
    expect(rows[1]?.suspendedUntil?.getTime()).toBe(until.getTime());
    expect(await suspensionReason(h.deps.db, "u1")).toBe("Second.");
    // The person is told the new terms; the hook hears transitions only, so it fired once.
    expect((await jobs()).map((job) => job.payload.reason)).toEqual(["First.", "Second."]);
    expect(h.fired).toHaveLength(1);
    expect(h.events.map((event) => event.metadata)).toEqual([
      expect.objectContaining({ updated: false, reason: "First." }),
      expect.objectContaining({ updated: true, reason: "Second.", suspendedUntil: until.toISOString() }),
    ]);
  });

  test("a restatement that loses the race to a reinstatement is a conflict, and writes nothing", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "First." });
    const d1 = new Proxy(env.DB, {
      get(target, key) {
        if (key === "batch") {
          return async (statements: Parameters<typeof target.batch>[0]) => {
            await target.prepare("update pithy_auth_users set suspended_at = null, suspended_until = null").run();
            return await target.batch(statements);
          };
        }
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    await expect(
      suspendUser({ ...h.deps, d1 }, { userId: "u1", actor: OPERATOR, reason: "Second." }),
    ).rejects.toMatchObject({ payload: { code: "core/conflict" } });
    expect((await history()).map((row) => row.reason)).toEqual(["First."]);
    expect(h.events).toHaveLength(1);
  });

  /** A D1 whose first batch lets `before` land first — another request's write, racing this one. */
  function racing(before: () => Promise<unknown>): D1Database {
    let raced = false;
    return new Proxy(env.DB, {
      get(target, key) {
        if (key === "batch") {
          return async (statements: Parameters<typeof target.batch>[0]) => {
            if (!raced) {
              raced = true;
              await before();
            }
            return await target.batch(statements);
          };
        }
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  }

  test("a fresh suspension that loses the race to another suspension restates its terms instead of failing", async () => {
    await seedUser();
    const h = harness();
    const until = new Date(NOW.getTime() + 3 * DAY);
    const d1 = racing(() => suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "First." }));
    const result = await suspendUser({ ...h.deps, d1 }, { userId: "u1", actor: OPERATOR, reason: "Second.", until });
    expect(result).toMatchObject({ changed: false, updated: true, mailed: true });
    expect(result.suspendedAt.getTime()).toBe(NOW.getTime());
    expect(result.suspendedUntil?.getTime()).toBe(until.getTime());
    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.suspendedUntil?.getTime()).toBe(until.getTime());
    expect((await history()).map((row) => row.reason)).toEqual(["First.", "Second."]);
    expect(await suspensionReason(h.deps.db, "u1")).toBe("Second.");
    // The suspension that landed first is the transition; this one only restated it.
    expect(h.fired).toHaveLength(1);
    expect(h.events.map((event) => event.metadata)).toEqual([
      expect.objectContaining({ updated: false, reason: "First." }),
      expect.objectContaining({ updated: true, reason: "Second.", suspendedUntil: until.toISOString() }),
    ]);
  });

  test("a fresh suspension that loses the race to a deletion is a conflict, and writes nothing", async () => {
    await seedUser();
    const h = harness();
    const d1 = racing(() => deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Gone." }));
    await expect(
      suspendUser({ ...h.deps, d1 }, { userId: "u1", actor: OPERATOR, reason: "Review." }),
    ).rejects.toMatchObject({ payload: { code: "core/conflict" } });
    expect((await history()).map((row) => row.action)).toEqual(["deleted"]);
    expect(h.fired.map((entry) => entry.hook)).toEqual(["onUserDeleted"]);
  });

  test("notify: false sends no mail, and says so", async () => {
    await seedUser();
    const h = harness();
    const result = await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review.", notify: false });
    expect(result).toMatchObject({ changed: true, mailed: false });
    expect(await jobs()).toEqual([]);
    expect(h.fired).toHaveLength(1);
  });

  test("with no email capability composed nothing is mailed, and the result does not claim otherwise", async () => {
    await seedUser();
    const h = harness();
    const result = await suspendUser(
      { ...h.deps, enqueueEmail: undefined },
      { userId: "u1", actor: OPERATOR, reason: "x" },
    );
    expect(result.mailed).toBe(false);
  });

  test("the request's correlation and metadata ride on the audit event", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(
      {
        ...h.deps,
        context: { ip: "203.0.113.7", userAgent: "Ops/1", requestId: "ray-1", metadata: { connectionId: "c-1" } },
      },
      { userId: "u1", actor: OPERATOR, reason: "Review." },
    );
    expect(h.events[0]).toMatchObject({
      ip: "203.0.113.7",
      userAgent: "Ops/1",
      requestId: "ray-1",
      metadata: { connectionId: "c-1", reason: "Review." },
    });
  });

  test("a deleted account's conflict names the route that restores it, when the caller gives one", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    const restoreRoute = "POST /auth/admin/users/u1/restore";
    for (const run of [
      () => suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y", restoreRoute }),
      () => reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y", restoreRoute }),
    ]) {
      const refusal = await run().then(
        () => null,
        (error: unknown) => error as { payload: { code: string; message: string; action?: string } },
      );
      expect(refusal?.payload.code).toBe("core/conflict");
      expect(refusal?.payload.message).toContain(restoreRoute);
      expect(refusal?.payload.action).toContain(restoreRoute);
    }
  });

  test("a suspension whose end has passed can be replaced by a new one", async () => {
    await seedUser();
    const h = harness();
    // A suspension that ran out an hour ago, written as the columns stand once its end has passed.
    await env.DB.prepare("update pithy_auth_users set suspended_at = ?, suspended_until = ? where id = 'u1'")
      .bind(NOW.getTime() - 2 * 3_600_000, NOW.getTime() - 3_600_000)
      .run();
    const again = await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Longer." });
    expect(again.changed).toBe(true);
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.suspendedUntil ?? null).toBeNull();
  });

  test("every hook is handed the run's runtime, env and waitUntil, at every transition that fires one", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Cleared." });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Gone." });
    await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Back." });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Gone again." });
    await completePurge(h.deps, { userId: "u1" });
    expect(h.fired.map((call) => call.hook)).toEqual([
      "onUserSuspended",
      "onUserReinstated",
      "onUserDeleted",
      "onUserRestored",
      "onUserDeleted",
      "onUserPurged",
    ]);
    for (const call of h.fired) {
      expect(call.runtime).toBe(h.runtime);
      expect(call.runtime.env).toMatchObject({ MARKER: "this run" });
    }
  });

  test("a two-argument hook still runs, handed the event and the binding", async () => {
    await seedUser();
    const seen: { userId: string; d1: unknown }[] = [];
    const h = harness({
      hooks: {
        onUserSuspended: (event, d1) => {
          seen.push({ userId: event.userId, d1 });
        },
      },
    });
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    expect(seen).toEqual([{ userId: "u1", d1: env.DB }]);
  });

  test("a hook that throws does not fail the transition, and is logged rather than lost", async () => {
    await seedUser();
    const h = harness({ throwing: true });
    const result = await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    expect(result.changed).toBe(true);
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.suspendedAt).toBeInstanceOf(Date);
    expect(await history()).toHaveLength(1);
    expect(h.fired).toHaveLength(1);
    expect(h.warnings.some((message) => message.includes("onUserSuspended"))).toBe(true);
  });

  test("the mail is not sent when the config switches it off", async () => {
    await seedUser();
    const h = harness({ config: { lifecycleEmails: { accountSuspended: false } } });
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    expect(await jobs()).toEqual([]);
    expect(h.fired).toHaveLength(1);
  });

  test("the mail is written in the account's own language, dates included", async () => {
    await seedUser("u1", "es");
    const h = harness();
    await suspendUser(h.deps, {
      userId: "u1",
      actor: OPERATOR,
      reason: "Revisión.",
      until: new Date(NOW.getTime() + 7 * DAY),
    });
    const [job] = await jobs();
    expect(job?.locale).toBe("es");
    expect(job?.payload.until).toBe("27 de octubre de 2026");
  });

  test("an end in the past is refused — that would be a suspension that never held", async () => {
    await seedUser();
    const h = harness();
    await expect(
      suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", until: new Date(NOW.getTime() - 1) }),
    ).rejects.toMatchObject({ payload: { code: "validation/invalid_input" } });
    expect(await history()).toEqual([]);
  });

  test("suspending a deleted account is a conflict, because deletion already shuts it", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    await expect(suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" })).rejects.toMatchObject({
      payload: { code: "core/conflict" },
    });
  });

  test("an account that does not exist is a 404, and nothing is written", async () => {
    const h = harness();
    await expect(suspendUser(h.deps, { userId: "nobody", actor: OPERATOR, reason: "x" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(await history("nobody")).toEqual([]);
    expect(h.fired).toEqual([]);
  });
});

describe("reinstateUser", () => {
  test("clears the suspension, records it, mails, and fires onUserReinstated once", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    const result = await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Cleared." });
    expect(result.changed).toBe(true);
    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.suspendedAt ?? null).toBeNull();
    expect(columns?.suspendedUntil ?? null).toBeNull();
    expect((await history()).map((row) => row.action)).toEqual(["suspended", "reinstated"]);
    expect((await jobs()).map((job) => job.template)).toEqual(["accountSuspended", "accountReinstated"]);
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserSuspended", "onUserReinstated"]);
    expect(h.events.map((event) => event.action)).toEqual(["auth/admin_user_suspended", "auth/admin_user_reinstated"]);
  });

  test("reinstating with notify: false sends no mail, and says so; the default says it did", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review.", notify: false });
    const quiet = await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Cleared.", notify: false });
    expect(quiet).toEqual({ changed: true, mailed: false });
    expect(await jobs()).toEqual([]);

    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Again.", notify: false });
    const loud = await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Cleared." });
    expect(loud).toEqual({ changed: true, mailed: true });
    expect((await jobs()).map((job) => job.template)).toEqual(["accountReinstated"]);
  });

  test("reinstating an account that is not suspended is no transition", async () => {
    await seedUser();
    const h = harness();
    expect((await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" })).changed).toBe(false);
    expect(h.fired).toEqual([]);
    expect(await history()).toEqual([]);
  });

  test("reinstating a suspension that has already run out is no transition: no row, no mail, no hook", async () => {
    await seedUser();
    const h = harness();
    // The columns as they stand an hour after a timed suspension ended. No write expires it, so they stay set.
    await env.DB.prepare("update pithy_auth_users set suspended_at = ?, suspended_until = ? where id = 'u1'")
      .bind(NOW.getTime() - 2 * 3_600_000, NOW.getTime() - 3_600_000)
      .run();
    expect((await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" })).changed).toBe(false);
    expect(await history()).toEqual([]);
    expect(await jobs()).toEqual([]);
    expect(h.fired).toEqual([]);
    expect(h.events).toEqual([]);
  });

  test("reinstating a deleted account is a conflict, and tells nobody they can sign in again", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    await expect(reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" })).rejects.toMatchObject({
      payload: { code: "core/conflict" },
    });
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.suspendedAt).toBeInstanceOf(Date);
    expect((await history()).map((row) => row.action)).toEqual(["suspended", "deleted"]);
    expect((await jobs()).map((job) => job.template)).toEqual(["accountSuspended", "deletionScheduled"]);
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserSuspended", "onUserDeleted"]);
  });
});

describe("the columns and the row are one write", () => {
  /** Make every insert into the history table fail, the way a D1 error between the two statements would. */
  async function breakHistory(): Promise<void> {
    await env.DB.prepare(
      "create trigger pithy_test_history_fails before insert on pithy_auth_user_lifecycle begin select raise(abort, 'history write failed'); end",
    ).run();
  }
  async function mendHistory(): Promise<void> {
    await env.DB.prepare("drop trigger pithy_test_history_fails").run();
  }

  const cases = [
    {
      name: "suspendUser",
      action: "suspended",
      before: async () => {},
      run: (deps: LifecycleDeps) => suspendUser(deps, { userId: "u1", actor: OPERATOR, reason: "Review." }),
      moved: (columns: Awaited<ReturnType<typeof readLifecycleColumns>>) => columns?.suspendedAt instanceof Date,
    },
    {
      name: "reinstateUser",
      action: "reinstated",
      before: async (deps: LifecycleDeps) => {
        await suspendUser(deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
      },
      run: (deps: LifecycleDeps) => reinstateUser(deps, { userId: "u1", actor: OPERATOR, reason: "Cleared." }),
      moved: (columns: Awaited<ReturnType<typeof readLifecycleColumns>>) => (columns?.suspendedAt ?? null) === null,
    },
    {
      name: "deleteUser",
      action: "deleted",
      before: async () => {},
      run: (deps: LifecycleDeps) => deleteUser(deps, { userId: "u1", actor: OPERATOR, reason: "x" }),
      moved: (columns: Awaited<ReturnType<typeof readLifecycleColumns>>) => columns?.deletedAt instanceof Date,
    },
    {
      name: "restoreUser",
      action: "restored",
      before: async (deps: LifecycleDeps) => {
        await deleteUser(deps, { userId: "u1", actor: OPERATOR, reason: "x" });
      },
      run: (deps: LifecycleDeps) => restoreUser(deps, { userId: "u1", actor: OPERATOR, reason: "y" }),
      moved: (columns: Awaited<ReturnType<typeof readLifecycleColumns>>) => (columns?.deletedAt ?? null) === null,
    },
  ] as const;

  for (const each of cases) {
    test(`${each.name}: a failed history write leaves the account where it was, so a retry does the whole transition`, async () => {
      await seedUser();
      const h = harness();
      await each.before(h.deps);
      const firedBefore = h.fired.length;
      const eventsBefore = h.events.length;

      await breakHistory();
      await expect(each.run(h.deps)).rejects.toThrow();
      expect(each.moved(await readLifecycleColumns(h.deps.db, "u1"))).toBe(false);
      expect(h.fired).toHaveLength(firedBefore);
      expect(h.events).toHaveLength(eventsBefore);

      await mendHistory();
      expect((await each.run(h.deps)).changed).toBe(true);
      expect(each.moved(await readLifecycleColumns(h.deps.db, "u1"))).toBe(true);
      expect((await history()).filter((row) => row.action === each.action)).toHaveLength(1);
      expect(h.events).toHaveLength(eventsBefore + 1);
    });
  }

  test("an update that loses the race writes no history row either", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    // Another request lifts the suspension after this one read the account and before its write lands.
    const d1 = new Proxy(env.DB, {
      get(target, key) {
        if (key === "batch") {
          return async (statements: Parameters<typeof target.batch>[0]) => {
            await target.prepare("update pithy_auth_users set suspended_at = null, suspended_until = null").run();
            return await target.batch(statements);
          };
        }
        const value = Reflect.get(target, key, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const result = await reinstateUser({ ...h.deps, d1 }, { userId: "u1", actor: OPERATOR, reason: "Cleared." });
    expect(result.changed).toBe(false);
    expect((await history()).map((row) => row.action)).toEqual(["suspended"]);
    expect((await jobs()).map((job) => job.template)).toEqual(["accountSuspended"]);
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserSuspended"]);
  });
});

describe("deleteUser", () => {
  test("stamps deletedAt and purgeAfter from the retention window, mails the purge date, fires onUserDeleted", async () => {
    await seedUser();
    const h = harness();
    const result = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Asked by email." });
    expect(result).toMatchObject({ changed: true, mailed: true, outcome: "deleted" });
    expect(result.purgeAfter.getTime()).toBe(NOW.getTime() + 30 * DAY);
    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.deletedAt?.getTime()).toBe(NOW.getTime());
    expect(columns?.purgeAfter?.getTime()).toBe(NOW.getTime() + 30 * DAY);
    const [job] = await jobs();
    expect(job).toMatchObject({
      template: "deletionScheduled",
      payload: { name: "Sam", purgeOn: "November 19, 2026" },
    });
    expect(job?.payload).not.toHaveProperty("restoreUrl");
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserDeleted"]);
    expect(h.fired[0]?.event.purgeAfter?.getTime()).toBe(NOW.getTime() + 30 * DAY);
    expect(h.events[0]?.action).toBe("auth/admin_user_soft_deleted");
  });

  test("the window is the configured one", async () => {
    await seedUser();
    const h = harness({ config: { retention: { purgeAfterDays: 7 } } });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.purgeAfter?.getTime()).toBe(NOW.getTime() + 7 * DAY);
  });

  test("the deletion-scheduled mail carries the configured restore path", async () => {
    await seedUser();
    const h = harness({ config: { retention: { restoreUrl: "https://app.example.test/restore" } } });
    await deleteUser(h.deps, { userId: "u1", actor: { type: "user", id: "u1" }, reason: null });
    const [job] = await jobs();
    expect(job?.payload.restoreUrl).toBeDefined();
    expect(String(job?.payload.restoreUrl)).toContain("restore");
  });

  test("notify: false sends no deletion-scheduled mail, and says so", async () => {
    await seedUser();
    const h = harness();
    const result = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", notify: false });
    expect(result.mailed).toBe(false);
    expect(await jobs()).toEqual([]);
  });

  test("the account's own holder deleting it is audited as user_self_deleted, with them as the actor", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: { type: "user", id: "u1" }, reason: null });
    expect(h.events[0]).toMatchObject({ action: "auth/user_self_deleted", actorType: "user", actorId: "u1" });
    expect((await history())[0]).toMatchObject({ action: "deleted", actorType: "user", actorId: "u1", reason: null });
  });

  test("deleting a deleted account is no transition", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    const again = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    expect(again).toMatchObject({ changed: false, outcome: "unchanged", mailed: false });
    expect(again.purgeAfter.getTime()).toBe(NOW.getTime() + 30 * DAY);
    expect(h.fired).toHaveLength(1);
  });
});

describe("deleteUser, merging a guest", () => {
  const ACCOUNT = { type: "user", id: "account-1" } as const;
  const seedGuest = async () => {
    await seedUser();
    await env.DB.prepare("update pithy_auth_users set is_guest = 1 where id = 'u1'").run();
  };

  test("is soft and restorable, audited with both ids, and the hook hears which account took it", async () => {
    await seedGuest();
    const h = harness();
    const result = await deleteUser(h.deps, {
      userId: "u1",
      actor: ACCOUNT,
      reason: null,
      mode: "hard",
      mergedInto: "account-1",
    });
    expect(result).toMatchObject({ changed: true, outcome: "deleted" });
    expect(result.purgeAfter.getTime()).toBe(NOW.getTime() + 30 * DAY);
    expect(h.events).toHaveLength(1);
    expect(h.events[0]).toMatchObject({
      action: "auth/guest_merged",
      actorId: "account-1",
      metadata: { guestId: "u1", mergedInto: "account-1" },
    });
    expect(h.fired.map((call) => [call.hook, call.event.mergedInto])).toEqual([["onUserDeleted", "account-1"]]);
  });

  test("never deletes an account that is no guest, whoever asks", async () => {
    await seedUser();
    const h = harness();
    await expect(
      deleteUser(h.deps, { userId: "u1", actor: ACCOUNT, reason: null, mergedInto: "account-1" }),
    ).rejects.toThrow();
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.deletedAt).toBeNull();
    expect(await history()).toEqual([]);
    expect(h.fired).toEqual([]);
  });
});

describe("a guest's placeholder address", () => {
  test("gets no lifecycle mail, and no purge step is handed it", async () => {
    await seedUser();
    await env.DB.prepare("update pithy_auth_users set email = 'temp-1@guest.invalid', is_guest = 1").run();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    await reinstateUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    expect((await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" })).mailed).toBe(false);
    expect(await jobs()).toEqual([]);
    expect(await purgeAddress(h.deps.db, "u1")).toBeNull();
  });
});

describe("deleteUser, hard", () => {
  test("closes the window now: purgeAfter is the deletion's own instant, audited as a hard deletion", async () => {
    await seedUser();
    const h = harness();
    const result = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Fraud.", mode: "hard" });
    expect(result).toMatchObject({ changed: true, outcome: "deleted", mailed: false });
    expect(result.purgeAfter.getTime()).toBe(NOW.getTime());
    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.deletedAt?.getTime()).toBe(NOW.getTime());
    expect(columns?.purgeAfter?.getTime()).toBe(NOW.getTime());
    expect(h.events.map((event) => event.action)).toEqual(["auth/admin_user_hard_deleted"]);
    expect((await history()).map((row) => [row.action, row.reason])).toEqual([["deleted", "Fraud."]]);
    // Nothing is scheduled, so nothing says it is. The purge sends the deletion-complete mail.
    expect(await jobs()).toEqual([]);
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserDeleted"]);
  });

  test("brings an already-deleted account's purge forward to now, written and audited, with no second hook", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Asked." });
    const result = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Now, please.", mode: "hard" });
    expect(result).toMatchObject({ changed: false, outcome: "brought_forward" });
    expect(result.deletedAt.getTime()).toBe(NOW.getTime());
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.purgeAfter?.getTime()).toBe(NOW.getTime());
    expect(h.events.map((event) => [event.action, event.metadata?.broughtForward])).toEqual([
      ["auth/admin_user_soft_deleted", undefined],
      ["auth/admin_user_hard_deleted", true],
    ]);
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserDeleted"]);
  });

  test("an account already due is unchanged by a second hard deletion", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard" });
    const again = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard" });
    expect(again.outcome).toBe("unchanged");
    expect(h.events).toHaveLength(1);
  });
});

describe("restoreUser", () => {
  test("clears both deletion columns inside the window and records it", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    const result = await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Changed their mind." });
    expect(result).toMatchObject({ changed: true, state: "active" });
    const columns = await readLifecycleColumns(h.deps.db, "u1");
    expect(columns?.deletedAt ?? null).toBeNull();
    expect(columns?.purgeAfter ?? null).toBeNull();
    expect((await history()).map((row) => row.action)).toEqual(["deleted", "restored"]);
    expect(h.events.map((event) => event.action)).toEqual(["auth/admin_user_soft_deleted", "auth/admin_user_restored"]);
  });

  test("fires onUserRestored once, after the deletion's hook, with the actor, the reason and when", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Changed their mind." });
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserDeleted", "onUserRestored"]);
    expect(h.fired[1]?.event).toEqual({ userId: "u1", actor: OPERATOR, reason: "Changed their mind.", at: NOW });
    expect(h.fired[1]?.runtime).toBe(h.runtime);
  });

  test("a second restore of the same account fires nothing more", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" });
    expect((await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" })).changed).toBe(false);
    expect(h.fired.filter((call) => call.hook === "onUserRestored")).toHaveLength(1);
  });

  test("an onUserRestored that throws is logged, and the restore stands", async () => {
    await seedUser();
    const h = harness({ throwing: true });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    const result = await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" });
    expect(result).toMatchObject({ changed: true, state: "active" });
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.deletedAt ?? null).toBeNull();
    expect((await history()).map((row) => row.action)).toEqual(["deleted", "restored"]);
    expect(h.warnings.some((message) => message.includes("onUserRestored"))).toBe(true);
  });

  test("restoring a deleted account that was suspended leaves it suspended, and says so", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Review." });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    expect((await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" })).state).toBe("suspended");
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.suspendedAt).toBeInstanceOf(Date);
  });

  test("restoring an account that is not deleted is no transition", async () => {
    await seedUser();
    const h = harness();
    expect(await restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" })).toMatchObject({
      changed: false,
      state: "active",
    });
    expect(await history()).toEqual([]);
    expect(h.fired).toEqual([]);
  });

  test("once the window has closed it is a conflict, and nothing is written", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard" });
    await expect(restoreUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "y" })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.deletedAt).toBeInstanceOf(Date);
    expect((await history()).map((row) => row.action)).toEqual(["deleted"]);
  });

  /**
   * A clock that reads `first` once and `after` from then on: a restore that read the time, and a window that
   * closed before its statement ran. A restore guarded by the first reading lands after the purge's `due` check
   * passed, and the purge erases an account the restore reported back.
   */
  const moving = (first: number, after: number) => {
    let reads = 0;
    return () => new Date(NOW.getTime() + (reads++ === 0 ? first : after));
  };

  test("a window that closes while the restore is in flight is a conflict, and the purge still finds it due", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    const closes = 30 * DAY;
    const restoring = { ...h.deps, now: moving(closes - 1, closes + 1) };
    const refusal = await restoreUser(restoring, { userId: "u1", actor: OPERATOR, reason: "y" }).catch((e) => e);
    expect(refusal).toBeInstanceOf(ConflictError);
    expect((refusal as ConflictError).payload.message).toMatch(/purge window closed on/);
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.deletedAt).toBeInstanceOf(Date);
    expect((await history()).map((row) => row.action)).toEqual(["deleted"]);
    expect(h.events.map((event) => event.action)).toEqual(["auth/admin_user_soft_deleted"]);
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserDeleted"]);
    const later = { ...h.deps, now: () => new Date(NOW.getTime() + closes + 1) };
    expect((await purgeSubject(later, "u1")).state).toBe("due");
  });

  test("a hard deletion that brings the purge forward while the restore is in flight wins", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    // The operator brings the purge forward to NOW + 10; the restore read the time at NOW + 5, before it did.
    const forward = { ...h.deps, now: () => new Date(NOW.getTime() + 10) };
    await deleteUser(forward, { userId: "u1", actor: OPERATOR, reason: "now", mode: "hard" });
    const restoring = { ...h.deps, now: moving(5, 20) };
    await expect(restoreUser(restoring, { userId: "u1", actor: OPERATOR, reason: "y" })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect((await readLifecycleColumns(h.deps.db, "u1"))?.purgeAfter?.getTime()).toBe(NOW.getTime() + 10);
    expect((await history()).map((row) => row.action)).toEqual(["deleted", "deleted"]);
    expect((await purgeSubject({ ...h.deps, now: () => new Date(NOW.getTime() + 20) }, "u1")).state).toBe("due");
  });

  test("on the system clock, the guard is the database's own time when the statement runs", async () => {
    await seedUser("open");
    await seedUser("closed");
    const h = harness();
    const system = { ...h.deps, now: undefined };
    await deleteUser(system, { userId: "open", actor: OPERATOR, reason: "x" });
    await deleteUser(system, { userId: "closed", actor: OPERATOR, reason: "x" });
    // Closed a second ago, by the database's clock and the Worker's alike.
    await env.DB.prepare("update pithy_auth_users set purge_after = ? where id = 'closed'")
      .bind(Date.now() - 1000)
      .run();
    expect((await purgeSubject(system, "open")).state).toBe("not_due");
    expect((await purgeSubject(system, "closed")).state).toBe("due");
    await expect(restoreUser(system, { userId: "closed", actor: OPERATOR, reason: "y" })).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(await restoreUser(system, { userId: "open", actor: OPERATOR, reason: "y" })).toMatchObject({
      changed: true,
    });
  });

  test("an id that never existed is a plain 404", async () => {
    const h = harness();
    await expect(restoreUser(h.deps, { userId: "gone", actor: OPERATOR, reason: "x" })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  test("after the purge it is a 404 whose action says the data is gone", async () => {
    const h = harness();
    await completePurge(h.deps, { userId: "gone" });
    const refusal = await restoreUser(h.deps, { userId: "gone", actor: OPERATOR, reason: "x" }).catch((e) => e);
    expect(refusal).toBeInstanceOf(NotFoundError);
    expect((refusal as NotFoundError).payload.action).toMatch(/purged on 2026-10-20.*data is gone/);
    await expect(requirePresent(h.deps.db, "gone")).rejects.toThrow(NotFoundError);
    const export404 = await requirePresent(h.deps.db, "gone").catch((e) => e);
    expect((export404 as NotFoundError).payload.action).toMatch(/data is gone/);
  });
});

describe("the purge's records", () => {
  test("recordPurgeStep writes one row naming the capability whose rows went, and what it erased", async () => {
    const h = harness();
    await recordPurgeStep(h.deps, { userId: "u1", step: "media", summary: "Deletes the user's uploads." });
    expect((await history())[0]).toMatchObject({
      action: "purge_step",
      actorType: "system",
      step: "media",
      reason: "Deletes the user's uploads.",
    });
  });

  test("recordPurgeStep with retained writes purge_retained, its reason the basis, so a kept step never reads as erased", async () => {
    const h = harness();
    await recordPurgeStep(h.deps, { userId: "u1", step: "payments", summary: "Kept for tax records.", retained: true });
    expect(await history()).toEqual([
      expect.objectContaining({ action: "purge_retained", step: "payments", reason: "Kept for tax records." }),
    ]);
  });

  test("a retained step records the catalog key its basis translates through, and the erasure reader hands it on", async () => {
    const h = harness();
    await recordPurgeStep(h.deps, {
      userId: "u1",
      step: "payments",
      summary: "Kept for tax records.",
      retained: true,
      basisKey: "payments/purge.retained",
    });
    await purgeOps(h.deps, NO_HOLDS).recordRetained("u1", "audit", { basis: "Kept as the record." });
    await recordPurgeStep(h.deps, { userId: "u1", step: "media", summary: "Deletes uploads.", basisKey: "media/x" });
    expect((await history()).map((row) => [row.action, row.step, row.basisKey])).toEqual([
      ["purge_retained", "payments", "payments/purge.retained"],
      ["purge_retained", "audit", null],
      ["purge_step", "media", null],
    ]);
    const read = await userErasureReader(h.deps.db).history(["u1"]);
    expect(read.map((row) => row.basisKey)).toEqual(["payments/purge.retained", null, null]);
  });

  test("mailPurgeComplete mails the address it is handed, in the account's language", async () => {
    // The purge Workflow captures the address before its steps erase it and hands it here, before
    // auth's own step erases the row the address lives on.
    const h = harness();
    const result = await mailPurgeComplete(h.deps, {
      recipient: { email: "u1@test.com", name: "Sam", locale: null },
    });
    expect(result.mailed).toBe(true);
    const [job] = await jobs();
    expect(job).toMatchObject({
      template: "deletionComplete",
      to: "u1@test.com",
      payload: { purgedOn: "October 20, 2026" },
    });
  });

  test("mailPurgeComplete sends nothing for notify: false, or when the config turns it off", async () => {
    const recipient = { email: "u1@test.com", name: null, locale: null };
    expect((await mailPurgeComplete(harness().deps, { recipient, notify: false })).mailed).toBe(false);
    const off = harness({ config: { lifecycleEmails: { deletionComplete: false } } });
    expect((await mailPurgeComplete(off.deps, { recipient })).mailed).toBe(false);
    expect(await jobs()).toEqual([]);
  });

  test("completePurge records, audits as system, and fires onUserPurged", async () => {
    const h = harness();
    const result = await completePurge(h.deps, { userId: "u1" });
    expect(result.changed).toBe(true);
    expect((await history())[0]).toMatchObject({ action: "purged", actorType: "system" });
    expect(h.events[0]).toMatchObject({ action: "auth/admin_user_purged", actorType: "system" });
    expect(h.fired.map((call) => call.hook)).toEqual(["onUserPurged"]);
    expect(await jobs()).toEqual([]);
  });

  test("completing a purge twice records it and fires once", async () => {
    const h = harness();
    await completePurge(h.deps, { userId: "u1" });
    expect((await completePurge(h.deps, { userId: "u1" })).changed).toBe(false);
    expect((await history()).filter((row) => row.action === "purged")).toHaveLength(1);
    expect(h.fired).toHaveLength(1);
  });
});

describe("which purges are due", () => {
  test("purgeSubject: due only once deleted and past purgeAfter, with the address captured", async () => {
    await seedUser();
    const h = harness();
    expect(await purgeSubject(h.deps, "u1")).toEqual({ state: "not_due" });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x" });
    expect(await purgeSubject(h.deps, "u1")).toEqual({ state: "not_due" });
    const later = { ...h.deps, now: () => new Date(NOW.getTime() + 30 * DAY) };
    expect(await purgeSubject(later, "u1")).toEqual({
      state: "due",
      recipient: { email: "u1@test.com", name: "Sam", locale: null },
      // A soft deletion saves no choice for the purge's mail: the config decides.
      notify: null,
    });
    expect(await purgeSubject(h.deps, "nobody")).toEqual({ state: "gone" });
  });

  test("purgeSubject: a hard deletion is due at once, and a restored account is not", async () => {
    await seedUser("u1");
    await seedUser("u2");
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard" });
    expect((await purgeSubject(h.deps, "u1")).state).toBe("due");
    await deleteUser(h.deps, { userId: "u2", actor: OPERATOR, reason: "x" });
    await restoreUser(h.deps, { userId: "u2", actor: OPERATOR, reason: "y" });
    const later = { ...h.deps, now: () => new Date(NOW.getTime() + 31 * DAY) };
    expect((await purgeSubject(later, "u2")).state).toBe("not_due");
  });

  test("duePurges lists every account past purgeAfter, oldest first, and none before it", async () => {
    for (const id of ["early", "late", "inside", "active"]) await seedUser(id);
    const h = harness();
    const at = (offset: number) => ({ ...h.deps, now: () => new Date(NOW.getTime() + offset) });
    await deleteUser(at(-40 * DAY), { userId: "late", actor: OPERATOR, reason: "x" });
    await deleteUser(at(-45 * DAY), { userId: "early", actor: OPERATOR, reason: "x" });
    await deleteUser(at(-29 * DAY), { userId: "inside", actor: OPERATOR, reason: "x" });
    expect(await dueIds(h.deps, 100)).toEqual(["early", "late"]);
    expect(await dueIds(h.deps, 1)).toEqual(["early"]);
    // The instant purgeAfter names is due: the window is closed at its end, not one tick after.
    expect(await dueIds(at(1 * DAY), 100)).toEqual(["early", "late", "inside"]);
    // Each carries the start of the deletion it is due under, which names its purge's instance.
    expect((await duePurges(h.deps, 1))[0]?.deletedAt).toBe(NOW.getTime() - 45 * DAY);
  });
});

describe("the purge's operations over the transitions", () => {
  test("address reads the account's own address off its row, and null for an account that is not there", async () => {
    await seedUser();
    const ops = purgeOps(harness().deps, NO_HOLDS);
    expect(await ops.address("u1")).toBe("u1@test.com");
    expect(await ops.address("nobody")).toBeNull();
  });

  test("due, mail, record and complete, each read off the account's own rows", async () => {
    await seedUser();
    const h = harness();
    const ops = purgeOps(h.deps, NO_HOLDS);
    expect(await ops.due("u1")).toBe("not_due");
    // Not due, so nothing is mailed: the mail is only ever the last word on an erasure that is happening.
    expect(await ops.mailComplete("u1", undefined)).toBe(false);
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard" });
    expect(await ops.due("u1")).toBe("due");
    expect(await ops.mailComplete("u1", false)).toBe(false);
    expect(await ops.mailComplete("u1", undefined)).toBe(true);
    expect((await jobs()).map((job) => [job.template, job.to])).toEqual([["deletionComplete", "u1@test.com"]]);
    await ops.recordStep("u1", "media", "Deletes uploads.");
    await ops.recordRetained("u1", "payments", { basis: "Kept for tax records." });
    expect((await history()).slice(-2)).toEqual([
      expect.objectContaining({ action: "purge_step", step: "media", reason: "Deletes uploads." }),
      expect.objectContaining({ action: "purge_retained", step: "payments", reason: "Kept for tax records." }),
    ]);
    expect(await ops.complete("u1")).toBe(true);
    expect(await ops.complete("u1")).toBe(false);
    expect(await ops.due("nobody")).toBe("gone");
  });

  test("a hard deletion's notify: false is written on its row, so a purge started with no parameter sends no mail", async () => {
    await seedUser();
    const h = harness();
    const ops = purgeOps(h.deps, NO_HOLDS);
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard", notify: false });
    expect((await history()).map((row) => [row.action, row.notify])).toEqual([["deleted", false]]);
    expect(await purgeSubject(h.deps, "u1")).toMatchObject({ state: "due", notify: false });
    // The daily pass starts a purge with `{ userId }` alone: the saved choice still holds.
    expect(await ops.mailComplete("u1", undefined)).toBe(false);
    expect(await jobs()).toEqual([]);
  });

  test("the saved choice is the deletion in force's: a soft deletion saves none, and a hard one brought forward does", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", notify: false });
    // A soft deletion's notify silenced the deletion-scheduled mail; it says nothing of the purge's.
    expect((await history()).map((row) => row.notify)).toEqual([null]);
    await deleteUser(h.deps, {
      userId: "u1",
      actor: OPERATOR,
      reason: "now",
      mode: "hard",
      notify: false,
    });
    const later = { ...h.deps, now: () => new Date(NOW.getTime() + 1) };
    expect(await purgeSubject(later, "u1")).toMatchObject({ state: "due", notify: false });
    expect(await purgeOps(later, NO_HOLDS).mailComplete("u1", undefined)).toBe(false);
  });

  test("two purges that finish at once record, audit and fire once between them", async () => {
    await seedUser();
    const h = harness();
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "x", mode: "hard" });
    const results = await Promise.all([
      completePurge(h.deps, { userId: "u1" }),
      completePurge(h.deps, { userId: "u1" }),
      completePurge(h.deps, { userId: "u1" }),
    ]);
    expect(results.filter((result) => result.changed)).toHaveLength(1);
    expect((await history()).filter((row) => row.action === "purged")).toHaveLength(1);
    expect(h.fired.filter((each) => each.hook === "onUserPurged")).toHaveLength(1);
    expect(h.events.filter((event) => event.action === "auth/admin_user_purged")).toHaveLength(1);
  });
});

describe("the erasure record", () => {
  test("a deletion's row keeps its mode and when its purge comes due, so the purge cannot erase them", async () => {
    for (const id of ["soft", "hard", "forward"]) await seedUser(id);
    const h = harness();
    await deleteUser(h.deps, { userId: "soft", actor: OPERATOR, reason: "x" });
    await deleteUser(h.deps, { userId: "hard", actor: OPERATOR, reason: "x", mode: "hard" });
    await deleteUser(h.deps, { userId: "forward", actor: OPERATOR, reason: "x" });
    const later = { ...h.deps, now: () => new Date(NOW.getTime() + DAY) };
    await deleteUser(later, { userId: "forward", actor: OPERATOR, reason: "now", mode: "hard" });
    const rows = (await Promise.all(["soft", "hard", "forward"].map((id) => history(id))))
      .flat()
      .filter((row) => row.action === "deleted");
    expect(rows.map((row) => [row.userId, row.mode, row.purgeAfter?.getTime()])).toEqual([
      ["soft", "soft", NOW.getTime() + 30 * DAY],
      ["hard", "hard", NOW.getTime()],
      ["forward", "soft", NOW.getTime() + 30 * DAY],
      ["forward", "hard", NOW.getTime() + DAY],
    ]);
  });

  test("every purge step records an audit event naming the step and its disposition, and never the summary", async () => {
    await seedUser();
    const h = harness();
    await recordPurgeStep(h.deps, { userId: "u1", step: "media", summary: "Deletes uploads." });
    await recordPurgeStep(h.deps, { userId: "u1", step: "payments", summary: "Kept for tax records.", retained: true });
    expect(h.events.map((event) => [event.action, event.resourceType, event.resourceId, event.metadata])).toEqual([
      ["auth/admin_user_purge_step", "user", "u1", { step: "media", disposition: "erased" }],
      ["auth/admin_user_purge_step", "user", "u1", { step: "payments", disposition: "retained" }],
    ]);
    expect(h.events.every((event) => event.actorType === "system")).toBe(true);
  });

  test("a purge that gave up records the step it stopped at, in the history and the trail", async () => {
    const h = harness();
    await recordPurgeFailure(h.deps, { userId: "u1", step: "ledger" });
    expect(await history()).toEqual([
      expect.objectContaining({ action: "purge_failed", step: "ledger", reason: null, actorType: "system" }),
    ]);
    expect(h.events).toEqual([
      expect.objectContaining({
        action: "auth/admin_user_purge_failed",
        resourceId: "u1",
        metadata: { step: "ledger" },
      }),
    ]);
  });

  test("the reader hands core every erasure row, oldest first, and never a suspension", async () => {
    await seedUser();
    const h = harness();
    await suspendUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Hold." });
    await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: "Asked.", mode: "hard" });
    await recordPurgeStep(h.deps, { userId: "u1", step: "media", summary: "Deletes uploads." });
    await recordPurgeFailure(h.deps, { userId: "u1", step: "ledger" });
    await completePurge(h.deps, { userId: "u1" });
    const rows = await userErasureReader(h.deps.db).history(["u1", "nobody"]);
    expect(rows.map((row) => [row.action, row.step, row.mode])).toEqual([
      ["deleted", null, "hard"],
      ["purge_step", "media", null],
      ["purge_failed", "ledger", null],
      ["purged", null, null],
    ]);
    expect(rows[0]).toMatchObject({ subjectId: "u1", actorType: "control-plane", reason: "Asked.", purgeAfter: NOW });
    expect(await userErasureReader(h.deps.db).history([])).toEqual([]);
  });

  test("the period lists a subject by its purge's activity or its due instant in the window, and no other", async () => {
    for (const id of ["ran", "due", "later", "outside"]) await seedUser(id);
    const h = harness();
    const at = (offset: number) => ({ ...h.deps, now: () => new Date(NOW.getTime() + offset) });
    // Ran a step in the window, its deletion long before it.
    await deleteUser(at(-100 * DAY), { userId: "ran", actor: OPERATOR, reason: "x" });
    await recordPurgeStep(at(0), { userId: "ran", step: "media" });
    // Came due in the window, nothing run yet.
    await deleteUser(at(-25 * DAY), { userId: "due", actor: OPERATOR, reason: "x" });
    // Deleted in the window, due after it.
    await deleteUser(at(0), { userId: "later", actor: OPERATOR, reason: "x" });
    // Everything before the window.
    await deleteUser(at(-200 * DAY), { userId: "outside", actor: OPERATOR, reason: "x", mode: "hard" });
    await completePurge(at(-199 * DAY), { userId: "outside" });
    const ids = await userErasureReader(h.deps.db).subjectsIn(
      new Date(NOW.getTime() - 10 * DAY),
      new Date(NOW.getTime() + 10 * DAY),
    );
    expect(ids).toEqual(["due", "ran"]);
  });

  test("the period lists a purge outstanding in the window though it came due before it and has done nothing since", async () => {
    for (const id of ["stuck", "legacy", "finished", "restored", "after"]) await seedUser(id);
    const h = harness();
    const at = (offset: number) => ({ ...h.deps, now: () => new Date(NOW.getTime() + offset) });
    // Deleted 100 days ago, due 70 days ago, and no purge row since: the stuck one the read exists to name.
    await deleteUser(at(-100 * DAY), { userId: "stuck", actor: OPERATOR, reason: "x" });
    // Deleted before the due instant was recorded: no purgeAfter on its row, and its purge never ran.
    await deleteUser(at(-100 * DAY), { userId: "legacy", actor: OPERATOR, reason: "x" });
    await h.deps.db
      .updateTable("pithyAuthUserLifecycle")
      .set({ purgeAfter: null })
      .where("userId", "=", "legacy")
      .execute();
    // Due before the window and completed before it.
    await deleteUser(at(-100 * DAY), { userId: "finished", actor: OPERATOR, reason: "x" });
    await completePurge(at(-60 * DAY), { userId: "finished" });
    // Deleted and restored before the window.
    await deleteUser(at(-100 * DAY), { userId: "restored", actor: OPERATOR, reason: "x" });
    await restoreUser(at(-90 * DAY), { userId: "restored", actor: OPERATOR, reason: "x" });
    // Deleted after the window closed, its due instant unrecorded.
    await deleteUser(at(20 * DAY), { userId: "after", actor: OPERATOR, reason: "x" });
    await h.deps.db
      .updateTable("pithyAuthUserLifecycle")
      .set({ purgeAfter: null })
      .where("userId", "=", "after")
      .execute();
    const ids = await userErasureReader(h.deps.db).subjectsIn(
      new Date(NOW.getTime() - 10 * DAY),
      new Date(NOW.getTime() + 10 * DAY),
    );
    expect(ids).toEqual(["legacy", "stuck"]);
  });
});

describe("the inactivity pass", () => {
  /** A step runner with no journal: each step runs once, in order. */
  const step = {
    do: async <T>(_name: string, configOrFn: unknown, maybeFn?: () => Promise<T>): Promise<T> =>
      ((typeof configOrFn === "function" ? configOrFn : maybeFn) as () => Promise<T>)(),
  };
  class Terminal extends Error {}
  const YEAR = 365 * DAY;

  async function lastActive(id: string, at: Date | null): Promise<void> {
    await env.DB.prepare("update pithy_auth_users set last_active_at = ? where id = ?")
      .bind(at === null ? null : at.getTime(), id)
      .run();
  }

  async function session(userId: string, updatedAt: Date): Promise<void> {
    await env.DB.prepare(
      "insert into pithy_auth_sessions (id, expires_at, token, created_at, updated_at, user_id) values (?, ?, ?, ?, ?, ?)",
    )
      .bind(
        `s-${userId}`,
        updatedAt.toISOString(),
        `t-${userId}`,
        updatedAt.toISOString(),
        updatedAt.toISOString(),
        userId,
      )
      .run();
  }

  test("an account never stamped counts from when it was created", async () => {
    await seedUser("u-existing");
    const row = await env.DB.prepare("select last_active_at from pithy_auth_users where id = 'u-existing'").first<{
      last_active_at: number | null;
    }>();
    // Seeded after the migration ran, so the column is unstamped: the pass falls back to `created_at` for it.
    expect(row?.last_active_at ?? null).toBeNull();
    // Created before the cutoff and never stamped: inactive since it was made.
    await seedUser("u-old-unstamped");
    await env.DB.prepare("update pithy_auth_users set created_at = ? where id = 'u-old-unstamped'")
      .bind(new Date(NOW.getTime() - 10 * DAY).toISOString())
      .run();
    const db = authDatabase(env.DB);
    expect(await inactiveAccounts(db, new Date(NOW.getTime() - DAY), 10)).toEqual(["u-old-unstamped"]);
    // Created after the cutoff and never stamped: too new to be inactive.
    expect(await inactiveAccounts(db, new Date(NOW.getTime() - 20 * DAY), 10)).toEqual([]);
  });

  test("recordActivity moves the clock forward and never back", async () => {
    await seedUser("u1");
    const db = authDatabase(env.DB);
    await recordActivity(db, "u1", new Date(NOW.getTime() - DAY));
    await recordActivity(db, "u1", new Date(NOW.getTime() - 3 * DAY));
    const row = await env.DB.prepare("select last_active_at from pithy_auth_users where id = 'u1'").first<{
      last_active_at: number;
    }>();
    expect(row?.last_active_at).toBe(NOW.getTime() - DAY);
  });

  test("soft-deletes an account inactive past the class age, with its notice mail and window, and nobody else", async () => {
    for (const id of ["u-idle", "u-recent", "u-refreshed", "u-held", "u-gone"]) await seedUser(id);
    const long = new Date(NOW.getTime() - 4 * YEAR);
    await lastActive("u-idle", long);
    await lastActive("u-recent", new Date(NOW.getTime() - 30 * DAY));
    await lastActive("u-refreshed", long);
    await session("u-refreshed", new Date(NOW.getTime() - DAY));
    await lastActive("u-held", long);
    await lastActive("u-gone", long);
    const h = harness();
    await deleteUser(h.deps, { userId: "u-gone", actor: OPERATOR, reason: "Asked." });
    const before = (await jobs()).length;

    const holds = { held: async (_type: string, id: string | null) => id === "u-held" };
    const result = await deleteInactiveAccounts(
      inactivityOps(h.deps, holds, () => 3 * 365),
      step,
      Terminal,
    );

    expect(result).toEqual({ deleted: 1 });
    const columns = await readLifecycleColumns(h.deps.db, "u-idle");
    expect(columns?.deletedAt?.toISOString()).toBe(NOW.toISOString());
    // The window this Worker deploys with, the same as any other soft deletion.
    expect(columns?.purgeAfter?.getTime()).toBe(NOW.getTime() + 30 * DAY);
    for (const id of ["u-recent", "u-refreshed", "u-held"]) {
      expect((await readLifecycleColumns(h.deps.db, id))?.deletedAt ?? null).toBeNull();
    }
    const deletion = (await history("u-idle")).find((row) => row.action === "deleted");
    expect(deletion?.actorType).toBe("system");
    expect(deletion?.reason).toMatch(/Inactive for more than 1095 days/);
    const mailed = (await jobs()).slice(before);
    expect(mailed.map((job) => [job.template, job.to])).toEqual([["deletionScheduled", "u-idle@test.com"]]);
  });

  test("does nothing when no class age applies to what an account holds", async () => {
    await seedUser("u-idle");
    await lastActive("u-idle", new Date(NOW.getTime() - 10 * YEAR));
    const h = harness();
    expect(
      await deleteInactiveAccounts(
        inactivityOps(h.deps, NO_HOLDS, () => null),
        step,
        Terminal,
      ),
    ).toEqual({
      deleted: 0,
    });
    expect((await readLifecycleColumns(h.deps.db, "u-idle"))?.deletedAt ?? null).toBeNull();
  });
});

describe("the retention block's purge window", () => {
  afterEach(() => forgetRetention());

  test("a soft deletion waits the block's user window, not the capability's own", async () => {
    await seedUser();
    const h = harness();
    recordRetention(resolveRetention({ purgeWindows: { user: "90d" } }, { purgeWindows: [], lifecycleActions: [] }));
    // Over a composition that runs no user deletion the block governs nothing, and the capability's own stands.
    expect(userPurgeWindowDays(h.deps.config)).toBe(30);
    recordRetention(
      resolveRetention(
        { purgeWindows: { user: "90d" } },
        { purgeWindows: [{ subject: "user", days: 30 }], lifecycleActions: [] },
      ),
    );
    const deletion = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: null });
    expect(deletion.purgeAfter.getTime()).toBe(NOW.getTime() + 90 * DAY);
  });

  test("with no block recorded, the capability's own window", async () => {
    await seedUser();
    const h = harness({ config: { retention: { purgeAfterDays: 7 } } });
    const deletion = await deleteUser(h.deps, { userId: "u1", actor: OPERATOR, reason: null });
    expect(deletion.purgeAfter.getTime()).toBe(NOW.getTime() + 7 * DAY);
  });
});

/** A guest's sessions are what bring it back, so a suspension holds them open for as long as it stands. */
describe("a guest's sessions through a suspension", () => {
  const LIFETIME = 3600;
  const later = (ms: number) => new Date(NOW.getTime() + ms);
  const lasting = (from: Date) => new Date(from.getTime() + LIFETIME * 1000).toISOString();
  const config = { baseURL: "http://localhost", sessionExpiresIn: LIFETIME };

  async function seedGuest(id = "g1"): Promise<void> {
    await seedUser(id);
    await env.DB.prepare("update pithy_auth_users set is_guest = 1 where id = ?").bind(id).run();
  }

  async function seedSession(id: string, expiresAt: Date, userId = "g1"): Promise<void> {
    await env.DB.prepare(
      "insert into pithy_auth_sessions (id, token, user_id, expires_at, created_at, updated_at) values (?, ?, ?, ?, ?, ?)",
    )
      .bind(id, `token-${id}`, userId, expiresAt.toISOString(), NOW.toISOString(), NOW.toISOString())
      .run();
  }

  async function expiries(): Promise<Record<string, string>> {
    const rows = await env.DB.prepare("select id, expires_at, updated_at from pithy_auth_sessions").all<{
      id: string;
      expires_at: string;
      updated_at: string;
    }>();
    // A session that is held was not used, and the inactivity clock reads this column.
    for (const row of rows.results) expect(row.updated_at).toBe(NOW.toISOString());
    return Object.fromEntries(rows.results.map((row) => [row.id, row.expires_at]));
  }

  const suspend = (until: Date | null, userId = "g1", now = NOW) =>
    suspendUser({ ...harness({ config }).deps, now: () => now }, { userId, actor: OPERATOR, reason: null, until });
  const reinstate = (userId = "g1", now = NOW) =>
    reinstateUser({ ...harness({ config }).deps, now: () => now }, { userId, actor: OPERATOR, reason: null });

  test("heldExpiry is one lifetime past the end, and as far off as a date sorts when there is none", () => {
    expect(heldExpiry(later(DAY), LIFETIME)).toBe(lasting(later(DAY)));
    expect(heldExpiry(null, LIFETIME)).toBe(HELD_OPEN);
    // The column is compared as text, and a five-digit year is written with a sign, which sorts first.
    expect(heldExpiry(new Date("9999-12-31T23:30:00.000Z"), LIFETIME)).toBe(HELD_OPEN);
  });

  test("holds every live session, and revives none that had expired", async () => {
    await seedGuest();
    await seedSession("live", later(1000));
    await seedSession("expired", later(-1));
    await seedSession("expiring", NOW);
    await suspend(later(DAY));
    expect(await expiries()).toEqual({
      live: lasting(later(DAY)),
      expired: later(-1).toISOString(),
      expiring: NOW.toISOString(),
    });
  });

  test("leaves an account with an email as it was, and every other guest", async () => {
    await seedUser("u1");
    await seedGuest("g1");
    await seedGuest("g2");
    await seedSession("of-u1", later(1000), "u1");
    await seedSession("of-g2", later(1000), "g2");
    await suspend(null, "u1");
    await suspend(null, "g1");
    await reinstate("u1");
    expect(await expiries()).toEqual({ "of-u1": later(1000).toISOString(), "of-g2": later(1000).toISOString() });
  });

  test("follows the end as it is restated: later, sooner, gone and back", async () => {
    await seedGuest();
    await seedSession("s1", later(1000));
    for (const until of [later(5 * DAY), later(9 * DAY), later(2 * DAY), null, later(3 * DAY)]) {
      expect(await suspend(until)).toMatchObject({ suspendedUntil: until });
      expect(await expiries()).toEqual({ s1: heldExpiry(until, LIFETIME) });
    }
  });

  test("a reinstatement leaves one ordinary lifetime, and a second one is no longer lifetime", async () => {
    await seedGuest();
    await seedSession("s1", later(1000));
    await suspend(null);
    const lifted = later(40 * DAY);
    expect(await reinstate("g1", lifted)).toMatchObject({ changed: true });
    expect(await expiries()).toEqual({ s1: lasting(lifted) });
    expect(await reinstate("g1", new Date(lifted.getTime() + 1000))).toMatchObject({ changed: false });
    expect(await expiries()).toEqual({ s1: lasting(lifted) });
  });

  test("a reinstatement revives no session that had expired, though its row is still there", async () => {
    await seedGuest();
    await seedSession("live", later(1000));
    await seedSession("expired", later(-1));
    await suspend(null);
    const lifted = later(DAY);
    await reinstate("g1", lifted);
    expect(await expiries()).toEqual({ live: lasting(lifted), expired: later(-1).toISOString() });
  });

  test("a suspension that loses to another holds the sessions to its own end, which is the one in force", async () => {
    await seedGuest();
    await seedSession("s1", later(1000));
    const mine = later(9 * DAY);
    const { deps } = harness({ config });
    let waiting = true;
    const overtaken = new Proxy(env.DB, {
      get(target, key) {
        if (key === "batch") {
          return async (statements: Parameters<typeof target.batch>[0]) => {
            if (waiting) {
              waiting = false;
              await suspend(later(2 * DAY), "g1", later(-1));
              expect(await expiries()).toEqual({ s1: lasting(later(2 * DAY)) });
            }
            return target.batch(statements);
          };
        }
        const value = Reflect.get(target, key);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const input = { userId: "g1", actor: OPERATOR, reason: null, until: mine };
    expect(await suspendUser({ ...deps, d1: overtaken }, input)).toMatchObject({ updated: true, suspendedUntil: mine });
    expect(waiting).toBe(false);
    expect((await readLifecycleColumns(deps.db, "g1"))?.suspendedUntil).toEqual(mine);
    expect(await expiries()).toEqual({ s1: lasting(mine) });
  });

  describe("a hold that arrives late moves nothing", () => {
    const hold = (suspendedAt: Date, suspendedUntil: Date | null) =>
      holdSessions(authDatabase(env.DB), { userId: "g1", suspendedAt, suspendedUntil }, LIFETIME, NOW).execute();
    const untouched = { s1: later(1000).toISOString() };

    beforeEach(async () => {
      await seedGuest();
      await suspend(later(5 * DAY));
      await seedSession("s1", later(1000));
    });

    test("for a suspension lifted, or replaced by another with the same end", async () => {
      await hold(later(-1), later(5 * DAY));
      expect(await expiries()).toEqual(untouched);
      await env.DB.prepare("update pithy_auth_users set suspended_at = null where id = 'g1'").run();
      await hold(NOW, later(5 * DAY));
      expect(await expiries()).toEqual(untouched);
    });

    test("for an end since restated, or taken away", async () => {
      await hold(NOW, later(2 * DAY));
      await hold(NOW, null);
      expect(await expiries()).toEqual(untouched);
    });

    test("for an account deleted since", async () => {
      await env.DB.prepare("update pithy_auth_users set deleted_at = ? where id = 'g1'").bind(NOW.getTime()).run();
      await hold(NOW, later(5 * DAY));
      expect(await expiries()).toEqual(untouched);
    });

    test("and the same hold, on time, moves the session", async () => {
      await hold(NOW, later(5 * DAY));
      expect(await expiries()).toEqual({ s1: lasting(later(5 * DAY)) });
    });
  });

  test("a release moves sessions only when the statement before it changed a row", async () => {
    await seedGuest();
    await seedSession("s1", later(1000));
    const release = releaseSessions(authDatabase(env.DB), "g1", LIFETIME, NOW).compile();
    const releaseAfterRenaming = (id: string) =>
      env.DB.batch([
        env.DB.prepare("update pithy_auth_users set name = 'Ada' where id = ?").bind(id),
        env.DB.prepare(release.sql).bind(...release.parameters),
      ]);
    await releaseAfterRenaming("nobody");
    expect(await expiries()).toEqual({ s1: later(1000).toISOString() });
    await releaseAfterRenaming("g1");
    expect(await expiries()).toEqual({ s1: lasting(NOW) });
  });

  test("a session written while the account was being suspended is held once it is there", async () => {
    await seedGuest();
    await suspend(later(DAY));
    await seedSession("late", later(1000));
    await holdSuspendedGuest(authDatabase(env.DB), "g1", LIFETIME, NOW);
    expect(await expiries()).toEqual({ late: lasting(later(DAY)) });
  });

  test("holds nothing for a guest in good standing, one whose suspension ran out, or an account with an email", async () => {
    await seedGuest("g1");
    await seedGuest("g2");
    await seedUser("u1");
    await suspend(later(1000), "g2");
    await suspend(null, "u1");
    for (const id of ["g1", "g2", "u1"]) await seedSession(`of-${id}`, later(5000), id);
    for (const id of ["g1", "g2", "u1"]) await holdSuspendedGuest(authDatabase(env.DB), id, LIFETIME, later(1000));
    expect(Object.values(await expiries())).toEqual(Array(3).fill(later(5000).toISOString()));
  });
});
