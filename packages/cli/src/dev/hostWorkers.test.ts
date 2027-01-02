// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { Capability } from "@pithy-sh/core/src/capability/capability";
import { NotFoundError, ValidationError } from "@pithy-sh/core/src/error/pithyError";
import type { WorkflowHostTemplate } from "@pithy-sh/core/src/workflow/host";
import { email } from "@pithy-sh/email/src/capability";
import { catalogsFromEnv } from "@pithy-sh/email/src/templates/messages";
import { i18n } from "@pithy-sh/i18n/src/capability";
import { leaderboard } from "@pithy-sh/leaderboard/src/capability";
import { ledger } from "@pithy-sh/ledger/src/capability";
import { payments } from "@pithy-sh/payments/src/capability";
import { parse } from "comment-json";
import { describe, expect, test } from "vitest";
import type { WorkerTarget } from "../project/workers";
import { linkKitPackages } from "../test-utils/linkKit";
import {
  discoverHostWorkers,
  hostOriginEnv,
  hostPortsFor,
  hostsReachedBy,
  hostWorkerDir,
  materializeHostConfigs,
} from "./hostWorkers";

/** Two app Workers, the shape `discoverWorkers` hands back. */
const apps: WorkerTarget[] = [
  { name: "api", dir: "/proj/apps/api", hasWrangler: true, dev: { readySignal: "Ready on" } },
  { name: "web", dir: "/proj/apps/web", hasWrangler: false, dev: { readySignal: "ready in" } },
];

/** A composed capability, minimally what discovery matches on. */
const capability = (name: string): Capability => ({ name }) as Capability;

/**
 * The email capability as an adopter composes it — what a host's resolver actually reads.
 *
 * `{ name: "email" }` is enough for *discovery*, which matches on the name, and not enough for
 * *resolution*, which reads the adopter's configuration off the object and refuses anything that is
 * not its package's own shape. The two fixtures are therefore different on purpose.
 */
const composedEmail = email({ fromAddress: "noreply@acme.test", baseUrl: "https://api.acme.test" });

/** Discovery driven off a stubbed composition rather than a real `pithy.config.ts`. */
function discover(composed: Record<string, string[]>, workers = apps) {
  return discoverHostWorkers({
    projectDir: "/proj",
    workers,
    capabilitiesFor: async (dir) => (composed[dir] ?? []).map(capability),
  });
}

