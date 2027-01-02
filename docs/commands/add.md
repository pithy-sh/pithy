# pithy add

_The site renders this for readers: [pithy.sh/docs/cli/commands/add](https://pithy.sh/docs/cli/commands/add). This page is the specification it renders — `packages/cli/src/commands/doctorDocs.test.ts` holds the code to it — so it stays here._

Install a capability, wire it into one Worker's config and bindings, and run that Worker's dev migrations.

## Synopsis

```
pithy add <capability> [--worker <name>] [--with-prerequisites] [--set key=value]… [--eject [--force]] [--dry-run] [--json]
pithy add mcp --floor <floor> [--worker <name>] [--with-prerequisites] [--dry-run] [--json]
pithy add --list [--json]
```

## Flags

| Flag | Type | Default | Meaning |
|---|---|---|---|
| `<capability>` | positional | — | The capability name, e.g. `auth`. Optional only because `--list` runs without one |
| `--list` | boolean | `false` | List the capabilities you can add, with the installed ones marked. Wires nothing |
| `--worker <name>` | string | — | Which Worker to wire it into (`apps/<name>`). Optional in a single-Worker project |
| `--set key=value` | string | — | Override one of the capability's config options. Repeatable |
| `--floor <floor>` | string | — | With `mcp`, who may connect an agent at all: `signed-in`, `power:<name>` or `entitlement:<name>`. The same as `--set floor=<floor>` |
| `--eject` | boolean | `false` | Copy the capability's source into your repo and repoint the wiring at it |
| `--force` | boolean | `false` | With `--eject`, overwrite an existing local copy. Discards your edits |
| `--with-prerequisites` | boolean | `false` | Compose the capabilities this one requires, if this Worker does not compose them yet |
| `--dry-run` | boolean | `false` | Show the plan and write nothing. Installs nothing, migrates nothing, mints nothing |
| `--json` | boolean | `false` | Machine-readable output |

## What it does

One capability, one Worker, in this order.

**Install the package.** The package name comes from the catalog, never from interpolating the capability name — `controlplane` ships inside `@pithy-sh/core` and `mcp` inside `@pithy-sh/auth`, so `@pithy-sh/controlplane` and `@pithy-sh/mcp` are packages that have never existed. The project's own package manager runs the install, detected from its lockfile: `bun.lock`, `pnpm-lock.yaml`, `yarn.lock`, `package-lock.json`, npm when there is none. It runs in the Worker's own directory when that Worker is a workspace member with a `package.json` — every scaffolded Worker is — so the dependency is declared in `apps/<worker>/package.json`, sorted, and the root `package.json` is untouched; a Worker that is not a member installs at the project root. A `@pithy-sh/*` package a linked checkout already provides, in the Worker's `node_modules` or the root's, is skipped, and nothing then declares it in a `package.json`. A cold install can take minutes with nothing to show for it, so it is named as it starts, in the manager's own words: `▸ Running bun add @pithy-sh/auth...`. `--json` prints none of it.

**Read the real manifest.** `node_modules/@pithy-sh/<pkg>/pithy.manifest.json`, validated — or, for a capability that shares its package with another, its own file beside it: `mcp`'s is `@pithy-sh/auth/pithy.mcp.manifest.json`. It is found the way Node resolves it from the Worker: the Worker's own `node_modules` first, then up to the project root, never above it. What the package says it needs is what gets wired — the catalog is a discovery list, not the contract.

**Resolve what it composes against.** A manifest's `peerCapabilities` are the capabilities this one reads a seam of: `auth` declares `secrets` and `email`, `email` declares `secrets`, and `payments`, `support`, `storage`, `media` and `turnstile` all declare `secrets`. They are not advice. `createBackend` refuses to assemble a capability without them — `Capability "auth" requires the "secrets" capability, which is not composed` — so a Worker missing one does not start at all.

They are a **graph**, not a list, and they are composed deepest first. `secrets` before `email`, because `email` reads a secret at boot; `email` before `auth`. The order comes from walking the declarations, never from the order a manifest happens to write them in.

Each one is a real `pithy add`: its package installed, its config and bindings written, its dev secrets minted, its own `capability/added` audit event to the same inert emitter as the add that pulled it in. Their config options take manifest defaults — you asked for one capability, not for an interview about three — and `pithy add email --set …` afterwards edits the same registration.

**What decides whether they are composed at all** is what the run can be asked:

- **A terminal.** One question, for the whole cascade: `auth requires secrets, email. Compose them too?` A nested prerequisite is never asked about again — one intent, one question. Declining refuses the run.
- **`--with-prerequisites`.** Composes them without asking. The deterministic answer, and the one to put in a script.
- **Anything else** — `--json`, `--no-input`, `PITHY_NONINTERACTIVE=1`, no TTY, an agent — is **refused** `input/required` with `"flag": "--with-prerequisites"`, exit 2, naming the exact commands in the order they must run. Declining at the prompt is a different refusal, `validation/invalid_input`: somebody was asked and said no. Nothing is wired: an install has happened, because that is how the manifest was readable, and the config is untouched.

```
$ pithy add auth --json
{"error":{"code":"input/required","status":400,"flag":"--with-prerequisites","message":"auth requires secrets and email, which board does not compose.","action":"Run `pithy add auth --worker board --with-prerequisites --json`, or compose them first: `pithy add secrets --worker board --json`, then `pithy add email --worker board --json`.","exit":2,"retryable":false,"fix":"pithy add auth --worker board --with-prerequisites --json"}}
```

Composing something nobody asked for is not a thing to do behind an adopter's back. Reporting `Done.` on a project that cannot boot is worse. A prompt where there is someone to ask and a flag where there is not is how the rest of this CLI settles that (§`--worker`, `pithy init`'s domains).

