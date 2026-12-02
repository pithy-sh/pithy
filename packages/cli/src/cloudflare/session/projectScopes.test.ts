// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SESSION_BASE_SCOPES } from "@pithy-sh/cloudflare/src/oauth/scopes";
import { resolveTokenProfiles, type TokenProfile } from "@pithy-sh/cloudflare/src/tokens/profiles";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { lakehouse } from "@pithy-sh/lakehouse/src/capability";
import { media } from "@pithy-sh/media/src/capability";
import { turnstile } from "@pithy-sh/turnstile/src/capability";
import { describe, expect, test } from "vitest";
import { deriveSessionScopes, projectSessionScopes } from "./projectScopes";

const profile = (name: string, permissions: TokenProfile["permissions"]): TokenProfile => ({
  name,
  permissions,
  secret: `${name}_TOKEN`,
  description: name,
});

describe("deriveSessionScopes", () => {
  test("is the base plus every permission every profile carries, in every environment", () => {
    const scopes = deriveSessionScopes({
      environments: ["dev", "prod"],
      profilesFor: (env): Record<string, TokenProfile> =>
        env === "prod"
          ? {
              "ci-system": profile("ci-system", ["workers:write", "d1:write"]),
              vec: profile("vec", ["vectorize:read"]),
            }
          : { "ci-system": profile("ci-system", ["workers:write"]) },
      declaresDomain: () => false,
      routesInbound: () => false,
      override: () => undefined,
    });
    expect(scopes).toEqual([...SESSION_BASE_SCOPES, "workers-scripts.write", "d1.write", "vectorize.read"]);
  });

  test("asks for route writes only where an environment declares a domain, because only then does a mint carry them", () => {
    const base = {
      environments: ["dev", "prod"],
      profilesFor: () => ({ "ci-system": profile("ci-system", ["workers:write"]) }),
      override: () => undefined,
    };
    const facts = { ...base, routesInbound: () => false };
    expect(deriveSessionScopes({ ...facts, declaresDomain: () => false })).not.toContain("workers-routes.write");
    expect(deriveSessionScopes({ ...facts, declaresDomain: (env) => env === "prod" })).toContain(
      "workers-routes.write",
    );
  });

  test("a composition that routes inbound mail asks for the zone-level Email Routing scopes", () => {
    const base = {
      environments: ["dev", "prod"],
      profilesFor: () => ({ "ci-system": profile("ci-system", ["workers:write"]) }),
      override: () => undefined,
      declaresDomain: () => false,
    };
    expect(deriveSessionScopes({ ...base, routesInbound: () => false })).not.toContain("zone-settings.read");
    const inbound = deriveSessionScopes({ ...base, routesInbound: (env) => env === "prod" });
    expect(inbound).toContain("zone-settings.read");
    expect(inbound).toContain("email-routing-rule.write");
  });

  test("an adopter's override of a profile's permissions is what the session must cover, not the default", () => {
    const scopes = deriveSessionScopes({
      environments: ["dev"],
      profilesFor: () => ({ "ci-system": profile("ci-system", ["workers:write"]) }),
      declaresDomain: () => false,
      routesInbound: () => false,
      override: (name) => (name === "ci-system" ? { permissions: ["workers:write", "kv:write"] } : undefined),
    });
    expect(scopes).toContain("workers-kv-storage.write");
  });
});

describe("bindings an app declares itself", () => {
  const scopesFor = (capabilities: Parameters<typeof resolveTokenProfiles>[0]) =>
    deriveSessionScopes({
      environments: ["dev", "staging"],
      profilesFor: () => resolveTokenProfiles(capabilities),
      declaresDomain: () => false,
      routesInbound: () => false,
      override: () => undefined,
    });

  test("an app's own r2 bucket asks the sign-in for R2, with no R2 capability composed", () => {
    const app = defineCapability({ name: "app", requiredBindings: [{ type: "r2", name: "X" }] });
    const scopes = scopesFor([app]);
    expect(scopes).toContain("workers-r2.write");
    expect(scopes).not.toContain("workers-r2.read");
  });

  test("an app's own kv namespace asks the sign-in for KV", () => {
    const app = defineCapability({ name: "app", requiredBindings: [{ type: "kv", name: "CACHE" }] });
    expect(scopesFor([app])).toContain("workers-kv-storage.write");
  });

  test("a project binding neither asks for neither", () => {
    const scopes = scopesFor([defineCapability({ name: "app", requiredBindings: [{ type: "d1", name: "DB" }] })]);
    expect(scopes).not.toContain("workers-r2.write");
    expect(scopes).not.toContain("workers-kv-storage.write");
  });
});

