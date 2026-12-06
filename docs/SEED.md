# Seeding data (`pithy seed`)

_The reader's version of this page is [pithy.sh/docs/build/operations/seed-test-data](https://pithy.sh/docs/build/operations/seed-test-data). This copy stays in the kit because `packages/cli/src/doctor/devPreferences.ts` sends an adopter to it by name._

`pithy seed` loads test data into a Pithy project from the same Zod schemas and codecs that define your tables and KV stores.

There is no separate fixture format to learn.

A seed fixture is a set of app-shape values — the same shape your application code reads and writes — and the write path re-validates every one of them before anything touches a database.

This document is the authoring guide: how a capability (or your app) declares a seed set, how sets from every capability compose into one ordered run, the media upload model, the standard Cloudflare-asset metadata convention, and the layered safety model that keeps `pithy seed` from ever touching production by accident.

For the command's flags and output, see `docs/CLI.md` Section 7.

## The mental model

`pithy seed` is the direct analog of `pithy migrate`.

A migration describes schema changes; a seed set describes rows, entries, and assets.

Both are namespaced per capability, ordered, composed library-before-app into one registry, and run by a single CLI command against a named `--env`.

Where a migration's unit of work is a table change, a seed set's unit of work is a batch of fixtures for D1, KV, R2, and the shared media stores (Images and Stream).

## Authoring a seed set: `defineSeed`

A capability (or your app) exports one or more `SeedSet` values built with `defineSeed`, the peer of `defineCapability`.

```ts
import { defineSeed, d1SeedGroup } from "@pithy-sh/core/src/seed/seed";
import { BoardEntry } from "./data/entry";

export const demoBoardSeed = defineSeed({
  name: "demo_board",
  order: 1,
  environments: ["dev", "staging"],
  example: true,
  d1: [
    d1SeedGroup("app", "boardEntries", BoardEntry, [
      { id: "demo-1", boardId: "weekly", userId: "demo-user-1", score: 4200, createdAt: new Date() },
      { id: "demo-2", boardId: "weekly", userId: "demo-user-2", score: 3100, createdAt: new Date() },
    ]),
  ],
});
```

A few things to notice:

- **Rows are app-shape values.** `createdAt` above is a real `Date`, not an epoch number — the same shape your application code produces. `d1SeedGroup`'s third argument is the table's Zod schema, used only at compile time to bind the fourth argument's row type to `z.output<Table>`; it is not stored on the group. The write path resolves the live schema itself from the project's composed database registry, so a fixture never redeclares it and can never drift from the real table shape.
- **`order` controls composition order**, exactly like a migration's ordinal — libraries seed before the app, and ties break on the namespaced key. It must be an integer in `0..9999`.
- **`environments` is the allowlist.** This set is only ever composed into a run targeting `dev` or `staging`. Listing `"production"` is the only way a set is ever seeded into production — there is no default-on environment.
- **`example: true`** marks a demo/quick-look fixture. Example sets are entirely absent from the registry unless the project opts in (see "Project configuration" below) — they are not filtered per-run, they simply do not exist until enabled.

`kvSeedGroup` is the KV equivalent, binding entries to a store's key/value/metadata schemas the same way:

```ts
import { kvSeedGroup } from "@pithy-sh/core/src/seed/seed";
import { sessionStore } from "./kv/sessions";

const sessionSeed = kvSeedGroup("app", "sessions", sessionStore, [
  { key: { userId: "demo-user-1" }, value: { token: "demo-token", expiresAt: Date.now() + 3600_000 } },
]);
```

R2 objects have no schema layer — an `R2SeedItem` is just `{ binding, key, body, contentType, metadata? }`, written as-is.

Lakehouse rows go in `lakehouse`, one group per table, authored with `lakehouseSeedGroup` from `@pithy-sh/lakehouse/src/seed/write`. The lakehouse's definition binds the rows to the table's Zod object at compile time, and the writer validates every row against the same object, resolved from the Worker's own `lakehouse()`, before any is sent. Rows are written to the environment's newest table version by age. A row newer than now less the table's `maxLateness` is posted over HTTP ingest and is queryable about two minutes later. An older row is backfilled into its own day, as [`pithy lakehouse backfill`](commands/lakehouse.md) writes it, so a read of a past window finds it. On a table with a `latestWins` or `dedupe` key the backfill replaces each day's copy in every version, so a re-run leaves one copy of every old row, after a schema change too. A table with neither key takes old rows as `backfill()` does with `append: true`, so seed writes them as it always has and a re-run writes them again; rows sent over ingest are written again on a re-run too. An environment `pithy lakehouse sync` has not reached is skipped and reported `not_synced`.

