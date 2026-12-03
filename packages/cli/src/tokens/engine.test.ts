// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pageViews } from "@pithy-sh/basin/src/testing/exampleTables";
import { CloudflareNotConfiguredError } from "@pithy-sh/cloudflare/src/client/errors";
import type {
  AccountTokenSummary,
  MintedAccountToken,
  TokenPermission,
} from "@pithy-sh/cloudflare/src/tokens/accountTokensManager";
import { resolveProfile, resolveTokenProfiles } from "@pithy-sh/cloudflare/src/tokens/profiles";
import { RUNTIME_PROFILE, RUNTIME_TOKEN_SECRET } from "@pithy-sh/cloudflare/src/tokens/runtime";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { PithyError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { NAMESPACE_LIMITS } from "@pithy-sh/core/src/naming/limits";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/define/lakehouse";
import { queryRuns } from "@pithy-sh/lakehouse/src/queries/runLog";
import { media } from "@pithy-sh/media/src/capability";
import { SECRETS_RUNTIME_PERMISSIONS } from "@pithy-sh/secrets/src/manager/managerRegistry";
import {
  MANAGER_CF_API_TOKEN_SECRET,
  runtimeTokenName,
  runtimeTokenSecretName,
} from "@pithy-sh/secrets/src/provision/provisionSecrets";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  type AccountTokenControl,
  forgetProfileToken,
  listProfileTokens,
  listSupersededTokens,
  mintProfileToken,
  revokeProfileToken,
  rotateProfileToken,
  type TokenAuditEvent,
  type TokenEngine,
  tokenName,
  tokenPrefix,
  tokenStoreEntryName,
} from "./engine";
import { writeMintedToken } from "./mintedTokens";

function fakeControl(overrides: Partial<AccountTokenControl> = {}): AccountTokenControl & {
  minted: string[];
  rolled: string[];
  deletedById: string[];
  deletedByName: string[];
  policies: TokenPermission[][];
} {
  const state = {
    minted: [] as string[],
    rolled: [] as string[],
    deletedById: [] as string[],
    deletedByName: [] as string[],
    // Every policy set handed to Cloudflare, mint or roll — the token's actual scope, which is the
    // thing #651 was wrong about and the only thing worth asserting on.
    //
    // **Recording a roll's permissions is a true statement about the real control plane, and was not
    // always.** `rollToken` used to roll the value and drop the policy set on the floor, so this fake
    // recorded a scope change Cloudflare never saw and every assertion here passed over the defect. The
    // fake is not what fixed that — `accountTokensManager.test.ts` now holds the real manager to
    // applying the policies through `accounts.tokens.update` against a mocked SDK, and this fake is
    // only allowed to model the contract that file proves.
    policies: [] as TokenPermission[][],
  };
  return {
    ...state,
    // `Workers Routes Write` is the only name the engine resolves; anything else is a caller's bug.
    resolvePermissionGroups: vi.fn(async (names: string[]) => names.map((name) => ({ id: `pg:${name}` }))),
    mintToken: vi.fn(async (name: string, permissions: TokenPermission[]): Promise<MintedAccountToken> => {
      state.minted.push(name);
      state.policies.push(permissions);
      return { id: `new-${name}`, value: `value-${name}`, name };
    }),
    rollToken: vi.fn(async (name: string, permissions: TokenPermission[]): Promise<MintedAccountToken> => {
      state.rolled.push(name);
      state.policies.push(permissions);
      return { id: `rolled-${name}`, value: `value-${name}`, name };
    }),
    findTokenByName: vi.fn(async (): Promise<AccountTokenSummary | null> => null),
    listTokens: vi.fn(async (): Promise<AccountTokenSummary[]> => []),
    deleteToken: vi.fn(async (id: string) => {
      state.deletedById.push(id);
    }),
    deleteTokensByName: vi.fn(async (name: string): Promise<number> => {
      state.deletedByName.push(name);
      return 1;
    }),
    ...overrides,
  };
}

/**
 * A capability whose Worker calls Cloudflare, so the `runtime` profile resolves (#728). It uses the
 * **real** `SECRETS_RUNTIME_PERMISSIONS`, not a copy, so a change to what the manager needs shows up here
 * as a failing assertion rather than as a mint quietly carrying the wrong grants.
 */
const secretsCap = defineCapability({
  name: "secrets",
  requiredBindings: [],
  runtimePermissions: SECRETS_RUNTIME_PERMISSIONS,
});

/** The project every engine in this suite is scoped to. */
const PROJECT = "acme";

function engineWith(dir: string, tokens: AccountTokenControl, extra: Partial<TokenEngine> = {}): TokenEngine {
  return {
    accountId: "acct-1",
    project: PROJECT,
    projectDir: dir,
    // A minted token goes to `<config>/<project>/tokens.json` now (#182), so the config directory is the
    // seam that keeps this suite off the operator's real one — which holds their live Cloudflare tokens.
    paths: { platform: "linux", homedir: "/home/nobody", env: { PITHY_CONFIG_DIR: join(dir, "config") } },
    tokens,
    profiles: resolveTokenProfiles([secretsCap]),
    ...extra,
  };
}

/** Where a minted `dev-vars` token lands for this fixture. */
function tokensFile(dir: string): string {
  return join(dir, "config", PROJECT, "tokens.json");
}

describe("tokenName", () => {
  test("is a stable <project>-<env>-<profile> identity", () => {
    expect(tokenName(PROJECT, "staging", "ci-system")).toBe("acme-staging-ci-system");
  });

  test("two projects in one account never share a token name", () => {
    // `revoke` deletes every account token of the name it computes, so a collision here would make one
    // project's revoke take out the other's live CI credential.
    expect(tokenName("acme", "staging", "ci-system")).not.toBe(tokenName("globex", "staging", "ci-system"));
  });
});

describe("tokenPrefix", () => {
  test("is the ownership filter every one of a project's env tokens starts with", () => {
    expect(tokenPrefix(PROJECT, "staging")).toBe("acme-staging-");
    expect(tokenName(PROJECT, "staging", "ci-system").startsWith(tokenPrefix(PROJECT, "staging"))).toBe(true);
    expect(tokenName("globex", "staging", "ci-system").startsWith(tokenPrefix(PROJECT, "staging"))).toBe(false);
  });
});

describe("tokenStoreEntryName", () => {
  test("the runtime profile resolves the entry provisioning writes, one per environment (#728)", () => {
    // `pithy token mint runtime` and `pithy secrets provision` must land on one entry — the one every
    // Worker's RUNTIME_CF_API_TOKEN binding reads. Diverge and the operator rolls a credential no Worker sees.
    const profile = resolveProfile(resolveTokenProfiles([secretsCap]), RUNTIME_PROFILE);
    for (const env of ["staging", "prod"] as const) {
      expect(tokenStoreEntryName(PROJECT, env, profile)).toBe(runtimeTokenSecretName(PROJECT, env));
      expect(tokenName(PROJECT, env, RUNTIME_PROFILE)).toBe(runtimeTokenName(PROJECT, env));
    }
  });

  test("an environment-scoped profile gets one entry per environment, scoped to the project", () => {
    const profile = resolveProfile(resolveTokenProfiles([secretsCap]), "ci-system");
    expect(tokenStoreEntryName(PROJECT, "staging", profile)).toBe("acme-staging-cf-token-ci-system");
    expect(tokenStoreEntryName(PROJECT, "prod", profile)).toBe("acme-prod-cf-token-ci-system");
    // The `.dev.vars` variable key is untouched — CI reads it by name.
    expect(profile.secret).toBe("CF_TOKEN_CI_SYSTEM");
  });
});

