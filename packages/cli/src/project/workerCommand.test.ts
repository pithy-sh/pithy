// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { lstat, mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConflictError, InternalError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import { parse } from "comment-json";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { devConfigPath, readDevConfig } from "../feature/devConfig";
import { setWorkerAutostart } from "../feature/ports";
import { Plan } from "../plan/plan";
import { snapshotTree } from "../test-utils/treeSnapshot";
import { rateLimitNamespaceId } from "./rateLimitIds";
import { addWorker, type DeployedScriptProbe, listWorkers, removeWorker, renameWorker } from "./workerCommand";
import { type WorkerIdentity, workerIdentity } from "./workerIdentity";
import { discoverWorkers, type WorkerTarget } from "./workers";

/** A discover-workers seam over the current apps/ dirs, so tests fix the set without real discovery. */
function discover(root: string, names: string[]): () => Promise<WorkerTarget[]> {
  return async () =>
    names.map((name) => ({
      name,
      dir: name === "app" ? root : join(root, "apps", name),
      dev: { readySignal: "Ready on https?://" },
      hasWrangler: true,
    }));
}

/**
 * The same seam, with the two names a scaffolded Worker actually has: `apps/<name>` on disk, and
 * `<project>-<name>` in its `wrangler.jsonc` — which is what discovery reports as `WorkerTarget.name`
 * and what every port registry, plan and listing keys on.
 *
 * `discover` above gives both the same string, which makes indexing one by the other look correct. Every assertion about *which* name a report carries, or
 * which name a map was keyed by, uses this one instead.
 */
function discoverDeployed(root: string, names: string[]): () => Promise<WorkerTarget[]> {
  return async () =>
    names.map((name) => ({
      name: `acme-${name}`,
      dir: join(root, "apps", name),
      dev: { readySignal: "Ready on https?://" },
      hasWrangler: true,
    }));
}

