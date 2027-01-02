# Pithy CLI Specification

_The site renders this for readers: [pithy.sh/docs/cli](https://pithy.sh/docs/cli). This page is the specification it renders — `packages/cli/src/binDocs.test.ts`, `packages/cli/src/commands/doctorDocs.test.ts`, `packages/cli/src/terminal/styleDocs.test.ts` and `packages/cli/src/terminal/exitClass.test.ts` hold the code to it — so it stays here._

> The CLI is the brand's primary interface. Every command, every flag, every output line should feel like Pithy — short, deliberate, and confident. This document specifies what every command shares: the command shape, the flag conventions, the alias, the output styling, the help text, and the update notifier. What one command does is specified on its own page under [`docs/commands/`](commands/) — §1.4 indexes them. For visual identity, voice, and color tokens, see `BRAND.md`.

---

## 1. Command structure

Pithy uses a verb-noun command pattern:

```
pithy <command> [subcommand] [args] [--flags]
```

Examples:

```
pithy init
pithy add auth
pithy add leaderboard
pithy remove leaderboard
pithy dev
pithy deploy
pithy upgrade
pithy alias
pithy doctor
```

The binary is always `pithy`. The alias system (Section 3) ships a shorter shortcut, but the canonical command name never changes.

### 1.1 Standard commands

| Command | Purpose |
|---|---|
| `pithy init [--target mobile\|web\|both] [--react-native] [--app <name>]` | Scaffold a new Pithy project in the current directory. `--target` says which clients call it: `mobile` (the default) scaffolds the API alone, `web` and `both` add a React front end to the first Worker. For `mobile` and `both`, `--react-native` adds an Expo app beside the API in its own `apps/<name>`, `--app` naming it; at a terminal it is offered (see [`commands/init.md`](commands/init.md)) |
| `pithy add <capability> [--worker <name>]` | Install a capability (auth, leaderboard, storage, vector) — installs the package, wires it into **that Worker's** `apps/<name>/pithy.config.ts` and `wrangler.jsonc`, writes any Durable Object class it binds into that Worker's entry (wrangler resolves `class_name` against the module `main` names), scaffolds its **config** (you pick the mount path; handler source stays in the package), and runs its migrations. `--eject` copies the source into your repo — the only path that writes handler source (see `docs/EJECT.md`) |
| `pithy remove <capability> [--worker <name>]` | The manual, interactive inverse of `add` (and `add --eject`): unwires that Worker's config, bindings, and Durable Object exports, and uninstalls the package (or deletes the ejected source), leaving your data untouched unless you pass `--drop`. **Manual-only — `--json`, `--no-input` and `PITHY_NONINTERACTIVE=1` are rejected, exit 5** (see below) |
| `pithy worker <add\|list\|remove\|rename\|sync\|bind\|unbind>` | Manage the project's Workers under `apps/<name>/`; `apps/` is the registry every command discovers (see [`commands/dev.md`](commands/dev.md)). `rename` moves the directory and the two other places a Worker's name is stamped (see Section 6.6). `bind` and `unbind` declare a service binding from one of your Workers to another, kit Workers included (see Section 6.7). `sync` writes the Worker's **app-declared** Workflows and cron triggers, and every D1, KV, R2 and queue binding it composes, into its `wrangler.jsonc`, for every environment it declares — the app's equivalent of what `pithy <capability> provision` writes for a library capability's (see Section 6.5) |
| `pithy workflow <trigger\|list\|status>` | Start a Workflow a Worker composes by hand, app or kit capability, in a deployed `--env`, named by its `<capability>/<job>` key. `trigger` validates `--params` against the job's `params` schema before anything is sent, takes `--id` for the instance id, refuses an id the Workflow already holds, and takes the type-to-confirm phrase in production; `list` prints every job with its deployed Workflow name and schedule; `status` reports one instance's state, output and failed step (see [`commands/workflow.md`](commands/workflow.md)) |
| `pithy ui <add\|sync\|list> [--worker <name>] [--app <name>]` | `ui add react` scaffolds a front end into an existing Worker and wires it end to end — Vite, the SPA entry, the routes, the `assets` stanza, the dev command. `ui add react-native` writes an Expo app in its own `apps/<name>`, `--app` naming it, that calls the Worker. `sync` re-derives a Worker's asset routing after its capabilities change, and `sync --app` rewrites the app's generated config from its Worker; `list` reports the stubs `ui add` can scaffold (see [`commands/ui.md`](commands/ui.md) and `docs/UI.md`) |
| `pithy setup [--skip-install] [--dry-run]` | Make this checkout ready to develop, whatever state it is in: install against the lockfile, check the project, mint the local secrets the kit can mint, migrate dev, pin ports and generate each Worker's `.dev.vars`, seed an empty dev. Dev only — it never reaches a Cloudflare account — and it never starts `pithy dev` (see [`commands/setup.md`](commands/setup.md)) |
| `pithy dev [--app <name>]… [--list]` | Start the local development environment — app Workers plus each composed capability's host Worker, on per-feature ports (see [`commands/dev.md`](commands/dev.md)) |
| `pithy migrate [--worker <name>] [--binding <binding>] [--group <value>]` | Run each Worker's migration registry against an `--env`, under a named or generated group (`--rollback --group <value>` reverses that group in every database in scope, and refuses without one; retained tables refuse, and a database another environment binds is never reversed). Fans out over every Worker; Workers sharing a database migrate it once. A declared secret table that is new or changed gets its migration written and the run stops, exit 5, with nothing applied (see [`commands/migrate.md`](commands/migrate.md)) |
| `pithy seed [--worker <name>]` | Load seed/test data (same Zod schemas/codecs) for local dev or ephemeral CI — see [`commands/seed.md`](commands/seed.md) and `docs/SEED.md` |
| `pithy cloudflare <connect\|disconnect\|use>` | Sign in to Cloudflare in a browser and keep the session, so no API token is made by hand: `connect` asks for exactly the permissions this project's tokens carry, `use` binds a profile to a directory, and a repository's worktrees share its main checkout's session. In a bound directory, every command that reaches Cloudflare runs on that session; CI and an unbound directory still use an account token (see [`commands/cloudflare.md`](commands/cloudflare.md)) |
| `pithy provision <--env <name> \| --feature>` | Create an environment's own Cloudflare resources — one per binding name across every Worker, and one more for each Worker that owns the binding — write their ids into each Worker's config, and migrate. **One job, two spellings, exactly one of them required:** `--env` for an environment the project declares, `--feature` for the one this branch gets. Idempotent and adopting: a resource of the right name is taken up rather than duplicated. Every run states the file it wrote and whether that file is committed — `--env`'s ids are source in the tracked `wrangler.jsonc`, `--feature`'s are a build artifact under the already-ignored `.wrangler/`. `deploy` refuses and names this command when a binding has no id; production takes a type-to-confirm phrase that `--yes` never replaces (see [`commands/provision.md`](commands/provision.md)) |
| `pithy feature` | Feature environment lifecycle: `create` (local worktree, ports, migrate + seed), `sync` (make an existing worktree ready: its ports, then what `pithy setup` does), `destroy` (tear it all down). All three derive the feature from the checked-out branch. Its live Cloudflare environment is `pithy provision --feature`'s |
| `pithy env [--worker <name>]` | Report each Worker's deployment environments (`dev`/`staging`/`prod`), their bindings, resolved ids, and dashboard links — read-only, switches nothing |
| `pithy backup [--worker <name>] [--binding <binding>] [--output <dir>]` | Back up every D1 an `--env`'s Workers bind, one folder per database: `migrations.json` (the kit version and every applied migration), `data.sql` (rows only), `schema.sql` (what no migration makes) and `manifest.json`. FTS5 indexes, their shadow tables and the triggers that feed them are left out, found from the schema, so a database holding one backs up. A row over D1's 100,000-byte statement limit is kept, named by file and line, and the run exits 1 (see [`commands/backup.md`](commands/backup.md)) |
| `pithy restore <dir> [--worker <name>] [--binding <binding>] [--database <name>]` | Restore a backup into an empty D1: migrate, make the tables no migration owns, load the rows with every trigger out of the way, then rebuild what the backup left out — support's index through `pithy support provision`'s own code. Refuses a backup whose migrations differ from this CLI's, a database holding any table, and a backup D1 cannot take back. `--database` restores into a fresh recovery database (see [`commands/restore.md`](commands/restore.md)) |
| `pithy dashboard <connect\|rotate\|revoke-key\|revoke-trust\|disconnect\|status\|connections>` | Register, rotate, revoke, and inspect a management client's access to this project — project-wide and **per environment**, never per Worker. `connect` resolves the Worker's address and the seam's base path from the project (it prints both and where they came from; `--worker-url` overrides, and `--worker <name>` is required when a project has several Workers), runs a browser device-code flow, writes the trusted public key into your own D1, and reports connected only once a signed ping round-trips; `--public-key` registers a key you generated yourself, with no dashboard involved; `--oidc-issuer` registers a workload trust — no keypair, no dashboard, and awaiting a first call rather than connected. `revoke-key` pulls one leaked key and `revoke-trust` one trust, each leaving the connection standing; `disconnect` removes the lot. All three are local, immediate, and need nothing from the client. `connections --principal <email>` lists every connection one person authorized, across every environment, and `--revoke --reason <text>` ends them all, for when somebody leaves. Every scope a Worker grants carries a kind — `reads`, `writes`, `sends`, `charges`, `deletes` or `credentials` — declared by its capability and read from the manifest, which a management client maps its own roles onto. See `docs/CONTROL-PLANE.md` §7 and §8 |
| `pithy audit <verify\|lock>` | The audit trail's hash chain from outside the Worker. `verify <file>` checks an export from `GET {audit}/control-plane/export` offline — every link, every commitment it carries values for, every checkpoint — and names the first break with its event and position, exit 1; it needs no project, no credentials and no network. `lock --env <name>` puts an indefinite object lock on that environment's checkpoint bucket, so no checkpoint can be replaced; `pithy doctor` says whether one is in force (see [`commands/audit.md`](commands/audit.md)) |
| `pithy mcp <connect\|serve\|status\|disconnect>` | Let an AI agent administer an environment through the control-plane seam. `connect` registers the agent's own Ed25519 key (written `0600` under `<config>/keys/`) or, with `--oidc-issuer`, a workload trust for CI that needs no key, then writes a client entry running `serve --connection pithy-<project>-<env>` (`-ci` for a trust) — one entry per environment and credential kind, carrying no credential. `serve` is the stdio MCP server the client spawns: its tools are the Worker's admin routes, named `<capability>_<operation>`, offered only where the connection's grant reaches, every call scoped, verified and audited by the Worker (see [`commands/mcp.md`](commands/mcp.md), [`AGENT-ACCESS.md` §3](AGENT-ACCESS.md)) |
| `pithy deploy` | Deploy to Cloudflare Workers. A Worker carrying a UI builds it first — its manifest's `ui.build`, then `wrangler deploy` (see [`commands/ui.md`](commands/ui.md)) |
| `pithy contract [--worker <name>] [--out <dir>] [--env <name>]` | Write each Worker's OpenAPI document, read off the app it composes: every route's parameters, body, responses and verification, with every field's description. A Worker that serves a socket gets an AsyncAPI document beside it, with every frame. A client in any language generates its calls from them (see [`commands/contract.md`](commands/contract.md)) |
| `pithy upgrade [--worker <name>]` | Reconcile package-served capabilities with current manifests, per Worker — **skips ejected capabilities** (a forked, local-import capability is never reconciled) |
| `pithy alias` | Install or remove the shell shortcut (see Section 3) |
| `pithy completion [shell]` | Install tab completion for `pithy` into the rc file `pithy alias` uses, or print one shell's script: bash, zsh, fish or PowerShell. Commands, flags, and the values the project knows complete from the installed binary, offline (see [`commands/completion.md`](commands/completion.md)) |
| `pithy docs <connect\|disconnect\|status>` | Point your AI coding agent at the Pithy documentation server — writes the `pithy` MCP entry into whichever of ten clients this machine has (Claude Code, Cursor, VS Code, Codex, Zed, Goose, …), merging into each tool's own file and leaving every other server in it alone. `--scope project` commits it for the team, `--scope user` follows you; a file it cannot parse is refused with the snippet to paste, never rewritten. No credential is written or read — the client runs the OAuth flow (see [`commands/docs.md`](commands/docs.md)) |
| `pithy doctor [--worker <name>]` | Report toolchain state and update status, plus — inside a project — each Worker's config, binding, and migration health (exits non-zero when any Worker fails a check, so CI can gate on it) |
| `pithy schema [command…] --json` | Describe the installed CLI as JSON, for an agent to build a call from: every command's positionals and flags with their types, defaults, values and aliases, the rules over several flags, the JSON Schema of its `--json` payload and of the error line, and whether it mutates, is idempotent and needs the network. With no command, the whole tree plus the global flags, environment variables, exit codes and error codes. Served from the binary, so it answers for the version installed — `docs/catalog.generated.json` is a projection of the same walk (see [`commands/schema.md`](commands/schema.md)) |
| `pithy --help` / `pithy -h` | Show help for any command |
| `pithy --version` / `pithy -v` | Print the installed version |

**Every Worker lives in `apps/<name>/`, and owns its own config.** There is no root Worker. A Worker's `apps/<name>/pithy.config.ts` declares `{ capabilities, app }` — what *that* Worker is made of — because everything capabilities drive is per-Worker: the composed route tree, the `requiredBindings` written into that Worker's `wrangler.jsonc`, and Durable Object class migrations, which register a class against a specific script. The **root** `pithy.config.ts` carries only what cannot be per-Worker: `name` (the leading segment of **every** name this project provisions — D1, KV, R2, Vectorize, Worker scripts, Workflows, Secrets Store entries, API tokens; see `docs/NAMING.md`), `tokens`, `seed.productionEnvironments`, and `administersItself` — one of this project's own Workers is the control plane it calls, so every stanza provisioning generates gets a `SELF` service binding, because a Worker cannot fetch its own hostname (`docs/commands/provision.md`). `name` stops at 26 characters and is effectively permanent; `docs/NAMING.md` derives the number and lists every namespace's real limit.

**One project, or two?** Do these apps share users or data? Then it is one project with more Workers, not two projects. Two apps often should share. Two projects never can — each carries its own migration registry and upgrade cadence, so one project's `pithy migrate` applies schema the other has never heard of, and `pithy migrate` refuses a database another project owns. `pithy worker add` is the answer far more often than a second `pithy init`. Full reasoning in `docs/NAMING.md`.

Two consequences worth stating outright:

- **Commands that wire one Worker take `--worker <name>`** (`add`, `remove`). With a single-Worker project the flag is optional; with several, the CLI prompts when the run may ask and otherwise **fails `input/required`, naming `--worker` and every Worker it takes** (§1.2), rather than guessing — wiring a capability into the wrong Worker would put its bindings and DO class migrations on the wrong script. Commands that operate on the whole project (`migrate`, `seed`, `upgrade`, `doctor`, `env`) **fan out over every Worker** and accept `--worker` to narrow.
- **A binding is shared by default, owned through `ownBindings`.** Two Workers that both declare `DB` are backed by one D1; a Worker that lists `DB` in its `pithy.worker.jsonc` `ownBindings` gets its own. [`NAMING.md`](NAMING.md#shared-by-default-owned-when-a-worker-says-so) states the rule. Locally this is why Miniflare state persists at the project root — per-Worker state would silently split a shared database — and an owned D1 entry carries a `database_id` of its own to keep it apart.

### 1.2 Flag conventions

- Long flags: `--flag-name` (kebab-case)
- Short flags: `-f` (single letter)
- Boolean flags default to `false`; pass to enable
- Values pass with `=` or space: `--env=prod` or `--env prod`
- **A boolean flag reads one way, everywhere.** `bin.ts` reads `--json`, `--events`, `--pretty` and `--no-input` before citty parses, and reads them by citty's rule, so the run and the command never disagree: a bare `--no-<name>` wins wherever it is typed, and otherwise the last `--<name>` or `--<name>=<value>` decides. So `pithy init --json --no-json` is a text run, and may prompt. A `--json` spelling citty would read other than as written is refused, exit 2: `--json=maybe`, which citty reads as on, and `--no-json=<value>`, which it does not read at all. `--no-pretty=<value>` and `--no-input=<value>` are the exception, because citty never parses either flag: `true` or `false` is read as the double negative it spells
- **A flag the command does not declare is refused, on every command.** `pithy doctor --bogus-flag yes` exits 2 with `Unknown flag: --bogus-flag.` and, under it, the flags `pithy doctor` does take. Under `--json` the refusal is the one `{ "error": … }` line on stderr — `validation/invalid_input`, one `unrecognized_keys` issue per flag — and nothing on stdout. It is checked once, in `bin.ts`, before anything answers the invocation: before citty, which would parse the flag without a word, and before `--version`, which would print over it. A flag is the command's wherever it is typed, before its positional or after it: `pithy secrets rotate API_KEY --dry-rn` is refused exactly as `pithy secrets rotate --dry-rn API_KEY` is. A group declares no flags of its own, so `pithy token --json` is refused rather than answered with usage, and its action line says it takes only the global flags, which `pithy schema --json` lists. "Declares" means what the docs catalog publishes for that command: each arg's name, its camelCase spelling, its aliases, `--no-<name>` on a boolean, and the flags below that work everywhere. A declared string flag takes the next token as its value even when it starts with a dash; anything else meant for a child process goes after `--`
- `--help` / `-h` and `--version` / `-v` work on any command. citty answers its version builtin only when it is the *sole* argument, so `bin.ts` answers it first and `pithy add --version` prints the version instead of running `add`. It fires on a bare `--version` or `-v` anywhere before a `--` separator; a value that is literally the string passes as `--flag=--version` or after `--`
- **`--pretty` / `--no-pretty` work on any command that takes `--json`, and format that line.** They are answered in `bin.ts` before citty parses, like `--version`, so no command declares them and every command accepts them; the docs catalog publishes both under `globalFlags`. `--pretty` indents the `--json` document two spaces and adds restrained syntax color; `--no-pretty` keeps it on one line. Neither means anything without `--json`, so either one alone is refused — `pithy doctor --pretty` exits 2 with `--pretty needs --json.`, and so does `pithy remove --pretty`, since `remove` is the one command that takes no `--json` at all. Only a bare, exactly-matching token counts, on the same rule as `--version`
- **`--events` works on `deploy` and `provision`, and needs `--json`.** It turns the one `--json` document into a stream of progress records closed by that document (below). Like `--pretty` it means nothing without `--json`, so alone it is refused in `bin.ts` before the command runs — `pithy deploy --events` exits 2 with `--events needs --json.` `--events=false` and `--no-events` ask for nothing and pass. Any value but `true` or `false` is refused, as `--pretty=maybe` is, so `--events=maybe` exits 2 with `--events=maybe is not a value --events takes.` rather than quietly turning the stream on. `--no-events=<value>` is refused whatever the value, because citty does not read it: `pithy deploy --json --events --no-events=true` would stream, so it exits 2 with `--no-events=true is not a spelling --events takes.` Every other command refuses it as a flag it does not declare
- **`--no-input` works on every command, and forbids every prompt for that call.** It is answered in `bin.ts` like `--pretty` and published under `globalFlags`, but it needs no `--json`: forbidding prompts is a statement about the run, not about a format. `--no-input=true` and `--no-input=false` are read too, and any other value is refused. A bare `--no-input` forbids wherever it is typed, so `--no-input=false` cannot undo it. `=false` grants nothing that `PITHY_NONINTERACTIVE=1` or `--json` forbade. There is no `--input`, because asking is already the default

**`--env` takes `dev`, `staging`, or `prod`, and it is validated at the flag.** It defaults to `dev`, because every command is safe there. It is **not** `production`: the environment sits verbatim in the middle of every Cloudflare name the project composes, so each of its characters costs one character of project name, one for one — and `--env production` is answered with an error naming `prod`. A custom environment is allowed (`live`, `eu-prod`), held to the same charset and to a hard maximum of 7 characters, the length of `staging`. Every project-name budget is derived against that 7, and a provisioned project cannot be renamed, so a longer environment is refused rather than quietly shrinking a cap projects were already accepted under.

**Which of them this project has is declared**, once, as `environments` in the root `pithy.config.ts` — `["staging", "prod"]` unless it says otherwise, asked at `pithy init` with that default. A command that deploys or provisions refuses an `--env` the project does not declare, naming the ones it does; `dev` is never declared, because it is local and always there. See `docs/NAMING.md`.

Every command is agent-drivable and supports `--json`, with **one deliberate exception**: `pithy remove` is destructive, so it is **manual, interactive-only** — passing `--json` fast-fails with `core/person_required` and exit 5 before anything changes. Its `--drop` confirmations are typed at a real terminal; there is no headless path. `--no-input` and `PITHY_NONINTERACTIVE=1` are refused the same way, exit 5, because they say nobody is at the keyboard. A run that only lacks a terminal still unwires, and a `--drop` there fails `core/person_required`, exit 5, before anything is read. Automated teardown of an ephemeral environment is a different command (the `feature` lifecycle), not `remove`.

**A run may be told it may not ask anything.** `PITHY_NONINTERACTIVE=1` forbids every prompt for the session, `--no-input` forbids them for one call, and `--json` forbids them implicitly, because a caller parsing one line is not reading a question. All three are resolved once, in `bin.ts`, and every command reads that one answer instead of deciding for itself. Any one of them forbids; none of them can grant what another forbade:

| Signal | Effect |
|---|---|
| `PITHY_NONINTERACTIVE=1` | Forbids prompts for the whole session. Empty is unset. Any other value is refused, naming the one it takes |
| `--no-input` | Forbids prompts for this invocation |
| `--json` | Forbids prompts for this invocation, as it always has |
| none of them | A prompt opens only when stdin and stdout are both a terminal |

**The variable exists because a TTY does not prove a person is present**, for the reason `PITHY_JSON` exists: an agent harness that allocates a PTY and runs without `--json` used to reach a prompt and wait for an answer nobody would give. With input forbidden, a prompt never opens, and what happens instead depends on whether its question has a default:

- **A question with a default takes it**, exactly as a piped run always has. `pithy init` scaffolds with the directory's name, `api` and the default environments, and asks for no account or domain.
- **A question with no default fails `input/required`**, a 400 that names the flag answering it and, when the set is known, every value that flag takes. Under `--json` it is the one `{ "error": … }` line: `{ "code": "input/required", "flag": "--worker", "choices": ["api", "admin"], … }`, exit 2. `flag` is `null` when no flag can answer — a secret, which comes on stdin and never on the command line.
- **A question only a person may answer fails `core/person_required`**, exit 5: a typed confirmation phrase (`--confirm`, `--confirm-production`, `--confirm-reset`, `--confirm-rollback`), `remove --drop`, and `pithy remove` itself under `--no-input` or `PITHY_NONINTERACTIVE=1`. The action line still names the flag, for the person; the exit code tells an agent to stop and ask rather than try variations (§3.8).

The flag that answers each one is named on the command's page. `docs/commands/*.md` calls them out where a prompt is described; `packages/cli/src/ci/promptSites.test.ts` enumerates every prompt in the CLI and holds each to one kind or the other.

**`--dry-run` plans, and every command that takes it plans in one shape.** Sixteen commands plan — `add`, `ui add`, `worker rename`, `worker sync`, `provision`, `migrate`, `deploy`, `upgrade`, `seed`, `setup`, `secrets rotate`, `feature prune`, `payments reconcile`, `workflow trigger`, `lakehouse backfill` and `lakehouse delete` — each declaring the flag once with one description — *Show the plan and write nothing* — so `pithy schema` publishes the same flag for each. The other commands that change something do not plan yet: `init`, `secrets create`, `token mint`, `feature create`, `worker add` and the rest take no `--dry-run`. `pithy schema` says which take it, and an agent reads that rather than this list. A dry run makes every refusal the real run makes, before it plans anything: a plan for a run that would be refused is a promise nobody can keep. Missing Cloudflare credentials are one of them, so `provision --dry-run` without them is refused exit 3 as the run is. `secrets rotate` reaches no account at all, so it makes every refusal this machine can answer and leaves one to the run: its store's pre-flight, which asks the account whether it would take the value. `lakehouse backfill` sends nothing on a dry run either, so it leaves one to the run too: a version whose table its sink has not made yet, which only Basin Catalog answers. A binding with no id is another, so `deploy --dry-run` for an unprovisioned staging is refused exit 3, with `pithy provision --env staging --yes` as its `fix`. So under `--json` a dry run either succeeds with its plan, exit 0, or fails as the real run would: a refusal is the one error line on stderr, carrying its `exit` and, when the cause is known, its `fix`, and nothing on stdout. The one failure that is not a refusal is a report's: a `deploy` or `upgrade` dry run that finds an item that would fail writes its plan with that item's row and exits as the real run does (§3.8): 1, or the `exit` a refused Worker's row carries. A dry run skips the confirmations, because nothing it does needs one. Its text output ends with a line that opens `Dry run.` in place of `Done.`, and that line is `Dry run. Nothing written.` on eleven of them. The other five say what else a real run would have done: `secrets rotate` ends `Dry run. Nothing rolled, nothing written.`, `payments reconcile` ends `Dry run. Nothing repaired.`, `deploy` ends `Dry run. Nothing uploaded.`, `workflow trigger` ends `Dry run. Nothing started.`, and `lakehouse delete` ends `Dry run. Nothing deleted.`

Under `--json` each of them carries `dryRun`, and under `--dry-run` a `plan` beside the keys it always wrote. The plan's schema is one Zod value, shared by every one of them, and `packages/cli/src/plan/dryRun.test.ts` fails on a command whose payload carries a copy instead. Every list is always present, empty when there is nothing of its kind, so an agent reads `plan.files.length` without asking whether the key was there:

| key | type | meaning |
|---|---|---|
| `files` | object[] | Files and directories it would write: `path` relative to the project root (absolute only outside it, like the port registry), `action` (`create`, `edit`, `delete`, `move`), `from` on a `move`, `changes` as one sentence each, and `diff` — the change as a unified diff of the text — wherever the command knows the bytes |
| `resources` | object[] | Cloudflare resources it would `create`, `adopt` or `upload`: `kind`, `name`, `binding`, `env`, and `id` on an adopt |
| `deletions` | object[] | Cloudflare resources it would delete: `kind` (`worker` or `workflow`), `name`, `env`, and `reason` in one sentence |
| `migrations` | object[] | Migrations it would apply (`up`) or roll back (`down`): `env`, `worker`, `database`, `binding`, `name` |
| `secrets` | object[] | Secrets it would `mint`, `write`, `rotate` or `bind`: `name`, `env`, and `where` the value lands. Never the value |
| `data` | object[] | Rows, entries and objects it would write into existing stores: `store`, `target`, `count`, `action` |
| `notes` | string[] | What the plan cannot settle without making the change, one sentence each |

**A dry run writes nothing, and calls nothing that writes.** `add`, `ui add` and `worker sync` make their real writes in a private copy of the project under the system temporary directory and plan the difference, so the diff a person reviews is the bytes the run writes; the copy is gone before the command exits. The copy leaves out `.git`, local state, build output the repository ignores, every `.dev.vars`, every `.env` git does not track, and any directory it cannot list. A `.env` the repository tracks is copied, because committing it said it is no secret; with no repository to ask, none is. A file it cannot read is in the copy and cannot be read there either, so a command that reads it fails with the real run's error. A link that leads out of the project to a file is a copy of that file: the real run writes through the link, so the command reads and edits the copy as it would the file, the plan names the edit at the link's path, and a note says it lands outside the project. A link that leads out to a directory is a snapshot of that directory, under the same rules as the rest of the copy: the command reads the tree as it would through the link, a link inside it that leads further out is a snapshot too, and each write there is planned at the path the command wrote, with a note that it lands outside the project. Nothing written in the copy reaches the directory itself. A check that refuses a link — `apps/api/src/routes is a symlink.` — refuses the snapshot as it refuses the link, so a run the real one refuses is refused here too. A link that leads out to nothing still leads nowhere in the copy, and a write through it fails. A failure in the copy is an error line naming the project's paths, never the copy's. `provision` does the same with the account it would provision: it asks whether each resource exists, as the real run does, and hands back a placeholder id where it would create one, so the diff shows where the new id lands. `migrate` reads each database's ledger and never claims one, and in `dev` it reads a copy of the local store, because opening a Miniflare store can write to it. They read Cloudflare at most — `worker rename` asks whether the old script is live, as the real rename does — and each command's suite asserts that no write call was made. `deploy` is Pithy's plan, then wrangler's: in a private copy of the project, it builds each Worker with a front end as the deploy would and runs `wrangler deploy --dry-run` on the deploy's own argv, so a bundle that does not build fails the dry run with the build's error, and neither the build's output nor wrangler's bundle lands in the project. wrangler bundles and stops; nothing is uploaded. The bundle's hash is then compared with the deploy stamp the live Worker carries, read from the account as the deploy reads it, so the dry run says whether the deploy would upload or find it unchanged. The copy reaches the installed packages through a link to `node_modules`, so a build that keeps a cache there writes that cache, and it carries no `.dev.vars` and no untracked `.env`, so a build that reads one builds without it, while a tracked `.env.production` is there for the build that reads it. `payments reconcile` is the one exception, and it says so in its plan: the pass runs in the deployed reconcile Workflow, so a dry run starts that Workflow, which reads the entitlements in scope and repairs none.

**A success says what it left required, as `next`, and only then.** Six commands can finish a run that still needs a step before it works, and under `--json` each names that step as data: `next: [{ command, why }]`, in the order to run them, `command` whole and runnable as written. The key is **absent unless the command knows the step is required — never an empty list** — so every `next` an agent sees is one it should act on, and a suggestion it would have to judge is never one of them. No `--dry-run` carries it, and nor does a run that failed: its failure is the next thing to read.

| Command | `next` names | When |
|---|---|---|
| `add` | `pithy provision --env <env> --yes`, else `pithy migrate --env <env>` | A declared environment other than production that a provision had readied (a resource for every binding, and a D1 or KV id a provision wrote, so the empty stanzas `pithy init` writes do not count) gained a binding without one; else the add applied migrations in `dev` and a provisioned environment has migrations it has not applied |
| `provision` | `pithy deploy --env <env>` | A Worker it named has no deployed script on the account |
| `deploy` | `pithy migrate --env <env>` | The environment's databases have not applied every migration. Deploy never migrates |
| `upgrade` | `pithy migrate --env <env>`, or the project's own CLI's `upgrade` | It counted pending migrations and `--migrate` did not run them; or `--packages` moved `@pithy-sh/cli` and left the reconcile to it |
| `ui add` | The project's install, `<pm> install` | It wrote dependencies into the Worker's `package.json`, or for `react-native` into the app's |
| `setup` | `pithy dev` | Every real run. Setup starts nothing, so the Workers are not running until `pithy dev` runs them |

A follow-up the run could not establish — an account it could not ask, a ledger that would not read — is not named. Nor is a step only a person may take: provisioning a production environment needs its `--confirm` phrase, so `add` names no step for one, as no error's `fix` does (§3.3). `pithy doctor` carries the same idea the other way round: each check that fails its exit is one `failures` entry with a `fix` command, or `fix: null` where the remedy is an edit or a person's, and every finding in its blocks carries the same `fix`, the ones that never gate included — a deployed environment's pending migrations name `pithy migrate --env <env>`, an unbound secret names `pithy secrets provision` (§5.6).

**What a run found worth offering, and did not require, is `offers`.** Same shape as `next` — `offers: [{ command, why }]`, each `command` whole and runnable as written — and a different promise: an agent asks the person before it runs one, and runs a `next` without asking. Two keys rather than one, because a list an agent has to judge item by item is the thing `next` exists to never be. It is absent unless the run established the fact behind it, never an empty list, and carried by no `--dry-run` and no failed run, exactly as `next` is. `packages/cli/src/contract/offerKeys.test.ts` holds every payload to the one shape and names each command that may carry it.

| Command | `offers` names | When |
|---|---|---|
| `deploy` | `pithy dashboard connect --env <env> --worker <name>`, once per Worker that composes the control-plane seam, any one of which connects the project. The connection's purpose is the person's words, so the command cannot carry it: at a terminal it asks, and `why` says a run that cannot ask adds `--purpose` with their answer | A named environment, neither `dev` nor a feature environment, deployed with no failure, has no dashboard connection — read from the registry `pithy dashboard status` reads. A registry that would not read offers nothing |

**Every `--json` payload names the version of its shape, as `schemaVersion`.** An integer per command, from `1`, carried on every line a command writes — `doctor`'s report and each record of a stream included — and published by `pithy schema` as each command's `schemaVersion`. It is bumped only by a change that breaks a parser: a key removed, or a key whose type changed, a value added to a fixed set among them. An added key does not bump it, so a parser keys its expectations on the number and ignores keys it does not know. The formatter stamps it, so no command can write a line without it, and `packages/cli/src/contract/payloadShapes.test.ts` fails a payload that loses or retypes a key while its number stays put.

**`--json` formats for whoever is reading it.** A script, a CI job or an agent gets exactly the compact line it has always parsed; a person at a terminal gets that same document indented two spaces, with restrained syntax color. Nothing about the payload changes, so both round-trip through `JSON.parse` to the same value.

**This applies to a command that writes one document.** A document can be reshaped for its reader because nothing parses it incrementally: the trailing newline is a terminator rather than a separator, so indenting cannot break a framing that is not there. **`pithy dev` is the exception, and it is not reshaped — and nor is `pithy dev logs`, which reads its records back.** A session never ends, so its `--json` stdout is a *stream* — one object per line, which is the only rule a consumer reading it line by line can apply (`docs/commands/dev.md` §`--json`). Indenting those records would hand that consumer `{` as its first line, so a session's records stay compact and uncolored at a terminal exactly as they are in a pipe. The reader inherits the exception for a sharper reason: `pithy dev logs --follow` is a stream and `pithy dev logs -n 50` is not, and a consumer's parse must not change with a flag it did not pass — so both are compact and uncolored. `pithy dev --list --json` writes one document and exits, and is formatted like any other.

**`--json --events` on `deploy` and `provision` is the other exception, and the only way a one-document command writes more than one line.** A deploy or a provision can run for minutes, and a run that says nothing for minutes is the run an agent kills. Under `--events` each step it would have narrated with `▸` is a record instead — `{ command, schemaVersion, event: "start", what }` as it begins, `{ command, schemaVersion, event: "settled", line }` as it ends, with the row behind the line where there is one — and the document `--json` alone writes closes the stream as its last line, the one line with no `event`. It is framed as `pithy dev`'s stream is: compact and uncolored, whatever `--pretty` or `PITHY_JSON` asked for. A failure ends the stream with no document, and the error line goes to stderr as it always does. Without `--events` both commands write their one document, unchanged. `pithy schema` publishes each one's record as its `events`.

**Which one you get is decided the way color already is (§3.4) — first match wins:**

| Step | Signal | Effect |
|---|---|---|
| 1 | `PITHY_JSON=compact` or `PITHY_JSON=pretty` | Forces the mode for the whole session. Any other value is refused, naming the two it takes |
| 2 | `--pretty` / `--no-pretty` | Forces it for this invocation |
| 3 | `isTTY` on the stream being written | A terminal is indented; a pipe, a redirect or a capture is one line |

**The environment variable is first because a TTY is not a reliable "a person is reading this" signal.** Agent harnesses, tmux-backed runners and some CI images allocate a PTY, and every one of them would otherwise start receiving multi-line JSON with no way to stop it short of rewriting each invocation. `PITHY_JSON=compact` settles it once for the session. A typo is refused rather than ignored, because a variable that silently reverts to the default is indistinguishable from a variable that works.

**Each stream answers for its own reader.** The payload line reads `process.stdout.isTTY`; the `{ "error": … }` line reads `process.stderr.isTTY`. So `pithy doctor --json > out.json` at a terminal writes a compact, parseable payload to the file and prints a readable error to the screen — two readers, and the run does not have to pick one.

**A stream that is not a terminal is never colored, whatever the shape.** Indentation and color are decided by the same three steps but answer different questions, and only one of them can corrupt: an indent in a captured document still parses, an escape sequence does not. So `--pretty` indents wherever it is asked to and paints only where the bytes are going to a screen — `pithy doctor --json --pretty 2> err.txt` at a terminal writes an indented, uncolored, parseable error into the file while the payload on screen keeps its color. `FORCE_COLOR` overrides that, because an operator capturing colored output has said so (§3.4).

### 1.3 The gates a scaffold ships with

`pithy init` writes the three checks CI needs, not only the two commands a developer runs:

| Script | Runs | Config |
|---|---|---|
| `bun run typecheck` | `tsc -b` | `tsconfig.json` — the solution file |
| `bun run test` | `vitest run` | `vitest.config.ts`, `vitest.workers.config.ts` |
| `bun run lint` | `biome check .`, or `biome check . && oxlint` under `--lint oxlint` | `biome.jsonc`, and `.oxlintrc.json` under `--lint oxlint` |

**The root `tsconfig.json` is a solution file, and it has to be.** It declares `"files": []` and a list of `references`, and `tsc -b` builds each in turn. The programs cannot be merged into one: a Worker needs `@cloudflare/workers-types`, a browser client needs the DOM, and a program carrying both makes `Uint8Array` structurally incompatible with `BufferSource` — which breaks every crypto call in Pithy's own control-plane signing code. Keeping the two type worlds apart is not tidiness; it is the only arrangement that compiles. A fresh project references two programs — `tsconfig.tools.json`, for the configs that run on Node, and `apps/<worker>/tsconfig.json` — and `pithy ui add` appends the client's two.

**`references` requires `composite: true`, and `composite` makes tsc write a `.tsbuildinfo`.** Each program names its own, under the **project's** `dist/`: already covered by the scaffolded `.gitignore`, so no `*.tsbuildinfo` rule is needed, and deliberately not a Worker's `dist/`, which Vite owns and empties on every client build. One file per program, named after its Worker — two composite programs pointing at one build-state file overwrite each other's, and the incremental build goes quietly wrong.

**The Vitest config comes split by runtime.** `*.workers.test.ts` runs inside workerd against a real D1 database and a real KV namespace through Miniflare; every other `*.test.ts` runs in Node. That split is the kit's whole testing argument — a test that mocks D1 proves the mock works — and the Workers half is the fiddly one to wire, which is why it is scaffolded rather than described. Its bindings are declared in `vitest.workers.config.ts`, with a matching `Cloudflare.Env` in `apps/<worker>/src/cloudflare-test.d.ts`. `pithy add` writes a capability's test bindings into both, and `pithy remove` takes them out of both; a binding your own code needs goes in both by hand. The config loads from the project root, so a package it imports is declared in the root `package.json` too: `pithy add` declares a test binding's package there as a `devDependency`, and `pithy doctor` names one the root cannot resolve ([`add`](commands/add.md), [`doctor`](commands/doctor.md)). A Workflow test needs a `main` module added to `cloudflareTest`, which the scaffold does not set, with the Workflow class exported from it, and a `workflows` entry beside the bindings; [`docs/WORKFLOW-TESTING.md`](WORKFLOW-TESTING.md) covers that, and `createGate` from `@pithy-sh/core/testing`, which holds a step so two runs can be tested interleaving.

**Biome formats everything, including the two files Pithy rewrites.** `wrangler.jsonc` and `pithy.worker.jsonc` are edited in place by `pithy add`, `pithy provision` (both modes — `--feature`'s write lands in the generated copy under `.wrangler/`), `pithy ui add`, and `pithy ui sync` — through one comment-preserving printer that emits what Biome would, so a command's output needs no formatting step and passes the pre-commit hook the CLI itself installs. They were exempted from the scaffolded formatter once, which was the same defect in another form: it left the two files Pithy touches most as the two files nothing formats.

One gap, stated rather than hidden: `pithy worker add` writes the new Worker's `tsconfig.json` with the same settings `init` gives `apps/api`, but does **not** add it to the solution file. Add the reference yourself, or that Worker's source is typechecked by nothing.

### 1.4 The command pages

One page per command, under [`docs/commands/`](commands/). Every page carries the same six sections — synopsis, flags, what it does, `--json`, errors, examples — so a command's contract is specified where the command is, and specified completely: a gate in `packages/cli/src/commands/doctorDocs.test.ts` holds each page to naming every key its command's `--json` payload emits.

| Command | Page |
|---|---|
| `pithy add` | [`commands/add.md`](commands/add.md) — Install a capability into a Worker |
| `pithy alias` | [`commands/alias.md`](commands/alias.md) — Install or remove the `p.` shortcut |
| `pithy audit` | [`commands/audit.md`](commands/audit.md) — Verify the audit trail's hash chain, and lock its checkpoints |
| `pithy backup` | [`commands/backup.md`](commands/backup.md) — Back up every D1 an environment's Workers bind |
| `pithy cloudflare` | [`commands/cloudflare.md`](commands/cloudflare.md) — Sign in to Cloudflare, and choose which session each directory uses |
| `pithy completion` | [`commands/completion.md`](commands/completion.md) — Install tab completion, or print a shell's script |
| `pithy contract` | [`commands/contract.md`](commands/contract.md) — Write each Worker's OpenAPI and AsyncAPI documents |
| `pithy dashboard` | [`commands/dashboard.md`](commands/dashboard.md) — Register and revoke a management client's access |
| `pithy deploy` | [`commands/deploy.md`](commands/deploy.md) — Deploy to Cloudflare Workers |
| `pithy dev` | [`commands/dev.md`](commands/dev.md) — Run every Worker the project composes locally under one supervisor |
| `pithy docs` | [`commands/docs.md`](commands/docs.md) — Connect the documentation server to your AI coding agent |
| `pithy doctor` | [`commands/doctor.md`](commands/doctor.md) — Check the toolchain, the project, and for a new CLI version |
| `pithy email` | [`commands/email.md`](commands/email.md) — Send, template, and inspect transactional mail |
| `pithy env` | [`commands/env.md`](commands/env.md) — Report every Worker's environments, bindings, and ids |
| `pithy feature` | [`commands/feature.md`](commands/feature.md) — Feature environment lifecycle |
| `pithy init` | [`commands/init.md`](commands/init.md) — Scaffold a new Pithy project |
| `pithy lakehouse` | [`commands/lakehouse.md`](commands/lakehouse.md) — Build the lakehouse tables on Cloudflare Basin, and tear down their write paths. Run a declared materialization, and purge, expire or erase rows, locally or on Basin |
| `pithy mcp` | [`commands/mcp.md`](commands/mcp.md) — Serve your Worker's admin routes to an AI agent, over MCP |
| `pithy media` | [`commands/media.md`](commands/media.md) — Provision and manage the media backends |
| `pithy migrate` | [`commands/migrate.md`](commands/migrate.md) — Run each Worker's migration registry |
| `pithy payments` | [`commands/payments.md`](commands/payments.md) — Provision and inspect the payments capability |
| `pithy privacy` | [`commands/privacy.md`](commands/privacy.md) — Declare privacy classes and find unmarked fields |
| `pithy provision` | [`commands/provision.md`](commands/provision.md) — Create an environment's own Cloudflare resources, wire them into each Worker, then migrate |
| `pithy remove` | [`commands/remove.md`](commands/remove.md) — Unwire a capability. Manual only |
| `pithy restore` | [`commands/restore.md`](commands/restore.md) — Restore a backup into an empty D1 |
| `pithy schema` | [`commands/schema.md`](commands/schema.md) — Describe every command, flag, payload and error code as JSON |
| `pithy secrets` | [`commands/secrets.md`](commands/secrets.md) — Create, rotate, edit, and provision the secret registry |
| `pithy seed` | [`commands/seed.md`](commands/seed.md) — Seed an environment from your Zod-typed fixtures |
| `pithy setup` | [`commands/setup.md`](commands/setup.md) — Make this checkout ready to develop: install, secrets, migrate, ports, seed |
| `pithy storage` | [`commands/storage.md`](commands/storage.md) — Provision and manage the storage backends |
| `pithy support` | [`commands/support.md`](commands/support.md) — Provision and manage the support capability |
| `pithy testers` | [`commands/testers.md`](commands/testers.md) — Cohorts, invitations, and tester rosters |
| `pithy token` | [`commands/token.md`](commands/token.md) — Mint, list, rotate, revoke, and forget API tokens |
| `pithy turnstile` | [`commands/turnstile.md`](commands/turnstile.md) — Provision the humanity check |
| `pithy ui` | [`commands/ui.md`](commands/ui.md) — Scaffold a front end into a Worker and wire it |
| `pithy upgrade` | [`commands/upgrade.md`](commands/upgrade.md) — Reconcile package-served capabilities with their manifests |
| `pithy vector` | [`commands/vector.md`](commands/vector.md) — Provision and manage Vectorize indexes |
| `pithy worker` | [`commands/worker.md`](commands/worker.md) — Manage the project's Workers under `apps/` |
| `pithy workflow` | [`commands/workflow.md`](commands/workflow.md) — Start a Workflow by hand, list them, and follow an instance |

### 1.5 The agent instructions a project carries

**A project tells the agent working in it how to drive this CLI.** `pithy init` writes a marked Pithy block into the project's `AGENTS.md`, and `pithy upgrade` rewrites it as the CLI changes. It says seven things: `pithy schema --json` describes every command the installed version takes; `PITHY_JSON=compact` keeps every `--json` document on one line; `PITHY_NONINTERACTIVE=1` means no prompt waits; `--dry-run` comes before a command that changes anything; `pithy remove` and every typed confirmation phrase belong to a person; an app route is an MCP tool for its users' agents only when its `describeRoute` names an `operation` and opts in with `tool`, with `power` for the role a caller must hold, and `operation` is permanent; and a person administers a deployed environment through `pithy mcp connect`, with `--scope manifest:read` and only the reads needed, since with no `--scope` it grants every read plus `keys:rotate`, while the agent asks before each call that is not a read and leaves `pithy mcp disconnect` to the person. Under them is the exit-code table of §3.8, rendered from the same rows `pithy schema` publishes, so the two cannot drift.

**The block is the only part of `AGENTS.md` Pithy owns.** It runs from a line starting `<!-- pithy:begin` to the line `<!-- pithy:end -->`, both HTML comments, so a rendered file shows neither. A write replaces those lines and nothing either side of them, byte for byte; a file without the block gains it at the end, after a blank line; a current block is not rewritten, so a re-run moves no mtime. Markers Pithy cannot read unambiguously — an open with no close, a close first, two blocks — are refused and reported, never guessed at, as §2.5 refuses to guess at a shell rc file. A symlinked `AGENTS.md` is refused too: a cloned repository can ship the link, and the write would follow it out of the project.

**`CLAUDE.md` gets one line, from `pithy init` alone.** Claude Code reads its own file and not the shared one, so `init` appends `Agent instructions for this project, Pithy's included: @AGENTS.md` — `@AGENTS.md` is Claude Code's import — to a `CLAUDE.md` the repository already has, or creates `CLAUDE.md` holding just that line. A file already importing `@AGENTS.md` is left alone, and so is a `CLAUDE.md` that is a link to `AGENTS.md`, or the reverse: one file read under both names needs no pointer. `pithy upgrade` touches `AGENTS.md`'s block and nothing else, so a `CLAUDE.md` it finds is never edited.

Neither file is in the starter template. `pithy init` refuses a target that already holds a file it would copy, and `AGENTS.md` is the file a cloned repository is likeliest to carry, so both are merged after the scaffold instead. A refusal of either is reported — a line for a person, a `refused` state under `--json` — and never fails the run.

---

## 2. The alias system

The brand is built on concision. The CLI ships with an opt-in shortcut that's even more pithy than `pithy`.

### 2.1 The shortcut

```
p.   →   pithy
```

Two characters. Ends in the brand mark. Encodes the logo into shell muscle memory.

After installation, the user can substitute `p.` anywhere `pithy` would appear:

```bash
p. init
p. add auth
p. deploy
p. --help     # works identically to pithy --help
```

### 2.2 How users discover and install the alias

Three surfaces, each appropriate to a different moment.

**Surface 1: During `pithy init`**

After scaffolding completes, the installer asks once:

```
Done.

Want a shortcut? Type `p.` instead of `pithy`. [Y/n]
```

- Default response: `Y`
- If yes: writes alias to shell rc file, prints confirmation
- If no: never asks again in this project; user can still install later via `pithy alias`

Then, once, the same way, it asks whether to install tab completion for `pithy`. A yes installs completion into the same rc file, covering `p.` too, as `pithy completion` does (see [`commands/completion.md`](commands/completion.md)). Neither question is asked under `--json`, `--no-input`, `PITHY_NONINTERACTIVE=1` or without a TTY.

**Surface 2: The `pithy alias` subcommand**

For users who skipped install, are on a second machine, or want to remove the alias:

```
pithy alias              # install (idempotent)
pithy alias --remove     # uninstall
pithy alias --status     # report whether installed
```

This is the documented, supported surface. Listed in `pithy --help`.

**Surface 3: The `--pithier` easter egg**

```
pithy --pithier
```

Hidden flag. Does the same thing as `pithy alias`. Not in `--help`. Mentioned only in the docs (in a sidebar callout) and in the launch blog post. The discovery moment is part of the brand experience.

### 2.3 The anti-feature: `--pithiest`

If a user reaches for more, the CLI declines:

```
$ pithy --pithiest
Pithy enough.
$
```

Exits 0. No alias is installed. No error. The refusal *is* the joke — the brand is honest about its limits.

This flag is also not in `--help`. Like `--pithier`, it's discovered.

### 2.4 Shell detection and file paths

The installer detects the user's shell and writes the appropriate syntax to the appropriate file:

| Shell | Detection | RC file | Alias syntax |
|---|---|---|---|
| bash | `basename "$SHELL"` ends with `bash` | `~/.bashrc` (or `~/.bash_profile` on macOS) | `alias p.='pithy'` |
| zsh | ends with `zsh` | `~/.zshrc` | `alias p.='pithy'` |
| fish | ends with `fish` | `~/.config/fish/config.fish` | `alias p. pithy` |
| PowerShell | platform = Windows, or `basename "$SHELL"` ends with `pwsh` or `powershell` | `$PROFILE` of **every PowerShell family on the machine**, as each edition reports it — pwsh 7, and on Windows also 5.1 (which ships with Windows; no file loads in both). An edition that cannot answer falls back to its default: `~/Documents/PowerShell/…` and `~/Documents/WindowsPowerShell/…` on Windows, `~/.config/powershell/…` on macOS and Linux | `function p. { pithy @args }` (Set-Alias rejects `.` in names) |
| nushell | `basename "$SHELL"` ends with `nu` | `~/.config/nushell/config.nu` | `alias p. = pithy` |

**Unknown or unsupported shells:** Print the alias line and instruct the user to add it manually. Never silently fail; never write to an unrecognized rc file.

**macOS bash users:** macOS ships with bash 3.2 by default and the `.bash_profile` convention. Detect macOS via `uname` and prefer `.bash_profile` over `.bashrc`; fall back to `.bashrc` if `.bash_profile` doesn't exist.

### 2.5 Idempotency and safe edits

The installer must never duplicate the alias or corrupt existing config:

1. **Read before write.** Check whether `alias p.=` (or shell equivalent) already exists in the file.
2. **Wrap with markers.** Wrap the added line with a marker comment so `--remove` can find and delete exactly the block we added:
   ```bash
   # >>> pithy alias >>>
   alias p.='pithy'
   # <<< pithy alias <<<
   ```
3. **Append, never rewrite.** Open in append mode; never read-modify-write the entire file.
4. **Create the file if it doesn't exist.** Touch the rc file with appropriate permissions (e.g., `0644` on POSIX) if the user has no shell config yet.
5. **Permission check.** If the file is read-only or not writable, fail with a clear error pointing the user to manual install.
6. **No symlink traversal.** Refuse to write if the rc path is a symlink to outside the user's home directory.

### 2.6 Removal

```
pithy alias --remove
```

Locates the marker block from Section 2.5, removes those lines, leaves everything else untouched. If no marker is found, reports "No Pithy alias installed." and exits 0.

### 2.7 User interaction flow

**First-time install during init:**

```
$ pithy init

▸ Creating project structure...
▸ Initializing wrangler.jsonc...
▸ Installing @pithy-sh/core...

Done.

Want a shortcut? Type `p.` instead of `pithy`. [Y/n] y

Added `alias p.='pithy'` to ~/.zshrc
Open a new terminal, or run: source ~/.zshrc

$ source ~/.zshrc
$ p. --version
pithy 1.0.0
```

**Standalone install:**

```
$ pithy alias
Added `alias p.='pithy'` to ~/.zshrc
Open a new terminal, or run: source ~/.zshrc
```

**Already installed:**

```
$ pithy alias
Already pithy.
$
```

**Status check:**

```
$ pithy alias --status
Installed in ~/.zshrc
$
```

**Removal:**

```
$ pithy alias --remove
Removed `alias p.='pithy'` from ~/.zshrc
Open a new terminal, or run: source ~/.zshrc
```

**The hidden easter egg:**

```
$ pithy --pithier
Added `alias p.='pithy'` to ~/.zshrc
Open a new terminal, or run: source ~/.zshrc
```

**The anti-feature:**

```
$ pithy --pithiest
Pithy enough.
```

### 2.8 Implementation outline

```ts
// src/commands/alias.ts

import { detectShell } from '../platform/shell';
import { readRcFile, appendToRcFile, removeFromRcFile } from '../platform/rc';

const MARKER_OPEN = '# >>> pithy alias >>>';
const MARKER_CLOSE = '# <<< pithy alias <<<';

export async function installAlias(opts: { silent?: boolean } = {}) {
  const shell = await detectShell();
  if (!shell) {
    return logManualInstructions();
  }

  const contents = await readRcFile(shell.rcPath);
  if (contents.includes(MARKER_OPEN) || /\balias\s+p\.\s*=/.test(contents)) {
    if (!opts.silent) console.log('Already pithy.');
    return;
  }

  const block = [
    MARKER_OPEN,
    shell.aliasSyntax,
    MARKER_CLOSE,
  ].join('\n');

  await appendToRcFile(shell.rcPath, '\n' + block + '\n');
  console.log(`Added \`${shell.aliasSyntax}\` to ${shell.rcPath}`);
  console.log(`Open a new terminal, or run: source ${shell.rcPath}`);
}

export async function removeAlias() {
  const shell = await detectShell();
  if (!shell) return logManualInstructions();

  const removed = await removeFromRcFile(shell.rcPath, MARKER_OPEN, MARKER_CLOSE);
  if (!removed) {
    console.log('No Pithy alias installed.');
    return;
  }
  console.log(`Removed \`${shell.aliasSyntax}\` from ${shell.rcPath}`);
  console.log(`Open a new terminal, or run: source ${shell.rcPath}`);
}

export async function aliasStatus() {
  const shell = await detectShell();
  if (!shell) return console.log('Unable to detect shell.');

  const contents = await readRcFile(shell.rcPath);
  if (contents.includes(MARKER_OPEN)) {
    console.log(`Installed in ${shell.rcPath}`);
  } else {
    console.log('Not installed. Run `pithy alias` to install.');
  }
}

// The easter egg + anti-feature live as global flag handlers
// in the main CLI dispatch (src/cli.ts), not in any subcommand:

export function handleHiddenFlags(argv: string[]): boolean {
  if (argv.includes('--pithier')) {
    installAlias();
    return true;
  }
  if (argv.includes('--pithiest')) {
    console.log('Pithy enough.');
    return true;
  }
  return false;
}
```

### 2.9 Testing checklist

- [ ] Idempotency: running `pithy alias` twice doesn't duplicate the block
- [ ] Removal: `pithy alias --remove` removes only the marker block, leaves other config intact
- [ ] Permissions: read-only rc file produces a clean error message, not a stack trace
- [ ] Missing rc file: installer creates it with safe permissions (`0644`)
- [ ] Unknown shell: installer prints manual instructions, exits 0
- [ ] macOS bash detection: prefers `.bash_profile` if present
- [ ] PowerShell on Windows: uses `function p.` (not `Set-Alias`)
- [ ] Fish syntax: uses `alias p. pithy` (no `=`)
- [ ] `--pithiest` never modifies any file
- [ ] `--pithier` is functionally identical to `pithy alias`

---

## 3. Output styling

Pithy CLI output follows the brand voice (see `BRAND.md` Section 5). Concise lines, deliberate periods, restrained color use.

### 3.1 Status lines

Operations in progress prefix with a status arrow:

```
▸ Installing @pithy-sh/auth...
▸ Updating wrangler.jsonc...
▸ Running migration: auth_0001_create_users...
```

- Arrow `▸` (U+25B8) in the default terminal foreground (don't try to force a color — terminals vary)
- Body text in default foreground
- Trailing `...` indicates in-progress; never used for completed messages

### 3.2 Completion

Successful operations end with a single line:

```
Done.
```

That's it. No emoji, no celebration, no "successfully completed in 2.3s." If timing is genuinely useful (e.g., long deploys), append it minimally:

```
Done. (3.2s)
```

### 3.3 Errors

Errors lead with what went wrong, then what to do:

```
Couldn't connect to Cloudflare API.
Check your CLOUDFLARE_API_TOKEN and try again.
```

- No stack traces in user-facing output (debug mode enables them via `--verbose`)
- First line: the problem, sentence-length, no jargon
- Last line: the action the user should take
- Color: ANSI basic-16 red (terminal-themed) for the first line; default otherwise. See Section 3.4.

**A question this run could not ask is `input/required`.** Under `PITHY_NONINTERACTIVE=1`, `--no-input` or `--json` (§1.2), a prompt with no default fails instead of opening. The problem and action lines read as any other refusal; the `--json` line also carries `flag`, the flag that answers the question (`null` when only a person or a piped document can), and `choices`, every value that flag takes when the set is known. `choices` is absent rather than empty when it is not:

```json
{ "error": { "code": "input/required", "status": 400, "flag": "--worker", "choices": ["api", "admin"], "message": "This project has several workers, so which one to wire is ambiguous.", "action": "Pass --worker <name>. Known: api, admin.", "exit": 2, "retryable": false } }
```

**The `--json` line says what to do next.** Every error line carries `exit`, the code the process ends with, and `retryable`, whether the same call can succeed unchanged — `true` only for an upstream failure. When the throw site knows the cause, it also carries `fix`, one `pithy` command that rights it, runnable as written. `fix` is absent, never `null` or empty, when nothing is known for certain, and a step only a person may take never carries one — so an unprovisioned production environment names no `fix`, because provisioning it needs the `--confirm` phrase. §3.8 has the table:

```json
{ "error": { "code": "core/precondition_failed", "status": 412, "message": "No environment is ready — staging and prod have no DB database_id.", "action": "Run pithy provision --env staging --yes to create its app database. `pithy provision --env prod --yes` with its --confirm phrase, which only a person gives, runs against prod, a production environment. That is a person's decision, not a fix. Once their app databases exist, run `pithy email provision --json --worker api` again.", "exit": 3, "retryable": false, "fix": "pithy provision --env staging --yes" } }
```

The text path stays two lines. The action line already says what `fix` says, in a sentence — the same command, built in the same place, so the two cannot disagree. **A command a line names does not drop what a two-Worker project needs to run it**, whether the line is an action, a skip reason or a note, with or without a `fix`. A command that acts on one Worker names it with `--worker`, and `pithy provision --env <env>` carries its `--yes`. Where no single Worker can be named, the line names one command per Worker — ``run `pithy add email --worker api` or `pithy add email --worker web` `` — and there is no `fix`, because which one is the reader's choice. `--worker` is never a placeholder, since `--worker <name>` is refused wherever it is pasted. A value only the reader has, such as a URL, an app name or a secret's name, can still appear as `<…>`: `pithy dashboard connect --env staging --worker api --update --worker-url <url>`. A value the caller supplied is carried as it was given, shell-quoted and never read as a placeholder: `pithy add email --worker api --set 'fromName=Acme <hi@acme.io>'` names itself again with that `--set` exactly, and a run again keeps the caller's `--json`. A step whose confirmation phrase only a person can give says so rather than naming a command an agent would be refused: `pithy provision --env prod --yes with its --confirm phrase, which only a person gives`. A step that runs against production names a confirmation only where the command takes one: `pithy vector provision --worker api --env prod` is a person's decision, and says so with no `--confirm`, because `vector provision` has none. `packages/cli/src/ci/runnableCommands.test.ts` reads every `pithy …` in every package's shipped source, wherever it sits in a sentence, and reads any word after `pithy` as a command unless it is one of the few words prose about Pithy uses. So a command the CLI does not have, such as `with pithy login`, fails it. Each citation is checked against the same rules the builder holds, in a project with two Workers: the command exists, each flag exists on it, a required or meaning-changing flag such as `--env` is there, no value is a placeholder, and a command that acts on one Worker names `--worker`. It does not run the whole command. The lines a deployed Worker writes to its own log or to an HTTP caller are listed there by file, since a deployed Worker cannot name the `apps/` directory that provisioned it.

**When the failure came from a service Pithy does not control, that service's own answer is carried on the problem line, after the words `Cloudflare said:`** — its code, its sentence, and its documentation link, entries separated by semicolons. Pithy reports it rather than paraphrasing it. A refusal that names only what Pithy was attempting cannot tell a missing permission from a dead credential from an outage, and each of those has a different remedy:

```
Cloudflare request failed: Turnstile list widgets for 'app.pithy.sh'. Cloudflare said: 10000 Authentication error — https://developers.cloudflare.com/api/resources/turnstile/subresources/widgets/methods/list
A missing grant, a dead token and the wrong account all look the same here. Check the token for Account → Turnstile, then CLOUDFLARE_API_TOKEN, then CLOUDFLARE_ACCOUNT_ID.
```

**One line, and a word rather than an indent, for a reason that is not typography.** A `PithyError` raised inside a Workflow step crosses a durable boundary as a single string whose newline separates the sentence from the remedy, so an indented second line was declined whole at the far end and the operator got `core/workflow_failed` about durable execution instead of the answer. The same newline is what §3.3's action line is, so an upstream sentence containing one would forge a remedy Pithy never wrote. A word survives a step record, a `--json` line and a browser alike.

The action line says which part of that is known and which is concluded. Cloudflare answered `10000` for one call; whether the token is missing that product's grant, is dead everywhere, or is pointed at another account is something the operator can check and the CLI cannot, so the line orders those checks instead of asserting one. It names the permission group and not its level, because a failed read does not prove Edit was needed.

When the answer does not fit, the operation label is shortened first and whole entries are dropped from the end with a trailing `…` — never a link cut mid-URL, and never Cloudflare's half sacrificed to keep Pithy's.

### 3.4 Color tiers

The CLI runs in many terminals — light themes, dark themes, custom themes, transparent backgrounds, CI logs. The color layer respects this by using three tiers, picked deliberately per element:

| Tier | ANSI mechanism | Behavior |
|---|---|---|
| Terminal-themed attributes | `\033[2m` (dim), `\033[1m` (bold) | The user's terminal renders dim and bold correctly against any theme; no override of their colors |
| Terminal-themed basic-16 | `\033[31m`, `\033[33m`, etc. | The user's terminal defines what "red" looks like; works on light and dark themes equally |
| Truecolor (24-bit RGB) | `\033[38;2;R;G;Bm` | Exact color; used only when Pithy's brand color must remain constant |

Element-to-tier mapping:

| Element | Tier | Reason |
|---|---|---|
| Status arrow `▸`, primary text | None (default foreground) | Inherits terminal foreground; readable in any theme |
| Muted text (descriptions, paths, package names, section labels in command output) | Dim attribute | Reads as secondary against any background |
| Error text | Basic-16 red | User's terminal defines red; respects their theme |
| Warning text | Basic-16 yellow | Same reasoning |
| Help group headings, and `USAGE` / `COMMANDS` on the root screen (§4.3) | Basic-16 magenta + bold, and bold | The one help screen Pithy renders; bold marks the break, the user's terminal defines magenta |
| Saffron brand accent | Truecolor `\033[38;2;212;160;23m` (#D4A017); fall back to 256-color 178; fall back to no color | Brand mark; must be the same color everywhere it renders |

Where saffron appears (and only here):

- The `.` in `Done.` after successful operations
- Loading spinner glyphs during long operations
- Update notification "available" indicator
- Nowhere else — saffron earns its place by carrying meaning

Color is automatically **disabled** when:

- `NO_COLOR` env var is set to any value ([no-color.org](https://no-color.org/) standard)
- `process.stdout.isTTY` is false (piped output, CI logs without override)
- The terminal reports zero color support

Color is **forced on** when:

- `FORCE_COLOR` env var is set

**Implementation:** `picocolors` carries the terminal-themed tiers (zero-dep, ~1KB), but **not its detection** — picocolors reads any `CI` env as color-capable, and our output is parsed, so a CI runner or a piped consumer would find ANSI in `--json`. The seam decides for itself, once, from `NO_COLOR` / `FORCE_COLOR` / `isTTY`, and every colored character in the CLI flows through it — no raw ANSI anywhere else. Truecolor saffron is not exposed by `picocolors`, so it is written here directly.

The block below is `packages/cli/src/terminal/style.ts`, extracted verbatim and pinned by `packages/cli/src/terminal/styleDocs.test.ts`. Edit the seam and that test fails until this section is recaptured.

```ts
const SAFFRON_TRUECOLOR = "\x1b[38;2;212;160;23m"; // #D4A017
const SAFFRON_256 = "\x1b[38;5;178m";
const RESET = "\x1b[0m";

function supportsTruecolor(): boolean {
  const colorterm = process.env.COLORTERM;
  return colorterm === "truecolor" || colorterm === "24bit";
}

/**
 * Color is on only for an interactive terminal — never when the output is piped,
 * redirected, or captured. `NO_COLOR` forces it off, `FORCE_COLOR` forces it on
 * (the standard env overrides). We decide here rather than trusting
 * `pc.isColorSupported`: picocolors treats any `CI` env as color-capable, which
 * would bleed ANSI into our `--json` and `Done.` output the moment a CI runner
 * (or a piped consumer) reads it. Our output is parsed; a TTY is the real signal.
 */
function detectColor(): boolean {
  if (process.env.NO_COLOR) return false;
  if (process.env.FORCE_COLOR) return true;
  return Boolean(process.stdout.isTTY);
}

// Decided once at import, the way picocolors itself latches its detection.
const enabled = detectColor();

/**
 * The latched decision, for the one caller that needs the rule rather than a colored string: `bin.ts`
 * hands it to citty, which renders its own help and consults none of the above. Exported so the rule
 * lives in exactly one place — a second copy of it is how the help output came to disagree with every
 * other surface in the first place.
 */
export function colorEnabled(): boolean {
  return enabled;
}

/** The brand mark in terminal form. Truecolor → 256-color 178 → no color. */
export function saffron(text: string): string {
  if (!enabled) return text;
  return (supportsTruecolor() ? SAFFRON_TRUECOLOR : SAFFRON_256) + text + RESET;
}
```

**Pretty `--json` is colored through this seam too, and gated twice.** Indented JSON takes dim for its braces, brackets, commas and colons, and basic-16 cyan for its numbers, booleans and `null`; keys and string values stay plain. Saffron is deliberately absent — the list above is where it appears, and tinting every key on every line is the overuse this section exists to prevent. Color needs pretty to be on **and** this seam to say yes, so `NO_COLOR`, a pipe or a capture leaves valid indented JSON with no escape byte in it. **And it needs the stream it is writing to to be a terminal**: the seam latches on stdout, so on a run with stdout at the terminal and stderr redirected it would otherwise have painted a `{ "error": … }` line into a file something was about to parse. `FORCE_COLOR` still overrides that, which is what forcing means — the two bits are read separately for exactly this.

**Help is citty's below the root, and citty decides color for itself.** The root screen is Pithy's and obeys the table above (§4.3). Every screen under it — `pithy add --help`, `pithy secrets`, the screen shown after an unknown name — is citty's `renderUsage`, from its own private flag, latched at import from `NO_COLOR === "1" || TERM === "dumb" || TEST || CI` — not `isTTY`, not `NO_COLOR` set to any other value, not `FORCE_COLOR`. Left alone, `pithy --help | cat` writes escape codes into a pipe while every other surface goes plain. So `bin.ts` reads `colorEnabled()` and, when it is false, sets `NO_COLOR=1` before citty is loaded. That translation runs one way only: Pithy never deletes `CI` to force citty's color back on, because that would rewrite the environment of every child process the CLI spawns. Plain help in a CI log is harmless; ANSI in a pipe is not.

### 3.5 Tables and lists

For multi-row output (e.g., `pithy add --list`), use clean aligned columns with two spaces between, no border characters. The root help screen is the one exception, and a deliberate one: it keeps citty's right-aligned name column and four-space gutter so that it and every subcommand screen — which are citty's and cannot be changed — read as one program (§4.3).

```
auth          Authentication and session management
storage       Object storage in your own R2, with quotas and share links
leaderboard   Ranking across daily, monthly, and all-time windows
vector        Semantic search with schema-declared metadata filters
```

No ASCII art boxes. No Unicode borders. The whitespace is the layout.

### 3.6 Prompts

Prompts follow the voice. Short question, default in brackets, period if it's a statement:

```
Use TypeScript? [Y/n]
Project name: [my-pithy-app]
```

Default values shown in brackets. `Y/n` means default yes; `y/N` means default no.

**A prompt that can be answered from the account, is.** `pithy init` and `pithy worker add` ask where a Worker will answer, per environment, and offer the account's real Cloudflare zones rather than a free-text field — so a typo fails at `init` with a list of what exists, instead of at `deploy` with a Cloudflare error to decode. Where the account cannot be reached — no credentials, a token without `Zone:Read`, an offline laptop, credentials for another account than the project pins — the prompt says so in one line and falls back to free text. Scaffolding has never required the network, and this does not change that.

**Every one of these is skippable.** A project without a domain yet is legitimate, and most are on the first day; an empty answer writes no `domains` block at all, and adding one later is a config edit plus a deploy, never a rescaffold. A non-interactive run asks nothing and declares nothing — `domains` goes in `pithy.config.ts` directly, which is exactly what the prompt writes.

**A non-interactive run is one that may not ask (§1.2):** no terminal on stdin and stdout, `--json`, `--no-input`, or `PITHY_NONINTERACTIVE=1`. Every prompt is one of three kinds there. A prompt with a default — every question `pithy init` asks but the billing subject, the domain prompt, the screen sets `pithy ui add` offers, the scopes `pithy dashboard connect` grants — takes it silently. A prompt with no default — which Worker, a required `--set` option, the billing subject `pithy init` asks when a rail flag names a rail, the yes-or-no `pithy dashboard revoke-key`, `revoke-trust` and `disconnect` ask before acting — fails `input/required`, naming its flag (§3.3). A typed confirmation phrase, `pithy remove --drop`, and `pithy remove` itself under the switch, fail `core/person_required` instead, exit 5, with no `flag` key: the action line names the flag for the person, and the exit code tells an agent to stop and ask (§1.2, §3.8). A confirmation defaults to no, so a run that cannot ask is never taken as yes: it passes `--yes`, or the phrase, or it is refused. One confirmation is the deliberate exception: `pithy token forget`, when it cannot read whether the token has been used, asks at a terminal and drops the local copy when nobody can be asked. The token stays live, nothing on the account changes, `pithy token rotate` recovers an unwanted drop, and a token Cloudflare reports as never used is refused rather than asked about (`docs/commands/token.md`). No prompt waits on a person who was not asked for.

**And the declaration is the only place an origin is written down.** Every capability that needs a public origin asks the same question: `auth.baseURL` builds OAuth callbacks, magic-link URLs and the CSRF allowed-origin; `email.baseUrl` builds tracking and unsubscribe links; `payments`' Stripe return URLs decide where Checkout sends the browser back. Write a URL into any of them and you have written *one* environment's origin into all of them — which is how a staging deploy mails real users links into production, an unsubscribe from a staging test unsubscribes that person in production, and a staging payer lands in production on an account that bought nothing. Three capabilities, one mistake, three separate discoveries.

So it is derived, and **`pithy init` scaffolds the derivation** — an adopter who never thinks about it gets it right, and one who wants a literal can still write one:

```ts
const DOMAINS = {
  // staging: { pattern: "staging.api.example.com", zone: "example.com" },
  // prod: { pattern: "api.example.com", zone: "example.com" },
};

export const PUBLIC_ORIGIN = originFor(compositionEnvironment(), DOMAINS);

const config = { domains: DOMAINS, capabilities: [ … ], app };
```

**The CLI evaluates the config for the environment a command is about.** `pithy migrate`, `pithy upgrade`, `pithy provision` and `pithy deploy`'s pending count and kit Workers take an environment, and while each composes a Worker `compositionEnvironment()` answers it; `pithy dev` answers `dev`. `pithy ui add` and `pithy ui sync` compose the Worker once per environment for an Expo app's generated config, and `@pithy-sh/vite` evaluates it for the bundle's environment, so each client projection is that environment's. A command that spans every environment — `pithy doctor`, `pithy secrets`, a capability's own `provision` — reads the config once, where it answers `undefined`, and `pithy doctor`'s secret, migration, service-binding and worker-name checks compose each environment they judge in turn, `dev` included for secrets and migrations, so each environment's line is that environment's answer.

`originFor(environment, domains)` from `@pithy-sh/core/src/naming/domains` is the one answer to "where is this Worker reachable", and it is the same call `pithy` itself makes to generate `vars.BASE_URL` — so the Worker's runtime origin and the origins its capabilities were configured with cannot disagree. The declaration is **hoisted** because the origin has to exist before the capabilities that take it are constructed, and `domains: DOMAINS` beside them is the same object: one declaration, two readers. The prompt fills the const; it never writes a second `domains` key.

**A domain is an ASCII hostname.** `pattern` and `zone` are held to the same rule as every other hostname the kit reads — no scheme, no path, no port, at most 253 characters, and **no internationalized name**. `müller-shop.de` is refused, and so is `xn--mller-shop-9db.de`, which is the same name encoded. That last one is **Cloudflare Workers' limit rather than Pithy's**: a Worker Custom Domain on an internationalized name is refused by Cloudflare outright, so a `routes` entry carrying one would deploy and never answer. [Accepted limits](./ACCEPTED-LIMITS.md#internationalized-domain-names) records how that was established and the condition that would lift it.

**`pithy add` writes `PUBLIC_ORIGIN` for you**, unquoted, for every option whose manifest says its value is an origin — `auth.baseURL` and `email.baseUrl` today. A `--set` override still wins, because a Worker fronted by something Pithy does not know about has an origin no derivation can produce. And a project scaffolded before the constant existed keeps the manifest's literal rather than being handed an identifier nothing defines; `pithy upgrade` starts writing the constant the day the declaration lands.

Name it for the Worker, not for the capability that asked first. The first project to write this called it `AUTH_BASE_URL`, and that is part of why `email` and `payments` kept their hardcoded URLs for days — the constant read as auth's private business when it is the Worker's address.

#### Declaring a binding on your own app

Your Worker's `app` is a capability like any other, so it declares the Cloudflare bindings it needs the same way — in `requiredBindings`. `createBackend` refuses to boot without them, and `pithy doctor` names any stanza that lacks one, with the command that writes it. `pithy worker sync` writes every D1, KV, R2 and queue binding into every stanza of `wrangler.jsonc` (§6.5), and `pithy upgrade` writes every kind, those included, through the same writer.

```ts
const app = defineCapability({
  name: "board",
  requiredBindings: [
    { type: "hyperdrive", name: "HYPERDRIVE", target: "a76a99bc342644deb02c38d66082262a" },
    { type: "queue", name: "JOBS" },
    { type: "browser", name: "BROWSER" },
  ],
});
```

**Pithy creates what it owns and carries what you own.** A `d1`, `kv`, `r2` or `queue` binding gets its resource from `pithy provision`, per environment and per feature, named `<project>-<env>-<thing>` and honoring `scope: "global"` and `resource` exactly as a capability's do ([`docs/NAMING.md`](NAMING.md)). A queue is reaped by `pithy feature destroy` with the rest. Only its producer is written; a consumer is yours.

An `artifacts` binding names a namespace of Git repositories, and Pithy names it for you: `{ "binding": "ARTIFACTS", "namespace": "<project>-<env>" }` in every stanza, and `<project>-f<issue>-<slug>--artifacts` in a feature. There is nothing to create. Cloudflare makes a namespace the first time a repo is created in it. There is something to delete: `pithy feature destroy` reaps every repo in the feature's namespace, because a repo costs storage and nothing else removes it, and then the namespace. A namespace already gone, or never made, is nothing to do. `@pithy-sh/artifacts` is the capability that uses one.

The other kinds name something you stand up yourself, once, at the account: `hyperdrive`, `browser`, `images`, `analytics_engine_datasets`, `pipelines`, `mtls_certificates`, `dispatch_namespaces`, `ai`, `ratelimit` and `email`. `target` is the resource the entry addresses — the Hyperdrive config id, the certificate id, the stream, the dispatch namespace, or the dataset — and it is required wherever wrangler requires it. Each of these is written into every environment and carried whole into a feature. A declared `target` is one id, so every environment gets that id; to point production at its own Hyperdrive config, give `env.prod` its own entry, and Pithy leaves it alone. A stanza Pithy creates is seeded from the top level, which is `dev`. Most of these kinds name the same resource everywhere, so the new stanza takes dev's entry. Three do not: `email`, `hyperdrive` and `pipelines`. A `send_email` entry is where mail goes, a Hyperdrive config is one database's connection, and a stream feeds one sink. A feature inherits dev's. A declared environment starts with none of them, so an entry written for dev is never copied into production. A binding you declare is still written there, with its declared `target`, which is why production's own config goes in `env.prod`.

Deleting the declaration is how you decline one of your own bindings. `declinedBindings` is about what a capability declares.

**A wrangler key Pithy does not model is yours to write by hand.** Put it in `wrangler.jsonc` at the top level. Most such keys, like `placement` or `limits`, are inherited by every environment, so once is enough: no stanza needs a copy, Pithy writes none, and `pithy doctor` asks for none. The rest are keys wrangler does not inherit, such as `tail_consumers`, `containers` or `vpc_services`. Repeat each of those in every `env.<name>` stanza; `pithy doctor` reports a stanza that does not. A stanza Pithy creates copies them from the top level by the value's shape. A flat value comes down whole. A list starts empty, and so does every list one level inside an object, so `"unsafe": {"bindings": [ … ]}` arrives as `{"bindings": []}`. A feature loses those lists; repeat them under `env.feature` if your features need them.

#### Limiting a route

A route says how often each caller may reach it on its `describeRoute`, and declaring it installs the gate, the way `power` does. Past the limit the request answers `rate_limit/exceeded` (429).

```ts
app.post(
  "/ingest",
  describeRoute({
    summary: "Record an event.",
    verification: ["bearer", "session"],
    responses: { 204: { description: "Recorded." } },
    rateLimit: { key: "user", limit: 20, period: 60 },
  }),
  requireAuth(),
  validate("json", Event),
  handler,
);
```

`key: "user"` counts each signed-in user, and `key: "ip"` counts each client address. `period` is 10 or 60 seconds, the only two Workers Rate Limiting accepts. The gate runs after the power gate, so a caller whose role is refused spends nothing. A `user` limit on a route whose `verification` admits anyone but a `bearer` or `session` caller is refused whenever the route table is read, so `pithy worker sync` and `pithy deploy` refuse it naming the route, and the Worker refuses the first request to that capability's routes. The OpenAPI document states each limit as `x-pithy-rate-limit` on its operation.

Each limit is enforced by a Workers Rate Limiting binding, and you never write it. `pithy worker sync` writes one per policy into every stanza (§6.5), named for it: `ROUTE_RATE_LIMIT_20_PER_60S`. Routes declaring the same policy share the binding and keep their own budgets, because each counts under a key naming its method and path. The capability's routes require every one they declare when they load, so a Worker missing one fails the first request to those routes naming it, and never serves the route unlimited.

An oversized request body is `core/payload_too_large` (413), thrown as `PayloadTooLargeError`. Hono's own body limit answers the same code through `pithyErrorHandler`.

#### Declining an optional binding

A capability marks a binding `optional` when its own code has a path for the binding's absence — `@pithy-sh/support`'s `SUPPORT_BUCKET` is one, and `resolveStore` answering `undefined` is that path. Most of the time you never think about it: a capability declares an optional binding only when its config asks for the feature behind it, so turning the feature off makes the binding disappear and there is nothing to decide.

Sometimes the feature is on and the resource is deliberately not there. Name the binding in `declinedBindings`, with the reason:

```ts
const config = {
  domains: DOMAINS,
  capabilities: [ … ],
  declinedBindings: {
    SUPPORT_BUCKET: "no R2 in this account yet; the inbox runs without stored bytes",
  },
  app,
};
```

`pithy upgrade` leaves it out of `wrangler.jsonc`, and `pithy doctor` reports it as declined rather than missing — so a stanza you delete by hand stays deleted instead of coming back on the next upgrade.

`pithy provision` honors the same declaration: it creates no Cloudflare resource for a declined binding and writes no entry for it, and it prints what it left out, with your reason. Both halves matter, because stopping the upgrade writing the binding while still creating the bucket hands you exactly the resource you declined. It says so in the run rather than only in `pithy doctor`, because removed work leaves no other trace — [`docs/commands/provision.md`](commands/provision.md) has the lines.

**The reason is required, and it is the point.** A binding simply absent is indistinguishable from one somebody forgot, which is the state this replaced. `pithy doctor` prints your sentence back on every run, so write it for whoever reads the report next.

**Reach for the capability's own config first.** Turning attachments off is a better answer than declining the bucket, because the capability then declares nothing at all. This is the escape hatch for the case a config option does not cover.

Three declines are refused, and `pithy upgrade` stops before it writes anything rather than half-reconciling the Worker:

- **A required binding.** `optional` is the capability's statement that its code has a path for the absence. A required binding has none, so leaving it out is a boot failure, not a configuration.
- **A Workflow.** `optional` there means *not provisioned yet* — `pithy <capability> provision` is the fix, and declining only hides the instruction.
- **A Durable Object.** A class migration tag is written once and never revisited, so a decline arriving after an upgrade cannot undo what that upgrade stamped.

A decline naming a binding nothing composes is reported and never fatal: `pithy remove <capability>` leaves exactly that state, and a failure no command could clear would be worse than the line that names it. Declining also never *deletes* a binding an earlier upgrade wrote, and never deletes the resource behind it — `pithy provision` says `Not created by this run` for exactly that reason. `pithy doctor` names the environments the binding survives in, and removing them is your call.

#### Pinning a generated value

Some binding entries carry a value `pithy` generates for you. A rate limiter's `namespace_id` is the one that exists today: it is derived from the project's name, the environment, the Worker's `apps/` directory and the binding. Cloudflare counts every limiter in an account that holds one id together, and with the four hashed into 10000 through 999999999, two limiters landing on one id is very unlikely. Without a `name` in the root `pithy.config.ts` no id is derived: `pithy add` refuses to run, and `pithy upgrade` and `pithy worker sync` skip the limiter and say why. [`docs/NAMING.md`](NAMING.md) has the rule, and what a new environment does with a copied id.

That entry is written once, when the capability is composed or `pithy worker sync` first writes a route's limiter. Only `pithy worker rename` changes its id later, and only one derived for the old name. So when the kit changes how a value is derived, a project that already has the old one keeps it — and keeps it silently, because the config is valid and every check passes. `pithy doctor` reports the difference, and states both numbers:

```
    bindings     AUTH_RATE_LIMITER (ratelimit) namespace_id is 3093, and the kit writes 48210377 (dev), 612094518 (staging), 90355126 (prod) today
                 Limiters on one id count together, in every Worker in the Cloudflare account.
                 Yours may be deliberate, so nothing rewrites it.
                 Change it, or name it in pinnedBindings to settle the line.
```

**Nothing rewrites it, and that is the design.** A `namespace_id` is a live budget's identity — two bindings on one id share one counter — so changing it re-partitions traffic that is already flowing. And a value you tuned looks exactly like one that merely predates a change. Only you know which yours is.

Two edits settle the line, and either is correct. Change the value in `wrangler.jsonc` to what the kit writes, or keep yours and say so:

```ts
const config = {
  domains: DOMAINS,
  capabilities: [ … ],
  pinnedBindings: {
    AUTH_RATE_LIMITER: "20/60 is our upstream quota; this id is the budget we've been running",
  },
  app,
};
```

**The reason is required here for the reason it is required on a decline.** A pinned value still prints on every run, with your sentence where the instruction was — so the next person reads a decision rather than a difference. A pin whose value already matches the kit, or which names a binding this Worker does not compose, is reported as stale and never fails anything. With no project name there is nothing to compare, so no difference is reported and no pin is called stale. Stale stays green because accepting the kit's value leaves exactly that state, and a red no command could clear would be worse than the line naming it.

The comparison covers only values the kit owns. A limiter's `limit` and `period` are yours to tune and are never reported; a D1 `database_name` is held to the name `pithy provision` composes for that Worker by `pithy doctor`'s `Resource names:` block, never here; a `workflows` entry has its own line under `Workflows:`.

**An environment absent from `domains` resolves to `http://localhost`, never to another environment's origin.** An undeclared environment is an unpublished one, and the only unpublished environment is the local one — so the fallback fails closed: a link that goes nowhere, which is useless rather than harmful. A *deployed* environment must never keep it, and it cannot: `pithy deploy --env <name>` refuses an environment whose config declares no origin, and `pithy doctor` reports it first.

**One origin deliberately does not derive: `controlplane.issuer`.** It is an identity, not an address. A connection stores the issuer it was created with and verification checks that stored value, so a per-environment issuer would make a connection minted in staging unverifiable in production. That may well be the better isolation, but it is a decision about trust rather than about reachability — write it, do not derive it.

#### Declaring a Worker's vars

A plain wrangler var — a tunable, a feed address, a threshold — is declared with `defineVars` from `@pithy-sh/core/src/worker/vars` and set as `vars` in the Worker's `pithy.config.ts`, beside `domains` and `capabilities`. Declare it in a module of its own, so the Worker's code imports the declaration without importing its config:

```ts
// apps/stats/src/vars.ts
import { defineVars } from "@pithy-sh/core/src/worker/vars";
import { z } from "zod";

export const VARS = defineVars({
  READY_AFTER_MINUTES: {
    description: "Minutes after the cron the next file is ready.",
    schema: z.coerce.number().int().min(0),
    default: 15,
    environments: { prod: 30 },
  },
});
```

```ts
// apps/stats/pithy.config.ts
import { VARS } from "./src/vars";

const config = {
  domains: DOMAINS,
  capabilities: [ … ],
  vars: VARS,
  app,
};
```

Each var takes four things. **`description`** is one line saying what it is, and it is required: the type refuses a var without one, and so does `defineVars` for a config the compiler never saw. **`schema`** is the Zod schema its value parses under. **`default`** is the value every environment gets that names none of its own. **`environments`** is optional, keyed by environment: `dev` is the top-level stanza, and `staging`, `prod` or any environment the root `pithy.config.ts` declares is that `env.<name>`. The default and every environment value are held to the schema when the declaration is built, and a value must be JSON, because that is what wrangler stores. A name is letters, digits and underscores, and never one every object already has, like `constructor` or `toString`.

**The Worker reads them typed.** `VARS.read(env)` parses each var out of the Worker's `env` and returns the values typed by their schemas, with the default in place of one that is missing or does not parse, so no app code parses a var or falls back by hand:

```ts
import { VARS } from "./vars";

const { READY_AFTER_MINUTES } = VARS.read(env); // number
```

**A var that fell back is reported in the same read.** `VARS.read(env, { onFallback })` calls `onFallback` once for each var given its default, in declaration order, with a `VarFallback`: `name`, the `raw` value `env` held (`undefined` when it held none), `reason` (`missing` or `invalid`), `problem`, the one-line reason `parseVar` gives, and `issues`, the schema's own Zod issues (none for a missing var, and the plain-decimal rule as one `custom` issue, with that rule as its `problem`, for text a number schema would read as a number written another way). The values returned are the same with it or without it, so nothing parses a var a second time to find out. A read of an `env` already read returns the values parsed the first time and calls `onFallback` again for the same vars, so a Worker that warns once per isolate keeps its own record of what it warned about:

```ts
import type { VarFallback } from "@pithy-sh/core/src/worker/vars";
import { VARS } from "./vars";

const warned = new Set<string>();

function warnOnce({ name, raw, reason, problem }: VarFallback) {
  const key = `${name}=${String(raw)}`;
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`${name} ${reason}: ${problem}. Using the default.`);
}

const { READY_AFTER_MINUTES } = VARS.read(env, { onFallback: warnOnce });
```

**A value that arrives as text**, the way a `.dev.vars` line does, is tried as it is first. A number written as text is a plain decimal: an optional sign, digits, and an optional fraction. `15`, `-3`, `+3` and `1.5` parse; ` 15`, `15 `, `1e3`, `0x10`, `1.`, `.5` and an empty value do not, under `z.number()` or `z.coerce.number()` alike, and whatever a transform makes of the number, so a `.dev.vars` line `READY_AFTER_MINUTES=1e3` falls back to the default 15. `pithy worker sync` and `pithy doctor` judge `wrangler.jsonc` stanzas by the same rule, so `"READY_AFTER_MINUTES": "1e3"` held there as a string is named invalid and kept as it is; neither reads `.dev.vars`. An object, array or boolean var is written as its JSON (`{"beta":true}`, `[1,2]`, `true`), and its text is decoded as JSON when the schema refuses it as it is, a schema that transforms the decoded value into a number included. A schema that takes the text itself, such as `z.string().regex(/^\d+m$/).transform(toMs)` for `5m`, is held to its own rule. A number `wrangler.jsonc` stores as a JSON number parses as written.

**A capability declares the vars it reads the same way**, as the `vars` option of its `defineCapability` call, built with `defineVars`. That is the `Capability` object the CLI loads, not `pithy.manifest.json`: a `vars` key in the manifest file is never read. They are written into every stanza of every Worker composing it, beside the Worker's own. A name two sources declare — the Worker and a capability, or two capabilities — is refused by `pithy worker sync` before anything is written, naming both.

`pithy worker sync` writes every declared var into the top-level `vars` and every `env.<name>.vars` (§6.5), `pithy provision` writes them into the stanza it provisions, a feature's generated one included ([`commands/provision.md`](commands/provision.md)), and `pithy doctor`'s `Worker vars:` block names a stanza that drops one ([`commands/doctor.md`](commands/doctor.md)). Secrets are not vars: they stay in the Secrets Store.

### 3.7 One pinned region, for one command

**§3.1's rule holds everywhere but one place.** `pithy dev` renders a live roster at the foot of a real terminal — a repainting region beneath the session's own output. It is the only command with one, and the exception is written down here rather than left as something a reader has to notice.

The rule it does not break is the one §3.1 and `terminal/progress.ts` actually state: a run's history is printed once and never redrawn. The stream above the roster is exactly that — the roster is **state**, not history, and it collapses nothing. One exception, on screen only: a resize drag across more than one size rebuilds the visible screen, writing the lines still on it a second time at the new width (`docs/commands/dev.md`). Scrollback is never touched. What `progress.ts` refuses is a repainting line that *replaces* the scrollback a developer reads an error out of, and a footer replaces none of it.

Two differences from a plain run are deliberate, and both are narrow. **Worker output is hidden until asked for**, because the roster is what the footer is for and five workers' startup chatter is what buried it — with a worker that fails or stalls revealing itself, so nothing is ever quietly lost. And **the banner leaves out what the roster already says**: the `name: http://localhost:####` list, the `Starting …` line, `Ready.`, and the `Dev login:` line are each the same facts the table and its key bar hold a line below. Everything else a plain run writes, a footer run writes too, byte for byte, in the same order — the delivery verdict and the log path included, the first because the roster cannot carry it and the second because hidden output makes it matter more.

**The session logs are record-for-record identical either way, and that is the half that matters.** They are the record a session is read back from — one JSONL file per worker under `<config>/<project>/logs/`, read with `pithy dev logs` — so nothing a renderer decides may change them: hidden output still goes there in full, and each worker's port is recorded with its `spawned` event independently of the banner. `dev/orchestrator.test.ts` holds both halves: the records identical, and the terminal differing by exactly the lines named above.

Why `pithy dev` and nothing else. It is the only command that supervises several long-lived processes at once, so it is the only one whose state is not a line anywhere — it is the fold of every line so far, and by the time a developer wants it those lines have scrolled. `readyWatch`'s `Still waiting on:` line exists because of precisely that, and answers it one deadline at a time. Every other command is a single run with a beginning and an end, and its scrollback **is** its state.

The exception is bounded by four things, and each is a gate rather than a note:

- **Plain is what anything automated gets.** `--json`, a pipe, CI, `TERM=dumb` and `PITHY_NO_TUI` all render the stream and nothing else. A CI log is what §3.1 exists to protect.
- **The roster adds a region; it never *rewrites* a line.** It omits the lines named above, and nothing else. `dev/orchestrator.test.ts` runs one scripted session through both renderers and fails if either one's session logs differ at all, or if the terminal differs by anything other than the superseded addresses.
- **No new color.** Every element lands on a tier §3.4 already defines, including the saffron spinner on a worker mid-wait — which is §3.4's own "loading spinner glyphs during long operations", and `progress.ts`'s "single indivisible wait".
- **Nothing leaves the normal screen buffer.** No alternate screen and no clear-screen, so the session's output is still in the terminal afterwards. `dev/tui/devTui.pty.test.ts` asserts that on a real pty.

A second command wanting a pinned region is a new argument to be made here, not a precedent to inherit.

### 3.8 Exit codes

**A failed run's exit code says what to do next.** Every failure used to exit 1, so a bad flag, a project nobody provisioned, a Cloudflare outage and a step only a person may take looked the same to a script. Each kind has its own code now:

| Exit | Class | Meaning | The agent should |
|---|---|---|---|
| `0` | — | Done | Continue |
| `1` | `failed` | Unclassified failure | Read the error |
| `2` | `usage` | Usage or validation | Fix the call |
| `3` | `precondition` | Precondition unmet | Run the `fix` command |
| `4` | `upstream` | Upstream or transient | Retry with backoff |
| `5` | `person` | Needs a person | Stop and ask |
| `130` | — | Interrupted | Stop |
| `141` | — | Output closed early | Read what arrived |

**A script should test for non-zero, not for `1`.** `if pithy deploy --env staging; then …` keeps working; `[ $? -eq 1 ]` does not, because most failures are no longer 1.

What lands in each class:

- **2, usage.** The call is wrong and a different call fixes it: an undeclared flag, a value a flag does not take, a name that matches nothing (`--worker`, `--client`, the Worker `pithy worker remove` names), an unknown command, `input/required` (§1.2), `validation/invalid_input`.
- **3, precondition.** The call is right and something it depends on is missing: no Cloudflare credentials, an environment with no resources behind its bindings, a resource that is not there, a project with no `name`, a capability the project does not compose — whose `fix` is `pithy add <capability>`, runnable as written with nobody to ask: `--worker` naming the `apps/` directory whenever the project has more than one Worker, `--with-prerequisites` whenever the capability's manifest declares any, and no `fix` at all where no single Worker can be named or a required option has no default to pick — and a config out of step with itself, such as a declared origin nothing routes, whose `fix` is the `pithy worker sync` that `pithy doctor` names for it. A Worker named with `--worker` that does not compose the capability is a usage error instead: another `--worker` is the fix. `core/precondition_failed`, `core/not_found`, `core/conflict` and the other 401, 403, 404, 409 and 410 codes. This is the class that carries `fix` most often.
- **4, upstream.** A service Pithy does not control failed or asked for less traffic: `core/upstream_failed`, `core/upstream_timeout`, the 429s, 502s, 503s and 504s. The one class with `retryable: true`.
- **5, person.** A typed confirmation phrase, `pithy remove`, a credential rolled at its issuer that the store never took, a store `pithy secrets verify` found something wrong with, a `pithy migrate` that wrote secret-table migrations for a person to review. No retry or variation fixes these. `core/person_required` never carries `fix`.
- **1, failed.** Pithy itself broke, or a code it cannot classify — an adopter's own code included. A run that reports and found something — `doctor` with a finding, `deploy` or `upgrade` with a failed item, `ui sync` with an uncovered route — exits 1 too: its report is the answer, not one error. A `deploy` whose failed Worker row carries `exit` exits with the first such row's `exit` — 3 when Cloudflare refused the credentials after an earlier Worker already had a row.
- **130.** Ctrl-C at a prompt. `@clack/prompts` reads in raw mode, so the interrupt arrives as a cancel; it exits 130 as a signal would. A person who answers **no** to a confirmation exits 1.
- **141.** The reader closed the pipe before the output was done — `pithy schema --json | head`. Node ignores `SIGPIPE`, so the write sees `EPIPE` instead of the process dying of the signal; the run ends quietly with the code the signal would have left, 128 + 13, as 130 does for an interrupt. Nothing is printed: the reader has gone. Not 0, because the output was cut short, and `set -o pipefail` reports it as it would for any other program.

**Every kit error code has exactly one class.** The table is `packages/cli/src/terminal/exitClass.ts`, keyed on `KitErrorPayload`'s codes and checked against them by the compiler and by `exitClass.test.ts`, so a new code cannot ship unclassified. `pithy schema --json` publishes it from the installed binary, as `exitCodes` and `errorCodes`, and `docs/catalog.generated.json` carries the same rows: each `errorCodes` entry carries `exitClass`, `exit`, `retryable` and `remedy` beside its `code` and `status`.



---

## 4. Help text

Help is **citty's everywhere but the root**. `pithy add --help` and every screen below it are rendered by citty's own `renderUsage` from the command tree in `packages/cli/src/main.ts`: the description line, the `USAGE` line, the `ARGUMENTS` / `OPTIONS` / `COMMANDS` blocks, the column alignment, and the closing pointer. The root screen — bare `pithy`, `pithy -h`, `pithy --help`, and the screen after an unrecognized name — is `packages/cli/src/help/rootUsage.ts`, because it groups its commands under headings and a heading is a thing we style (§4.3). Below the root, Pithy writes the copy and citty writes the layout. So the brevity rules bind where we actually hold the pen — each command's `meta.description` and each argument's `description` is one line, sentence case, no period unless it is a full sentence.

The two transcripts below are captured from the real binary and pinned by `packages/cli/src/binDocs.test.ts`. Reword a description in `main.ts`, add a command, or add a flag, and that test fails until this section is recaptured. `v<version>` stands in for the installed version — the one part of the output that varies.

**A command that names no action is asking what it can do, and being answered is a success.** One rule, at every level: bare `pithy` prints the command list and exits 0, and so does a group with no subcommand — `pithy secrets`, `pithy worker`, all fourteen. Nothing is printed after the help, because the list *is* the answer to the missing command; repeating it as a complaint is the CLI arguing with a user it has just served. Exit 0 is what makes `pithy && next` and a bare invocation in a CI step work, and it is what keeps `bun run pithy` from adding `error: script "pithy" exited with code 1` under a successful help screen.

A name that is **not** a command is a different thing. `pithy nonsense` is a mistake, not a question: it names what was not recognized, shows the help, and exits 2.

**And a name is a command only when the tree declares it.** Every `subCommands` is an object literal, so `Object.prototype` used to be in scope for every lookup at every level: `pithy valueOf` called `Object.prototype.valueOf` with no receiver and died on a raw `TypeError` under a crash banner, and `pithy constructor` called `Object`, took the `{}` it returned for a command definition, ran nothing, and exited **0**. `ownNamesOnly` in `dispatch.ts` copies each record onto a null prototype on its way to citty, so an inherited name resolves to nothing and takes the `pithy nonsense` path — named, help shown, non-zero. Done once, for the whole tree, and lazily: a subcommand thunk is wrapped, never called.

The rule lives in `packages/cli/src/dispatch.ts`, once, and is applied before citty parses — citty throws `E_NO_COMMAND` for the root and for every group, and would answer it with usage, the message and a failure. A group added later inherits the rule with nothing to remember. Everything citty does refuse — an unknown name, a missing argument — goes through `runTree` beside it, which shows the usage of the deepest command named, prints the message, and exits 2 (§3.8). Under `--json` the refusal is the one `validation/invalid_input` line instead, and stdout stays empty.

### 4.1 Top-level help

`-h` / `--help` resolves to the root, and `bin.ts` answers it with the screen below before citty parses; a `--help` one level down is still citty's builtin. `-v` / `--version` is answered by `bin.ts` too, because citty's builtin only fires when the flag is the sole argument (§1.2). Both work, neither is listed under `OPTIONS`, and `--version` prints the bare version and nothing else. There is no `Docs:` footer; the screen closes with a pointer at per-command help. Bare `pithy` prints this same screen and exits 0, and so does `pithy nonsense` — with the name it did not recognize on stderr, and a non-zero exit.

```
$ pithy --help
A backend kit for Cloudflare Workers. (pithy v<version>)

USAGE pithy <command> [OPTIONS]

COMMANDS

  Project
        init    Scaffold a new project
         add    Add a capability
      remove    Remove a capability — the manual, interactive inverse of add
      worker    Manage the project's Workers under apps/ (the dev/deploy registry)
          ui    Scaffold and wire a front end served by one of the project's Workers
     upgrade    Reconcile each worker's installed capabilities with its pithy.config.ts and wrangler.jsonc
    contract    Write each worker's OpenAPI and AsyncAPI documents
     privacy    Declare privacy classes and find unmarked fields

  Develop
       setup    Make this checkout ready to develop: install, secrets, migrate, ports, seed
         dev    Run every worker locally under one supervisor
     migrate    Run migrations for an environment
        seed    Seed an environment from your Zod-typed fixtures
     feature    Set up and tear down an isolated, fully-provisioned feature environment

  Operate
   provision    Create an environment's own Cloudflare resources, wire them into each Worker, then migrate
      deploy    Deploy to Cloudflare Workers
         env    Inventory every worker's environments: bindings, ids, provisioned state, dashboard links
      backup    Back up every D1 an environment's Workers bind
     restore    Restore a backup into an empty D1
  cloudflare    Sign in to Cloudflare, and choose which session each directory uses
       token    Mint and manage scoped Cloudflare API tokens
   dashboard    Connect, rotate, revoke, and inspect a management client (control-plane seam)
       audit    Verify the audit trail's hash chain, and lock its checkpoints
         mcp    Serve your Worker's admin routes to an AI agent, over MCP
    workflow    Start a Workflow by hand, list them, and follow an instance

  Capabilities
     secrets    Manage encrypted secrets
       email    Provision and manage the email infrastructure
       media    Provision and manage the media infrastructure
    payments    Provision the reconciliation Workflow, and run a pass on demand
     storage    Provision and manage the storage infrastructure
     support    Provision and manage the support inbox infrastructure
     testers    Run a closed test: cohorts, roster, the clock, and the daily pass
   lakehouse    Sync, backfill and tear down the lakehouse tables on Cloudflare Basin, run materializations and deletes
   turnstile    Provision and manage Turnstile widgets
      vector    Provision, reset, and re-embed the vector indexes

  Toolchain
      doctor    Check the toolchain, project, and for a new CLI version
       alias    Install the `p.` shortcut for `pithy`
  completion    Install tab completion for `pithy`, or print a shell's script
        docs    Connect the Pithy documentation server to your AI coding agent
      schema    Describe every command, flag, payload and error code as JSON

Use pithy <command> --help for more information about a command.
```

### 4.2 Subcommand help

Same renderer, one command deep. `pithy add` is the representative case — a positional argument and eight flags. Help never enumerates the capability catalog: `pithy add --list` is the command for that (§3.5), and it reads the installed set, which no static block can.

```
$ pithy add --help
Add a capability (pithy add v<version>)

USAGE pithy add [OPTIONS] [CAPABILITY]

ARGUMENTS

  CAPABILITY    Capability name, e.g. auth

OPTIONS

                --list    List the capabilities you can add (Default: false)
     --worker=<worker>    Which worker to wire it into (apps/<name>)
           --set=<set>    Override a config option: --set key=value (repeatable)
       --floor=<floor>    With mcp, who may connect an agent: signed-in, power:<name> or entitlement:<name>
               --eject    Copy the capability's source into your repo and own it (no upgrades) (Default: false)
               --force    With --eject, overwrite an existing local copy (discards edits) (Default: false)
  --with-prerequisites    Compose the capabilities this one requires, if they aren't composed yet (Default: false)
             --dry-run    Show the plan and write nothing (Default: false)
                --json    Machine-readable output (Default: false)
```

### 4.3 Color in help

**The root screen is ours. Every screen below it is citty's.** Bare `pithy`, `pithy -h`, `pithy --help` and the screen after an unrecognized name all resolve to the root, and `bin.ts` renders that one itself through `help/rootUsage.ts` — the group headings are the reason, and a heading is a thing we style. Nothing else moved: `pithy add --help`, `pithy secrets`, and every group screen are still citty's `renderUsage`, byte for byte.

So the table splits in two.

The root screen, rendered through `src/terminal/style.ts` and therefore bound by §3.4:

| Element | Tier | Whose choice |
|---|---|---|
| Group headings | Basic-16 magenta + bold | Pithy |
| Section labels (`USAGE`, `COMMANDS`) | Bold | Pithy |
| Command names (left column) | Basic-16 cyan | Pithy |
| Descriptions (right column) | Default foreground | Pithy |
| The description line, `(pithy v<version>)` included | Dim attribute | Pithy |
| `pithy <command> --help` in the closing line | Basic-16 cyan | Pithy |

Every subcommand screen, rendered by citty, which consults none of that:

| Element | Rendered as | Whose choice |
|---|---|---|
| The description line, `(pithy add v<version>)` included | Gray | citty |
| Section labels (`USAGE`, `ARGUMENTS`, `OPTIONS`, `COMMANDS`) | Bold + underline | citty |
| The usage line after `USAGE` | Cyan | citty |
| Argument names, flag names, command names (left column) | Cyan | citty |
| Descriptions (right column) | Default foreground | citty |
| The `(Default: …)` and `(Required)` hints | Gray | citty |
| `pithy <command> --help` in the closing line | Cyan | citty |
| Every word of copy inside those columns | — | Pithy |

The root screen keeps citty's shapes on purpose — the same right-aligned name column, the same four-space gutter, the same closing pointer — because the two screens sit one keystroke apart and a root screen that repainted itself would read as a different program. That is also why §3.5's two-space rule does not reach it. One difference is deliberate: citty's gray is our dim, which is §3.4's tier for muted text and renders correctly against a light theme where gray does not.

**Piped, both go plain — and that is a translation, not an agreement.** The root screen reads §3.4: `NO_COLOR` at any value off, `FORCE_COLOR` on, otherwise `isTTY`. citty reads a private flag latched at import from `NO_COLOR === "1" || TERM === "dumb" || TEST || CI`, and consults nothing else — not `isTTY`, not `FORCE_COLOR`, not `NO_COLOR=0`. `bin.ts` bridges the two in one direction: when Pithy's rule says color is off, it sets `NO_COLOR=1` before citty is loaded. So `pithy --help | cat` and `pithy add --help | cat` are both plain, and neither writes an escape code into something being parsed.

**The reverse is left alone, and that is where the two screens diverge.** With `CI` set, or `TERM=dumb`, on a terminal Pithy calls color-capable, Pithy says on and citty says off: the root screen carries color and every subcommand screen does not. Closing it would mean deleting `CI` from the environment of this process and of every wrangler and bun the CLI spawns — a far larger lie than an uncolored screen in a CI log. The divergence stays, in the direction that cannot corrupt anyone's output.

Column alignment is citty's, and the root screen copies it: each column pads to its widest cell, never to the terminal, so help looks identical at any width and the left column is right-aligned. Nothing in either renderer reads `process.stdout.columns`, which is what lets `binDocs.test.ts` pin both screens byte for byte and get the same answer on every machine.

There is still no saffron in help, and no banner. Group headings carry the structure; saffron carries meaning, and "which section is this" is structure. The wordmark belongs on the website, not in the terminal.

---

## 5. Update notifications

Pithy checks for new CLI versions in the background, notifies the user when one is available, and never auto-updates anything.

### 5.1 Cadence

- Background check at most once every 24 hours
- Result cached in `~/.config/pithy/state.json` (POSIX) or `%APPDATA%\pithy\state.json` (Windows)
- Cache contents: last-check timestamp, latest known version, detected installer, notifier opt-out state
- The check fires off-thread via `setImmediate` after the current command's primary work completes — it never blocks command execution

The registry query:

```
GET https://registry.npmjs.org/@pithy-sh%2Fcli/latest
```

If the request fails (offline, network issue, registry hiccup), Pithy silently keeps using the cached value. Update checks are non-essential; they must never break the actual CLI.

### 5.2 Notification output

Notifications are written to **stderr** (never stdout) at the end of any successful command, after `Done.`:

```
$ pithy add auth
▸ Installing @pithy-sh/auth...
▸ Updating wrangler.jsonc...

Done.

pithy 1.3.0 available. You have 1.2.0.
Update: bun install -g @pithy-sh/cli
```

The word `available` and the new version number render in saffron when color is supported. Everything else uses the dim/default conventions from Section 3.4.

Conditions for showing the notification:

- stderr is a TTY (don't pollute piped output or CI logs)
- `PITHY_NO_UPDATE_NOTIFIER` is unset
- A newer **minor or major** version exists (patch versions are suppressed unless flagged)

For **major** version bumps, the notification adds a changelog pointer:

```
pithy 2.0.0 available. You have 1.4.0. (Major release — see changelog.)
Update: brew upgrade pithy
Changelog: https://pithy.sh/changelog/2.0
```

For **patch** version bumps (`1.2.0` → `1.2.1`), notifications are **suppressed** unless the release is flagged with `pithy:security` in its release metadata. Patch noise trains users to ignore notifications; reserving the surface for meaningful updates keeps it useful.

Version comparison comes from `parseSemver` and `compareSemver` in `@pithy-sh/core/src/semver/semver` — the same primitive any capability ranking versions uses. The notifier then **narrows** it: `parseVersion` keeps `major.minor.patch` and drops the prerelease, so `1.3.0-rc.1` and `1.3.0` are the same version here and nobody on the stable channel is nagged about a release candidate. The narrowing lives in `packages/cli/src/notifier/version.ts`, not in the primitive, because the notifier is the only caller that wants it.

### 5.3 Installer detection

Pithy detects which package manager installed the binary by inspecting `process.argv[1]`. The detection is path-based:

```ts
const INSTALLERS = ['npm', 'pnpm', 'yarn', 'bun', 'deno', 'brew', 'unknown'] as const;
type Installer = (typeof INSTALLERS)[number];

// Deno's npm cache: `$DENO_DIR/npm/<registry host>/<package>/<version>/…`.
const DENO_NPM_CACHE = /\/npm\/[^/]*[a-z]\.[a-z]{2,}\//i;

function detectInstaller(): Installer {
  const binPath = (process.argv[1] || '').replace(/\\/g, '/');

  if (binPath.includes('/.bun/')) return 'bun';
  if (binPath.includes('/.deno/')) return 'deno';
  if (/\/pnpm\/|\/\.pnpm\//.test(binPath)) return 'pnpm';
  if (/\/(?:home|linux)brew\/|\/Cellar\//.test(binPath)) return 'brew';
  if (/\/\.yarn\/|\/yarn\/global\//.test(binPath)) return 'yarn';
  if (DENO_NPM_CACHE.test(binPath)) return 'deno';
  if (/\/npm\/|\/node_modules\//.test(binPath)) return 'npm';

  return 'unknown';
}

function upgradeCommandFor(installer: Installer): string {
  switch (installer) {
    case 'bun':  return 'bun install -g @pithy-sh/cli';
    case 'pnpm': return 'pnpm add -g @pithy-sh/cli';
    case 'yarn': return 'yarn global add @pithy-sh/cli';
    case 'deno': return 'deno install --reload -f -g -A -n pithy npm:@pithy-sh/cli';
    case 'brew': return 'brew upgrade pithy';
    case 'npm':
    case 'unknown':
    default:     return 'npm i -g @pithy-sh/cli';
  }
}
```

The detection runs once and is cached in the state file. Unknown installs default to `npm` — anyone with Node has npm, so the fallback is universal.

**Deno is detected by its cache, not by its install root.** `deno install -g npm:@pithy-sh/cli` writes a shim at `$DENO_INSTALL_ROOT/bin/pithy`, but the module deno executes — and so `process.argv[1]` — is the one it resolved into `$DENO_DIR/npm/<registry host>/@pithy-sh/cli/<version>/dist/bin.js`. That directory is literally named `npm`, so the generic npm test claims it unless the deno test runs first, and a deno user is told to run `npm i -g`: a second copy under npm's prefix, and the shim they actually invoke left stale. The `/.deno/` test only ever matched the shim. `DENO_DIR` is user-settable and its platform defaults (`~/.cache/deno`, `~/Library/Caches/deno`, `%LOCALAPPDATA%\deno`) share no segment, so the mark is the layout below it: a directory named `npm` whose child is a registry hostname — matched by shape, because an adopter on a mirror caches under their own host. See #582.

**Every one of those commands must resolve the registry's `latest` tag, never a range an earlier install recorded.** That rules out the update verbs. `bun update`, `pnpm update` and `yarn global upgrade` each honor the range written into the global manifest when the binary was first installed — and for a `0.x` release a caret pins the *minor*, so `^0.5.0` can never reach `0.7.1`. They run, report success, and install nothing. The install verbs name no range: they resolve `latest` and rewrite what is recorded. Deno needs `-f` for the same reason in a different shape — without it, it refuses to replace an existing shim and exits 1. Homebrew and npm keep their upgrade verbs because neither records a range to respect: brew has a formula, and npm's global prefix has no `package.json`.

`yarn global add` is Yarn 1 spelling with no modern equivalent — Yarn 2+ removed `yarn global` outright, so a binary that arrived via `yarn global add` is on Yarn 1 by construction.

`Installer` is derived from the `INSTALLERS` array rather than written beside it, so the test that asks this question asks it of every installer. A seventh is enrolled by existing, not by somebody remembering.

### 5.4 Homebrew tap

Homebrew users — a significant segment of macOS developers — install via a separate tap repo: **`pithy-sh/homebrew-tap`**.

The tap contains a single Ruby formula:

```ruby
# pithy-sh/homebrew-tap/Formula/pithy.rb
class Pithy < Formula
  desc "Cloudflare-native backend kit"
  homepage "https://pithy.sh"
  url "https://registry.npmjs.org/@pithy-sh/cli/-/cli-#{version}.tgz"
  sha256 "..."  # computed at release time
  license "MIT"

  depends_on "node"

  def install
    system "npm", "install", "-g", "--prefix", libexec, "@pithy-sh/cli"
    bin.install_symlink Dir["#{libexec}/bin/*"]
  end

  test do
    assert_match(/pithy/, shell_output("#{bin}/pithy --version"))
  end
end
```

User-facing commands:

```
brew install pithy-sh/tap/pithy
brew upgrade pithy
brew uninstall pithy
```

The formula is updated automatically by a GitHub Actions workflow on every `@pithy-sh/cli` npm release:

1. Triggers on `release.published` for `pithy-sh/cli`
2. Computes the SHA-256 of the new npm tarball
3. Opens a PR on `pithy-sh/homebrew-tap` updating the formula's `url` and `sha256`
4. Auto-merges if `brew test` passes against the new formula

This keeps Homebrew users on the same release cadence as npm users with no manual formula maintenance.

### 5.5 Opt-out

Users can disable the update notifier in three ways:

| Method | Persistence |
|---|---|
| `PITHY_NO_UPDATE_NOTIFIER=1` env var | Per-shell, or persistent if added to rc file |
| `pithy doctor --disable-notifier` | Persisted in state file |
| Edit `~/.config/pithy/state.json` and set `"notifier": false` | Persisted in state file |

The corresponding `pithy doctor --enable-notifier` re-enables it.

### 5.6 The `pithy doctor` command

Moved to [`docs/commands/doctor.md`](commands/doctor.md).

**One block of it is specified here because it is a contract other packages implement: `Settings:`.** Every other check doctor runs asks whether something is *present* — the option key, the binding, the migration. None of them looks at the value, so a project stays green while `fromAddress` names a domain nobody onboarded and `BASE_URL` points at a host nothing serves.

A capability declares its own settings check on its `Capability` object, beside `health`. **Discovery keys on the composed instance and never on `pithy.manifest.json`** — two published capability packages ship no manifest, and a manifest-keyed rule skips both in silence. Doctor runs it for every capability every Worker under `apps/` composes, with no capability named on the command line; `--worker <name>` narrows it exactly as it narrows the health block. A capability that declares nothing is skipped, silently, and that is not a fault.

Two tiers, because they cost different things:

| Tier | Asks | Cost |
|---|---|---|
| `local` | Does the value parse, is it the right shape, is it right for this environment. Validated through **the same Zod object the capability's host Worker validates at boot** — one schema, two readers. | Free, offline, always run. |
| `account` | Is the domain a zone here, does the secret have a value, is the database there. | One Cloudflare call, on the credentials this report already resolved. |

**What makes `doctor` fail:** a finding from either tier. A local finding is established from the project's own files. An account finding is established from an account that answered — so the exit gate reads the findings, never the tier's state. When the account cannot be reached (offline, no credentials, no answer) the tier is reported as **skipped**, with the reason, and gates nothing; a capability whose check threw is reported as **unchecked**, with the tier that failed. Neither is ever rendered as a pass. Every finding renders as a problem line and an action line naming the `pithy` command, config key, or one-time account action that resolves it, and every finding and every skip appears in `--json`. The check never writes anything.

**A finding may also carry `fix`: the `pithy` command that resolves it, whole and runnable as written.** It is optional on `SettingsFinding`, beside the `action` sentence that is not: set it where one command resolves the finding — `pithy email provision` for a missing suppression database — and leave it off where the remedy is an edit, an account action, a command that runs against production — `pithy secrets provision`, for a signing key with no entry, provisions every environment — or a command that is safe only once something the check did not establish is true. Doctor reads it as `fix: null` when it is absent, which is also how it reads a capability older than the field, so an older install costs a command and never the report. A capability names its command bare, and `pithy email provision` acts on one Worker, refusing `input/required` when the project has several; so doctor names the Worker the finding came from — `pithy email provision --worker api` — and the testers daily pass's missing-database refusal names the Worker it resolved the same way. Every finding is one entry of doctor's `failures` and one of `settings.findings`, each with that `fix` and never without the key (`docs/commands/doctor.md`).

**Every other block's findings carry `fix` the same way, whether or not they gate.** A finding that fails the exit is one `failures` entry; a finding that only reports — a deployed environment's pending migrations, an unbound secret, an AI client nobody connected, a Worker whose `.dev.vars` holds nothing, a Turnstile sitekey nothing renders — is a fault all the same, and its entry in its block carries `fix`: one `pithy` command run as written, or `null` where the remedy is an edit, a person's step, or something the check did not establish. Where a finding is both, both carry the same command. `devSecrets` and `devVarsLocal`, which sort names into classes rather than list findings, carry none. `docs/commands/doctor.md` lists every list that carries one.

### 5.7 Project capability updates

Distinct from CLI updates. When run inside a Pithy project, the doctor command reports outdated capability packages alongside the CLI version. Two upgrade paths, two distinct commands:

| To update... | Run... |
|---|---|
| The Pithy CLI binary | The installer-specific command (e.g., `npm i -g @pithy-sh/cli`, `brew upgrade pithy`) |
| Project capabilities | `pithy upgrade --packages`, or `pithy upgrade --packages --latest` when the declared range does not admit the newest release |

These are intentionally separate. The CLI binary version is one concept; a project's capability versions are another. Conflating them would confuse the upgrade story and produce ambiguous commands.

**Both capability commands report the manifests they could not read.** An installed `@pithy-sh/*` package whose manifest (its `pithy.manifest.json`, or a companion such as `pithy.mcp.manifest.json`) will not parse is a capability that vanishes from every plan, and a run that reconciled happily around the hole reported nothing at all. `pithy upgrade` prints the faults above the Workers, once, because a broken package is broken for every Worker that resolves it: the root's `node_modules` and every workspace member's are read, and each package is named once; `pithy add --list` names them on stderr after the catalog, since a package it cannot read is one it cannot tell you is installed. Reported, never refused: one broken package must not cost an adopter the other fifteen entries. Neither command can fix it — the file belongs to somebody else's package.

**What `upgrade` reports is what it wrote.** The count comes back off the writer, one entry per binding actually appended to a stanza, and a binding the writer could not compose an entry for is **named, with the reason**, rather than folded into a count:

```
board:
  payments: added 1 config key.
  payments: PAYMENTS_RECONCILE (workflow) not written for dev — PAYMENTS_RECONCILE declares no job.
```

That line is the difference between `upgrade` and `doctor` agreeing and not. Reporting the *plan* instead is what made `upgrade` say "added 3 bindings" over a `wrangler.jsonc` it had left untouched, while `doctor` — run seconds later, against the same tree, through the same plan builder — correctly still called them missing.

**`--packages` is what moves a version; `pithy upgrade` alone never did.** It moves every `@pithy-sh/*` dependency to the newest version its range admits and reinstalls, then reconciles. A version beyond a breaking boundary — a new major, or a new minor under `0.x` — is held and named, and `--latest` is the explicit opt-in that crosses it. Doctor names whichever of the two clears its line, and names none when no `pithy` command would.

`pithy upgrade --json` carries six fields, a seventh, `packages`, only when `--packages` was passed, an eighth, `plan`, only under `--dry-run` (§1.2), and a ninth, `next`, only when the run left a step required — the migrations it counted and did not run, or the reconcile a moved `@pithy-sh/cli` was left to (§1.2). `command` is the command's name, `env` the environment the pending-migration count was computed for, and `dryRun` whether anything was written. `workers` is one entry per Worker in discovery order, each holding the `plan` built for it and the `applied` result of writing it — `null` on a dry run. Each applied capability carries `addedBindings` (what landed) and `skippedBindings` (what did not, each with its `reason`). `manifestFaults` is the project-wide list, one entry per unusable manifest, each naming its `package`, the manifest `file` within it (`pithy.manifest.json`, or a companion such as `pithy.mcp.manifest.json`) and the `reason`. `agents` says what happened to the Pithy block in `AGENTS.md` — `added`, `updated`, `unchanged` or `refused` — and is absent only when `--packages` moved `@pithy-sh/cli` and left the reconcile to the new one (§1.5).

`pithy add --list --json` carries three. `command`, then `capabilities` — the catalog, each entry naming the capability, its package, the capabilities it `requires`, when to enable it, and whether this project has it installed — and the same `manifestFaults` list, for the same reason and in the same shape.

```
$ pithy add --list --json
{"command":"add","schemaVersion":2,"capabilities":[{"name":"auth","package":"@pithy-sh/auth","requires":["secrets","email"],"whenToEnable":"Authentication and session management.","installed":true}],"manifestFaults":[{"package":"@pithy-sh/leaderboard","file":"pithy.manifest.json","reason":"configOptions[0].key: not a bare identifier"}]}
```

### 5.8 Testing checklist

- [ ] Update check never blocks command execution
- [ ] Network failure during check is silent; cached value continues to be used
- [ ] `NO_COLOR` disables the saffron accent on the notification
- [ ] `PITHY_NO_UPDATE_NOTIFIER` suppresses the notification entirely
- [ ] Non-TTY stderr (piped, CI) suppresses the notification
- [ ] Patch version bumps don't trigger notifications (unless flagged)
- [ ] Installer detection returns correct command for npm, pnpm, yarn, bun, deno, brew
- [ ] A deno install is detected as `deno` at the path deno runs it from, under `$DENO_DIR/npm/`, not only at `/.deno/`
- [ ] Every installer's command resolves the registry's `latest` tag, not a range a prior install recorded
- [ ] Unknown installer falls back to `npm i -g @pithy-sh/cli`
- [ ] `pithy doctor` always performs a fresh check, bypassing cache
- [ ] Homebrew tap formula updates automatically on npm release
- [ ] `pithy doctor --disable-notifier` persists across runs

---

## 6. Local dev orchestration (`pithy dev`)

Moved to [`docs/commands/dev.md`](commands/dev.md) — including where a session's log lives, what format it is in, and the reader that reads it back (`pithy dev logs`). §10's `pithy logs` entry below is a different command, for *deployed* Workers, and is unbuilt.

§6.5 and §6.6 stay. They specify `pithy worker`, not `pithy dev`, and [`docs/commands/worker.md`](commands/worker.md) cites them.

### 6.5 Reconciling a Worker's declaration (`pithy worker sync`)

```
pithy worker sync [--worker <name>] [--env <environment>] [--dry-run] [--json]
```

A library capability's Workflows are provisioned: `pithy <capability> provision` deploys the host Worker and writes the cross-script binding into the app's `wrangler.jsonc`. A Workflow the **adopter's own app capability** declares had no such path, so its `workflows` array, its `triggers.crons`, and the repetition of both across every environment were written by hand — against `<project>-<env>-<capability>-<job>` and Cloudflare's segment rule, neither of which fails until deploy.

`pithy worker sync` writes them. It reads the Worker's `app` capability, derives each job's name through the same helper the kit uses for a library capability's, and reconciles the result into `wrangler.jsonc`: the top-level stanza and every `env.<name>` the Worker already declares, or just the one `--env` names. It touches no Cloudflare account and runs no deploy.

**It writes the Worker's address the same way**, from the same file. A `domains` block names where the Worker answers per environment, and the `custom_domain` route and `vars.BASE_URL` it implies are generated from it — by `pithy init`, by `pithy worker add`, and by this command. That last one is the one that was missing: the first two only ever write the route from an interactive prompt, so a `domains` block added by hand declared an address nothing served, and `pithy doctor` and `pithy deploy` both reported it healthy while the Worker answered on nothing. Doctor names this command when it reports that fault.

**And `pithy doctor` and `pithy deploy` read it back.** Writing was only ever half of it: a declaration nothing reconciles is a cron that never fires, and until the reader existed nothing anywhere noticed. Doctor reports a stanza that does not bind what the app declares, `pithy deploy --env <name>` refuses it, and both name this command (`docs/commands/doctor.md`).

Three rules govern what it writes:

- **The app's entries are replaced, not merged.** A job renamed or dropped leaves — including the last one, so an app that declares no Workflows still has its stale bindings and crons taken out. An entry carrying a `script_name` belongs to a library capability's provisioner and is never touched. Neither is an entry the adopter wrote for a library capability's job their own Worker hosts — a job declared with no class, like `@pithy-sh/auth`'s purge or `@pithy-sh/payments`' usage pass, whose class only the adopter's entry can export. `pithy doctor` and `pithy deploy` do not count it against the app's declaration either.
- **`triggers.crons` is set to the declared schedules.** A Worker has one `scheduled` handler, and it starts the jobs whose `schedule` is the cron that fired, matched as written — so an expression nothing declares starts nothing, and a declared one this list lacks never fires. A schedule an adopter-hosted library job declares is kept when it is already there, and never added.
- **The class stays yours.** Cloudflare resolves `class_name` in the script the binding names, so the `WorkflowEntrypoint` subclass has to be exported from the Worker's `main`. That is five lines written once. Every run, an already-in-sync one included, reads `main` and names each declared class it does not export (`Export a WorkflowEntrypoint subclass from src/index.ts for each: SweepWorkflow.`), and says nothing when it exports them all. When `main` cannot be checked — `wrangler.jsonc` names none, the file is not there, or it re-exports with `export * from`, which cannot show a class is absent — it says that instead: `Could not check main exports each Workflow class: <reason>.` The classes are the ones `pithy doctor` compares each stanza against, composed per environment the same way. `exports` in `--json` carries the same finding, and `--dry-run` plans the same line.

**It writes every var the Worker declares** with `defineVars`, its own and each composed capability's (§3.6, "Declaring a Worker's vars"), into the top-level `vars` and every `env.<name>.vars`, at that environment's value or else the default. A stanza that already holds a value that parses under the var's schema keeps it: that value is yours. One that does not parse is reported, by name, value and reason, and left as it is. A var nobody declared is never written or deleted. The one value it rewrites is a copy of the top level's in an environment the declaration gives a value of its own: every command that creates an `env.<name>` stanza seeds its `vars` from the top level, so a new `env.prod` starts at dev's value. `vars` in `--json` says what each stanza got.

**It writes every D1, KV, R2 and queue binding the Worker composes**, the app's own `requiredBindings` and every library capability's, after the Worker's honored declines: the set `pithy provision` creates a resource for. Each entry is written into every stanza that lacks it, through the one writer `pithy add` and `pithy provision` use, so the entry is the one they would write: a D1 entry with the `database_name` provisioning will create, a queue's producer and, for a consuming queue, its `queues.consumers` entry. A binding a stanza already declares is left as written. Those names come from the `name` in the root `pithy.config.ts`. Without one, a Worker with an app capability or an `ownBindings` list is refused before anything is written (`core/precondition_failed`). A Worker with neither, one that composes only library capabilities, is still synced: a queue's entry is skipped and reported, a D1 entry is written with no `database_name`, and the rest are written as usual. A `declinedBindings` block that cannot be read is refused before anything is written, as `pithy upgrade` refuses it. `bindings` in `--json` says what each stanza got.

**It writes the rate limiters the Worker's routes declare** with `describeRoute({ rateLimit })` (§3.6, "Limiting a route"). It assembles the app the Worker composes and writes one binding per policy into every stanza, with that policy as its `simple` block and a `namespace_id` derived from the project's name, the environment, the Worker's `apps/` directory and the binding, and takes out a `ROUTE_RATE_LIMIT_…` entry no route declares any more. Every other limiter is left alone. The project's `vitest.workers.config.ts` gets each one it lacks. `rateLimits` in `--json` says what each stanza got and lost, and under `skipped` what it lacks and why: with no project name resolved, no id is derived, so a missing limiter is skipped and that stanza keeps every `ROUTE_RATE_LIMIT_…` entry it has.

Idempotent, comment-preserving, and all-or-nothing: a run with nothing to change reports that nothing moved, and a stanza wrangler would reject aborts the run rather than leaving half a config behind.

### 6.6 Renaming a worker (`pithy worker rename`)

```
pithy worker rename --from <old> --to <new> [--force] [--dry-run] [--json]
```

The positional `pithy worker rename <old> <new>` still works, and prints one line naming the flag form: `bind` and `unbind` name every Worker by flag, so the group reads one way.

**A worker's name is not one string. It is three, and they have to agree.**

- the directory, `apps/<name>/`, which tsconfig references and CI `working-directory` keys point at;
- the deployed script name, in `wrangler.jsonc` and the worker's `package.json`;
- `vars.WORKER`, which is what tells two Workers' audit events apart when they share a database.

Renamed by hand — `git mv`, then the edits — whichever one is missed fails quietly, and in the worst shape a failure takes: the Worker deploys under one name and stamps its events with another, so the audit trail names a Worker that did not act. `pithy worker rename` moves all three at once, comment-preserving, holding the new name to the same kebab-case rule `pithy worker add` holds a new one to and refusing a destination that already exists.

It also moves each rate limiter's `namespace_id` that was derived for the old name to the one derived for the new. A Worker added later under the old name would otherwise derive the same id, and the two would count together. An id you chose stays.

Two things it deliberately leaves alone. The **app capability's `name`** in `pithy.config.ts` is a migration namespace, stamped into every applied migration's row — moving it orphans the ledger and re-runs every migration under a name the database has never seen. And a **script name the adopter chose**: `<project>-<worker>` is what the scaffold writes, so only a name carrying the worker segment is recomputed. A Worker migrated in as `my-service` keeps its name, and the command says so.

**A rename after a deploy is not a rename.** Resource names are computed rather than stored, so `<project>-<env>-<binding>` survives untouched — but the Worker script is named for the worker, so a renamed worker deploys as a *new* script and leaves the old one live, serving, and billing. So the account is asked first, and a live script under the old name is refused by name. `--force` is how you say it is understood; the report then names exactly what was left behind. Where the account cannot be reached — no credentials, an offline laptop, a token that will not list — the rename proceeds and says it did not check. It never reports an unchecked account as a clear one.

What it does not touch is everything outside the worker's own directory: the root `tsconfig.json` references, a vitest config, a CI workflow. Those are yours, they are grep-able, and the command's last line says to look. `pithy doctor` checks the three stamps agree on every run ([`commands/doctor.md`](commands/doctor.md)), so a hand-rename that misses one fails CI instead of a deploy. The one thing outside it that it does move is another Worker's service binding to this one: the declaration's `service` takes the new name, whether it named the Worker by its directory or its deploy name, the binding name stays, and each stanza's `services` entry takes the script its stanza deploys as now.

### 6.7 Binding one Worker to another (`pithy worker bind`)

```
pithy worker bind --from <worker> --to <worker> [--binding <NAME>] [--json]
pithy worker unbind --from <worker> (--to <worker> | --binding <NAME>) [--json]
```

**A call to another Worker of the project goes through a service binding, not a URL.** A subrequest to a hostname leaves the runtime and comes back through the edge; a service binding keeps it inside Cloudflare. `bind` declares one in the calling Worker's own `pithy.config.ts`, as an entry in its app capability's `requiredBindings` — the shape a capability's service binding already has:

```ts
const app = defineCapability({
  name: "appa",
  requiredBindings: [{ type: "service", name: "APP_B", service: "app-b" }],
});
```

The target is another `apps/` Worker, by its directory, or a kit Worker by its capability (`email`, `secrets`, …), which is bindable only when every deployed environment ships it: some Worker composes that capability there, and its config needs that Worker. Where the config decides, it is the one host the calling Worker reaches that has to ship, the shared one or its own. The binding name defaults to the target in upper snake case. A loop through the project's bindings is refused with its whole path, and so is a Worker binding itself — that is `administersItself`'s `SELF`. `pithy doctor` reports a loop, a target that no longer exists, and a kit target some deployed environment does not ship, for a config edited by hand.

**Every environment resolves it to its own script.** `bind` and `worker sync` write `services` into the top level and every declared stanza, at the script the target deploys as there. `pithy provision --feature` writes a feature's, at the feature's own deployment of the target, kit Workers included. `pithy deploy` ships a target before the Worker that binds it. **Under `pithy dev`, the call reaches the local target on its pinned port**: `pithy dev` publishes each binding's local address as `PITHY_SERVICE_ORIGINS`, and under `dev` core swaps `env.<BINDING>` for a stand-in whose `fetch` goes there — `pithy dev --app app-a` with the target running in another session included. A target nobody is running fails the call at once, `core/upstream_failed`, naming the binding and the address. RPC entrypoints are out; a binding is a plain `fetch` target. [`docs/commands/worker.md`](commands/worker.md) has every refusal and every `--json` key.

---

## 7. Front ends (`pithy ui`)

Moved to [`docs/commands/ui.md`](commands/ui.md).

---

## 8. Data seeding (`pithy seed`)

Moved to [`docs/commands/seed.md`](commands/seed.md).

---

## 9. Cross-platform notes

- **Path handling:** Use `node:path` for all path joins; never concatenate strings. Windows paths must work.
- **Line endings:** Write `\n` on POSIX, `\r\n` on Windows. Detect via `os.EOL`.
- **File permissions:** Created rc files get `0644` on POSIX; on Windows, default ACLs.
- **Terminal width:** Detect via `process.stdout.columns`; fall back to 80 if undefined.
- **TTY detection:** Use `process.stdout.isTTY` to enable color (§3.4). Whether to prompt is never read off a stream directly: every command asks `terminal/inputMode.ts`, which also reads `PITHY_NONINTERACTIVE` and `--no-input` (§1.2). Non-TTY (piped) output must be plain text and parseable.

---

## 10. Future expansions

This document covers v1, which ships the full alias system, update notifications with installer detection, the Homebrew tap, the `doctor` command, and the `dev` orchestrator. Areas to formalize in v1.1+:

- `pithy plugin` — third-party capability installation
- `pithy logs` — tail Workers logs via the customer-deployed admin Worker
- `pithy secrets` — cross-environment secret management
- Telemetry opt-in/out (mirroring the `pithy alias` install flow)
- Self-update command (`pithy self-update`) — currently we suggest the installer-specific command rather than running it

Each new command should be reviewed against this document's principles: verb-noun shape, concise output, deliberate periods, no jargon, never write to user files without consent.