describe("mintProfileToken", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-engine-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("mints the ci-system token, writes it to dev-vars (its default), and audits success", async () => {
    const tokens = fakeControl();
    const audited: TokenAuditEvent[] = [];
    const result = await mintProfileToken(
      engineWith(dir, tokens, { audit: async (e) => void audited.push(e) }),
      "ci-system",
      "staging",
    );

    expect(tokens.rolled).toEqual(["acme-staging-ci-system"]);
    expect(result.sink).toEqual({ sink: "dev-vars", location: tokensFile(dir) });
    expect(JSON.parse(await readFile(tokensFile(dir), "utf8"))).toEqual({
      staging: { CF_TOKEN_CI_SYSTEM: "value-acme-staging-ci-system" },
    });
    expect(audited[0]).toMatchObject({
      action: "cloudflare/token_minted",
      outcome: "success",
      profile: "ci-system",
      store: "dev-vars",
    });
  });

  test("the runtime profile writes to CF Secrets Store under the environment's project-scoped entry (#728)", async () => {
    const tokens = fakeControl();
    const putSecret = vi.fn(async () => {});
    const result = await mintProfileToken(engineWith(dir, tokens, { putSecret }), "runtime", "prod");

    // The entry provisioning writes and every Worker binds — not the profile's binding name.
    expect(putSecret).toHaveBeenCalledWith(runtimeTokenSecretName(PROJECT, "prod"), "value-acme-prod-runtime");
    expect(putSecret).not.toHaveBeenCalledWith(RUNTIME_TOKEN_SECRET, expect.anything());
    expect(tokens.rolled).toEqual([runtimeTokenName(PROJECT, "prod")]);
    expect(result.sink.sink).toBe("secrets-store");
  });

  test("rolls to the current scope even when a token already exists — extensibility takes effect", async () => {
    // A prior token's value is on disk, but mint still rolls: adding a capability's ciPermissions must
    // take effect on the next mint, so reusing the old (narrower) token is exactly what we must not do.
    await mkdir(join(dir, "config", PROJECT), { recursive: true });
    await writeFile(tokensFile(dir), JSON.stringify({ staging: { CF_TOKEN_CI_SYSTEM: "old-narrow-token" } }));
    const tokens = fakeControl({
      findTokenByName: vi.fn(async () => ({ id: "tok-1", name: "acme-staging-ci-system", status: "active" as const })),
    });

    const result = await mintProfileToken(engineWith(dir, tokens), "ci-system", "staging");

    expect(tokens.rolled).toEqual(["acme-staging-ci-system"]); // re-minted with current scope
    expect(result.value).toBe("value-acme-staging-ci-system"); // not the stale on-disk value
    expect(JSON.parse(await readFile(tokensFile(dir), "utf8"))).toEqual({
      staging: { CF_TOKEN_CI_SYSTEM: "value-acme-staging-ci-system" },
    });
  });

  test("a profile with no store and no declared secret backend fails with actionable guidance", async () => {
    const tokens = fakeControl();
    // A profile with no defaultStore; secretBackend returns undefined (not declared).
    const engine: TokenEngine = {
      accountId: "acct-1",
      project: PROJECT,
      projectDir: dir,
      tokens,
      profiles: { widgets: { name: "widgets", permissions: ["d1:read"], secret: "CF_TOKEN_WIDGETS", description: "" } },
      secretBackend: () => undefined,
    };
    await expect(mintProfileToken(engine, "widgets", "staging")).rejects.toThrow(PithyError);
  });

  test("--store override redirects the destination (e.g. ephemeral)", async () => {
    const tokens = fakeControl();
    const result = await mintProfileToken(engineWith(dir, tokens), "ci-system", "staging", { store: "ephemeral" });
    expect(tokens.rolled).toEqual(["acme-staging-ci-system"]);
    expect(result.sink.sink).toBe("ephemeral");
  });

  test("audits a failure and rethrows when minting fails; a missing audit sink is a no-op", async () => {
    const tokens = fakeControl({ rollToken: vi.fn(async () => Promise.reject(new Error("mint boom"))) });
    const audited: TokenAuditEvent[] = [];
    await expect(
      mintProfileToken(engineWith(dir, tokens, { audit: async (e) => void audited.push(e) }), "ci-system", "staging"),
    ).rejects.toThrow("mint boom");
    expect(audited[0]).toMatchObject({ action: "cloudflare/token_minted", outcome: "failure" });

    const plain = fakeControl();
    await expect(mintProfileToken(engineWith(dir, plain), "ci-system", "staging")).resolves.toBeDefined();
  });
});

describe("listProfileTokens", () => {
  test("returns only this project's tokens for this env, mapped to profile, with no values", async () => {
    const tokens = fakeControl({
      listTokens: vi.fn(async () => [
        { id: "t1", name: "acme-staging-ci-system", status: "active" as const },
        { id: "t2", name: "acme-prod-secrets", status: "active" as const },
        { id: "t3", name: "some-other-token", status: "active" as const },
      ]),
    });
    const list = await listProfileTokens(engineWith(".", tokens), "staging");
    expect(list).toEqual([
      {
        profile: "ci-system",
        env: "staging",
        name: "acme-staging-ci-system",
        tokenId: "t1",
        status: "active",
        // No declared domain in this fixture, so there is no route to attach and no zone to scope.
        routeScope: "not-required",
        // The fixture's tokens carry no policies, so what they grant cannot be said either way.
        grants: "unknown",
      },
    ]);
    expect(JSON.stringify(list)).not.toContain("value");
  });

  test("never lists another project's token, even for the same profile and env", async () => {
    // The account token list is account-wide. Anything listed here is something the CLI offers to
    // rotate and revoke, so a neighboring project's credential must never appear in it.
    const tokens = fakeControl({
      listTokens: vi.fn(async () => [
        { id: "t1", name: "acme-staging-ci-system", status: "active" as const },
        { id: "t2", name: "globex-staging-ci-system", status: "active" as const },
      ]),
    });
    const list = await listProfileTokens(engineWith(".", tokens), "staging");
    expect(list.map((token) => token.name)).toEqual(["acme-staging-ci-system"]);
  });

  test("a profile that fits is carried whole — a token label has no Cloudflare cap to hash against", () => {
    // This used to come back as `acme-staging-secrets-manage-2f8e11`: hashed at 63, R2's number,
    // against a namespace that publishes no length limit at all. A token name nobody can read is a
    // token nobody revokes.
    const profile = "secrets-manager-cloudflare-api-token-consumer";
    expect(tokenName(PROJECT, "staging", profile)).toBe(`${PROJECT}-staging-${profile}`);
  });

  test("recovers the profile by reverse lookup, so a truncated name still resolves", async () => {
    // Past the API-token budget the trailing segment is truncated and hashed, so the segment on the
    // wire is not the profile name. Slicing the prefix off would return that mangled string; composing
    // each known profile's name and matching exactly is what survives. Sized off the budget, not a
    // literal, so it keeps testing truncation if the ceiling moves.
    const long = "a-worker-consumer-profile-".repeat(NAMESPACE_LIMITS.apiToken.maxLength).slice(0, 200);
    const profiles = {
      [long]: {
        name: long,
        permissions: ["d1:read" as const],
        secret: "CF_TOKEN_LONG",
        defaultStore: "ephemeral" as const,
        description: "",
      },
    };
    const wireName = tokenName(PROJECT, "staging", long);
    expect(wireName).not.toContain(long); // truncated — the slice-based parse could not recover this
    const tokens = fakeControl({
      listTokens: vi.fn(async () => [{ id: "t1", name: wireName, status: "active" as const }]),
    });

    const list = await listProfileTokens(engineWith(".", tokens, { profiles }), "staging");
    expect(list).toEqual([
      {
        profile: long,
        env: "staging",
        name: wireName,
        tokenId: "t1",
        status: "active",
        routeScope: "not-required",
        grants: "unknown",
      },
    ]);
  });
});

