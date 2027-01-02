# pithy upgrade

_The site renders this for readers: [pithy.sh/docs/cli/commands/upgrade](https://pithy.sh/docs/cli/commands/upgrade). This page is the specification it renders — `packages/cli/src/commands/doctorDocs.test.ts` holds the code to it — so it stays here._

Reconcile every Worker's wiring with the capability manifests the project has installed. With `--packages`, move the project's `@pithy-sh/*` dependencies first.

## Synopsis

```
pithy upgrade [--env <env>] [--worker <name>] [--dry-run] [--migrate] [--packages [--latest]] [--json]
```

## Flags

| Flag | Type | Default | Meaning |
|---|---|---|---|
| `--env <env>` | string | `dev` | Target environment — drives the pending-migration count, and any `--migrate` run. `dev`, `staging`, `prod`, or a custom name |
| `--worker <name>` | string | — | Upgrade only this Worker. Default: every Worker under `apps/` |
| `--dry-run` | boolean | `false` | Show the plan and write nothing |
| `--migrate` | boolean | `false` | Run pending migrations after reconciling |
| `--packages` | boolean | `false` | Move each `@pithy-sh/*` dependency to the newest version its range admits, and reinstall, before reconciling. Project-wide: refused beside `--worker` |
| `--latest` | boolean | `false` | With `--packages`: move held packages across a breaking boundary to `latest`. Refused without `--packages` |
| `--json` | boolean | `false` | Machine-readable output |

## What it does

A capability's manifest grows. A new release declares a binding it did not need before, or a config option it now takes. `upgrade` is what closes that gap in an existing project: it compares each Worker's `pithy.config.ts` and `wrangler.jsonc` against the manifests that Worker resolves — its own `node_modules/@pithy-sh`, where `pithy add` installs, then the project root's — and adds what is missing.

Capabilities are per Worker, so the reconcile engine is too. `upgrade` fans out over `apps/*`, building one plan per Worker against that Worker's own wiring and applying it there. `--worker <name>` narrows the run to one. Output is grouped by Worker: a project with two Workers gets two blocks, and `--json` carries one entry each.

Per Worker, a plan reports five things.

**Missing bindings**, per environment. A required binding the manifest declares that a wrangler stanza lacks — checked for every stanza in the file, since `env.staging` can be behind while the top-level one is current. Applying writes them in, comment-preserving, through the writer `pithy add` uses, and appends any Durable Object class migrations. A binding the Worker lists in `ownBindings` gets its owned name, and an owned D1 entry in the top-level stanza its own `database_id` ([`NAMING.md`](../NAMING.md#shared-by-default-owned-when-a-worker-says-so)). A queue the capability consumes is missing until its stanza has both the `queues.producers` entry and the `queues.consumers` entry for it, so a producer written by an older CLI is reported, and the apply adds the consumer with its dead-letter queue.

**Missing config keys.** A manifest config option not yet present in that capability's registration call. Applying inserts it with the manifest's default rendered as its value and the option's rationale as the comment above it. An existing key is never rewritten. A key counts as present however it is written: `key: value`, a shorthand (`turnstile({ widgets })`), a method or an accessor. A registration that spreads or computes keys (`turnstile({ ...base })`) might already carry any option, so nothing is reported or inserted for it. A default appended after the spread would win.

**Ejected capabilities.** Named, never touched. A fork no longer tracks its package, so reconciling it would overwrite code you own.

**Missing Durable Object exports.** A `durable_objects.bindings` entry is half of a Durable Object; the other half is `export { <Class> } from "…";` on the module `main` names, which is what wrangler resolves `class_name` against. A class bound in `wrangler.jsonc` and absent from the entry is drift a config read alone cannot see — the binding is there and the class is nowhere — so it is reported per capability and written by an apply.

**Pending migrations**, counted for `--env`. Reported by default; applied only with `--migrate`, which names each database and migration as it starts, as `pithy migrate` does. `--json` prints none of it.

Three things sit outside that list. `entitlements` names this Worker's own source files that gate a route on an entitlement while nothing the Worker composes provides one — report-only, because which capability to compose is your decision, not the CLI's. And `missingVersionMetadata` covers the `version_metadata` binding named `CF_VERSION_METADATA`: without it a Worker cannot report which build is running, so log records carry no `version`, audit events carry no build id, and `pithy deploy` cannot verify the deploy it just made. An upgrade adds it. A config naming a *different* binding is reported and left alone. And `strayPresenceRooms` covers a presence room left behind: a Worker that binds `PRESENCE_ROOMS` to `PresenceRoom` while no environment's composition declares a room kind — the capability that declared one was removed, or stopped declaring it. **This is the one thing `upgrade` takes out rather than adds**, so it is decided across every environment the Worker declares, not only `--env`: each is composed, and one that still declares a room keeps it everywhere. An apply removes the binding from every environment, retires the class with a `deleted_classes` migration under a tag of its own, and removes the `export { PresenceRoom } from "@pithy-sh/core/src/presence/durableObject";` line from the Worker's entry — only that line, never an export you wrote. The creation tag stays: a Worker that deployed with the room holds it, and Cloudflare refuses a deploy that stops exporting a class without a `deleted_classes` step. A room stores nothing, so deleting the class loses nothing, and a room declared again later is created again under a new tag.

```
api:
  Presence rooms: none declared. Remove PRESENCE_ROOMS and the PresenceRoom export.

api:
  Presence rooms: none declared. Removed PRESENCE_ROOMS and the PresenceRoom export.
```

**The entry is the one file `upgrade` writes that is source rather than config**, so both halves of that write are named. A dry run says what is missing and an apply says what it wrote:

```
api:
  Worker entry: export MultiplayerSession.

api:
  Worker entry: exported MultiplayerSession.
```

Over every composed capability, not only the ones with a missing binding — a project wired before the CLI wrote that line has the binding already and the export nowhere, and `wrangler deploy` refuses it with *Your Worker depends on the following Durable Objects, which are not exported in your entrypoint file*. That project is exactly who runs this command, so it is reported rather than repaired in silence, and `pithy doctor` fails on it under `bindings`. A Worker whose config names no `main` has no entry to read and is passed over.

**Installed is not composed.** A Worker resolves its own manifests and the root's, and the root's describe every capability installed there for any Worker — not what this Worker is made of. A plan is scoped to the Worker's own composed set. A capability another Worker added contributes nothing here; anything else would put a foreign capability's bindings, and its Durable Object class migrations, on a script that never declared them.

**The Worker's own app is checked too.** An app declares the bindings it needs in `requiredBindings`, like any capability ([CLI.md](../CLI.md#declaring-a-binding-on-your-own-app)), and the Worker refuses to boot without them. It has no manifest, so its bindings are read from the composed app instead, and reported under the app's name in `perCapability`, beside the capabilities. An apply writes them into every stanza, the same way. The app's entry never carries config keys, and carries one entry export only: `PresenceRoom`, when the app itself declares a presence room. That class lives in core, so the export is written exactly as it is for a capability's; every other Durable Object class the app binds lives in its own `main` and is its own to export. Its options are your own source. It is never declined either, because deleting the declaration is the decline. Its Workflows are left out here, since `app.workflows` writes the app's same-script entries.

**A malformed manifest is named, not skipped in silence.** Faults are project-wide — the root's `node_modules` and every workspace member's are read, and a broken package is named once — so they are reported once, above the Workers. A capability with a fault appears in no other line of the report: its manifest could not be read, so it contributes no drift and the run reconciles around the hole.

A dry run resolves no project name and proposes none, so nothing can be written. An apply resolves the name from the root `pithy.config.ts`, because a capability wired by `upgrade` must get the same `<project>-<env>-<binding>` resource name it would have got from `add`. With no name, a rate limiter is skipped with the reason, because its `namespace_id` is derived from the name. With `--migrate`, the name is required and checked first, so a nameless project fails having written nothing rather than mid-fan-out.

**The Pithy block in `AGENTS.md` is refreshed too**, once per run, project-wide, after the Workers resolve — so `upgrade` in a directory that is not a project fails on that and writes nothing. The block is what `pithy init` writes for the agent working in the project (`docs/CLI.md` §1.5), and a newer CLI has newer things to say. Only the lines from `<!-- pithy:begin` through `<!-- pithy:end -->` are replaced; every byte outside them is left exactly as it was. A project scaffolded before the block existed gets it, appended after a blank line, or a new `AGENTS.md` holding it. A current block is not rewritten and gets no line. `--worker` does not narrow it, because the file is the project's. `--dry-run` says what it would do and writes nothing. Markers already there and broken — an open with no close, two blocks — and a symlinked `AGENTS.md` are refused and named, never guessed at, and the run's exit is unchanged by it. `CLAUDE.md` is never touched: its pointer is `init`'s, and a line you removed stays removed.

```
$ pithy upgrade
AGENTS.md: Pithy block refreshed.
board:
  Nothing to upgrade.
Done.
```

`upgrade` skips ejected capabilities, touches no Cloudflare account, and writes only config files, the Worker entry's Durable Object exports — adding them, and removing the presence room's when nothing declares a room kind — the Pithy block in `AGENTS.md`, and — with `--migrate` — the database for `--env`. With `--packages` it also writes the `package.json` files it moves and runs one install.

## `--packages`

Without it, `upgrade` never moves a version. It reads the manifests installed and wires what they declare. `--packages` is the step before that: it moves the versions, then the reconcile reads the ones just installed.

**Every `@pithy-sh/*` dependency, in every workspace member's manifest.** The members are the root, every `apps/*` directory, and every directory the workspace globs match that holds a `package.json`: the root `package.json` `workspaces`, as an array or as `{ "packages": [...] }`, and `pnpm-workspace.yaml`'s `packages` when there is one. A `!` glob removes what the others matched, `node_modules` is never walked, a glob that leaves the project matches nothing, and a member two globs match is read once. A project with no `workspaces` reads the root and `apps/*`. A `package.json` outside the workspace is not one the package manager installs from, and is not moved. In each manifest, `dependencies` and `devDependencies` are read, `@pithy-sh/cli` included. Each declaration is planned on its own, so a member that pins a package differently from the root keeps its own answer, and `manifest` in the report is the member's path, such as `packages/shared/package.json`. A failed install restores every member's `package.json` byte for byte.

**Within range by default.** `^x.y.z`, `~x.y.z` and an exact `x.y.z` are moved to the newest version the range admits, by rewriting the floor and keeping the operator: `^0.2.0` becomes `^0.2.3`. The floor is what makes the lockfile move. The candidates are the published versions that are not prereleases, not deprecated, and not newer than `latest`. Everything else is left alone and said so: `workspace:`, `link:`, `file:`, git and URL specs, tags, `*`, `>=`, `||` and x-ranges are not registry ranges, and a package linked in from a checkout is not the registry's to move.

**Held at a breaking boundary.** When `latest` is outside the range, the entry is held and named — `breaking` across a new major, or a new minor under `0.x`, where a minor is breaking by convention; `outside-range` for any other gap, such as an exact pin behind a patch. A move and a hold can both apply: `^0.2.0` moves to `^0.2.3` and holds 0.3.1. **`--latest` is the opt-in.** It moves every held entry to `latest`, keeping the operator; an exact pin stays exact. It lands only where the default move could: a `latest` that is deprecated, a prerelease, or not a published version is never written, and the newest version that is none of those is the target and the hold instead.

```
$ pithy upgrade --packages
Packages:
  @pithy-sh/auth  ^0.6.3 → ^0.6.5  (package.json, apps/board/package.json)
  @pithy-sh/ui-react  0.3.1 held, 0.2.0 installed. A new 0.x minor crosses a breaking boundary. Run pithy upgrade --packages --latest.
  @pithy-sh/ui-react  0.3.1 held, 0.3.0 installed. Outside the declared range 0.3.0. Run pithy upgrade --packages --latest.
  @pithy-sh/x  workspace:* left alone. Not a registry range.
Templates (@pithy-sh/ui-react 0.2.0, 0.3.0 → 0.3.1, held):
  Templates come from the CLI's @pithy-sh/ui-react. The copies are the project's; nothing here rewrites them.
  board:
    client-env.d.ts  changed upstream. The copy is edited. Merge by hand.
    src/routes/pithy/sign-in.tsx  changed upstream. The copy is edited. Merge by hand.
    src/routes/pithy/choose-organization.tsx  new in 0.3.1. Not in this Worker.
board:
  Nothing to upgrade.
Held back: @pithy-sh/ui-react 0.3.1. Run pithy upgrade --packages --latest to take it.
Done.
```

**Every hold is named twice.** Under `Packages:`, one line per package held the same way: the newest release, the version installed where its manifest resolves it (`nothing installed` when nothing is), why, and the command that takes it. The reason is `A new major crosses a breaking boundary.`, `A new 0.x minor crosses a breaking boundary.`, or `Outside the declared range <range>.`. Then, last before `Done.`, one `Held back:` line names every package held with its newest release, and the command once, so a run that moved everything it could still ends on what it did not take. A run that holds nothing prints neither. On a real run the range and the version installed are read after the install, so a declaration that moved within its range and held the next minor reports the range it was rewritten to and the version it moved to: `~1.2.0` moved to `~1.2.5` and holding 1.3.0 reads `1.3.0 held, 1.2.5 installed. Outside the declared range ~1.2.5.`

**One install, at the root.** The rewritten manifests and the lockfile are one rollback scope: an install that fails puts every `package.json` and a text lockfile back byte for byte, and the run ends there. `bun.lockb` is binary and is not restored; `bun install` settles it. After the install, every moved package is read back from where its manifest resolves it. A package manager that resolved something else is a mismatch, named, and the run exits 1.

**When `@pithy-sh/cli` itself moves, the reconcile waits.** The process running is the old CLI, and reconciling with its engine would write the old answer into a project that just asked for the new one. So does the `AGENTS.md` block, for the same reason, and `agents` is absent from `--json`. It says so, naming the project's own CLI through its package manager — `@pithy-sh/cli moved to 0.10.0. Run bun x pithy upgrade to reconcile with it.` — and exits 0. A bare `pithy` may be a global install, which is the old CLI. The line is your own run again, less the package move it already made: the `--env` and `--migrate` you passed ride on it (`bun x pithy upgrade --env staging --migrate`), and `--packages` and `--latest` do not.

**A registry that does not answer moves nothing.** Every packument is read before any is acted on, and one that fails or will not parse makes the step `unavailable`: nothing is written or installed, the reconcile still runs, and the exit is 1. A plan built from the packages that did answer would move half of a group that is released together.

### The templates a move changed

`pithy ui add` copies `@pithy-sh/ui-react`'s templates into the Worker, and the copies are yours from then on. A version bump that changes a template leaves your copy on the old shape: the sign-in screen that still reads a refusal code the server no longer sends renders nothing, and nothing says why. So `--packages` reports, per Worker with a React front end — any workspace member, not only `apps/*` — every copied file whose template changed between what is installed now and what the move installs.

The comparison is by content, not by record. The installed versions are read from disk — the project's own `@pithy-sh/ui-react`, and the one each installed CLI resolves, since that is where `pithy ui add` reads its templates from. An installed copy already at the target is not a version anything moves from, and is left out of them. The target is read from disk when a copy of that exact version is installed, and otherwise from the published tarball, checked against its `sha512` integrity and read in memory. When a file of yours matches neither the target nor any installed version, up to eight older published versions are read the same way, only to place it: a Worker scaffolded from 0.2.0 whose dependency was later moved by hand still holds 0.2.0's copies. Your file at each template path is:

- **equal to the target** — silent. It is current.
- **equal to any other version's template** — `changed upstream. The copy is 0.2.0's, untouched.` Named even where the installed version and the target agree, because the copy is behind both.
- **anything else, where the template differs between an installed version and the target** — `changed upstream. The copy is edited. Merge by hand.` An edit of a file the move does not change is yours, and is not named.
- **new in the target, and absent here** — `new in 0.3.1. Not in this Worker.` Informational.
- **gone from the target, and still here** — `gone from 0.3.1. Still in this Worker.`

A tarball is fetched only from `registry.npmjs.org`, read to 10 MB and no further, and refused whole when an entry's name carries a control character, since the names are printed.

It runs on **every** move of the package that carries the templates, patch included: a refusal code changed in a `0.3.0 → 0.3.1` patch. When ui-react is not declared, a moving `@pithy-sh/cli` stands in for it, through the ui-react range that CLI version declares. Nothing here rewrites a file, and a finding does not change the exit. A target that will not read — no tarball, an integrity mismatch, an archive shape the reader refuses — does, as `unavailable`.

A file moved off its template path is not seen; the comparison is by path.

**React Native apps are not compared.** An app scaffolded by `pithy ui add react-native` holds `@pithy-sh/ui-react-native`'s templates, and this report reads `@pithy-sh/ui-react`'s alone. Each such app is named by its path, `Templates: apps/<app> is a React Native app. Its templates are not compared; diff it against @pithy-sh/ui-react-native's by hand.` (or `mobile/tablet`, for a member outside `apps/`), and listed in `packages.uncompared`.

`--dry-run --packages` fetches, plans and reports the templates, writes nothing and runs nothing, and reconciles as a dry run against what is installed now — saying so in one line, since the moves above it are not.

## `--json`

One line, one object. The `workers` array carries a **plan** on a dry run and an **applied** result otherwise, and the two shapes differ. **Every entry leads with `state`**, and only `"reconciled"` carries either of those shapes — a Worker that could not be read has no plan to report, and no empty one to be mistaken for a clean bill.

```
$ pithy upgrade --dry-run --json
{"command":"upgrade","schemaVersion":3,"env":"dev","dryRun":true,"workers":[{"state":"reconciled","worker":"board","deployedAs":"replay-board","env":"dev","perCapability":[{"name":"audit","missingBindings":[],"missingConfigKeys":[]},{"name":"auth","missingBindings":[],"missingConfigKeys":[]},{"name":"secrets","missingBindings":[],"missingConfigKeys":[]}],"ejectedSkipped":[],"ledger":{"state":"read","pending":1,"undeclared":[]},"entitlements":{"state":"read","gates":[]},"missingVersionMetadata":false}],"manifestFaults":[],"agents":{"path":"AGENTS.md","state":"updated","reason":null},"plan":{"files":[{"path":"AGENTS.md","action":"edit","changes":["Refreshes the Pithy block. Nothing outside it changes."]}],"resources":[],"deletions":[],"migrations":[],"secrets":[],"data":[],"notes":["board: 1 migration pending on dev. pithy upgrade --worker board --env dev --migrate applies them."]}}
```

```
$ pithy upgrade --json
{"command":"upgrade","schemaVersion":3,"env":"dev","dryRun":false,"workers":[{"state":"reconciled","worker":"board","deployedAs":"replay-board","perCapability":[],"ejectedSkipped":[],"migrated":false,"migrations":[],"addedVersionMetadata":false}],"manifestFaults":[],"agents":{"path":"AGENTS.md","state":"unchanged","reason":null}}
```

### The envelope

| key | type | meaning |
|---|---|---|
| `command` | `"upgrade"` | The command that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `env` | string | The environment the run targeted — the validated `--env` |
| `dryRun` | boolean | Whether `--dry-run` was passed. **This is what says which shape `workers` carries** |
| `workers` | array | One entry per Worker in scope, in discovery order. A plan when `dryRun` is true, an applied result otherwise |
| `workers[].state` | `"reconciled"` \| `"unplanned"` \| `"unapplied"` \| `"refused"` | Whether this Worker was reconciled, could not be planned at all, was planned and failed partway through the apply, or was refused before the first write. The fields below appear on `reconciled` alone |
| `manifestFaults` | array | Installed packages shipping a manifest that is present and unusable. Project-wide, not per Worker. Empty on a healthy install |
| `manifestFaults[].package` | string | The package the manifest was read from, as an adopter names it: `@pithy-sh/audit` |
| `manifestFaults[].file` | string | The manifest file within that package: `pithy.manifest.json`, or a companion such as `pithy.mcp.manifest.json` |
| `manifestFaults[].reason` | string | Why it could not be used — the schema's refusal text, or the errno where the file would not open |
| `packages` | object | Present only with `--packages`. What the package step did — below |
| `agents` | object | The Pithy block in `AGENTS.md`. Absent only when `--packages` moved `@pithy-sh/cli`, which leaves the block to the new CLI |
| `agents.path` | string | `"AGENTS.md"`, relative to the project root |
| `agents.state` | `"added"` \| `"updated"` \| `"unchanged"` \| `"refused"` | `added` — there was no block, and now there is. `updated` — the block was stale and was rewritten in place. `unchanged` — already current, and the file was not written. `refused` — not written, and `reason` says why; the exit is unchanged by it. On a dry run, what a write would do |
| `agents.reason` | string or `null` | Why it was refused, in one line that never quotes the file. `null` otherwise |
| `plan` | object | Present only under `--dry-run`: the same run, in the shape every `--dry-run` shares (`docs/CLI.md` §1.2) — below |
| `next` | object[] | `[{ command, why }]`, the step this run left required: the project's own CLI's `upgrade` through its package manager (`bun x pithy upgrade`, with the run's own `--env` and `--migrate`) when `--packages` moved `@pithy-sh/cli` and the reconcile was left to it, otherwise `pithy migrate --env <env>` for the migrations it counted and did not run without `--migrate`. Absent otherwise — under `--dry-run`, on a failed run — and never empty (`docs/CLI.md` §1.2) |

### `plan`

`workers` is the reconcile's own report and keeps its shape; `plan` says the same run the way every other dry run says it, so an agent reading `pithy add --dry-run` reads this with the same parser. It is built from what the run already read, and adds no second reading of the project.

- **`files`** — one `edit` per file the apply would write, each with a sentence per change: every binding a Worker's `wrangler.jsonc` gains, by name, type and stanza; every key its `pithy.config.ts` gains; the Durable Object exports its entry gains; `version_metadata`; the presence room's binding and class it loses when no environment declares a room kind, and the export its entry loses with them, as an edit to the entry; each `--packages` move in its manifest; and `AGENTS.md`, `create` when the file is not there yet. No diffs: the reconcile plan names the binding and the key, and the bytes are written by the apply a dry run does not reach.
- **`notes`** — what the run would do that a file entry cannot say, and what it would refuse: the reinstall after a package move, each Worker's pending migrations by count (`--migrate` applies them; without it they are named, not run), and a required option with no default, which stops the apply.

A Worker that could not be planned, or was refused, contributes nothing to `plan`; its entry in `workers` says why.

### `packages`

| key | type | meaning |
|---|---|---|
| `packages.state` | `"read"` \| `"unavailable"` | `unavailable` when any packument would not read. Nothing was written or installed, and the run exits 1 |
| `packages.packageManager` | `"bun"` \| `"pnpm"` \| `"yarn"` \| `"npm"` | The manager detected from the lockfile, which ran the install |
| `packages.installed` | boolean | Whether the install ran. `false` on a dry run, when nothing moves, and when `unavailable` |
| `packages.reconciled` | boolean | Whether the Workers were reconciled afterwards. `false` when `@pithy-sh/cli` itself moved, and `workers` is then empty |
| `packages.moves` | array | One entry per declaration rewritten, each with `name`, `manifest` (relative to the root), `field` (`dependencies` or `devDependencies`), `from` and `to` (the ranges), and `target` (the version the new range installs) |
| `packages.held` | array | One entry per declaration whose `latest` is outside its range, each with `name`, `manifest`, `range` (the range declared: the one the run wrote when it moved that declaration on a real run, the one before it on a dry run), `installed` (the version its manifest resolves, or `null`: read after the install on a real run, before it on a dry run), `latest` (the newest release a move may land on), `reason` (`"breaking"` across a new major or a new 0.x minor \| `"outside-range"` for any other gap) and `command`, the command that moves it. Empty when nothing was held |
| `packages.leftAlone` | array | One entry per declaration not moved, each with `name`, `manifest`, `spec` and `reason` (`"not-a-registry-range"` \| `"linked"`) |
| `packages.mismatches` | array | Moves whose target is not what the install left, each with `name`, `manifest`, `expected` and `installed` (or `null`). Non-empty exits 1 |
| `packages.templates` | array | At most two sections: the target this run installs (`applied: true`) and the one only `--latest` would (`applied: false`). Empty when no template-bearing package moves |
| `packages.templates[].state` | `"checked"` \| `"unchecked"` \| `"unavailable"` | `unchecked` when nothing installed carries templates to compare from; `unavailable` when the target would not read, which exits 1 |
| `packages.templates[].package` | `"@pithy-sh/ui-react"` | The package the templates come from |
| `packages.templates[].from` | string[] | The installed versions compared from, ascending |
| `packages.templates[].to` | string \| null | The target version, or `null` when it could not be resolved |
| `packages.templates[].applied` | boolean | Whether this run installs `to` |
| `packages.templates[].files` | array | One entry per file to look at, each with `worker` (an `apps/*` Worker by its directory name, any other member by its path, and a member directly under the root as `./<dir>`), `path` (relative to the Worker), `change` (`"changed"` \| `"added"` \| `"removed"`), `copy` (`"untouched"` \| `"edited"` \| `"absent"` \| `"present"`) and, for an untouched copy, `from` — the version it is a copy of |
| `packages.uncompared` | string[] | Apps with a React Native front end, named as `files[].worker` is, whose templates the report does not compare. Absent when there are none |

### `workers[]` when a Worker was refused

A Worker whose `declinedBindings` cannot be honored carries `{"state":"refused","worker":"api","plan":{…},"code":…,"message":…,"status":…,"action":…}`. **Distinct from `unapplied`, and the distinction is the fact you need**: nothing was written, so there is no half-reconciled wiring to inspect — only a declaration to fix. `message` and `action` are the operator's own problem and remedy lines, in the shape every `pithy` error uses; `plan` is what the Worker gives up until the declaration is fixed.

It is refused on `--dry-run` too. A dry run's job is to predict the write, and this is the thing that stops it, so both tenses report it and both exit non-zero.

### `workers[]` when a Worker could not be reconciled

A Worker whose plan could not be built carries `{"state":"unplanned","worker":"api"}` and nothing else. Its `pithy.config.ts` or its `wrangler.jsonc` would not read, so nothing was established about it and nothing was written for it — and the fields a reconciled entry has would each be a claim nobody checked. It carries no reason: what a config load or a database read throws names a path, an id, or a query.

A Worker whose **apply** failed partway carries `{"state":"unapplied","worker":"api","plan":{…}}`. That is a different state on purpose, and the difference is that this Worker's files have been opened for writing: its `wrangler.jsonc` may hold part of the plan, and under `--migrate` its schema may have moved. The `plan` is what the run set out to do, not what landed — what landed is exactly what an interrupted apply cannot say.

Every *other* Worker still reports in full. A run that loses four Workers' reports to a fifth one's broken config is the report you cannot use on the day you need it. **Either state exits 1**, on the same standard `pithy doctor` holds: a Worker that was not reconciled establishes nothing, and exiting 0 around it would be a weaker gate than the failure it replaced.

### `workers[]` when `dryRun` is `true`

| key | type | meaning |
|---|---|---|
| `worker` | string | The Worker this plan targets, as its `apps/<name>` directory — what `--worker` accepts |
| `deployedAs` | string | The same Worker's deployed script name, from `wrangler.jsonc` — what the Cloudflare dashboard shows |
| `env` | string | The environment the pending-migration count was computed for |
| `perCapability` | array | Per installed, non-ejected capability: what an upgrade would add |
| `perCapability[].name` | string | The capability's short name, from its manifest |
| `perCapability[].missingBindings` | array | Required bindings absent from one or more environments' `wrangler.jsonc` stanzas |
| `perCapability[].missingBindings[].env` | string | The environment missing the binding — `dev` for the top-level stanza, else the `env.<name>` key |
| `perCapability[].missingBindings[].name` | string | The Worker env binding name the capability requires, e.g. `DB`, `SESSIONS` |
| `perCapability[].missingBindings[].type` | string | The kind of Cloudflare resource: `d1`, `kv`, `r2`, `ai`, `vectorize`, `queue`, `ratelimit`, `email`, `secret`, `workflow`, `service`, `durable_object`, `hyperdrive`, `browser`, `images`, `analytics_engine_datasets`, `pipelines`, `mtls_certificates`, `dispatch_namespaces`, `artifacts` |
| `perCapability[].missingConfigKeys` | array | Manifest config options not yet present in this capability's `pithy.config.ts` registration |
| `perCapability[].missingConfigKeys[].key` | string | The option name to add to the registration call |
| `perCapability[].missingConfigKeys[].default` | JSON value | The manifest default rendered as the option's value — a scalar, or a worked example you replace |
| `perCapability[].missingConfigKeys[].describe` | string | The option's rationale, rendered as the comment above it |
| `perCapability[].missingEntryExports` | string[] | Durable Object classes this capability binds in this Worker that the module its `main` names does not export. wrangler resolves `class_name` against that module and refuses the deploy without it. An apply writes them |
| `ejectedSkipped` | string[] | Ejected capabilities, by name. Never reconciled — ejected code no longer tracks its package |
| `declinedBindings` | object | This Worker's `declinedBindings`, resolved against what it composes. **The entries sit behind `state`**, so a declaration that would not parse cannot be read as declining nothing |
| `declinedBindings.state` | `"read"` \| `"invalid"` | Whether the declaration parsed |
| `declinedBindings.problem` | string | Present when `invalid`: what is wrong, naming the entry |
| `declinedBindings.declines` | array | Present when `read`: one entry per declined binding, sorted by name |
| `declinedBindings.declines[].state` | `"honored"` \| `"required"` \| `"undeclinable"` \| `"unrecognized"` | Whether the decline is being applied, or refused because the binding is required, refused because its kind cannot be declined (Workflow, Durable Object), or names nothing this Worker composes |
| `declinedBindings.declines[].name` | string | The binding name, as declared |
| `declinedBindings.declines[].type` | string | The kind of Cloudflare resource. Absent on `unrecognized` — nothing declares it, so there is no kind to report |
| `declinedBindings.declines[].capability` | string | The composed capability that declares the binding. Absent on `unrecognized` for the same reason |
| `declinedBindings.declines[].reason` | string | The reason written in `pithy.config.ts` |
| `declinedBindings.declines[].stillPresentIn` | string[] | Present when `honored`: environments whose stanza still carries the binding, written by an upgrade that ran before the decline. Declining stops it coming back; it never deletes what is there |
| `generatedValues` | object | Generated binding values this Worker holds that the current kit would derive differently, with each `pinnedBindings` entry resolved. **Report-only in both commands**: an upgrade writes a binding it finds missing and never rewrites one that is there, because a generated value already deployed is a live identity rather than a default. `pithy doctor` is where it is rendered |
| `generatedValues.state` | `"read"` \| `"invalid"` | Whether the `pinnedBindings` declaration parsed |
| `generatedValues.problem` | string | Present when `invalid`: what is wrong, naming the entry |
| `generatedValues.drift` | array | Present when `read`: one entry per binding, `actual` and `expected`, sorted by binding name. A `namespace_id` is derived per environment, so one limiter can have an entry for each. Empty when the project has no name to derive from. Empty is the ordinary case |
| `generatedValues.drift[].name` | string | The binding whose entry holds the value |
| `generatedValues.drift[].type` | string | The kind of Cloudflare resource, on `missingBindings[].type`'s scale |
| `generatedValues.drift[].field` | string | The wrangler field, spelled the way wrangler spells it — `namespace_id` |
| `generatedValues.drift[].expected` | string | What the kit would write for this binding today in the environments `envs` lists |
| `generatedValues.drift[].actual` | string | What this Worker's `wrangler.jsonc` carries instead |
| `generatedValues.drift[].envs` | string[] | Environments whose stanza carries `actual` where the kit would write `expected` — `dev` for the top-level one, else the `env.<name>` key |
| `generatedValues.drift[].pinnedReason` | string \| null | The reason written in `pinnedBindings`, or `null` where this binding is not named there |
| `generatedValues.stalePins` | array | Present when `read`: pins whose binding holds exactly what the kit would write, or which name nothing this Worker composes. Each carries its `name` and `reason`. Empty when the project has no name, since nothing can be compared. Reported, never fatal |
| `ledger` | object | What `env`'s databases have applied against what this Worker declares. **The counts sit behind `state`**, so a sum taken over some of the databases cannot be read as a sum over all of them |
| `ledger.state` | `"read"` \| `"partial"` \| `"unavailable"` | Whether every database in scope answered, some did, or none did |
| `ledger.pending` | integer | Unapplied migrations for `env` across this Worker's databases. Applied only with `--migrate`. Present on `read` alone |
| `ledger.undeclared` | array | Migrations `env`'s databases have applied that this Worker no longer declares — the direction a pending count is blind to. Report-only. Present on `read` alone |
| `ledger.counted` | object | The same two fields, over the databases that answered. Present on `partial` alone, and spelled differently there on purpose: it is a sum with a known hole in it |
| `ledger.unreadable` | array | Every database whose ledger could not be read, each with its `database` and `binding`. Present and non-empty on `partial` alone. It carries no reason — what a D1 read throws names an id or a query |
| `entitlements` | object | Whether this Worker gates a route on an entitlement while nothing it composes provides one — and whether the scan ran at all. Report-only |
| `entitlements.state` | `"read"` \| `"unavailable"` | Whether the Worker's source tree was scanned |
| `entitlements.gates` | string[] | The gating source files, relative to the Worker's directory. Empty means no gap. Present on `read` alone, so an all-clear and an unread tree cannot be confused |
| `missingVersionMetadata` | boolean | Whether this Worker's `wrangler.jsonc` lacks the `version_metadata` binding named `CF_VERSION_METADATA` |
| `strayPresenceRooms` | boolean | Whether this Worker binds `PRESENCE_ROOMS` to `PresenceRoom` while no environment's composition declares a room kind. An apply removes the binding, retires the class with a `deleted_classes` migration and removes its entry export. Absent from a plan an older CLI built |

### `workers[]` when `dryRun` is `false`

| key | type | meaning |
|---|---|---|
| `worker` | string | The Worker this apply targeted, as its `apps/<name>` directory — what `--worker` accepts |
| `deployedAs` | string | The same Worker's deployed script name, from `wrangler.jsonc` — what the Cloudflare dashboard shows |
| `perCapability` | array | Per capability that **changed**. A capability with nothing added does not appear |
| `perCapability[].name` | string | The capability's short name |
| `perCapability[].addedBindings` | array | The bindings written into `wrangler.jsonc` for this capability, same shape as `missingBindings` above |
| `perCapability[].addedBindings[].env` | string | The environment stanza the binding was written into |
| `perCapability[].addedBindings[].name` | string | The binding name that was written |
| `perCapability[].addedBindings[].type` | string | The kind of Cloudflare resource it refers to |
| `perCapability[].addedConfigKeys` | string[] | The config option keys inserted into this capability's registration. Keys only, not the rendered values |
| `ejectedSkipped` | string[] | Ejected capabilities, by name — reported, never touched |
| `migrated` | boolean | Whether the migration step ran. True only when `--migrate` was passed |
| `migrations` | array | The per-database migration runs when `migrated`; empty otherwise |
| `migrations[].database` | string | The database name — a capability's `databases` key |
| `migrations[].binding` | string | The D1 binding it resolves to in this Worker's `wrangler.jsonc` |
| `migrations[].results` | array | The migrations this Worker's capabilities contributed, and how each fared |
| `migrations[].results[].migrationName` | string | The migration's namespaced name |
| `migrations[].results[].direction` | `"Up" \| "Down"` | The direction it was executed in |
| `migrations[].results[].status` | `"Success" \| "Error" \| "NotExecuted"` | `NotExecuted` means an earlier migration failed |
| `migrations[].sharedWith` | string[] | The other Workers bound to this same physical D1. Present only when a database is shared |
| `addedVersionMetadata` | boolean | Whether this run added the `version_metadata` binding the Worker was missing |
| `addedEntryExports` | string[] | The Durable Object classes this run exported from the Worker's entry. Empty when the entry already carried them |
| `retiredPresenceRooms` | boolean | Whether this run took the presence room's binding and entry export out of a Worker that declares no room kind, and retired its class. Absent from a report an older CLI built |

**The two shapes differ in what a run produced, never in how it names the Worker.** `worker` and `deployedAs` are in both, carrying the same two strings, because `workers` is one array and `dryRun` is what says which shape fills it — a key present on one side and absent on the other would mean a consumer that worked under `--dry-run` read `undefined` on the run that actually wrote something. The applied entry used to drop `deployedAs`; it does not now.

## Errors

Each one is a `PithyError`: the problem, then the action. Under `--json` it is a single `{"error":{…}}` line on stderr, with `exit`, `retryable` and, where the cause is known, `fix`, and the process exits by its kind — 2 for a call to fix, 3 for something to set up first, 4 to retry, 5 for a person (`docs/CLI.md` §3.8).

**An environment that does not exist.** Validated at the flag, before anything is read.

```
$ pithy upgrade --env production
"production" is not an environment name in Pithy.
Use `prod`.
```

**A `--worker` that names nothing.**

```
$ pithy upgrade --worker nope
No worker named "nope".
Run pithy worker list to see this project's workers. Known: replay-board.
```

**A Worker config that will not load.** A `pithy.config.ts` that cannot be imported fails the whole run. The refusal names the import that did not resolve, or the file and line that would not compile, which may be a module the config imports; TypeScript that Node's type stripping refuses is named with its construct and the rewrite. That is the Worker *set* failing to resolve — the fan-out's input, not one of its contributors, so there is nothing left to report per Worker. A failure while a Worker is being **planned or applied** is the other thing entirely: it costs that Worker its entry (`state` above) and every other Worker still reports.

```
$ pithy upgrade
Could not load apps/board/pithy.config.ts.
"@pithy-sh/core" is not installed. Install the project's dependencies (bun install), or correct that import.
```

**`--migrate` on a project with no `name`.** Resolved before any Worker is reconciled, so nothing is written.

## Examples

See what an upgrade would do, and write nothing.

```
$ pithy upgrade --dry-run
board:
  Nothing to upgrade.
Dry run. Nothing written.
```

A project with two Workers reports both. Every Worker in scope appears, including one with nothing to do — the run covered it, and silence would read as "skipped".

```
$ pithy upgrade --dry-run
deck:
  Nothing to upgrade.
tally:
  Nothing to upgrade.
Dry run. Nothing written.
```

Reconcile, then apply what is pending.

```
$ pithy upgrade --migrate --env staging
```

Narrow to one Worker.

```
$ pithy upgrade --worker deck
```

Move every `@pithy-sh/*` dependency within its range, then reconcile. Add `--latest` to cross the boundaries it held.

```
$ pithy upgrade --packages
$ pithy upgrade --packages --latest
```
