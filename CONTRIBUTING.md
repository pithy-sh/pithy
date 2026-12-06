# Contributing to Pithy

How we work. GitHub is the source of truth — issues hold the specs, and the **Pithy** Projects board tracks where each idea sits. Two skills drive it: `/refine` shapes ideas into `Ready` issues; `/land` builds and ships them.

## Capturing and refining work

Use `/refine`. It interviews you one question at a time, writes a structured GitHub issue, and moves it across the board.

| Command | Does |
|---------|------|
| `/refine` | Browse the board. Pick an idea to refine, or capture a new one. |
| `/refine #N` | Refine issue `N`. Re-run anytime to continue. |

The skill owns the mechanics — issue template, board ops, the lot. It is shared across the Pithy repos and lives in the workspace checkout alongside them, not in this repository; the facts specific to this repo are in `.claude/project.md`.

## Building work

Use `/land`. It takes a `Ready` issue and carries it to a merged PR — TDD implementation, the real gates (`typecheck` / `biome` / `vitest`), `/code-review` and `/security-review`, a PR that closes the issue, and a Changesets release note. It stops at two gates for your approval.

| Command | Does |
|---------|------|
| `/land #N` | Build issue `N`. |
| `/land` | Build the lowest-numbered `Ready` issue whose dependencies are `Done`. |

Mechanics live in the shared `land` skill, in the workspace checkout alongside this repository. What it does *here* — the changeset, the `Security:` line, the worktree commands, the gates — is in `.claude/project.md`.

## Issues from outside the team

File one on a form: **Bug report** or **Feature request**. Blank issues are off, because the form asks what a maintainer needs to reproduce a bug: the version, the OS and shell, the command and its output. CI covers Linux closely and Windows only in part, so the platform decides who can reproduce it.

**A vulnerability is never an issue.** Report it privately, as `SECURITY.md` says.

Each form sets the issue type, `Bug` or `Feature`, and applies `needs-triage`; every new issue lands on the board at `Inbox`. **What kind of issue it is goes in the type, never a label.** The org defines `Bug`, `Feature`, `Task` and `Epic`, and an issue has exactly one, so `bug`, `enhancement` and `documentation` are no longer applied. Labels are for what can overlap: `needs-triage`, `good first issue`, `help wanted`. The label means the issue arrived on a form and nobody has evaluated it yet; the team files through `/refine`, which skips the forms. `/refine` removes it at `Ready`. Nothing removes it on close, so the triage list is `is:open label:needs-triage`. `packages/cli/src/ci/contributorIntake.test.ts` holds the forms, their types, the blank-issue setting and the disclosure link to that. It cannot hold an issue filed through the API, which skips the forms and arrives unlabeled.

One road through the API is labeled anyway. The `pithy` Claude Code plugin's `/report-kit-gap` files from the customer's own account with `gh issue create`, and ends every body with `Filed with the pithy plugin for Claude Code.` `.github/workflows/plugin-intake.yml` sees that line and applies `from: pithy-plugin` and `needs-triage`. The line grants no trust, since anybody can type it; all it buys is two labels that ask a maintainer to look. Both labels must exist in the repository, or the job fails.

## Pull requests from outside the team

Welcome. A pull request merges into `main` when three things hold. GitHub enforces the first and the last; the second is ours:

- **The `CI` check is green**, on a branch that is up to date with `main`. You don't need to keep it up to date. When we merge, we bring your branch up to date with `main` ourselves, and CI runs again. That needs **Allow edits by maintainers** left on, which GitHub sets by default. A fork owned by an organization can't allow it, so there we ask you to merge `main` yourself. Otherwise we ask you to act only when `main` conflicts with your change, and we name the files.
- **A maintainer has read the change.** We read every pull request from outside the team before it runs or merges, and review the diff that merges.
- **Every review conversation is resolved.**

**Your first pull request's CI run waits for a maintainer to approve it.** That is this repository's Actions setting for first-time contributors, not a judgment on the change: the run executes your code, so a maintainer reads the diff first. After that it runs on every push.

**A change under `.github/` is read line by line.** A pull request's CI runs the workflows on its own branch, so a green `CI` proves only what those workflows checked. The review is what makes it mean the rest.

The pull request template asks for each of these. Link the issue your change closes (`Closes #N`; a partial fix says `Refs #N`, which links without closing), add a test that fails without the change, and add a changeset when it ships in a package (§Releases). A fix for a platform CI does not fully cover — macOS, or Windows beyond the small set below — needs the command, the shell and the output before and after, because your machine is the only one that has proved it.