describe("the runtime token's scopes (#728)", () => {
  const scopesFor = (capabilities: Parameters<typeof resolveTokenProfiles>[0]) =>
    deriveSessionScopes({
      environments: ["dev", "prod"],
      profilesFor: () => resolveTokenProfiles(capabilities),
      declaresDomain: () => false,
      routesInbound: () => false,
      override: () => undefined,
    });
  const RUNTIME_SCOPES = ["images.write", "stream.write", "account-analytics.read"];

  test("pithy cloudflare connect asks for every runtime scope media's config needs", () => {
    const scopes = scopesFor([media({})]);
    for (const scope of RUNTIME_SCOPES) expect(scopes, scope).toContain(scope);
  });

  test("and no other: a type stored in R2 asks for nothing about its product", () => {
    const scopes = scopesFor([media({ video: { store: "r2" } })]);
    expect(scopes).toContain("images.write");
    expect(scopes).toContain("account-analytics.read");
    expect(scopes).not.toContain("stream.write");
  });

  test("a composition calling Cloudflare for none of them asks for none of them", () => {
    for (const capabilities of [
      [],
      [defineCapability({ name: "widgets", requiredBindings: [] })],
      [media({ images: { store: "r2" }, video: { store: "r2" } })],
    ]) {
      const scopes = scopesFor(capabilities);
      for (const scope of RUNTIME_SCOPES) expect(scopes, scope).not.toContain(scope);
    }
  });

  test("never the zone-level Analytics Read, which reaches none of the datasets", () => {
    expect(scopesFor([media({})])).not.toContain("analytics.read");
  });
});

describe("projectSessionScopes", () => {
  test("no pithy.config.ts here is no project: the scopes a project with no capabilities would need", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pithy-scopes-"));
    const { scopes, project } = await projectSessionScopes(dir);
    expect(project).toBe(false);
    expect(scopes).toContain("workers-scripts.write");
  });

  test("a pithy.config.ts that will not load is refused, never read as no project and a narrower request", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pithy-scopes-"));
    writeFileSync(join(dir, "pithy.config.ts"), "export default {{ broken");
    await expect(projectSessionScopes(dir)).rejects.toThrow();
  });
});

describe("turnstile joins the one runtime token (#731)", () => {
  const scopesFor = (capabilities: Parameters<typeof resolveTokenProfiles>[0]) =>
    deriveSessionScopes({
      environments: ["dev", "prod"],
      profilesFor: () => resolveTokenProfiles(capabilities),
      declaresDomain: () => false,
      routesInbound: () => false,
      override: () => undefined,
    });

  test("a project composing turnstile alone mints runtime carrying analytics:read, and nothing else", () => {
    const profiles = resolveTokenProfiles([turnstile({})]);
    expect(Object.keys(profiles).sort()).toEqual(["ci-system", "runtime"]);
    expect(profiles.runtime?.permissions).toEqual(["analytics:read"]);
    expect(scopesFor([turnstile({})])).toContain("account-analytics.read");
  });

  test("composed beside media it is still one token, the union, with analytics:read once", () => {
    const profiles = resolveTokenProfiles([media({}), turnstile({})]);
    expect(Object.keys(profiles).sort()).toEqual(["ci-system", "runtime"]);
    expect(profiles.runtime?.permissions).toEqual(["images:write", "stream:write", "analytics:read"]);
  });
});

describe("the Basin scopes join a sign-in only where lakehouse is composed", () => {
  const BASIN_SCOPES = ["r2-catalog-sql.read", "r2-catalog.write", "pipelines.send", "pipelines.write"];
  const scopesFor = (capabilities: Parameters<typeof resolveTokenProfiles>[0]) =>
    deriveSessionScopes({
      environments: ["dev", "staging", "prod"],
      profilesFor: () => resolveTokenProfiles(capabilities),
      declaresDomain: () => false,
      routesInbound: () => false,
      override: () => undefined,
    });

  test("a project composing lakehouse asks for all four, so its session can mint what sync and the Worker need", () => {
    const scopes = scopesFor([lakehouse({})]);
    for (const scope of BASIN_SCOPES) expect(scopes, scope).toContain(scope);
  });

  test("a project that does not compose lakehouse asks for none of them", () => {
    for (const capabilities of [[], [media({})], [turnstile({})]]) {
      const scopes = scopesFor(capabilities);
      for (const scope of BASIN_SCOPES) expect(scopes, scope).not.toContain(scope);
    }
  });

  test("ci-system carries the write half and runtime the read half, each in the profile that mints it", () => {
    const profiles = resolveTokenProfiles([lakehouse({})]);
    expect(profiles["ci-system"]?.permissions).toEqual(
      expect.arrayContaining(["basin-catalog:write", "pipelines:write", "pipelines:send", "r2:write"]),
    );
    expect(profiles.runtime?.permissions).toEqual(["basin-sql:read", "r2:read", "pipelines:send"]);
  });
});
