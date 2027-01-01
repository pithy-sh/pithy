// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT

import { join, posix, relative, resolve } from "node:path";
import { packageOf } from "@pithy-sh/core/src/naming/packageName";
import { blankComments } from "@pithy-sh/core/src/text/comments";
import { describe, expect, test } from "vitest";
import { readSource, sourcePaths } from "./sourceFiles";

/**
 * **Every `@pithy-sh/*` module this CLI reaches at runtime is re-based onto the project, exempted by name,
 * or recorded as residue that cannot be re-based.**
 *
 * A bare specifier in ESM resolves relative to the **importing module**. A globally installed `pithy` that
 * reaches a capability with one asks its own `node_modules` about a package the *project* installed: it
 * refuses a composed, working capability as "not installed", or it silently runs its own version of a
 * package the project pins to another. The property is only true as a set, so it is checked as a set.
 *
 * ## Three shapes
 *
 * 1. **Dynamic, literal.** Re-basable, and re-based — {@link kitImport} / {@link kitSource}. `CLI_OWNED`
 *    is the written-down exception, checked in both directions.
 * 2. **`import.meta.resolve`, any argument.** Refused outright. Its base is always the calling module, so
 *    there is no correct use of it in this package; `kitResolve` exists because Node 22 gives it no second
 *    parameter to point elsewhere.
 * 3. **Static.** *Not* re-basable — a static specifier is resolved before any code runs, so no function can
 *    intervene. This is the residue, recorded file by file so it cannot grow unnoticed.
 *
 * ## What the residue costs, stated once
 *
 * A static import of `@pithy-sh/secrets/src/keyspace` binds the **CLI's** idea of a secret's name to a
 * value the adopter's Worker reads through **its own** copy. That name is the join key: the same name
 * resolves the same value, and two versions of it resolve two. The same is true of
 * `@pithy-sh/turnstile`'s `TURNSTILE_SECRET_NAME`, of the `@pithy-sh/secrets` migration
 * `secretsProvisioner.ts` runs against the adopter's D1, and of the envelope format `addBootstrap.ts`
 * encrypts with. Closing it means giving each of these commands a project-based loader.
 */

/** `packages/cli/src/ci` → the CLI's own source. */
const CLI_SRC = resolve(import.meta.dirname, "..");

/**
 * The dynamic sites that deliberately resolve from the CLI, each with the sentence somebody would have to
 * disagree with to move it.
 *
 * **Checked in both directions.** A site that leaves must be deleted from here, or the gate fails on a
 * stale entry: an exemption list whose reasons have stopped being true is worse than no list.
 *
 * Every entry is `@pithy-sh/cloudflare`, and that is the whole shape of the exception. It is **not a
 * capability**: it ships no manifest, no catalog entry, and there is no `pithy add cloudflare`. It is a
 * hard `dependencies` entry of the CLI, and **no
 * project installs it because it asked for it** — so re-basing these onto the project root would fail on
 * every correctly configured project rather than fix any broken one. `commands/init.ts` carries the
 * sharpest form of it: `pithy init` runs *before* a project exists, against a directory being created,
 * with no `node_modules` to resolve anything from.
 *
 * A project composing `secrets`, `storage` or `media` does hold a copy, as their required peer. That copy
 * serves the capability's own bundle. These sites mint and read tokens with the CLI's credentials, which
 * is work the CLI does as itself, and a project composing none of the three has nothing to resolve from.
 */
const CLI_OWNED: Record<string, string> = {
  "cloudflare/clients.ts": "The CF REST client is a CLI dependency, not a capability. No project installs it.",
  "commands/cloudflare.ts":
    "`pithy cloudflare connect` signs in before a project need exist, and the session it writes is account-scoped, not the project's.",
  "commands/init.ts": "`pithy init` runs before the project exists — there is no project to resolve from.",
  "seed/drivers.ts": "The CF REST client again. `persistRoot` is the project root and still must not be used.",
  "capabilities/secretsProvisioner.ts": "Token policy for a token the CLI mints, from the CLI's own client.",
  "capabilities/storeEntryCensus.ts":
    "Token profile policy, from the CLI's own client, and reached by import() only to keep the ~300 ms SDK off every pithy secrets command's import graph.",
  "lakehouse/feature.ts":
    "Token profile policy, from the CLI's own client: whether the project's tokens may list R2 buckets. Reached by import() to keep the SDK off `pithy feature`'s import graph.",
};

