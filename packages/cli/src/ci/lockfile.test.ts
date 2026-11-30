// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { describe, expect, test } from "vitest";
import { type LockfileOps, lockfileRefusal, settleLockfile } from "./lockfile";

/** A lockfile that moves through `states`, one per pass, and then stays on the last. */
function lockfile(...states: string[]): LockfileOps & { readonly passes: () => number } {
  let index = 0;
  let passes = 0;
  return {
    read: () => states[index] as string,
    pass: () => {
      passes++;
      if (index < states.length - 1) index++;
    },
    passes: () => passes,
  };
}

describe("settleLockfile", () => {
  test("runs one pass and reports nothing changed for a level lockfile", () => {
    const lock = lockfile("level");
    expect(settleLockfile(lock)).toEqual({ changingPasses: 0 });
    expect(lock.passes()).toBe(1);
  });

  // The case it exists for: after a release bump the first pass writes the versions and the second the
  // peer ranges, so a single pass leaves the ranges a release behind.
  test("keeps passing until a pass changes nothing", () => {
    const lock = lockfile("before", "versions", "versions and peer ranges");
    expect(settleLockfile(lock)).toEqual({ changingPasses: 2 });
    expect(lock.read()).toBe("versions and peer ranges");
    expect(lock.passes()).toBe(3);
  });

  test("refuses a lockfile still changing after the last pass", () => {
    let n = 0;
    const restless: LockfileOps = { read: () => String(n), pass: () => void n++ };
    expect(() => settleLockfile(restless, 3)).toThrow(
      "bun.lock was still changing after 3 `bun install --lockfile-only` passes.",
    );
  });
});

describe("lockfileRefusal", () => {
  test("says nothing when one pass changes nothing", () => {
    expect(lockfileRefusal(lockfile("level"))).toBeNull();
  });

  test("refuses a lockfile one pass would change, naming the remedy", () => {
    expect(lockfileRefusal(lockfile("stale", "current"))).toBe(
      "bun.lock does not match the manifests. Run `bun run lockfile`, then commit bun.lock.",
    );
  });

  test("runs exactly one pass", () => {
    const lock = lockfile("stale", "versions", "peer ranges");
    lockfileRefusal(lock);
    expect(lock.passes()).toBe(1);
  });
});