describe("addWorker", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-worker-add-"));
    // Every project has a root config; the scaffold reads the project name from it rather than guessing.
    await writeFile(join(dir, "pithy.config.ts"), 'export default { name: "acme" };\n');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("in a plain checkout: scaffolds, skips port reconcile, reports no port", async () => {
    let installed = false;
    const report = await addWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir, // projectDir === mainRoot → not a feature worktree
      install: async () => {
        installed = true;
      },
      discoverWorkers: discover(dir, ["app", "web"]),
    });

    expect(installed).toBe(true);
    expect(report).toEqual({
      worker: "web",
      deployedAs: "web",
      dir: join(dir, "apps", "web"),
      port: null,
      reconciled: false,
      devVarsRefused: [],
    });
    await stat(join(dir, "apps", "web", "wrangler.jsonc")); // the scaffold landed
  });

  test("reports the sibling whose .dev.vars pithy did not write, rather than dropping the list", async () => {
    // `worker add web` regenerates *every* worker it discovers. apps/board keeping its own file is the
    // situation `pithy dev` names out loud, and the command that met it said nothing at all.
    const boardDir = join(dir, "apps", "board");
    await mkdir(boardDir, { recursive: true });
    await writeFile(join(boardDir, "wrangler.jsonc"), "{}\n");
    await writeFile(join(boardDir, ".dev.vars"), "BOARD_ONLY=super-secret\n");

    const report = await addWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir,
      skipInstall: true,
      discoverWorkers: discover(dir, ["board", "web"]),
    });

    expect(report.devVarsRefused.join("\n")).toContain(join(boardDir, ".dev.vars"));
    expect(await readFile(join(boardDir, ".dev.vars"), "utf8")).toBe("BOARD_ONLY=super-secret\n");
  });

  test("in a feature worktree it reports the refusals too — SyncReport does not carry them", async () => {
    const mainRoot = await mkdtemp(join(tmpdir(), "pithy-main-"));
    const worktree = join(mainRoot, ".worktrees", "73-demo");
    const boardDir = join(worktree, "apps", "board");
    await mkdir(boardDir, { recursive: true });
    await writeFile(join(worktree, "pithy.config.ts"), 'export default { name: "acme" };\n');
    await writeFile(join(boardDir, "wrangler.jsonc"), "{}\n");
    await writeFile(join(boardDir, ".dev.vars"), "BOARD_ONLY=super-secret\n");
    try {
      const report = await addWorker({
        projectDir: worktree,
        name: "web",
        mainRoot,
        branch: "feature/73-demo",
        skipInstall: true,
        discoverWorkers: discover(worktree, ["board", "web"]),
      });

      expect(report.devVarsRefused.join("\n")).toContain(join(boardDir, ".dev.vars"));
    } finally {
      await rm(mainRoot, { recursive: true, force: true });
    }
  });

  test("threads the root project name into the new worker's PROJECT var", async () => {
    // A Worker added later must be able to mint attributable Images/Stream assets exactly like the one
    // `pithy init` scaffolded — the project is read from the root config, never guessed from the directory.
    await addWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir,
      skipInstall: true,
      discoverWorkers: discover(dir, ["app", "web"]),
    });

    const wrangler = parse(await readFile(join(dir, "apps", "web", "wrangler.jsonc"), "utf8")) as unknown as {
      vars: Record<string, string>;
      env: Record<string, { vars: Record<string, string> }>;
    };
    expect(wrangler.vars?.PROJECT).toBe("acme");
    expect(wrangler.env.staging?.vars?.PROJECT).toBe("acme");
    expect(wrangler.env.prod?.vars?.PROJECT).toBe("acme");
  });

  test("--skip-install does not run the workspace install", async () => {
    let installed = false;
    await addWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir,
      skipInstall: true,
      install: async () => {
        installed = true;
      },
      discoverWorkers: discover(dir, ["app", "web"]),
    });
    expect(installed).toBe(false);
  });

  test("degrades gracefully when the project is not a git repo (fresh init before git init)", async () => {
    // No mainRoot passed, and git fails — worker add must still scaffold, treating the dir as its own root.
    const report = await addWorker({
      projectDir: dir,
      name: "web",
      skipInstall: true,
      git: async () => {
        throw new Error("fatal: not a git repository");
      },
      discoverWorkers: discover(dir, ["app", "web"]),
    });
    expect(report).toEqual({
      worker: "web",
      deployedAs: "web",
      dir: join(dir, "apps", "web"),
      port: null,
      reconciled: false,
      devVarsRefused: [],
    });
    await stat(join(dir, "apps", "web", "wrangler.jsonc"));
  });

  test("in a feature worktree: reconciles .dev.config.json and pins a port", async () => {
    const mainRoot = await mkdtemp(join(tmpdir(), "pithy-main-"));
    const worktree = join(mainRoot, ".worktrees", "73-demo");
    await mkdir(worktree, { recursive: true });
    await writeFile(join(worktree, "pithy.config.ts"), 'export default { name: "acme" };\n');
    try {
      const report = await addWorker({
        projectDir: worktree,
        name: "web",
        mainRoot,
        branch: "feature/73-demo",
        skipInstall: true,
        discoverWorkers: discover(worktree, ["app", "web"]),
      });

      expect(report.reconciled).toBe(true);
      expect(report.port).toBeGreaterThanOrEqual(8787);

      const config = await readDevConfig(devConfigPath(worktree));
      expect(config?.workers.web?.port).toBe(report.port);
    } finally {
      await rm(mainRoot, { recursive: true, force: true });
    }
  });

  test("in a feature worktree: reports the port it pinned, keyed by the name the registry is keyed on", async () => {
    // The port map is keyed on `WorkerTarget.name` — `acme-web` for a scaffolded Worker — and the lookup
    // used the `apps/<dir>` basename the adopter typed. The two never match unless a fixture makes them,
    // so `port` came back `null` beside `reconciled: true` and the human path then offered to assign a
    // port that had just been assigned. This is the only place the path runs: inside a feature worktree.
    const mainRoot = await mkdtemp(join(tmpdir(), "pithy-main-"));
    const worktree = join(mainRoot, ".worktrees", "73-demo");
    await mkdir(worktree, { recursive: true });
    await writeFile(join(worktree, "pithy.config.ts"), 'export default { name: "acme" };\n');
    try {
      const report = await addWorker({
        projectDir: worktree,
        name: "web",
        mainRoot,
        branch: "feature/73-demo",
        skipInstall: true,
        discoverWorkers: discoverDeployed(worktree, ["app", "web"]),
      });

      expect(report.reconciled).toBe(true);
      expect(report.port).not.toBeNull();

      // And it is the port the feature actually wrote, under the key the feature actually used.
      const config = await readDevConfig(devConfigPath(worktree));
      expect(config?.workers["acme-web"]?.port).toBe(report.port);
    } finally {
      await rm(mainRoot, { recursive: true, force: true });
    }
  });

  test("generates .dev.vars before the install, so a failed install cannot be why a worker has none", async () => {
    // The ordering that broke every worker after the first: the install ran first and threw, and the
    // dev-vars step below it never ran at all.
    const order: string[] = [];
    await addWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir,
      install: async () => {
        order.push("install");
        // Whatever the worker looks like when the install runs is what it looks like afterwards.
        const entry = await lstat(join(dir, "apps", "web", ".dev.vars")).catch(() => null);
        order.push(entry?.isFile() ? "generated" : "missing");
      },
      discoverWorkers: discover(dir, ["app", "web"]),
    });

    expect(order).toEqual(["install", "generated"]);
  });

  test("a failed install leaves nothing behind, so the same command works on the retry", async () => {
    // `apps/<name>` is a directory pithy owns outright — `ensureEmptyTarget` refuses to scaffold into
    // one that holds anything. A half-made worker therefore blocks its own retry, and the adopter's
    // only way out was `rm -rf`. All-or-nothing instead: the failure rolls the directory back.
    const failing = async () => {
      throw new InternalError({ message: "npm install failed after scaffolding the worker.", action: "Retry." });
    };
    await expect(
      addWorker({
        projectDir: dir,
        name: "web",
        mainRoot: dir,
        install: failing,
        discoverWorkers: discover(dir, ["app", "web"]),
      }),
    ).rejects.toBeInstanceOf(InternalError);

    await expect(stat(join(dir, "apps", "web"))).rejects.toThrow();

    // The whole point: the same command, unchanged, now succeeds.
    const report = await addWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir,
      skipInstall: true,
      discoverWorkers: discover(dir, ["app", "web"]),
    });
    expect(report.dir).toBe(join(dir, "apps", "web"));
    await stat(join(dir, "apps", "web", "wrangler.jsonc"));
  });

  test("a worker that was already there survives a failed run — the rollback removes only what it made", async () => {
    // The rollback must never reach a sibling, and must never reach a directory this run did not create.
    await addWorker({
      projectDir: dir,
      name: "admin",
      mainRoot: dir,
      skipInstall: true,
      discoverWorkers: discover(dir, ["app", "admin"]),
    });

    await expect(
      addWorker({
        projectDir: dir,
        name: "web",
        mainRoot: dir,
        install: async () => {
          throw new InternalError({ message: "install failed.", action: "Retry." });
        },
        discoverWorkers: discover(dir, ["app", "admin", "web"]),
      }),
    ).rejects.toBeInstanceOf(InternalError);

    await stat(join(dir, "apps", "admin", "wrangler.jsonc"));
    await expect(stat(join(dir, "apps", "web"))).rejects.toThrow();
  });
});