/**
 * The two packages the CLI's **own runtime** is built from, so a static import of either is not residue.
 *
 * Neither is a thing the CLI resolves *on an adopter's behalf*. `@pithy-sh/cloudflare` is not a capability
 * at all — no manifest, no catalog entry, no `pithy add cloudflare` — and no project asks for it (a project
 * composing `secrets`, `storage` or `media` carries a copy as their peer, which is theirs and
 * not the CLI's to read). `core` is the CLI's own error family, naming rules and manifest types: the
 * CLI is a Node program that happens to share a library with the Workers it scaffolds, and re-basing that
 * library onto the adopter's project would mean the CLI's own `PithyError` came from somewhere else.
 *
 * A version skew here is a skew between the CLI and *itself*, which npm resolves at install time.
 */
const CLI_RUNTIME: Record<string, string> = {
  "@pithy-sh/core": "The CLI's own error family, naming and manifest types. Not resolved for the adopter.",
  "@pithy-sh/cloudflare": "The CF REST client. Not a capability; no adopter project installs it.",
};

/**
 * The kit packages the CLI reaches **statically**, each with what a version skew in it actually costs.
 *
 * A package appearing here is the loud event: it means another `@pithy-sh/*` has joined the set
 * the CLI reads its own copy of, on behalf of a project that has its own. Adding one is a decision, not a
 * refactor.
 */
const RESIDUE_PACKAGES: Record<string, string> = {
  "@pithy-sh/secrets":
    "Secret names, the D1 envelope format, and the migration `pithy secrets provision` runs against the adopter's database. The name is the join key: the CLI writes what its copy calls a secret, the Worker reads what its own copy calls it.",
  "@pithy-sh/email":
    "The suppressions migration and the template engine. The CLI writes rows and renders samples the adopter's Worker then reads with its own copy.",
  "@pithy-sh/turnstile":
    "`TURNSTILE_SECRET_NAME` is the D1 row key the adopter's Worker reads through its own copy while `pithy turnstile provision` writes it through the CLI's — the join-key exposure in its plainest form. `isTurnstileCapability` is structural (`name === \"turnstile\"` plus a config field), so there is no cross-realm identity bug beside it. The sitekey writer and doctor's `Turnstile:` block read which environments have a sitekey slot off the CLI's `TurnstileSitekeys`, while the build projects through the adopter's: a slot added in a newer kit is reported as unreachable until the CLI is upgraded too. The writer's read-back goes through the adopter's config, so what it proves is the adopter's copy.",
  "@pithy-sh/ui-core":
    "`UI_CORE_VERSION`, the range a scaffolded front end declares for the runtime its screens import. Read from the CLI's copy because the CLI writes the range; the adopter's install resolves the package itself.",
  "@pithy-sh/ui-react-native":
    "`TEMPLATE_DIR`, the screen manifests and the `pithy-config.generated.ts` format. The screens are copied, as `@pithy-sh/ui-react`'s are, and the generated config is a file the CLI writes and reads back, so the CLI's copy is the one that owns its shape. An app scaffolded by an older CLI keeps the shape it was written in until `pithy ui sync --app` rewrites it.",
  "@pithy-sh/ui-react":
    "`TEMPLATE_DIR` and the screen manifests. The screens are **copied** into the adopter's repo rather than composed (CLAUDE.md §I18n), so the CLI's copy is the correct source and this one is residue by shape only.",
};