describe("rotateProfileToken", () => {
  test("creates a new token, stores it, and deletes the prior one (two-step); keepPrevious retains it", async () => {
    const tokens = fakeControl({
      listTokens: vi.fn(async () => [{ id: "old-1", name: "acme-staging-ci-system", status: "active" as const }]),
    });
    const audited: TokenAuditEvent[] = [];
    const result = await rotateProfileToken(
      engineWith(".", tokens, { audit: async (e) => void audited.push(e) }),
      "ci-system",
      "staging",
      { store: "ephemeral" },
    );
    expect(tokens.minted).toEqual(["acme-staging-ci-system"]);
    expect(tokens.deletedById).toEqual(["old-1"]);
    expect(result.tokenId).toBe("new-acme-staging-ci-system");
    expect(audited[0]).toMatchObject({ action: "cloudflare/token_rotated", outcome: "success" });

    const kept = fakeControl({
      listTokens: vi.fn(async () => [{ id: "old-2", name: "acme-staging-ci-system", status: "active" as const }]),
    });
    await rotateProfileToken(engineWith(".", kept), "ci-system", "staging", { store: "ephemeral", keepPrevious: true });
    expect(kept.deletedById).toEqual([]);
  });
});

describe("revokeProfileToken", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-token-revoke-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /**
   * A revoked token's plaintext has no argument for staying (#762). The account-side delete is the
   * operation, and clearing the local copy is part of it — reported, never load-bearing.
   */
  test("drops that profile's local value for that environment, and says so", async () => {
    const engine = engineWith(dir, fakeControl());
    await writeMintedToken(PROJECT, "prod", "CF_TOKEN_CI_SYSTEM", "prod-value", engine.paths);
    await writeMintedToken(PROJECT, "staging", "CF_TOKEN_CI_SYSTEM", "staging-value", engine.paths);

    const result = await revokeProfileToken(engine, "ci-system", "prod");

    expect(result).toMatchObject({ revoked: 1, localCopy: "forgotten", location: tokensFile(dir) });
    expect(JSON.parse(await readFile(tokensFile(dir), "utf8"))).toEqual({
      staging: { CF_TOKEN_CI_SYSTEM: "staging-value" },
    });
  });

  test("no file, or no such key, is `absent` — and the revoke is the same revoke", async () => {
    const engine = engineWith(dir, fakeControl());
    expect(await revokeProfileToken(engine, "ci-system", "prod")).toMatchObject({ revoked: 1, localCopy: "absent" });

    await writeMintedToken(PROJECT, "staging", "CF_TOKEN_CI_SYSTEM", "staging-value", engine.paths);
    expect(await revokeProfileToken(engine, "ci-system", "prod")).toMatchObject({ revoked: 1, localCopy: "absent" });
  });

  test("**a file it cannot read cannot fail the revoke** — the cleanup is `uncleared` and the file is untouched", async () => {
    const engine = engineWith(dir, fakeControl());
    await mkdir(join(dir, "config", PROJECT), { recursive: true });
    const held = '{ not json "a-live-credential"';
    await writeFile(tokensFile(dir), held, { mode: 0o600 });

    const result = await revokeProfileToken(engine, "ci-system", "prod");

    expect(result.revoked).toBe(1);
    expect(result.localCopy).toBe("uncleared");
    expect(result.localCopyProblem).toContain(tokensFile(dir));
    expect(JSON.stringify(result)).not.toContain("a-live-credential");
    expect(await readFile(tokensFile(dir), "utf8")).toBe(held);
  });

  test("a failed account-side delete clears nothing locally", async () => {
    const engine = engineWith(
      dir,
      fakeControl({
        deleteTokensByName: vi.fn(async () => {
          throw new Error("rate limited");
        }),
      }),
    );
    await writeMintedToken(PROJECT, "prod", "CF_TOKEN_CI_SYSTEM", "prod-value", engine.paths);

    await expect(revokeProfileToken(engine, "ci-system", "prod")).rejects.toThrow(/rate limited/);
    expect(JSON.parse(await readFile(tokensFile(dir), "utf8"))).toEqual({ prod: { CF_TOKEN_CI_SYSTEM: "prod-value" } });
  });

  /**
   * `secrets` left the registry when `runtime` replaced it (#728), and `pithy doctor` still names
   * `token revoke secrets --env <env>` for the old token. Its local copy is keyed by the variable the
   * retired profile wrote, so the cleanup knows that key without the registry.
   */
  test("a superseded profile's revoke clears its local copy too", async () => {
    const engine = engineWith(dir, fakeControl());
    await writeMintedToken(PROJECT, "prod", MANAGER_CF_API_TOKEN_SECRET, "old-manager-value", engine.paths);
    await writeMintedToken(PROJECT, "prod", "CF_TOKEN_CI_SYSTEM", "ci-value", engine.paths);

    const result = await revokeProfileToken(engine, "secrets", "prod");

    expect(result).toMatchObject({ revoked: 1, localCopy: "forgotten", location: tokensFile(dir) });
    expect(result.localCopyProblem).toBeUndefined();
    expect(JSON.parse(await readFile(tokensFile(dir), "utf8"))).toEqual({ prod: { CF_TOKEN_CI_SYSTEM: "ci-value" } });
    expect(await revokeProfileToken(engine, "secrets", "staging")).toMatchObject({ revoked: 1, localCopy: "absent" });
  });

  test("deletes every token of the profile's name and audits the revoke", async () => {
    const tokens = fakeControl();
    const audited: TokenAuditEvent[] = [];
    const result = await revokeProfileToken(
      engineWith(".", tokens, { audit: async (e) => void audited.push(e) }),
      "ci-system",
      "prod",
    );
    expect(tokens.deletedByName).toEqual([tokenName(PROJECT, "prod", "ci-system")]);
    expect(result.revoked).toBe(1);
    expect(audited[0]).toMatchObject({
      action: "cloudflare/token_revoked",
      outcome: "success",
      profile: "ci-system",
      env: "prod",
    });
  });
});

/**
 * `pithy token forget` (#762): drop a minted token's local copy and leave the token live.
 *
 * The check is Cloudflare's own `last_used_on`. A `null` there means nothing has ever authenticated with
 * the token, so the file may hold its only copy and dropping it strands the credential — that is refused.
 * Anything that cannot be read falls back to a prompt, and with nobody to ask, to the drop: a local file
 * operation must not fail for being offline, and `pithy token rotate` recovers an unwanted drop.
 */
