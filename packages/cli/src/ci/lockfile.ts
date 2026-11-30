// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

/**
 * **`bun.lock` brought level with the manifests, and held there.**
 *
 * One `bun install --lockfile-only` is not always enough. In a checkout that has already been installed, the
 * first pass after the manifests change records the new versions and keeps the old peer ranges; a second
 * pass records the ranges. So the lockfile is settled by repeating the pass until it stops changing, and a
 * lockfile is current only when one more pass changes nothing.
 *
 * `scripts/lockfile.ts` runs these against the real lockfile: settling at the end of the root `version`
 * script, and checking in CI and in the release before anything publishes.
 */

/** The two things a settle needs: the lockfile's text, and one `bun install --lockfile-only`. */
export interface LockfileOps {
  /** The lockfile's current contents. */
  readonly read: () => string;
  /** Run one lockfile-only install, which may rewrite the lockfile. */
  readonly pass: () => void;
}

/** How many passes a settle runs before it gives up on a lockfile that will not stop changing. */
export const MAX_LOCKFILE_PASSES = 5;

/** What a settle did. */
export interface LockfileSettled {
  /** Passes that changed the lockfile. `0` means it was already level. */
  readonly changingPasses: number;
}

/**
 * Run lockfile passes until one changes nothing.
 *
 * @param ops - Reads the lockfile and runs one pass.
 * @param maxPasses - Passes to run before refusing a lockfile that keeps changing.
 * @returns How many passes changed the lockfile.
 * @throws When the lockfile is still changing after `maxPasses` passes.
 */
export function settleLockfile(ops: LockfileOps, maxPasses = MAX_LOCKFILE_PASSES): LockfileSettled {
  let before = ops.read();
  for (let run = 1; run <= maxPasses; run++) {
    ops.pass();
    const after = ops.read();
    if (after === before) return { changingPasses: run - 1 };
    before = after;
  }
  throw new Error(`bun.lock was still changing after ${maxPasses} \`bun install --lockfile-only\` passes.`);
}

/**
 * Check that the lockfile is level with the manifests: one pass must change nothing.
 *
 * The pass is run for real, so a failing check leaves the lockfile it would have written on disk, which is
 * the diff a reader wants to see.
 *
 * @param ops - Reads the lockfile and runs one pass.
 * @returns The refusal to print, or `null` when the lockfile is current.
 */
export function lockfileRefusal(ops: LockfileOps): string | null {
  const before = ops.read();
  ops.pass();
  if (ops.read() === before) return null;
  return "bun.lock does not match the manifests. Run `bun run lockfile`, then commit bun.lock.";
}