/**
 * Every CLI file that statically imports a residue package, and which packages it takes.
 *
 * **Per file and per package, not per specifier.** The question a reader has is *whose copy of what does
 * the CLI read, and where* — the module inside the package is that command's business, and a table of
 * specifiers would churn on every refactor while pinning nothing extra. Checked in both directions:
 * a new file, or a new package in an existing file, fails; so does an entry whose file has stopped
 * reaching.
 */
const STATIC_RESIDUE: Record<string, readonly string[]> = {
  "capabilities/addBootstrap.ts": ["@pithy-sh/secrets"],
  "capabilities/emailProvisioner.ts": ["@pithy-sh/email"],
  "capabilities/mediaProvisioner.ts": ["@pithy-sh/secrets"],
  "capabilities/mintSecrets.ts": ["@pithy-sh/secrets"],
  "capabilities/retireFieldKey.ts": ["@pithy-sh/secrets"],
  "capabilities/rotateSecrets.ts": ["@pithy-sh/secrets"],
  "capabilities/secretValue.ts": ["@pithy-sh/secrets"],
  "capabilities/secrets.ts": ["@pithy-sh/secrets"],
  "capabilities/secretsDispatcher.ts": ["@pithy-sh/secrets"],
  "capabilities/secretsProvisioner.ts": ["@pithy-sh/secrets"],
  "capabilities/storageProvisioner.ts": ["@pithy-sh/secrets"],
  "capabilities/storeEntryCensus.ts": ["@pithy-sh/secrets"],
  "capabilities/storeSecretWrites.ts": ["@pithy-sh/secrets"],
  "capabilities/turnstileProvisioner.ts": ["@pithy-sh/secrets", "@pithy-sh/turnstile"],
  "capabilities/turnstileSitekeys.ts": ["@pithy-sh/turnstile"],
  "commands/email.ts": ["@pithy-sh/email", "@pithy-sh/secrets"],
  "commands/media.ts": ["@pithy-sh/secrets"],
  "commands/payments.ts": ["@pithy-sh/secrets"],
  "commands/provision.ts": ["@pithy-sh/secrets"],
  "commands/secrets.ts": ["@pithy-sh/secrets"],
  "commands/storage.ts": ["@pithy-sh/secrets"],
  "commands/testers.ts": ["@pithy-sh/email", "@pithy-sh/secrets"],
  "commands/turnstile.ts": ["@pithy-sh/turnstile"],
  "devSecrets/edit.ts": ["@pithy-sh/secrets"],
  "devSecrets/file.ts": ["@pithy-sh/secrets"],
  "devSecrets/generate.ts": ["@pithy-sh/secrets"],
  "devSecrets/masterKey.ts": ["@pithy-sh/secrets"],
  "devSecrets/seed.ts": ["@pithy-sh/secrets"],
  "devSecrets/store.ts": ["@pithy-sh/secrets"],
  "doctor/devSecrets.ts": ["@pithy-sh/secrets"],
  "doctor/guestSignIn.ts": ["@pithy-sh/turnstile"],
  "doctor/secretBindings.ts": ["@pithy-sh/secrets"],
  "doctor/secretRotations.ts": ["@pithy-sh/secrets"],
  "doctor/turnstileSitekeys.ts": ["@pithy-sh/turnstile"],
  "feature/destroy.ts": ["@pithy-sh/secrets"],
  "feature/provision.ts": ["@pithy-sh/secrets"],
  "feature/slugBudget.ts": ["@pithy-sh/secrets"],
  "migrations/run.ts": ["@pithy-sh/secrets"],
  "project/deployKit.ts": ["@pithy-sh/secrets"],
  "project/environment.ts": ["@pithy-sh/secrets"],
  "project/environmentReadiness.ts": ["@pithy-sh/secrets"],
  "project/teardown.ts": ["@pithy-sh/secrets"],
  "provision/secretBindings.ts": ["@pithy-sh/secrets"],
  "secretTables/generate.ts": ["@pithy-sh/secrets"],
  "secretTables/report.ts": ["@pithy-sh/secrets"],
  "seed/prepare.ts": ["@pithy-sh/secrets"],
  "seed/run.ts": ["@pithy-sh/secrets"],
  "setup/mint.ts": ["@pithy-sh/secrets"],
  "tokens/superseded.ts": ["@pithy-sh/secrets"],
  "ui/nativeConfig.ts": ["@pithy-sh/ui-react-native"],
  "ui/nativeFlow.ts": ["@pithy-sh/ui-react-native"],
  "ui/react.ts": ["@pithy-sh/ui-core", "@pithy-sh/ui-react"],
  "ui/reactNative.ts": ["@pithy-sh/ui-core", "@pithy-sh/ui-react-native"],
};

