// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { PithyError } from "@pithy-sh/core/src/error/pithyError";
import { describe, expect, test } from "vitest";
import {
  EMPTY_LOCKFILE,
  type LakehouseLock,
  lockEntry,
  parseLockfile,
  renderLockfile,
  withLockEntry,
  withoutLockEntry,
} from "./lockfile";

const entry: LakehouseLock = {
  accountId: "acct",
  bucket: "shop-prod-lakehouse-analytics",
  prefix: "shop_prod_analytics",
  versions: { format: 1, tables: {} },
};

describe("the lockfile", () => {
  test("sets and reads one lakehouse per environment, leaving the rest alone", () => {
    const one = withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", entry);
    const two = withLockEntry(one, "staging", "analytics", { ...entry, bucket: "shop-staging-lakehouse-analytics" });
    expect(lockEntry(two, "prod", "analytics")).toEqual(entry);
    expect(lockEntry(two, "staging", "analytics")?.bucket).toBe("shop-staging-lakehouse-analytics");
    expect(lockEntry(two, "dev", "analytics")).toBeUndefined();
    expect(lockEntry(two, "prod", "telemetry")).toBeUndefined();
    expect(EMPTY_LOCKFILE.environments).toEqual({});
  });

  test("removes one entry, and an environment left empty with it", () => {
    const both = withLockEntry(withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", entry), "prod", "telemetry", entry);
    expect(Object.keys(withoutLockEntry(both, "prod", "analytics").environments.prod ?? {})).toEqual(["telemetry"]);
    expect(withoutLockEntry(withLockEntry(EMPTY_LOCKFILE, "prod", "analytics", entry), "prod", "analytics")).toEqual(
      EMPTY_LOCKFILE,
    );
  });

  test("renders the same bytes whatever order it was built in, and parses back", () => {
    const a = withLockEntry(withLockEntry(EMPTY_LOCKFILE, "prod", "b", entry), "prod", "a", entry);
    const b = withLockEntry(withLockEntry(EMPTY_LOCKFILE, "prod", "a", entry), "prod", "b", entry);
    expect(renderLockfile(a)).toBe(renderLockfile(b));
    expect(renderLockfile(a).endsWith("}\n")).toBe(true);
    expect(parseLockfile(JSON.parse(renderLockfile(a)))).toEqual(a);
  });

  test("a lockfile that does not validate is a lakehouse/invalid_config, naming the path", () => {
    const failure = (() => {
      try {
        parseLockfile({ format: 1, environments: { prod: { analytics: { ...entry, prefix: "Bad-Prefix" } } } });
      } catch (error) {
        return error;
      }
    })();
    expect(failure).toBeInstanceOf(PithyError);
    expect((failure as PithyError).payload.code).toBe("lakehouse/invalid_config");
    expect((failure as PithyError).payload.detail).toMatch(/prefix/);
  });
});
