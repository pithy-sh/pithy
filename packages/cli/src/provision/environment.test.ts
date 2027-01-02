// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BindingSpecInput } from "@pithy-sh/core/src/capability/bindings";
import { defineCapability } from "@pithy-sh/core/src/capability/capability";
import { environmentScope, featureScope } from "@pithy-sh/core/src/naming/provisionScope";
import { phi } from "@pithy-sh/core/src/privacy/classes";
import { encrypted, encryptedTable } from "@pithy-sh/core/src/privacy/encrypted";
import { defineVars } from "@pithy-sh/core/src/worker/vars";
import { secrets } from "@pithy-sh/secrets/src/capability";
import { parse, stringify } from "comment-json";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { z } from "zod";
import { appendBinding, WRANGLER_KEYS, type WranglerStanza } from "../project/bindingEntries";
import { provisionEnvironment } from "./environment";
import { featureConfigPath } from "./featureConfig";
import type { ResourceProvisioner, ResourceProvisioners } from "./resources";

/** An in-memory provisioner over a name→id map, mirroring the real find/create/delete semantics. */
function fakeKind(kind: string, store: Map<string, string>): ResourceProvisioner & { creates: number } {
  let seq = 0;
  const provisioner = {
    creates: 0,
    find: async (name: string) => (store.has(name) ? { id: store.get(name) as string } : null),
    create: async (name: string) => {
      provisioner.creates += 1;
      seq += 1;
      const id = kind === "r2" ? name : `${kind}-${seq}`;
      store.set(name, id);
      return { id };
    },
    delete: async (id: string) => {
      for (const [name, value] of store) if (value === id) store.delete(name);
    },
  };
  return provisioner;
}

function fakeProvisioners() {
  const stores = {
    d1: new Map<string, string>(),
    kv: new Map<string, string>(),
    r2: new Map<string, string>(),
    queue: new Map<string, string>(),
  };
  const typed = {
    d1: fakeKind("d1", stores.d1),
    kv: fakeKind("kv", stores.kv),
    r2: fakeKind("r2", stores.r2),
    queue: fakeKind("queue", stores.queue),
  };
  return { stores, typed, provisioners: typed as unknown as ResourceProvisioners };
}

const app = defineCapability({
  name: "app",
  requiredBindings: [
    { type: "d1", name: "DB" },
    { type: "kv", name: "CACHE" },
    { type: "r2", name: "ASSETS" },
  ] satisfies BindingSpecInput[],
});

/** One stanza of a Worker's wrangler.jsonc, as this suite reads it back. */
interface Stanza {
  name?: string;
  d1_databases?: { binding: string; database_name?: string; database_id?: string }[];
  kv_namespaces?: { binding: string; id?: string }[];
  r2_buckets?: { binding: string; bucket_name?: string }[];
  services?: { binding: string; service: string }[];
}

async function readStanza(workerDir: string, env: string): Promise<Stanza | undefined> {
  const config = parse(await readFile(join(workerDir, "wrangler.jsonc"), "utf8")) as unknown as {
    env?: Record<string, Stanza | undefined>;
  };
  return config.env?.[env];
}

/**
 * **Project and worker names differ throughout.** A Worker deploys as `<project>-<worker>`, and a
 * fixture where both segments are the same word hides every place the two are confused.
 */