describe("discoverHostWorkers", () => {
  test("a capability that hosts Workflows becomes a dev-set worker named for the capability", async () => {
    const found = await discover({ "/proj/apps/api": ["auth", "email"] });
    expect(found.hosts.map((h) => h.worker.name)).toEqual(["email"]);
    // The name is the wire: `buildWorkerEnv` derives `EMAIL_ORIGIN` from it, and that is the address
    // the loopback dispatcher reads. Anything else and the app Worker looks up a key nobody publishes.
    expect(found.hosts[0]?.worker.dir).toBe(hostWorkerDir("/proj", "email"));
    // No autostart key on a host either — every worker starts, and only this branch's own
    // answer says otherwise. What a host's dev block carries is the signal that marks it ready.
    expect(found.hosts[0]?.worker.dev?.autostart).toBeUndefined();
    expect(found.hosts[0]?.worker.dev?.readySignal).toBeTruthy();
    expect(found.hosts[0]?.worker.hasWrangler).toBe(true);
  });

  test("a capability that hosts none contributes nothing", async () => {
    expect((await discover({ "/proj/apps/api": ["auth", "turnstile", "rating"] })).hosts).toEqual([]);
  });

  describe("a host only some configurations need", () => {
    const board = { key: "daily-points", direction: "desc", window: "0 0 * * *" } as const;
    const needs = leaderboard({ boards: [{ ...board, retain: 7 }] });
    const lean = leaderboard({ boards: [board] });
    const find = (api: Capability, web?: Capability, own = false) =>
      discoverHostWorkers({
        projectDir: "/proj",
        workers: [
          { name: "api", dir: "/proj/apps/api", hasWrangler: true },
          { name: "web", dir: "/proj/apps/web", hasWrangler: true, ...(own ? { ownBindings: ["DB"] } : {}) },
        ],
        capabilitiesFor: async (dir) => (dir.endsWith("api") ? [api] : web ? [web] : []),
      });
    const names = (found: Awaited<ReturnType<typeof find>>) => ({
      hosts: found.hosts.map((host) => host.worker.name),
      leftovers: found.leftovers.filter((left) => !left.byOwnership).map((left) => left.owner ?? "shared"),
    });

    test("is found when the config needs it, from the Worker that does", async () => {
      expect(names(await find(needs))).toEqual({ hosts: ["leaderboard"], leftovers: [] });
      const second = await find(lean, needs);
      expect(names(second)).toEqual({ hosts: ["leaderboard"], leftovers: [] });
      expect(second.hosts[0]?.composed).toBe(needs);
    });

    test("is a leftover when every Worker sharing it says it does not", async () => {
      expect(names(await find(lean))).toEqual({ hosts: [], leftovers: ["shared"] });
      expect(names(await find(needs, lean, true))).toEqual({ hosts: ["leaderboard"], leftovers: ["web"] });
    });

    test("is neither when a capability does not say", async () => {
      expect(names(await find(capability("leaderboard")))).toEqual({ hosts: [], leftovers: [] });
      expect(names(await find(lean, capability("leaderboard")))).toEqual({ hosts: [], leftovers: [] });
    });

    test("is a leftover by ownership alone: a sharer's own, and the shared one nobody shares", async () => {
      const byOwnership = (found: Awaited<ReturnType<typeof find>>) =>
        found.leftovers.filter((left) => left.byOwnership).map((left) => left.owner ?? "shared");
      expect(byOwnership(await find(needs, needs, true))).toEqual(["api"]);
      const owned = await discoverHostWorkers({
        projectDir: "/proj",
        workers: [{ name: "api", dir: "/proj/apps/api", hasWrangler: true, ownBindings: ["DB"] }],
        capabilitiesFor: async () => [needs],
      });
      expect(byOwnership(owned)).toEqual(["shared"]);
      expect(byOwnership(await find(capability("leaderboard")))).toEqual([]);
    });

    /** The id an app Worker's own `DB` runs on locally is the binding name, so the two share one local database. */
    test("runs locally on the app's database, with its Workflow, cron and boards", async () => {
      const projectDir = await mkdtemp(join(tmpdir(), "pithy-hosts-rank-"));
      await linkKitPackages(projectDir, ["leaderboard"]);
      const found = await discoverHostWorkers({
        projectDir,
        workers: [{ ...(apps[0] as WorkerTarget) }],
        capabilitiesFor: async () => [needs],
      });
      const result = await materializeHostConfigs({
        projectDir,
        project: "acme",
        baseUrl: "http://localhost:8787",
        hosts: found.hosts,
      });
      const written = parse(
        await readFile(join(hostWorkerDir(projectDir, "leaderboard"), "wrangler.jsonc"), "utf8"),
      ) as unknown as WorkflowHostTemplate;
      await rm(projectDir, { recursive: true, force: true });
      expect(result).toEqual({ notes: [], failed: [] });
      expect(written.d1_databases?.map((entry) => [entry.binding, entry.database_id])).toEqual([["DB", "DB"]]);
      expect(written.workflows?.map((workflow) => workflow.class_name)).toEqual(["RankRefreshWorkflow"]);
      expect(written.triggers?.crons).toEqual(["0 * * * *"]);
      expect(JSON.parse(written.vars?.LEADERBOARD_CONFIG as string).boards[0]).toMatchObject({ retain: 7 });
    });
  });

  test("two Workers composing one capability share its single host", async () => {
    const found = await discover({ "/proj/apps/api": ["email"], "/proj/apps/web": ["email", "media"] });
    expect(found.hosts.map((h) => h.worker.name)).toEqual(["email", "media"]);
  });

  test("a Worker owning a binding the host binds gets a host of its own, named for it", async () => {
    const workers: WorkerTarget[] = [
      { name: "one", dir: "/proj/apps/one", hasWrangler: true },
      { name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB", "AUDIT_CHECKPOINTS"] },
    ];
    const found = await discover(
      { "/proj/apps/one": ["email", "audit"], "/proj/apps/two": ["email", "audit"] },
      workers,
    );
    expect(found.hosts.map((h) => [h.worker.name, h.owner?.worker, h.sourceDir])).toEqual([
      ["email", undefined, "/proj/apps/one"],
      ["two---email", "two", "/proj/apps/two"],
      ["audit", undefined, "/proj/apps/one"],
      ["two---audit", "two", "/proj/apps/two"],
    ]);
    expect(found.hosts[1]?.worker.dir).toBe(hostWorkerDir("/proj", "two---email"));
    expect(found.hosts[1]?.owner?.bindings).toEqual(["DB"]);
    expect(found.hosts[3]?.owner?.bindings).toEqual(["DB", "AUDIT_CHECKPOINTS"]);
  });

  test("a Worker owning audit's database and sharing its checkpoint bucket is refused before any host runs", async () => {
    const workers: WorkerTarget[] = [{ name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB"] }];
    await expect(discover({ "/proj/apps/two": ["audit"] }, workers)).rejects.toThrow(/AUDIT_CHECKPOINTS/);
  });

  test("a Worker's own host reads across that Worker's composition, never another Worker's", async () => {
    const workers: WorkerTarget[] = [
      { name: "one", dir: "/proj/apps/one", hasWrangler: true },
      { name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB"] },
    ];
    const oneEmail = { name: "email", from: "one" } as unknown as Capability;
    const twoEmail = { name: "email", from: "two" } as unknown as Capability;
    const found = await discoverHostWorkers({
      projectDir: "/proj",
      workers,
      capabilitiesFor: async (dir) =>
        dir === "/proj/apps/one" ? [oneEmail, capability("media")] : [capability("testers"), twoEmail],
    });
    const own = found.hosts.find((host) => host.worker.name === "two---testers");
    expect(own?.siblings).toEqual([twoEmail]);
    const shared = found.hosts.find((host) => host.worker.name === "media");
    expect(shared?.siblings).toContain(oneEmail);
    expect(shared?.siblings).not.toContain(twoEmail);
  });

  test("an owning Worker listed first does not become the shared host's source", async () => {
    const workers: WorkerTarget[] = [
      { name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB"] },
      { name: "one", dir: "/proj/apps/one", hasWrangler: true },
    ];
    const found = await discover({ "/proj/apps/one": ["email"], "/proj/apps/two": ["email"] }, workers);
    expect(found.hosts.map((h) => [h.worker.name, h.sourceDir])).toEqual([
      ["email", "/proj/apps/one"],
      ["two---email", "/proj/apps/two"],
    ]);
  });

  test("a capability every composing Worker owns its binding for has no shared host", async () => {
    const workers: WorkerTarget[] = [{ name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB"] }];
    const found = await discover({ "/proj/apps/two": ["email"] }, workers);
    expect(found.hosts.map((h) => h.worker.name)).toEqual(["two---email"]);
  });

  test("owning a binding a capability's host does not bind leaves that host shared", async () => {
    const workers: WorkerTarget[] = [
      { name: "one", dir: "/proj/apps/one", hasWrangler: true },
      { name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["SECRETS"] },
    ];
    const found = await discover({ "/proj/apps/one": ["audit"], "/proj/apps/two": ["audit"] }, workers);
    expect(found.hosts.map((h) => h.worker.name)).toEqual(["audit"]);
  });

  test("a Worker whose config will not load is survived, and said out loud", async () => {
    const found = await discoverHostWorkers({
      projectDir: "/proj",
      workers: apps,
      capabilitiesFor: async (dir) => {
        if (dir === "/proj/apps/web") throw new Error("no pithy.config.ts");
        return [capability("email")];
      },
    });
    expect(found.hosts.map((h) => h.worker.name)).toEqual(["email"]);
    expect(found.notes.join(" ")).toContain("web");
  });

  /**
   * **A dev-only process has no `pithy.config.ts`.**
   *
   * A Vite frontend joins the set through `pithy.worker.jsonc` alone, so `loadWorkerConfig` answers
   * `core/not_found` for it on every run of every project that has a front end. `project/workerScope.ts`
   * partitions the same two cases on the same strict `hasWrangler === true`, and `pithy deploy --kit` fails the
   * command on any note, so a project must not fail a deploy for having a front end.
   */
  test("a process with no config and no wrangler.jsonc composes nothing and is not noted", async () => {
    const found = await discoverHostWorkers({
      projectDir: "/proj",
      workers: apps,
      capabilitiesFor: async (dir) => {
        if (dir === "/proj/apps/web") throw new NotFoundError({ message: `No pithy.config.ts in ${dir}.` });
        return [capability("email")];
      },
    });
    expect(found.hosts.map((h) => h.worker.name)).toEqual(["email"]);
    expect(found.notes).toEqual([]);
  });

  test("a Worker with a wrangler.jsonc and no config is a gap, and is named", async () => {
    const found = await discoverHostWorkers({
      projectDir: "/proj",
      workers: apps,
      capabilitiesFor: async (dir) => {
        if (dir === "/proj/apps/api") throw new NotFoundError({ message: `No pithy.config.ts in ${dir}.` });
        return [capability("email")];
      },
    });
    expect(found.notes[0]).toBe("api: its capabilities could not be read, so its capability hosts will not run.");
  });

  test("an apps/ Worker already holding a host's name is refused, never silently shadowed", async () => {
    await expect(
      discover({ "/proj/apps/api": ["email"] }, [
        { name: "email", dir: "/proj/apps/email", hasWrangler: true, dev: { readySignal: "x" } },
        ...apps,
      ]),
    ).rejects.toThrow(ValidationError);
  });
});

describe("materializeHostConfigs", () => {
  /** A minimal template standing in for a capability's committed one. */
  const template: WorkflowHostTemplate = {
    name: "pithy-email",
    main: "./worker.ts",
    d1_databases: [{ binding: "DB", database_name: "pithy-app", database_id: "<filled-at-provision>" }],
    secrets_store_secrets: [
      { binding: "SECRETS_ENCRYPTION_KEYS", store_id: "<filled-at-provision>", secret_name: "<filled-at-provision>" },
    ],
    vars: { BASE_URL: "<filled-at-provision>" },
  };

  async function run() {
    const projectDir = await mkdtemp(join(tmpdir(), "pithy-hosts-"));
    // `materializeHostConfigs` writes into this directory *and* resolves each host's package from it,
    // because in a real run those are one place, so a fixture project needs the capability installed.
    await linkKitPackages(projectDir, ["email"]);
    const hosts = (await discover({ "/proj/apps/api": ["email"] })).hosts.map((host) => ({
      ...host,
      composed: composedEmail,
      worker: { ...host.worker, dir: hostWorkerDir(projectDir, host.capability) },
    }));
    const result = await materializeHostConfigs({
      projectDir,
      project: "acme",
      baseUrl: "http://localhost:8787",
      hosts,
      // The registry's real resolver, driven against a fixture template rather than the file on disk.
      readTemplate: async () => structuredClone(template),
    });
    const path = join(hostWorkerDir(projectDir, "email"), "wrangler.jsonc");
    const written = parse(await readFile(path, "utf8")) as unknown as WorkflowHostTemplate;
    await rm(projectDir, { recursive: true, force: true });
    return { written, result };
  }

  test("writes a config with nothing left for provisioning to fill", async () => {
    const { written } = await run();
    expect(JSON.stringify(written)).not.toMatch(/<filled[^>]*>/);
  });

  test("resolves main to an absolute path, because the config sits nowhere near the entry", async () => {
    const { written } = await run();
    expect(isAbsolute(written.main)).toBe(true);
    expect(written.main.endsWith("worker.ts")).toBe(true);
  });

  test("drops the Secrets Store block — dev has no store, and the master key is a .dev.vars value", async () => {
    const { written } = await run();
    expect(written.secrets_store_secrets).toBeUndefined();
  });

  test("gives every database the binding as its id, so it opens what pithy migrate --env dev filled", async () => {
    const { written } = await run();
    expect(written.d1_databases).toEqual([{ binding: "DB", database_name: "pithy-app", database_id: "DB" }]);
  });

  test("stamps the app's local origin as the base URL callback links are built against", async () => {
    const { written, result } = await run();
    expect(written.vars?.BASE_URL).toBe("http://localhost:8787");
    expect(written.vars?.ENVIRONMENT).toBe("dev");
    expect(result).toEqual({ notes: [], failed: [] });
  });

  test("a Worker's own host opens that Worker's local database and links to that Worker's origin", async () => {
    const projectDir = await mkdtemp(join(tmpdir(), "pithy-hosts-"));
    await linkKitPackages(projectDir, ["email"]);
    const two = join(projectDir, "apps", "two");
    await mkdir(two, { recursive: true });
    await writeFile(
      join(two, "wrangler.jsonc"),
      JSON.stringify({
        d1_databases: [{ binding: "DB", database_name: "acme-dev-two---db", database_id: "acme-dev-two---db" }],
      }),
    );
    const workers: WorkerTarget[] = [{ name: "two", dir: two, hasWrangler: true, ownBindings: ["DB"] }];
    const hosts = (await discover({ [two]: ["email"] }, workers)).hosts.map((host) => ({
      ...host,
      composed: composedEmail,
      worker: { ...host.worker, dir: hostWorkerDir(projectDir, host.worker.name) },
    }));
    const result = await materializeHostConfigs({
      projectDir,
      project: "acme",
      baseUrl: "http://localhost:8787",
      baseUrlFor: (host) => (host.owner?.worker === "two" ? "http://localhost:8790" : undefined),
      hosts,
      readTemplate: async () => structuredClone(template),
    });
    const written = parse(
      await readFile(join(hostWorkerDir(projectDir, "two---email"), "wrangler.jsonc"), "utf8"),
    ) as unknown as WorkflowHostTemplate;
    await rm(projectDir, { recursive: true, force: true });
    expect(result).toEqual({ notes: [], failed: [] });
    expect(written.name).toBe("acme-dev-two---email");
    expect(written.d1_databases).toEqual([
      { binding: "DB", database_name: "pithy-app", database_id: "acme-dev-two---db" },
    ]);
    expect(written.vars?.BASE_URL).toBe("http://localhost:8790");
  });

  test("a host that could not be resolved is named and reported as failed, not merely noted", async () => {
    // The caller has to be able to drop it from the dev set. A host whose resolution threw has no
    // directory at all, so starting `wrangler dev` in it fails on the spawn and takes the session with
    // it — which is the opposite of the "it will not run" the note already promised.
    const projectDir = await mkdtemp(join(tmpdir(), "pithy-hosts-"));
    // `materializeHostConfigs` writes into this directory *and* resolves each host's package from it,
    // because in a real run those are one place, so a fixture project needs the capability installed.
    await linkKitPackages(projectDir, ["email"]);
    const hosts = (await discover({ "/proj/apps/api": ["email"] })).hosts.map((host) => ({
      ...host,
      composed: composedEmail,
      worker: { ...host.worker, dir: hostWorkerDir(projectDir, host.capability) },
    }));
    const result = await materializeHostConfigs({
      projectDir,
      project: "acme",
      baseUrl: "http://localhost:8787",
      hosts,
      readTemplate: async () => {
        throw new ValidationError({ message: "no template here." });
      },
    });
    await rm(projectDir, { recursive: true, force: true });
    expect(result.failed).toEqual(["email"]);
    expect(result.notes[0]).toBe("email: its host worker could not be resolved, so it will not run.");
  });
});

/**
 * **The local reconcile host is handed the ledger, exactly as the deployed one is.**
 *
 * The payments host composes nothing and may not import the ledger, so a deploy hands it over through a
 * generated entry. `pithy dev` runs the same host, and a local pass that repaired a coin pack must be able to
 * credit it — so the dev config names the same generated entry, written beside it.
 */
describe("a local host handed the peers the project composes", () => {
  const GRANTING = {
    billingSubject: "user" as const,
    entitlements: { pro: { name: "pro" } },
    rails: { apple: true },
    products: {
      coins_100: {
        type: "consumable" as const,
        name: "100 coins",
        grants: { ledger: { currency: "coins", amount: 100 } },
        apple: { productId: "com.acme.coins100" },
      },
    },
  };

  async function materialize(composed: Capability, siblings: Capability[]) {
    const projectDir = await mkdtemp(join(tmpdir(), "pithy-hosts-"));
    await linkKitPackages(projectDir, ["payments", "ledger"]);
    const hosts = (await discover({ "/proj/apps/api": ["payments"] })).hosts.map((host) => ({
      ...host,
      composed,
      siblings,
      worker: { ...host.worker, dir: hostWorkerDir(projectDir, host.capability) },
    }));
    const result = await materializeHostConfigs({
      projectDir,
      project: "acme",
      baseUrl: "http://localhost:8787",
      hosts,
    });
    const written = parse(
      await readFile(join(hostWorkerDir(projectDir, "payments"), "wrangler.jsonc"), "utf8"),
    ) as unknown as WorkflowHostTemplate;
    const entry = written.main.endsWith(".pithy-host.dev.ts") ? await readFile(written.main, "utf8") : null;
    await rm(projectDir, { recursive: true, force: true });
    return { result, written, entry };
  }

  test("a catalog that credits a balance runs its local host from an entry that hands it the ledger", async () => {
    const ledgerCapability = ledger({ currencies: [{ code: "coins", name: "Coins" }] });
    const { result, written, entry } = await materialize(payments(GRANTING), [ledgerCapability]);
    expect(result).toEqual({ notes: [], failed: [] });
    expect(isAbsolute(written.main)).toBe(true);
    // Beside the dev config, under the ignored `.wrangler/` — never inside the installed package.
    expect(written.main.endsWith(join(".wrangler", "pithy", "hosts", "payments", ".pithy-host.dev.ts"))).toBe(true);
    expect(entry).toContain('providePeers({ "ledger": peer0 });');
    expect(entry).toMatch(/export \* from ".*payments\/src\/workflows\/worker\.ts";/);
  });

  test("a catalog that credits nothing runs the host's own worker, and writes no entry", async () => {
    const { written, entry } = await materialize(
      payments({
        ...GRANTING,
        products: {
          pro: { type: "non_consumable", name: "Pro", entitlements: ["pro"], apple: { productId: "com.acme.pro" } },
        },
      }),
      [],
    );
    expect(written.main.endsWith("worker.ts")).toBe(true);
    expect(entry).toBeNull();
  });
});

/**
 * **The local host has to speak the languages the deployed one does.**
 *
 * `pithy dev` materializes the same host `pithy email provision` deploys, from the same committed
 * template through the same resolver — so the same thing has to reach it. The catalogs come off the
 * composed email capability's `hostCatalogs()`, and that value answers `{}` until every capability's
 * `compose` hook has run. Read without them, the app Worker would enqueue a Spanish subject while the local host
 * re-rendered in English — and, because `runSend` overwrites the stored subject with its own render, throw the
 * Spanish one away.
 *
 * Driven through the **real** registry entry and the **real** committed `wrangler.jsonc`: the seam
 * being proved is the whole path from `apps/<name>/pithy.config.ts` to a var on disk, and a fixture
 * template in the middle of it is a fixture of the thing under test.
 */
describe("a dev session for a project that speaks two languages", () => {
  async function materialize(...capabilities: Capability[]) {
    const projectDir = await mkdtemp(join(tmpdir(), "pithy-hosts-i18n-"));
    await linkKitPackages(projectDir, ["email"]);
    const found = await discoverHostWorkers({
      projectDir,
      workers: [apps[0] as WorkerTarget],
      capabilitiesFor: async () => capabilities,
    });
    const result = await materializeHostConfigs({
      projectDir,
      project: "acme",
      baseUrl: "http://localhost:8787",
      hosts: found.hosts,
    });
    const written = parse(
      await readFile(join(hostWorkerDir(projectDir, "email"), "wrangler.jsonc"), "utf8"),
    ) as unknown as WorkflowHostTemplate;
    await rm(projectDir, { recursive: true, force: true });
    return { written, result };
  }

  test("the local email host is written carrying the words it will render in", async () => {
    // **An override, because the kit's own Spanish is not what travels.** The host is built
    // with that, so a project on kit locales alone deploys no variable at all — which is the property
    // the case below pins. What still has to reach it is the adopter's diff, and that is what makes
    // this a gate on the compose step: an unassembled capability answers `{}` here too.
    const { written, result } = await materialize(
      i18n({
        supportedLocales: ["en", "es"],
        messages: { es: { "email/welcome.subject": "Hola y bienvenido a {app}" } },
      }),
      email({ fromAddress: "noreply@acme.test", baseUrl: "https://api.acme.test" }),
    );
    expect(result.failed).toEqual([]);

    const stamped = written.vars?.EMAIL_MESSAGES_ES;
    // Named first, so an unassembled capability reads as the absent var it is rather than as a parse
    // error twenty characters later.
    expect(stamped, "the local host was written with no `es` catalog var").toBeDefined();

    // Collected through the seam the host itself reads them with — a value this test can read and the
    // host cannot is not a value that was delivered.
    const carried = catalogsFromEnv(written.vars ?? {});
    expect(carried.es?.["email/welcome.subject"]).toBe("Hola y bienvenido a {app}");
  });

  test("and a project that changed none of the kit's words gets no variable, because the host has them", async () => {
    const { written } = await materialize(
      i18n({ supportedLocales: ["en", "es"] }),
      email({ fromAddress: "noreply@acme.test", baseUrl: "https://api.acme.test" }),
    );
    // A Spanish magic link still goes out in Spanish, from a host built with it.
    expect(catalogsFromEnv(written.vars ?? {})).toEqual({});
  });

  test("and a project with no i18n capability gets no var at all, which is the English it always sent", async () => {
    const { written } = await materialize(
      email({ fromAddress: "noreply@acme.test", baseUrl: "https://api.acme.test" }),
    );
    expect(written.vars?.EMAIL_MESSAGES_ES).toBeUndefined();
  });
});

/**
 * **Which host a Worker's `<CAPABILITY>_ORIGIN` names.** The loopback dispatcher posts a Workflow dispatch to it, so
 * a Worker that owns its database has to be pointed at its own host, and every other Worker at the shared one.
 */
describe("hostPortsFor", () => {
  async function hosts() {
    const workers: WorkerTarget[] = [
      { name: "one", dir: "/proj/apps/one", hasWrangler: true },
      { name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB", "AUDIT_CHECKPOINTS"] },
    ];
    return (await discover({ "/proj/apps/one": ["email", "audit"], "/proj/apps/two": ["email", "audit"] }, workers))
      .hosts;
  }
  const ports = { email: 8801, audit: 8802, "two---email": 8803, "two---audit": 8804 };

  test("a Worker sharing the database reaches the shared hosts under their capability names", async () => {
    expect(hostPortsFor(await hosts(), ports, "/proj/apps/one")).toEqual({ email: 8801, audit: 8802 });
  });

  test("the owning Worker reaches its own hosts under the same names", async () => {
    expect(hostPortsFor(await hosts(), ports, "/proj/apps/two")).toEqual({ email: 8803, audit: 8804 });
  });

  test("an owning Worker whose own host is not running is never pointed at the shared one", async () => {
    expect(hostPortsFor(await hosts(), { email: 8801 }, "/proj/apps/two")).toEqual({});
  });
});

/** **Which hosts each dev-set member is handed**, hosts included: a host reaches what its source Worker reaches. */
describe("hostsReachedBy", () => {
  async function hosts() {
    const workers: WorkerTarget[] = [
      { name: "one", dir: "/proj/apps/one", hasWrangler: true },
      { name: "two", dir: "/proj/apps/two", hasWrangler: true, ownBindings: ["DB", "AUDIT_CHECKPOINTS"] },
    ];
    return (await discover({ "/proj/apps/one": ["email", "audit"], "/proj/apps/two": ["email", "audit"] }, workers))
      .hosts;
  }
  const ports = { email: 8801, audit: 8802, "two---email": 8803, "two---audit": 8804 };

  test("an app Worker reaches the hosts its database's jobs run on", async () => {
    const found = await hosts();
    expect(hostsReachedBy(found, ports, { name: "one", dir: "/proj/apps/one" })).toEqual({ email: 8801, audit: 8802 });
    expect(hostsReachedBy(found, ports, { name: "two", dir: "/proj/apps/two" })).toEqual({ email: 8803, audit: 8804 });
  });

  test("a shared host reaches the other shared hosts, and never itself", async () => {
    const found = await hosts();
    const shared = found.find((host) => host.worker.name === "email");
    expect(shared && hostsReachedBy(found, ports, shared.worker)).toEqual({ audit: 8802 });
  });

  test("a Worker's own host reaches that Worker's other own hosts, never the shared ones, and never itself", async () => {
    const found = await hosts();
    const owned = found.find((host) => host.worker.name === "two---email");
    expect(owned && hostsReachedBy(found, ports, owned.worker)).toEqual({ audit: 8804 });
  });
});

describe("hostOriginEnv", () => {
  test("is the environment a custom dev command reads its host addresses from", () => {
    expect(hostOriginEnv({ email: 8803, "secrets-manager": 8805 })).toEqual({
      EMAIL_ORIGIN: "http://localhost:8803",
      EMAIL_PORT: "8803",
      SECRETS_MANAGER_ORIGIN: "http://localhost:8805",
      SECRETS_MANAGER_PORT: "8805",
    });
  });
});
