/**
 * Bring `bun.lock` level with the manifests, or check that it is.
 *
 *   bun scripts/lockfile.ts           # settle: pass until a pass changes nothing (`bun run lockfile`)
 *   bun scripts/lockfile.ts --check   # fail when one pass would change the lockfile
 *
 * The rule lives in `@pithy-sh/cli`'s `src/ci/lockfile.ts`, where it is tested, because `scripts/` sits in
 * no vitest project. This file runs it against the repository's own lockfile.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lockfileRefusal, settleLockfile } from "../packages/cli/src/ci/lockfile.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ops = {
  read: () => readFileSync(join(root, "bun.lock"), "utf8"),
  pass: () => {
    const result = spawnSync(process.execPath, ["install", "--lockfile-only"], { cwd: root, stdio: "inherit" });
    if (result.status !== 0) process.exit(result.status ?? 1);
  },
};

if (process.argv.includes("--check")) {
  const refusal = lockfileRefusal(ops);
  if (refusal) {
    spawnSync("git", ["--no-pager", "diff", "--", "bun.lock"], { cwd: root, stdio: "inherit" });
    process.stderr.write(`${refusal}\n`);
    process.exit(1);
  }
} else {
  const { changingPasses } = settleLockfile(ops);
  process.stdout.write(
    changingPasses === 0 ? "bun.lock is current.\n" : `bun.lock settled in ${changingPasses + 1} passes.\n`,
  );
}