describe("forgetProfileToken", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-token-forget-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const NAME = tokenName(PROJECT, "prod", "ci-system");

  function listing(tokens: AccountTokenSummary[]): AccountTokenControl {
    return fakeControl({ listTokens: vi.fn(async () => tokens) });
  }

  async function seeded(tokens: AccountTokenControl | undefined, extra: Partial<TokenEngine> = {}) {
    const engine = { ...engineWith(dir, tokens ?? fakeControl(), extra), tokens };
    await writeMintedToken(PROJECT, "prod", "CF_TOKEN_CI_SYSTEM", "prod-value", engine.paths);
    await writeMintedToken(PROJECT, "staging", "CF_TOKEN_CI_SYSTEM", "staging-value", engine.paths);
    return engine;
  }

  async function held(): Promise<unknown> {
    return JSON.parse(await readFile(tokensFile(dir), "utf8"));
  }

  test("a token Cloudflare has seen used is dropped locally, and the token itself is left alone", async () => {
    const tokens = listing([{ id: "t1", name: NAME, status: "active", last_used_on: "2026-10-14T00:40:19Z" }]);
    const audited: TokenAuditEvent[] = [];
    const engine = await seeded(tokens, { audit: async (event) => void audited.push(event) });
    const confirm = vi.fn(async () => {});

    const result = await forgetProfileToken(engine, "ci-system", "prod", { confirm });

    expect(result).toEqual({
      profile: "ci-system",
      env: "prod",
      localCopy: "forgotten",
      location: tokensFile(dir),
      usage: "used",
    });
    expect(await held()).toEqual({ staging: { CF_TOKEN_CI_SYSTEM: "staging-value" } });
    expect(confirm).not.toHaveBeenCalled();
    // Live in Cloudflare: nothing was deleted, rolled or minted.
    expect(tokens.deleteToken).not.toHaveBeenCalled();
    expect(tokens.deleteTokensByName).not.toHaveBeenCalled();
    expect(tokens.rollToken).not.toHaveBeenCalled();
    expect(tokens.mintToken).not.toHaveBeenCalled();
    expect(audited).toEqual([
      {
        action: "cloudflare/token_forgotten",
        outcome: "success",
        profile: "ci-system",
        env: "prod",
        store: "dev-vars",
      },
    ]);
  });

  test("**refuses a token that has never been used — the file may hold its only copy**", async () => {
    const audited: TokenAuditEvent[] = [];
    const engine = await seeded(listing([{ id: "t1", name: NAME, last_used_on: null }]), {
      audit: async (event) => void audited.push(event),
    });

    const error = await forgetProfileToken(engine, "ci-system", "prod").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(PithyError);
    const payload = (error as PithyError).payload;
    expect(payload.message).toMatch(/never been used/);
    expect(payload.action).toContain("pithy token rotate ci-system --env prod");
    expect(`${payload.message} ${payload.action} ${payload.detail ?? ""}`).not.toContain("prod-value");
    // Nothing dropped, and the refusal is on the trail.
    expect(await held()).toEqual({
      prod: { CF_TOKEN_CI_SYSTEM: "prod-value" },
      staging: { CF_TOKEN_CI_SYSTEM: "staging-value" },
    });
    expect(audited).toEqual([
      { action: "cloudflare/token_forgotten", outcome: "failure", profile: "ci-system", env: "prod" },
    ]);
  });

  test("one unused token of the name is enough to refuse — `--keep-previous` leaves two", async () => {
    const engine = await seeded(
      listing([
        { id: "old", name: NAME, last_used_on: "2026-10-05T14:46:18Z" },
        { id: "new", name: NAME, last_used_on: null },
      ]),
    );
    await expect(forgetProfileToken(engine, "ci-system", "prod")).rejects.toThrow(/never been used/);
  });

  test("`--force` skips the check, and so the refusal", async () => {
    const tokens = listing([{ id: "t1", name: NAME, last_used_on: null }]);
    const engine = await seeded(tokens);

    const result = await forgetProfileToken(engine, "ci-system", "prod", { force: true });

    expect(result).toMatchObject({ localCopy: "forgotten", usage: "skipped" });
    expect(tokens.listTokens).not.toHaveBeenCalled();
  });

  test.each([
    ["no credentials to ask with", undefined],
    [
      "the account call failed",
      fakeControl({
        listTokens: vi.fn(async () => {
          throw new Error("getaddrinfo ENOTFOUND api.cloudflare.com");
        }),
      }),
    ],
    ["Cloudflare did not say", listing([{ id: "t1", name: NAME, status: "active" }])],
  ])("**%s: asks, when there is somebody to ask, and drops on a yes**", async (_label, tokens) => {
    const engine = await seeded(tokens);
    const confirm = vi.fn(async () => {});

    const result = await forgetProfileToken(engine, "ci-system", "prod", { confirm });

    expect(confirm).toHaveBeenCalledOnce();
    expect(result).toMatchObject({ localCopy: "forgotten", usage: "unreadable" });
  });

  test("an unreadable check with nobody to ask drops the value — offline is not a refusal", async () => {
    const engine = await seeded(undefined);

    expect(await forgetProfileToken(engine, "ci-system", "prod")).toMatchObject({
      localCopy: "forgotten",
      usage: "unreadable",
    });
    expect(await held()).toEqual({ staging: { CF_TOKEN_CI_SYSTEM: "staging-value" } });
  });

  test("a no at the prompt drops nothing", async () => {
    const engine = await seeded(undefined);
    const confirm = vi.fn(async () => {
      throw new Error("declined");
    });

    await expect(forgetProfileToken(engine, "ci-system", "prod", { confirm })).rejects.toThrow(/declined/);
    expect(await held()).toEqual({
      prod: { CF_TOKEN_CI_SYSTEM: "prod-value" },
      staging: { CF_TOKEN_CI_SYSTEM: "staging-value" },
    });
  });

  test("`--force` skips the prompt too", async () => {
    const engine = await seeded(undefined);
    const confirm = vi.fn(async () => {});

    expect(await forgetProfileToken(engine, "ci-system", "prod", { force: true, confirm })).toMatchObject({
      localCopy: "forgotten",
    });
    expect(confirm).not.toHaveBeenCalled();
  });

  test("a token that is no longer on the account is dropped — its value opens nothing", async () => {
    const engine = await seeded(listing([{ id: "other", name: "acme-prod-secrets", last_used_on: null }]));

    expect(await forgetProfileToken(engine, "ci-system", "prod")).toMatchObject({
      localCopy: "forgotten",
      usage: "no-live-token",
    });
  });

  test("nothing to forget is `absent`, asks nobody and reaches no account — so a re-run is the same run", async () => {
    const tokens = listing([{ id: "t1", name: NAME, last_used_on: null }]);
    const engine = { ...engineWith(dir, tokens), tokens };
    const confirm = vi.fn(async () => {});

    expect(await forgetProfileToken(engine, "ci-system", "prod", { confirm })).toEqual({
      profile: "ci-system",
      env: "prod",
      localCopy: "absent",
      location: tokensFile(dir),
      usage: "skipped",
    });
    expect(tokens.listTokens).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
  });

  test("a tokens file it cannot read is refused, not read as nothing to protect", async () => {
    const engine = { ...engineWith(dir, fakeControl()), tokens: undefined };
    await mkdir(join(dir, "config", PROJECT), { recursive: true });
    await writeFile(tokensFile(dir), "{ not json", { mode: 0o600 });

    await expect(forgetProfileToken(engine, "ci-system", "prod")).rejects.toThrow(PithyError);
  });

  test("an unknown profile is refused by name", async () => {
    const engine = await seeded(undefined);
    await expect(forgetProfileToken(engine, "nope", "prod")).rejects.toThrow(/Unknown token profile: nope/);
  });

  test("the key is the profile's secret, verbatim — never the project-scoped store entry", async () => {
    // `tokens.json` is keyed by what a pipeline reads, `RUNTIME_CF_API_TOKEN`, so that is what goes.
    const profile = resolveProfile(resolveTokenProfiles([secretsCap]), RUNTIME_PROFILE);
    const engine = { ...engineWith(dir, fakeControl()), tokens: undefined };
    await writeMintedToken(PROJECT, "prod", profile.secret, "v", engine.paths);

    await forgetProfileToken(engine, RUNTIME_PROFILE, "prod");

    expect(await held()).toEqual({});
  });
});

/**
 * Which operations actually need `engine.profiles` — the property `pithy token`'s refusal is built on.
 *
 * When the project's capability set is unknowable, `buildEngine` makes `profiles` a getter that throws, so
 * the refusal lands on the operations that read it and nowhere else. That is only safe while this split
 * holds, and the split is not obvious from the call sites: `revoke` is one line away from reaching for a
 * profile it does not need. Asserted directly, in both directions, so a later edit that adds a `profiles`
 * read to `revoke` fails here rather than silently taking `pithy token revoke` away from an operator in a
 * credential leak — the shape `#454` is about, with no `--local-only` to fall back on.
 */