/**
 * Modules that build **the kit's own** committed artifacts from the kit's own packages, and the sentence that
 * says so. Not residue: residue is the CLI reading its copy *on an adopter's behalf*, and these read on no
 * one's — a document about this release is built from this release's copies, the workspace's, and from no
 * project's. That is only true while no command reaches them, so it is checked below rather than believed:
 * each is imported by nothing but the entry script in {@link KIT_BUILD_ENTRIES}, and that by nothing at all.
 */
const KIT_BUILD: Record<string, string> = {
  "openapi/kitDocument.ts":
    "Composes every cataloged capability into one backend to write docs/openapi.generated.json, the kit's own OpenAPI document.",
};

/** The scripts that run a {@link KIT_BUILD} module: `bun <path>` from the repository root, never a command. */
const KIT_BUILD_ENTRIES: readonly string[] = ["openapi/writeKitDocument.ts"];

/** The CLI sources that import `target` through a relative specifier, keyed as {@link cliSources} keys them. */
function importersOf(target: string, sources: Map<string, string>): string[] {
  const found: string[] = [];
  for (const [path, text] of sources) {
    const code = blankComments(text);
    for (const match of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^import\s*)"(\.{1,2}\/[^"]+)"/gm)) {
      const resolved = posix.join(posix.dirname(path), match[1] ?? "");
      if (resolved === target.replace(/\.ts$/, "") || resolved === target) found.push(path);
    }
  }
  return [...new Set(found)].sort();
}

/**
 * A dynamic reach for a kit module: `import("@pithy-sh/…")`.
 *
 * **Both type spellings are erased first, and there are two.** `typeof import("…")` is the one everybody
 * writes down; `type X = import("…").Named` is the other, and it is all over the loaders — a bare
 * `import()` in a type position, indistinguishable from a runtime one by a lookbehind for `typeof`. A
 * property access with no call after it is the tell, so that is what the second erase keys on, and the
 * negative lookahead is what keeps a real `import("…").then(` from being erased with them — spelled
 * `(?![\w$]|\s*\()` rather than `(?!\s*\()`, because the shorter form backtracks the identifier one
 * character and matches anyway.
 */
