// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { env } from "cloudflare:test";
import { createMigrationRegistry } from "@pithy-sh/core/src/migrations/registry";
import { runMigrations } from "@pithy-sh/core/src/migrations/runner";
import { beforeEach, describe, expect, test } from "vitest";
import { surveyDeleteHooks } from "../audit/evidence";
import { authDatabase } from "../data/tables";
import { AUTH_MIGRATION_ORDER } from "../migrations/0001_init";
import { AUTH_MIGRATIONS } from "../migrations/set";
import { type AuthEmailMessage, type AuthInstanceDeps, makeAuth } from "./auth";
import { NO_SOCIAL_PROVIDERS, type ResolvedProviders } from "./providers";

const TABLES = [
  "pithy_auth_accounts",
  "pithy_auth_app_attest_keys",
  "pithy_auth_attestation_challenges",
  "pithy_auth_devices",
  "pithy_auth_jwks",
  "pithy_auth_rate_limit",
  "pithy_auth_rotated_tokens",
  "pithy_auth_user_lifecycle",
  "pithy_auth_verification_outcomes",
  "pithy_auth_sessions",
  "pithy_auth_users",
  "pithy_auth_verifications",
];

async function migrate(): Promise<void> {
  const provider = createMigrationRegistry([
    { database: "app", namespace: "auth", order: AUTH_MIGRATION_ORDER, migrations: AUTH_MIGRATIONS },
  ]).app;
  if (!provider) throw new Error('expected a provider for database "app"');
  await runMigrations(env.DB, provider);
}

/** Build an instance whose email seam records messages and whose audit seam records emitted events. */
function instanceWithMailbox() {
  const mailbox: AuthEmailMessage[] = [];
  const events: { action: string; outcome: string }[] = [];
  const deps: AuthInstanceDeps = {
    db: authDatabase(env.DB),
    secret: "test-secret-please-rotate-0000000000",
    baseURL: "http://localhost:8787",
    basePath: "/api/auth",
    trustedOrigins: ["http://localhost:8787"],
    ...NO_SOCIAL_PROVIDERS,
    sendEmail: async (message) => {
      mailbox.push(message);
      return { delivery: "queued" };
    },
    sessionExpiresIn: 60 * 60 * 24 * 7,
    sessionUpdateAge: 60 * 60 * 24,
    verificationExpiresIn: 300,
    otpLength: 6,
    disableSignUp: false,
    providerSignUp: { google: true, apple: true, facebook: true, github: true, microsoft: true },
    emit: async (event) => {
      events.push({ action: event.action, outcome: event.outcome });
    },
    plugins: [],
  };
  return { auth: makeAuth(deps), mailbox, events };
}

/** The same instance, with the session-revoked seam wired so a test can watch it fire. */
function instanceWatchingRevocations() {
  const revoked: { id: string; userId: string }[] = [];
  const mailbox: AuthEmailMessage[] = [];
  const deps: AuthInstanceDeps = {
    db: authDatabase(env.DB),
    secret: "test-secret-please-rotate-0000000000",
    baseURL: "http://localhost:8787",
    basePath: "/api/auth",
    trustedOrigins: ["http://localhost:8787"],
    ...NO_SOCIAL_PROVIDERS,
    sendEmail: async (message) => {
      mailbox.push(message);
      return { delivery: "queued" };
    },
    sessionExpiresIn: 60 * 60 * 24 * 7,
    sessionUpdateAge: 60 * 60 * 24,
    verificationExpiresIn: 300,
    otpLength: 6,
    disableSignUp: false,
    providerSignUp: { google: true, apple: true, facebook: true, github: true, microsoft: true },
    emit: async () => {},
    onSessionRevoked: async (session) => void revoked.push(session),
    plugins: [],
  };
  return { auth: makeAuth(deps), mailbox, revoked };
}

beforeEach(async () => {
  for (const table of [...TABLES, "pithy_migrations", "pithy_migrations_lock"]) {
    await env.DB.prepare(`drop table if exists ${table}`).run();
  }
  await migrate();
});

