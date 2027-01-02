// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  checkServiceBindings,
  describeServiceBinding,
  serviceBindingFix,
  serviceBindingRemedy,
} from "./serviceBindings";

let projectDir: string;

/** One app, its config edited by hand: plain objects, so it loads without the kit installed. */
async function app(name: string, services: [string, string][] = [], capabilities = "[]"): Promise<void> {
  const dir = join(projectDir, "apps", name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "wrangler.jsonc"), `{ "name": "acme-${name}" }\n`);
  const bindings = services.map(([binding, target]) => `{ type: "service", name: "${binding}", service: "${target}" }`);
  await writeFile(
    join(dir, "pithy.config.ts"),
    `const app = { name: "x", requiredBindings: [${bindings.join(", ")}] };\nexport default { capabilities: ${capabilities}, app };\n`,
  );
}

beforeEach(async () => {
  projectDir = await mkdtemp(join(tmpdir(), "pithy-doctor-services-"));
});
afterEach(async () => {
  await rm(projectDir, { recursive: true, force: true });
});

describe("checkServiceBindings", () => {
  test("every binding reaching a Worker that is there is ok", async () => {
    await app("app-a", [
      ["APP_B", "app-b"],
      ["EMAIL", "email"],
    ]);
    await app("app-b", [], '[{ name: "email", requiredBindings: [] }]');
    expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
  });

  test("a loop in a hand-edited config is reported with the path the bind refusal prints", async () => {
    await app("app-a", [["APP_B", "app-b"]]);
    await app("app-b", [["APP_C", "app-c"]]);
    await app("app-c", [["APP_A", "app-a"]]);
    const check = await checkServiceBindings({ projectDir });
    expect(check.state).toBe("faulty");
    expect(check.faults).toHaveLength(1);
    const [loop] = check.faults;
    expect(loop?.path).toEqual(["app-a", "app-b", "app-c", "app-a"]);
    expect(describeServiceBinding(loop as never)).toBe(
      "app-c -> app-a closes a loop: app-a -> app-b -> app-c -> app-a.",
    );
    expect(serviceBindingFix(loop as never)).toBeNull();
  });

  test("a binding whose target does not exist is reported, and unbinding it is the fix", async () => {
    await app("app-a", [["APP_Z", "app-z"]]);
    const check = await checkServiceBindings({ projectDir });
    expect(check.faults).toEqual([
      {
        kind: "missing-target",
        worker: "app-a",
        binding: "APP_Z",
        target: "app-z",
        path: null,
        environments: null,
        host: null,
      },
    ]);
    expect(describeServiceBinding(check.faults[0] as never)).toBe(
      "binds APP_Z to app-z, which is no Worker of this project.",
    );
    expect(serviceBindingFix(check.faults[0] as never)).toBe("pithy worker unbind --from app-a --binding APP_Z");
  });

  test("a target named by its deploy name is that Worker, and a loop through it is still a loop", async () => {
    await app("app-a", [["APP_B", "acme-app-b"]]);
    await app("app-b");
    expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
    await app("app-b", [["APP_A", "app-a"]]);
    const check = await checkServiceBindings({ projectDir });
    expect(check.faults.map((fault) => fault.kind)).toEqual(["loop"]);
  });

  test("a kit target whose capability nothing composes any more is reported", async () => {
    await app("app-a", [["EMAIL", "email"]]);
    const check = await checkServiceBindings({ projectDir });
    expect(check.faults).toEqual([
      {
        kind: "uncomposed",
        worker: "app-a",
        binding: "EMAIL",
        target: "email",
        path: null,
        environments: null,
        host: null,
      },
    ]);
    expect(describeServiceBinding(check.faults[0] as never)).toBe(
      "binds EMAIL to email, and no Worker composes email, so its Worker is not deployed.",
    );
    expect(serviceBindingRemedy(check.faults[0] as never)).toBe(
      "Add email back, or unbind EMAIL with pithy worker unbind.",
    );
  });

  /** app-b composes leaderboard, needing its host only where `when` holds. */
  const needing = (when: string) =>
    app("app-b", [], `[{ name: "leaderboard", requiredBindings: [], rankWorker: { needed: ${when}, prunes: [] } }]`);

  test("a composed capability whose config needs no Worker is told what would need one, never to add it back", async () => {
    await app("app-a", [["LEADERBOARD", "leaderboard"]]);
    await needing("false");
    const [fault] = (await checkServiceBindings({ projectDir })).faults;
    expect(fault).toMatchObject({ kind: "unneeded", target: "leaderboard", environments: null });
    expect(describeServiceBinding(fault as never)).toBe(
      "binds LEADERBOARD to leaderboard, and this project's leaderboard config needs no Worker of its own, so it is not deployed.",
    );
    expect(serviceBindingRemedy(fault as never)).toBe(
      "Set `retain` or `retainDays` on a board or family, or `rank: { materialize }`, or unbind LEADERBOARD with pithy worker unbind.",
    );
    expect(serviceBindingFix(fault as never)).toBeNull();
  });

  describe("judged per deployed environment", () => {
    beforeEach(async () => {
      await writeFile(join(projectDir, "pithy.config.ts"), 'export default { name: "acme" };\n');
      await app("app-a", [["LEADERBOARD", "leaderboard"]]);
    });

    test("a host every deployed environment needs is ok, though dev needs none", async () => {
      await needing('process.env.ENVIRONMENT !== "dev"');
      expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
    });

    test("a host only dev needs is a fault", async () => {
      await needing('process.env.ENVIRONMENT === "dev"');
      const check = await checkServiceBindings({ projectDir });
      expect(check.faults).toEqual([
        {
          kind: "unneeded",
          worker: "app-a",
          binding: "LEADERBOARD",
          target: "leaderboard",
          path: null,
          environments: null,
          host: null,
        },
      ]);
    });

    test("a host only prod needs is a fault in staging, and says so", async () => {
      await needing('process.env.ENVIRONMENT === "prod"');
      const [fault, ...rest] = (await checkServiceBindings({ projectDir })).faults;
      expect(rest).toEqual([]);
      expect(fault).toMatchObject({ kind: "unneeded", environments: ["staging"] });
      expect(describeServiceBinding(fault as never)).toBe(
        "binds LEADERBOARD to leaderboard, and this project's leaderboard config needs no Worker of its own in staging, so it is not deployed there.",
      );
      expect(serviceBindingRemedy(fault as never)).toBe(
        "Set `retain` or `retainDays` on a board or family, or `rank: { materialize }`, in staging too, or unbind LEADERBOARD with pithy worker unbind.",
      );
    });

    test("a binding declared only where the host is needed is ok", async () => {
      await writeFile(
        join(projectDir, "apps", "app-a", "pithy.config.ts"),
        'const services = process.env.ENVIRONMENT === "prod" ? [{ type: "service", name: "LEADERBOARD", service: "leaderboard" }] : [];\nexport default { capabilities: [], app: { name: "x", requiredBindings: services } };\n',
      );
      await needing('process.env.ENVIRONMENT === "prod"');
      expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
    });

    test("a capability one environment leaves out is a fault there", async () => {
      await app("app-a", [["EMAIL", "email"]]);
      await app("app-b", [], 'process.env.ENVIRONMENT === "prod" ? [] : [{ name: "email", requiredBindings: [] }]');
      const [fault] = (await checkServiceBindings({ projectDir })).faults;
      expect(describeServiceBinding(fault as never)).toBe(
        "binds EMAIL to email, and no Worker composes email in prod, so its Worker is not deployed there.",
      );
      expect(serviceBindingRemedy(fault as never)).toBe(
        "Add email to prod too, or unbind EMAIL with pithy worker unbind.",
      );
    });
  });

  describe("a config that will not load for an environment", () => {
    beforeEach(async () => {
      await writeFile(join(projectDir, "pithy.config.ts"), 'export default { name: "acme" };\n');
    });
    /** Break an app's config for prod alone, as an unset variable does on a laptop. */
    const breakForProd = async (name: string) => {
      const path = join(projectDir, "apps", name, "pithy.config.ts");
      const source = await readFile(path, "utf8");
      await writeFile(path, `if (process.env.ENVIRONMENT === "prod") throw new Error("unset");\n${source}`);
    };

    test("is not a capability nothing composes: no fault, and what it could not check is said", async () => {
      await app("app-a", [["EMAIL", "email"]]);
      await app("app-b", [], '[{ name: "email", requiredBindings: [] }]');
      await breakForProd("app-b");
      expect(await checkServiceBindings({ projectDir })).toEqual({ state: "could-not-check", faults: [] });
    });

    test("is beside the point when another Worker ships the host there", async () => {
      await app("app-a", [["EMAIL", "email"]]);
      await app("app-b", [], '[{ name: "email", requiredBindings: [] }]');
      await app("app-c");
      await breakForProd("app-c");
      expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
    });

    test("leaves the fault of an environment that was read", async () => {
      await app("app-a", [["LEADERBOARD", "leaderboard"]]);
      await needing("false");
      await breakForProd("app-b");
      const check = await checkServiceBindings({ projectDir });
      expect(check.faults).toEqual([expect.objectContaining({ kind: "unneeded", environments: ["staging"] })]);
    });
  });

  test("an environment that needs no host and one that composes none are two faults, each naming its own", async () => {
    await writeFile(join(projectDir, "pithy.config.ts"), 'export default { name: "acme" };\n');
    await app("app-a", [["LEADERBOARD", "leaderboard"]]);
    await app(
      "app-b",
      [],
      'process.env.ENVIRONMENT === "prod" ? [] : [{ name: "leaderboard", requiredBindings: [], rankWorker: { needed: false, prunes: [] } }]',
    );
    const { faults } = await checkServiceBindings({ projectDir });
    expect(faults.map((fault) => [fault.kind, fault.environments])).toEqual([
      ["unneeded", ["staging"]],
      ["uncomposed", ["prod"]],
    ]);
  });

  describe("held to the host the binding reaches", () => {
    const own = (name: string) =>
      writeFile(join(projectDir, "apps", name, "pithy.worker.jsonc"), '{ "ownBindings": ["DB"] }\n');

    test("another Worker's own host does not answer a Worker that shares", async () => {
      await app("app-a", [["LEADERBOARD", "leaderboard"]]);
      await needing("true");
      await own("app-b");
      const [fault] = (await checkServiceBindings({ projectDir })).faults;
      expect(fault).toMatchObject({ kind: "unneeded", host: "shared", environments: null });
      expect(describeServiceBinding(fault as never)).toBe(
        "binds LEADERBOARD to leaderboard, and only other Workers' own leaderboard Workers are deployed, so the shared one it calls is not.",
      );
      expect(serviceBindingRemedy(fault as never)).toBe(
        "Set `retain` or `retainDays` on a board or family, or `rank: { materialize }`, in a Worker that shares its bindings, or unbind LEADERBOARD with pithy worker unbind.",
      );
    });

    test("the shared host does not answer a Worker that owns its database", async () => {
      const lean = '[{ name: "leaderboard", requiredBindings: [], rankWorker: { needed: false, prunes: [] } }]';
      await app("app-a", [["LEADERBOARD", "leaderboard"]], lean);
      await own("app-a");
      await needing("true");
      const [fault] = (await checkServiceBindings({ projectDir })).faults;
      expect(fault).toMatchObject({ kind: "unneeded", host: "own" });
      expect(describeServiceBinding(fault as never)).toBe(
        "binds LEADERBOARD to leaderboard, and calls a leaderboard Worker of its own, which its config does not need, so it is not deployed.",
      );
      expect(serviceBindingRemedy(fault as never)).toBe(
        "Set `retain` or `retainDays` on a board or family, or `rank: { materialize }`, in apps/app-a, or unbind LEADERBOARD with pithy worker unbind.",
      );

      await app("app-a", [["LEADERBOARD", "leaderboard"]]);
      const [uncomposed] = (await checkServiceBindings({ projectDir })).faults;
      expect(describeServiceBinding(uncomposed as never)).toBe(
        "binds LEADERBOARD to leaderboard, and calls a leaderboard Worker of its own, but does not compose leaderboard, so it is not deployed.",
      );
      expect(serviceBindingRemedy(uncomposed as never)).toBe(
        "Compose leaderboard in apps/app-a, or unbind LEADERBOARD with pithy worker unbind.",
      );
    });

    test("an always-needed host is there when any Worker composes it, whoever owns what", async () => {
      await app("app-a", [["EMAIL", "email"]]);
      await own("app-a");
      await app("app-b", [], '[{ name: "email", requiredBindings: [] }]');
      expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
    });
  });

  test("an app Worker named leaderboard answers its own binding", async () => {
    await app("app-a", [["SCORES", "leaderboard"]]);
    await app("leaderboard");
    expect(await checkServiceBindings({ projectDir })).toEqual({ state: "ok", faults: [] });
  });

  test("a project it cannot read is could-not-check, never a fault", async () => {
    const check = await checkServiceBindings({
      projectDir,
      discoverWorkers: async () => {
        throw new Error("unreadable");
      },
    });
    expect(check).toEqual({ state: "could-not-check", faults: [] });
  });
});