describe("provisionEnvironment, for a declared environment", () => {
  let dir: string;
  let workerDir: string;
  const scope = environmentScope("replay", "staging");
  const noBackend = {
    seedData: false,
    migrate: async () => {},
    seed: async () => {},
    administersItself: false,
  };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-provision-"));
    workerDir = join(dir, "apps", "board");
    await mkdir(workerDir, { recursive: true });
    await writeFile(join(workerDir, "wrangler.jsonc"), '{\n  "name": "replay-board"\n}\n');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const workers = () => async () => [{ name: "replay-board", dir: workerDir, capabilities: [app] }];

  test("creates one resource per binding, named for the environment it is written into", async () => {
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners,
      resolveWorkers: workers(),
      ...noBackend,
    });

    expect(report.env).toBe("staging");
    expect(report.resources.map((resource) => [resource.kind, resource.name, resource.created])).toEqual([
      ["d1", "replay-staging-db", true],
      ["kv", "replay-staging-cache", true],
      ["r2", "replay-staging-assets", true],
    ]);
    expect([...stores.d1.keys()]).toEqual(["replay-staging-db"]);
  });

  /**
   * **A field key nothing rotates is refused before anything is created.** The rotation lives in the secrets
   * manager, so a project with an encrypted field and no `secrets` anywhere would hold a key minted once and never
   * rotated, with nothing to report it.
   */
  test("refuses a project that holds an encrypted field and composes secrets nowhere", async () => {
    const Patient = encryptedTable(
      z.object({ id: z.string().describe("id"), diagnosis: encrypted(phi(z.string().describe("The condition."))) }),
      { name: "patient", key: "id" },
    );
    const clinic = defineCapability({
      name: "clinic",
      requiredBindings: [{ type: "d1", name: "DB" }] satisfies BindingSpecInput[],
      databases: { app: { binding: "DB", tables: { patients: Patient } } },
    });
    const { stores, provisioners } = fakeProvisioners();
    const run = (capabilities: Parameters<typeof provisionEnvironment>[0]["capabilities"]) =>
      provisionEnvironment({
        projectDir: dir,
        scope,
        capabilities,
        provisioners,
        resolveWorkers: async () => [{ name: "replay-board", dir: workerDir, capabilities }],
        ...noBackend,
      });

    await expect(run([clinic])).rejects.toMatchObject({
      payload: {
        message:
          "replay-board holds an encrypted field, and nothing in this project composes secrets, so the field key would never rotate.",
        action: expect.stringContaining("The secrets manager rotates the field key every 30 days."),
      },
    });
    expect([...stores.d1.keys()]).toEqual([]);

    // Composing secrets is the whole answer.
    const report = await run([clinic, secrets({ registry: {} })]);
    expect(report.resources.map((resource) => resource.binding)).toContain("DB");
  });

  test("creates nothing for a binding this Worker declines", async () => {
    // A declined binding gets no resource, as `pithy upgrade` writes it no entry. The manifest has to be
    // installed for the decline to resolve at all — a decline resolves against what the Worker composes, and
    // a name nothing declares is `unrecognized` and changes nothing.
    //
    // The manifest sits at the project root: this is the control that keeps a root-installed capability
    // working, beside the test below that installs it under the Worker alone.
    const optional = defineCapability({
      name: "app",
      requiredBindings: [
        { type: "d1", name: "DB" },
        { type: "kv", name: "CACHE" },
        { type: "r2", name: "ASSETS", optional: true },
      ] satisfies BindingSpecInput[],
    });
    const pkgDir = join(dir, "node_modules", "@pithy-sh", "app");
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "pithy.manifest.json"),
      JSON.stringify({
        name: "app",
        package: "@pithy-sh/app",
        requiredBindings: [
          { type: "d1", name: "DB" },
          { type: "kv", name: "CACHE" },
          { type: "r2", name: "ASSETS", optional: true },
        ],
      }),
    );
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [optional],
      provisioners,
      resolveWorkers: async () => [
        {
          name: "replay-board",
          dir: workerDir,
          capabilities: [optional],
          config: { capabilities: [], declinedBindings: { ASSETS: "no R2 in this account" } } as never,
        },
      ],
      ...noBackend,
    });

    expect(report.resources.map((resource) => resource.kind)).toEqual(["d1", "kv"]);
    // The bucket was never created, which is the whole point — a report that merely omitted it while the
    // provisioner had made one would read identically.
    expect([...stores.r2.keys()]).toEqual([]);
    // And the two the Worker still wants are untouched.
    expect([...stores.d1.keys()]).toEqual(["replay-staging-db"]);
    expect([...stores.kv.keys()]).toEqual(["replay-staging-cache"]);
  });

  /**
   * **The same decline, with the manifest where the kit tells adopters to put it.**
   *
   * The case above and the one below install the fixture manifest at the project root. A capability declared
   * only on the Worker composing it installs under `apps/<name>/node_modules`, and the decline resolves there
   * only when that directory is read too.
   *
   * The manifest goes under the Worker and nowhere else — the arrangement is the whole assertion, so it is
   * written out here rather than shared with a neighbor. Both halves are asserted, because the resource and the
   * stanza are two separate writes off one answer: skipping the creation but still writing the binding would
   * leave a `wrangler.jsonc` pointing at a bucket that does not exist.
   */
  test("creates nothing for a decline whose capability is installed only under the Worker's own node_modules", async () => {
    const optional = defineCapability({
      name: "app",
      requiredBindings: [
        { type: "d1", name: "DB" },
        { type: "kv", name: "CACHE" },
        { type: "r2", name: "ASSETS", optional: true },
      ] satisfies BindingSpecInput[],
    });
    // Under `apps/board/`, and deliberately not under the project root.
    const pkgDir = join(workerDir, "node_modules", "@pithy-sh", "app");
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "pithy.manifest.json"),
      JSON.stringify({
        name: "app",
        package: "@pithy-sh/app",
        requiredBindings: [
          { type: "d1", name: "DB" },
          { type: "kv", name: "CACHE" },
          { type: "r2", name: "ASSETS", optional: true },
        ],
      }),
    );
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [optional],
      provisioners,
      resolveWorkers: async () => [
        {
          name: "replay-board",
          dir: workerDir,
          capabilities: [optional],
          config: {
            capabilities: [],
            declinedBindings: { ASSETS: "Attachments are off, so nothing would ever be written to it." },
          } as never,
        },
      ],
      ...noBackend,
    });

    expect([...stores.r2.keys()]).toEqual([]);
    // And the binding is not written back into the file the adopter removed it from, a separate write from
    // the one above.
    const stanza = await readStanza(workerDir, "staging");
    expect((stanza?.r2_buckets ?? []).map((bucket) => bucket.binding)).toEqual([]);
    // The skip is reported. A resource that was not created leaves no other trace of itself.
    expect(report.declined).toEqual([
      {
        state: "read",
        worker: "replay-board",
        declines: [
          {
            state: "honored",
            name: "ASSETS",
            type: "r2",
            capability: "app",
            reason: "Attachments are off, so nothing would ever be written to it.",
            wantedBy: [],
          },
        ],
      },
    ]);
  });

  /**
   * **A forked capability's decline is honored, because provisioning acts on the fork.**
   *
   * An upgrade *skips* an ejected capability, so `buildReconcilePlan` drops its manifest. This command decides
   * what to create from the **composed instances**, and a fork is composed: drop its manifest and the decline
   * resolves `unrecognized`, the bucket is created, and the binding is written back into the file the adopter
   * removed it from, silently, because an unrecognized decline reports no skip.
   *
   * Drop the `ejected` argument at the call site and both halves fail: `stores.r2` gains the bucket and
   * `report.declined` empties.
   */
  test("honors a decline against an ejected capability, because the fork it composes is what gets provisioned", async () => {
    const optional = defineCapability({
      name: "app",
      requiredBindings: [
        { type: "d1", name: "DB" },
        { type: "r2", name: "ASSETS", optional: true },
      ] satisfies BindingSpecInput[],
    });
    const pkgDir = join(dir, "node_modules", "@pithy-sh", "app");
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "pithy.manifest.json"),
      JSON.stringify({
        name: "app",
        package: "@pithy-sh/app",
        requiredBindings: [
          { type: "d1", name: "DB" },
          { type: "r2", name: "ASSETS", optional: true },
        ],
      }),
    );
    // The local import **is** the ejected signal — `pithy upgrade` reads this file and nothing else.
    await writeFile(
      join(workerDir, "pithy.config.ts"),
      'import { app } from "./capabilities/app";\n\nexport default { capabilities: [app] };\n',
    );
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [optional],
      provisioners,
      resolveWorkers: async () => [
        {
          name: "replay-board",
          dir: workerDir,
          capabilities: [optional],
          config: { capabilities: [], declinedBindings: { ASSETS: "the fork does not use it" } } as never,
        },
      ],
      ...noBackend,
    });

    expect([...stores.r2.keys()]).toEqual([]);
    // And not written back into the stanza the adopter emptied.
    expect(((await readStanza(workerDir, "staging"))?.r2_buckets ?? []).map((bucket) => bucket.binding)).toEqual([]);
    expect(report.declined).toEqual([
      {
        state: "read",
        worker: "replay-board",
        declines: [
          {
            state: "honored",
            name: "ASSETS",
            type: "r2",
            capability: "app",
            reason: "the fork does not use it",
            wantedBy: [],
          },
        ],
      },
    ]);
  });

  /**
   * **The likelier typo, and the one the honored-only report kept silent.**
   *
   * `invalid` earned a line because a decline dropped on the floor must not read as a project that
   * declines nothing. A one-character slip in the *binding name* drops the same decline on the same floor
   * by a shorter path — `ASSET` for `ASSETS` — and until this it produced no line at all: the resource was
   * created and the run printed exactly what a clean run prints.
   *
   * The state is reported and the resource math is untouched. `unrecognized` is not a skip, and the
   * sentence says so; what it stops is the silence.
   */
  test("reports a decline that names nothing, rather than provisioning everything in silence", async () => {
    const optional = defineCapability({
      name: "app",
      requiredBindings: [
        { type: "d1", name: "DB" },
        { type: "r2", name: "ASSETS", optional: true },
      ] satisfies BindingSpecInput[],
    });
    const pkgDir = join(dir, "node_modules", "@pithy-sh", "app");
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "pithy.manifest.json"),
      JSON.stringify({
        name: "app",
        package: "@pithy-sh/app",
        requiredBindings: [
          { type: "d1", name: "DB" },
          { type: "r2", name: "ASSETS", optional: true },
        ],
      }),
    );
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [optional],
      provisioners,
      resolveWorkers: async () => [
        {
          name: "replay-board",
          dir: workerDir,
          capabilities: [optional],
          // One character short of the binding the capability declares.
          config: { capabilities: [], declinedBindings: { ASSET: "no R2 in this account" } } as never,
        },
      ],
      ...noBackend,
    });

    // Nothing was left out — an unrecognized decline names nothing to leave out.
    expect([...stores.r2.keys()]).toEqual(["replay-staging-assets"]);
    // But the run says so, which is the whole of the fix.
    expect(report.declined).toEqual([
      {
        state: "read",
        worker: "replay-board",
        declines: [{ state: "unrecognized", name: "ASSET", reason: "no R2 in this account" }],
      },
    ]);
  });

  /**
   * **One typo, and everything declined is created — so the run has to say so.**
   *
   * A `declinedBindings` block that will not read resolves to no honored names, which is correct and is
   * also indistinguishable, at the filter, from a Worker that declines nothing. So the resource is
   * created — that part is deliberate, because provisioning must not guess at a declaration it cannot
   * parse — and the state has to survive as far as the report, or the adopter learns that their decline
   * was never applied from the Cloudflare bill.
   *
   * The near-miss key is the case this is really for: the scaffolded config literal is unannotated, so
   * TypeScript accepts `declinedBinding` and nothing reads it.
   */
  test("an unreadable declinedBindings block provisions everything, and is reported rather than silent", async () => {
    const optional = defineCapability({
      name: "app",
      requiredBindings: [
        { type: "d1", name: "DB" },
        { type: "r2", name: "ASSETS", optional: true },
      ] satisfies BindingSpecInput[],
    });
    const pkgDir = join(dir, "node_modules", "@pithy-sh", "app");
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "pithy.manifest.json"),
      JSON.stringify({
        name: "app",
        package: "@pithy-sh/app",
        requiredBindings: [
          { type: "d1", name: "DB" },
          { type: "r2", name: "ASSETS", optional: true },
        ],
      }),
    );
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [optional],
      provisioners,
      resolveWorkers: async () => [
        {
          name: "replay-board",
          dir: workerDir,
          capabilities: [optional],
          // The singular. TypeScript accepts it; the run refuses it.
          config: { capabilities: [], declinedBinding: { ASSETS: "no R2 in this account" } } as never,
        },
      ],
      ...noBackend,
    });

    expect([...stores.r2.keys()]).toEqual(["replay-staging-assets"]);
    expect(report.declined).toHaveLength(1);
    const [entry] = report.declined;
    expect(entry?.state).toBe("invalid");
    // The problem names the key, so the adopter knows which line to fix rather than which file to search.
    expect(entry?.state === "invalid" && entry.problem).toContain("declinedBinding");
    expect(entry?.worker).toBe("replay-board");
  });

  test("a resource survives one Worker declining it while another still wants it", async () => {
    // The environment provisions one resource per binding *name* — that is how two Workers share a
    // database. So a decline is only decisive when every Worker that declares the binding declines it;
    // one Worker opting out must not take the other's bucket away.
    //
    // Its manifest is at the project root as well. It pins the union rule, and the report it carries is what
    // stops the run calling this a skip, because the bucket exists.
    const optional = defineCapability({
      name: "app",
      requiredBindings: [
        { type: "d1", name: "DB" },
        { type: "r2", name: "ASSETS", optional: true },
      ] satisfies BindingSpecInput[],
    });
    const pkgDir = join(dir, "node_modules", "@pithy-sh", "app");
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "pithy.manifest.json"),
      JSON.stringify({
        name: "app",
        package: "@pithy-sh/app",
        requiredBindings: [
          { type: "d1", name: "DB" },
          { type: "r2", name: "ASSETS", optional: true },
        ],
      }),
    );
    const secondDir = join(dir, "apps", "collab");
    await mkdir(secondDir, { recursive: true });
    await writeFile(join(secondDir, "wrangler.jsonc"), '{\n  "name": "replay-collab"\n}\n');
    const { stores, provisioners } = fakeProvisioners();

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [optional],
      provisioners,
      resolveWorkers: async () => [
        {
          name: "replay-board",
          dir: workerDir,
          capabilities: [optional],
          config: { capabilities: [], declinedBindings: { ASSETS: "not here" } } as never,
        },
        { name: "replay-collab", dir: secondDir, capabilities: [optional] },
      ],
      ...noBackend,
    });

    expect([...stores.r2.keys()]).toEqual(["replay-staging-assets"]);
    // **And the bucket that exists is wired into the Worker that wanted it, and only that one.** This is
    // the half the single-Worker case cannot state: there, a resource that is never created cannot be
    // written either, so the stanza follows from the creation. Here the resource exists, so omitting it
    // from the declining Worker's config is a second decision — and the one a fix that resolved declines
    // twice, once per loop, gets wrong.
    expect(((await readStanza(workerDir, "staging"))?.r2_buckets ?? []).map((bucket) => bucket.binding)).toEqual([]);
    expect(((await readStanza(secondDir, "staging"))?.r2_buckets ?? []).map((bucket) => bucket.binding)).toEqual([
      "ASSETS",
    ]);
    // And the report names the Worker that kept it, so the run cannot report a skip it did not take.
    expect(report.declined).toEqual([
      {
        state: "read",
        worker: "replay-board",
        declines: [
          {
            state: "honored",
            name: "ASSETS",
            type: "r2",
            capability: "app",
            reason: "not here",
            wantedBy: ["replay-collab"],
          },
        ],
      },
    ]);
  });

  test("writes the ids into the env.<name> stanza of each Worker's own wrangler.jsonc", async () => {
    const { provisioners } = fakeProvisioners();
    await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners,
      resolveWorkers: workers(),
      ...noBackend,
    });

    const stanza = await readStanza(workerDir, "staging");
    // `database_name` beside `database_id`: `pithy add` proposes the name offline and provisioning is
    // what makes it true, so the two must be written by the same step or they disagree.
    expect(stanza?.d1_databases?.[0]).toEqual({
      binding: "DB",
      database_name: "replay-staging-db",
      database_id: "d1-1",
    });
    expect(stanza?.kv_namespaces?.[0]).toEqual({ binding: "CACHE", id: "kv-1" });
    expect(stanza?.r2_buckets?.[0]).toEqual({ binding: "ASSETS", bucket_name: "replay-staging-assets" });
    // The environment deploys under wrangler's own name for it — written out rather than left implicit.
    expect(stanza?.name).toBe("replay-board-staging");
  });

  test("adopts a resource of the right name rather than creating a second", async () => {
    const { stores, typed, provisioners } = fakeProvisioners();
    stores.d1.set("replay-staging-db", "made-by-hand");

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners,
      resolveWorkers: workers(),
      ...noBackend,
    });

    expect(report.resources[0]).toMatchObject({ binding: "DB", id: "made-by-hand", created: false });
    expect(typed.d1.creates).toBe(0);
    expect(stores.d1.size).toBe(1);
    expect((await readStanza(workerDir, "staging"))?.d1_databases?.[0]?.database_id).toBe("made-by-hand");
  });

  test("re-running changes nothing", async () => {
    const { typed, provisioners } = fakeProvisioners();
    const options = {
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners,
      resolveWorkers: workers(),
      ...noBackend,
    };
    await provisionEnvironment(options);
    const first = await readFile(join(workerDir, "wrangler.jsonc"), "utf8");

    const second = await provisionEnvironment(options);

    expect(second.resources.every((resource) => resource.created === false)).toBe(true);
    expect(typed.d1.creates + typed.kv.creates + typed.r2.creates).toBe(3);
    expect(await readFile(join(workerDir, "wrangler.jsonc"), "utf8")).toBe(first);
  });

  /**
   * A declared environment's record **is** its `wrangler.jsonc` — the ids are long-lived and belong
   * under review. A second file recording them would be a build artifact claiming to be source.
   */
  test("writes no manifest file: the stanza is the record", async () => {
    const { provisioners } = fakeProvisioners();
    await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners,
      resolveWorkers: workers(),
      ...noBackend,
    });

    expect(await readdir(dir)).toEqual(["apps"]);
  });

  test("retargets a service binding at the sibling's deployment in this environment", async () => {
    const { provisioners } = fakeProvisioners();
    const webDir = join(dir, "apps", "web");
    await mkdir(webDir, { recursive: true });
    await writeFile(join(webDir, "wrangler.jsonc"), '{\n  "name": "replay-web"\n}\n');

    const calling = defineCapability({
      name: "calling",
      requiredBindings: [{ type: "service", name: "BOARD", service: "board" }] satisfies BindingSpecInput[],
    });

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [calling],
      provisioners,
      resolveWorkers: async () => [
        { name: "replay-board", dir: workerDir, capabilities: [calling] },
        { name: "replay-web", dir: webDir, capabilities: [calling] },
      ],
      ...noBackend,
    });

    // The target is resolved through the Worker's deploy name, never its directory: `apps/board`
    // deploys as `replay-board`, so staging's copy is `replay-board-staging`.
    expect(report.services).toEqual([{ binding: "BOARD", service: "replay-board-staging" }]);
    expect((await readStanza(webDir, "staging"))?.services).toEqual([
      { binding: "BOARD", service: "replay-board-staging" },
    ]);
  });

  /**
   * A service binding has to name the script the callee *actually* deploys under, which is whatever the
   * callee's own `env.<name>.name` says — `<project>-<env>-<worker>`
   * in every scaffolded project. Composing wrangler's suffix here instead would write a binding pointing
   * at a script nobody deploys: RPC through it fails at runtime and provisioning reports success, which
   * is exactly the failure `resolveServiceTarget` exists to prevent, arriving one step later.
   */
  test("points a service binding at the name the callee's own stanza declares", async () => {
    const { provisioners } = fakeProvisioners();
    const webDir = join(dir, "apps", "web");
    await mkdir(webDir, { recursive: true });
    await writeFile(join(webDir, "wrangler.jsonc"), '{\n  "name": "replay-web"\n}\n');
    // The callee names its staging script in the kit's shape, the way `pithy init` now scaffolds it.
    await writeFile(
      join(workerDir, "wrangler.jsonc"),
      '{\n  "name": "replay-board",\n  "env": { "staging": { "name": "replay-staging-board" } }\n}\n',
    );

    const calling = defineCapability({
      name: "calling",
      requiredBindings: [{ type: "service", name: "BOARD", service: "board" }] satisfies BindingSpecInput[],
    });

    const report = await provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [calling],
      provisioners,
      resolveWorkers: async () => [
        { name: "replay-board", dir: workerDir, capabilities: [calling] },
        { name: "replay-web", dir: webDir, capabilities: [calling] },
      ],
      ...noBackend,
    });

    expect(report.services).toEqual([{ binding: "BOARD", service: "replay-staging-board" }]);
    expect((await readStanza(webDir, "staging"))?.services).toEqual([
      { binding: "BOARD", service: "replay-staging-board" },
    ]);
    // And the report names each Worker where it really lands, for the same reason.
    expect(report.workers).toContainEqual({ worker: "replay-board", name: "replay-staging-board" });
  });

  test("migrates and seeds the environment it provisioned", async () => {
    const { provisioners } = fakeProvisioners();
    const calls: string[] = [];
    await provisionEnvironment({
      administersItself: false,
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners,
      resolveWorkers: workers(),
      seedData: true,
      migrate: async ({ env }) => void calls.push(`migrate:${env}`),
      seed: async ({ env }) => void calls.push(`seed:${env}`),
    });
    expect(calls).toEqual(["migrate:staging", "seed:staging"]);
  });

  /**
   * **What a binding's manifest says about its resource's name, honored by the run.**
   *
   * The run reads `scope` and `resource` from the manifest and from nowhere else — `pithy add` and
   * `pithy upgrade` both read the manifest and neither reaches a composed instance, so a declaration on
   * the capability object would be invisible to two of the three writers. These tests install fixture
   * manifests for that reason: a capability composed with no manifest declares nothing, which is the
   * adopter's own `app` capability and stays exactly as it was.
   */
  describe("a binding's declared naming", () => {
    /** Install a fixture manifest where a Worker's composed manifests are resolved from. */
    const install = async (root: string, name: string, requiredBindings: unknown[]): Promise<void> => {
      const pkgDir = join(root, "node_modules", "@pithy-sh", name);
      await mkdir(pkgDir, { recursive: true });
      await writeFile(
        join(pkgDir, "pithy.manifest.json"),
        JSON.stringify({ name, package: `@pithy-sh/${name}`, requiredBindings }),
      );
    };

    const emailBindings = [
      { type: "d1", name: "DB" },
      { type: "d1", name: "EMAIL_SUPPRESSIONS", scope: "global" },
    ];
    const email = defineCapability({
      name: "email",
      requiredBindings: emailBindings as BindingSpecInput[],
    });
    const emailWorkers = () => async () => [{ name: "replay-board", dir: workerDir, capabilities: [email] }];

    test("creates a project-global resource once, under `global`, and writes it into the stanza", async () => {
      await install(dir, "email", emailBindings);
      const { stores, provisioners } = fakeProvisioners();

      const report = await provisionEnvironment({
        projectDir: dir,
        scope,
        capabilities: [email],
        provisioners,
        resolveWorkers: emailWorkers(),
        ...noBackend,
      });

      // The suppression database carries no environment segment; the app database beside it still does.
      expect(report.resources.map((resource) => resource.name)).toEqual([
        "replay-staging-db",
        "replay-global-email-suppressions",
      ]);
      expect([...stores.d1.keys()]).toEqual(["replay-staging-db", "replay-global-email-suppressions"]);

      const stanza = await readStanza(workerDir, "staging");
      expect(stanza?.d1_databases).toEqual([
        { binding: "DB", database_name: "replay-staging-db", database_id: "d1-1" },
        { binding: "EMAIL_SUPPRESSIONS", database_name: "replay-global-email-suppressions", database_id: "d1-2" },
      ]);
    });

    test("refuses two capabilities that disagree about the resource behind one binding", async () => {
      // First-wins would let `readdir` order decide where a project's data lives — one run's suppression
      // list is the project's, the next run's is staging's, and nothing said so.
      await install(dir, "email", emailBindings);
      await install(dir, "other", [{ type: "d1", name: "EMAIL_SUPPRESSIONS" }]);
      const other = defineCapability({
        name: "other",
        requiredBindings: [{ type: "d1", name: "EMAIL_SUPPRESSIONS" }] satisfies BindingSpecInput[],
      });
      const { stores, provisioners } = fakeProvisioners();

      const run = provisionEnvironment({
        projectDir: dir,
        scope,
        capabilities: [email, other],
        provisioners,
        resolveWorkers: async () => [{ name: "replay-board", dir: workerDir, capabilities: [email, other] }],
        ...noBackend,
      });

      await expect(run).rejects.toThrow(/email.*other|other.*email/);
      await expect(run).rejects.toThrow(/replay-global-email-suppressions/);
      await expect(run).rejects.toThrow(/replay-staging-email-suppressions/);
      // Refused before the account was reached — a refusal after the third create is a half-provisioned
      // account, which is worse than either name.
      expect([...stores.d1.keys()]).toEqual([]);
    });

    test("refuses two bindings that compose one name", async () => {
      // `resource` removes the property that made the binding name the unique key. Nothing else would
      // catch it: the run would create one bucket, adopt it on the second pass, and hand two capabilities
      // a store each believes is its own.
      const bindings = [
        { type: "r2", name: "SUPPORT_BUCKET", resource: "support" },
        { type: "r2", name: "SUPPORT" },
      ];
      await install(dir, "support", [bindings[0]]);
      await install(dir, "helpdesk", [bindings[1]]);
      const support = defineCapability({
        name: "support",
        requiredBindings: [{ type: "r2", name: "SUPPORT_BUCKET" }] satisfies BindingSpecInput[],
      });
      const helpdesk = defineCapability({
        name: "helpdesk",
        requiredBindings: [{ type: "r2", name: "SUPPORT" }] satisfies BindingSpecInput[],
      });
      const { stores, provisioners } = fakeProvisioners();

      const run = provisionEnvironment({
        projectDir: dir,
        scope,
        capabilities: [support, helpdesk],
        provisioners,
        resolveWorkers: async () => [{ name: "replay-board", dir: workerDir, capabilities: [support, helpdesk] }],
        ...noBackend,
      });

      await expect(run).rejects.toThrow(/support.*helpdesk|helpdesk.*support/);
      await expect(run).rejects.toThrow(/replay-staging-support\b/);
      expect([...stores.r2.keys()]).toEqual([]);
    });

    test("keeps a project-global resource out of a feature's teardown record", async () => {
      // A feature's record is its exact-id delete list. A resource the whole project shares has no
      // business in it — `destroy` deletes what it finds there by id, so one branch would take the
      // project's suppression list with it.
      await install(dir, "email", emailBindings);
      const { provisioners } = fakeProvisioners();
      const saved: { binding: string; name: string }[][] = [];
      const record = {
        load: async () => ({ resources: [], scripts: [] }),
        save: async ({ resources }: { resources: { binding: string; name: string }[] }) => void saved.push(resources),
      };

      // A feature names nothing `global` in the first place — `featureScope` takes the naming and ignores
      // it — so every resource here is the feature's own and every one of them is recorded.
      const feature = await provisionEnvironment({
        projectDir: dir,
        scope: featureScope({ project: "replay", issue: "513", slug: "binding-scope" }),
        capabilities: [email],
        provisioners,
        resolveWorkers: emailWorkers(),
        record,
        ...noBackend,
      });
      expect(feature.resources.map((resource) => resource.name)).toEqual([
        "replay-f513-binding-scope--db-d1",
        "replay-f513-binding-scope--email-suppressions-d1",
      ]);
      expect(saved.at(-1)?.map((resource) => resource.name)).toEqual([
        "replay-f513-binding-scope--db-d1",
        "replay-f513-binding-scope--email-suppressions-d1",
      ]);

      // And the guard from the other end, so honoring `global` in a feature namer could never quietly
      // become a deletion: a run that *does* compose a global name records everything but that.
      saved.length = 0;
      await provisionEnvironment({
        projectDir: dir,
        scope,
        capabilities: [email],
        provisioners,
        resolveWorkers: emailWorkers(),
        record,
        ...noBackend,
      });
      expect(saved.at(-1)?.map((resource) => resource.name)).toEqual(["replay-staging-db"]);
    });
  });
});