**Windows has a small test set of its own.** CI runs the suite on Linux, and `packages/cli`'s `*.windows.test.ts` on a Windows runner instead, never on Linux, whenever the CLI or anything it depends on changes. A test belongs in that set when it has to touch the real platform to prove anything: a real `.cmd`, a real `%APPDATA%`, a filename Windows refuses. A test that passes `"win32"` into a function runs everywhere already, and stays where it is. Each file in the set calls `requireWindows()` from `src/test-utils/windows.ts`, so it fails rather than passes anywhere else. Run it with `node --run test:windows` from `packages/cli`, on Windows.

The rule is a repository ruleset, committed at `.github/rulesets/main.json` and applied from it. `packages/cli/src/ci/mainRuleset.test.ts` holds that file, and the `CI` job it requires, to the rule. It does not read GitHub, so the live ruleset can drift from the file; `/vet` compares the two before every merge it performs.

Repository admins bypass it — all of it, force push and deletion included. While the team is one maintainer the rule asks for no approval, so a pull request merges on a green `CI` check without the bypass. The release workflow's deploy key bypasses it too, which is how a release pushes its version commit; `docs/RELEASING.md` §6 has the key, and why it must stay the only write-enabled one.

To change the rule, edit the file, then apply it. `gh api repos/pithy-sh/pithy/rulesets` lists the id; with no `main` ruleset listed, create it instead:

```bash
gh api -X PUT repos/pithy-sh/pithy/rulesets/<id> --input .github/rulesets/main.json   # update
gh api -X POST repos/pithy-sh/pithy/rulesets --input .github/rulesets/main.json        # create
```


## The board