describe("listWorkers", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-worker-list-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("reports both names, the autostart state, and the port the registry holds under the deployed name", async () => {
    // The registry is keyed on the deployed name, so that is the key the fixture writes — and the listing
    // has to find it under that key while reporting the directory the adopter acts on beside it.
    await writeFile(
      devConfigPath(dir),
      `${JSON.stringify({
        version: 1,
        branch: "feature/73-demo",
        ports: { index: 0, base: 8787, size: 10 },
        workers: { "acme-app": { port: 8787, origin: "http://localhost:8787" } },
      })}\n`,
    );

    const { workers } = await listWorkers({
      projectDir: dir,
      discoverWorkers: discoverDeployed(dir, ["app", "web"]),
    });

    expect(workers).toEqual([
      {
        worker: "app",
        deployedAs: "acme-app",
        dir: join(dir, "apps", "app"),
        hasWrangler: true,
        autostart: true,
        autostartLocal: null,
        port: 8787,
      },
      {
        worker: "web",
        deployedAs: "acme-web",
        dir: join(dir, "apps", "web"),
        hasWrangler: true,
        autostart: true,
        autostartLocal: null,
        port: null,
      },
    ]);
  });

  // The branch's answer is the one source: a target with no dev block starts, and only the branch's own
  // answer subtracts from that.
  test("a worker with no dev block starts, like every other worker", async () => {
    const { workers } = await listWorkers({
      projectDir: dir,
      discoverWorkers: async () => [{ name: "acme-app", dir: join(dir, "apps", "app"), hasWrangler: true }],
    });

    expect(workers[0]?.autostart).toBe(true);
  });

  // The opt-out is the branch's. It is the developer's, on this machine, so the listing has to read it from the registry — and has to keep the two apart, because
  // *the project does not run this* and *I turned this off* send a reader to different files.
  test("a worker this branch turned off is reported as such, and marked local", async () => {
    const registryPath = join(dir, "dev-ports.json");
    await setWorkerAutostart({
      registryPath,
      root: dir,
      branch: "main",
      workers: ["acme-app"],
      enabled: false,
    });

    const { workers } = await listWorkers({
      projectDir: dir,
      mainRoot: dir,
      branch: "main",
      registryPath,
      discoverWorkers: async () => [
        { name: "acme-app", dir: join(dir, "apps", "app"), hasWrangler: true, dev: { readySignal: "x" } },
      ],
    });

    expect(workers[0]?.autostart).toBe(false);
    expect(workers[0]?.autostartLocal).toBe(false);
  });

  // The floor under the case above: with nothing written, the answer is yes and it is *not* local. A
  // listing that reported `autostartLocal` for every worker would make the column meaningless.
  test("a worker nobody has turned off autostarts, and is not marked local", async () => {
    const { workers } = await listWorkers({
      projectDir: dir,
      mainRoot: dir,
      branch: "main",
      registryPath: join(dir, "dev-ports.json"),
      discoverWorkers: async () => [
        { name: "acme-app", dir: join(dir, "apps", "app"), hasWrangler: true, dev: { readySignal: "x" } },
      ],
    });

    expect(workers[0]?.autostart).toBe(true);
    expect(workers[0]?.autostartLocal).toBeNull();
  });

  /**
   * **The listing says when an answer was recorded under a checkout that is gone.**
   *
   * Moving the checkout changes the registry key, so what the developer said is orphaned and
   * `readWorkerAutostart` answers `{}` — the same answer a branch that said nothing gets. The row for
   * every worker is unchanged by that, and has to be: the stale root is a second fact beside the
   * listing, not a correction to it.
   */
  test("names a checkout root that is gone and still holds autostart answers", async () => {
    const registryPath = join(dir, "dev-ports.json");
    await writeFile(
      registryPath,
      `${JSON.stringify({
        [dir]: { main: { block: 0, base: 8787, size: 20 } },
        "/gone/app": { main: { block: 1, base: 8807, size: 20, autostart: { "acme-app": false } } },
      })}\n`,
    );

    const report = await listWorkers({
      projectDir: dir,
      mainRoot: dir,
      branch: "main",
      registryPath,
      discoverWorkers: async () => [{ name: "acme-app", dir: join(dir, "apps", "app"), hasWrangler: true }],
    });

    expect(report.staleAutostart).toEqual([
      { root: "/gone/app", branches: [{ branch: "main", workers: ["acme-app"] }] },
    ]);
    // The orphaned answer is not this branch's, so the worker still starts and is not marked local.
    expect(report.workers[0]?.autostart).toBe(true);
    expect(report.workers[0]?.autostartLocal).toBeNull();
  });

  // The floor under it, and acceptance criterion 5: a matching root behaves exactly as before. The key
  // is always present rather than omitted when empty, which is the convention every other payload here
  // follows — a consumer reads a field, never the absence of one.
  test("reports no stale roots when every root in the registry is on disk", async () => {
    const registryPath = join(dir, "dev-ports.json");
    await setWorkerAutostart({ registryPath, root: dir, branch: "main", workers: ["acme-app"], enabled: false });

    const report = await listWorkers({
      projectDir: dir,
      mainRoot: dir,
      branch: "main",
      registryPath,
      discoverWorkers: async () => [{ name: "acme-app", dir: join(dir, "apps", "app"), hasWrangler: true }],
    });

    expect(report.staleAutostart).toEqual([]);
    expect(report.workers[0]?.autostart).toBe(false);
  });

  // `localAutostart`'s guarantee, extended to the new read: a broken machine yields a listing, never an
  // error. A registry nobody can parse says nothing about stale roots, which is what it says about
  // everything else too.
  test("a registry that will not parse still yields a listing", async () => {
    const registryPath = join(dir, "dev-ports.json");
    await writeFile(registryPath, "{ not json");

    const report = await listWorkers({
      projectDir: dir,
      mainRoot: dir,
      branch: "main",
      registryPath,
      discoverWorkers: async () => [{ name: "acme-app", dir: join(dir, "apps", "app"), hasWrangler: true }],
    });

    expect(report.staleAutostart).toEqual([]);
    expect(report.workers).toHaveLength(1);
  });
});