/**
 * **A binding the Worker's own app declares is a first-class declaration.** The app has no manifest, so its
 * `scope` and `resource` are read from the composed app, and the kinds the kit does not provision reach a
 * feature from that declaration rather than from wrangler's JSON shape.
 */
describe("a binding the Worker's own app declares", () => {
  let dir: string;
  let workerDir: string;
  const noBackend = { seedData: false, migrate: async () => {}, seed: async () => {}, administersItself: false };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-provision-app-"));
    workerDir = join(dir, "apps", "board");
    await mkdir(workerDir, { recursive: true });
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  test("is created under the name its scope and resource declare, with no manifest to read them from", async () => {
    await writeFile(join(workerDir, "wrangler.jsonc"), '{\n  "name": "replay-board"\n}\n');
    const board = defineCapability({
      name: "board",
      requiredBindings: [
        { type: "d1", name: "SHARED_DB", scope: "global" },
        { type: "queue", name: "JOBS", resource: "work" },
      ] satisfies BindingSpecInput[],
    });
    const { stores, provisioners } = fakeProvisioners();
    const report = await provisionEnvironment({
      projectDir: dir,
      scope: environmentScope("replay", "staging"),
      capabilities: [board],
      provisioners,
      resolveWorkers: async () => [
        { name: "replay-board", dir: workerDir, capabilities: [board], config: { capabilities: [], app: board } },
      ],
      ...noBackend,
    });
    expect(report.resources.map((resource) => [resource.kind, resource.name])).toEqual([
      ["d1", "replay-global-shared-db"],
      ["queue", "replay-staging-work"],
    ]);
    expect([...stores.queue.keys()]).toEqual(["replay-staging-work"]);
    const tracked = parse(await readFile(join(workerDir, "wrangler.jsonc"), "utf8")) as unknown as {
      env: Record<string, { queues?: unknown }>;
    };
    expect(tracked.env.staging?.queues).toEqual({ producers: [{ binding: "JOBS", queue: "replay-staging-work" }] });
  });

  test("a stanza provisioning creates gets each var the Worker declares at that environment's value", async () => {
    await writeFile(
      join(workerDir, "wrangler.jsonc"),
      '{\n  "name": "replay-board",\n  "vars": { "ENVIRONMENT": "dev", "READY_AFTER_MINUTES": 1 }\n}\n',
    );
    const board = defineCapability({ name: "board", requiredBindings: [] });
    const vars = defineVars({
      READY_AFTER_MINUTES: {
        description: "Minutes.",
        schema: z.number().int(),
        default: 15,
        environments: { dev: 1, prod: 30 },
      },
    });
    const { provisioners } = fakeProvisioners();
    await provisionEnvironment({
      projectDir: dir,
      scope: environmentScope("replay", "prod"),
      capabilities: [board],
      provisioners,
      resolveWorkers: async () => [
        { name: "replay-board", dir: workerDir, capabilities: [board], config: { capabilities: [], app: board, vars } },
      ],
      ...noBackend,
    });
    const tracked = parse(await readFile(join(workerDir, "wrangler.jsonc"), "utf8")) as unknown as {
      env: Record<string, { vars?: Record<string, unknown> }>;
    };
    expect(tracked.env.prod?.vars).toEqual({ ENVIRONMENT: "prod", READY_AFTER_MINUTES: 30 });
  });

  test("a consuming queue gets its consumers entry in a stanza provisioning creates", async () => {
    await writeFile(join(workerDir, "wrangler.jsonc"), '{\n  "name": "replay-board"\n}\n');
    const board = defineCapability({
      name: "board",
      requiredBindings: [
        { type: "queue", name: "JOBS", consumer: { maxRetries: 3, deadLetter: "JOBS_DLQ" } },
        { type: "queue", name: "JOBS_DLQ" },
      ] satisfies BindingSpecInput[],
    });
    const { provisioners } = fakeProvisioners();
    await provisionEnvironment({
      projectDir: dir,
      scope: environmentScope("replay", "staging"),
      capabilities: [board],
      provisioners,
      resolveWorkers: async () => [
        { name: "replay-board", dir: workerDir, capabilities: [board], config: { capabilities: [], app: board } },
      ],
      ...noBackend,
    });
    const tracked = parse(await readFile(join(workerDir, "wrangler.jsonc"), "utf8")) as unknown as {
      env: Record<string, { queues?: { consumers?: unknown } }>;
    };
    expect(tracked.env.staging?.queues?.consumers).toEqual([
      { queue: "replay-staging-jobs", max_retries: 3, dead_letter_queue: "replay-staging-jobs-dlq" },
    ]);
  });

  /**
   * **The acceptance test: a Worker whose app declares a binding of each new kind deploys to a feature with every
   * one of them in its env.** The top level is what `pithy upgrade` writes from the app's declaration; the feature
   * config is what `pithy deploy --env feature` hands wrangler. An array-shaped kind that reached the feature as
   * `[]` would read `undefined` at runtime.
   */
  test("reaches a feature environment, each binding present in the config the feature deploys", async () => {
    const declared: BindingSpecInput[] = [
      { type: "hyperdrive", name: "HYPERDRIVE", target: "a76a99bc342644deb02c38d66082262a" },
      { type: "browser", name: "BROWSER" },
      { type: "images", name: "IMAGES" },
      { type: "analytics_engine_datasets", name: "EVENTS", target: "replay_events" },
      { type: "pipelines", name: "CLICKS", target: "clicks" },
      { type: "mtls_certificates", name: "CERT", target: "efwu2n6s-q69d-2kr9-184j-4913e8h391k6" },
      { type: "dispatch_namespaces", name: "DISPATCHER", target: "customers" },
      { type: "email", name: "MAILER" },
      { type: "queue", name: "JOBS" },
    ];
    const board = defineCapability({ name: "board", requiredBindings: declared });
    // The top level as `pithy upgrade` writes it — the same writer, so this is not a hand-written guess at it.
    const top: WranglerStanza & { name: string } = { name: "replay-board" };
    for (const spec of board.requiredBindings) {
      expect(
        appendBinding(top, spec, { project: "replay", worker: "board", env: "dev", capability: "board" }).outcome,
      ).toBe("written");
    }
    await writeFile(join(workerDir, "wrangler.jsonc"), stringify(top, null, 2));

    const identity = { project: "replay", issue: "662", slug: "bindings" };
    const feature = featureScope(identity);
    const { stores, provisioners } = fakeProvisioners();
    await provisionEnvironment({
      projectDir: dir,
      scope: feature,
      capabilities: [board],
      provisioners,
      resolveWorkers: async () => [
        { name: "replay-board", dir: workerDir, capabilities: [board], config: { capabilities: [], app: board } },
      ],
      ...noBackend,
    });

    const generated = (
      parse(await readFile(featureConfigPath(workerDir), "utf8")) as unknown as {
        env: Record<string, Record<string, unknown>>;
      }
    ).env.feature as Record<string, unknown>;
    const bound = (key: string): string[] => {
      const value = generated[key];
      const entries = Array.isArray(value)
        ? value
        : key === "queues"
          ? ((value as { producers?: unknown[] } | undefined)?.producers ?? [])
          : value === undefined
            ? []
            : [value];
      return (entries as Record<string, unknown>[]).map((entry) => String(entry.binding ?? entry.name));
    };
    for (const spec of board.requiredBindings) {
      expect(bound(WRANGLER_KEYS[spec.type]), `${spec.type} ${spec.name}`).toContain(spec.name);
    }
    // Carried whole, because the resource is the account's — the same id, dataset and namespace as dev's.
    expect(generated.hyperdrive).toEqual(top.hyperdrive);
    expect(generated.dispatch_namespaces).toEqual(top.dispatch_namespaces);
    // And the queue is the feature's own, created for it, never dev's.
    const queue = feature.resource("JOBS", "queue", {});
    expect(generated.queues).toEqual({ producers: [{ binding: "JOBS", queue }] });
    expect([...stores.queue.keys()]).toEqual([queue]);
  });
});