**Wire that Worker.** `apps/<name>/pithy.config.ts` gains the import and the registration call; `apps/<name>/wrangler.jsonc` gains the manifest's required bindings, in every environment stanza the file declares, plus any Durable Object class migrations; and the module that Worker's `main` names gains an `export { <Class> } from "…";` for every Durable Object class it now binds. Handler source stays in the package. Only the thin registration lands in your repo.

Every binding whose entry `add` can complete offline is written: `d1_databases`, `kv_namespaces`, `r2_buckets`, `ai`, `durable_objects`, `ratelimits`, `workflows`, `queues.producers` and `queues.consumers`, `send_email` and `artifacts`, plus seven kinds the kit writes and never provisions — `hyperdrive`, `browser`, `images`, `analytics_engine_datasets`, `pipelines`, `mtls_certificates` and `dispatch_namespaces`. A few are worth a sentence each.

A **rate limiter** is a policy, not a resource — nothing exists behind it in your account. It is written at **100 requests per 60 seconds, per client IP**, which is a flood guard rather than a product rule. Its `namespace_id` is derived for this project, environment, Worker and binding ([NAMING.md](../NAMING.md)). Tune the limit in `wrangler.jsonc`; `add` never rewrites an entry you have changed. A re-run over a Worker that already has every binding leaves `wrangler.jsonc` byte-identical, and a run that does add one keeps the file's comments, indentation, object layout and trailing commas; an array is laid out the way Biome prints it. Cloudflare accepts a `period` of `10` or `60` and nothing else.

A **route's own rate limit** is written too. After wiring, `add` runs the rate-limit half of [`pithy worker sync`](worker.md) over the Worker: each policy a route it now composes declares with `describeRoute({ rateLimit })` gets its `ROUTE_RATE_LIMIT_<limit>_PER_<period>S` limiter in every stanza and in `vitest.workers.config.ts`, a `ROUTE_RATE_LIMIT_…` entry no route declares any more is taken out, and `notes` names what was written ([`docs/CLI.md`](../CLI.md) §3.6, "Limiting a route"). A Worker whose config does not compose yet is left as it is, for `pithy worker sync` to write once it does.

A **Durable Object** is two halves, and only one of them is config. The `durable_objects.bindings` entry names a `class_name`, and wrangler resolves that name against the module `main` names — a Worker whose entry does not export the class is refused at deploy with *Your Worker depends on the following Durable Objects, which are not exported in your entrypoint file*. So `add` writes the export too, under a comment saying what the block is. Delete a line from it and the Worker stops deploying; `pithy remove` takes it back out. A class the entry already exports, however you wrote it, is left alone.

A **Workflow** entry names the capability's host Worker across scripts — `<project>-<env>-<capability>-<job>` running in `<project>-<env>-<capability>` — so it is complete before that host exists, and `wrangler dev` binds it either way. A Worker that owns a binding the host binds, such as `DB`, gets its own host instead, and the entry names it: `<project>-<env>-<worker>---<capability>-<job>` running in `<project>-<env>-<worker>---<capability>` ([NAMING.md](../NAMING.md#a-workers-own-kit-hosts)). The host itself is deployed by `pithy <capability> provision`, which `notes` says.

A **D1** entry names the database `pithy provision` creates, `<project>-<env>-<binding>`, and a binding the Worker lists in `ownBindings` gets the Worker's own name instead ([NAMING.md](../NAMING.md#shared-by-default-owned-when-a-worker-says-so)). An owned entry in the top-level stanza also carries a `database_id` of its own, so local dev keeps it apart from the shared database.

A **queue** producer names the queue `pithy provision` creates, under the same rule: `<project>-<env>-<binding>` ([NAMING.md](../NAMING.md)). So the entry is complete before the queue exists. A queue the capability also consumes gets a `queues.consumers` entry beside its producer, carrying the capability's `max_retries`, `max_batch_size` and `dead_letter_queue`, the dead-letter queue named by the same rule. A consuming queue counts as bound only when both entries are there: a producer with no consumer is a queue that fills and is never read, so `pithy upgrade` reports it missing and writes the consumer.