describe("removeWorker", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-worker-remove-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("deletes apps/<name> in a plain checkout", async () => {
    await mkdir(join(dir, "apps", "web"), { recursive: true });
    await writeFile(join(dir, "apps", "web", "wrangler.jsonc"), "{}");

    const report = await removeWorker({
      projectDir: dir,
      name: "web",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["app", "web"]),
    });

    expect(report).toEqual({ worker: "web", deployedAs: "web", dir: join(dir, "apps", "web"), reconciled: false });
    await expect(stat(join(dir, "apps", "web"))).rejects.toThrow();
  });

  test("removes a worker by the wrangler name that worker list showed, even when it differs from the directory", async () => {
    // apps/api holds a worker whose wrangler `name` is "my-service" — the name `worker list` prints.
    const apiDir = join(dir, "apps", "api");
    await mkdir(apiDir, { recursive: true });
    await writeFile(join(apiDir, "wrangler.jsonc"), JSON.stringify({ name: "my-service" }));
    const discoverRenamed = async () => [
      { name: "my-service", dir: apiDir, dev: { readySignal: "x" }, hasWrangler: true },
    ];

    const report = await removeWorker({
      projectDir: dir,
      name: "my-service",
      mainRoot: dir,
      discoverWorkers: discoverRenamed,
    });

    // Addressed by the deployed name, reported under both: `worker` is the directory it lived in.
    expect(report).toEqual({ worker: "api", deployedAs: "my-service", dir: apiDir, reconciled: false });
    await expect(stat(apiDir)).rejects.toThrow();
  });

  test("a name that matches no worker is the call's mistake (exit 2)", async () => {
    await expect(
      removeWorker({ projectDir: dir, name: "ghost", mainRoot: dir, discoverWorkers: discover(dir, ["app"]) }),
    ).rejects.toThrow(ValidationError);
  });

  /** A Worker another one binds is not removed out from under it. */
  test("refuses while another Worker binds it, naming every one, and deletes nothing", async () => {
    for (const name of ["app-a", "app-b", "app-c"]) {
      await mkdir(join(dir, "apps", name), { recursive: true });
      await writeFile(join(dir, "apps", name, "wrangler.jsonc"), "{}");
    }
    const binds = (target: string) =>
      `const app = { name: "x", requiredBindings: [{ type: "service", name: "APP_B", service: "${target}" }] };\nexport default { capabilities: [], app };\n`;
    await writeFile(join(dir, "apps", "app-a", "pithy.config.ts"), binds("app-b"));
    await writeFile(join(dir, "apps", "app-c", "pithy.config.ts"), binds("app-b"));

    const refused = await removeWorker({
      projectDir: dir,
      name: "app-b",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["app-a", "app-b", "app-c"]),
    }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(ConflictError);
    expect((refused as ConflictError).payload.message).toBe("app-a and app-c bind app-b.");
    expect((refused as ConflictError).payload.action).toBe("Run pithy worker unbind for each first.");
    expect((await stat(join(dir, "apps", "app-b"))).isDirectory()).toBe(true);
  });
});