function kitReaches(source: string): string[] {
  const text = blankComments(source)
    .replaceAll(/typeof\s+import\(\s*"[^"]*"\s*\)/g, "")
    .replaceAll(/import\(\s*"[^"]*"\s*\)\s*\.\s*[A-Za-z_$][\w$]*(?![\w$]|\s*\()/g, "");
  const found: string[] = [];
  for (const match of text.matchAll(/\bimport\(\s*"(@pithy-sh\/[^"]+)"/g)) {
    if (match[1]) found.push(match[1]);
  }
  return found;
}

/**
 * The kit **packages** a file imports statically, at least one runtime binding from each.
 *
 * Anchored at column 0 with a clause that may hold no backtick, quote or semicolon: a real import clause
 * never does, and without that the lazy span reaches out of one statement and into the next string
 * literal. `capabilities/configSeams.ts` and `project/workerScaffold.ts` are why — both hold the *source
 * the CLI scaffolds into the adopter's repo*, imports and all, in a template literal. Those are the
 * adopter's imports resolved in the adopter's Worker, and reading them here would be the gate reporting a
 * project's own code as the CLI's reach.
 *
 * `import type …` and a named clause whose every specifier carries `type` are both erased at build time
 * and reach nothing at runtime. A side-effect `import "@pithy-sh/…"` has no clause at all and counts.
 */
function staticPackages(source: string): string[] {
  const text = blankComments(source);
  const found = new Set<string>();
  for (const match of text.matchAll(/^(?:import|export)\b([^`;"]*?)\bfrom\s*"(@pithy-sh\/[^"]+)"/gm)) {
    const clause = match[1] ?? "";
    if (/^\s*type\s/.test(clause)) continue;
    const open = clause.indexOf("{");
    if (open >= 0) {
      const named = clause.slice(open + 1, clause.lastIndexOf("}"));
      const specifiers = named
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
      const bare = clause.slice(0, open).replaceAll(/[,\s]/g, "");
      if (bare === "" && specifiers.length > 0 && specifiers.every((part) => /^type\s/.test(part))) continue;
    }
    if (match[2]) found.add(packageOf(match[2]));
  }
  for (const match of text.matchAll(/^import\s*"(@pithy-sh\/[^"]+)"/gm)) {
    if (match[1]) found.add(packageOf(match[1]));
  }
  return [...found].sort();
}

/** Every `import.meta.resolve(` in a file, whatever it is given. */
function metaResolves(source: string): number {
  return [...blankComments(source).matchAll(/\bimport\.meta\.resolve\s*\(/g)].length;
}

/** Every CLI source file, keyed by its path under `src/`. */
function cliSources(): Map<string, string> {
  const found = new Map<string, string>();
  for (const path of sourcePaths(CLI_SRC)) {
    const text = readSource(path);
    if (text !== null) found.set(relative(CLI_SRC, path).replaceAll("\\", "/"), text);
  }
  return found;
}

/** Every CLI source file that reaches a kit module dynamically, keyed by its path under `src/`. */
function reachingFiles(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [path, text] of cliSources()) {
    const reaches = kitReaches(text);
    if (reaches.length > 0) found.set(path, reaches);
  }
  return found;
}

/** Every CLI source file that statically imports a residue package, keyed by its path under `src/`. */
function residueFiles(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  for (const [path, text] of cliSources()) {
    if (path in KIT_BUILD) continue;
    const packages = staticPackages(text).filter((pkg) => !(pkg in CLI_RUNTIME));
    if (packages.length > 0) found.set(path, packages);
  }
  return found;
}

describe("kit modules resolve from the project", () => {
  test("no file reaches a kit module with a bare specifier unless it is written down", () => {
    const unrecorded = [...reachingFiles().keys()].filter((path) => !(path in CLI_OWNED));
    expect(
      unrecorded,
      "Resolve it from the project: `kitImport(projectDir, spec)` / `kitSource(projectDir, spec)` " +
        "(see project/kitResolve.ts). If this site genuinely wants the CLI's own copy, add it to " +
        "CLI_OWNED in this file with the reason.",
    ).toEqual([]);
  });

  test("an exemption that no longer exists is deleted, not left standing", () => {
    const reaching = reachingFiles();
    const stale = Object.keys(CLI_OWNED).filter((path) => !reaching.has(path));
    expect(stale, "This file no longer reaches a kit module. Delete its entry from CLI_OWNED.").toEqual([]);
  });

  test("every exemption is @pithy-sh/cloudflare, which is not a capability", () => {
    const reaching = reachingFiles();
    for (const path of Object.keys(CLI_OWNED)) {
      for (const specifier of reaching.get(path) ?? []) {
        expect(specifier, `${path} exempts a capability, not just the CF client`).toMatch(/^@pithy-sh\/cloudflare\//);
      }
    }
  });

  // `import.meta.resolve`'s base is the calling module, always, and Node 22 gives it no second parameter
  // to point anywhere else — which is the whole reason `kitResolve` is built on `createRequire`. So there
  // is no correct use of it here, and the ban is on the call rather than on a literal inside it, because a
  // call handed a variable is the same defect.
  test("nothing resolves through import.meta.resolve, whatever it is handed", () => {
    const offenders = [...cliSources()].filter(([, text]) => metaResolves(text) > 0).map(([path]) => path);
    expect(
      offenders,
      "`import.meta.resolve` resolves from this file, not from the project. Use kitResolve(projectDir, …).",
    ).toEqual([]);
  });

  // The resolver itself, reached from where the loaders are. A cycle here would not be a slow build —
  // `capabilities/*` and `audit/*` and `doctor/*` all import it, and it must stay importable from each.
  //
  // So nothing from the CLI, ever. Two of core's modules are named, and only those two: the kit's one
  // `packageOf` and its one unresolved-import probe. A copy kept here to satisfy this gate would
  // drift, and core cannot import the CLI, so neither can close a cycle.
  test("the resolver imports node builtins, core's two pure helpers, and nothing else", () => {
    const allowed = new Set(["@pithy-sh/core/src/naming/packageName", "@pithy-sh/core/src/error/unresolved"]);
    const text = readSource(join(CLI_SRC, "project", "kitResolve.ts")) ?? "";
    const imports = [...blankComments(text).matchAll(/^import\s[^"]*"([^"]+)"/gm)].map((m) => m[1] ?? "");
    expect(imports.length).toBeGreaterThan(0);
    for (const specifier of imports) {
      expect(specifier.startsWith("node:") || allowed.has(specifier), specifier).toBe(true);
    }
  });
});

describe("the static residue, which no resolver can re-base", () => {
  test("every file that statically imports a kit package is recorded, with the packages it takes", () => {
    const found = [...residueFiles()].map(([path, packages]) => `${path}: ${packages.join(", ")}`).sort();
    const recorded = Object.entries(STATIC_RESIDUE)
      .map(([path, packages]) => `${path}: ${[...packages].sort().join(", ")}`)
      .sort();
    expect(
      found,
      "A static import cannot be resolved from the project — it is bound before any code runs. If this " +
        "file must read the adopter's copy, give it a project-based loader; otherwise record it in " +
        "STATIC_RESIDUE with the packages it takes.",
    ).toEqual(recorded);
  });

  test("no residue package arrives without its cost written down", () => {
    const taken = new Set([...residueFiles().values()].flat());
    expect([...taken].sort()).toEqual(Object.keys(RESIDUE_PACKAGES).sort());
  });

  // The two lists answer different questions and must not overlap: `CLI_RUNTIME` is *not the adopter's*,
  // `RESIDUE_PACKAGES` is *the adopter's and read from the wrong copy anyway*. A package in both would be
  // an exemption granted twice, on two incompatible grounds.
  test("a package is the CLI's own runtime or it is residue, never both", () => {
    const both = Object.keys(RESIDUE_PACKAGES).filter((pkg) => pkg in CLI_RUNTIME);
    expect(both).toEqual([]);
  });

  test("a kit-build module still reads kit packages, and no command reaches it", () => {
    const sources = cliSources();
    for (const path of Object.keys(KIT_BUILD)) {
      const text = sources.get(path);
      expect(text, `${path} is in KIT_BUILD and not in the tree. Delete its entry.`).toBeDefined();
      expect(
        staticPackages(text ?? "").filter((pkg) => !(pkg in CLI_RUNTIME)),
        `${path} no longer imports a kit package. Delete its KIT_BUILD entry.`,
      ).not.toEqual([]);
      expect(KIT_BUILD[path], path).toMatch(/^[A-Z].*\.$/);
      const importers = importersOf(path, sources);
      expect(
        importers.filter((importer) => !KIT_BUILD_ENTRIES.includes(importer)),
        `${path} builds the kit's own artifacts from the workspace's copies. A command importing it would read the CLI's copies on an adopter's behalf, which is residue: give that command a project-based loader instead.`,
      ).toEqual([]);
      // And something runs it, so the importer check above is not passing over a module nothing reaches.
      expect(importers.length, `${path} is run by no entry script in KIT_BUILD_ENTRIES.`).toBeGreaterThan(0);
    }
    for (const entry of KIT_BUILD_ENTRIES) {
      expect(sources.has(entry), `${entry} is in KIT_BUILD_ENTRIES and not in the tree.`).toBe(true);
      expect(importersOf(entry, sources), `${entry} is a script, run with bun; nothing imports it.`).toEqual([]);
    }
  });

  // Named because it has no project-based loader at all: only the static half of this gate can see it.
  test("turnstile is a catalog capability an adopter installs, and it is accounted for", () => {
    expect(RESIDUE_PACKAGES["@pithy-sh/turnstile"]).toBeDefined();
    expect(STATIC_RESIDUE["commands/turnstile.ts"]).toContain("@pithy-sh/turnstile");
    expect(STATIC_RESIDUE["capabilities/turnstileProvisioner.ts"]).toContain("@pithy-sh/turnstile");
  });
});

describe("the extractor itself", () => {
  test("reads a runtime import and skips a type position", () => {
    expect(kitReaches('await import("@pithy-sh/payments/src/capability");')).toEqual([
      "@pithy-sh/payments/src/capability",
    ]);
    expect(kitReaches('type M = typeof import("@pithy-sh/payments/src/capability");')).toEqual([]);
    expect(kitReaches('type C = import("@pithy-sh/payments/src/config/config").PaymentsConfig;')).toEqual([]);
    // The one property access that *is* a runtime reach, so the erase above cannot be a blanket one.
    expect(kitReaches('import("@pithy-sh/vector/src/capability").then(use);')).toEqual([
      "@pithy-sh/vector/src/capability",
    ]);
  });

  test("a specifier inside a comment is prose, not a reach", () => {
    expect(kitReaches('// was: await import("@pithy-sh/payments/src/capability")\n')).toEqual([]);
  });

  test("the project-based call shape is not a bare reach", () => {
    expect(kitReaches('kitImport<M>(projectDir, "@pithy-sh/payments/src/capability");')).toEqual([]);
  });

  test("import.meta.resolve counts whether or not its argument is a literal", () => {
    expect(metaResolves('const p = import.meta.resolve("@pithy-sh/email/src/workflows/worker");')).toBe(1);
    expect(metaResolves("const p = import.meta.resolve(specifier);")).toBe(1);
    expect(metaResolves("// import.meta.resolve(specifier)\n")).toBe(0);
  });

  test("a static value import counts and a type-only one does not", () => {
    expect(staticPackages('import { TURNSTILE_SECRET_NAME } from "@pithy-sh/turnstile/src/secret/registry";')).toEqual([
      "@pithy-sh/turnstile",
    ]);
    expect(staticPackages('import type { SecretRegistryEntry } from "@pithy-sh/secrets/src/registry";')).toEqual([]);
    expect(staticPackages('import { type A, type B } from "@pithy-sh/secrets/src/registry";')).toEqual([]);
    expect(staticPackages('import { type A, run } from "@pithy-sh/secrets/src/registry";')).toEqual([
      "@pithy-sh/secrets",
    ]);
    expect(staticPackages('import "@pithy-sh/secrets/src/side-effect";')).toEqual(["@pithy-sh/secrets"]);
    expect(staticPackages('import {\n  a,\n  type b,\n} from "@pithy-sh/email/src/x";')).toEqual(["@pithy-sh/email"]);
  });

  // The scaffolded-source case, which is the adopter's import and not ours.
  test("an import inside a template literal is the adopter's code, not a reach", () => {
    const source = 'const seam = `import { unimplementedSubject } from "@pithy-sh/payments/src/index";\n`;\n';
    expect(staticPackages(source)).toEqual([]);
  });
});