The [Pithy board](https://github.com/orgs/pithy-sh/projects/1) tracks each issue's **Status** across its life:

`Inbox → Ready` (owned by `/refine`) `→ In Progress → Done` (owned by `/land`). Those four are the whole set — the field has no other options.

A new issue is added at `Inbox` by the board's own workflows: **Auto-add to project** (`is:issue`) and **Item added to project**, which sets Status. They are project settings, made in the board's UI; the API cannot create them. An issue filed from outside also carries `needs-triage` (§Issues from outside the team).

## Setup

`gh` needs the Projects scope (read+write), one time:

```bash
gh auth refresh -s project
```

## Migrations

**Until the first publish, a capability's schema is one migration per database.** Not a chain — one file, holding the whole shape, with one tested `down`.

**The condition is the whole rule, so read it before copying the shape — and it has already flipped once.** All 22 packages were released at `0.1.0` on 2026-09-05, so their chains are history now and are append-only. What follows applies to a capability that has *not* shipped yet: a new package sits at `0.0.0` until its first release, and until then nothing anywhere has run its migrations. A migration chain buys exactly one thing: the ability to walk a database that already holds rows from an old shape to a new one. There is no such database, so a `0002` today is a step from a shape that never ran to a shape that never shipped — two `down`s, two test suites, and a history nobody will replay. Git already records when each column arrived, which is the only thing a chain actually preserves. Three capabilities had drifted into one anyway (#276).

**After the first publish, the chain is append-only.** A migration that has run somewhere real is history, and history is not edited. From that day a schema change is a new migration, always, and folding one into `0001` would silently re-shape a database somebody is already running. Nothing about a tidy `0001` tells you which side of that line you are on — so check the condition, do not infer it from the file.

`packages/cli/src/migrations/oneMigration.test.ts` enforces the rule for exactly the packages it still holds for — it filters on the version, so it went dormant for the 22 released at `0.1.0` and stays live for the next capability that lands at `0.0.0`. It states the invariant twice over: every authored migration is numbered `0001` (the number orders a migration *within its database*, so a `0002` is by definition a second step against one that already has a first), and a package authors no more migrations than the databases it declares a `<NAME>_MIGRATION_ORDER` for.

**Two `0001`s can be right.** `@pithy-sh/email` ships `0001_init.ts` **and** `0001_suppressions.ts`, and folding those together would be a defect: they target different databases. `0001_init` creates the send log in the app `DB`; `0001_suppressions` creates the suppression list in `EMAIL_SUPPRESSIONS`, a separate, durable D1 shared by every environment, because an address that hard-bounced must never be emailed from *any* environment. The capability declares both under `databases`, each with its own binding, its own migration order, and its own `0001`. Two databases, one first migration each — the rule, not an exception to it. Email has shipped since, so its app `DB` chain has grown as any released chain does: `0002_job_filters` follows `0001_init`.

**Generated migrations are outside the rule.** `@pithy-sh/auth`'s `pluginTables.ts` and `@pithy-sh/media`'s `extend.ts` synthesise a migration per adopter, from the plugins or extension schema *that adopter* composes. They are not this repository's schema, no author edits them, and they have no numbered file.

## Releases

[`docs/RELEASING.md`](docs/RELEASING.md) is the whole process — npm setup, the release loop, and the record the dashboard reads. Two things belong here, because they are things you do while writing a change rather than while cutting a release.

**Every change that ships carries a changeset.** `/land` writes it from the issue's **Release note**, verbatim. The first paragraph is that note, and it is what an adopter reads in the changelog — write it the way it should appear there.

**What your package publishes is declared, not inherited.** Every published package carries a `files` field naming `src`, negating `!src/**/*.test.ts`, and listing its `pithy.manifest.json`, any companion manifest beside it (`@pithy-sh/auth` ships `pithy.mcp.manifest.json` for `mcp`), and `docs/` where it has them. `bun run verify-published` packs all of them and fails on a test file, a build leftover, or any `pithy.*.manifest.json` at the package root that the tarball left out — `files` does not fail on a missing path, so the check sits on the artifact. A new package with no `files` field ships its whole test suite to every adopter.

**A security-relevant change says so, in the changeset body.**

```markdown
---
"@pithy-sh/auth": patch
---

Refresh-token reuse now revokes the whole family.

Security: a revoked refresh token stayed valid until its natural expiry.
```

The first paragraph says what changed. The `Security:` line says what was **wrong before** — the exposure — and it is a different sentence from the note. A customer deciding whether to upgrade urgently is reading the second one.

**In the body, never the frontmatter.** `@changesets/parse` treats every frontmatter key as a package name, so a `security: true` key declares a package called `security` and breaks `changeset version` outright.

It is visible on purpose. The line flows into `CHANGELOG.md`, which is what makes git the durable record once the changeset files are consumed — and what lets `bun scripts/releaseRecords.ts replay` rebuild a release record months later.

Mark it while you are writing it. Reconstructing that judgment across two years of releases, under pressure, when a customer asks whether they are exposed, is miserable and unreliable.

## License headers

Every `.ts` and `.tsx` under `packages/*/src` and `tooling/*/src` carries two lines:

```ts
// SPDX-FileCopyrightText: 2026 Pithy
// SPDX-License-Identifier: MIT
```

You do not write them. A commit hook stamps staged files, deriving the identifier from the package's own `license` field — so a file in `@pithy-sh/audit` gets `FSL-1.1-MIT` without you thinking about it. CI checks the whole repo with `bun scripts/license-headers.ts --check`, which also reconciles each package's `LICENSE` file against what its `package.json` declares.

Run it yourself any time:

```bash
bun scripts/license-headers.ts --check   # what's wrong
bun scripts/license-headers.ts --fix     # fix it
```

`tooling/*` packages are stamped too, but are not asked for a `LICENSE` file — they are private and never published, so there is no tarball for one to travel in.

Two things it deliberately leaves alone. The copyright line is free-form — edit it and the gate won't argue, so naming an entity later costs one pass, not a rewrite of every file. And `templates/` trees are never stamped: those files are copied verbatim into the adopter's repo by `pithy init` and `pithy ui add`, where they become the adopter's code, under the adopter's copyright.

## Comments

A comment says what is true of the code now, and no more: no issue numbers, no names and dates, no account of what the code used to do. That history belongs in the commit and the issue. `CLAUDE.md` §Comments states the rule and what goes where instead.

`packages/cli/src/ci/commentHistory.test.ts` holds it. It counts the issue references and attributions in each file's comments against `comment-history.jsonc`, and fails when a count rises or a file outside the baseline gains one. When you clean a file, lower the baseline to match; the command refuses to raise a count.

```bash
bun scripts/comment-history.ts   # lower every count that fell
```

## Where the documentation goes

`pithy.sh/docs` is canonical. A package README is a front door — what the package is, `pithy add <name>`, and the link. Prose goes on the site; it does not go in a README, and it does not come back.

Two exceptions, and both are the same exception. A document a **test reads off disk** is specification rather than documentation, so it stays and the site renders it: `docs/CLI.md`, every page under `docs/commands/`, `docs/NAMING.md`, `docs/I18N.md`, and the sections of the `@pithy-sh/payments`, `@pithy-sh/auth`, `@pithy-sh/matchmaking` and `@pithy-sh/cloudflare` READMEs that say so in their own text. And a document **something in this repository names** — a `whenToEnable` string, a manifest, a source comment — reaches an adopter through a config error, so it stays where it is — in the package, or under `docs/` — and carries a line pointing at its site page. `docs/ACCEPTED-LIMITS.md`, `docs/CONTROL-PLANE.md`, `docs/EJECT.md`, `docs/FIXTURES.md`, `docs/LOGGING.md`, `docs/SEED.md`, `docs/TOKENS.md`, `docs/UI.md` and `docs/WORKFLOW-TESTING.md` are all that second kind. Check what cites a file before you shrink it, and the check has two answers rather than one. **Preserve** the section where the citation is load-bearing — the four READMEs above each keep one and say so in their own text. **Repoint** the citation at the site where it is a passing reference: `email`'s template registry, `testers`' nudge cooldown, `media`'s record-store `.describe()` and three others named a README section that #459 removed, and each now names the page that carries it. What is never right is leaving the citation pointing at prose that is gone — a `.describe()` is the worst case, because it reaches an adopter through a generated `pithy.config.ts` comment.

`docs/BRAND.md`, `docs/CONVENTIONS.md` and `docs/STACK.md` are neither: they are written for a contributor rather than an adopter, the site does not render them, and they carry no pointer.

### The docs catalog

The site's own check asks whether every `pithy add <name>` on a page names a real capability, every CLI flag it cites exists in that command's parser, and every error code it quotes exists in the kit. It reads `docs/catalog.generated.json`, which this repository writes from the values themselves — the capability catalog, the composed citty tree, `KitErrorPayload`. Its commands, flags and error codes are a projection of what `pithy schema --json` publishes from the installed binary (`packages/cli/src/contract/describe.ts`), so the two cannot disagree; the catalog keeps its flat shapes because the site reads them by name, and `pithy schema` carries the structure.

```bash
bun run docs-catalog           # rewrite it
bun packages/cli/src/docs/writeCatalog.ts --check   # what CI runs
```

**`commands` answers whether a flag exists, not whether a page may name it**, and a flag check that ignores the difference reports correct pages as wrong. A command page cites other commands' flags (`deploy.md` writes `pithy provision --env <name> --yes` while explaining what deploy refuses), quotes flags belonging to no Pithy command at all (`git rev-parse --git-common-dir`), and — most often — documents flags that deliberately **do not exist**: `secrets.md` argues at length that there is no `--all`, `vector.md` that `reset` takes no `--yes`, `turnstile.md` that there is no `--mode`. So match `<command> --flag` as a pair, and expect the absences to be the loudest thing on the page. `globalFlags` covers the flags the walk cannot see, hidden pair included.

It is committed, so a consumer that neither is this repository nor installs it can read it with no build step — and committed means it can go stale, which is what the `--check` in CI's verify job is for. A stale export does not fail the site's check; it makes every page pass against a kit that has moved.

### The kit's contract documents

`docs/openapi.generated.json` is every route every capability ships, as OpenAPI 3.1, for a reader with no build step — the docs site, a client generator in another language. `docs/asyncapi.generated.json` is every socket, as AsyncAPI 3.0: each frame each side sends, and the built-in games' `action` and `view` schemas. Both are composed from each package's `dist`, so write them after a build. One command writes both, and one check holds both.

```bash
bun run build && bun run kit-contract                    # rewrite both
bun packages/cli/src/openapi/writeKitDocument.ts --check   # what CI runs
```

**Adding or changing a route moves it, so a route change regenerates it in the same commit.** And a route is not finished until the document can say something true about it: `describeRoute({ summary, verification, responses })` first on the route line, each success response a Zod object in the capability's `src/http/responses.ts`, every request part read through `validate(target, Schema)`, and every field `.describe()`d. The capability's `routeContract.test.ts` fails on a route or a field that is not, and `CLAUDE.md` §HTTP states the rule.

**A socket is the same, with frames for routes.** A capability that serves one declares it on `Capability.sockets`, with a described Zod schema for every frame it sends and accepts, and parses every incoming frame with that schema. A frame change regenerates `docs/asyncapi.generated.json` in the same commit, and how a frame may change at all is [`docs/SOCKETS.md`](docs/SOCKETS.md).

### The shipped declarations

A `dist` that has silently lost its types passes everything else here: the code compiles, the schemas parse, the tests pass, and the shipped `.d.ts` says `payloadRedactedAt: any` where the source says `SQLiteDate.nullish()` (#523). Every suite in this repository imports modules and asserts about *values*, and a value carries no evidence of the type written down beside it — so the only detector left was an adopter's `tsc`.

```bash
bun run dist-types             # after a build; what CI runs in the verify job
```

It generates a consumer from the shipped table list and compiles it against `packages/*/dist`, and it does the whole thing **twice per table — once for `z.input`, once for `z.output`**. `z.input` is the SQLite row a repository writes and `z.output` is the app shape it reads back; both are what an adopter compiles against, so a run that reads one of them certifies half a package. It read only `z.input` until somebody degraded `emailJob`'s `sendAt` output to `any` on purpose and watched the gate exit 0.

Each side gets four assertions, and not one of them is a list anybody maintains:

| Assertion | Catches | Shows up as |
| --- | --- | --- |
| A **minimal shape** — every key that side requires, and not one optional key more | An optional field that degraded, since `any` can no longer be read as optional | `TS2741: Property 'x' is missing` |
| A **refused value** under `@ts-expect-error`, for every key — optional ones included | A field's type going to `any`, or widening | `TS2578: Unused '@ts-expect-error' directive` |
| A **refused `undefined`** under `@ts-expect-error`, for every key that side requires | A required field turning optional — the mirror of the shape | `TS2578` |
| An **accepted value with no directive** — `null` where the schema is nullable, each arm where it is an enum | A field that **narrowed**, which still refuses everything it used to | `TS2322: Type 'null' is not assignable` |

The last one is the odd-looking one and it is the one that closes a whole class: the other three all say what a type must *refuse*, and a `ZodNullable<ZodString>` flattened to `ZodString`, or a `ZodEnum` shipped with one arm missing, refuses nothing new. Only an assignment that must still compile reports it.

A failure names the package, the table, the side and the field — `@pithy-sh/email · pithyEmailJobs.payloadRedactedAt (input) — required by the shipped declaration's input side, optional in the schema beside it.` — with the compiler's own line kept verbatim beneath it. The diagnostic alone points at a line in a generated program under `$TMPDIR` that is gone by the time anybody reads the log, so the generator records which assertion wrote each line and the report resolves it back.

**The table count is exact, in both directions.** It was a floor at 95% of the population, and a floor is not a check: dropping a whole table from a shipped `tables.js` left 45 tables in 16 packages, cleared a floor of 43 in 15, and exited 0 reporting `45 tables … 454 of 455`. So `CENSUS` in `distTypes.ts` is the measured number and any movement fails — which means **adding or removing a table is a one-line edit there, in the same commit**.

**Both halves of the run read `dist`**: the walk that computes each side's keys imports `dist/*.js` and the compile reads `dist/*.d.ts`, and nothing in it opens `src/`. So it asks whether a declaration still says what the value beside it says, not whether either still says what the source says — a `dist` mis-built the same way on both sides is green. That is also what makes the last two assertions self-maintaining rather than an allowlist: a field that legitimately stops being nullable stops being walked as nullable in the same build, so the line is simply not written. Run it after a build, which is where CI runs it.

**What this asks of a new capability: keep the table map in a module named `tables.ts`, beside the schemas it names, and bump `CENSUS` when you add a table.** The first is how the gate finds the tables, and a `capability.ts` that declares `tables:` from anywhere else fails by name rather than passing uncovered. `packages/cli/src/ci/distTypes.ts` states the rest, including what it does not cover — and that list is written by trying each degradation against the finished gate rather than by reasoning about it, because it has twice been wrong the other way.

## Tests do not touch your machine

**No test in this repository resolves your real config directory or your real Cloudflare account.** Two defects in two weeks were the same defect, and it is worth knowing what the guards are before you write a config.

One `bun run test` used to leave 36 directories in a maintainer's `~/.config/pithy`, each holding a genuinely minted AES master key, and write `SECRETS_STORE_ID` into their real `cloudflare.json` (#200). Separately, every unit suite that resolved a credential was talking to a live account, because `cloudflareEnv` overlays `process.env` per key — correct, and CI depends on it — and anyone who has run `pithy deploy` has a token exported (#198).

Three things now stand in the way, and you get all three by writing a config the way the others are written:

1. **[`vitest.setup.ts`](vitest.setup.ts) at the repo root** gives every test file its own throwaway `PITHY_CONFIG_DIR`. Every project loads it, unit and integration alike.
2. **[`vitest.shared.ts`](vitest.shared.ts) exports `NO_ACCOUNT`**, every `CLOUDFLARE_ENV_KEYS` name blanked, and `PITHY_OFFLINE` pinned blank beside them. Every unit project states it; an integration project must not, because reaching a real account is what it is for.
3. **`stateDir` refuses.** Under vitest it resolves `PITHY_CONFIG_DIR`, or seams you passed — never `process.env` and never `os.homedir()`. A test that forgets its seam fails loudly at the moment of the mistake instead of quietly writing to your home directory.

A new package's config:

```ts
import { defineConfig } from "vitest/config";
import { CONFIG_DIR_SETUP, NO_ACCOUNT } from "../../vitest.shared";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "node",
          include: ["src/**/*.test.ts"],
          env: { ...NO_ACCOUNT },
          setupFiles: [CONFIG_DIR_SETUP],
        },
      },
    ],
  },
});
```

**Both lines go on the project, not on the root `test` block.** Measured on vitest 4.1.9: a root `env` reaches an inline project and a root `setupFiles` does not. Stating them at the wrong level is a guard that never runs.

`*.workers.test.ts` projects state neither of those two, deliberately. workerd does not inherit the host environment — no token and no `HOME` — so there is nothing to blank and nothing to relocate. A test there sees Vite's `import.meta.env` shims, vitest's two pool ids, and whatever `bindings` its own config declares. Nothing else.

They state a third instead: `setupFiles: [WORKERS_ENV_SETUP]`, which is `vitest.workers.setup.ts` at the repository root. Inheritance is not the whole story — that last clause is, and a `bindings` entry writes into workerd's `process.env` by design. So the guard refuses any Cloudflare credential visible in there, whatever declared it, and the gate below refuses a workers config that reads `process.env` at all. Both, because a declaration reading the operator's shell carries nothing on a machine with no token exported, which is every CI runner: the runtime guard would pass it and the source check will not. The guard leaves its scan on `globalThis` and that same core test reads it back, because a setup file emptied to `export {};` satisfies every gate that only cites it.

The guard reads two environments, and a workers config states `compatibilityFlags: ["nodejs_compat"]` for the same reason. Without that flag a declared binding never reaches `process.env` — measured: drop the line, declare `bindings: { CLOUDFLARE_API_TOKEN: "leaked" }`, and the process scan returns `[]` while every test can still read the credential through `env` from `cloudflare:test`. So the guard reads that `env` too, and the gate holds every workers config to the flag. The source scan reaches further than the config as well: it covers every repository module a config imports, derived by walking the imports, because a helper one call away in `vitest.shared.ts` lands in a `bindings` entry just as directly.

That is an assertion, not a remembered probe: [`packages/core/src/worker/envIsolation.workers.test.ts`](packages/core/src/worker/envIsolation.workers.test.ts) pins the exact key set from inside workerd, so a runtime bump cannot quietly retire the reason a guard was dropped. Read the set there rather than here — a number copied into prose is the thing that rotted. The gate resolves this link, so the file cannot be renamed out from under it.

[`packages/cli/src/ci/testIsolation.test.ts`](packages/cli/src/ci/testIsolation.test.ts) is the gate. It **loads** each config and inspects the object vitest is handed, rather than reading the source, because #198's first guard was a second `env:` key on one object literal — which JavaScript discards without a word, so the file said covered and the run was not. A guard that is present but inert fails there exactly like a missing one.

**A suite that genuinely needs your real config directory** sets `PITHY_ALLOW_REAL_CONFIG_DIR=1`. Nothing in this repository does, and the gate fails if a vitest config ever sets it: that is a decision for one suite to make out loud, not one a config makes for a whole package.

**Cleaning up a machine that ran the suite before this landed.** Everything the old runs left is named after a scaffolded test project, so it is safe to identify by name:

```bash
ls ~/.config/pithy                       # look first — your own projects live here too
rm -rf ~/.config/pithy/bootstrap-*  ~/.config/pithy/turnstile-*
rm -rf ~/.config/pithy/flow-test ~/.config/pithy/gates ~/.config/pithy/acme
```

Then open `~/.config/pithy/cloudflare.json`. If it holds a `SECRETS_STORE_ID` you did not put there, a test wrote it — remove that key. Leave anything you recognise as a real project of yours.

## Running the CLI without reaching an account

`PITHY_CONFIG_DIR` moves the credentials *file*. It never touched the `process.env` overlay, so `pithy doctor` in an empty scratch directory still reached a real account off a token your shell exported hours ago. `PITHY_OFFLINE=1` is the word that stops it (#218): no ambient credentials, no network call, in that process and in anything it spawns.

```bash
export PITHY_CONFIG_DIR="$(mktemp -d)"
export PITHY_OFFLINE=1
```

Set both, leave them set, and work in a sandbox without thinking about it.

**It cannot change a test result.** The unit configs pin `PITHY_OFFLINE` blank exactly as they blank the credential keys, so a unit run answers about the code and not about your shell. That is new: it did not, and five green tests went red for the first person who took this advice, which read as breakage in the code and was not (#227). A suite that wants the offline path sets it itself, in the test, where you can see it.

A live `test:integration` run is the one thing offline does stop. Reaching a real account is what those are for.

## Live integration tests

Most tests run locally (node + Miniflare). A few exercise live Cloudflare, are excluded from the default suite, and are named `*.integration.test.ts` — run them all with `bun run test:integration`, or one package's with `bunx turbo run test:integration --filter=<package>`. Both go through turbo, which builds every package a suite imports first: each `@pithy-sh/*` import resolves through an `exports` map into `dist/`, and a fresh checkout has none. `bun run --filter <package> test:integration` skips turbo, so it fails on `Cannot find module` until you `bun run build`. They are required before a release.

**You need none of it to work on the kit, and a run says what it is missing.** Some live suites need a fixture a human makes once in a console — a Turnstile widget, a zone with Email Routing on it, an OAuth client. [`docs/FIXTURES.md`](docs/FIXTURES.md) is the whole list, and one helper resolves them: `fixtureReady("turnstile-widget")` is the boolean a `describe.skipIf` negates, and the run's `globalSetup` prints a line per fixture naming what is absent, what will therefore skip, and the section that creates it. **Absent means skip, never fail** — a checkout with no credentials runs green. Never read `process.env` for a fixture in a live suite: a second spelling is a fixture the report cannot see, and a suite it cannot explain.

**`pithy-int-` is a reserved namespace.** Every Cloudflare resource a live test creates is named through `uniqueName()` in [`packages/cloudflare/src/test-utils/harness.ts`](packages/cloudflare/src/test-utils/harness.ts), which composes that prefix itself — you pass only the distinguishing part, `uniqueName("kv")`. `pithy init` refuses a project name that would land inside the namespace, so a `pithy-int-` resource is test debris by definition and never an adopter's. That is what lets the reaper work on the prefix alone: teardown only runs while the process lives, so a run killed by a Ctrl-C or a timeout orphans whatever it had created, and the next run reclaims it. Anything older than twelve hours goes — two orders of magnitude past any plausible suite, so a slow run is never reaped out from under itself.

**The sweep is a property of the run, not of a suite.** [`packages/cloudflare/src/test-utils/reap.ts`](packages/cloudflare/src/test-utils/reap.ts) enumerates every reapable kind — API tokens, Artifacts namespaces, D1, KV, Queues, R2, Secrets Store entries, Vectorize, Worker scripts — and each `vitest.integration.config.ts` runs it once via `globalSetup`, before a single suite is collected. It used to live in each suite's `beforeAll`, and that was wrong twice over. Vitest runs no hooks inside a `describe.skipIf(true)`, so every reaper was gated on exactly the credential whose absence lets debris accumulate — no `R2_CREDENTIALS` took the **D1** reaper offline with it. And reaping was per-suite, so `--filter @pithy-sh/vector` created Vectorize indexes and reclaimed none, because the only index reaper lived in another package. Add a kind to the registry, not a `beforeAll` to your suite.

**Use `withNamedResource` when you chose the name.** `withThrowawayResource` skips teardown if `create` rejects, which is right when the id only exists on success and wrong for a named write — `putSecret(name, …)`, `createBucket(name)`, `createDatabase(name)`. There a rejection cannot tell you whether the server accepted the write and failed on the way back, and the resource may now exist under a name you are still holding. `withNamedResource` arms teardown before `create` runs and tears down on the name, so pass it an idempotent delete.

**Two kinds are still not swept, deliberately.** Resources composed under the reserved *project* `pithy-int-test` — the ephemeral D1 and KV that `pithy provision --feature` makes — carry no timestamp `testResourceAge` can read, so no reaper is permitted to touch them. That conservatism is the point: failing to clean up costs pennies, and deleting a resource a running suite still owns turns a green run red for reasons nobody can see. Those suites tear down in an unconditional `afterAll`; an interrupted run leaves debris you must remove by hand.

Two rules follow, and both have been broken before. **Never name a live resource by hand** — a `pithy-secrets-migrate-test-…` database sat unreapable inside the product's own namespace precisely because it skipped `uniqueName`. And when the resource names are themselves under test (`pithy provision --feature`), provision under the reserved project `pithy-int-test` instead: every provisioned name is `<project>-<env>-<thing>` and the project segment comes first and verbatim ([`docs/NAMING.md`](docs/NAMING.md)), so every name it derives lands in the namespace anyway, through the product's own naming path.

**A third rule, from the same family: one credential source must govern the whole run.** A live test that builds a fixture project and hands it to product code has two directories in play, and `loadCloudflareEnv` reads `<dir>/.dev.vars` without walking up — so the fixture resolves `process.env` while the suite's own assertions resolve the package's `.dev.vars`. Where those name different accounts, the run splits: `pithy-int-deploy-…` Workers were uploaded to one account while the existence check and the `DELETE` addressed another, so the assertion 404'd, every teardown was a tolerated 404, and eight live endpoints leaked over four runs. **Give the fixture its own `.dev.vars`, written from the credentials the assertions use** — it pins the run to one account and is the realistic shape besides, since a real project root has one. Then let teardown *prove* the delete: a 404 on a resource the run created is not "already gone", it is "created somewhere else, and still live". Nothing warns you here — a fixture with no `.dev.vars` resolves a complete, coherent pair from the environment, which is exactly how CI runs and is indistinguishable from it. The proving teardown is the guard.

R2 is the one kind that needs more than the API token. Cloudflare refuses to delete a non-empty bucket and emptying one is an S3 operation, so bucket reaping needs `R2_CREDENTIALS`. Secrets Store entries need `SECRETS_STORE_ID`. Without either, the sweep reports that kind as skipped and names the missing variable — "unable to reap" and "nothing to reap" look identical in a log, and only one of them is fine.

They read credentials from a gitignored `.dev.vars` at the repo (or worktree) root:

```sh
CLOUDFLARE_ACCOUNT_ID=<account id>        # `wrangler whoami`, or the dashboard URL
CLOUDFLARE_API_TOKEN=<account-scoped api token>   # scopes below
SECRETS_STORE_ID=<cf secrets store id>            # used by @pithy-sh/secrets
R2_CREDENTIALS={"accessKeyId":"…","secretAccessKey":"…"}   # S3 keys; R2 suites skip without them
```

`CLOUDFLARE_API_TOKEN` is one account-scoped token covering every package's live tests, so a failing integration test that returns 403/authz is almost always a missing scope here. The permissions it carries (all account-level):

- **D1** — Read, Write (create/delete/query databases)
- **Secrets Store** — Read, Write (the secrets at-rest key write-back)
- **Workers Scripts** — Read, Write (deploy workers; Cloudflare Workflows have no separate permission — they deploy with their Worker, so this also covers Workflow dispatch)
- **Workers KV Storage** — Read, Write
- **Workers R2 Storage** — Read, Write
- **Workers AI** — Read, Write
- **Workers Tail** — Read
- **Vectorize** — Read, Write
- **Queues** — Read, Write
- **Images** — Read, Write
- **Stream** — Read, Write
- **Turnstile Sites** — Read, Write
- **Email Sending** — Read, Write
- **Artifacts** — Read, Write (the revoke-all suite in `@pithy-sh/artifacts` creates a repository and mints tokens through a Worker's binding, and the sweep lists and deletes `pithy-int-` namespaces; the account needs Workers Paid, where Artifacts runs)

`@pithy-sh/basin`'s live suite stands apart, as the package does: it reads `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` rather than the pair above, and skips without them. That token needs R2 Storage Edit, Basin Catalog Edit, Basin SQL Read, and Basin Pipelines Edit and Send. `BASIN_LIVE_PYTHON`, a Python with `pyiceberg` and `pyarrow`, adds the pruning check. The package reaches nothing in `@pithy-sh/cloudflare`, so its config runs no sweep: the suite names everything it makes `pithy-global-basin-probe-*` or `pithy_global_basin_probe_*` and deletes all of it in its own `afterAll`, the bucket last.

The creds also work as plain environment variables (CI passes them from GitHub Actions secrets): each loader falls back to `process.env` when no `.dev.vars` file is present. Turbo hands a task only the variables it declares, so a variable reaches a live suite only if it is in `test:integration`'s `passThroughEnv` in `turbo.jsonc`; `packages/cli/src/ci/integrationBuild.test.ts` fails on any variable a live suite reads that the list lacks. `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are wrangler's own env-var names, so the `wrangler deploy` step authenticates from them directly — no separate `wrangler login`.

One live test actually deploys Workers: the secrets provision → write/rotate/audit → teardown round trip (`secretsProvisioner.integration.test.ts`). It provisions both managers, writes a secret through the write Workflow (with an in-worker `audit` that decrypts and confirms the round trip — only a boolean leaves the worker, never the value), triggers the at-rest rotation Workflow and checks the stored `key_version` advances, then deletes everything. It runs under the reserved project `pithy-int-test`, so **every** name it touches — the manager Workers and their D1s, both Workflows, the Secrets Store entries, the CF API token it mints — is `pithy-int-test-…`, and teardown recomputes exactly those, never a real project's. It is still double-gated — it needs the creds above **and** the `live-deploy` fixture — because it really does deploy Workers, run Workflows, and write to the account's one Secrets Store. Having an account is not consent to deploy into it. `PITHY_LIVE_DEPLOY` is that switch, a word rather than a non-empty string: `1`/`true`/`yes`/`on` arms it, `0`/`false`/`no`/`off` declines, anything else is malformed and skips ([`docs/FIXTURES.md`](docs/FIXTURES.md#live-deploy)). Run it deliberately (`PITHY_LIVE_DEPLOY=1 bunx turbo run test:integration --filter=@pithy-sh/cli`).

That deploy needs one account-level prerequisite: a registered **`workers.dev` subdomain** (Cloudflare requires one to deploy Workers that host Workflows). It is a one-time account bootstrap — open Workers & Pages in the dashboard once and Cloudflare creates it automatically. Provisioning preflights this and fails with a clear message if it is missing, so a fresh CI account must be bootstrapped once before the deploy test can run.

## Voice

Everything user-facing — issues, comments, commits, board copy — follows [`docs/BRAND.md`](docs/BRAND.md). Short sentences. Deliberate periods. No fluff.