describe("renameWorker", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-worker-rename-"));
    await writeFile(join(dir, "pithy.config.ts"), 'export default { name: "acme" };\n');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** A scaffolded worker on disk: the directory, the deploy name, the `WORKER` var in every stanza. */
  async function scaffold(name: string): Promise<string> {
    const workerDir = join(dir, "apps", name);
    await mkdir(workerDir, { recursive: true });
    await writeFile(
      join(workerDir, "wrangler.jsonc"),
      `{
  // The Worker's own directory — what tells two Workers' audit events apart.
  "name": "acme-${name}",
  "vars": { "ENVIRONMENT": "dev", "PROJECT": "acme", "WORKER": "${name}" },
  "env": {
    "staging": { "vars": { "ENVIRONMENT": "staging", "PROJECT": "acme", "WORKER": "${name}" } },
    "prod": { "vars": { "ENVIRONMENT": "prod", "PROJECT": "acme", "WORKER": "${name}" } }
  }
}
`,
    );
    await writeFile(
      join(workerDir, "package.json"),
      `${JSON.stringify({ name: `acme-${name}`, private: true, type: "module" }, null, 2)}\n`,
    );
    return workerDir;
  }

  /** An account that answers, holding exactly `live`. */
  const account = (...live: string[]): DeployedScriptProbe => {
    return async (scripts) => ({ live: scripts.filter((script) => live.includes(script)), checked: true });
  };

  /** An account nothing could be learned from — no credentials, offline, a refused listing. */
  const unreachable: DeployedScriptProbe = async () => ({ live: [], checked: false });

  /** The renamed worker's `wrangler.jsonc`, parsed. */
  async function wranglerOf(name: string): Promise<{
    name?: string;
    vars?: Record<string, string>;
    env?: Record<
      string,
      { name?: string; vars?: Record<string, string>; services?: { binding: string; service: string }[] }
    >;
    services?: { binding: string; service: string }[];
  }> {
    const raw = await readFile(join(dir, "apps", name, "wrangler.jsonc"), "utf8");
    return parse(raw) as unknown as {
      name?: string;
      vars?: Record<string, string>;
      env?: Record<string, { vars?: Record<string, string> }>;
    };
  }

  /**
   * **`--dry-run` decides everything the rename decides and writes nothing.** The plan names the
   * move and diffs the two edits, and those diffs are the bytes the real rename then writes.
   */
  describe("dry run", () => {
    test("writes nothing, and plans the move and both edits the rename makes", async () => {
      await scaffold("api");
      const before = await snapshotTree(dir);
      const options = {
        projectDir: dir,
        from: "api",
        to: "board",
        mainRoot: dir,
        discoverWorkers: discover(dir, ["api"]),
        probeDeployed: account(),
      };

      const planned = await renameWorker({ ...options, dryRun: true });

      expect(await snapshotTree(dir)).toEqual(before);
      const { plan, ...report } = planned;
      expect(Plan.parse(plan)).toEqual(plan);
      expect(plan?.files.map(({ path, action, from }) => ({ path, action, from }))).toEqual([
        { path: "apps/board", action: "move", from: "apps/api" },
        { path: "apps/board/wrangler.jsonc", action: "edit", from: undefined },
        { path: "apps/board/package.json", action: "edit", from: undefined },
      ]);
      const wrangler = plan?.files[1]?.diff ?? "";
      expect(wrangler).toContain('-  "name": "acme-api",');
      expect(wrangler).toContain('+  "name": "acme-board",');

      const real = await renameWorker(options);
      expect(report).toEqual(real);
      const written = await readFile(join(dir, "apps", "board", "wrangler.jsonc"), "utf8");
      for (const line of wrangler.split("\n").filter((row) => row.startsWith("+"))) {
        expect(written.split("\n")).toContain(line.slice(1));
      }
    });

    test("refuses where the rename refuses: a script live under the old name, without --force", async () => {
      await scaffold("api");
      const before = await snapshotTree(dir);
      await expect(
        renameWorker({
          projectDir: dir,
          from: "api",
          to: "board",
          mainRoot: dir,
          discoverWorkers: discover(dir, ["api"]),
          probeDeployed: account("acme-api"),
          dryRun: true,
        }),
      ).rejects.toThrow(/deployed as acme-api/);
      expect(await snapshotTree(dir)).toEqual(before);
    });

    test("inside a worktree, the feature's dev config is planned too", async () => {
      await scaffold("api");
      const planned = await renameWorker({
        projectDir: dir,
        from: "api",
        to: "board",
        mainRoot: join(dir, "elsewhere"),
        discoverWorkers: discover(dir, ["api"]),
        probeDeployed: account(),
        dryRun: true,
      });
      expect(planned.plan?.files.at(-1)).toMatchObject({ path: ".dev.config.json", action: "edit" });
      expect(planned.reconciled).toBe(false);
    });
  });

  test("moves each limiter's derived id to the new name, and leaves an id the adopter chose", async () => {
    const workerDir = await scaffold("api");
    const derived = (worker: string, env: string) =>
      rateLimitNamespaceId({ project: "acme", worker, env, binding: "AUTH_RATE_LIMITER" });
    const limiter = (namespace_id: string) => ({
      name: "AUTH_RATE_LIMITER",
      namespace_id,
      simple: { limit: 100, period: 60 },
    });
    const path = join(workerDir, "wrangler.jsonc");
    const config = parse(await readFile(path, "utf8")) as unknown as {
      ratelimits?: unknown[];
      env: Record<string, { ratelimits?: unknown[] }>;
    };
    config.ratelimits = [limiter(derived("api", "dev"))];
    config.env.staging = { ...config.env.staging, ratelimits: [limiter("3093")] };
    config.env.prod = { ...config.env.prod, ratelimits: [limiter(derived("api", "prod"))] };
    await writeFile(path, JSON.stringify(config, null, 2));

    await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    });

    const renamed = (await wranglerOf("board")) as unknown as typeof config;
    expect(renamed.ratelimits).toEqual([limiter(derived("board", "dev"))]);
    expect(renamed.env.staging?.ratelimits).toEqual([limiter("3093")]);
    expect(renamed.env.prod?.ratelimits).toEqual([limiter(derived("board", "prod"))]);
  });

  test.each([
    ["an object", {}],
    ["a null entry", [null]],
  ])("a `ratelimits` that is %s does not stop the move", async (_shape, ratelimits) => {
    const path = join(await scaffold("api"), "wrangler.jsonc");
    const config = parse(await readFile(path, "utf8")) as unknown as Record<string, unknown>;
    await writeFile(path, JSON.stringify({ ...config, ratelimits }, null, 2));
    await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    });
    expect(await wranglerOf("board")).toMatchObject({ name: "acme-board", ratelimits });
  });

  test("moves the directory and reconciles all three stamps", async () => {
    await scaffold("api");

    const report = await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    });

    expect(report).toEqual({
      worker: "board",
      deployedAs: "acme-board",
      from: "api",
      to: "board",
      dir: join(dir, "apps", "board"),
      script: { from: "acme-api", to: "acme-board" },
      orphaned: [],
      accountChecked: true,
      reconciled: false,
      rebound: [],
    });

    await expect(stat(join(dir, "apps", "api"))).rejects.toThrow();
    const wrangler = await wranglerOf("board");
    expect(wrangler.name).toBe("acme-board");
    expect(wrangler.vars?.WORKER).toBe("board");
    expect(wrangler.env?.staging?.vars?.WORKER).toBe("board");
    expect(wrangler.env?.prod?.vars?.WORKER).toBe("board");
    const pkg = JSON.parse(await readFile(join(dir, "apps", "board", "package.json"), "utf8")) as { name: string };
    expect(pkg.name).toBe("acme-board");
  });

  /**
   * **Every other Worker's binding follows the rename, and keeps its name.** The declaration names the
   * Worker by directory and each stanza names the script it deploys as, so both move — the binding name stays,
   * because the binder's code reads it.
   */
  test("points every other Worker's service binding at the new name", async () => {
    await scaffold("app-b");
    await scaffold("app-a");
    const declaration = `const app = {\n  name: "appa",\n  requiredBindings: [\n    { type: "service", name: "APP_B", service: "app-b" },\n  ],\n};\n\nexport default { capabilities: [], app };\n`;
    await writeFile(join(dir, "apps", "app-a", "pithy.config.ts"), declaration);
    await writeFile(
      join(dir, "apps", "app-a", "wrangler.jsonc"),
      `{\n  "name": "acme-app-a",\n  "services": [{ "binding": "APP_B", "service": "acme-app-b" }, { "binding": "MINE", "service": "elsewhere" }],\n  "env": {\n    "prod": { "services": [{ "binding": "APP_B", "service": "acme-app-b-prod" }] }\n  }\n}\n`,
    );

    const report = await renameWorker({
      projectDir: dir,
      from: "app-b",
      to: "app-x",
      mainRoot: dir,
      discoverWorkers: discoverDeployed(dir, ["app-a", "app-b"]),
      probeDeployed: account(),
    });

    expect(report.rebound).toEqual(["app-a"]);
    expect(await readFile(join(dir, "apps", "app-a", "pithy.config.ts"), "utf8")).toBe(
      declaration.replace('service: "app-b"', 'service: "app-x"'),
    );
    const wrangler = await wranglerOf("app-a");
    expect(wrangler.services).toEqual([
      { binding: "APP_B", service: "acme-app-x" },
      { binding: "MINE", service: "elsewhere" },
    ]);
    expect(wrangler.env?.prod?.services).toEqual([{ binding: "APP_B", service: "acme-app-x-prod" }]);
  });

  test("a declaration naming the renamed Worker by its deploy name follows it too", async () => {
    await scaffold("app-b");
    await scaffold("app-a");
    const declaration = `const app = {\n  name: "appa",\n  requiredBindings: [\n    { type: "service", name: "BEE", service: "acme-app-b" },\n  ],\n};\n\nexport default { capabilities: [], app };\n`;
    await writeFile(join(dir, "apps", "app-a", "pithy.config.ts"), declaration);
    await writeFile(
      join(dir, "apps", "app-a", "wrangler.jsonc"),
      `{\n  "name": "acme-app-a",\n  "services": [{ "binding": "BEE", "service": "acme-app-b" }]\n}\n`,
    );

    const report = await renameWorker({
      projectDir: dir,
      from: "app-b",
      to: "app-x",
      mainRoot: dir,
      discoverWorkers: discoverDeployed(dir, ["app-a", "app-b"]),
      probeDeployed: account(),
    });

    expect(report.rebound).toEqual(["app-a"]);
    expect(await readFile(join(dir, "apps", "app-a", "pithy.config.ts"), "utf8")).toBe(
      declaration.replace('service: "acme-app-b"', 'service: "app-x"'),
    );
    expect((await wranglerOf("app-a")).services).toEqual([{ binding: "BEE", service: "acme-app-x" }]);
  });

  /**
   * **A rename moves every name it invalidates, and the self binding names a script.**
   *
   * `services[].service` is the one target in a stanza that is a script name rather than a computed
   * resource address, so it is the one a rename has to carry. Left behind, it names the orphan the
   * rename's own `--force` message says stays live and serving: every self-administering request is
   * dispatched into the previous deployment, silently.
   */
  test("moves the self binding with the script it names", async () => {
    const workerDir = await scaffold("api");
    await writeFile(
      join(workerDir, "wrangler.jsonc"),
      `${JSON.stringify(
        {
          name: "acme-api",
          vars: { ENVIRONMENT: "dev", PROJECT: "acme", WORKER: "api" },
          env: {
            staging: {
              name: "acme-staging-api",
              vars: { ENVIRONMENT: "staging", PROJECT: "acme", WORKER: "api" },
              services: [
                // A capability's own binding, naming another Worker: this rename does not move that one.
                { binding: "WEB", service: "acme-staging-web" },
                { binding: "SELF", service: "acme-staging-api" },
              ],
            },
          },
        },
        null,
        2,
      )}\n`,
    );

    await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    });

    const wrangler = await wranglerOf("board");
    expect(wrangler.env?.staging?.name).toBe("acme-staging-board");
    expect(wrangler.env?.staging?.services).toEqual([
      { binding: "WEB", service: "acme-staging-web" },
      { binding: "SELF", service: "acme-staging-board" },
    ]);
  });

  test("keeps the comments in wrangler.jsonc", async () => {
    await scaffold("api");
    await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    });
    expect(await readFile(join(dir, "apps", "board", "wrangler.jsonc"), "utf8")).toContain(
      "// The Worker's own directory",
    );
  });

  test("asks the account about every script name the old worker deploys under", async () => {
    await scaffold("api");
    let asked: string[] = [];
    await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: async (scripts) => {
        asked = scripts;
        return { live: [], checked: true };
      },
    });
    // The top-level name is the dev script; wrangler names an env stanza `<name>-<env>` unless it says otherwise.
    expect(asked).toEqual(["acme-api", "acme-api-staging", "acme-api-prod"]);
  });

  test("refuses when a script is live under the old name, and moves nothing", async () => {
    await scaffold("api");

    await expect(
      renameWorker({
        projectDir: dir,
        from: "api",
        to: "board",
        mainRoot: dir,
        discoverWorkers: discover(dir, ["api"]),
        probeDeployed: account("acme-api-prod"),
      }),
    ).rejects.toThrow(ConflictError);

    // The refusal is the whole point: nothing has moved, so the deployed Worker still matches its source.
    await stat(join(dir, "apps", "api"));
    await expect(stat(join(dir, "apps", "board"))).rejects.toThrow();
  });

  test("the refusal names the script that would be left live", async () => {
    await scaffold("api");
    await expect(
      renameWorker({
        projectDir: dir,
        from: "api",
        to: "board",
        mainRoot: dir,
        discoverWorkers: discover(dir, ["api"]),
        probeDeployed: account("acme-api-prod"),
      }),
    ).rejects.toThrow(/acme-api-prod/);
  });

  test("--force renames anyway and reports what it orphaned", async () => {
    await scaffold("api");
    const report = await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      force: true,
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account("acme-api", "acme-api-prod"),
    });
    expect(report.orphaned).toEqual(["acme-api", "acme-api-prod"]);
    expect(report.accountChecked).toBe(true);
    await stat(join(dir, "apps", "board"));
  });

  test("an unreachable account does not block the rename, and the report says it was not checked", async () => {
    await scaffold("api");
    const report = await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: unreachable,
    });
    // Degraded honestly: `orphaned` is empty because nothing was established, not because nothing is live.
    expect(report).toMatchObject({ orphaned: [], accountChecked: false });
    await stat(join(dir, "apps", "board"));
  });

  test("refuses a new name that is not kebab-case, on the rule scaffoldWorker uses", async () => {
    await scaffold("api");
    await expect(
      renameWorker({
        projectDir: dir,
        from: "api",
        to: "Admin_API",
        mainRoot: dir,
        discoverWorkers: discover(dir, ["api"]),
        probeDeployed: account(),
      }),
    ).rejects.toThrow(ValidationError);
    await stat(join(dir, "apps", "api"));
  });

  test("refuses a destination that already exists", async () => {
    await scaffold("api");
    await scaffold("board");
    await expect(
      renameWorker({
        projectDir: dir,
        from: "api",
        to: "board",
        mainRoot: dir,
        discoverWorkers: discover(dir, ["api", "board"]),
        probeDeployed: account(),
      }),
    ).rejects.toThrow(ConflictError);
    await stat(join(dir, "apps", "api"));
  });

  test("a dangling symlink at the destination refuses through PithyError, never a raw ENOTDIR", async () => {
    // `renameWorker` had its own `exists()` over `access`, which follows the link — so a dangling one read
    // as "nothing there", cleared the gate, and `rename` threw ENOTDIR straight through the PithyError
    // contract `--json` callers parse. Reproduced against the real CLI: `pithy worker rename board moved`
    // with a dangling link at `apps/moved` printed a node:fs stack trace and exited 0.
    await scaffold("api");
    await symlink(join(dir, "nowhere"), join(dir, "apps", "board"));

    const error = await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    }).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ConflictError);
    await stat(join(dir, "apps", "api")); // untouched
  });

  test("a symlinked apps/ is refused — the move would carry the worker out of the project", async () => {
    const outside = join(dir, "outside");
    await mkdir(outside, { recursive: true });
    await symlink(outside, join(dir, "apps"));
    await scaffold("api"); // writes through the link, as an adopter's own layout would have

    await expect(
      renameWorker({
        projectDir: dir,
        from: "api",
        to: "board",
        mainRoot: dir,
        discoverWorkers: discover(dir, ["api"]),
        probeDeployed: account(),
      }),
    ).rejects.toThrow(ConflictError);
  });

  test("a symlink at apps/<from> is refused — the source is gated too, not only the destination", async () => {
    // `rename` moves the *link*, so an ungated source would arrive at `apps/board` still pointing outside the
    // project, and the `wrangler.jsonc` and `package.json` rewrites would go through it into the canary.
    const canary = join(dir, "canary");
    await mkdir(canary, { recursive: true });
    await writeFile(join(canary, "wrangler.jsonc"), '{ "name": "acme-api" }\n');
    await writeFile(join(canary, "package.json"), `${JSON.stringify({ name: "acme-api" }, null, 2)}\n`);
    await mkdir(join(dir, "apps"), { recursive: true });
    await symlink(canary, join(dir, "apps", "api"));

    const error = await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: discover(dir, ["api"]),
      probeDeployed: account(),
    }).catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ConflictError);
    // The sentence is the move's, not the scaffold's: nothing was being scaffolded, and the wording an
    // adopter acts on has to describe the command that printed it.
    expect((error as ConflictError).payload.action).toContain("move through a link");
    // Nothing moved, and nothing was written through the link.
    expect((await lstat(join(dir, "apps", "api"))).isSymbolicLink()).toBe(true);
    await expect(stat(join(dir, "apps", "board"))).rejects.toThrow();
    const pkg = JSON.parse(await readFile(join(canary, "package.json"), "utf8")) as { name: string };
    expect(pkg.name).toBe("acme-api");
  });

  test("a name that matches no worker is the call's mistake (exit 2)", async () => {
    await expect(
      renameWorker({
        projectDir: dir,
        from: "ghost",
        to: "board",
        mainRoot: dir,
        discoverWorkers: discover(dir, []),
        probeDeployed: account(),
      }),
    ).rejects.toThrow(ValidationError);
  });

  test("leaves a script name the adopter chose alone, and says so", async () => {
    // `my-service` was never composed from `<project>-<worker>`, so renaming it would rename a Worker the
    // adopter named themselves — and, deployed, would strand it under a name pithy invented.
    const workerDir = join(dir, "apps", "api");
    await mkdir(workerDir, { recursive: true });
    await writeFile(
      join(workerDir, "wrangler.jsonc"),
      `${JSON.stringify({ name: "my-service", vars: { WORKER: "api" } }, null, 2)}\n`,
    );

    const report = await renameWorker({
      projectDir: dir,
      from: "api",
      to: "board",
      mainRoot: dir,
      discoverWorkers: async () => [{ name: "my-service", dir: workerDir, hasWrangler: true }],
      probeDeployed: account(),
    });

    expect(report.script).toBeNull();
    expect((await wranglerOf("board")).name).toBe("my-service");
    expect((await wranglerOf("board")).vars?.WORKER).toBe("board");
  });

  test("in a feature worktree it reconciles the port registry onto the new name", async () => {
    const mainRoot = await mkdtemp(join(tmpdir(), "pithy-main-"));
    const worktree = join(mainRoot, ".worktrees", "73-demo");
    await mkdir(worktree, { recursive: true });
    await writeFile(join(worktree, "pithy.config.ts"), 'export default { name: "acme" };\n');
    const workerDir = join(worktree, "apps", "api");
    await mkdir(workerDir, { recursive: true });
    await writeFile(join(workerDir, "wrangler.jsonc"), JSON.stringify({ name: "acme-api", vars: { WORKER: "api" } }));
    try {
      const report = await renameWorker({
        projectDir: worktree,
        from: "api",
        to: "board",
        mainRoot,
        branch: "feature/73-demo",
        // Discovery answers from the tree, so the reconcile that runs after the move sees the new name —
        // which is the point of running it: the old name's port is released and the new one takes it.
        discoverWorkers: async () => {
          const moved = await stat(join(worktree, "apps", "board")).then(
            () => true,
            () => false,
          );
          return moved
            ? [{ name: "acme-board", dir: join(worktree, "apps", "board"), hasWrangler: true }]
            : [{ name: "acme-api", dir: join(worktree, "apps", "api"), hasWrangler: true }];
        },
        probeDeployed: account(),
      });

      expect(report.reconciled).toBe(true);
      const config = await readDevConfig(devConfigPath(worktree));
      expect(config?.workers["acme-board"]?.port).toBeGreaterThanOrEqual(8787);
      expect(config?.workers.api).toBeUndefined();
    } finally {
      await rm(mainRoot, { recursive: true, force: true });
    }
  });
});