A **`send_email`** entry carries the binding name and nothing else. Where an environment's mail may go — `destination_address`, `allowed_destination_addresses` — is yours to state, per environment.

An **`artifacts`** entry names this environment's namespace of repositories, `<project>-<env>` ([NAMING.md](../NAMING.md)), so it is complete before any repo exists. There is nothing to create: Cloudflare makes the namespace on its first repo. With no project name resolved there is no namespace to name, and the entry is skipped with the reason rather than half-written.

The **seven written-only kinds** take a binding name and, where wrangler requires one, the account-level resource the binding declares as `target`: a Hyperdrive config's `id`, a pipeline's `stream`, an mTLS `certificate_id`, a dispatch `namespace`, and optionally an Analytics Engine `dataset`. Pithy writes the entry. You create the resource. `browser` and `images` are one per Worker, like `ai`, so one already bound under another name is left alone and reported.

What is left out is left out because wrangler would refuse the file: a `vectorize` entry needs the `index_name` provisioning mints, and a `secret` has no array in `wrangler.jsonc` at all. Those come back in `notes`.

**Write the Workers test bindings.** The project-root `vitest.workers.config.ts` runs every Worker's `*.workers.test.ts`, and the first request through a Worker's `fetch` checks every binding its composition requires. So `add` also writes the test bindings the capability's manifest declares into that file's `miniflare` options: a D1, KV namespace or R2 bucket by name, a rate limiter at its declared limit with a test-only `namespace_id` derived from its binding name (`AUTH_RATE_LIMITER: { namespace_id: "3093", simple: { limit: 100, period: 60 } }`, which Miniflare refuses without the id), and a value as a call to a function from the capability's own test utilities — `pithy add secrets` writes `SECRETS` into `d1Databases` and `SECRETS_ENCRYPTION_KEYS: devEncryptionKeys()` into `bindings`, with the import from `@pithy-sh/secrets/src/test-utils/devEncryptionKeys`. That config loads from the project root, and under a package manager that does not hoist (Bun's isolated linker, pnpm) the root resolves only what its own `package.json` declares, so a package the config imports that the root does not declare becomes a root `devDependency`, sorted, at the range a workspace member declares it at, and `add` runs `<pm> install` at the root to bring the lockfile in step. The Worker keeps its runtime dependency. A package no member declares has no range to write and is left for [`pithy doctor`](doctor.md) to name. A binding already there is left as you wrote it, and a re-run writes nothing, with one repair: a rate limiter stated without a `namespace_id` gets that id, and nothing else in its entry or the file changes. That id names a test-only counter with no live budget behind it, so filling it in is safe here; the `namespace_id` in `wrangler.jsonc` is never rewritten. `--dry-run` shows the line. A binding no project-wide test config can provide on its own — a Durable Object or a Workflow, whose class lives in the Worker's entry, or a remote binding such as Vectorize, Workers AI or Artifacts — is named in `notes` instead, on every run: `email: vitest.workers.config.ts cannot bind EMAIL_SENDER. A Workers test that sends a request through the Worker's fetch answers 500 without it.` A config with no `miniflare` block gets a note naming the bindings to add by hand. A project with no `vitest.workers.config.ts` gets no config edit and no note about it. Either way, the same bindings are declared on the target Worker's `Cloudflare.Env` in `src/cloudflare-test.d.ts` — `SECRETS: D1Database;`, `SECRETS_ENCRYPTION_KEYS: string;` — so a test reading `env.SECRETS` typechecks; a Worker with no such file gets no declaration. A binding the manifest marks optional is written only when the Worker's config makes the capability require it, as `controlplane({ replayBackend: "kv" })` requires `CONTROL_PLANE`, so after changing such an option, run `add` again. `pithy doctor` names a composed capability whose test bindings are missing or incomplete, and [`pithy remove`](remove.md) takes them out again.

**Write a capability's local development tools.** `pithy add lakehouse` writes `@duckdb/node-api` and `kysely-duckdb` into the root `package.json` as `devDependencies`, sorted, at the ranges the installed `@pithy-sh/basin` declares, and runs `<pm> install` at the root to bring the lockfile in step. `pithy dev` runs each lakehouse on DuckDB in its supervisor, never in a Worker, so they are the project's dev tools and never a Worker's dependencies. A package the project already declares, at any range, is left as it is, and a re-run writes nothing. `notes` names what was added. Without them `pithy dev` refuses, naming the install command, and [`pithy doctor`](doctor.md) reports them.

**Scaffold the config options.** Values come from `--set` first, then from a prompt when a human is attached. An option whose default is an object or an array is left as the manifest scaffolds it — a secrets registry is not something anyone types at a prompt.

**An option with no default is required.** That is the whole declaration: a capability that states a default has an answer the kit is willing to pick, and one that states none has an answer only you can give. A prompt asks it with nothing to accept by pressing enter, and a run with no human is refused `input/required` unless it carries `--set key=value` — `"flag": "--set"`, with every `key=value` the first unanswered option takes in `choices`. `payments.billingSubject` is the first — whether an entitlement is held by a person or a company, which lands in a column and a UNIQUE index — and nothing guesses it. An option that also states its choices is asked as a list, and `--set` refuses anything outside them.

**`pithy add mcp` takes a floor.** `mcp` lets your users' agents use the app as them ([AGENT-ACCESS.md §4](../AGENT-ACCESS.md)), and composing it means choosing who may connect one at all. There is no default. `--floor signed-in` admits every signed-in user, `--floor power:<name>` only a caller whose role holds that power, and `--floor entitlement:<name>` only a caller holding that entitlement; they are written as `floor: "signed-in"`, `floor: { power: "<name>" }` and `floor: { entitlement: "<name>" }`. `mcp` requires `auth`, so a Worker that does not compose it is refused naming `pithy add auth`, as any prerequisite is. Its `database` is the one auth's registration names, `DB` when it names none, because the provider's tables live beside auth's. A config that already composes an OAuth provider into auth is refused, naming `oauthProvider()` to remove: `mcp` composes the one its endpoint uses. Its notes name what follows — `pithy ui add` for the consent and connected-applications screens, and `describeRoute({ operation, tool })` to make a route a tool.

**Eject, if asked.** Before the migrations, because eject repoints the config import at the local copy and promotes the capability's runtime dependencies into the Worker — an install run where the package's own install ran, so they land in `apps/<worker>/package.json` — and the migrate step has to load the config with everything it imports present. That install is named as it starts, the same way.

**Run that Worker's dev migrations.** The config is re-read after wiring, so the migration that just arrived is in the registry. Local Miniflare state lives at the project root, shared with `wrangler dev`. Each database and migration is named as it starts, as `pithy migrate` names them. `--json` prints none of it.

**Bootstrap what is left.** Dev-only values a capability needs to boot — the master key `pithy add secrets` mints, the session secret `auth` needs — land in `$PITHY_CONFIG_DIR/<project>/secrets.jsonc`, outside every checkout. What only a provision command can supply comes back as a note instead.

**`pithy add audit` offers a privacy declaration, once, at a terminal.** *Declare the privacy classes this project handles too?* — asked only when the root `pithy.config.ts` declares none, and defaulting to no. Yes runs [`pithy privacy enable`](privacy.md), which asks which classes. No leaves the project as it was. An audit trail records who touched what, and a declaration says what there is to touch, so each command offers the other. `--json` and a run that cannot ask are never offered anything.

`add` runs against no Cloudflare account. It writes config and local D1 only. Bindings whose resources live in the account (`pithy storage provision`, `pithy secrets provision`, `pithy vector provision`) are named in `notes` rather than created here. It emits `capability/added` at `info` severity, on success and on failure alike, but against `dev`, whose emitter is inert: an add changes nothing shared, so nothing is recorded, and no Cloudflare credentials are read for it. A shell exporting another account's credentials therefore does not refuse an `add`.

**The project needs a `name`.** It leads every resource name `add` proposes, and it claims the database the closing dev migration writes to. A project without one is told to set it before anything is installed, rather than left half-configured around an unowned database.

**Which Worker.** `--worker` names it. A single-Worker project needs no ceremony. A project with several never guesses: it prompts a human, and fails `input/required` for anyone else, naming `--worker` and every Worker in `choices` — an agent driving `--json`, `--no-input` or `PITHY_NONINTERACTIVE=1` is told what to pass rather than hanging on a question it cannot answer.

**`--dry-run` is the add, made in a copy.** The whole flow above runs — the same prerequisite refusal, the same required options, the same config, binding, entry, seam, test-binding and manifest writes — against a private copy of the project under the system temporary directory, and the plan is what changed there: each file with its diff, so the bytes a person reviews are the bytes the add writes. The copy is gone before the command exits. Five steps are not made, and the plan says what each would do instead: the install declares the package in the copy at `^<installed>` in the `package.json` it would run against — the Worker's own for a workspace member, the root's otherwise — and is named there, with the command it would run, when that changes the declaration. A package already declared at that range is no edit, but the real install still runs, and it names no version: a release newer than the installed one moves the declaration and the lockfile to it. A dry run reads no registry, so it names that install as a step, with the condition under which it changes the two files; the dev migrations are a note, because which are pending is known only once the wiring is on disk; the dev secrets the add would mint are listed under `secrets`, without a value; an `--eject` copy is one directory created rather than a diff of every file in the package, and its dependency install is named only when it would change a declaration; and the root install after a test binding's import was declared at the root is named on the root `package.json`. No account is reached and nothing is audited.

**A plan names only the files the add would change.** A step that would leave a file as it is plans no edit, so the dry run and the real run agree file by file. On a Worker whose `pithy.config.ts` already registers the capability, both say `<capability> is already wired into <worker>.` in place of `Would wire …` and `Wired …`, and the plan lists only what would still change: a binding the config has since lost, or a declaration at another range. The install that still runs is named under it as a step.

The manifest has to be installed, because it is what says what a capability wires and installing it is the one step a plan cannot make in a copy. A capability that is not installed is refused, exit 3, naming the install command.

Idempotent. A second `pithy add auth` wires nothing new, and says `auth is already wired into <worker>.` Its install still runs, so a release of the package newer than the one installed moves the declaration and the lockfile to it. Adding the same capability to a second Worker runs that Worker's own install, declaring the package in its own `package.json`, and writes its config and bindings.

## `--json`

One line, one object. Two shapes: one for `--list`, one for an add — real, or under `--dry-run` planned.

### `pithy add --list --json`

```
$ pithy add --list --json
{"command":"add","schemaVersion":2,"capabilities":[{"name":"auth","package":"@pithy-sh/auth","requires":["secrets","email"],"whenToEnable":"Authentication and session management.","installed":false},{"name":"mcp","package":"@pithy-sh/auth","requires":["auth"],"whenToEnable":"Let your users' agents use your app as them. …","installed":false}, …],"manifestFaults":[]}
```

| key | type | meaning |
|---|---|---|
| `command` | `"add"` | The command that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `capabilities` | array | The built-in catalog, in catalog order, each entry tagged with whether this project has it installed |
| `capabilities[].name` | string | The capability name — the `pithy add <name>` argument |
| `capabilities[].package` | string | The npm package it ships in. `@pithy-sh/<name>` for all but `controlplane`, which ships inside `@pithy-sh/core`, and `mcp`, which ships inside `@pithy-sh/auth` |
| `capabilities[].requires` | string[] | The capabilities it requires, which `--with-prerequisites` composes first. Empty when it requires none |
| `capabilities[].whenToEnable` | string | One-line rationale: why a project would enable this |
| `capabilities[].installed` | boolean | Whether a `node_modules/@pithy-sh` in this project — the root's or any workspace member's — holds a usable manifest for it |
| `manifestFaults` | array | Installed packages shipping a manifest that is present and unusable. Empty on a healthy install |
| `manifestFaults[].package` | string | The package the manifest was read from, as an adopter names it: `@pithy-sh/audit` |
| `manifestFaults[].file` | string | The manifest file within that package: `pithy.manifest.json`, or a companion such as `pithy.mcp.manifest.json` |
| `manifestFaults[].reason` | string | Why it could not be used — the schema's refusal text, or the errno where the file would not open |

A faulted package is reported rather than refused: one broken manifest must not cost you the other fifteen entries. In human output the faults go to stderr; the listing still goes to stdout.

### `pithy add <capability> --json`

```
$ pithy add secrets --json
{"command":"add","schemaVersion":2,"capability":"secrets","worker":"board","deployedAs":"replay-board","package":"@pithy-sh/secrets","packageManager":"npm","alreadyWired":false,"databases":[{"database":"app","binding":"DB","results":[{"migrationName":"0300_auth_0001_init","direction":"Up","status":"Success"}]}],"kvNamespaces":[],"notes":["SECRETS_STORE_ID is not recorded, and there are no Cloudflare credentials to resolve it with. Export CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN for this project's account, then run `pithy add secrets --worker board --json` again.", …]}
```

| key | type | meaning |
|---|---|---|
| `command` | `"add"` | The command that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `dryRun` | boolean | Whether this was `--dry-run`. Nothing was written when it is `true`, and every other key is what the add would report |
| `capability` | string | The capability's name, taken from the manifest rather than from the argument |
| `worker` | string | The `apps/` directory that was wired. What `--worker` accepts, and what every path in this payload is relative to |
| `deployedAs` | string | The same Worker's deployed script name, from `wrangler.jsonc`. What the Cloudflare dashboard shows |
| `package` | string | The npm package the capability ships in |
| `packageManager` | `"npm" \| "pnpm" \| "yarn" \| "bun"` | The project's package manager, detected from its lockfile. Reported whether or not an install ran — it is a fact about the project, not a record of a spawn |
| `alreadyWired` | boolean | Whether the Worker's `pithy.config.ts` registered the capability before this add. When `true` nothing new is wired, and under `--dry-run` `plan.files` lists only what would still change — empty when nothing would |
| `databases` | array | The dev migration run, one entry per database this Worker's registry touched. Empty under `--dry-run`, which runs none |
| `databases[].database` | string | The database name — a capability's `databases` key |
| `databases[].binding` | string | The D1 binding it resolves to in this Worker's `wrangler.jsonc` |
| `databases[].results` | array | The migrations this Worker's capabilities contributed, and how each fared |
| `databases[].results[].migrationName` | string | The migration's namespaced name, e.g. `0300_auth_0001_init` |
| `databases[].results[].direction` | `"Up" \| "Down"` | The direction it was executed in |
| `databases[].results[].status` | `"Success" \| "Error" \| "NotExecuted"` | `NotExecuted` means an earlier migration failed |
| `databases[].sharedWith` | string[] | The other Workers bound to this same physical D1. Present only when a database is shared |
| `kvNamespaces` | array | KV namespace titles to create, one per environment that gained the binding. Reported rather than written, because a `kv_namespaces` entry has no title field — the name can only land in the account. D1's proposal goes into `wrangler.jsonc` as `database_name` |
| `kvNamespaces[].binding` | string | The Worker env binding the name is proposed for, e.g. `SESSIONS` |
| `kvNamespaces[].env` | string | The environment whose stanza declares it — `dev` for the top-level one |
| `kvNamespaces[].name` | string | The proposed resource name, `<project>-<env>-<binding>`, or the Worker's own for a binding it lists in `ownBindings` |
| `notes` | string[] | What `add` finished off-config, what only a provision command can supply, and each test binding `vitest.workers.config.ts` cannot hold. One line each, in order — a prerequisite's notes come first, so the dev master key `pithy add secrets` mints is never swallowed. A line starting `<capability>: vitest.workers.config.ts cannot bind` asks for no command: it names a Durable Object, Workflow or remote binding a Workers test through that Worker's `fetch` lacks, and `email`, `matchmaking`, `multiplayer`, `support`, `artifacts` and `vector` return one on every add. Empty for a capability every one of whose bindings `add` writes into both `wrangler.jsonc` and the Workers test config |
| `prerequisites` | string[] | The capabilities composed on the way to this one, in the order composed — deepest first. Empty when it declares none, and empty on a re-run into a Worker that already composes them |
| `eject` | object | Present only when `--eject` ran |
| `eject.capability` | string | The capability that was forked |
| `eject.path` | string | The Worker-relative directory the source was copied into, `capabilities/<cap>` |
| `eject.promotedDependencies` | string[] | The `name@version` dependencies promoted into your project. Workspace-internal ones are excluded |
| `eject.forced` | boolean | Whether an existing local copy was overwritten (`--force`) |
| `plan` | object | Present only under `--dry-run`: what the add would write, in the shape every `--dry-run` shares (`docs/CLI.md` §1.2). `files` carries each file's diff; `secrets` the dev secrets it would mint; `notes` the migrate it would run |
| `next` | object[] | The step this add left required, in the order to run them, and absent otherwise — never empty (`docs/CLI.md` §1.2). `pithy provision --env <env> --yes` for a declared environment a provision had readied before the add — a resource for every binding, and a D1 or KV id a provision wrote — that gained a binding without one, since deploy refuses that stanza and provisioning both creates and migrates; otherwise `pithy migrate --env <env>` for a provisioned environment with migrations it has not applied, counted from its whole ledger. A production environment gets no provision step, because its provision needs a person's `--confirm` phrase. Read only when this add applied a migration in `dev`, with credentials, and not offline. Never under `--dry-run` |
| `next[].command` | string | The command to run next, whole, as typed at a shell |
| `next[].why` | string | Why it is required, in one sentence |

`kvNamespaces` is empty when the capability needs no KV, when no project name was resolved, and on a re-run — a binding already present is left alone.

### `pithy add <capability> --dry-run --json`

```
$ pithy add audit --dry-run --json
{"command":"add","schemaVersion":2,"dryRun":true,"capability":"audit","worker":"board","deployedAs":"replay-board","package":"@pithy-sh/audit","packageManager":"bun","alreadyWired":false,"databases":[],"kvNamespaces":[],"notes":[],"prerequisites":[],"plan":{"files":[{"path":"apps/board/package.json","action":"edit","changes":["Runs bun add @pithy-sh/audit here, which also writes the lockfile."],"diff":"@@ -6,6 +6,7 @@\n …"},{"path":"apps/board/pithy.config.ts","action":"edit","changes":[],"diff":"@@ -3,3 +3,4 @@\n+import { audit } from \"@pithy-sh/audit/src/index\";\n …"},{"path":"apps/board/wrangler.jsonc","action":"edit","changes":[],"diff":"…"}],"resources":[],"deletions":[],"migrations":[],"secrets":[],"data":[],"notes":["Then applies board's pending dev migrations to the local database.","Delivers the project's dev secrets to each Worker's .dev.vars and to the local SECRETS store."]}}
```

## Errors

Each one is a `PithyError`: the problem, then the action. Under `--json` it is a single `{"error":{…}}` line on stderr, with `exit`, `retryable` and, where the cause is known, `fix`, and the process exits by its kind — 2 for a call to fix, 3 for something to set up first, 4 to retry, 5 for a person (`docs/CLI.md` §3.8).

**No capability named.**

```
$ pithy add
Name a capability to add.
Run pithy add --list to see what's available.
```

**Several Workers, none named.** The prompt is attached only when a human is attached, so this is what an agent gets.

```
$ pithy add audit --json
{"error":{"code":"input/required","status":400,"flag":"--worker","choices":["deck","tally"],"message":"This project has several workers, so which one to wire is ambiguous.","action":"Pass --worker <name>. Known: deck, tally.","exit":2,"retryable":false}}
```

**A `--worker` that names nothing.**

```
$ pithy add audit --worker nope
No worker named "nope".
Run pithy worker list to see this project's workers. Known: deck, tally.
```

**An unknown `--set` key.** The valid keys come back with it, so an agent and a human get the same correction.

```
$ pithy add auth --set nope=1
auth has no config option "nope".
Valid keys: basePath, baseURL, disableSignUp.
```

**A `--set` with no `=`.**

```
$ pithy add auth --set nope
--set expects key=value, got "nope".
Pass --set key=value.
```

**A `--set` on an option only you can write.** An option whose default is an object or an array takes more than a string.

```
$ pithy add secrets --set registry=x
secrets option "registry" is not settable from the command line.
Edit registry in the worker's pithy.config.ts — pithy add scaffolds it empty.
```

**A required option nobody answered**, in a run that cannot be asked. Exit 2, and the action names the flag and every value it takes.

```
$ pithy add payments --json
{"error":{"code":"input/required","status":400,"flag":"--set","choices":["billingSubject=user","billingSubject=organization"],"message":"payments needs a value for billingSubject, and nothing in this run names one.","action":"Pass --set billingSubject=user or --set billingSubject=organization.","exit":2,"retryable":false}}
```

**A choice whose other half is code.** Some values compose only alongside a function — `pithy add` renders JSON into `pithy.config.ts`, not behavior. Where the kit knows what that function's file looks like, it writes one: the choice is taken, a seam module is scaffolded beside it, and the Worker refuses to boot until you have finished the module.

```
$ pithy add payments --worker api --set billingSubject=organization
Wired payments into api.
app: 1 applied.
apps/api/src/billing/subject.ts is scaffolded, not written. This Worker refuses to boot until resolveSubject answers which organization a caller is acting for.
Done.
```

`pithy.config.ts` gets `billingSubject: "organization"`, an import of `resolveSubject`, and that name passed to `payments(...)`. `apps/api/src/billing/subject.ts` exports a resolver marked unimplemented.

The rule underneath it: **the scaffold is a marked absence, never a working stub.** A `resolveSubject` returning nothing would compose cleanly and then deny every entitlement gate — indistinguishable from a customer who has not paid, with a support ticket from a paying company as the first symptom. So the scaffolded resolver answers nothing at all and says so, and `@pithy-sh/payments` refuses the Worker's entrypoint while it is still in place. Your `pithy.config.ts` keeps loading, so every other `pithy` command in the project keeps working while you write it.

**Re-running is safe.** `pithy add payments --set billingSubject=organization` a second time writes nothing: the registration is already there, and a file at the seam's path is yours whatever it contains.

**A `--set` on a choice the CLI can neither write nor scaffold** is refused at the flag, naming what to do instead, rather than writing a config the kit will then refuse to load. No capability ships one today.

**`pithy add mcp` with no floor**, in a run that cannot be asked. Exit 2, and the action says what each floor admits.

```
$ pithy add mcp --json
{"error":{"code":"input/required","status":400,"flag":"--floor","choices":["signed-in","power:<name>","entitlement:<name>"],"message":"mcp needs a value for floor, and nothing in this run names one.","action":"Pass --floor signed-in, --floor power:<name> or --floor entitlement:<name>. signed-in: Every signed-in user may connect an agent. power:<name>: Only a caller whose role holds that power. entitlement:<name>: Only a caller holding that entitlement.","exit":2,"retryable":false}}
```

**`pithy add mcp` beside an OAuth provider.**

```
$ pithy add mcp --floor signed-in
auth({ plugins }) already composes an OAuth provider.
Remove oauthProvider() from auth({ plugins: [...] }) and its import, then run `pithy add mcp --worker board --set floor=signed-in` again. mcp composes the one its endpoint uses.
```

**A `--set` outside an option's choices.**

```
$ pithy add payments --set billingSubject=team
payments option "billingSubject" does not take "team".
Pass one of: user, organization.
```

**A prerequisite this Worker does not compose**, in a run that cannot be asked. Exit 2, and the commands come back in dependency order.

```
$ pithy add auth --json
{"error":{"code":"input/required","status":400,"flag":"--with-prerequisites","message":"auth requires secrets and email, which board does not compose.","action":"Run `pithy add auth --worker board --with-prerequisites --json`, or compose them first: `pithy add secrets --worker board --json`, then `pithy add email --worker board --json`.","exit":2,"retryable":false,"fix":"pithy add auth --worker board --with-prerequisites --json"}}
```

**A dry run of a capability that is not installed.** Exit 3: the plan is read from the manifest, and installing it is the one step a dry run cannot make in a copy.

```
$ pithy add auth --dry-run
@pithy-sh/auth is not installed, so there is no manifest to plan auth from.
Install it with cd apps/board && bun add @pithy-sh/auth, then run `pithy add auth --worker board --with-prerequisites --dry-run` again from the project root.
```

The install command names the Worker's directory when the Worker is a workspace member, since that is where the real add installs. Run at the root, it would declare the package there instead.

**A capability whose manifest is not there**, when the install did not run or did not land. `No capability named "<name>" is installed.` — with ``Run `pithy add <name> --worker <dir> --with-prerequisites` to install it.``, naming the Worker by its `apps/` directory and `--with-prerequisites` when the capability brings any that Worker lacks. In a project with several Workers it names one such command per Worker, joined by "or".

**A malformed manifest on the direct path.** The `--list` scan reports a fault and carries on; asking for that capability by name refuses, naming the package and the schema's own reason.

**`--eject` over an existing fork.**

```
$ pithy add audit --eject
capabilities/audit already exists.
Edit the local copy, or re-run with --force to overwrite it (discards your changes).
```

**A project with no `name`.** Thrown before the package is installed, so a nameless project is told to set one rather than left half-configured around an unowned database.

## Examples

Wire a capability into a single-Worker project.

```
$ pithy add audit
Wired audit into board.
app: 1 applied.
Done.
```

Compose a capability and everything it requires, in one command. `auth` reads `secrets` and sends through `email`, so both arrive with it — deepest first, each fully wired.

```
$ pithy add auth --with-prerequisites
Composed secrets, email into board first — auth requires them.
Wired auth into board.
app: 1 applied.
Minted a dev master key as SECRETS_ENCRYPTION_KEYS, into ~/.config/pithy/replay/secrets.jsonc. Local only, and it reaches each Worker's generated .dev.vars.
Minted a dev email-link-signing-key into ~/.config/pithy/replay/secrets.jsonc. Local only.
Minted a dev auth-session-secret into ~/.config/pithy/replay/secrets.jsonc. Local only.
Deployed environments need pithy secrets create auth-session-secret.
Done.
```

Let your users' agents in, for callers whose role holds `agents:use`.

```
$ pithy add mcp --floor power:agents:use
Wired mcp into board.
app: 1 applied.
Run pithy ui add for the agent-consent and connected-applications screens. An agent's user signs in and approves on the first, and revokes on the second.
A route is a tool only when it says so: describeRoute({ operation, tool: true }) on a GET, describeRoute({ operation, tool: { effect } }) on anything else, with the effect writes, sends, charges or deletes.
Done.
```

See what an add would change before it changes anything.

```
$ pithy add audit --dry-run
Would wire audit into board.
Would edit apps/board/package.json.
  Runs bun add @pithy-sh/audit here, which also writes the lockfile.