On a real environment both halves go with the Cloudflare credential `pithy seed` resolves: your signed-in session on your machine, `ci-system` in CI. The backfill commits through Basin Catalog, so that credential needs Basin Catalog Write and R2 Write, which `ci-system` carries; a credential without them is refused with the command that fixes it: `pithy cloudflare connect` on your machine, a rotate of `ci-system` in CI. The runtime token is never used. A table's storage appears with its sink's first commit, so a backfill into a freshly synced environment is refused until then, `core/precondition_failed` (exit 3), saying the table has no storage yet. `pithy lakehouse sync` sends a marker row through each new version's stream, and the table appears once the sink commits it. The sync does not wait for that commit, and its timing is Cloudflare's: about two minutes, measured. A group with a row newer than `maxLateness` posts that row before it backfills, so run the seed again once it has landed. A group whose every row is older than that posts nothing live: seed again once the marker has landed. A version synced before markers, or a table with `stream: "fixed"`, gets no marker, so its rerun is refused the same way: add one recent row to the group, or let the app's own traffic reach the table, wait for it to land, then seed again.

In `dev` the rows go to the local lakehouse instead, with no credential and no sync, old rows into their own days and newer ones over the local ingest, and both are queryable at once. A group of only old rows is taken there too: the local store makes the table, so nothing has to land first ([`commands/seed.md`](commands/seed.md)).

```ts
import { lakehouseSeedGroup } from "@pithy-sh/lakehouse/src/seed/write";
import { analytics } from "./lakehouse";

const views = lakehouseSeedGroup(analytics, "pageViews", [
  { tenantId: "site-1", sessionId: "s1", page: "/", pageType: "home", referrerHost: null, utmSource: null, occurredAt: new Date() },
]);
```

## Composing per-capability and per-app

A capability contributes its seed sets on `Capability.seeds` (a peer of `databases`, `migrations`, and `kvNamespaces`).

`pithy seed` composes every installed capability's sets — plus your app's own — into one ordered, namespaced registry: each set's composed key is `NNNN_<capability>_<name>` (the zero-padded `order`, then the capability, then the set's own name), so the run order is stable across releases and dependency-correct: libraries before the app.

A seed set name must be unique within its own capability; reusing one is an authoring mistake caught at compose time, not silently overwritten.

A set whose `environments` does not list the target `--env` is dropped from the run, but its key is still reported — `pithy seed` tells you it refused a set rather than quietly doing nothing.

## Writing: validation, then insertion

Every row and entry is validated before anything is written.

For D1, that means `schema.encode(row)` — the exact inverse of the `schema.parse(row)` your application reads with — runs on every row in a group before the group's insert executes. A single bad fixture fails the whole group with a clear, field-level validation error, and nothing for that group lands. For KV, the store's own `put` validates the value (and metadata) against its schemas the same way.

Once validated, the write itself is deliberately boring:

- D1 rows insert with `INSERT OR IGNORE` — re-running `pithy seed` against an environment that already has the fixtures loaded inserts nothing new and never overwrites what's there.
- KV entries `put` by key, which is naturally idempotent.
- `pithy seed` never updates or deletes existing data. It only ever adds rows and entries that are not already present.

This is why `pithy seed` is safe to run repeatedly, and safe to run as a step in an automated CI pipeline that provisions an ephemeral environment.

It also means editing a fixture's values and re-running `pithy seed` does nothing — the row already exists, so it is left alone.