/**
 * **A project that administers itself gets a service binding to itself.**
 *
 * A Worker cannot fetch its own hostname: the subrequest loops back out through the edge into the Worker
 * it came from and hangs until Cloudflare answers 522, while the same route answers in under two seconds
 * from outside. The remedy is `env.SELF.fetch(request)`, dispatched inside the runtime — and the binding
 * has to exist in the deployment's configuration before any code can reach for it.
 *
 * A feature environment is where the kit's half bites. Its stanza is generated on every run, so an entry
 * added by hand is gone at the next `pithy provision --feature`; and its script name is composed from the
 * branch, so the binding's target is a string nobody types.
 */
describe("a self-administering project", () => {
  let dir: string;
  let workerDir: string;
  const noBackend = { seedData: false, migrate: async () => {}, seed: async () => {} };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-self-"));
    workerDir = join(dir, "apps", "board");
    await mkdir(workerDir, { recursive: true });
    await writeFile(join(workerDir, "wrangler.jsonc"), '{\n  "name": "replay-board"\n}\n');
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const workers = () => async () => [{ name: "replay-board", dir: workerDir, capabilities: [app] }];

  const provision = async (scope: Parameters<typeof provisionEnvironment>[0]["scope"], administersItself: boolean) =>
    provisionEnvironment({
      projectDir: dir,
      scope,
      capabilities: [app],
      provisioners: fakeProvisioners().provisioners,
      resolveWorkers: workers(),
      administersItself,
      ...noBackend,
    });

  /** The generated feature config, read back the way `wrangler deploy --env feature` reads it. */
  const featureStanza = async (): Promise<Stanza | undefined> => {
    const config = parse(await readFile(featureConfigPath(workerDir), "utf8")) as unknown as {
      env?: Record<string, Stanza | undefined>;
    };
    return config.env?.feature;
  };

  test("binds SELF to the script the stanza deploys as, in a declared environment", async () => {
    const report = await provision(environmentScope("replay", "staging"), true);

    const stanza = await readStanza(workerDir, "staging");
    expect(stanza?.services).toEqual([{ binding: "SELF", service: "replay-board-staging" }]);
    // The run's own answer for where this Worker lands, so the binding and the deploy cannot disagree.
    expect(stanza?.services?.[0]?.service).toBe(report.workers[0]?.name);
  });

  test("and in a feature environment, where the name is composed rather than typed", async () => {
    const report = await provision(featureScope({ project: "replay", issue: "616", slug: "self" }), true);

    const stanza = await featureStanza();
    expect(stanza?.name).toBe("replay-f616-self--board");
    expect(stanza?.services).toEqual([{ binding: "SELF", service: "replay-f616-self--board" }]);
    expect(stanza?.services?.[0]?.service).toBe(report.workers[0]?.name);
  });

  test("re-running writes one entry, never two", async () => {
    await provision(environmentScope("replay", "staging"), true);
    await provision(environmentScope("replay", "staging"), true);

    expect((await readStanza(workerDir, "staging"))?.services).toEqual([
      { binding: "SELF", service: "replay-board-staging" },
    ]);
  });

  /** An existing stanza is merged, never replaced: every id this run wrote is still in it. */
  test("merges into the stanza it finds, ids and all", async () => {
    await provision(environmentScope("replay", "staging"), true);

    const stanza = await readStanza(workerDir, "staging");
    expect(stanza?.d1_databases?.[0]?.binding).toBe("DB");
    expect(stanza?.kv_namespaces?.[0]?.binding).toBe("CACHE");
    expect(stanza?.r2_buckets?.[0]?.binding).toBe("ASSETS");
    expect(stanza?.services).toEqual([{ binding: "SELF", service: "replay-board-staging" }]);
  });

  test("a project that does not declare it gets no binding, and nothing else changes", async () => {
    await provision(environmentScope("replay", "staging"), false);

    const stanza = await readStanza(workerDir, "staging");
    expect(stanza?.services).toBeUndefined();
    expect(stanza?.d1_databases?.[0]?.binding).toBe("DB");
  });
});