describe("which operations read the profile registry", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-token-profiles-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** An engine whose profile registry is unreadable — exactly what an unknowable capability set produces. */
  function engineWithUnreadableProfiles(tokens: AccountTokenControl): TokenEngine {
    const engine = engineWith(dir, tokens);
    return Object.defineProperty(engine, "profiles", {
      get(): never {
        // The same class `tokenProfiles` refuses with, so this stands in for the real getter exactly.
        throw new ValidationError({
          message: "This project's capability set is unknown, so token permissions cannot be derived.",
        });
      },
    }) as TokenEngine;
  }

  test("**revoke does not need it — it deletes by a name composed from the root config alone**", async () => {
    // Since #762 a revoke also clears the profile's local copy, and that one step does read the
    // registry. It is the step that is allowed to fail: the delete still happens, and the cleanup says
    // it could not run rather than taking the revoke down with it.
    const tokens = fakeControl();
    const result = await revokeProfileToken(engineWithUnreadableProfiles(tokens), "ci-system", "prod");

    expect(result.revoked).toBe(1);
    expect(result.localCopy).toBe("uncleared");
    expect(result.localCopyProblem).toMatch(/capability set is unknown/);
    expect(tokens.deletedByName).toEqual([tokenName(PROJECT, "prod", "ci-system")]);
  });

  test("mint, rotate and list do — each resolves a profile before anything else", async () => {
    const engine = engineWithUnreadableProfiles(fakeControl());

    await expect(mintProfileToken(engine, "ci-system", "prod")).rejects.toThrow(/capability set is unknown/);
    await expect(rotateProfileToken(engine, "ci-system", "prod")).rejects.toThrow(/capability set is unknown/);
    await expect(listProfileTokens(engine, "prod")).rejects.toThrow(/capability set is unknown/);
  });
});

/**
 * #651 — the CI token and the route it could not attach.
 *
 * `pithy deploy` of an environment with a declared domain ends in `POST /zones/<zone>/workers/routes`.
 * The `ci-system` token carried one account-scoped policy and no zone resource, so that call answered
 * "No access to the specified resource" and no CI deploy of a custom domain could ever work.
 *
 * Asserted on the policy sets handed to Cloudflare, because that is the token.
 */
describe("mintProfileToken — a lakehouse's runtime grants", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-lakehouse-mint-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** The permission group names the runtime mint handed Cloudflare, across every policy it sent. */
  async function mintedGroups(schedules: boolean, withQueries = false): Promise<string[]> {
    const tokens = fakeControl();
    const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, queryRuns], schedules });
    const queries = withQueries ? { lakehouse: "analytics", authorPower: "analytics:author" } : undefined;
    const profiles = resolveTokenProfiles([secretsCap, lakehouse({ lakehouses: [analytics], queries })]);
    await mintProfileToken(engineWith(dir, tokens, { profiles, putSecret: vi.fn(async () => {}) }), "runtime", "prod");
    return (tokens.policies[0] ?? []).flatMap((policy) => policy.permissionGroupNames);
  }

  test("a lakehouse with schedules: true mints the runtime token with Basin Catalog Write and R2 Write", async () => {
    const groups = await mintedGroups(true);
    expect(groups).toEqual(
      expect.arrayContaining(["Workers R2 SQL Read", "Workers R2 Data Catalog Write", "Workers R2 Storage Write"]),
    );
  });

  test("a lakehouse without it keeps R2 Read, and asks for no write", async () => {
    const groups = await mintedGroups(false);
    expect(groups).toEqual(expect.arrayContaining(["Workers R2 SQL Read", "Workers R2 Storage Read"]));
    expect(groups).not.toContain("Workers R2 Storage Write");
    expect(groups).not.toContain("Workers R2 Data Catalog Write");
  });

  test("a lakehouse saved queries record their runs in, without schedules: true, keeps R2 Read too", async () => {
    const groups = await mintedGroups(false, true);
    expect(groups).toEqual(expect.arrayContaining(["Workers R2 SQL Read", "Workers R2 Storage Read"]));
    expect(groups).not.toContain("Workers R2 Storage Write");
    expect(groups).not.toContain("Workers R2 Data Catalog Write");
  });
});

