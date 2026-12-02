// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import {
  INBOUND_ROUTING_PERMISSIONS,
  isPermissionKey,
  isZoneScopedPermission,
  OAUTH_SCOPES,
  oauthScopesFor,
  PERMISSION_GROUPS,
  resolvePermissionKeys,
  ZONE_SCOPED_PERMISSIONS,
} from "./permissions";

describe("resolvePermissionKeys", () => {
  test("maps short permission keys to their CF permission-group names, de-duped in order", () => {
    expect(resolvePermissionKeys(["d1:read", "d1:write"])).toEqual(["D1 Read", "D1 Write"]);
    expect(resolvePermissionKeys(["secrets:read", "secrets:write"])).toEqual([
      "Secrets Store Read",
      "Secrets Store Write",
    ]);
  });

  test("de-dupes a group name requested by two keys", () => {
    // Two keys that both grant "D1 Read" collapse to one name.
    expect(resolvePermissionKeys(["d1:read", "d1:read"])).toEqual(["D1 Read"]);
  });

  test("an unknown key fails with an actionable PithyError naming the valid keys", () => {
    const failure = (() => {
      try {
        resolvePermissionKeys(["d1:destroy"]);
      } catch (error) {
        return error;
      }
    })();
    expect(failure).toBeInstanceOf(PithyError);
    expect((failure as PithyError).payload.message).toMatch(/d1:destroy/);
    expect((failure as PithyError).payload.action).toMatch(/d1:read/);
  });
});

describe("isPermissionKey", () => {
  test("narrows a known key and rejects an unknown one", () => {
    expect(isPermissionKey("workers:write")).toBe(true);
    expect(isPermissionKey("workers:destroy")).toBe(false);
  });

  test("every catalog key maps to at least one CF group name", () => {
    for (const [key, names] of Object.entries(PERMISSION_GROUPS)) {
      expect(names.length, key).toBeGreaterThan(0);
    }
  });
});

describe("zone-scoped permission keys", () => {
  test("routes:write grants the Workers Routes group a custom domain needs", () => {
    // The group behind `POST /zones/<zone>/workers/routes`, the call `pithy deploy` makes to attach a
    // custom domain — and the one the `ci-system` token had no way to carry (#651).
    expect(resolvePermissionKeys(["routes:write"])).toEqual(["Workers Routes Write"]);
  });

  test("the zone-level groups are the zone-scoped keys; every other key scopes to the account", () => {
    // Workers Routes, Email Routing Rules, Zone Read and Zone Settings Read are published under
    // `com.cloudflare.api.account.zone`: on the account resource they grant nothing.
    expect([...ZONE_SCOPED_PERMISSIONS]).toEqual(["routes:write", "email:routing", "zone:read", "zone-settings:read"]);
    for (const key of Object.keys(PERMISSION_GROUPS)) {
      expect(isZoneScopedPermission(key), key).toBe(ZONE_SCOPED_PERMISSIONS.includes(key as never));
    }
  });

  test("inbound routing takes the zone read, the settings read and the rule write, all zone-scoped", () => {
    expect(resolvePermissionKeys([...INBOUND_ROUTING_PERMISSIONS])).toEqual([
      "Zone Read",
      "Zone Settings Read",
      "Email Routing Rules Write",
    ]);
    expect(INBOUND_ROUTING_PERMISSIONS.every(isZoneScopedPermission)).toBe(true);
    expect(oauthScopesFor(["zone-settings:read"])).toEqual(["zone-settings.read"]);
  });

  test("no key in the catalog grants a group that can alter a zone", () => {
    // Routes *on* a zone, never the zone: a zone is the adopter's relationship with their registrar.
    // Reading a zone, and reading its settings, are the zone words the catalog is allowed to say.
    const zoneWords = Object.values(PERMISSION_GROUPS)
      .flat()
      .filter((name) => name.startsWith("Zone "));
    expect(zoneWords).toEqual(["Zone Read", "Zone Settings Read"]);
  });
});