/**
 * **The assertion is agreement.**
 *
 * Every subcommand reports a Worker through `workerIdentity`. A per-subcommand shape test would pass a
 * subcommand that is internally consistent and names the Worker differently from its siblings, so this walks
 * one Worker through every subcommand and asserts they name it the same way.
 *
 * Real discovery throughout — no worker-set stub. A stub is free to make the two names identical, which
 * would hide a report keyed by the wrong one.
 */
describe("the five worker subcommands report one identity", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-worker-identity-"));
    await writeFile(join(dir, "pithy.config.ts"), 'export default { name: "acme" };\n');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** Just the identity keys, so the comparison is between the two names and nothing else. */
  const identity = (report: WorkerIdentity): WorkerIdentity => ({
    worker: report.worker,
    deployedAs: report.deployedAs,
  });

  test("add, list, remove, rename and sync name the same Worker the same way", async () => {
    const added = await addWorker({ projectDir: dir, name: "web", mainRoot: dir, skipInstall: true });
    // The scaffold writes `<project>-<worker>`, so the two names differ from the first command onwards.
    expect(identity(added)).toEqual({ worker: "web", deployedAs: "acme-web" });

    const [listed] = (await listWorkers({ projectDir: dir })).workers;
    if (!listed) throw new Error("the Worker that was just added must be discoverable.");
    expect(identity(listed)).toEqual(identity(added));

    const renamed = await renameWorker({
      projectDir: dir,
      from: "web",
      to: "board",
      mainRoot: dir,
      probeDeployed: async () => ({ live: [], checked: true }),
    });
    // `sync` emits `workerIdentity(target)` over the discovered Worker (commands/worker.ts), so the
    // discovered Worker after the move is exactly what that subcommand would report.
    const [target] = await discoverWorkers(dir);
    if (!target) throw new Error("the renamed Worker must still be discoverable.");
    expect(workerIdentity(target)).toEqual(identity(renamed));

    const removed = await removeWorker({ projectDir: dir, name: "board", mainRoot: dir });
    expect(identity(removed)).toEqual(identity(renamed));

    // And the ambiguous field is gone from all four, rather than joined by two more. `name` meant the
    // directory in one report and the deployed name in the others; a payload carrying both spellings
    // would leave every consumer of the old one reading whichever half it was written against.
    for (const report of [added, listed, renamed, removed]) {
      expect(Object.keys(report)).toEqual(expect.arrayContaining(["worker", "deployedAs"]));
      expect(report).not.toHaveProperty("name");
    }
  });
});
