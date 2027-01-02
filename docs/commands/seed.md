# pithy seed

_The site renders this for readers: [pithy.sh/docs/cli/commands/seed](https://pithy.sh/docs/cli/commands/seed). This page is the specification it renders — `packages/cli/src/commands/doctorDocs.test.ts` and `packages/cli/src/commands/seedDocs.test.ts` hold the code to it — so it stays here._

Load seed and test data into an environment from the same Zod schemas and codecs that define your tables and KV stores.

## Synopsis

```bash
pithy seed [--worker <name>] [--env <name>] [--dry-run] [--redo] [--yes] \
           [--confirm-production <phrase>] [--confirm-reset <phrase>] [--destroy-retained <n>] \
           [--host <host>] [--json]
```

## Flags

| Flag | Default | Purpose |
|---|---|---|
| `--worker <name>` | every Worker | Seed one Worker instead of every Worker under `apps/` |
| `--env <name>` | `dev` | The environment to seed. `dev` runs locally against Miniflare; anything else runs against the live D1/KV/R2/Images/Stream for that env |
| `--json` | `false` | Machine-readable output — the full write plan or run report as one JSON line. Implies non-interactive: `pithy seed` never prompts when `--json` is set |
| `--dry-run` | `false` | Show the plan and write nothing. Computes the write plan without touching any backend. Reads media sidecars to report `upload`/`skip`/`reupload` accurately; mints nothing |
| `--redo` | `false` | **DESTRUCTIVE.** Drop every table and recreate the schema before seeding — all data is lost. See Resetting data, below |
| `--confirm-reset` | — | Unlock a non-`dev` `--redo`: the exact phrase `yes, i really want to reset <env>` |
| `--destroy-retained` | — | **DESTRUCTIVE.** Let `--redo` drop rows in retained tables. Must equal the row count the refusal printed |
| `--yes` | `false` | Confirm a non-`dev` environment. Required for `staging` and `prod`; `dev` never needs it |
| `--confirm-production <phrase>` | — | The non-interactive unlock for `prod` — see The production exception, below |
| `--host <host>` | the Worker's own address | The host a prepared set's `origin` is built from — see Where a prepared set is pointed, below |

## What it does

`pithy seed` loads test data into an environment from the same Zod schemas and codecs that define your tables and KV stores — no separate fixture format, no hand-written SQL. Fixtures are authored with `defineSeed` (the peer of `defineCapability`) and composed library-before-app, exactly like migrations. The full authoring model — `defineSeed`, media `once`/`always`, the standard asset-metadata convention, the env-safety layers — is documented in `docs/SEED.md`; this page covers the command itself.

### While it runs

Each write is named as it starts, one plain line each: `▸ Seeding things on DB for api...` for a D1 table, the same shape for a KV store, an R2 key and a media file, with the store it lands in and the Worker it is written through. A remote seed is a REST round trip per write, and this is how a slow one is told apart from a hung one. `--redo` narrates its reset first, in `pithy migrate`'s words. The report below still prints once, at the end, unchanged. `--json` prints none of it; a missing TTY prints all of it.

### Where a prepared set is pointed

A prepared set is handed the origin its Worker answers on (`context.origin`, `docs/SEED.md`). Each environment answers it from its own source:

- `dev`: the port this checkout pinned in `.dev.config.json`.
- A declared environment: its address, the way `pithy env` resolves it — the `domains` declaration, then the route, then `vars.BASE_URL`.
- `feature`: `https://<script>.<subdomain>.workers.dev` — the feature Worker's script name under the account's `workers.dev` subdomain, which the run looks up once. Without an account to ask, it reads the address `pithy provision --feature` stamped.

`--host` overrides all three: `--host preview.example.com`. A bare host takes the environment's scheme — `http` in `dev`, `https` everywhere else — and a full `http://` or `https://` origin is taken as written. One rule decides what a host is, and it refuses rather than repairs, before anything is written:

- every label a DNS label, so an encoded host like `%2e%2e` is refused, and the whole name at most 253 characters;
- no internationalized name: a label beginning `xn--` is refused, so `xn--a.test` is refused on every runtime, while `myxn--a.test` is the ordinary name it looks like;
- nothing after the host — a path, a query, a fragment, a trailing `/` — and no credentials;
- off `dev`, no port and no `http`: a deployed Worker answers over https on the default port;
- `localhost`, `127.0.0.1` and `*.localhost` in `dev` only;
- as a URL parser reads it: a host `new URL` cannot parse is refused, and a spelling it rewrites is refused rather than taken, so `127.1`, `0177.0.0.1`, `0x7f.0.0.1` and `0` are the loopback they parse to. Off `dev`, loopback in any spelling, `0.0.0.0` and IPv6 `[::1]` are refused, and so is every IP address: a deployed Worker answers on a name.

**`pithy seed` mints nothing, so it offers a prepared set an empty channel.** `context.mintedThisRun` answers `undefined` for every name here, in every environment. That is not a failure: the only commands that mint and seed in one process are `pithy provision --feature` and `pithy provision --env <environment> --seed`, and a set that has to seal something under a freshly minted secret runs through one of those. See [`SEED.md`](../SEED.md#what-this-run-just-minted-contextmintedthisrun).

On a feature, a prepared set that asks for a secret is refused, as on `staging` and `prod`. A feature's secrets exist only in its own Secrets Store and `SECRETS` database, where `pithy provision --feature` created them and the Worker reads them; nothing reads them back to this machine. The dev secrets file is never opened: it belongs to `dev`. There is no dev login on a feature — a magic link is how anybody signs in to one.

### Idempotency

Every `pithy seed` run is safe to repeat. D1 rows insert with `INSERT OR IGNORE`; KV entries `put` by key; a `once` media asset uploads on its first run only and skips on every run after. Re-running `pithy seed` against an environment that already has the fixtures loaded writes nothing new and changes nothing existing. Lakehouse rows are the exception, and depend on the table and on their age. A row older than now less the table's `maxLateness` is backfilled into its own day, and on a table with a `latestWins` or `dedupe` key that replaces the day's copy, so a re-run leaves one; on a table with neither key the backfill appends, so a re-run writes old rows again. Newer rows go to the stream, so a re-run writes those again too. [`docs/SEED.md`](../SEED.md) has the rest.

**In `dev`, lakehouse rows go to the local lakehouse.** When `.dev-state.json` names a running `pithy dev`, seed posts them to its local service. Otherwise it opens the store under `.wrangler/state/v3/basin/` itself, syncs the lakehouse, writes the rows and closes it, so it never contends with a session for the DuckDB file. Neither reaches an account, and neither needs `pithy lakehouse sync`.

This is also why editing a fixture's values and re-running `pithy seed` does nothing: the row already exists, so it is ignored, unchanged. See Resetting data, below.

### Fixture size

Make a fixture as big as the thing it has to prove. A paged list needs more rows than a page, and `DEFAULT_PAGE_SIZE` is 25.

D1 accepts 100 bound parameters in one statement, and an insert binds one per column per row — so a seven-column table fits about fifteen rows per statement. `pithy seed` writes each group in chunks sized from that table's own column count, so the limit is never a fixture's problem and never a number to look up. A 500-row group lands the way a 3-row one does.

A group is not atomic across its chunks. `INSERT OR IGNORE` is what makes that safe: a run that dies partway is re-run, the landed rows are ignored, and the rest go in.

### The production exception

Every other flag in Pithy follows the same rule everywhere: `--json` means non-interactive, full stop. `pithy seed --env prod` is the one place a flag additionally gates *content*, not just interactivity — because seeding production is rare and should stay rare.

- `dev` never asks for anything.
- `staging` (and any other non-`dev`, non-production environment) needs `--yes`.
- `prod` needs `--yes` **and** the exact phrase `yes, i really want to seed production`, matched case-insensitively after trimming. Interactively, `pithy seed` prompts for it with `@clack/prompts`. Non-interactively (`--json`, `--no-input`, `PITHY_NONINTERACTIVE=1`, CI, no TTY), there is no prompt — pass it directly. Omitting it there is refused `core/person_required`, exit 5, and the action names `--confirm-production` — the phrase is a person's to give, so an agent stops and asks:

  ```
  pithy seed --env prod --yes --confirm-production "yes, i really want to seed production"
  ```

  Get the phrase wrong, or omit it non-interactively, and the run is refused before anything opens:

  ```
  $ pithy seed --env prod --yes --json
  The production confirmation phrase did not match.
  Pass --confirm-production "yes, i really want to seed production" to seed production.
  ```

The flag and the phrase keep the word `production` deliberately. The **environment** is named `prod`, and `--env production` is refused — but a confirmation phrase is read by a human about to overwrite live data, and `yes, i really want to seed prod` is a sentence you can type without meaning it.

Underneath both gates is a third, structural one that no flag can bypass: a seed set is only ever composed for `prod` if it lists `prod` in its own `environments` array. See `docs/SEED.md` for the full layered model.

### Resetting data (`--redo`)

`--redo` is for the moment you edited a fixture's values and want them to actually land. Idempotency (above) means a plain re-seed never refreshes existing rows, so `--redo` exists to force it — but it is **not** a per-row refresh. It is a full schema reset:

1. Roll every migration back — every `down`, not just the latest, in reverse order.
2. Reapply every migration's `up`, recreating the schema empty.
3. Seed as normal.

Because every table the migration registry owns comes back empty, step 3's ordinary non-destructive writes just work — there is nothing left to special-case. There is also nothing left of what was there before: **`--redo` destroys every row in every table the registry owns, not just the rows a fixture wrote.** In `dev` it empties the local lakehouse too, which lives in the same local wrangler state under `v3/basin/`: a running `pithy dev` empties its own files and syncs them again, and with none the directory is removed. Data you inserted by hand, in a seeded table, does not survive. This is the sharp edge — reach for `--redo` only when a clean rebuild is actually what you want.

A real reset opens with the banner that names what it just did, then a line per database:

```
$ pithy seed --env dev --redo
DESTRUCTIVE. Every table in dev was dropped and recreated.
Reset app (DB): 1 migration rolled back and reapplied.
api  0200_leaderboard_demo_board: 12 rows.
Done.
```

`--redo --dry-run` reports what would be reset and written, and touches nothing — no banner, because nothing was dropped:

```
$ pithy seed --env staging --redo --dry-run
Would reset app (DB): 1 migration.
api  0200_leaderboard_demo_board: 12 rows.
Dry run. Nothing written.
```

**`--redo` carries its own, stricter gate — it is not the seed gate.** `--yes` means "yes, this is not dev"; it was designed to authorize *writing* seed rows, which is additive and harmless. A reset drops every table first. Letting one flag authorize both would mean a script — or a hand — that knew only to pass `--yes` could destroy an environment's entire dataset. So:

| Environment | Plain seed | `--redo` |
|---|---|---|
| `dev` | free | free — a local Miniflare store is what reset is for |
| `staging`, a feature env, anything non-`dev` | `--yes` | **the exact phrase** `yes, i really want to reset <env>` |
| `prod` (+ any name in `seed.productionEnvironments`) | `--yes` + the seed confirm phrase | the reset phrase, and it is refused headlessly without it |

The phrase **names its environment**, so a phrase authorizing a `staging` reset cannot be pasted into a command targeting another one. Pass it as `--confirm-reset "yes, i really want to reset staging"`; interactively, the prompt states plainly that all data will be lost before asking. Automation is preserved — CI passes the flag explicitly — a reset simply cannot happen by accident.

**Two things `--redo` does not reset.** A **retained** table — the secrets vault, the email suppression list — holds rows that exist nowhere else, so a reset refuses while one holds rows, naming each table and the count, before any database moves. `--confirm-reset` agrees to a reset; it does not agree to losing credentials. Pass `--destroy-retained <n>` with the printed count to drop them anyway. And a database **another environment binds** — `EMAIL_SUPPRESSIONS`, one database in every stanza — is kept, because resetting it from `staging` resets production's. The dry run names both:

```
$ pithy seed --env staging --redo --dry-run
Would reset secrets (SECRETS): 3 migrations. Retained: pithy_secrets_rotations, pithy_secrets_system_secrets.
Kept emailSuppressions (EMAIL_SUPPRESSIONS): prod binds it too.
Nothing to seed for staging.
Dry run. Nothing written.
```

A non-`dev` reset is **audited**: a `seed/schema_reset` event is recorded at `critical` severity naming the environment and the databases involved. The outcome is always truthful: recorded as `success` once the reset actually completes, or as `failure` — and the command still fails — if it dies partway. A `dev` reset records nothing — auditing covers actions that reach a **remote** system (from a developer's machine, from CI, or in production); a `dev` run only touches the local Miniflare store and changes nothing shared. Auditing is also a no-op when the project does not compose `@pithy-sh/audit`.

## `--json`

`--json` emits the full plan or report as a single line — the same shape either way, one entry per Worker, with `dryRun` telling you which:

```
$ pithy seed --env dev --dry-run --json
{"command":"seed","schemaVersion":2,"env":"dev","dryRun":true,"workers":[{"worker":"api","sets":[{"name":"0200_leaderboard_demo_board","d1":[{"database":"app","table":"boardEntries","rows":12}],"kv":[],"r2":[],"media":[]}],"skippedByEnv":[],"shared":[]}],"devSecrets":null,"plan":{"files":[],"resources":[],"deletions":[],"migrations":[],"secrets":[],"data":[{"worker":"api","store":"d1","target":"app.boardEntries","count":12,"action":"write"}],"notes":["A real run also seeds the project's dev secrets into each Worker's .dev.vars and the local SECRETS store."]}}
```

| key | type | meaning |
|---|---|---|
| `command` | string | `"seed"`. |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `env` | string | The environment seeded. |
| `dryRun` | boolean | Whether the plan was computed and nothing written. |
| `workers` | object[] | The per-Worker outcome, in fan-out order. |
| `workers[].worker` | string | The Worker's name. |
| `workers[].sets` | object[] | The per-set outcome, in run order, each named by its composed key and carrying its `d1`, `kv`, `r2` and `media` writes. |
| `workers[].sets[].d1[].rows` | integer | The rows the fixture carries for that table: what the run planned. |
| `workers[].sets[].d1[].written` | integer, optional | A real run only: the rows that landed. An existing row is ignored, so a re-run reports `0`. Absent on a dry run. |
| `workers[].sets[].kv[].entries` | integer | The entries the fixture carries for that store: what the run planned. |
| `workers[].sets[].kv[].written` | integer, optional | A real run only: the entries put. An existing key is left alone, so a re-run reports `0`. Absent on a dry run. |
| `workers[].sets[].r2[].written` | boolean, optional | A real run only: whether the object was put. An existing key is left alone, so a re-run reports `false`. Absent on a dry run. |
| `workers[].sets[].lakehouse` | object[], optional | Present only for a set that declares lakehouse rows: one entry per table, with `lakehouse`, `table` and the `rows` the fixture carries. |
| `workers[].sets[].lakehouse[].written` | integer, optional | A real run only: the rows written, those the stream accepted and those backfilled into their own days. Absent on a dry run. |
| `workers[].sets[].lakehouse[].backfilled` | integer, optional | A real run only: of those, the rows older than now less the table's `maxLateness`, backfilled into their own days. On a keyed table a re-run replaces them, so it leaves one copy. Absent on a dry run and on a skipped table. |
| `workers[].sets[].lakehouse[].skipped` | `"not_synced"`, optional | A real run only: the environment has no synced version of the table, so nothing was written. Run `pithy lakehouse sync --env <env>` first. In `dev` the local lakehouse is synced as it is written, so this is never set there. |
| `workers[].skippedByEnv` | string[] | The sets the registry carries that this environment disallows — surfaced, never silently dropped. |
| `workers[].shared` | string[] | The sets an earlier Worker in the fan-out already wrote to the same store. Two Workers sharing a binding share one store, so the fixture runs once and the second says so rather than double-counting. |
| `reset` | object[] | Present only with `--redo`: one entry per physical database whose schema was, or would be, reset. |
| `reset[].retained` | string[] | The retained tables that database carries. A reset refuses while one holds rows. Empty when there are none. |
| `reset[].boundBy` | string[], optional | The other environments binding that database. Present only when the reset keeps it. |
| `plan` | object | Present only under `--dry-run`: the same writes in the shape every `--dry-run` shares (`docs/CLI.md` §1.2). Each table, store, object and asset is one `data` entry — `write`, or a media set's `upload`, `skip` or `reupload` — each database a `--redo` would reset is a `reset`, and one another environment binds is a note, since nothing is written to it. In `dev`, a note says the dev secrets a real run would also seed. |
| `devSecrets` | object \| null | What the dev-secrets pass wrote and which Workers' `.dev.vars` it refused. `null` on a dry run and outside `dev`, where nothing is written. |

## Errors

Every refusal here is a gate rather than a fault, and each one names the flag that opens it. Each exits by its kind (`docs/CLI.md` §3.8): 2 for a flag to pass or fix, 5 for a phrase only a person may give. Ctrl-C at either confirmation prompt exits 130.

| Condition | Effect |
|---|---|
| `--env production` | Refused at the flag, exit 2. The environment is `prod` (§1.2). |
| A non-`dev` environment without `--yes` | Refused before anything opens, exit 2. |
| `prod` without the confirmation phrase, non-interactively | Refused `core/person_required`, exit 5, naming `--confirm-production` in the action, before anything opens — see the production exception above. |
| A non-`dev` `--redo` without `--confirm-reset "yes, i really want to reset <env>"` | Refused `core/person_required`, exit 5, naming `--confirm-reset` in the action, when nobody could be asked or the phrase is wrong. The phrase names its environment, so one authorizing `staging` cannot be pasted into a command targeting another. |
| A `--redo` over a retained table that holds rows, without `--destroy-retained <n>` equal to them | Refused before any database moves, exit 2. The refusal names each table and the count to pass. |
| Lakehouse rows older than a table's `maxLateness`, seeded into a table that has no storage on Basin yet | Refused `core/precondition_failed`, exit 3, before those rows are written. A sink creates its table with its first commit. The action says to seed again once the recent rows the seed posted have landed, or, when it posted none, once the marker row `pithy lakehouse sync` sent has landed; Cloudflare's timing for either is about two minutes, measured. A version synced before markers, or a `stream: "fixed"` table, gets no marker, so the action says to send a recent row first. Not in `dev`: the local store makes the table. |
| A Worker that was supposed to get a generated `.dev.vars` and did not | The fixtures still run — they are the rest of the run and they are worth doing — and the exit code is 1. The refusal names the file and offers `.dev.vars.local`. |

## Examples

A normal run reports one line per seed set, then `Done.`. Every line is prefixed with the Worker that ran it — the run fans out over `apps/*`, so a fan-out over several Workers reads as one list rather than several interleaved ones. Each set is named by its composed key, `NNNN_<capability>_<name>` (see `docs/SEED.md`):

```
$ pithy seed --env dev
api  0100_auth_test_users: 3 rows, 1 entry.
api  0200_leaderboard_demo_board: 12 rows.
Done.
```

A set with nothing to write for the current shape still gets a line, so a quiet run is never mistaken for a skipped one:

```
$ pithy seed --env dev
api  0300_media_avatar: nothing to seed.
Done.
```

A set present in the registry but not allowed for the target environment is reported above the sets that ran, never silently dropped:

```
$ pithy seed --env dev
api  skipped 0210_leaderboard_prod_smoke: not allowed in dev.
api  0200_leaderboard_demo_board: 12 rows.
Done.
```

`--dry-run` prints the same per-set shape and ends with a plain reminder in place of `Done.`:

```
$ pithy seed --env staging --dry-run
api  0200_leaderboard_demo_board: 12 rows.
Dry run. Nothing written.
```

A real run counts what landed. Seeding never overwrites, so a second run plans the same writes, finds them already there, and says so. A plain count is what was written:

```
$ pithy seed --env dev
api  0100_auth_test_users: 3 rows already there, 1 entry already there.
api  0200_leaderboard_demo_board: 12 rows already there.
Done.
```