describe("OAUTH_SCOPES — the third column (#759)", () => {
  test("every permission key carries at least one OAuth scope, and no scope names a key that does not exist", () => {
    expect(Object.keys(OAUTH_SCOPES).sort()).toEqual(Object.keys(PERMISSION_GROUPS).sort());
    for (const [key, scopes] of Object.entries(OAUTH_SCOPES)) expect(scopes.length, key).toBeGreaterThan(0);
  });

  test("every scope is a dot-delimited catalog id, because a third-party client cannot register a colon one", () => {
    // `cf oauth-clients create` refuses `account:read`-style scopes outright, and the authorize endpoint
    // answers one with `invalid_scope` (measured 2026-10-15). The catalog's ids are `<resource>.<verb>`.
    for (const scope of Object.values(OAUTH_SCOPES).flat()) expect(scope).toMatch(/^[a-z0-9-]+(?:\.[a-z_]+)$/);
  });

  test("a key's scope is the catalog entry its permission group is named after", () => {
    // `GET /oauth/scopes` names each scope exactly as the permission group it grants is named, so the
    // two columns pair up one to one. The live check against the catalog is the integration test.
    expect(oauthScopesFor(["d1:write"])).toEqual(["d1.write"]);
    expect(oauthScopesFor(["workers:write"])).toEqual(["workers-scripts.write"]);
    expect(oauthScopesFor(["routes:write"])).toEqual(["workers-routes.write"]);
  });

  test("analytics:read is the account-level group and its account-level scope, not the zone one (#728)", () => {
    // `GET /oauth/scopes` holds both `account-analytics.read` ("Account Analytics Read") and
    // `analytics.read` ("Analytics Read"). The Stream and Images datasets are account-level, so the zone
    // one would grant a token that answers every query with nothing (measured 2026-10-16 and 2026-10-17).
    expect(resolvePermissionKeys(["analytics:read"])).toEqual(["Account Analytics Read"]);
    expect(oauthScopesFor(["analytics:read"])).toEqual(["account-analytics.read"]);
    expect(isZoneScopedPermission("analytics:read")).toBe(false);
  });

  test("images:write and stream:write are the groups and scopes a runtime token mints uploads with (#728)", () => {
    // Confirmed against the live catalog and account, 2026-10-18: `images.write` is "Images Write" and
    // `stream.write` is "Stream Write", each one account-scoped group. Media's direct uploads, signing
    // changes and deletes run on them, so the catalog can mint the token an operator used to make by hand.
    expect(resolvePermissionKeys(["images:write", "stream:write"])).toEqual(["Images Write", "Stream Write"]);
    expect(oauthScopesFor(["images:write", "stream:write"])).toEqual(["images.write", "stream.write"]);
    expect(isZoneScopedPermission("images:write")).toBe(false);
    expect(isZoneScopedPermission("stream:write")).toBe(false);
  });

  test("resolves keys to scopes de-duped in first-seen order, and refuses an unknown key as the group resolver does", () => {
    expect(oauthScopesFor(["d1:read", "d1:write", "d1:read"])).toEqual(["d1.read", "d1.write"]);
    expect(() => oauthScopesFor(["d1:destroy"])).toThrow(PithyError);
  });
});

describe("the Basin keys", () => {
  test("each maps to its permission group and to the OAuth scope Cloudflare names after that group", () => {
    expect(
      resolvePermissionKeys(["basin-sql:read", "basin-catalog:write", "pipelines:send", "pipelines:write"]),
    ).toEqual(["Workers R2 SQL Read", "Workers R2 Data Catalog Write", "Pipelines Send", "Pipelines Write"]);
    expect(oauthScopesFor(["basin-sql:read", "basin-catalog:write", "pipelines:send", "pipelines:write"])).toEqual([
      "r2-catalog-sql.read",
      "r2-catalog.write",
      "pipelines.send",
      "pipelines.write",
    ]);
  });

  test("every Basin group is account-scoped", () => {
    for (const key of ["basin-sql:read", "basin-catalog:write", "pipelines:send", "pipelines:write"]) {
      expect(isZoneScopedPermission(key), key).toBe(false);
    }
  });
});