Would edit apps/board/pithy.config.ts.
Would edit apps/board/wrangler.jsonc.
Then applies board's pending dev migrations to the local database.
Delivers the project's dev secrets to each Worker's .dev.vars and to the local SECRETS store.
Dry run. Nothing written.
```

The same dry run on a Worker that already composes it plans no edit, and names the install that still runs.

```
$ pithy add audit --dry-run
audit is already wired into board.
Runs bun add @pithy-sh/audit for apps/board/package.json. It leaves that file and the lockfile as they are while 0.4.0 is the newest release of @pithy-sh/audit, and moves both to a newer one if it is out.
Then applies board's pending dev migrations to the local database.
Delivers the project's dev secrets to each Worker's .dev.vars and to the local SECRETS store.
Dry run. Nothing written.
```

Name the Worker in a project with several.

```
$ pithy add audit --worker deck
```

Set config options without a prompt. `--set` repeats.

```
$ pithy add auth --set basePath=/session --set disableSignUp=true
```

Fork the source and own it.

```
$ pithy add audit --eject
Wired audit into board.
Ejected audit into apps/board/capabilities/audit/. It's yours now — @pithy-sh/audit no longer upgrades it.
Promoted 4 dependencies. @pithy-sh/audit is safe to remove.
Done.
```

An ejected capability is never reconciled again — `pithy upgrade` reports it as skipped. See `docs/EJECT.md`.

See what there is.

```
$ pithy add --list
auth          Authentication and session management.
secrets       Encrypted secret storage with a worker-only master key and automatic at-rest key rotation.
…
```