describe("mintProfileToken — route zones", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-routezones-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** A route-zone resolver over a fixed answer, counted. */
  function zonesResolving(zoneIds: string[]) {
    return vi.fn(async () =>
      zoneIds.map((zoneId, index) => ({
        worker: `w${index}`,
        domain: `staging.w${index}.example.com`,
        zone: "example.com",
        zoneId,
      })),
    );
  }

  test("a project declaring a domain mints ci-system with the route group scoped to that zone", async () => {
    const tokens = fakeControl();
    await mintProfileToken(engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a"]) }), "ci-system", "staging");

    expect(tokens.policies[0]).toEqual([
      {
        permissionGroupNames: [
          "Workers Scripts Write",
          "D1 Read",
          "D1 Write",
          "Secrets Store Read",
          "Secrets Store Write",
        ],
        resources: { "com.cloudflare.api.account.acct-1": "*" },
      },
      {
        permissionGroupNames: ["Workers Routes Write"],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
    ]);
  });

  test("two Workers on one zone name it once; two zones are both named", async () => {
    const tokens = fakeControl();
    await mintProfileToken(
      engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a", "zone-b", "zone-a"]) }),
      "ci-system",
      "staging",
    );
    expect(tokens.policies[0]?.[1]?.resources).toEqual({
      "com.cloudflare.api.account.zone.zone-a": "*",
      "com.cloudflare.api.account.zone.zone-b": "*",
    });
  });

  test("the route policy grants routes on a zone and nothing that alters one", async () => {
    const tokens = fakeControl();
    await mintProfileToken(engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a"]) }), "ci-system", "staging");
    const names = (tokens.policies[0] ?? []).flatMap((policy) => policy.permissionGroupNames);
    expect(names.filter((name) => name.startsWith("Zone "))).toEqual([]);
    // And no policy is account-wide except the account one.
    const zonePolicies = (tokens.policies[0] ?? []).filter((policy) =>
      policy.permissionGroupNames.includes("Workers Routes Write"),
    );
    for (const policy of zonePolicies) {
      for (const key of Object.keys(policy.resources)) {
        expect(key.startsWith("com.cloudflare.api.account.zone.")).toBe(true);
      }
    }
  });

  test("a composition routing inbound mail mints ci-system with Email Routing on the zones holding its addresses", async () => {
    const tokens = fakeControl();
    await mintProfileToken(
      engineWith(dir, tokens, { inboundZones: vi.fn(async () => ["zone-mail"]) }),
      "ci-system",
      "staging",
    );
    expect(tokens.policies[0]?.[1]).toEqual({
      permissionGroupNames: ["Zone Read", "Zone Settings Read", "Email Routing Rules Write"],
      resources: { "com.cloudflare.api.account.zone.zone-mail": "*" },
    });
    // Never on the account resource, where a zone-level group grants nothing.
    expect(tokens.policies[0]?.[0]?.permissionGroupNames).not.toContain("Email Routing Rules Write");
  });

  test("a project declaring no domain mints exactly what it minted before", async () => {
    const withNone = fakeControl();
    await mintProfileToken(engineWith(dir, withNone, { routeZones: vi.fn(async () => []) }), "ci-system", "staging");
    const unaware = fakeControl();
    await mintProfileToken(engineWith(dir, unaware), "ci-system", "staging");

    expect(withNone.policies[0]).toHaveLength(1);
    expect(withNone.policies[0]).toEqual(unaware.policies[0]);
  });

  test("an unresolvable zone fails the mint before any token is written, and audits the failure", async () => {
    const tokens = fakeControl();
    const audited: TokenAuditEvent[] = [];
    const engine = engineWith(dir, tokens, {
      audit: async (e) => void audited.push(e),
      routeZones: vi.fn(async () => {
        throw new CloudflareNotConfiguredError({
          message: "This account holds no zone `other.com`.",
          action: "Add the zone, or fix `domains`.",
        });
      }),
    });

    await expect(mintProfileToken(engine, "ci-system", "staging")).rejects.toBeInstanceOf(CloudflareNotConfiguredError);
    // Nothing was minted or rolled — the whole point of resolving before the write.
    expect(tokens.rolled).toEqual([]);
    expect(tokens.minted).toEqual([]);
    expect(audited[0]).toMatchObject({ action: "cloudflare/token_minted", outcome: "failure" });
  });

  test("an explicit --permission narrowing means exactly what it says — no route policy rides along", async () => {
    // The route policy is part of the profile's *default* set, not a rider on every mint. An operator
    // narrowing `ci-system` by hand is making a statement about what this credential may do, and
    // silently adding a zone grant to it would make `--permission` a suggestion.
    const tokens = fakeControl();
    const routeZones = zonesResolving(["zone-a"]);
    await mintProfileToken(engineWith(dir, tokens, { routeZones }), "ci-system", "staging", {
      permissions: ["d1:read"],
    });
    expect(tokens.policies[0]).toEqual([
      { permissionGroupNames: ["D1 Read"], resources: { "com.cloudflare.api.account.acct-1": "*" } },
    ]);
    // And the zones are never even resolved: an override cannot fail a mint on a zone it will not use.
    expect(routeZones).not.toHaveBeenCalled();
  });

  test("a standing pithy.config.ts override narrows too — and the listing says why", async () => {
    // It still suppresses the route policy: a standing override is the adopter stating this
    // credential's permanent shape. What changed (#651 round three) is that the listing no longer
    // prints a re-mint remedy that this same override would undo.
    const tokens = fakeControl();
    await mintProfileToken(
      engineWith(dir, tokens, {
        routeZones: zonesResolving(["zone-a"]),
        override: (profile) => (profile === "ci-system" ? { permissions: ["d1:read"] } : undefined),
      }),
      "ci-system",
      "staging",
    );
    expect(tokens.policies[0]).toHaveLength(1);
  });

  test("a --permission narrowing of a token that already exists strips nothing", async () => {
    // #651 round four. The refusal that used to live here existed because the mint replaced the token's
    // policy set, so a one-off flag permanently re-scoped the credential CI deploys with. The mint is
    // value-only again, so the flag governs only what a *fresh* token would be minted with and the live
    // token's scope is untouched. Nothing to refuse.
    const rolled: string[] = [];
    const tokens = fakeControl({
      findTokenByName: vi.fn(async () => ({ id: "t1", name: "acme-staging-ci-system", status: "active" as const })),
      rollToken: vi.fn(async (name: string) => {
        rolled.push(name);
        return { id: "t1", value: "fresh", name };
      }),
    });
    await mintProfileToken(
      engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a"]) }),
      "ci-system",
      "staging",
      {
        permissions: ["d1:read"],
      },
    );
    expect(rolled).toEqual(["acme-staging-ci-system"]);
  });

  test("an unnarrowed mint of an existing token carries the route policy", async () => {
    const tokens = fakeControl({
      findTokenByName: vi.fn(async () => ({ id: "t1", name: "acme-staging-ci-system", status: "active" as const })),
    });
    await mintProfileToken(engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a"]) }), "ci-system", "staging");
    expect(tokens.policies[0]).toHaveLength(2);
  });

  test("an override of something other than the permissions keeps the route policy", async () => {
    // `--store` says nothing about scope, so it must not narrow one.
    const tokens = fakeControl();
    await mintProfileToken(
      engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a"]) }),
      "ci-system",
      "staging",
      {
        store: "ephemeral",
      },
    );
    expect(tokens.policies[0]).toHaveLength(2);
  });

  test("the runtime profile gets no route policy — it does not deploy", async () => {
    const tokens = fakeControl();
    const routeZones = zonesResolving(["zone-a"]);
    await mintProfileToken(
      engineWith(dir, tokens, { routeZones, putSecret: vi.fn(async () => {}) }),
      RUNTIME_PROFILE,
      "prod",
    );
    expect(tokens.policies[0]).toHaveLength(1);
    expect(routeZones).not.toHaveBeenCalled();
  });

  test("rotate carries the same route scope as mint", async () => {
    const tokens = fakeControl();
    await rotateProfileToken(
      engineWith(dir, tokens, { routeZones: zonesResolving(["zone-a"]) }),
      "ci-system",
      "staging",
    );
    expect(tokens.policies[0]?.[1]).toEqual({
      permissionGroupNames: ["Workers Routes Write"],
      resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
    });
  });
});

describe("listProfileTokens — grants (#728)", () => {
  /** A project composing secrets and media, so the runtime profile carries both. */
  const profiles = resolveTokenProfiles([secretsCap, media({})]);
  const RUNTIME_GROUPS = [
    "Secrets Store Read",
    "Secrets Store Write",
    "Images Write",
    "Stream Write",
    "Account Analytics Read",
  ];
  const accountPolicy = (...groups: string[]) => ({
    permission_groups: groups.map((group) => ({ id: `pg:${group}` })),
    resources: { "com.cloudflare.api.account.acct-1": "*" },
  });

  function listing(token: Partial<AccountTokenSummary>) {
    return fakeControl({
      listTokens: vi.fn(
        async (): Promise<AccountTokenSummary[]> => [
          { id: "t1", name: "acme-prod-runtime", status: "active", ...token },
        ],
      ),
    });
  }

  test("a runtime token minted before media was composed reads as missing — rotate, not mint", async () => {
    // A mint rolls the value and leaves the policies where they are, so it would hand back a fresh
    // secret that still cannot mint an upload or run the query. The listing says so before anyone tries.
    const tokens = listing({ policies: [accountPolicy("Secrets Store Read", "Secrets Store Write")] });
    const rows = await listProfileTokens(engineWith(".", tokens, { profiles }), "prod");
    expect(rows).toEqual([expect.objectContaining({ profile: "runtime", grants: "missing" })]);
  });

  test("a token carrying every group its profile names reads as current", async () => {
    const tokens = listing({ policies: [accountPolicy(...RUNTIME_GROUPS)] });
    const rows = await listProfileTokens(engineWith(".", tokens, { profiles }), "prod");
    expect(rows[0]?.grants).toBe("current");
  });

  test("a deny is the opposite of a grant", async () => {
    const tokens = listing({
      policies: [accountPolicy(...RUNTIME_GROUPS), { ...accountPolicy("Account Analytics Read"), effect: "deny" }],
    });
    const rows = await listProfileTokens(engineWith(".", tokens, { profiles }), "prod");
    expect(rows[0]?.grants).toBe("missing");
  });

  test("a disabled token is inactive whatever it carries", async () => {
    const tokens = listing({ status: "disabled", policies: [accountPolicy(...RUNTIME_GROUPS)] });
    const rows = await listProfileTokens(engineWith(".", tokens, { profiles }), "prod");
    expect(rows[0]?.grants).toBe("inactive");
  });

  test("policies Cloudflare did not return say unknown, never missing", async () => {
    const rows = await listProfileTokens(engineWith(".", listing({}), { profiles }), "prod");
    expect(rows[0]?.grants).toBe("unknown");
  });

  test("a group lookup that fails costs the column, never the listing", async () => {
    const tokens = listing({ policies: [accountPolicy("D1 Read")] });
    tokens.resolvePermissionGroups = vi.fn(async () => {
      throw new Error("no API Tokens Read");
    });
    const rows = await listProfileTokens(engineWith(".", tokens, { profiles }), "prod");
    expect(rows).toEqual([expect.objectContaining({ profile: "runtime", grants: "unknown" })]);
  });

  test("a standing override is what the token must carry, since that is what a rotate would mint", async () => {
    const tokens = listing({ policies: [accountPolicy("D1 Read")] });
    const rows = await listProfileTokens(
      engineWith(".", tokens, {
        profiles,
        override: (profile) => (profile === RUNTIME_PROFILE ? { permissions: ["d1:read"] } : undefined),
      }),
      "prod",
    );
    expect(rows[0]?.grants).toBe("current");
  });
});

describe("listSupersededTokens (#728)", () => {
  const listing = (...names: string[]) =>
    fakeControl({
      listTokens: vi.fn(
        async (): Promise<AccountTokenSummary[]> => names.map((name) => ({ id: `id-${name}`, name, status: "active" })),
      ),
    });

  test("names the manager's own tokens still in the account, beside a stored media token", async () => {
    const stored = {
      kind: "stored" as const,
      name: "media-storage-credentials",
      env: "prod",
      was: "x",
      supersededBy: "runtime" as const,
    };
    const result = await listSupersededTokens(
      engineWith(".", listing("acme-global-secrets-manager", "acme-prod-runtime"), {
        storedSuperseded: async () => stored,
      }),
      "prod",
    );
    expect(result.unasked).toBeNull();
    expect(result.found.map((token) => token.name)).toEqual([
      "acme-global-secrets-manager",
      "media-storage-credentials",
    ]);
  });

  test("a manager that cannot answer costs the stored line, never the listing", async () => {
    const result = await listSupersededTokens(
      engineWith(".", listing("acme-prod-secrets"), {
        storedSuperseded: async () => {
          throw new ValidationError({ message: "The prod secrets manager cannot say what it carries." });
        },
      }),
      "prod",
    );
    expect(result.found.map((token) => token.name)).toEqual(["acme-prod-secrets"]);
    expect(result.unasked).toBe("The prod secrets manager cannot say what it carries.");
  });

  test("nothing superseded, nothing named", async () => {
    expect(await listSupersededTokens(engineWith(".", listing("acme-prod-runtime")), "prod")).toEqual({
      found: [],
      unasked: null,
    });
  });
});

describe("listProfileTokens — route scope", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-routescope-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const routeZones = vi.fn(async () => [
    { worker: "api", domain: "staging.api.example.com", zone: "example.com", zoneId: "zone-a" },
  ]);

  function listing(policies?: AccountTokenSummary["policies"]) {
    return fakeControl({
      listTokens: vi.fn(
        async (): Promise<AccountTokenSummary[]> => [
          { id: "t1", name: "acme-staging-ci-system", status: "active", ...(policies ? { policies } : {}) },
        ],
      ),
    });
  }

  test("a token minted before route scoping reads as stale, so doctor and the operator can see it", async () => {
    // The whole record is the token's own policies. A `ci-system` token with only the account policy is
    // one minted before #651, and it will fail the next deploy of a domain.
    const tokens = listing([
      { permission_groups: [{ id: "pg:D1 Read" }], resources: { "com.cloudflare.api.account.acct-1": "*" } },
    ]);
    const rows = await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging");
    expect(rows[0]).toMatchObject({ profile: "ci-system", routeScope: "stale" });
  });

  test("a token carrying every required zone reads as scoped", async () => {
    const tokens = listing([
      { permission_groups: [{ id: "pg:D1 Read" }], resources: { "com.cloudflare.api.account.acct-1": "*" } },
      {
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
    ]);
    const rows = await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging");
    expect(rows[0]?.routeScope).toBe("scoped");
  });

  test("a project declaring no domain needs no route scope", async () => {
    const tokens = listing([
      { permission_groups: [{ id: "pg:D1 Read" }], resources: { "com.cloudflare.api.account.acct-1": "*" } },
    ]);
    const rows = await listProfileTokens(engineWith(dir, tokens, { routeZones: vi.fn(async () => []) }), "staging");
    expect(rows[0]?.routeScope).toBe("not-required");
  });

  test("a token whose policies Cloudflare did not return says unknown rather than stale", async () => {
    const rows = await listProfileTokens(engineWith(dir, listing(), { routeZones }), "staging");
    expect(rows[0]?.routeScope).toBe("unknown");
  });

  test("a zone-scoped policy that is not a route grant is not coverage", async () => {
    // The shape: a pre-#651 token somebody hand-widened in the dashboard with a zone-scoped read on the
    // same zone. The resource key matches and the token still cannot attach a route, so reading
    // coverage from resources alone calls it `scoped` and the notice falls silent.
    const tokens = listing([
      { permission_groups: [{ id: "pg:Zone Read" }], resources: { "com.cloudflare.api.account.zone.zone-a": "*" } },
    ]);
    const rows = await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging");
    expect(rows[0]?.routeScope).toBe("stale");
  });

  test("the route grant on the right zone is coverage", async () => {
    const tokens = listing([
      {
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("scoped");
  });

  test("the route grant on a different zone is not coverage for this one", async () => {
    const tokens = listing([
      {
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.other": "*" },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("stale");
  });

  test("a policy that did not say which groups it grants cannot be judged", async () => {
    const tokens = listing([{ resources: { "com.cloudflare.api.account.zone.zone-a": "*" } }]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe(
      "unknown",
    );
  });

  test("a token that names the zone nowhere is stale, whatever its groups say", async () => {
    // The regression #651 round three caught: requiring `permission_groups` to judge anything turned the
    // *original* stale token — one account policy, no zone resource at all — into `unknown`, and the
    // remedy stopped printing for exactly the shape it was written for. Absence of the resource is
    // decisive on its own; only a zone that IS named needs its groups read.
    const tokens = listing([{ resources: { "com.cloudflare.api.account.acct-1": "*" } }]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("stale");
  });

  test("a deny naming the route group on the zone is not coverage", async () => {
    const tokens = listing([
      {
        effect: "deny",
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("stale");
  });

  test("a deny beside an allow on the same zone still denies", async () => {
    const tokens = listing([
      {
        effect: "allow",
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
      {
        effect: "deny",
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("stale");
  });

  test("Cloudflare's nested zone-inside-account resource form is coverage", async () => {
    // `{ "com.cloudflare.api.account.<id>": { "com.cloudflare.api.account.zone.<zid>": "*" } }` — the
    // form Cloudflare's own docs give. Scanning only top-level keys read a working token as stale and
    // told the operator to re-mint something that already worked.
    const tokens = listing([
      {
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.acct-1": { "com.cloudflare.api.account.zone.zone-a": "*" } },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("scoped");
  });

  test("an all-zones grant covers the declared zone", async () => {
    const tokens = listing([
      {
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.acct-1": { "com.cloudflare.api.account.zone.*": "*" } },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("scoped");
  });

  test("a token that is not active cannot attach a route, whatever its policies say", async () => {
    // #651 round four. A `disabled` or `expired` token with a perfect policy set is refused by
    // Cloudflare on every call, so calling it `scoped` tells an operator their deploy will work.
    for (const status of ["disabled", "expired"] as const) {
      const tokens = fakeControl({
        listTokens: vi.fn(
          async (): Promise<AccountTokenSummary[]> => [
            {
              id: "t1",
              name: "acme-staging-ci-system",
              status,
              policies: [
                {
                  permission_groups: [{ id: "pg:Workers Routes Write" }],
                  resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
                },
              ],
            },
          ],
        ),
      });
      const rows = await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging");
      expect(rows[0]?.routeScope, status).toBe("inactive");
    }
  });

  test("an active token with the grant still reads scoped", async () => {
    const tokens = listing([
      {
        permission_groups: [{ id: "pg:Workers Routes Write" }],
        resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
      },
    ]);
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("scoped");
  });

  test("a token whose status the response did not carry is judged on its policies alone", async () => {
    const tokens = fakeControl({
      listTokens: vi.fn(
        async (): Promise<AccountTokenSummary[]> => [
          {
            id: "t1",
            name: "acme-staging-ci-system",
            policies: [
              {
                permission_groups: [{ id: "pg:Workers Routes Write" }],
                resources: { "com.cloudflare.api.account.zone.zone-a": "*" },
              },
            ],
          },
        ],
      ),
    });
    expect((await listProfileTokens(engineWith(dir, tokens, { routeZones }), "staging"))[0]?.routeScope).toBe("scoped");
  });

  test("a standing override that strips the grant reads `overridden`, not `stale`", async () => {
    // The state where "run pithy token mint" is a lie: the mint would re-scope the token to exactly what
    // it has now, because the override removes the route policy from every mint.
    const tokens = listing([{ resources: { "com.cloudflare.api.account.acct-1": "*" } }]);
    const rows = await listProfileTokens(
      engineWith(dir, tokens, {
        routeZones,
        override: (profile) => (profile === "ci-system" ? { permissions: ["d1:read"] } : undefined),
      }),
      "staging",
    );
    expect(rows[0]?.routeScope).toBe("overridden");
  });

  test("an override of something other than the permissions is not an override of the grant", async () => {
    const tokens = listing([{ resources: { "com.cloudflare.api.account.acct-1": "*" } }]);
    const rows = await listProfileTokens(
      engineWith(dir, tokens, { routeZones, override: () => ({ store: "ephemeral" as const }) }),
      "staging",
    );
    expect(rows[0]?.routeScope).toBe("stale");
  });
});

/**
 * `pithy token list` must survive the condition it exists to report.
 *
 * Its job is to say which tokens exist and whether the CI one is scoped. Zone resolution is how it
 * answers the second half — and a typo'd zone, a zone the account lost, or a caller with no Zone Read
 * makes that resolution throw. Letting the throw out takes the whole listing down, including every row
 * that had nothing to do with zones, at exactly the moment somebody is trying to find out what is
 * wrong. `RouteScope` already has the word for it.
 */
describe("listProfileTokens — reporting never fails on what it reports", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-routescope-fail-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const twoTokens = () =>
    fakeControl({
      listTokens: vi.fn(
        async (): Promise<AccountTokenSummary[]> => [
          {
            id: "t1",
            name: "acme-staging-ci-system",
            status: "active",
            policies: [{ resources: { "com.cloudflare.api.account.acct-1": "*" } }],
          },
          { id: "t2", name: "acme-staging-runtime", status: "active" },
        ],
      ),
    });

  test("an unresolvable zone makes one row unknown, and lists every row", async () => {
    const tokens = twoTokens();
    const rows = await listProfileTokens(
      engineWith(dir, tokens, {
        routeZones: vi.fn(async (): Promise<never> => {
          throw new CloudflareNotConfiguredError({
            message: "This account holds no zone `other.com`.",
            action: "Add the zone, or fix `domains`.",
          });
        }),
      }),
      "staging",
    );
    expect(rows.map((row) => row.profile)).toEqual(["ci-system", "runtime"]);
    expect(rows[0]?.routeScope).toBe("unknown");
  });

  test("a caller with no Zone Read still gets the listing", async () => {
    const rows = await listProfileTokens(
      engineWith(dir, twoTokens(), {
        routeZones: vi.fn(async (): Promise<never> => {
          throw new Error("Cloudflare API: list zones — Authentication error [10000]");
        }),
      }),
      "staging",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.routeScope).toBe("unknown");
  });

  test("a permission-group lookup that fails is unknown too, never stale", async () => {
    const tokens = twoTokens();
    tokens.resolvePermissionGroups = vi.fn(async (): Promise<never> => {
      throw new Error("Cloudflare API: list account token permission groups — 403");
    });
    const rows = await listProfileTokens(
      engineWith(dir, tokens, {
        routeZones: vi.fn(async () => [
          { worker: "api", domain: "staging.api.example.com", zone: "example.com", zoneId: "zone-a" },
        ]),
      }),
      "staging",
    );
    expect(rows[0]?.routeScope).toBe("unknown");
  });

  test("a mint still fails loudly on the same unresolvable zone — reporting is lenient, minting is not", async () => {
    // The two answers are deliberately different. A listing that refused would hide what exists; a mint
    // that shrugged would hand over a credential that cannot deploy.
    const tokens = twoTokens();
    await expect(
      mintProfileToken(
        engineWith(dir, tokens, {
          routeZones: vi.fn(async (): Promise<never> => {
            throw new CloudflareNotConfiguredError({ message: "no zone", action: "fix it" });
          }),
        }),
        "ci-system",
        "staging",
      ),
    ).rejects.toBeInstanceOf(CloudflareNotConfiguredError);
  });
});

/**
 * A mint must not report success over a credential Cloudflare will refuse.
 *
 * A roll regenerates the secret of the token that is already there, and says nothing about whether that
 * token is still alive. So `pithy token mint` on a `disabled` or `expired` token wrote a fresh value to
 * the sink, printed `Done.`, and handed CI a credential that fails on its first call. The value is real;
 * the token is dead. Carrying the status through is what lets the command say so (#651).
 */
describe("mintProfileToken — a rolled token that is not alive", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-deadtoken-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test.each(["disabled", "expired"] as const)("a %s token's roll carries the status to the caller", async (status) => {
    const tokens = fakeControl({
      rollToken: vi.fn(async (name: string) => ({ id: "t1", value: "fresh", name, status })),
    });
    const result = await mintProfileToken(engineWith(dir, tokens), "ci-system", "staging");
    expect(result.status).toBe(status);
  });

  test("an active token reports active, and a response that said nothing reports nothing", async () => {
    const active = fakeControl({
      rollToken: vi.fn(async (name: string) => ({ id: "t1", value: "fresh", name, status: "active" as const })),
    });
    expect((await mintProfileToken(engineWith(dir, active), "ci-system", "staging")).status).toBe("active");
    const silent = fakeControl({ rollToken: vi.fn(async (name: string) => ({ id: "t1", value: "fresh", name })) });
    expect((await mintProfileToken(engineWith(dir, silent), "ci-system", "staging")).status).toBeUndefined();
  });

  test("rotate reports the status of the token it created", async () => {
    const tokens = fakeControl({
      mintToken: vi.fn(async (name: string) => ({ id: "t2", value: "fresh", name, status: "active" as const })),
    });
    expect((await rotateProfileToken(engineWith(dir, tokens), "ci-system", "staging")).status).toBe("active");
  });
});

/**
 * An undecodable policy set reaches the listing as `unknown`, not as a missing token.
 *
 * The manager degrades it (see `accountTokensManager.test.ts`); this is the other half — that the state
 * it degrades to is one the reporting already handles, so the row still lists and says nothing it cannot
 * support.
 */
describe("listProfileTokens — a policy set that would not decode", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-undecodable-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("the row lists, and its route scope is unknown rather than stale", async () => {
    const tokens = fakeControl({
      // What the manager hands on once `.catch(undefined)` has swallowed the bad set.
      listTokens: vi.fn(
        async (): Promise<AccountTokenSummary[]> => [{ id: "t1", name: "acme-staging-ci-system", status: "active" }],
      ),
    });
    const rows = await listProfileTokens(
      engineWith(dir, tokens, {
        routeZones: vi.fn(async () => [
          { worker: "api", domain: "staging.api.example.com", zone: "example.com", zoneId: "zone-a" },
        ]),
      }),
      "staging",
    );
    expect(rows.map((row) => [row.profile, row.routeScope])).toEqual([["ci-system", "unknown"]]);
  });
});