describe("the reader's stored locale", () => {
  /**
   * **The gate on `user.additionalFields`, and it has to be end-to-end.**
   *
   * Better Auth's Kysely adapter writes only the fields its options declare and projects only those
   * back, so a `locale` column present in the migration and in the `User` Zod object and absent from
   * `KIT_USER_FIELDS` is null forever and missing from every user object the instance returns. Nothing
   * about that is a type error and nothing about it is a schema mismatch — it is a column that silently
   * does nothing, and no other test notices.
   *
   * Asserted here rather than against `makeAuth`'s options because `betterAuth()` cannot be constructed
   * without a real database, and because the options are not the property anyway. What matters is
   * whether the value survives a write and a read through the adapter.
   */
  async function signIn(auth: ReturnType<typeof makeAuth>, mailbox: AuthEmailMessage[], email: string) {
    await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers: new Headers() });
    const otp = mailbox.find((m) => m.template === "otp");
    if (otp?.template !== "otp") throw new Error("no OTP sent");
    const signedIn = await auth.api.signInEmailOTP({ body: { email, otp: otp.code }, headers: new Headers() });
    return signedIn.token;
  }

  test("a reader sets a locale, reads it back, and can clear it again", async () => {
    const { auth, mailbox } = instanceWithMailbox();
    const token = await signIn(auth, mailbox, "locale@example.test");
    const headers = new Headers({ authorization: `Bearer ${token}` });

    // Absent until chosen. That null is what makes the server fall back to `Accept-Language`.
    const fresh = await auth.api.getSession({ headers });
    expect((fresh?.user as { locale?: unknown } | undefined)?.locale ?? null).toBeNull();

    await auth.api.updateUser({ body: { locale: "es-AR" }, headers });
    const chosen = await auth.api.getSession({ headers });
    expect((chosen?.user as { locale?: unknown } | undefined)?.locale).toBe("es-AR");

    // And the round trip really reached the column, not just the session projection.
    const row = await env.DB.prepare("select locale from pithy_auth_users where email = ?")
      .bind("locale@example.test")
      .first<{ locale: string | null }>();
    expect(row?.locale).toBe("es-AR");

    // Taking it back is the case a bare `Locale` validator refused. Null is an ordinary state here.
    await auth.api.updateUser({ body: { locale: null }, headers });
    const cleared = await auth.api.getSession({ headers });
    expect((cleared?.user as { locale?: unknown } | undefined)?.locale ?? null).toBeNull();
  });

  test("a locale that is not a language tag is refused, so no read can be poisoned", async () => {
    // Every read of the column goes through `User.parse`, and the admin listing parses a page of rows
    // at a time — so one junk write would throw for every operator, not only for whoever wrote it. The
    // validator is what keeps that impossible rather than unlikely.
    const { auth, mailbox } = instanceWithMailbox();
    const token = await signIn(auth, mailbox, "junk@example.test");
    const headers = new Headers({ authorization: `Bearer ${token}` });
    await expect(auth.api.updateUser({ body: { locale: "not a tag" }, headers })).rejects.toThrow();
    await expect(auth.api.updateUser({ body: { locale: "x".repeat(5000) }, headers })).rejects.toThrow();
  });
});