`pithy seed --redo` is the escape hatch: not a per-row refresh, but a full schema reset (every migration's `down`, then every `up`, then a normal seed) that destroys and recreates every table the migration registry owns before writing the fixtures fresh. See `docs/CLI.md` Section 7.5 for its exact behavior and safety gate.

## Media: `once` and `always`, and UUID write-back

Some fixtures need real bytes — an avatar, a demo thumbnail — uploaded to Cloudflare Images or Stream, not just a database row. A `MediaSeedItem` describes one of these:

```ts
{
  store: "images",
  mode: "once",
  file: "./fixtures/avatar.png",
  ref: "./fixtures/avatar.ref.json",
  metadata: { userId: "demo-user-1" },
  record: { database: "app", table: "userAvatars", row: { userId: "demo-user-1" } },
}
```

`file` and `ref` are paths relative to the seed module's own directory (or absolute).

- **`file`** points at the asset bytes to upload.
- **`ref`** points at a small JSON sidecar — `{ "id": "<minted-uuid>" }` — that records the id Cloudflare mints for the upload.

Two upload policies:

- **`once` (the default).** The first run has no recorded id, so it uploads the bytes and writes the minted UUID back into the `ref` sidecar, atomically (a temp file, then a rename — a crash mid-write never leaves a torn sidecar). Every later run reads the sidecar, finds the recorded id, and skips the upload entirely — no re-upload, no new id minted. This is what makes a demo avatar or a shared fixture image stable across every `pithy seed` run from every developer's machine: the first person to seed a fresh environment mints it, and it stays that one asset from then on.
- **`always`.** Every run re-uploads the bytes and never writes a UUID back. Use this only for assets that are genuinely meant to be replaced each run — it is the exception, not the default.

If `record` is set, `pithy seed` writes (or ignores, per the same `INSERT OR IGNORE` rule) a D1 row that references the minted id — the row's `id` field is filled in automatically with the freshly minted (or previously recorded) UUID if the fixture leaves it unset, so a media fixture and its asset row always agree on the id without you wiring it by hand.

Media uploads are the one part of `pithy seed` that always talks to a live Cloudflare account — Images and Stream have no local emulator, so seeding media (even with `--env dev`) needs real Cloudflare credentials. A `dev` run with no media items in its sets never needs them.

## The standard Cloudflare-asset metadata convention

Every asset `pithy seed` uploads to Images or Stream is stamped with a small, stable metadata block, built by `buildAssetMetadata(env, extra?)`:

```ts
{ ...extra, pithyEnv: env }
```

The one standard key today is `pithyEnv` — the environment the asset was created in. It is applied *after* any app-defined `extra` fields, so your own metadata (like `userId` above) can never accidentally shadow the scoping key.

This convention is not specific to seeding — it is the account-wide rule for any write to a shared Images or Stream store. Seeded assets are simply its first consumer. The reason it matters: it is what lets a staging teardown find and remove only staging's assets, never touching anything a production write created. Keep relying on `pithyEnv` (and any future standard key) rather than inventing a parallel scheme per capability.

## Late-bound fixtures: `prepare`

A fixture is normally a literal. Some cannot be — a row that has to agree with a value the running app will verify, like a signed cookie or an id derived from a secret, is not knowable when the module is written.

A set may declare a `prepare` hook for exactly that. It runs once per Worker, immediately before that set's static rows are written, and returns more of the same groups plus any transient files:

```ts
defineSeed({
  name: "dev-session",
  order: 9999,
  environments: ["dev"],
  prepare: async (context) => {
    const secret = await context.secret("auth-session-secret");
    return {
      d1: [d1SeedGroup("app", "sessions", Session, [buildSession(secret)])],
      artifacts: [{ file: "session.json", contents: "…" }],
    };
  },
});
```

The context is deliberately narrow: `env`, `project`, `origin` — where this Worker answers locally — a `secret(name)` reader, `mintedThisRun(name)` for a value the calling run just created, the developer's machine-local `preferences`, and `seeded` — the run's own inventory. It hands over **values and callbacks, never the filesystem** — a capability module is bundled into the Worker, where `node:fs` is a build error, so the CLI does every read and write on its behalf.

- Prepared groups go through the identical `schema.encode` validation as static ones. A prepared row is not a privileged row.
- `artifacts` are written **after** the rows land, into the project's gitignored `logs/`. The directory is not the fixture's to choose, and a file name with any directory part is refused.
- `secret` resolves from the dev secrets file, which is where local dev's secrets genuinely live — outside the repository, and the same store a deployed environment reads. A deployed environment's secrets are not on the operator's disk, so a set that needs one must be `dev`-only. A `feature` is a deployed environment here too: its secrets exist only in its own Secrets Store and `SECRETS` database, which `pithy provision --feature` writes and nothing reads back, so a set that asks for one on a feature is refused like `staging` and `prod`. The dev secrets file is never opened for anything but `dev`.
- A dry run never calls `prepare`. Planning touches no backend and needs no credentials.

### What this run just minted: `context.mintedThisRun`

Some fixtures have to **seal** at creation time. A row holding a private key encrypted under the environment's key-encryption secret can only be built while that secret is in hand — and for a `cf-secrets-store` secret there is exactly one moment when it is.

`pithy provision` creates a random value for every store secret the registry declares mintable, writes it into the account's Secrets Store, and lets it go. Nothing reads an entry back: the store is **write-only from the CLI**. Provisioning then migrates and seeds *in the same process*, so the stretch between that write and the seed is the only time the value exists anywhere the toolchain can see it. After the run, it is unrecoverable by design.

```ts
prepare: async (context) => {
  const key = context.mintedThisRun("connection-key");
  if (!key) return {}; // nothing was minted this run — see below
  return { d1: [d1SeedGroup("app", "connections", Connection, [sealUnder(key)])] };
},
```

- **It is not `context.secret`, and the two are not interchangeable.** `secret` answers *what the environment holds* and refuses outside `dev`, absolutely. `mintedThisRun` answers the strictly narrower *did this run create one, a moment ago, in memory*. A set asking here for a secret this run did not mint gets `undefined` wherever it runs — `dev` included.
- **Synchronous, because it cannot fetch.** There is no file to open and no request to make.
- **Empty is ordinary, and never an error.** A re-run mints nothing — absence is checked before anything is generated — so every name answers `undefined`. A set that needs a minted value and is handed none says so itself; nothing is invented on its behalf.
- **Which runs can offer it.** `pithy provision --feature`, which always seeds, and `pithy provision --env <environment> --seed`. Those are the only commands that mint and seed in one process. A standalone `pithy seed`, in any environment, mints nothing and offers an empty channel — so a set that seals must be run through provisioning, and a set that must work under both handles `undefined`.
- **No minted value reaches any output.** Not a log line, not a report, not `--json`, not an artifact, not an error message. What a run says is that a secret was minted, and which entry it went to.

### Where this Worker answers: `context.origin`

A fixture that registers something pointing back at the app — a self-connection, a webhook target, an OAuth callback — needs the origin the Worker will answer on. In dev that origin is *allocated*, not configured: each checkout reserves a block of ports and pins one per Worker into `.dev.config.json`, so `http://localhost:8787` is right in the first checkout on a machine and wrong in every other one. Writing the literal down gives you a fixture that registers cleanly, pings, and denies every real call in every checkout but one.

`context.origin` is that string, read back off the allocation the CLI actually made — the same one `pithy dev` exports to this Worker's siblings as `<STEM>_ORIGIN`.

```ts
if (!context.origin) {
  throw new ValidationError({
    message: "This set registers a self-connection and needs the origin this Worker answers on.",
    action: "Run pithy dev, then seed again — it allocates this checkout's ports.",
  });
}
return { d1: [d1SeedGroup("app", "connections", Connection, [{ id: 1, url: context.origin }])] };
```

- **It is an address, not an identity.** It says where to reach this Worker, on this machine, now. Never build a stored, later-verified value from it — an issuer, an audience, a signing scope — because the same project answers on a different port in every checkout and a different origin in every environment, so a row minted against one is unverifiable against the next. Reachability moves. Identity must not.
- **Off `dev`, it is the Worker's own address.** A declared environment's comes from its config — the `domains` declaration, the route, `vars.BASE_URL`, as `pithy env` resolves it. A `feature`'s is `https://<script>.<subdomain>.workers.dev`, derived from the feature Worker's script name and the account's `workers.dev` subdomain. `pithy seed --host <host>` overrides either.
- **`null` is an answer, never a guess.** A clone that has run neither `pithy setup` nor `pithy dev`, so nothing has pinned its ports, a Worker added after the block was pinned, or a deployed Worker with no address at all. A set that cannot work without an origin refuses and says so — with a `ValidationError` from `@pithy-sh/core/src/error/pithyError`, never a bare `Error`, so the CLI renders a problem line and an action rather than a stack, and still says something under `--json`. An invented origin would be indistinguishable from a real one.
- **It is the Worker the set is written through.** A set composed onto two Workers that share a store is written once, and the origin it sees is the writer's — the Worker whose run report lists the set, the others having recorded it under `shared`.

### Seeing the rest of the run: `context.seeded`

`seeded(database, table)` answers with the app-shape rows *this run* declares for that table — from every composed set, across the whole fan-out, including your app's own.

It exists for the fixture that has to reference a row it does not own. Auth's dev login is the case: it mints a session for a user, and the user may come from auth's example set or from your app's. Hard-coding a roster would exclude your users; opening D1 from a capability module would be worse. So the CLI hands over the composed plan it already holds.

```ts
const users = context.seeded("app", "pithyAuthUsers").map((row) => User.parse(row));
```

Two things to know:

- **Validate what you read.** The rows come back as `unknown`, from a set you do not own. Parse them with the schema you expect, and skip what does not fit rather than failing someone else's fixture.
- **Statically declared rows only.** Another set's `prepare` has not run yet, and a media record's row has no id until the CLI mints one — so neither is reported, because neither is certain. A fixture that needs to be *seen* declares its rows as literals.

It is a plan, not a query: no I/O, no credentials, and the same answer whether or not the write succeeds.

### The dev login

`@pithy-sh/auth` ships the first of these. Sign-in is passwordless, so every local sign-in is a magic link — correct in production, a tax in development, and impossible for anything automated.

`auth`'s `dev-session` set mints a signed **claim** for every user the run seeds and writes them to `logs/dev-login.json`, keyed by user id. `pithy dev` reads that file and offers them on the ready banner: press `l`, pick who to be, and a signed-in browser opens. Nothing is pasted into a console, and no claim reaches the terminal on any run where `pithy dev` can open the browser itself.

It is opt-in per machine, not per repo. Create `~/.config/pithy/<project>/dev.json` — `$XDG_CONFIG_HOME/pithy/<project>/dev.json` when that variable is set, `%APPDATA%\pithy\<project>\dev.json` on Windows. It is the directory `pithy doctor` reports, and doctor names this file on its `Dev login:` line:

```json
{ "user": "jim@acme.dev" }
```

**The `user` key is the opt-in, and it does two jobs.** Without it no claim is minted at all; with it every seeded user gets one and the user it names is the identity `pithy dev` offers first. Name **any user this run seeds** — one of your app's own, or one of the example cast when `seed.includeExamples` is on — and a name this run does not create still fails, listing the emails it does seed, rather than quietly signing in as nobody.

**The key rather than the file, because `dev.json` has other tenants.** `pithy dev` writes bootstrap `.dev.vars` values into the same file, with no `user` in them and no interest in signing anybody in. If merely having that file counted as consent, a machine where nobody ever asked for a dev login would get a live claim for every seeded user on the next seed. A `dev.json` belonging only to another tenant mints nothing and fails nothing. `pithy doctor` reports the same rule on its `Dev login:` line.

One wrinkle if your user ids are stringified integers: JavaScript enumerates integer-like object keys in ascending numeric order, so the picker follows the ids rather than `user`. Every identity still gets its own login; only the offer order differs.

The roster is the seeded auth rows, not a fixed cast. An adopter's own seed set yields an adopter's own users, however many that is. The set is not itself an example: you should not have to turn on a fictional cast to sign in as yourself, and turning it off does not take your dev login away. It sorts last (order `9999`), so every set that could create a user has already been composed when it looks.

No file, no login — the default stays "there is no way in but a magic link".

**A claim is not a session.** It names a user and is signed with this environment's auth secret; the `/__pithy/dev-login` route exchanges it for a fresh session on every open. So signing out of the app revokes the session it should and leaves the way back in alone, and rotating the auth secret invalidates every claim minted under the old one for free. Each carries its own expiry: a stale one drops out of the picker and the others keep working.

**The file is a live credential** — one claim per seeded user, any of which is a way into your local database. It lives under `logs/`, which the starter template gitignores, it is written `0600`, and a symlink at its path is refused rather than followed. Do not move it, and do not commit it. Nothing migrates it either: it is transient and regenerated, so the single-entry file this replaced simply stops parsing and the banner stays quiet until the next `pithy seed`.

## The layered env-safety model

Nothing about `pithy seed` trusts a single check. Three independent layers stand between a fixture and a write, and each is enforced at a different point so bypassing one still leaves the others:

1. **The allowlist, enforced at compose.** A set is only ever part of a run's registry if its own `environments` array lists the target `--env`. This is not a flag you pass at the command line — it is authored once, on the fixture itself, by whoever wrote it. `production` is never in a set's `environments` unless someone deliberately put it there.
2. **The allowlist, re-enforced at write time.** Even though compose already filtered disallowed sets out, the write path re-checks each set's `environments` immediately before writing it. A set can never reach a disallowed environment through any code path that skips compose.
3. **Escalating confirmation, enforced by the command.** `dev` runs freely. `staging` (and any other non-`dev`, non-production name) requires `--yes`. A production environment requires `--yes` **and** an exact, case-insensitive, trimmed match of the phrase `yes, i really want to seed production` — typed interactively when a human is at a real terminal, or passed via `--confirm-production` in CI. See `docs/CLI.md` Section 7.3 for the exact flags and output.

An environment counts as production if it is named `production` or `prod`, **or** if you list its name in `seed.productionEnvironments`. If your production environment is named anything else — `live`, `prod-eu`, `main` — declare it there, or it escalates only to `--yes` and never demands the phrase:

```ts
export default definePithyConfig({
  // ...
  seed: {
    productionEnvironments: ["live", "prod-eu"],
  },
});
```

Because every write is also idempotent and non-destructive (D1 `INSERT OR IGNORE`, KV `put`-by-key, `once` media that only ever uploads once), even a seed run that was authorized by mistake can never overwrite or delete anything that already exists — it can only add fixtures that were not there yet.

## Project configuration: `seed.includeExamples`

Some capabilities ship a tiny example seed set — a demo leaderboard, a couple of sample rows — flagged `example: true`, meant for a quick first look at a fresh `pithy init`.

Example sets are opt-in and off by default. Enable them in `pithy.config.ts`:

```ts
export default definePithyConfig({
  // ...
  seed: {
    includeExamples: true,
  },
});
```

With `includeExamples` off (the default), example sets are not merely skipped — they are absent from the registry entirely, so `pithy seed --dry-run` never even lists them. An example set never targets `production` regardless of this setting; it is a dev/staging convenience, not a production data source.

### A connected cast, not scattered rows

Pithy's own example seeds are wired together around a small, fixed cast of test users. `@pithy-sh/core` exports `EXAMPLE_IDENTITIES` — three canonical demo users (Ada, Grace, Alan), each a stable `id` and an `example.com` email — from `@pithy-sh/core/src/seed/exampleIdentities`.

Every capability's example set references that same cast. `auth` seeds the three as verified passwordless users; `leaderboard` gives them scores on a `demo` board; `ledger` opens a balance for each in a demo `coins` currency; `payments` gives Ada a live Apple subscription, Grace a Stripe non-consumable, and Alan a refunded Google consumable — one row per rail, one per product type; `multiplayer` records one resolved match Ada wins; and `audit` writes a short timeline of security events attributed to them — a login, a denied attempt, an entitlement grant, an admin change, a critical token-reuse alert, a debit — so the licensed dashboard has real data to render. So a fresh project with `includeExamples` on comes up with a backend where the same three people own connected data across every table — the point of seeding, made visible.

`EXAMPLE_IDENTITIES` is the seam that makes this possible without coupling capabilities to each other: each reads the ids from core, the one dependency they all already share, never from `@pithy-sh/auth`. Compose order encodes the dependency — `auth` (order 100) seeds the users before the sets that reference them (200–300) run. When you author your own connected fixtures, do the same: pick stable ids in one shared module and reference them everywhere.