/**
 * **A Durable Object's `script_name` is a deploy name, and resolving it as anything else binds the wrong
 * Worker.**
 *
 * Matching a directory is right for a `service` target — a capability writes that as `apps/<name>` — and wrong
 * for a script name twice over: an earlier Worker matching by *directory* would answer for a later one matching
 * by its real deploy name, and a foreign script whose name equals a local directory would be retargeted at this
 * project's copy.
 */
describe("a Durable Object script_name, resolved", () => {
  let dir: string;
  const identity = { project: "acme", issue: "650", slug: "probe" };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "pithy-do-resolve-"));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  /** One Worker on disk: its `apps/<app>` directory, its deploy name, and whatever else its config says. */
  async function worker(appDir: string, name: string, config: Record<string, unknown> = {}): Promise<string> {
    const path = join(dir, "apps", appDir);
    await mkdir(path, { recursive: true });
    await writeFile(path.concat("/wrangler.jsonc"), JSON.stringify({ name, main: "src/index.ts", ...config }));
    return path;
  }

  const featureStanza = async (workerDir: string) =>
    (
      parse(await readFile(featureConfigPath(workerDir), "utf8")) as unknown as {
        env: Record<string, { durable_objects?: { bindings?: { script_name?: string }[] } }>;
      }
    ).env.feature;

  const run = (workers: { name: string; dir: string }[]) =>
    provisionEnvironment({
      projectDir: dir,
      scope: featureScope(identity),
      capabilities: [],
      provisioners: fakeProvisioners().provisioners,
      seedData: false,
      administersItself: false,
      resolveWorkers: async () => workers.map((entry) => ({ ...entry, capabilities: [] })),
      migrate: async () => {},
      seed: async () => {},
    });

  test("reaches the Worker that deploys under that name, not one whose directory happens to match", async () => {
    // `apps/acme-realtime` deploys as `acme-decoy`; `apps/realtime` deploys as `acme-realtime`. The decoy is
    // first, which is the order `apps/` is read in.
    const decoy = await worker("acme-realtime", "acme-decoy");
    const realtime = await worker("realtime", "acme-realtime");
    const board = await worker("board", "acme-board", {
      durable_objects: { bindings: [{ name: "LOBBY", class_name: "Lobby", script_name: "acme-realtime" }] },
    });
    await run([
      { name: "acme-decoy", dir: decoy },
      { name: "acme-realtime", dir: realtime },
      { name: "acme-board", dir: board },
    ]);
    expect((await featureStanza(board))?.durable_objects?.bindings?.[0]?.script_name).toBe("acme-f650-probe--realtime");
  });

  test("a foreign script whose name is one of this project's directories is stripped, not adopted", async () => {
    // Another team deploys a Worker called `realtime`. This project has `apps/realtime`, deploying as
    // `acme-realtime` — a different script entirely.
    const realtime = await worker("realtime", "acme-realtime");
    const board = await worker("board", "acme-board", {
      durable_objects: { bindings: [{ name: "LOBBY", class_name: "Lobby", script_name: "realtime" }] },
    });
    const report = await run([
      { name: "acme-realtime", dir: realtime },
      { name: "acme-board", dir: board },
    ]);
    expect((await featureStanza(board))?.durable_objects?.bindings).toEqual([]);
    expect(report.bindingsDropped).toEqual([{ worker: "acme-board", bindings: ["durable object LOBBY: realtime"] }]);
  });

  test("two workers deploying under one name is refused, never resolved to either", async () => {
    const one = await worker("one", "acme-same");
    const two = await worker("two", "acme-same");
    const board = await worker("board", "acme-board", {
      durable_objects: { bindings: [{ name: "LOBBY", class_name: "Lobby", script_name: "acme-same" }] },
    });
    await expect(
      run([
        { name: "acme-same", dir: one },
        { name: "acme-same", dir: two },
        { name: "acme-board", dir: board },
      ]),
    ).rejects.toThrow(/deploy as "acme-same"/);
  });

  /**
   * **An app's service binding to another app or a kit Worker, in a feature.** The top level carries dev's
   * entry — `pithy worker sync` wrote it — and the feature has to name its own deployment of each target: the
   * sibling's feature copy, and the kit host the feature deploys. Neither is dropped as a stranger's script.
   */
  test("a feature binds its own deployment of an apps/ target and of a kit Worker", async () => {
    const appB = await worker("app-b", "acme-app-b");
    const appA = await worker("app-a", "acme-app-a", {
      services: [
        { binding: "APP_B", service: "acme-app-b" },
        { binding: "EMAIL", service: "acme-dev-email" },
      ],
    });
    const app = defineCapability({
      name: "appa",
      requiredBindings: [
        { type: "service", name: "APP_B", service: "app-b" },
        { type: "service", name: "EMAIL", service: "email" },
      ] satisfies BindingSpecInput[],
    });
    const report = await provisionEnvironment({
      projectDir: dir,
      scope: featureScope(identity),
      capabilities: [app],
      provisioners: fakeProvisioners().provisioners,
      seedData: false,
      administersItself: false,
      resolveWorkers: async () => [
        { name: "acme-app-a", dir: appA, capabilities: [app] },
        { name: "acme-app-b", dir: appB, capabilities: [] },
      ],
      migrate: async () => {},
      seed: async () => {},
    });
    const stanza = (
      parse(await readFile(featureConfigPath(appA), "utf8")) as unknown as {
        env: Record<string, { services?: { binding: string; service: string }[] }>;
      }
    ).env.feature;
    expect(stanza?.services).toEqual([
      { binding: "APP_B", service: "acme-f650-probe--app-b" },
      { binding: "EMAIL", service: "acme-f650-probe--email" },
    ]);
    expect(report.bindingsDropped).toBeUndefined();
  });

  test("a declared environment binds a kit Worker at its host's script there", async () => {
    const appA = await worker("app-a", "acme-app-a");
    const app = defineCapability({
      name: "appa",
      requiredBindings: [{ type: "service", name: "EMAIL", service: "email" }] satisfies BindingSpecInput[],
    });
    const report = await provisionEnvironment({
      projectDir: dir,
      scope: environmentScope("acme", "staging"),
      capabilities: [app],
      provisioners: fakeProvisioners().provisioners,
      seedData: false,
      administersItself: false,
      resolveWorkers: async () => [{ name: "acme-app-a", dir: appA, capabilities: [app] }],
      migrate: async () => {},
      seed: async () => {},
    });
    expect(report.services).toEqual([{ binding: "EMAIL", service: "acme-staging-email" }]);
  });

  test("a service target that is an app Worker holding a host's name is that Worker, never the host", async () => {
    const appA = await worker("app-a", "acme-app-a");
    const scores = await worker("leaderboard", "acme-leaderboard");
    const app = defineCapability({
      name: "appa",
      requiredBindings: [{ type: "service", name: "SCORES", service: "leaderboard" }] satisfies BindingSpecInput[],
    });
    const report = await provisionEnvironment({
      projectDir: dir,
      scope: environmentScope("acme", "staging"),
      capabilities: [app],
      provisioners: fakeProvisioners().provisioners,
      seedData: false,
      administersItself: false,
      resolveWorkers: async () => [
        { name: "acme-app-a", dir: appA, capabilities: [app] },
        { name: "acme-leaderboard", dir: scores, capabilities: [] },
      ],
      migrate: async () => {},
      seed: async () => {},
    });
    expect(report.services).toEqual([{ binding: "SCORES", service: "acme-leaderboard-staging" }]);
  });

  test("a service target is still resolved by its apps/<name> directory, which is what a capability writes", async () => {
    const realtime = await worker("realtime", "acme-realtime");
    const board = await worker("board", "acme-board");
    const report = await provisionEnvironment({
      projectDir: dir,
      scope: featureScope(identity),
      capabilities: [
        defineCapability({
          name: "wiring",
          requiredBindings: [{ type: "service", name: "REALTIME", service: "realtime" }] satisfies BindingSpecInput[],
        }),
      ],
      provisioners: fakeProvisioners().provisioners,
      seedData: false,
      administersItself: false,
      resolveWorkers: async () => [
        { name: "acme-realtime", dir: realtime, capabilities: [] },
        { name: "acme-board", dir: board, capabilities: [] },
      ],
      migrate: async () => {},
      seed: async () => {},
    });
    expect(report.services).toEqual([{ binding: "REALTIME", service: "acme-f650-probe--realtime" }]);
  });
});