describe("Better Auth ⇄ CamelCasePlugin on snake_case D1 tables", () => {
  /** Sign a user in via email-OTP and return the session token (usable as `Authorization: Bearer`). */
  async function signInViaOtp(auth: ReturnType<typeof makeAuth>, mailbox: AuthEmailMessage[], email: string) {
    await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers: new Headers() });
    const otpMessage = mailbox.find((m) => m.template === "otp");
    if (otpMessage?.template !== "otp") throw new Error("no OTP sent");
    expect(otpMessage.code).toMatch(/^\d{6}$/);
    const signedIn = await auth.api.signInEmailOTP({ body: { email, otp: otpMessage.code }, headers: new Headers() });
    return signedIn.token;
  }

  test("a magic-link sign-in creates a verified user and a session (write path)", async () => {
    const { auth, mailbox } = instanceWithMailbox();

    await auth.api.signInMagicLink({ body: { email: "ada@example.com" }, headers: new Headers() });
    const link = mailbox.find((m) => m.template === "magicLink");
    if (link?.template !== "magicLink") throw new Error("no magic link sent");

    await auth.api.magicLinkVerify({ query: { token: link.token }, headers: new Headers(), asResponse: true });

    // Proves the WRITE path: Better Auth inserted into the snake_case tables via our Kysely.
    const user = await env.DB.prepare("select email, email_verified from pithy_auth_users where email = ?")
      .bind("ada@example.com")
      .first<{ email: string; email_verified: number }>();
    expect(user).toEqual({ email: "ada@example.com", email_verified: 1 });
    const sessions = await env.DB.prepare("select count(*) as n from pithy_auth_sessions").first<{ n: number }>();
    expect(sessions?.n).toBe(1);
  });

  test("an email-OTP sign-in round-trips and getSession reads it back via bearer (read path)", async () => {
    const { auth, mailbox } = instanceWithMailbox();

    const token = await signInViaOtp(auth, mailbox, "grace@example.com");
    expect(token).toBeTruthy();

    const user = await env.DB.prepare("select email from pithy_auth_users where email = ?")
      .bind("grace@example.com")
      .first<{ email: string }>();
    expect(user?.email).toBe("grace@example.com");

    // Proves the READ path: Better Auth resolves the session off the same tables.
    const session = await auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${token}` }) });
    expect(session?.user.email).toBe("grace@example.com");
  });

  test("device headers at sign-in register a device, bind the session, and emit audit events", async () => {
    const { auth, mailbox, events } = instanceWithMailbox();
    await auth.api.sendVerificationOTP({ body: { email: "mae@example.com", type: "sign-in" }, headers: new Headers() });
    const otp = mailbox.find((m) => m.template === "otp");
    if (otp?.template !== "otp") throw new Error("no OTP sent");

    await auth.api.signInEmailOTP({
      body: { email: "mae@example.com", otp: otp.code },
      headers: new Headers({
        "x-pithy-device-id": "dev-xyz",
        "x-pithy-platform": "android",
        "x-pithy-device-name": "Pixel",
        "cf-connecting-ip": "203.0.113.9",
      }),
    });

    const device = await env.DB.prepare("select id, platform, name, user_id from pithy_auth_devices where id = ?")
      .bind("dev-xyz")
      .first<{ id: string; platform: string; name: string; user_id: string }>();
    expect(device).toMatchObject({ id: "dev-xyz", platform: "android", name: "Pixel" });

    const session = await env.DB.prepare("select device_id from pithy_auth_sessions where user_id = ?")
      .bind(device?.user_id)
      .first<{ device_id: string }>();
    expect(session?.device_id).toBe("dev-xyz");

    expect(events).toContainEqual({ action: "auth/signin", outcome: "success" });
    expect(events).toContainEqual({ action: "auth/device_registered", outcome: "success" });
    expect(events).toContainEqual({ action: "auth/otp_sent", outcome: "success" });
  });

  test("the JWKS endpoint publishes a key and /token mints a JWT access token", async () => {
    const { auth, mailbox } = instanceWithMailbox();
    const token = await signInViaOtp(auth, mailbox, "lin@example.com");

    const accessToken = await auth.api.getToken({ headers: new Headers({ authorization: `Bearer ${token}` }) });
    expect(accessToken.token.split(".")).toHaveLength(3); // a JWT: header.payload.signature

    const jwks = await auth.api.getJwks();
    expect(jwks.keys.length).toBeGreaterThanOrEqual(1);
  });

  test("the session token is the bearer, and the JWT access token resolves no session", async () => {
    const { auth, mailbox } = instanceWithMailbox();
    const token = await signInViaOtp(auth, mailbox, "kai@example.com");
    const bearer = (credential: string) => new Headers({ authorization: `Bearer ${credential}` });

    expect(await auth.api.getSession({ headers: bearer(token) })).not.toBeNull();
    const accessToken = await auth.api.getToken({ headers: bearer(token) });
    expect(await auth.api.getSession({ headers: bearer(accessToken.token) })).toBeNull();
  });
});

/**
 * Social-provider + account-linking wiring, asserted through the options Better Auth receives verbatim
 * (`instance.options`). Constructing the instance needs `env.DB` but touches no network — no OAuth
 * round-trip — so this pins exactly what Pithy hands Better Auth, per provider.
 */
describe("social providers and account linking, via instance.options", () => {
  function instanceWith(providers: Partial<ResolvedProviders>) {
    const deps: AuthInstanceDeps = {
      db: authDatabase(env.DB),
      secret: "test-secret-please-rotate-0000000000",
      baseURL: "http://localhost:8787",
      basePath: "/api/auth",
      trustedOrigins: ["http://localhost:8787"],
      sendEmail: async () => ({ delivery: "queued" }),
      sessionExpiresIn: 60 * 60 * 24 * 7,
      sessionUpdateAge: 60 * 60 * 24,
      verificationExpiresIn: 300,
      otpLength: 6,
      disableSignUp: false,
      providerSignUp: { google: true, apple: true, facebook: true, github: true, microsoft: true },
      emit: async () => {},
      plugins: [],
      ...NO_SOCIAL_PROVIDERS,
      ...providers,
    };
    return makeAuth(deps);
  }

  test("no provider credentials → socialProviders is omitted entirely", () => {
    expect(instanceWith({}).options.socialProviders).toBeUndefined();
  });

  test("enabled providers appear in the options Better Auth receives, with the right scopes", () => {
    const options = instanceWith({
      google: { state: "ready", credentials: { clientId: "g", clientSecret: "gs" } },
      apple: { state: "ready", credentials: { clientId: "a", clientSecret: "as" } },
      facebook: { state: "ready", credentials: { clientId: "f", clientSecret: "fs" } },
      github: { state: "ready", credentials: { clientId: "h", clientSecret: "hs" } },
    }).options;
    const social = options.socialProviders as Record<
      string,
      { scope?: string[]; mapProfileToUser?: () => { emailVerified?: boolean } }
    >;
    expect(Object.keys(social).sort()).toEqual(["apple", "facebook", "github", "google"]);
    expect(social.facebook?.scope).toEqual(["email"]);
    // Facebook's email is asserted verified (it stays out of trustedProviders — see the linking test).
    expect(social.facebook?.mapProfileToUser?.()).toEqual({ emailVerified: true });
    expect(social.github?.scope).toEqual(["user:email"]);
  });

  test("trustedProviders stays Google and Apple only — Facebook and GitHub are never trusted", () => {
    const linking = instanceWith({
      facebook: { state: "ready", credentials: { clientId: "f", clientSecret: "fs" } },
      github: { state: "ready", credentials: { clientId: "h", clientSecret: "hs" } },
    }).options.account?.accountLinking;
    expect(linking?.enabled).toBe(true);
    expect(linking?.trustedProviders).toEqual(["google", "apple"]);
    expect(linking?.trustedProviders).not.toContain("facebook");
    expect(linking?.trustedProviders).not.toContain("github");
  });

  /**
   * Per-provider resolution, at the layer where the instance is assembled. An unresolvable provider is
   * built *out*, rather than failing the whole instance, while the ready one beside it is untouched. What the two absences then look like from outside is not the same, and
   * that half is `providers.test.ts`'s and `http/providerResolution.workers.test.ts`'s.
   */
  test("an unresolvable provider is left out, and its ready sibling is not", () => {
    const social = instanceWith({
      google: { state: "ready", credentials: { clientId: "g", clientSecret: "gs" } },
      github: { state: "unresolvable" },
    }).options.socialProviders as Record<string, unknown>;
    expect(Object.keys(social)).toEqual(["google"]);
  });

  test("every provider unresolvable → socialProviders is omitted, as when every provider is off", () => {
    expect(
      instanceWith({
        google: { state: "unresolvable" },
        apple: { state: "unresolvable" },
        facebook: { state: "unresolvable" },
        github: { state: "unresolvable" },
      }).options.socialProviders,
    ).toBeUndefined();
  });

  test("the seeding guard is wired as a user create.before hook", () => {
    expect(typeof instanceWith({}).options.databaseHooks?.user?.create?.before).toBe("function");
  });
});

describe("onSessionRevoked", () => {
  /** Sign in and hand back the session token, the way the suites above do. */
  async function signedIn(auth: ReturnType<typeof makeAuth>, mailbox: AuthEmailMessage[], email: string) {
    await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers: new Headers() });
    const otp = mailbox.find((message) => message.template === "otp");
    if (otp?.template !== "otp") throw new Error("no OTP sent");
    const result = await auth.api.signInEmailOTP({ body: { email, otp: otp.code }, headers: new Headers() });
    return result.token;
  }

  test("**fires when a session is revoked, so state keyed on it can be cleared**", async () => {
    /*
      The seam `@pithy-sh/organization` needed and did not have. Its acting selection is keyed by session
      id and its own schema says "signing out must take it with it" — but nothing told it a session had
      gone, so every sign-in/sign-out cycle left an orphan row in a table with no TTL and no sweep.

      On the row rather than on the sign-out endpoint, because a revoke, an admin ending somebody's
      devices and an expiry all delete the same row and a handler wired to one endpoint would miss them.
    */
    const { auth, mailbox, revoked } = instanceWatchingRevocations();
    const token = await signedIn(auth, mailbox, "revoked@example.test");
    expect(revoked).toHaveLength(0);

    await auth.api.signOut({ headers: new Headers({ authorization: `Bearer ${token}` }) });

    expect(revoked).toHaveLength(1);
    expect(revoked[0]?.userId).toBeTruthy();
  });

  test("a composition that wires nothing is unaffected, and signing out still works", async () => {
    // The seam is optional: `@pithy-sh/auth` composed alone must not require a listener.
    const { auth, mailbox } = instanceWithMailbox();
    const token = await signedIn(auth, mailbox, "unwired@example.test");
    const out = await auth.api.signOut({ headers: new Headers({ authorization: `Bearer ${token}` }) });
    expect(out.success).toBe(true);
  });
});

/**
 * **A `delete.after` that is not claimed cannot be wired unnoticed.**
 *
 * Better Auth's `deleteWithHooks` runs `delete.after` on the row it *read*, never on the delete having
 * removed anything, so every caller racing for one row reaches the hook believing it did the work: an
 * unlink counted twice, or a sign-out recorded for a caller that signed nobody out. The claim is a
 * primitive, and this asserts a property of *whatever is wired*.
 *
 * `surveyDeleteHooks` names nothing: it walks the keys that are there, so a third model added tomorrow
 * is covered the day it lands. `wired` is asserted non-empty in the same breath, because a gate whose
 * subject has gone missing — a renamed option, hooks assembled somewhere else — would otherwise pass by
 * finding nothing to check. What it can see is the brand `claimedDelete` stamps; what it cannot see is
 * whether the body underneath is right, which is `../audit/emit.workers.test.ts`'s half.
 *
 * **Its reach is the hooks `makeAuth` declares, and stops there.** An adopter's plugin registers its own
 * database hooks separately — `runPluginInit` pushes `plugin:<id>` entries beside the instance's — and
 * they never reach `options.databaseHooks`. A plugin wiring an unclaimed `delete.after` has the same
 * defect and this says nothing about it, which is the dependency's hole showing through rather than a
 * corner this could cover.
 *
 * That the checker can fail at all is proven against a synthetic hooks object in
 * `../audit/evidence.test.ts`, not from the instance it is pointed at here.
 */
describe("every delete.after the instance wires claims its removals", () => {
  test("the composed instance wires no unclaimed delete.after", () => {
    const survey = surveyDeleteHooks(instanceWithMailbox().auth.options.databaseHooks);

    expect(survey.unclaimed).toEqual([]);
    expect(survey.wired.length).toBeGreaterThan(0);
  });
});

/**
 * **The activity clock the retention policy's class ages count from.** A sign-in stamps it, and so does the rolling
 * refresh of a session that stays open, so signing out after weeks of use on one session never reads as weeks idle.
 */
describe("the activity clock", () => {
  const LONG_AGO = Date.UTC(2020, 0, 1);

  async function signedIn(auth: ReturnType<typeof makeAuth>, mailbox: AuthEmailMessage[], email: string) {
    await auth.api.sendVerificationOTP({ body: { email, type: "sign-in" }, headers: new Headers() });
    const otp = mailbox.filter((message) => message.template === "otp").at(-1);
    if (otp?.template !== "otp") throw new Error("no OTP sent");
    const result = await auth.api.signInEmailOTP({ body: { email, otp: otp.code }, headers: new Headers() });
    return result.token;
  }

  async function lastActive(email: string): Promise<number | null> {
    const row = await env.DB.prepare("select last_active_at as at from pithy_auth_users where email = ?")
      .bind(email)
      .first<{ at: number | null }>();
    return row?.at ?? null;
  }

  async function stampLongAgo(email: string): Promise<void> {
    await env.DB.prepare("update pithy_auth_users set last_active_at = ? where email = ?").bind(LONG_AGO, email).run();
  }

  test("a sign-in through the instance stamps the account active now, and a second sign-in moves it on", async () => {
    const { auth, mailbox } = instanceWithMailbox();
    const before = Date.now();
    await signedIn(auth, mailbox, "active@example.test");
    const first = await lastActive("active@example.test");
    expect(first).not.toBeNull();
    expect(first).toBeGreaterThanOrEqual(before - 1000);

    await stampLongAgo("active@example.test");
    await signedIn(auth, mailbox, "active@example.test");
    expect(await lastActive("active@example.test")).toBeGreaterThanOrEqual(before - 1000);
  });

  test("a session refreshed in place stamps the account, so signing out after it leaves the account active", async () => {
    const { auth, mailbox } = instanceWithMailbox();
    const token = await signedIn(auth, mailbox, "rolling@example.test");
    // The sign-in was long ago and the session has rolled since: it is due its refresh on the next read.
    await stampLongAgo("rolling@example.test");
    const dueForRefresh = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await env.DB.prepare("update pithy_auth_sessions set expires_at = ?").bind(dueForRefresh).run();

    const before = Date.now();
    const session = await auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${token}` }) });
    expect(session?.user.email).toBe("rolling@example.test");
    await auth.api.signOut({ headers: new Headers({ authorization: `Bearer ${token}` }) });

    const sessions = await env.DB.prepare("select count(*) as n from pithy_auth_sessions").first<{ n: number }>();
    expect(sessions?.n).toBe(0);
    expect(await lastActive("rolling@example.test")).toBeGreaterThanOrEqual(before - 1000);
  });
});

describe("unlinking the last provider", () => {
  /** An instance composing `methods`, and a user signed in with a session token whose only account is Google. */
  async function googleOnlyUser(methods: AuthInstanceDeps["methods"]) {
    const auth = makeAuth({
      db: authDatabase(env.DB),
      secret: "test-secret-please-rotate-0000000000",
      baseURL: "http://localhost:8787",
      basePath: "/api/auth",
      trustedOrigins: ["http://localhost:8787"],
      ...NO_SOCIAL_PROVIDERS,
      google: { state: "ready", credentials: { clientId: "g", clientSecret: "gs" } },
      sendEmail: async () => ({ delivery: "queued" }),
      sessionExpiresIn: 60 * 60 * 24 * 7,
      sessionUpdateAge: 60 * 60 * 24,
      verificationExpiresIn: 300,
      otpLength: 6,
      disableSignUp: false,
      providerSignUp: { google: true, apple: true, facebook: true, github: true, microsoft: true },
      emit: async () => {},
      plugins: [],
      ...(methods === undefined ? {} : { methods }),
    });
    const ctx = await auth.$context;
    const user = await ctx.internalAdapter.createUser(
      { email: "only-google@example.test", name: "", emailVerified: true },
      { method: "oauth", oauth: { providerId: "google", profile: {} } },
    );
    const account = await ctx.internalAdapter.createAccount({
      userId: user.id,
      providerId: "google",
      accountId: "google-sub-1",
    });
    const session = await ctx.internalAdapter.createSession(user.id);
    const unlink = () =>
      auth.api.unlinkAccount({
        body: { accountId: String(account.id) },
        headers: new Headers({ authorization: `Bearer ${session.token}` }),
      });
    const accounts = async () =>
      (await env.DB.prepare("select count(*) as n from pithy_auth_accounts").first<{ n: number }>())?.n;
    return { unlink, accounts };
  }

  test("with no email method composed, the last provider is refused: it is the only way back in", async () => {
    const { unlink, accounts } = await googleOnlyUser({ magicLink: false, emailOtp: false, guest: false });
    await expect(unlink()).rejects.toMatchObject({ body: { code: "FAILED_TO_UNLINK_LAST_ACCOUNT" } });
    expect(await accounts()).toBe(1);
  });

  test("with one email method composed, the address still reaches the user, so the last provider may go", async () => {
    for (const methods of [
      { magicLink: true, emailOtp: false, guest: false },
      { magicLink: false, emailOtp: true, guest: false },
    ]) {
      const { unlink, accounts } = await googleOnlyUser(methods);
      await expect(unlink()).resolves.toMatchObject({ status: true });
      expect(await accounts()).toBe(0);
      await env.DB.prepare("delete from pithy_auth_sessions").run();
      await env.DB.prepare("delete from pithy_auth_users").run();
    }
  });

  test("an instance built without methods composes both, so the last provider may go", async () => {
    const { unlink, accounts } = await googleOnlyUser(undefined);
    await expect(unlink()).resolves.toMatchObject({ status: true });
    expect(await accounts()).toBe(0);
  });
});
