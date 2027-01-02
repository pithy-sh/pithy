# pithy doctor

_The site renders this for readers: [pithy.sh/docs/cli/commands/doctor](https://pithy.sh/docs/cli/commands/doctor). This page is the specification it renders — `packages/cli/src/commands/doctorDocs.test.ts` and `packages/cli/src/commands/seedDocs.test.ts` hold the code to it — so it stays here._

Report toolchain state and update status, plus — inside a project — each Worker's config, binding, and migration health.

## Synopsis

```bash
pithy doctor [--worker <name>] [--offline] [--enable-notifier | --disable-notifier] [--json]
```

## Flags

| Flag | Meaning |
|---|---|
| `--worker <name>` | Check only this Worker. Default: every Worker under `apps/`. |
| `--offline` | Use no ambient credentials and make no network call. `PITHY_OFFLINE=1` says the same thing to every command. Carries no default, so the variable can answer. |
| `--disable-notifier` | Turn off the update notifier, persisted in the state file. Default `false`. |
| `--enable-notifier` | Turn the update notifier back on, persisted in the state file. Default `false`. |
| `--json` | Machine-readable output — one line, one object, the same exit code. Default `false`. |

## What it does

`pithy doctor` is the user-initiated health check. It bypasses the 24-hour cache, performs a fresh registry query, and reports the full environment state:

```
$ pithy doctor

pithy 1.2.0 (installed via bun)
Update available: 1.3.0
Run: bun install -g @pithy-sh/cli

Shell: zsh (~/.zshrc)
Alias: installed (`p.` → `pithy`)

Config dir: ~/.config/pithy
State file: ~/.config/pithy/state.json
Dev login:  ~/.config/pithy/acme/dev.json — none yet; sign-in stays magic-link only
Secrets:    ~/.config/pithy/acme/secrets.jsonc (run `pithy secrets edit`)
Ports:      ~/.config/pithy/dev-ports.json
            8787–8806  main
            8807–8826  feature/12-auth
            8847–8866  feature/9-billing  ← no worktree; pithy feature prune
            8827–8846  ~/code/other-app — main
            8947–8966  ~/code/old-thing — main  ← not on disk
Notifier:   enabled (PITHY_NO_UPDATE_NOTIFIER to disable)

Project: pithy.config.ts found
Project capabilities:
  @pithy-sh/core         1.2.0 ✓
  @pithy-sh/auth         1.1.8 (1.2.0 available — run `pithy upgrade --packages`)
  @pithy-sh/leaderboard  1.2.0 ✓

Project health:
  api:
    prereqs      every composed capability has its peers ✓
    config       parses against every capability schema ✓
    bindings     MEDIA_BUCKET (r2) missing from wrangler.jsonc — run `pithy worker sync --worker api --env staging`
                 env: staging, prod
    migrations   dev: 2 pending — run: pithy migrate --env dev
                 staging: 1 pending — run: pithy migrate --env staging
                 prod: DB (app) not provisioned — `pithy provision --env prod --yes` with its --confirm phrase, which only a person gives, runs against prod, a production environment. That is a person's decision, not a fix.
    entitlements no gated route without a provider ✓
  collab: healthy ✓

Cloudflare: token active; checked: API tokens — no other product was reached

Project name: acme — every resource name matches

OS:      macOS 14.5
Runtime: Bun 1.4.2 (Node 26.3.0 compat)
```

The **`Project capabilities`** list reads the project root's `node_modules` and every workspace member's own — the same members `pithy upgrade --packages` moves — so a package installed only under `packages/shared/node_modules` is listed and checked for a newer release too. It is one row per package: when two members hold different versions, the first found, root first, is the one listed. That reach is the listing's alone; the `capabilities:` checks under `Project health` look only where a `pithy <capability>` command does.

**The update lines name `--latest` when the declared range does not admit the newest release.** `pithy upgrade --packages` holds such a release back, so the line names `pithy upgrade --packages --latest`. When the release also crosses a breaking boundary, a new major or a new minor under `0.x`, the line ends `Crosses a breaking boundary.`. An exact pin or a `~` range left behind by a new minor past `1.0` names `--latest` with no boundary sentence. A capability at 0.4.2 under `^0.4.2`, with 0.5.0 published, reads ``0.4.2 (0.5.0 available — run `pithy upgrade --packages --latest`. Crosses a breaking boundary.)``. An update the range admits names plain `pithy upgrade --packages` and adds nothing. The CLI line does the same when the CLI runs from the project's own `node_modules`: that copy is one of the project's packages, so `Run:` is the project's package command rather than the installer's, the same command a capability's line would name (`bun install` when the declared range already starts at the newest release), unless `--packages` would leave that copy where it is (undeclared, linked, not a registry range, or a prerelease or deprecated newest release), when it stays the installer's, and a CLI 0.24.2 under `^0.24.2` with 0.25.0 published reads `Update available: 0.25.0. Crosses a breaking boundary.` then `Run: pithy upgrade --packages --latest`. A global CLI keeps its installer's command, and the boundary sentence still says when its update crosses one.

The **`Project health`** block is `pithy upgrade`'s manifest-versus-wiring comparison in read-only mode — one engine, two commands: doctor reports drift, upgrade fixes it. It is reported **per Worker**, since each Worker under `apps/` carries its own `pithy.config.ts` and `wrangler.jsonc` and so drifts independently; a healthy Worker collapses to one line, and the whole block is omitted when every Worker is healthy. **Doctor exits non-zero when any Worker fails a check**, so CI can gate on it. Nothing else in the CLI tells you a required binding is missing before deploy does.

The **`migrations`** check answers **every environment**, one line each: `dev`, then every environment the root `pithy.config.ts` declares, in the order it declares them. Each is composed for that environment — its `pithy.config.ts` evaluated under that environment's `ENVIRONMENT` — and read from that environment's databases, and every command on its line names that environment. There is no `--env`, because the answer is the whole project: passing `--env prod` to `pithy doctor` used to be accepted silently, and printed `dev`'s count under a prod heading, on a project whose prod had no database to have anything pending against. It is refused now, as every flag a command does not declare is (docs/CLI.md §1.2).

A deployed environment's line is one of four things, and none of them is ever another environment's number:

- **A count** — its ledger read, exactly as `dev`'s is below.
- **`DB (app) not provisioned — run: pithy provision --env staging --yes`** — in production, the person's-decision sentence instead, as in the sample above — the databases it migrates have no `database_id` in its stanza. Read from `wrangler.jsonc`, so it says so offline too. Never a count: there is nothing there to count against.
- **`skipped — offline, so no database was read`**, or **`skipped — no Cloudflare credentials, so no database was read`** — a deployed read reaches your account, and this run cannot or was told not to.
- **`couldn't be checked — pithy.config.ts does not compose for qa`** — the config throws for that environment, so there is no migration set to compare. So does another Worker's: a database this Worker shares holds that Worker's rows too, and read against the Workers that did compose, they would come back undeclared, with advice to delete them. What it threw is the `Environment configs:` block's line.

**Only `dev` fails the exit.** It is the local store, established on this machine from this checkout, which is the standard every exit-gating finding here meets. A deployed environment's answer depends on the machine — skipped offline, skipped without credentials — and its schema trailing the project is the ordinary state between a merge and the `pithy migrate --env` that ships it, so it is reported and never gating. A Worker with any environment not level is never collapsed to `healthy ✓`, so the line is on screen whenever there is something to read in it.

**A checkout with no local store is not set up, and that does not fail the exit either.** `dev`'s store is the Miniflare state under `.wrangler/state/v3/d1`, and a fresh clone or a CI runner has none. There, a Worker that migrates a database reads `dev: not set up — run: pithy setup`: nothing is read, because opening Miniflare over a store that does not exist would create it, and the next run would count every migration as pending. A store that exists is read and gated as below, even an empty one: one migration behind is `dev: 1 pending` with its fix, and fails the exit, and an undeclared or unreadable migration fails it too.

**No per-environment answer is taken from a composition built for another environment, or for none.** The Workers doctor lists are composed for `dev`. Then every Worker is composed once for each declared environment, and each answer below reads that environment's composition: the migrations on its line, the bindings its stanza lacks, the Durable Object exports, option keys and prerequisites its composition asks for, the settings its capability instances are judged on, and the origin each one is handed. `Origins:` and `Workflows:` read each environment's domains and jobs from that environment's composition too. So a capability a config composes for `prod` alone is asked about in `prod`'s stanza, and a Worker that does not start in `prod` fails the exit here rather than at deploy. A stanza no environment declares is answered from `dev`'s composition, and `Environments:` reports the stanza. An environment whose config throws contributes nothing, and no other composition stands in for it: `Environment configs:` names it and fails the exit. Declines, generated values, entitlements and ejected capabilities are `dev`'s, and `Local delivery:` is the dev session's.

Each line asks the question in **both directions**, and the second one is why the check exists. A migration this project declares that the environment's database has not applied is `N pending`, and `pithy migrate` is the remedy. A migration the database has *applied* that the project no longer declares is a different fault with a different remedy — and it is invisible to a pending count, because nothing is missing, so nothing is pending. That state stops the migrator dead: Kysely reads an applied migration its registry does not carry as a corrupted chain and applies nothing. So doctor called a database healthy that `pithy migrate` refused to touch, which is the whole of #282.

```
Project health:
  api:
    prereqs      every composed capability has its peers ✓
    config       parses against every capability schema ✓
    bindings     all required bindings present ✓
    migrations   dev: DB records 0250_audit_0002_tenant. This project no longer declares it.
                   Nothing migrates until the ledger and the declaration agree. This is the local dev store, so wiping it is cheap: delete .wrangler/state, then run pithy migrate --env dev again.
                 staging: none pending, none undeclared ✓
                 prod: none pending, none undeclared ✓
    entitlements no gated route without a provider ✓
```

Both halves fail the exit for `dev`. The remedy names which case applies rather than leaving it to be guessed, because the tool knows: `dev` is the Miniflare store under `.wrangler/state` and throwing it away costs a re-migrate, while a deployed environment is a database with real rows in it, where the same advice would be data loss. There the line says to restore the migration or remove its `pithy_migrations` row. It is the same sentence `pithy migrate` refuses with — one wording, two commands, so the two can never disagree about one database again. In `--json` the check is `{ ok, environments }`: `ok` is `dev`'s answer, and `environments` is one entry per environment, `dev` first, each with its `env` and a `state`. `checked` carries a `ledger` whose `state` is `read`, `partial` or `unavailable`: the counts sit behind it, so a sum taken over some of an environment's databases cannot be read as a sum over all of them. `read` carries `pending` and `undeclared` — the latter one entry per migration with its `database`, `binding` and `name`. `partial` carries the same two under `counted` and names every database it could not read on `unreadable`. `unavailable` carries no number at all. `not-provisioned` names each database with no id on `unprovisioned`, `skipped` carries its `reason` (`offline` or `no-credentials`), and `not-composed` carries nothing. `not-set-up`, `dev` only, carries nothing either: the checkout holds no local store, its `fix` is `pithy setup`, and it leaves `ok` true, so it adds nothing to `failures`.

```
Project health:
  api:
    prereqs      every composed capability has its peers ✓
    config       parses against every capability schema ✓
    bindings     all required bindings present ✓
    migrations   dev: 2 pending — run: pithy migrate --env dev
                 dev: couldn't read COLLAB_DB (collab)
                   Every number above counts the databases that answered, and not those.
                 staging: none pending, none undeclared ✓
                 prod: none pending, none undeclared ✓
    entitlements no gated route without a provider ✓
```

A database that could not be read is **not** `0 pending`. It is the one thing a count cannot say, and saying it wrongly is a green line about a schema nobody compared.

The **`bindings`** line reads the Worker's own app as well as what it composes. An app declares the bindings it needs in `requiredBindings` ([CLI.md](../CLI.md#declaring-a-binding-on-your-own-app)) and has no manifest, so its bindings are read from the composed app. One the app declares and a stanza lacks is named here like any other, and fails the exit: it is the binding the Worker would refuse to boot on. `pithy worker sync --worker <worker>` writes a D1, KV, R2 or queue binding, with `--env <env>` when only deployed environments lack it, since a binding one of them composes may be one `dev` does not; `pithy upgrade` writes every other kind.

The **`bindings`** line covers both halves of a binding, not only the half that is config. A Durable Object is declared twice — a `durable_objects.bindings` entry naming a `class_name`, and an `export { <Class> } from "…";` on the module the Worker's `main` names, which is what wrangler resolves that name against. A project carrying the first and not the second is refused at deploy, so the class is named here and `pithy upgrade` writes it:

```
Project health:
  api:
    prereqs      every composed capability has its peers ✓
    config       parses against every capability schema ✓
    bindings     MultiplayerSession not exported from this worker's entry — run `pithy upgrade --worker api`
    migrations   dev: none pending, none undeclared ✓
                 staging: none pending, none undeclared ✓
                 prod: none pending, none undeclared ✓
    entitlements no gated route without a provider ✓
```

The `bindings` line also reports what a Worker **declines**. A capability marks a binding `optional` when its own code has a path for the binding's absence; naming it in `declinedBindings` in that Worker's `pithy.config.ts` says this Worker takes that path deliberately (see `docs/CLI.md` §Declining an optional binding). Doctor prints the reason back, names the capability whose optional path is being taken, and — because declining stops a binding coming back rather than deleting one already written — names the environments whose stanza still carries it:

```
Project health:
  dashboard:
    prereqs      every composed capability has its peers ✓
    config       parses against every capability schema ✓
    bindings     all required bindings present ✓
                 SUPPORT_BUCKET (r2) declined in pithy.config.ts — no R2 in this account yet
                 support takes its optional path. Still in wrangler.jsonc for dev, staging, prod.
    migrations   dev: none pending, none undeclared ✓
                 staging: none pending, none undeclared ✓
                 prod: none pending, none undeclared ✓
    entitlements no gated route without a provider ✓
```

**This is the one block that appears on a project where every check passes**, and a Worker that declines something is never collapsed to `healthy ✓`. Silence here would put the next person back where this started: unable to tell a deliberate absence from a forgotten one. It does not fail the exit — a decline is a configuration, not a defect.

A decline that cannot be honored does fail it, and `pithy upgrade` refuses before writing anything. A required binding is never left out; a Workflow binding absent means *not provisioned*, which `pithy <capability> provision --worker <name>` fixes, named once per environment with `--env` for `vector`, whose provision acts on one environment; a Durable Object cannot be declined because its class migration tag is written once and never revisited. A decline naming a binding nothing composes is reported and stays green — `pithy remove <capability>` leaves exactly that state, and a red no command could clear would be worse than the line naming it:

```
    bindings     all required bindings present ✓
                 SUORT_BUCKET declined in pithy.config.ts, and nothing here declares it
                 Nothing is being left out for it. Delete the line, or fix the name.
```

In `--json`, the resolved declines ride under `project.health.workers[].bindings.declinedBindings`, in the shape `pithy upgrade --json` documents.

The `bindings` line reports one more thing, and it is the neighboring case: a binding this Worker **has**, whose generated value the kit has since changed its mind about. A rate limiter's `namespace_id` is the one that exists today. It is derived from the project's name, the environment, the Worker's `apps/` directory and the binding, because Cloudflare counts every limiter in an account that holds one id together. It is written once and kept, so a project that already has limiters keeps the ids it has, and an older id may be one that other apps in the same Cloudflare account hold too. The limiters `pithy worker sync` writes for your routes are compared the same way. With no project name there is no id to compare with, so nothing is reported here and no pin is called stale. Both numbers go on the line, with the environment each new one is for, because the whole finding is the comparison:

```
Project health:
  api:
    prereqs      every composed capability has its peers ✓
    config       parses against every capability schema ✓
    bindings     all required bindings present ✓
                 AUTH_RATE_LIMITER (ratelimit) namespace_id is 3093, and the kit writes 48210377 (dev), 612094518 (staging), 90355126 (prod) today
                 Limiters on one id count together, in every Worker in the Cloudflare account.
                 Yours may be deliberate, so nothing rewrites it.
                 Change it, or name it in pinnedBindings to settle the line.
    migrations   dev: none pending, none undeclared ✓
                 staging: none pending, none undeclared ✓
                 prod: none pending, none undeclared ✓
    entitlements no gated route without a provider ✓
```

**It does not fail the exit, and no command fixes it.** A `namespace_id` is a live budget's identity: two bindings on one id share one counter, in any Worker in the account, so changing it re-partitions traffic that is already flowing. And a value an adopter tuned looks exactly like one that merely predates a change, which is the problem `declinedBindings` solved for absence. So doctor states both numbers and the decision stays yours — edit the stanza, or name the binding in `pinnedBindings` in that Worker's `pithy.config.ts` with the reason you are keeping it (see `docs/CLI.md` §Pinning a generated value). A pinned value still prints, with your sentence in place of the instruction; a pin whose value already matches, or which names nothing this Worker composes, is reported as stale and stays green.

In `--json`, the comparison rides under `project.health.workers[].bindings.generatedValues`, in the shape `pithy upgrade --json` documents.

The block's first per-Worker line is **`prereqs`**, and it is the only check here that is not drift. A capability's manifest declares the capabilities it composes against — `auth` declares `secrets` and `email`, `email` declares `secrets` — and `createBackend` refuses to assemble without them. So a Worker failing this line does not start at all, and every other line below it is describing a Worker that is down. It is reported first for that reason.

```
Project health:
  api:
    prereqs      auth requires secrets — run: `pithy add secrets --worker api`
                 auth requires email — run: `pithy add email --worker api --with-prerequisites`
                 This worker will not boot until they are composed.
```

Like the entitlement gap, it reports and does not fix: `pithy upgrade` writes bindings and config keys, and composing a capability is a different kind of decision. `pithy add auth --with-prerequisites` is the command that makes it. It fails the exit, because this was the state `pithy add auth` used to leave behind — and doctor called that project healthy, which is how it reached `pithy dev` to be found there instead.

A Worker whose plan could not be built at all gets **one line and no checks**. Its `pithy.config.ts` or its `wrangler.jsonc` would not read, so nothing was established about it — and the four other lines a Worker normally has would each be a claim nobody checked. Every *other* Worker still reports in full: a diagnostic that loses four Workers' findings to a fifth one's broken config is the report you cannot use on exactly the day you need it.

```
Project health:
  api: couldn't be checked
    Its pithy.config.ts or wrangler.jsonc would not read. Nothing below is about it.
  collab: healthy ✓
```

It **fails the exit**, on the same standard the `manifests:` section below is held to: a check that did not run established nothing, and calling a project healthy around a hole is the under-report both exist to prevent. In `--json` the entry carries `"state":"unavailable"` and its `worker`, and nothing else — there is no `ok` on it to read as `true`.

The block opens with a **`manifests:`** section when an installed `@pithy-sh/*` package ships a manifest — its `pithy.manifest.json`, or a companion such as `pithy.mcp.manifest.json` — that will not parse or will not validate. It sits above the Workers, and outside all of them, because that is where the fault is: the root's `node_modules` and every workspace member's are read and each broken package is named once, since it is broken for every Worker that resolves it — and a capability nobody can read contributes no drift to any check underneath it. Without this section a project full of unreadable manifests read as healthy and said nothing at all. It names the package, the manifest file and the reason, it **fails the exit** like every other check here, and it is the one finding in the block `pithy upgrade` cannot act on: the file belongs to someone else's package, so the fix is a reinstall or a word with its maintainer.

```
Project health:
  manifests:
    @pithy-sh/leaderboard: malformed pithy.manifest.json — reinstall it, or tell its maintainer
      configOptions[0].key: not a bare identifier
  api: healthy ✓
```

Beside it sits a **`capabilities:`** section, for a capability this project **composes** and has not **installed**. Those are two different questions, and a project can pass the first and fail the second: a Worker's `pithy.config.ts` is imported by path, so the composition loaded — and the package behind it is in neither the project root's `node_modules` nor that Worker's own. Nothing else in the report notices, because a capability with no manifest contributes no binding to check and no config option to read, so it reads as health right up until the next `pithy payments …` command refuses. Install a capability under `apps/api/node_modules` alone and it is **fine**: every `pithy` command looks along the project root's chain first and then in each Worker's own `node_modules`, which is what "capabilities are per Worker" invites and what a package manager that does not hoist produces on its own.

```
Project health:
  capabilities:
    payments is composed, and @pithy-sh/payments is not installed
      composed by api
      Nothing resolves it — not the project root, not any Worker's own node_modules — so
      every command that reaches into it refuses, and every check below skips it.
      Run: `pithy add payments --worker api --with-prerequisites --set billingSubject=user` or `pithy add payments --worker api --with-prerequisites --set billingSubject=organization`
  api: healthy ✓
```

**`pithy add` is the right remedy here and the wrong one one step away.** A capability that reaches this list is installed nowhere, which is the single state that command is for, and re-running it is safe on the half already done: a registration already in your `pithy.config.ts` is left exactly as you wrote it. Printed at a package the project already has — the sentence this section exists to stop — it installs nothing and rewrites a hand-built config for the privilege, which is why no other finding here offers it. It **fails the exit**, on the same standard `manifests:` is held to — the fault is established from this project's own files, its composition against its own `node_modules`, and every command for that capability refuses today. `pithy upgrade` cannot clear it: it writes bindings and config keys, and this is an install. It compares **packages** and never modules — which module a command reaches for is that command's business — and it checks only capabilities the catalog names, so a capability you wrote yourself is never reported as a missing `@pithy-sh/` package.

**The same section reports one capability held at two versions**, which is a different fault with the same shape: one thing that should be identical across the project is not. Capabilities are per Worker, so a capability can be installed hoisted at the project root **or** under `apps/<name>/node_modules` — and with no root copy, two Workers can each hold their own at different versions. Every `pithy <capability>` command resolves the first copy under `apps/` in directory order and takes no Worker to resolve *for*, so `pithy payments provision` acting for `apps/api` builds its plan from api's manifest and then loads and deploys **admin's** package. Silently, at exit 0. The state should not exist, but it is reachable and nothing refuses it, so this is what says so.

```
Project health:
  capabilities:
    payments is one package for the whole project, and its Workers hold 2 versions
      api resolves @pithy-sh/payments 5.9.9
      admin resolves @pithy-sh/payments 5.0.0
      Every pithy command for payments plans from the Worker it acts for and loads
      the first copy under apps/, so it can deploy a version it did not plan.
      Install one version: hoist it to the project root, or move every Worker onto it.
      Nothing refuses this, so it does not fail the exit. A mid-upgrade project passes through.
  api: healthy ✓
```

**It reports and it does not fail the exit**, which is the one place it parts company with the finding above it. A capability installed nowhere fails, because every command for it refuses today. Skew refuses nothing — a run picks a copy and succeeds — and a project legitimately mid-upgrade, one Worker bumped ahead of another, would be red for as long as the upgrade took. So it is printed, explained, and green, the way a stale `dev` stanza is in `shared:` below. The version is read from **each resolved package's own `package.json`**, never from a range in a manifest or a `dependencies` entry: a range is what somebody asked for, and the file on disk is what would load. A copy declaring no readable version is left off the list rather than named `unknown`, because a word that is not a version is worse in front of an operator than a shorter list. And no `pithy` command is printed, because none of them fixes it: the fix is an install, `pithy add` would rewrite a config to work around a package you already have, and only you know which version the project is meant to be on.

Beside it sits a **`shared:`** section, for a resource the whole project shares that its Workers do not all point at. Two bindings in the kit are project-global — `EMAIL_SUPPRESSIONS`, because "do not email this person again" is not an environment-local fact, and `SUPPORT_BUCKET`, because the bytes are written from the app Worker and the bucket takes no environment. Older projects were scaffolded before a manifest could say so, so `pithy add email` wrote a *per-environment* database into every stanza while `pithy email provision` created the single global one, and the app Worker and the email Worker read different suppression lists: an unsubscribe recorded through either was invisible to the other. This section is the only thing that will ever tell such a project it is split — every other reader keys on the binding name alone, deliberately, so that repointing a binding at your own database is never reported as a missing one. It is project-wide because the finding *is* that two stanzas disagree, and no Worker's own block can see that.

```
Project health:
  shared:
    EMAIL_SUPPRESSIONS (d1) is one resource for the whole project: acme-global-email-suppressions
      api env.dev points at acme-dev-email-suppressions
      api env.staging points at acme-staging-email-suppressions
      Copy the rows across first. The repoint changes which database is read, not what is in it:
      every unsubscribe recorded above stops being honored, and nothing moves it for you.
      Make the destination if it is not there yet: pithy email provision --worker api
      The copy is not an export and an import. A whole dump carries the migration ledger and its
      own row ids, and it aborts against the destination having copied nothing.
      The sequence that works: https://pithy.sh/docs/cli/commands/doctor#carrying-the-data-across
      One address suppressed in two of them is two rows that merge into one. The sequence keeps the
      earlier row, unless one of them expires and the other does not — a permanent suppression is never
      replaced by a temporary one. Everything the kit writes is permanent, so it is usually the date.
      The old databases are left where they are.
      Then run: pithy provision --env staging --yes
      No command rewrites env dev, and locally the binding is the address — edit it or leave it.
  api: healthy ✓
```

**Copy the data across before you repoint, and read that order carefully — the reverse loses it.** `pithy provision --env <env>` changes which resource the binding names. It moves no row and no byte, and the resource it moves *away from* is the one that has been in use: `EMAIL_SUPPRESSIONS` is bound in the **app** Worker's env, so the unsubscribe callback wrote every suppression into the per-environment database, and `SUPPORT_BUCKET` is bound there too, so every attachment and every raw message went into the per-environment bucket. The project-global one — the one `pithy email provision` and `pithy support provision` create — is the empty side of the split.

So the loss is at the repoint and not at a delete. An unsubscribed recipient starts receiving mail again the moment the app reads a database that never heard about them. Nothing is deleted, and nothing is put back by re-running anything.

**The bucket is the same shape with one more address in it, and the difference matters to the order you work in.** `SUPPORT_BUCKET` is write-only: `attachment/store.ts` and `inbound/ingest.ts` both `put` through the binding, nothing under `packages/support/src` ever calls `get` or `head`, and the one read is a presigned URL signed against the `bucket` field inside `support-r2-credentials`. So the repoint moves the **writes** and leaves the reads where they were — every attachment stored afterwards 404s, while everything already there stays readable until the secret moves. Move the secret without copying and it is the other way round. Two addresses, two steps, and the section says both.

**There is no safe automatic path, and Pithy will not invent one.** A cross-resource copy under your own credentials is not something a diagnostic gets to do on your behalf, and for R2 it is an S3-protocol job a Cloudflare API token cannot reach at all. The order, per declared environment:

1. **Make the destination, if it is not there yet.** `pithy email provision` creates the one suppression database; `pithy support provision` creates the one bucket. Doctor reads files and never reaches your account, so it cannot know whether either has ever run — and if you skip this, `pithy provision --env <env>` creates the project-global resource itself and you are live on something created empty seconds earlier.
2. **Copy the data in.** For D1 this is not an export piped into an import — see [Carrying the data across](#carrying-the-data-across) below, which is the only sequence that works. For R2, sync the old bucket into the new one over R2's S3 endpoint (`rclone`, `aws s3 sync`, anything that speaks S3) with the key pair you made under **R2 → Manage API tokens**.
3. **Run `pithy provision --env <env>`.** It writes the project-global name into that environment's stanza.
4. **For `SUPPORT_BUCKET`, move the credential too:** `pithy secrets update support-r2-credentials --env <env>`. The binding is not the only place the bucket is named. Attachments are written through `env.SUPPORT_BUCKET`, and every **presigned** URL is signed against the `bucket` field inside that secret instead — a second string the repoint does not touch. Move one without the other and writes go to the project-global bucket while signed reads keep addressing the per-environment one, so every attachment stored after the repoint 404s. **The verb depends on the project, not on the environment:** nothing in the kit writes this secret — `pithy support provision` writes none, and only `storage` and `media` have provisioners that write theirs — so a project whose attachments were written but never signed-read has none to update, and `pithy secrets update` refuses a secret that does not exist. There it is `pithy secrets create support-r2-credentials --env <env>`, same arguments. `media` had the same shape and does not need this step — #519 converged `MEDIA_BUCKET` *onto* the name `media-r2-credentials` already carried, where support's secret is the half that has to move.
5. **Deploy, and only then consider deleting the old resource.** It is left exactly where it is until you do.

**Under version skew the run is not the whole remedy, and the report says so.** This check is keyed on the capability's own namer rather than on its manifest, deliberately — a newer CLI beside an older `@pithy-sh/email` is the install most likely to be split, and reading the manifest would make the check go quiet on exactly it. But `pithy provision` composes the name *from* that manifest, so an older one writes the per-environment name straight back. Where that is the case the section says `Nothing installed declares this binding project-wide` and names the package to upgrade first. The command is still printed — it is what clears the finding once the package has moved — and it is never printed alone: the step that makes it work is printed above it, every time.

The `dev` stanza is the one line here that never fails the exit: `provision` writes `env.<stanza>` and `dev` is never a declared environment, so no command reaches it, and it is inert anyway because wrangler keys a local database on the binding when the entry carries no `database_id`. **That exemption covers both shapes, and for a round it covered only one.** A top-level stanza carrying its own `database_id` beside a managed one that carries another is two ids forever, so a divergence touching `dev` failed the exit unconditionally: the operator ran every printed line, doctor still exited 1, and the same screen told them nothing would ever rewrite the dev id. Only the ids some **managed** stanza carries are counted now. Two of those disagreeing is a red that provisioning clears; one, beside a different id in `dev`, is reported, explained, and green — and the remedy about which database survives is not printed at all, because there is no choice to make.

**A value that is still the scaffold's placeholder is not a resource.** `docs/commands/env.md` states the rule for the whole toolchain — an empty value, a `<database_id>` stub, or anything containing `placeholder` reads as not provisioned — and this check reads it through the same predicate. Without that it accepted any non-empty `database_id`, so a freshly scaffolded `env.staging` was counted as one of "2 different resources" and the operator was told to copy its rows across. There is nothing there to copy.

**The other shape of the same fault gets its own remedy, because it is a different job.** Two stanzas can name the right resource and carry two different `database_id`s — `hostEnv.ts`'s "bound identically in every environment" stated as a check rather than as prose. Nothing there is stale by name, so there is no "old database" to export from: there are two live ones, and the question is which survives.

```
Project health:
  shared:
    EMAIL_SUPPRESSIONS is bound to 2 different resources
      sup-1: api env.staging
      sup-2: api env.prod
      It must be bound identically in every environment.
      Two databases are open and one survives. pithy provision picks it by name, not from the ids
      above: it resolves acme-global-email-suppressions on the account and writes that id into every stanza.
      Decide from the ids which one that is, and copy the other's rows into it first.
      They answer to one name, so no wrangler command can tell them apart by it. Each is reachable
      only through its own stanza — the EMAIL_SUPPRESSIONS binding under -e <env>, never the shared name.
      The copy is not an export and an import. A whole dump carries the migration ledger and its
      own row ids, and it aborts against the destination having copied nothing.
      The sequence that works: https://pithy.sh/docs/cli/commands/doctor#when-two-databases-answer-to-one-name
      One address suppressed in two of them is two rows that merge into one. The sequence keeps the
      earlier row, unless one of them expires and the other does not — a permanent suppression is never
      replaced by a temporary one. Everything the kit writes is permanent, so it is usually the date.
      The database that loses is left where it is.
      Then run: pithy provision --env staging --yes
      `pithy provision --env prod --yes` with its --confirm phrase, which only a person gives, runs against prod, a production environment. That is a person's decision, not a fix.
  api: healthy ✓
```

`pithy provision` cannot make the choice for you and does not pretend to: it resolves the expected *name* against your account and writes whatever that resolves to into every stanza, having never read the ids. So the decision is yours, the ids in the report are what it is made from, and the losing resource's rows have to be moved before anything is run. The run lines are enumerated per environment from the stanzas the ids were read in, so each one is a command you can paste.

**And the copy itself is addressed differently here, which is why this block points at its own subsection.** Two databases sharing one name is exactly the state no `wrangler d1` command can resolve by that name, so the sequence under [Carrying the data across](#carrying-the-data-across) — every command of which addresses a database by name — reaches neither. [When two databases answer to one name](#when-two-databases-answer-to-one-name) is the form that does.

The **`Alias:`** line has three states, not two: installed, not installed, and **unknown** — because the rc file it reads may not open. A wrong mode, a dangling symlink, an `EIO`: the read used to throw and take the entire report with it, so the least important line here cost Cloudflare reachability, the secrets paths, project health and dev secrets. Catching it to `not installed` would have been worse than the crash — it is a claim about a file nothing could read, and the adopter's next move on reading it is `pithy alias`, which fails on the same file. So the third state says what it is and names the file:

```
Alias: unknown — can't read ~/.zshrc. Fix that first; `pithy alias` reads the same file.
```

It keeps the report verbose, because "I could not check" is worth the ink, and it never fails the exit — toolchain state does not. In `--json` the field is an object: `state` (`installed`, `not-installed`, `unknown`), `rcPath` (absolute, `null` when no shell was detected), and `reason` (the refusal's own sentence, `null` on the two known states, and never a byte of the file's contents).

That is the rule the whole command is held to, and the rc read was the one place it was not: **one optional line's failure must not cost every other line.** Doctor discards every read failure it meets — an unreadable `wrangler.jsonc`, a `dev.json` that will not parse, a `.dev.vars` it cannot open — and it discards the *write* to its own notifier cache too, since a config directory that will not take a write is exactly the machine somebody runs `doctor` on. A diagnostic has to work in the environment it diagnoses.

The **`Cloudflare:`** line answers "can I reach the account" — a session `pithy cloudflare connect` bound here, or the bootstrap `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN` pair, verified against Cloudflare rather than merely read (`docs/TOKENS.md`). A configured-but-broken credential fails the exit; an absent one does not, because a project that has not been provisioned yet is a legitimate state. When nothing is configured, the line names the sign-in first, because it is the remedy with no token to make by hand.

**It names the profile and the kind of credential, because that decides whether an audit row can name a person.** A session is verified as the person it names, through `GET /user`, never through token verification, which answers an OAuth access token with `Invalid API Token`. Then the same account probe a token gets. It reads `signed in as jo@example.com, profile acme; checked: the signed-in user — no other product was reached`. An account token says what it is — `token active, an account token — audit rows name the token, not a person; checked: API tokens — no other product was reached` — because that is the fact a sign-in would change.

**A bound profile decides before anything else may, and each of its three faults fails the exit**, because every command run here refuses on the same fault:

- **`signed_out`** — a profile is bound here and has no session on this machine. The line names `pithy cloudflare connect --profile <name>`.
- **`session_conflict`** — the environment exports a `CLOUDFLARE_API_TOKEN` or `CLOUDFLARE_ACCOUNT_ID` that differs from the session. The line says to unset them; Pithy will not choose between the two.
- **`session_expired`** — the session expired and could not be renewed, usually a dead refresh token. The line names the sign-in.

Offline, none of the three is reported: no command refuses them offline, so the line is `not checked`. In `--json`, `session` carries the bound `profile`, `via` (`directory` or `default`), the signed-in `email` and the session file's absolute `path`, or is `null` when no profile is bound; `credentialKind` is `session`, `account-token`, `user-token`, or `null` when none resolved or its kind cannot be told. Under a bound profile, `accountKeySources` maps `SECRETS_STORE_ID` and `R2_CREDENTIALS` each to `file` (the `configPath` file, the profile's own), `environment`, `other-account` (the file holds one but names another account than the session's, so it went unused), or `null`; it is `null` where no profile is bound.

**It names what it checked, and the naming is the point.** The probe is two calls — verify the token, then list the account's permission groups — and both are Account → API Tokens. Nothing here touches Turnstile, D1, KV, R2, Vectorize, Workers AI, Email or Workers, so a token that holds none of those grants passes this line and then fails the first command that needs one. The line used to read `reachable (token active)`, which is a claim about products it had not asked about; it reads `token active; checked: API tokens — no other product was reached` instead. **Probing each product would be a worse claim, not a better one:** the per-product probe available is a *read* — Turnstile's lists widgets — so a token with Read and no Edit would pass every one of them and still be refused by `pithy turnstile provision`, under a line that had just said the product was checked. The set is not derivable either, since `@pithy-sh/turnstile` declares no bindings at all: it is provisioned over REST and consumed as a secret, so the one product this was reported about is exactly the one a binding-derived list omits. A grant a command actually needs is a capability's own account-tier check, in the [`Settings:`](#what-it-does) block below, which knows what the grant has to *do*.

**Those credentials live in `<config>/cloudflare.json`, not in your repository.** They are functions of the *account*, not of a project: one account holds many Pithy projects, Cloudflare permits one Secrets Store per account, and a per-project home would keep one copy of the same token per project and make rotation an N-place edit. So `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `SECRETS_STORE_ID` and `R2_CREDENTIALS` sit in one file beside `state.json`, mode `0600` in the `0700` config directory. `pithy init` writes the pair at the one moment you are holding both — it needs the token to list your zones two prompts later — and skips the question when they already resolve. Nothing about them is in the checkout, so there is nothing to gitignore and nothing an `npm pack` can carry. Under a profile `pithy cloudflare connect` bound, the pair is the session's and the other two live in that profile's own `cloudflare.<profile>.json`, mode `0600` too; `cloudflare.json` is not read.

**One account per project, not one per machine.** That reasoning above is right and incomplete: it assumed you have one Cloudflare account. A developer working across two companies has two, and without saying which is which, every project on the machine reads the same file — so switching accounts means editing that file in place, **every project silently follows**, and the next deploy authenticates successfully against the wrong tenant with nothing anywhere disagreeing. So a project says which account it belongs to, in its root `pithy.config.ts`: `cloudflare: { accountName: "leed", accountId: "a1b2c3…" }`.

- **`accountName` selects the file.** `<config>/cloudflare.<name>.json`. Absent, the file is `cloudflare.json` exactly as before — nothing changes for a single-account machine, and there is nothing to migrate. It must be a **bare token**: lowercase letters, digits, and single hyphens. It becomes a file name in the config directory, which sits outside every checkout where no scaffold guard reaches it, so a path separator, `..`, an empty value, or a control character is refused by the config's own schema, naming the file and the value — not by whatever built the path.
- **`accountId` is a pin, and it is optional.** `cloudflare.leed.json` is a *local* file, so the nickname means whatever each machine says it means: two developers on one repository can both have that file and have it point at different accounts, and nothing in the repository would disagree with either of them. With the pin, the repository is the authority — every command that resolves credentials compares the resolved `CLOUDFLARE_ACCOUNT_ID` against it and **refuses on a mismatch, naming both ids and the file**, including when the id came from the environment rather than the file. That last case is CI configured for the wrong account, which is the one that deploys to production. A run that uses no credentials does not resolve them, so the pin never refuses it: `feature destroy --local-only`, `add`, `remove` against `dev`, and a `dev` seed with no media to upload (media always reaches the account, so it is still checked). The domain picker in `init` and `worker add` takes a mismatch as an account it cannot reach, lists no zones, and falls back to free text. An account id is an identifier rather than a secret — `wrangler.toml` commits them routinely — so it is safe in a repository, including a public one. It stays optional so a solo developer with one account is not made to paste an id, and it earns its keep the moment more than one person deploys.

`pithy init` writes all three at one moment — the credentials file, the `accountName`, and the pin — because that is the one moment they are both free and provably correct. It asks the token first, lists the accounts that token can see, and uses the account's own name, slugified, as the default nickname: one visible account is a confirmation, several are a picker, and choosing the account supplies both the id and the name. The id written is the one read from the account, never one typed twice. A slugified name goes through the *same* schema as a hand-typed one, and a name that slugifies to nothing is asked for rather than guessed at. A token too narrowly scoped to list accounts falls back to asking for the id, exactly as before. **A non-interactive `pithy init` writes no `cloudflare` block at all** and resolves `cloudflare.json`, unchanged: CI scaffolds projects and there is nobody to ask.

**The `Cloudflare:` line prints on every run, and names the file it resolved.** "Which account am I about to deploy to" must never require inspection — the same argument the `Secrets:` line is built on — and once a machine holds `cloudflare.leed.json` beside `cloudflare.other-co.json`, the state alone does not answer it. It used to be suppressed in the terse all-green report, which is exactly the run most likely to be followed by a deploy; a location is not a complaint, so it does not sit behind the not-healthy predicate. The path is tilde-abbreviated like every other path here. In `--json` the same three facts are their own fields — `configPath` (absolute, so a script can open it), `accountName`, and `accountMismatch` (`null` unless the pin disagrees) — alongside `state`, `missing`, `tokenStatus`, `credentialSplit`, `credentialSource` and `detail`.

A pinned account the credentials do not match is its own state: it names both ids, it fails the exit, and it is decided **before anything reaches the network**, so a wrong-account run never authenticates even to be verified.

**The line also says where the credentials came from — the file, or the environment.** Naming the resolved *file* is not the same claim, and the difference is the whole of it: CI has no file at all and authenticates from environment variables, so a report reading `; from ~/.config/pithy/cloudflare.json` was naming a path with nothing at it while a token from somewhere else did the work. An environment pair says so and names the file it did **not** read, because that file is what you were about to go and check. A pair split across both keeps the split warning below, which says which key came from where in more detail than this can. A session says `from the session in ~/.config/pithy/session.<profile>.json`, then names the file each account key came from, because a profile reads its store id and R2 credentials from its own `cloudflare.<profile>.json`, never from `cloudflare.json`: `SECRETS_STORE_ID from ~/.config/pithy/cloudflare.<profile>.json`, `R2_CREDENTIALS from the environment`, `SECRETS_STORE_ID in ~/.config/pithy/cloudflare.<profile>.json not used: the file names account <file account>, not <session account>`, or `no SECRETS_STORE_ID in ~/.config/pithy/cloudflare.<profile>.json`. Absent R2 credentials say nothing, since most accounts have none. In `--json` it is `credentialSource` — `file`, `environment`, `session`, `mixed`, or `null` when neither key resolved.

**`PITHY_OFFLINE=1` means no ambient credentials and no network call.** Set it, or pass `pithy doctor --offline`, and Pithy stops reading `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` out of the environment, and `doctor` reports **not checked** instead of probing:

```
Cloudflare: not checked — offline (PITHY_OFFLINE or --offline); credentials would resolve from ~/.config/pithy/cloudflare.json
```

It never fails the exit — nothing was established, which is the same standard `not configured` is held to — and the two version lines say `Version check skipped (offline).` rather than blaming a registry nobody asked. An adopter on a plane gets a full report and a green exit. `--json` carries `offline` beside every other key, so a script can tell a skipped check from a passing one.

**Why it is a variable, and why `PITHY_CONFIG_DIR` does not imply it.** The variable bites in the one function every command resolves credentials through, so all of them are covered — a deploy, a migrate, a `token mint`, and both of `doctor`'s probes — and it is inherited by a spawned `pithy`, `wrangler`, or test runner, which a flag is not. `--offline` exists on `doctor` because "run the diagnostic without touching anything" is a thing you say once, at a prompt, and exporting a variable to say it is worse. Making `PITHY_CONFIG_DIR` imply the mode was considered and rejected: it conflates *read config from here* with *do not use the environment*, and CI legitimately means the first without the second — no file, credentials in the environment, on purpose. Two sentences, two ways to say them.

**What it does not touch is the credentials file.** A value in `<config>/cloudflare.json` was deliberately written there; a value in the environment is the one nobody in the room remembers exporting. So `PITHY_CONFIG_DIR=/tmp/scratch PITHY_OFFLINE=1` resolves *nothing at all*, which is the isolation people already believed the first variable gave them on its own — it never did, and a `pithy doctor` in an empty scratch directory reached a real account off a token exported hours earlier and called it `reachable (token active)`. Two variables, and now nothing in the CLI has a credential to authenticate with.

The same line warns when the pair **came from two places**. The overlay works per key, so a `cloudflare.json` that sets only `CLOUDFLARE_API_TOKEN` silently takes `CLOUDFLARE_ACCOUNT_ID` from whatever the shell exports — one account's token against another account's id, and nothing disagrees for anything to catch. What you get is a confusing 403, or an empty listing, at some much later call. Doctor names which key came from the file and which from the environment, and this one line is all it adds: an otherwise clean report stays terse. It checks that one source decided the pair, not that the pair is right — a complete file naming the wrong account is coherent, and coherent is all this can judge. Reported, never gated: the credentials may well work. A complete file, a shell exporting a different account's whole pair over it, and CI (which has no file at all) are all silent.

The **`Project name:`** line answers the next question: is what I would find there still mine. Every resource this project provisions leads with the root config's `name` (`docs/NAMING.md`), and teardown *recomputes* those names rather than scanning for them — so one edit to `name` orphans everything while every command keeps exiting 0. Doctor requires positive evidence before it says so, because `<app>-<env>-<resource>` is also the ordinary Cloudflare convention and a database you brought with you is not an orphan. Two states fail the exit: **drifted**, where the wiring contradicts the config wholesale (every declared name leads with one and the same other project, and the configured name appears nowhere — the only shape a one-string rename can leave), and **orphaned**, where a database's `pithy_migrations_owner` stamp proves Pithy created it under another project's name. Neither state ever advises deleting a resource. A single foreign name, a mix, an unset name, and an unreadable `wrangler.jsonc` all pass — none of them establishes anything.

The **`Dev login:`** line names the one config file that is per project rather than per machine: `dev.json`, the opt-in that makes `pithy seed` mint a real session instead of leaving you a magic link (`docs/SEED.md`). It sits with `Config dir:` and `State file:` because it answers the same question they do, and it is here because until recently it could not be: the file was resolved against a second, unrelated config root — and on Windows against no valid root at all — so this block named a directory that did not contain it and a developer whose dev login was not working looked there and found nothing. The line reports the resolved path whether or not the file exists, because where it *would* go is most of what anyone asking needs. **No file is not a fault** — magic-link-only is the documented default, and it never gates. A file that will not parse does, and so does one naming no user: `pithy seed` reads an unparseable `dev.json` as an absence, silently, so nothing else in the toolchain would ever mention it. It reports the user the file names and never claims that user is seeded — doctor runs no seed, so it has not established that, and the seed itself already refuses loudly on a name it does not create.

The **`Secrets:`** line names your dev secret values — `<config>/<project>/secrets.jsonc`, the file `pithy setup` and `pithy add` mint into, `pithy seed` reads, and every Worker's `.dev.vars` is generated from. **It is not in your repository, and that is the point.** `.dev.vars` has to sit in the worker's directory because wrangler reads it there; nothing but the CLI reads this one, so it lives outside every checkout — nothing to gitignore, nothing a `git add -A` can reach, nothing an `npm pack` can carry, and nothing an `rm -rf` on the working copy destroys. Delete the whole clone and the secrets are still there. Every worktree of one project resolves the same file with no setup step.

Because nothing in the project points at it, this line prints on **every** run whether or not the file exists — where it *would* go is most of what anyone asking needs, and there is no other way to find out. The directory is `0700` and the file `0600`, held there on every write.

**The line names the command as well as the path**, on the same rule the `Alias:` line follows when it offers `pithy alias`. A path outside the checkout is one no editor's file tree reaches and no `ls` in the project finds, so knowing it is not yet a way to open it — and this line is the only place in the toolchain positioned to say both.

The file is keyed on your `pithy.config.ts` `name`, so two unrelated projects sharing a name share one file, and renaming a project leaves the old directory behind with every value in it. Dev-only values, so this is friction rather than danger — but invisible friction, so when this project has no file and others do, the line names them: `no file yet; secrets exist for acme-old — a renamed project leaves its old name here`.

The **`Ports:`** line names the file that decides every port `pithy dev` binds — `<config>/dev-ports.json`, one registry for the whole machine — and lists what is in it. **It used to live at the main repo root, and every project on a machine therefore kept its own.** Every one of those started empty and every one handed out the first block, so two projects on their default branch pinned the same twenty ports and the second refused to start with nothing able to say who had taken them. The registry is keyed by checkout now and spans every repository you have, which is what makes the guarantee machine-wide rather than per project — and is also why it needs this line: inside the checkout it was at least in the file tree you had open, and here nothing in your project mentions it. The path is reported whether or not the file exists yet; no file is the correct state until the first `pithy setup`, `pithy dev` or `pithy feature create`. If a `.dev-ports.json` from an older CLI is still sitting in your checkout, this line names it, because nothing reads it any more and editing it changes no ports. Delete it.

**The listing is the rest of the answer, and it is two questions rather than one.** This checkout's blocks come first and unqualified — which ports am I on, and on which branch. Everything under them is the machine-wide view, each block named by the checkout that holds it, which is what turns *8847, and I don't know why* into *because `other-app` holds 8827–8846*. Nothing new is recorded to support any of it: the registry is already `root → branch → block`, and every row above is read straight out of it.

**Ranges, never block indices.** A block's ports are `base + index × size`, so the index is the whole answer only while every entry is the same width — and a registry written before the block width changed keeps its old entries verbatim. Printing `8807–8826` is what makes a mixed-width registry legible, and it is the form the question arrives in: the port you are looking at is the one `pithy dev` just refused to bind.

**`← not on disk` is one of two lines here you can act on.** Pruning cannot tell a deleted checkout from a moved one — both are a missing directory — so a renamed or relocated repository has its blocks freed by the next allocation any project on this machine makes, and nothing anywhere reports that it happened. Today you find out when another project is handed those ports. This row is taken before the sweep, and it means: you renamed that directory.

**None of it can fail the exit**, the same rule the `Secrets:` and `Cloudflare:` lines are built on. Every line here reports a *location*, and a checkout that is gone from disk is information, not drift. A registry that will not parse says so in place of the listing, and names the file to delete — an empty listing would mean nothing holds any ports, which is the opposite of what a corrupt registry means, since `pithy dev` will not allocate against one at all.

**`← no worktree; pithy feature prune` is the other.** It marks one of this checkout's own blocks whose worktree directory is gone from disk and whose branch no longer exists locally — a feature removed some way other than `pithy feature destroy`, leaving only its block. A branch that still exists, or a directory still on disk, keeps a block unmarked. The sweep above never reaches these, because the checkout they are filed under is still on disk. [`pithy feature prune`](feature.md) frees it. The row is decided by the very function that command frees by, so every block marked here is one it frees and no other. It is only ever said of this checkout's own blocks, since a repository speaks only for its own branches, and it is never said where there is no repository to ask, nor in a bare repository's worktree or a submodule, where `prune` refuses.

There is deliberately no `pithy ports prune`. Pruning dead checkouts already runs under the lock on every allocation, including the idempotent one, so `pithy dev` on a settled branch already sweeps the machine. What was missing was never the sweeping — it was the report. A feature's block is the exception, and its command is `pithy feature prune`, which is not run for you: see [`feature.md`](feature.md).

In `--json` the same facts are `path`, `present`, `stray`, `root`, `unreadable`, `detail`, and `entries` — one object per block, carrying its `root`, `branch`, `block`, `base`, `size`, whether it is this checkout's (`own`), whether that root is still on disk (`onDisk`), and whether it is a block whose worktree directory and branch are both gone, which `pithy feature prune` frees (`orphaned`). Paths there are absolute and unabbreviated, like every other path in that payload.

`PITHY_CONFIG_DIR` moves the whole config directory — state file, `dev-ports.json`, `dev.json` and `secrets.jsonc` together. Set it in CI, which has no home directory worth writing to, and in any harness that must not touch your real values.

The committed `.dev.secrets.example.jsonc` stays in the repository. It is documentation: the envelope format, and where the real file is.

**`pithy secrets edit` opens it.** Knowing the path is not the same as having a way to edit it, and "resolve it yourself and open it" is not a workflow. The command resolves the file, opens it in your editor, validates what comes back, and writes it atomically at `0600`.

A symlink from the project would have done the first half and is the one thing that must not happen: a link puts the file back in the field of view of every tool that follows one — `tar`, backup software, a Docker build context, `npm pack`. It also cannot do the second half. A malformed `secrets.jsonc` breaks every later command, and catching it while you still remember what you typed is worth more than the convenience.

- **The editor is `$VISUAL`, then `$EDITOR`, then `notepad` on Windows and `nano` (else `vi`) elsewhere.**
- **An editor that opens a window and returns is refused by name, with the flag to add**: `code --wait`, `subl --wait`, `gvim -f`. Without it, the command would validate a file you have not touched yet and report success while you are still typing.
- **A malformed edit is reported and handed straight back to you, with your text intact.** Nothing is written until it parses and validates, and nothing you typed is ever discarded — the value in front of you may be the only copy of it that exists. An edit that cannot be saved is kept in a file beside the real one, and the error names it.
- **Without a terminal it refuses and prints the path**, rather than hanging on an editor nothing will close. That is CI, and it is the one place this command has nothing to offer.
- **It prints a path and a count. Never a name, and never a value** — including when validation fails. `pithy secrets ls` is what lists names.

A **`Dev secrets:`** block appears when something about this project's dev values is wrong. The block *is* the finding — a project whose values are where they belong prints no line saying so. It answers for two files that look alike and are not the same file at all:

| | |
|---|---|
| `<root>/.dev.vars` | Hand-written, and **nothing reads it any more**. The CLI read `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `SECRETS_STORE_ID` and `R2_CREDENTIALS` out of it until those moved to `<config>/cloudflare.json`. No Worker ever read it. |
| `<root>/apps/<worker>/.dev.vars` | **Generated**, one per Worker. Read by wrangler, and so by the Worker. Built from the dev secrets file and this machine's `dev.json`. |
| `<root>/.dev.vars.<env>` | A minted credential the old `pithy token mint --store dev-vars` left in the checkout, one per environment. Nothing writes one now; a minted token goes to `<config>/<project>/tokens.json`. |

Ten things get a line, and every one of them names an absolute path rather than a convention:

- **A Worker whose `pithy.config.ts` will not import.** The line names the Worker and why, and it comes first, because it explains every line under it. A registry nobody could read is not a Worker that declares nothing, and the difference decides what the rest of this block may say: `doctor` used to answer both states with an empty target list, so the whole `Dev secrets:` block disappeared in the one state it was written for. A diagnostic that dies on what it is diagnosing is worse than one that names it.

- **A `.dev.vars.<env>` still in the checkout.** It holds a credential minted for that environment — a live production Cloudflare token, in the worst and most ordinary case. The line names the file and the environment. Gitignored is not enough: `npm pack` does not read `.gitignore` when `files` is set.
- **A registry secret still copied into `<config>/<project>/dev.json` under `"vars"`.** `pithy seed` used to make that copy and the generator used to read it; the generator reads `secrets.jsonc` directly now, so nothing reads the copy. A value there that *no* registry declares — a machine-local endpoint — is a legitimate tenant of that file and says nothing. A `TURNSTILE_SITEKEY_*` there is not: nothing reads it, and the `Turnstile:` block below names it.
- **A Worker whose generated file has a header and no values.** That Worker starts with none of its bindings and answers every request with `Missing required bindings: …`; before this, that 500 was the only thing that ever said so.
- **A Cloudflare credential in the root `.dev.vars`.** Account-scoped, so it belongs in `<config>/cloudflare.json` — the line names that path. Under a bound profile, `SECRETS_STORE_ID` and `R2_CREDENTIALS` belong in that profile's own `cloudflare.<profile>.json` instead, and the line names it; the pair comes from the profile's sign-in, so the line says that and names no file. Never described as deletable: the value is live.
- **A registry secret sitting in the root `.dev.vars`**, whatever its backend. It is inert there — dev reads a `d1` secret from the seeded store and a `cf-secrets-store` one from the generated file — so the line says which file the value belongs in and in what shape.
- **A key in the root `.dev.vars` that a Worker reads as a value** — a `secret` binding a capability requires, a `wrangler.jsonc` `vars` entry, or a name wrangler's `secrets.required` lists. Real value, wrong file, and never described as deletable.
- **A key in the root `.dev.vars` named like a binding, and read as a value by no Worker.** `EMAIL_SENDER is in .dev.vars, which no Worker reads. It is the name of board's workflows binding, and a value cannot stand in for a binding. Delete it.` A binding any Worker's `wrangler.jsonc` declares counts, in any stanza, read by the same reader as the `.dev.vars.local` lines below, and so does one a capability requires of any kind but `secret`. It is never sent to `dev.json`: that file reaches every Worker's generated `.dev.vars`.
- **A key nothing reads at all** — not a Cloudflare credential, not a registry secret, not declared by anything this project composes. That one can go.
- **A key nobody could classify**, because a Worker's config would not import. It is named, and nothing else is claimed about it. "Nothing reads it, delete it" is a *negative* claim, and the registry that would have settled it is exactly the one that could not be read — so that sentence is withheld until it can be made. The four verdicts above it survive a partial read, because each rests on positive evidence: a fixed credential list, a registry that did declare the name, a composition that does want or bind it. A store secret's binding is the exception, and is not called a binding: the registry nobody read may declare it as a secret.

The same block names what is in a **`.dev.vars.local`** — the root one, which reaches every Worker, and each Worker's own. It is for overrides, and three kinds of key get a line:

- **A key that shadows a secret.** `auth-session-secret in apps/board/.dev.vars.local shadows the secret of that name. Fine, and never silent.` That is what the file is for. A store secret counts under the binding it is read as, and a name wrangler's `secrets.required` lists counts too — wrangler dev loads it from `.dev.vars` as a secret, and it is never a variable.
- **A key named like a binding.** `EMAIL_SENDER in apps/board/.dev.vars.local has the name of board's workflows binding. wrangler dev ignores the value: the binding wins. Remove it.` Every binding the Worker's `wrangler.jsonc` declares counts, of every kind, at the top level, in every `env.<name>`, and in `previews`. What dev does with the value depends on where: wrangler dev keeps a top-level binding and drops a `.dev.vars` value of the same name, while `pithy dev` runs the top level, which has no binding declared only in an environment or in `previews` — so there the line says `in dev the Worker reads this string instead`. Copying the key into `vars` is never the answer: wrangler refuses a config where a var and a binding share a name.
- **A key nothing else declares.** `FEATURE_FLAG is in .dev.vars.local and nowhere else. If production needs it, declare it in wrangler.jsonc vars. If nothing reads it, delete it.` Doctor cannot know which. Withheld while a Worker's config will not import, like every negative claim in this block.

**Each Worker's own file is judged against that Worker.** Its own secrets come first, then its top-level bindings, then its `vars`, then bindings only an environment or `previews` declares. A sibling's registry secret comes last — every registry's secrets reach every generated `.dev.vars`, so overriding one is shadowing it — and so it never hides this Worker's binding. **The root file reaches every Worker, so it is judged against each.** Any Worker that binds the name makes it a binding line naming every such Worker. If another Worker reads the name as its own secret or a `vars` entry, the line says move the key into that Worker's `.dev.vars.local` instead of removing it: `API_URL in .dev.vars.local has the name of web's services binding. wrangler dev ignores the value: the binding wins. board reads it as a value: move it into apps/board/.dev.vars.local.`

None of the three fails the exit. It is in `--json` as `devVarsLocal`.

And one more, from the neighboring `Dev secrets:` lines: **a project with no `SECRETS_ENCRYPTION_KEYS` at all** is told to run `pithy add secrets --worker api`, naming the first Worker that composes `secrets`, which mints one into `secrets.jsonc`. It is the one declared secret nobody outside the project issues, and until it exists the local `SECRETS` store cannot be opened.

**On a checkout nothing has set up, every local gap names [`pithy setup`](setup.md) instead.** A fresh clone has no `.dev.config.json` — nothing has pinned its ports — and its gaps are all one gap: no master key, `dev` unmigrated, nothing seeded. So the master-key line says ``Run `pithy setup` — it mints one into <path>.``, and with no local store `dev`'s migrations say `dev: not set up — run: pithy setup`, as does the `Secret tables:` block's `dev` line, the same command in `--json`'s `fix`. `pithy add secrets` composes a capability the clone already composes, and `pithy migrate` is the first of the commands setup replaces, after which the next refusal would name the second. Once `pithy setup`, `pithy dev` or `pithy feature create` has pinned the checkout's ports, the narrower commands come back.

**A fresh checkout exits 0 when its committed files are right, so CI needs no setup step to run doctor.** Every check of local dev state reads an absent local state as not set up and reports it: no local D1 store, no `.dev.vars`, no dev secrets, no `dev.json`. Only local state that exists and is wrong fails the exit. Every check of committed files runs the same way, set up or not, and the ones that gate, such as Worker vars, bindings, the project and Worker names and environment stanzas, gate the same way. So `pithy doctor --offline` on a CI runner, with no `pithy setup` before it, fails on a `wrangler.jsonc` stanza that drops a declared var, and passes on a clean checkout with `dev: not set up` on its `migrations` line.

**That line is for the master key by name, not for `bootstrap` secrets in general.** `pithy add secrets` mints exactly that one binding, so a `bootstrap` secret of your own — read straight from its binding, before any store is open — gets its own line and its own answer: `No dev value for CONNECT_ATTESTATION_KEY. Nothing mints it, and it is read straight from the binding before the store opens. Run pithy secrets edit, and write it into <path>.` Nothing generates that value, and it is not "fine to leave until you need it" either: whatever reads it fails when the Worker starts rather than at the first request that wants it.

**A secret your configuration cannot reach is left out of all of it.** `auth` declares five OAuth credentials whichever providers you enabled, and a Play Integrity service account whether or not any environment allows an Android app; `support` declares the R2 credentials for a bucket you may have declined. Those are not *not yet done* — nothing here will ever read them — so they are not on the `No dev value for …` line and they are not in `Secret bindings:` either. One run used to say `SUPPORT_BUCKET (r2) declined in pithy.config.ts` under `bindings` and ask for `support-r2-credentials` a few lines later; the two halves read the same declaration now. The reason is still in `--json`, as `devSecrets.inapplicable`, so nothing disappears without saying why — and [`pithy secrets ls --all`](./secrets.md) lists every declared secret with the reason on the line, which is where *what would I change to turn this on* is answered. The master key is never filtered, whatever anything declares: it is the one gap that stops the local store opening at all.

**And *cannot reach* is asked of every environment, not of the run.** Your config is code, so a provider may be enabled for production alone. Doctor composes each Worker once per environment the root `pithy.config.ts` declares, plus `dev`, and a secret needed in any one of them stays on the `No dev value for …` line — which is why there is no `--env` here. [`pithy secrets ls`](./secrets.md) states the rule once, with the shape that makes it matter.

**And only a composition has an opinion.** An environment whose `pithy.config.ts` *throws* produced none — no capabilities, no registry, nothing that could need a secret — so it is left out of the union rather than counted as *everything applies*. That is a fault in its own right and it gets its own block, below.

Reported, never fixed, and it never fails the exit. Every project that predates the generated file is in this state by definition, and an upgrade that turns a green `pithy doctor` red in CI over a file that still worked yesterday is a surprise rather than a diagnosis — and rewriting somebody's `.dev.vars` for them is worse than either. It does make the report verbose: a Worker that cannot start is worth the ink.

No command performs the move. Each line names the destination file and the shape to write into it; `pithy secrets edit` opens the dev secrets file for the two states that belong there. Doctor reports, and deletes nothing from anywhere.

The two name lines appear in the verbose report only, with the one exception above — a split credential pair prints its `Cloudflare:` line without making the rest of the report verbose. A clean pass on each is otherwise a precondition of the terse form, so their absence below is the report saying they passed.

An **`Environments:`** block appears when a Worker's `env.<name>` stanzas stop agreeing with the environment set the root `pithy.config.ts` declares. It leads with the declared set, then names each disagreement per Worker. Three faults, three remedies:

- **`undeclared`** — the Worker has a stanza for an environment the project does not declare. Nothing was provisioned under it; add it to `environments`, or remove the stanza.
- **`missing`** — the project declares an environment this Worker has no stanza for. That Worker cannot deploy there, and `pithy add <capability>` will bind every other environment and not this one.
- **`orphaned`** — the same undeclared stanza, but carrying resource **ids**. Resources exist under a name the project no longer claims. `<project>-<env>-<thing>` is recomputed and never stored, so changing a declaration does not rename a database: it orphans it, exactly as renaming `name` does. The report names the ids and stops; only you can say whether to restore the declaration or delete them in Cloudflare.

It **fails the exit**, on the same standard the two blocks below it meet: the contradiction is between this repo's own config and its own wiring, established from local files alone with no account consulted. A stanza whose bindings carry no ids is read as *not provisioned* rather than as broken — that is the shape every project scaffolded before the declaration existed is in.

An **`Environment inheritance:`** block appears when an `env.<name>` stanza silently goes without something its own top level declares. The block above asks whether the right stanzas exist; this asks what is inside one, and a project passes that one and fails this whenever a top-level key wrangler does not hand down was never repeated.

Most of a `wrangler.jsonc` flows down: declare `compatibility_date`, `observability` or `triggers` once at the top and every environment has it. A minority does not — `vars`, `version_metadata`, and every binding block among them. Those are taken from the stanza alone, so a key at the top level and absent from `env.staging` is **absent in staging**, whatever the top level says. There is no way to make one inherit: `env.<name>.vars` replaces the top-level block rather than merging it, and the same is true of every key on that list. **Repetition is the mechanism**, which is why the starter's own stanzas repeat what they repeat.

One line per Worker, environment and key, naming what that environment goes without: `api: version_metadata is at the top level and not in env.staging. Environments do not inherit it, so staging deploys without CF_VERSION_METADATA. Repeat it in env.staging.` The names come out of your own config rather than from a description of what the key is for, so the line says `CF_VERSION_METADATA` — the binding your code reads — instead of a paraphrase.

The kit's own first adopter shipped exactly that, on both deployed environments, and nothing said so for as long as nothing was deployed there. `verifyDeployedVersion` reads `CF_VERSION_METADATA` after a deploy and treats a Worker that answers without a version as inconclusive, so that check was permanently inconclusive on the only two environments where it matters.

**Which keys are not inherited is wrangler's answer, not the kit's opinion.** The kit states the list once, in `packages/cli/src/project/wranglerInheritance.ts`, and a test holds it to wrangler's own `notInheritable(…)` call sites and to its `EnvironmentNonInheritable` interface — so a wrangler release that adds a key, or moves one across the line, fails the build rather than quietly narrowing this check. That gate exists because the first hand-written version of this rule was wrong about half its names: `observability` and `triggers` read like per-environment settings and are both inherited.

**An empty collection at the top level is not a finding.** Wrangler warns on `"d1_databases": []` declared above and omitted below; doctor does not, because an empty array binds nothing and there is no cost to name. The moment one binding lands in it, every stanza that does not repeat it is reported.

It **reports and never fails the exit**, on the same rule `Dev secrets:` and `Secret bindings:` follow: every project scaffolded before this check landed is in this state for `version_metadata`, because the template it copied from was, and an upgrade that turns a green `pithy doctor` red in CI is a surprise rather than a diagnosis. It is in `--json` as `environmentInheritance`.

A **`Turnstile:`** block appears when a Worker's front end renders no Turnstile widget somewhere, or when a sitekey var nothing reads is still in a file.

**A sitekey is a build input.** The `pithy()` Vite plugin inlines the turnstile capability's client projection when the front end is built, and the projection reads `widgets.<mode>.sitekeys.<environment>` out of the Worker's `pithy.config.ts`. Where that is blank the bundle renders no widget — and `@pithy-sh/auth` still gates sign-in, so the gate fails closed and **nobody can sign in there**. Nothing else in the kit says so.

Three kinds of line, each with its own answer:

- **A blank sitekey**, per Worker that gates `login`: `board: no widget renders in staging and prod, so sign-in there is blocked. Run pithy turnstile provision --worker board, then redeploy.` Provisioning writes the sitekeys; the redeploy is what puts them in a bundle.
- **An environment no sitekey can reach**: `board: live has no sitekey. Turnstile covers dev, staging, prod and a feature build, so sign-in there is blocked.` A **declared** environment beyond those names. The kit has no remedy to offer, so the line names none. A feature build is not reported: `TurnstileSitekeys` carries an optional `feature` key, and a branch build left with none resolves Cloudflare's always-pass test sitekey, so it renders. A `feature: ""` an adopter wrote is reported, with its own remedy: `board: no widget renders in a feature build, so sign-in on a branch is blocked. Its sitekeys.feature is stated blank — remove that key and Cloudflare's test sitekey applies again, or state a real widget's. No pithy command writes it.` It is the one blank `pithy turnstile provision` does not fill, so the line does not name it.
- **A stranded `TURNSTILE_SITEKEY_*` var**, in any stanza of a Worker's `wrangler.jsonc`, in `<config>/<project>/dev.json`, or in the project root's `.dev.vars`: `/…/apps/board/wrangler.jsonc: TURNSTILE_SITEKEY_VISIBLE (staging), TURNSTILE_SITEKEY_VISIBLE (prod). Nothing reads them: the build reads the sitekey from pithy.config.ts. pithy turnstile provision --worker board writes it there and removes these.` `pithy turnstile provision` wrote these before the sitekey moved into config, and no Worker ever read one. **The command is named only where it clears the line.** It edits its target Worker's `wrangler.jsonc` and `dev.json`, and refuses a Worker that composes no turnstile. A var in such a Worker, left there when the widget modes came from one Worker and the vars went to another, and a var in the root `.dev.vars`, which is yours, read instead: `… No pithy command edits this file for them, so delete them by hand.` A Worker's generated `.dev.vars` is not read, because it is rebuilt from `dev.json`.

Files, and each Worker's composition for each environment; no account. **Each environment's widget is asked of the composition for that environment** — the one its build inlines, and the same one the migrations line reads — so a config that computes a sitekey, or composes turnstile at all, from `compositionEnvironment()` is answered as that environment's bundle would be. A Worker counts as composing turnstile, for which remedy a line names, when it does in any environment checked.

It **reports and never fails the exit**: every project provisioned before this check landed is in this state by construction. It is in `--json` as `turnstileSitekeys`.

A **`Support search:`** block appears when a deployed environment's `pithy_support_search` is provisioned with no triggers maintaining it, when `search.fts` is on and the index was never provisioned, or when the read that would have established it did not happen.

**The support full-text index is maintained by database triggers.** `pithy support provision` creates them beside the virtual table — they cannot be a migration, because composing one conditionally on `search.fts` is what Kysely reads as ledger corruption. No message write path calls an index function any more, so an adopter who upgrades `@pithy-sh/support` and deploys **without** re-running `pithy support provision` has a Worker that indexes nothing and a database whose triggers were never created. Nothing fails. Messages are stored, readable, and quietly absent from the search box.

One line per deployed environment, and only for an environment with something to say:

- **A table with no triggers**: `prod: pithy_support_search is provisioned and has no triggers, so nothing indexes a new message. Run pithy support provision --worker api.` The command creates the triggers and backfills the messages written while none existed.
- **No index at all**: `prod: search.fts is on and pithy_support_search is not provisioned, so search is a LIKE scan. Run pithy support provision --worker api.` `search.fts` is on by default, so this is every project that upgraded and has not re-provisioned. Search still works, through the `LIKE` fallback; the command builds the index and backfills it.
- **A partial trigger set**: `prod: pithy_support_search has only some of its triggers, so some writes are not indexed. Run pithy support provision --worker api.` Two of three is drift, not a pass — it leaves one statement kind unindexed while the others look fine.
- **An environment with no app database**: `prod: not provisioned — env.prod has no DB database_id, so there is no index to check.` Read from files, so it is true offline too.
- **A read that did not happen**: `prod: skipped — offline, so no index was read.`, or `prod: skipped — no Cloudflare credentials, so no index was read.`, or `prod: could not be read, so whether the index has its triggers is unknown.` **Said out loud on purpose.** A skip that printed nothing would be indistinguishable from a healthy project, which is the one thing this check exists to prevent.

One `sqlite_master` read per deployed environment whose composition turns `search.fts` on, against that environment's own app `DB`. A project that composes no support, or composes it with `search.fts` off, reaches no database and prints nothing.

Only a drift, a missing index or orphaned triggers **fails the exit**; a skipped read keeps the report verbose and leaves the exit alone, on the same rule the migration lines follow — an offline run has learned nothing, and a green `pithy doctor` turned red by being on a train is a surprise rather than a diagnosis. It is in `--json` as `supportSearchTriggers`.

A **`Secret tables:`** block appears whenever a Worker declares a secret table (`defineSecretTable` — see [`pithy secrets`](./secrets.md#per-owner-secrets-declared-tables)), in both forms of the report. Its first line names every declared table and its keys; then one line per environment, `dev` first:

- **Every row on the newest key**: `prod: every row on key v4.`, or `dev: no rows yet.` for an empty vault.
- **A checkout with no local store**: `dev: not set up — run: pithy setup.` Nothing is opened, because opening the local store would create it.
- **Rows a rotation did not reach**: `prod: 12 rows not on key v4 — the last at-rest rotation did not reach them.` The at-rest rotation re-encrypts row by row, so a pass that stopped partway across a large customer table leaves rows on the previous key. They still open, and nothing else says so.
- **A table declared and not migrated there**: `staging: … customer not migrated. Run pithy migrate --env staging.`
- **A read that did not happen**: `prod: not provisioned — env.prod has no SECRETS database_id, so there is nothing to read.`, `prod: skipped — offline, so no table was read.`, `prod: skipped — no Cloudflare credentials, so no table was read.`, `prod: could not be read, so whether every row is on the newest key is unknown.`, or `prod: pithy.config.ts did not compose for prod, so no table was read.`

The newest version is what the rows say — the CLI cannot read the master key — and the read is counts and key versions, never a value and never an owner: the same read `pithy secrets tables` prints. It **reports and never fails the exit.** A rotation can be mid-pass while doctor runs, and the remedy for a row behind is the next scheduled pass rather than a command anybody types; a row behind, or a read that did not happen, keeps the report verbose instead. It is in `--json` as `secretTables`.

A **`Secret rotations:`** block appears when a Worker composes `secrets` and an environment's ledger holds a failed rotation, or could not be read; a healthy ledger, and an environment not provisioned yet, say nothing. Whether a Worker composes `secrets` is answered by any environment that composes: a project whose `prod` config throws beside a `staging` with no `secrets` has nothing that rotates, and gets no block. Only a config that composes in no declared environment leaves that open, and then each environment reads `did not compose`. A secret that declares `rotateEveryDays` is rotated by its environment's secrets manager at 03:00 UTC with nobody watching (see [`pithy secrets`](./secrets.md#unattended-rotation)), and this is where a failure there surfaces. It reads each environment's rotation ledger for the newest closed attempt per declared secret:

- **Nothing failed**, beside an environment that did: `prod: no failed rotation.`
- **A failed rotation**: `prod: 1 secret's last rotation failed.`, then one line per secret with the day and what the code means — `CLOUDFLARE_API_TOKEN — 2026-10-18: the issuer rolled and the store did not take the value — the old credential is dead, act now.` A previous version held because a value sealed under it was not re-encrypted reads `rotated, and the previous version is kept until what is sealed under it is re-encrypted.`
- **A read that did not happen**: `prod: not provisioned — …`, `prod: skipped — offline, so no ledger was read.`, `prod: could not be read, so whether a rotation failed is unknown.`, or `prod: pithy.config.ts did not compose for prod, so no ledger was read.`

The read is the status read the control plane publishes: a name, an instant and a code, never the ledger's text. `dev` is never asked, because nothing rotates there on its own. It **reports and does not fail the exit**, but for the one case below: the remedy is in the code, and none of them is a command this report can name for every case. It is in `--json` as `secretRotations`.

**One rotation fails the exit: the field key's (#390).** The block also reads the newest closed field-key rotation, recorded under its own sentinel and listed as `PITHY_FIELD_KEYS`. When it closed `field-key-overdue` — a field-key version still live when the next rotation came due — or `field-key-ceiling` — a rotation refused at four live versions — the exit fails, under `failures[].check` `secretRotations`, with no `fix`: the remedy is a person's, to fix what the guard names in the manager's `secrets/field_key_retirement_blocked` audit event, or to retire the version with [`pithy secrets retire-version`](./secrets.md#retire-version--past-the-guard-by-a-person) at a terminal. Every other failed rotation, the field key's unconfirmed write included, reports and does not gate.

A **`Payments allowances:`** block appears in a verbose report whenever a Worker composes payments. It names each kit meter, whether it is enforced, and whether a quota of its name is declared, then every deployed environment's `unrestricted` subjects by name.

- **A meter**: `api: storageBytes meter enforced; a storageBytes quota is declared.`, or `api: mediaItems meter advisory; no mediaItems quota is declared.` A meter is advisory until `meters.<name>.enforce` turns it on, and a declared quota left advisory reads as a limit and binds nothing.
- **Nobody holds the whole product**: `prod: no subject is unrestricted.`
- **Who holds the whole product**: `prod: unrestricted — organization:acme. Every quota unlimited and every feature on, for every name declared now or later.` `unrestricted` is the largest grant the kit has and the only one whose reach grows by itself, so it is never left to a row nobody opens.
- **A read that did not happen**: `prod: skipped — offline, so no override was read.`, `prod: skipped — no Cloudflare credentials, so no override was read.`, `prod: not provisioned — env.prod has no DB database_id, so no override was read.`, `prod: could not be read, so who is unrestricted is unknown.`, or `prod: pithy.config.ts did not compose for prod, so no override was read.`

One `SELECT` on `pithy_payments_overrides` per deployed environment whose composition includes payments. A project that composes no payments reaches no database and prints nothing. An unrestricted subject keeps the report verbose; nothing here **fails the exit** — an Enterprise contract and your own account are legitimate grants. It is in `--json` as `paymentsAllowances`.

An **`Audit sinks:`** block appears whenever a Worker's `audit({ sinks })` declares one (#824) — in a verbose report, and in a terse one while a token is missing. It lists every sink, then whether each deployed environment holds each sink's token.

- **A sink**: `api: siem — splunk-hec to splunk.example.com:8088; every action; redacted; token splunk-hec-token.` Its profile, the host it posts to (never the path or query, which may carry a key), its action filter, whether it ships IP, user-agent and metadata values or their hashes, and the `@pithy-sh/secrets` name its token is read through.
- **A token that is set**: `prod: splunk-hec-token is set.`
- **A token that is not**: `prod: splunk-hec-token is not set, so its sinks retry every event until it is dead-lettered. Run pithy secrets create splunk-hec-token --env prod.`
- **A question that was not asked**: `prod: skipped — offline, so splunk-hec-token was not asked about.`, `prod: skipped — no Cloudflare credentials, so splunk-hec-token was not asked about.`, or `prod: could not ask whether splunk-hec-token is set.`

One question to each deployed environment's secrets manager per distinct token; `dev` is never asked. A project that ships nothing asks nothing and prints nothing. An unset token keeps the report verbose and **does not fail the exit**, on the same standard as any unbound secret. It is in `--json` as `auditSinks`.

A **`Retention:`** block appears whenever a Worker declares a `retention` block or composes the control plane. It shows in a verbose report. A terse report shows it too while a block is refused, a legal hold stands, or something could not be checked: an environment that did not compose, or a hold count that was skipped or failed. It gives each Worker's effective retention, resolved the way the Worker resolves it at assembly: every purge window and where it came from, the audit default and each rule (a `(floor)` rule is the kit holding a control-plane or lifecycle action at a year), and each class age. Then each deployed environment that has something to say about its legal holds.

- **A Worker's retention**: `api: user purge 30d (capability); audit kept forever; inactive past pii 3y.` A window from the Worker's own block reads `(policy)`. Under an audit default, the line reads `audit 90d by default, ` and then every rule, longest prefix first.
- **A block that will not deploy**: `api: the retention block is refused, so it will not deploy.` followed by the refusal, which names the rule and the floor it is under.
- **Holds standing**: `prod: api has 2 legal holds standing. No purge, prune or inactivity deletion touches a held subject.` An environment with none prints nothing.
- **A count that did not happen**: `prod: skipped — offline, so api's holds were not counted.`, `prod: skipped — no Cloudflare credentials, so api's holds were not counted.`, or `prod: could not count api's legal holds.`

One `SELECT` on `pithy_controlplane_holds` per deployed environment whose composition includes the control plane; `dev` is never asked, and an environment with no app database is passed over. Nothing here **fails the exit**: a refused block is refused again when the Worker assembles, and a hold is a decision someone made. It is in `--json` as `retention`.

An **`Environment configs:`** block appears when a declared environment's `pithy.config.ts` **throws while it is being composed**. The block above compares a stanza to a declaration and never evaluates either config; this one loads them. A config is code — `pithy init` scaffolds `originFor(compositionEnvironment(), DOMAINS)` into every one — so it can load under `dev` and refuse under `prod`, and a half-configured `prod` throwing *Billing is not configured for this environment* is the ordinary shape of it.

One line per environment, with the config's own action beneath it: `env.prod` · `pithy.config.ts throws when it is composed`, then `Set payments.billing in apps/api/pithy.config.ts, or drop prod from environments.`, then `Every command that composes prod fails the same way.` That last line is the size of the finding. `pithy deploy`, `pithy migrate`, `pithy provision` and `pithy dev` all evaluate that config, and every one of them fails exactly here.

It **fails the exit**, on the same standard the block above meets: the fault is established from the checkout's own files, no account is reached, nothing is inferred — and there is no day-one state to spare, because a freshly scaffolded project composes in every environment it declares. It is in `--json` as `environmentConfigs`.

**Doctor finds it because the secret checklist had to ask.** Deciding which secrets apply means composing each declared environment, which is the only thing in the CLI that takes all three compositions — so it is the first thing in a run that learns `prod` will not load. It used to feed that failure back into its own answer as *everything applies*, which quietly switched off the marking described above wherever one environment was half-configured. It contributes nothing now, and what it found is reported here instead.

A **`Secret bindings:`** block appears when a declared environment's `wrangler.jsonc` stanza does not bind a `cf-secrets-store` secret that Worker reads. It is the deployed half of the block above: `Dev secrets:` is about the machine-local file, this is about the stanza a Worker boots against in staging or prod. One line per Worker and environment — `board env.staging binds no CONNECTION_KEY_ENCRYPTION_KEY, SECRETS_ENCRYPTION_KEYS.` — because one command answers all of them. A line names the **binding**, which is the secret's registry key in SCREAMING_SNAKE_CASE: `email-link-signing-key` is bound, and read, as `EMAIL_LINK_SIGNING_KEY`. A stanza binding it under the key itself binds nothing the Worker reads, and is reported like any other gap.

`pithy add` deliberately cannot write a `secret` binding — the entry needs a `store_id` and a `secret_name` that do not exist until an account has been reached — and `pithy secrets provision` is the step that comes back and writes it. Nothing said so, and a Worker deployed without `SECRETS_ENCRYPTION_KEYS` answers its first request with `Missing required bindings: secret:SECRETS_ENCRYPTION_KEYS`. This line is what says it before the deploy.

**A Worker and environment splits into two lines when its secrets have two answers, and there are exactly two.** `pithy secrets provision` creates a store entry where it can compose the value: a secret the registry says is arbitrary, and the master key, which it mints itself before it binds anything. For everything else — an OAuth client secret, a payment rail's key, a `bootstrap` secret of your own — the value is one only you hold, so the line names the command that takes it from you: `` board env.prod binds no STRIPE_SECRET_KEY. Run pithy secrets create STRIPE_SECRET_KEY --env prod to supply its value. `pithy secrets provision` runs against every environment, production included. That is a person's decision, not a fix. It writes the stanza. ``

Both commands, because it is two acts: `create` writes the store entry and has no stanza to write, and `provision` binds on existence, so an entry written a moment earlier is bound exactly like one it minted itself. `pithy provision` prints the same sentence for the same finding, from the same code — the two reports contradicted each other on one project for a whole round of [#517](https://github.com/pithy-sh/pithy/issues/517), which is why there is one renderer now.

A **`global`** secret — one value across every environment — resolves to a **single** account-level `<project>-global-<secret>` entry, so it gets **one line for the whole Worker** rather than one per environment, and its command carries no `--env`, because narrowing a global secret is refused: `` board env.dev, env.staging, env.prod bind no GOOGLE_CLIENT_SECRET. Run pithy secrets create GOOGLE_CLIENT_SECRET to supply its value. `pithy secrets provision` runs against every environment, production included. That is a person's decision, not a fix. It writes every stanza. `` Every stanza short of it is named, since provisioning writes them all from the one entry; the remedy is stated once, since it is done once. Every line here names something that actually resolves the finding — established by running it against a recording Secrets Store and a recording database and re-reading the report, because four earlier rounds of this line were settled by reasoning and each of them was wrong.

It reads files only and never asks the Secrets Store: whether an *entry* exists is provisioning's question, and a declared secret whose entry has not been written is reported rather than bound, because wrangler refuses a config naming an absent entry. **`dev` never appears** — not by being filtered, but because the environments walked are the ones the root `pithy.config.ts` declares, and local dev materializes these secrets into each Worker's generated `.dev.vars` instead. A `d1`-backed secret is a row rather than a binding and never appears either, and neither does a keyspace, which has no single entry to name. It **never fails the exit**: every project that composed `secrets` and has not yet provisioned is in this state, and that is a step not yet taken rather than a contradiction.

An **`Origins:`** block appears when an environment's named origins and its served origins do not line up. The invariant is one sentence in both directions — **every origin a Worker answers on is one its config names, and every origin its config names has something configured to serve it**. Every auth `baseURL`, OAuth callback, magic-link URL and CSRF allowed-origin is derived from the first half, so when it is missing each of them invents its own — and the dangerous invention is production's origin, which is how a staging deploy emails real users magic links into production. Three faults:

- **`no-origin`** — nothing states an address for this environment: no `domains` declaration, no `routes` pattern, no `vars.BASE_URL`. Declare `domains.<env>` in the Worker's `pithy.config.ts`, or set `vars.BASE_URL` in its `env.<name>` stanza. `domains` covers `staging` and `prod` only, so an environment you declared yourself takes the second route. A Worker with `"workers_dev": false`, `"preview_urls": false` and no `routes` entry is reachable only over a service binding, so it has no origin by design and is not reported.
- **`unserved-origin`** — an origin *is* named and **nothing in the config serves it**: no `routes` pattern in that `env.<name>` stanza covers the host. The Worker answers at no address at all. A `domains` block written by hand is how this happens — only `pithy init`, `pithy worker add` and `pithy worker sync` write the route it implies — and `"workers_dev": false` beside it, this command's own remedy for the fault below, closes the last thing that was serving. Run `pithy worker sync` to write the route from the declaration; an origin named by `vars.BASE_URL` instead was generated from nothing, so its `routes` entry is yours to write. The mirror image is the same fault: a named `workers.dev` origin with `"workers_dev": false` is also served by nothing.
- **`workers-dev-open`** — an origin *is* named and served, and the Worker also answers on `<name>.<subdomain>.workers.dev`, which nothing decided about. Wrangler's `workers_dev` defaults to `true` and declaring `routes` does not change it; `preview_urls` then follows `workers_dev`, so every deployed version is reachable there too. On that second origin `BASE_URL` names the other host, the CSRF same-origin gate refuses the requests that establish who you are, and nothing bound to the hostname — a WAF rule, an Access policy, a rate limit — applies. Set `"workers_dev": false` in `env.<name>`, or `"workers_dev": true` to say you meant both.

One fault per Worker and environment, and `unserved-origin` comes first: a Worker reachable nowhere makes the question of a second origin moot, and `pithy worker sync` writes the route and the `workers_dev` decision together anyway.

`unserved-origin` and `workers-dev-open` both **fail the exit**. Each is a contradiction between this repo's own config and its own wiring, established from that config alone. `no-origin` is the state every project is in before it has a domain, which is legitimate and universal — failing it would turn `pithy doctor` red on day one for everyone. It is reported, it makes the report verbose, and `pithy deploy --env <name>` is what refuses it, at the moment it stops being hypothetical. `pithy init` and `pithy worker add` write the route and `"workers_dev": false` beside every domain they declare, so a project that answers the domain question never reaches any of the three.

**A `domains` declaration the kit will not take is not one of these faults — it is a refusal.** Every command that reads the declaration stops and names the field, because an address Cloudflare cannot route is a config error rather than a drift between two files. `docs/ACCEPTED-LIMITS.md` records which hostnames are refused and why.

A **`Workflows:`** block appears when an environment's `wrangler.jsonc` stanza does not bind what its Worker's `app` capability declares. The invariant is one sentence — **what the app declares is what the stanza binds** — and it is asked as one comparison of the whole table rather than as a list of the ways the two can differ, because the list is what goes stale. `reconcileAppWorkflows` derives the `workflows` entries and `triggers.crons` from the declaration and `pithy worker sync` is its only caller, so a job declared and never synced ships with neither. Two faults:

- **`unsynced-stanza`** — the declaration and the stanza are not the same table. A declared job the stanza does not bind, a binding the declaration no longer names, a cron either way, or a binding carrying another environment's Workflow name: one fault, because there is one remedy. Run `pithy worker sync`. An entry and a cron you wrote for a library capability's job your own Worker hosts — `@pithy-sh/auth`'s purge, `@pithy-sh/payments`' usage pass — are not the app's, and are left out of the comparison (`docs/CLI.md` §6.5).
- **`unwritable-declaration`** — the declaration cannot be reduced to a stanza at all, so no command could write one. A job with no `className` has no class for wrangler to instantiate; `reason` carries the refusal, which names the field. Fix `workflows` in the Worker's `pithy.config.ts` — `pithy worker sync` refuses it the same way.

Both **fail the exit**, and there is no day-one state to spare: a project that declares no Workflows has no drift to report. This is also the one fault in the report whose entire symptom is that **nothing happens** — an unsynced cron never fires, and no request fails, no log line appears and no probe goes red to say so. The line names both sides of the comparison, because the reader is being told about a table they believed already matched. A Worker whose `pithy.config.ts` will not import claims nothing, and a Worker with no `app` capability has no declaration to be held to. `pithy deploy --env <name>` refuses the same drift before anything is built.

An **`Attestation:`** block appears when a production environment's `auth` sets its attestation block to `test`. Test mode accepts a documented test assertion in place of a real app's, so a simulator or CI gets through; in production that would let any caller through. Production is `prod` and every name in the root config's `seed.productionEnvironments`. Each Worker is read from its composition for that environment: `api: prod sets auth's attestation to test, which accepts a test assertion in place of a real app. Set attestation.environments.prod.mode to enforce in apps/api/pithy.config.ts. A production Worker refuses the test assertion anyway, and pithy deploy refuses the environment.` It **fails the exit**, with `fix: null`: the remedy is an edit to `pithy.config.ts`. The Worker accepts the test assertion only where its `ENVIRONMENT` is `dev`, `staging` or `feature`, whatever its config says; this reports the configuration before it ships. `pithy deploy --env <name>` refuses the same configuration.

A **`Guest sign-in:`** block appears when a production environment's `auth` sets `methods.guest` and nothing gates it: no attestation block for that environment, and no Turnstile protecting `login` on that Worker. A script could then open accounts as fast as the rate limit allows. Production is `prod` and every name in the root config's `seed.productionEnvironments`, and each Worker is read from its composition for that environment. One line per Worker and environment: `Anyone can open accounts on api in prod. Add an attestation block for prod in apps/api/pithy.config.ts, or Turnstile for a web app.` A mobile-only app needs the attestation block, because Turnstile runs in a web page. It prints in both forms and **never fails the exit**, and `pithy deploy` does not refuse it. A composition that throws is skipped: `guestSignIn.state` in `--json` is `could-not-check` when nothing else was found, and no block is printed, because `Environment configs:` names the config that did not load.

A **`Capability extensions:`** block appears when a capability composed something an adopter passed into its config — a Better Auth plugin added through `auth({ plugins: [...] })` is the first of them. One line per extension, per Worker, naming the capability, the extension, and the tables it introduced.

It is the only block here that is **not a finding**. An extension is a deliberate act, so there is nothing to be wrong about, and it **never fails the exit**; `--terse` omits it for that reason. It prints because the alternative is silence: an extension has no `package.json` for `Project capabilities:` to read a name off, and it still adds routes to the Worker and tables to the database. A capability declares its own through `Capability.extensions`, so a new extension point anywhere is a line here rather than a new check.

A **`Settings:`** block answers the question every other check here leaves open: do the settings **work**, or are they merely present. Config drift, bindings, migrations, names, origins — all of them ask whether something is *there*. None of them looks at the value. So a project stays entirely green while `fromAddress` names a domain nobody onboarded, the link-signing key was never created, `BASE_URL` points at a host nothing serves, `EMAIL_THEME` does not parse, and the suppression database does not exist. Nothing arrives, and nothing says why.

**A capability declares its own check, on its `Capability` object.** Discovery keys on the composed instance and never on `pithy.manifest.json` — a manifest is a file a capability package can be shipped without, as `@pithy-sh/matchmaking` and `@pithy-sh/rating` were from the day they landed until #415, and a manifest-keyed rule skips such a package without a word. Doctor runs the check for every capability every Worker under `apps/` composes, with no capability named on the command line, and `--worker <name>` narrows it exactly as it narrows the health block. **A capability that declares nothing is skipped in silence, and that is not a fault** — the block does not appear at all when nothing in the project declares a check.

There are **two tiers**, because they cost different things:

- **local** — does the value parse, is it the right shape, is it right for this environment. Free, offline, always run. It validates through **the same Zod object the capability's host Worker validates at boot**, so a value doctor calls good is a value the host will accept, and a rule that changes changes in one file.
- **account** — is the sending domain a zone here, does the secret have a value, is the database there. One Cloudflare call, on the credentials this report already resolved. No second credential path.

**Both are faults.** A local finding fails the exit. An account finding fails it too — mail that will not send is not a warning — **but only when the account was actually reached**. When it cannot be, the tier is reported as skipped with the reason, exactly as the version checks report `version check skipped (offline)`, and it gates nothing: a check nobody ran established nothing.

```
Settings:
  api:
    email        BASE_URL — Links are built against http://localhost:8787, and no environment this project declares answers on it.
                 Set `email({ baseUrl })` to an origin this project serves: https://api.acme.dev.
    email        fromAddress — acme.dev is not a zone on this Cloudflare account, so it cannot be onboarded onto Email Service.
                 Add acme.dev to this Cloudflare account, then onboard it onto Email Service in the dashboard.
```

The block reports one state at a time. An account finding is only ever reported when the account answered, so a run that skipped the tier carries no account line among the findings — it carries the reason instead, indented under the Workers: `account checks skipped (offline) — nothing here was established about the account.`

Every finding is a **problem line and an action line**, naming the `pithy` command, the `pithy.config.ts` key, or the one-time account action that resolves it. A capability whose check threw is named with the tier that failed — `local checks couldn't be run` — and never counted as a pass. An account check that answered for some environments and not others reports both: what the environments that answered hold is listed among the findings and fails the exit like any other, and the tier is still named as unchecked, because the environment that did not answer established nothing. When the probe never got as far as a capability at all — the root config states no name, a Worker's `pithy.config.ts` will not import — the block says `the checks could not be run, so nothing here was established` and blames no account, because nothing here reached for one. A clean run collapses to one line, `Settings: every composed capability's settings work ✓`, and that line prints in the terse report too: this is the one block where silence would be read as an answer it has not established.

**It never writes anything.** Doctor reports; `pithy upgrade`, `pithy <capability> provision`, and the command each line names are what fix it. `secretBindings` and `devVars` are untouched by it and are not folded in — both answer project-wiring questions that exist with no capability composed, and both keep their current contracts.

`@pithy-sh/email` declares the first check: an onboarded sending domain for `fromAddress`, a link-signing key with its Secrets Store entry in each environment — and not still in that environment's D1 vault, where a project provisioned before #596 holds it (the move is in [`pithy secrets`](secrets.md#moving-a-secret-off-d1)) — a `BASE_URL` an environment actually answers on, an `EMAIL_THEME` that survives the round trip through its one JSON var, and the shared suppression database.

`@pithy-sh/support` declares a check for **inboxes that cannot answer**. A mailed reply is sent from the inbox address the thread arrived at, or from `reply.replyToAddress`, so each domain in `inboundAddresses` and `reply.replyToAddress` must be a sending domain on Email Service, or every reply from it fails at send. For each domain, while `reply.enabled` is on, doctor finds the active zone that covers it and reads that zone's sending domains: an enabled entry of that name, or a wildcard above it, passes. A domain no active zone on the account covers is a finding too. The action is the one-time onboarding in the Cloudflare dashboard. A credential that cannot read the sending domains leaves the check unchecked, never passed.

`@pithy-sh/media` and `@pithy-sh/storage` each declare a check for **records outside `visibility.allowed`**. Narrowing `allowed` in `pithy.config.ts` never rewrites a record: making a public file private breaks every link already published, so the kit does not do it behind anyone's back. Instead, for every deployed environment, doctor names each record whose visibility the policy no longer admits, by id, with the move that resolves it — `PATCH` the media record or the file to an allowed level, or widen `visibility.allowed`. Which records exist is a fact about a deployed database, so this is an account check: the local tier says nothing, `dev` is not read, and an environment that is not provisioned yet is unchecked rather than clean while the others are still asked.

Three checks name the **Cloudflare API tokens `runtime` superseded**, because a deployed application holds one and nothing revokes the old ones for you ([`TOKENS.md`](../TOKENS.md#upgrading-to-one-token)). Each asks only in an environment whose Secrets Store already holds a runtime token: before that, the old token is the one that works. `@pithy-sh/secrets` names the manager's own token still in the account, `<project>-global-secrets-manager` or `<project>-<env>-secrets`, with the redeploy and the revoke. `@pithy-sh/media` names a `media-storage-credentials` still holding the Images and Stream token supplied to `pithy media provision`, and says to revoke it only if you made it for media. `@pithy-sh/media` and `@pithy-sh/storage` name an R2 bundle, `media-r2-credentials` or `storage-r2-credentials`, still holding a token beside the key pair, and say to keep that token. A bundle is sealed under a key that never leaves the environment's manager, so the manager is asked whether it carries the field — a bit, never the value. Each fix is the provision that rewrites the bundle, once your app Workers run this kit.

A **`Local delivery:`** block answers the one question none of the above asks: does a message sent from *this machine* leave it. `Settings:` says whether the values work; every other block says whether something is there. Neither says whether a magic link triggered from localhost is delivered through Cloudflare Email Service or written to a file on disk — and that is what a developer is really waiting on when they sit watching an inbox. It depends on a Cloudflare login and on the delivery mode the config selected, both readable here for nothing.

```
Local delivery:
  Email: no Cloudflare credentials, so real delivery is not possible here — using the simulator.
    set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN for real delivery
```

The verdict is **the same one `pithy dev` reaches** — literally the same preflight, worded once — so the two commands cannot disagree about one project. Which capability answers is the host registry's business: `email` holds the kit's only binding that sends a message, and a tenth capability that puts something on the wire is reported here with no change. **It is not a fault and never fails the exit** — `email({ devDelivery: "simulator" })` selects the simulator deliberately, and an offline machine has no other option — but it prints in the terse report too, because silence would be read as "of course it sends". The block is absent when nothing composed sends anything. A Worker that owns its database has an email host of its own, and that host is judged by that Worker's `from` address and `devDelivery`; when its verdict differs from the shared host's, each line is named for its host (`email:`, `two---email:`).

A **`Shared runtimes:`** block appears when this project resolves more than one copy of `zod`, `kysely` or `hono`. Every kit package declares those three as `peerDependencies`, so an installer puts one at the top where your own `import { z } from "zod"` finds the same copy the kit uses. A peer is a request rather than a guarantee, though: a range conflict, a `--legacy-peer-deps`, a pinned resolution or a workspace hoisting differently all reintroduce a second copy.

```
Shared runtimes:
  More than one copy of kysely (2). Two copies are two types, and the compiler will not say so.
    kysely: /Users/jo/code/acme/node_modules/kysely
    kysely: /Users/jo/code/acme/node_modules/@pithy-sh/auth/node_modules/kysely
  Declare each one in your own package.json, at one range, and reinstall.
```

It is here because the natural symptom is unreadable. Two copies of a class carrying private members are two different types, and TypeScript reports `Type 'Kysely<any>' is not assignable to type 'Kysely<any>'` with both paths identical unless you compare them character by character — naming neither the package nor the duplication. The check **resolves** rather than reading a directory, so it answers the question that matters: whether the kit and your own code agree on which copy, not how many exist somewhere on disk. It asks from the project root and every workspace member, and from each capability package installed in any of them, because `pithy add` installs a capability in its Worker's own member. **It does not fail the exit** — a second copy is nearly always a fault, and "nearly" is doing real work, since a project may have pinned one deliberately — and the block is absent when there is nothing to say.

A **`Self binding:`** block appears when a project whose root `pithy.config.ts` declares `administersItself: true` has an environment stanza that binds no `SELF`. **A Worker cannot fetch its own hostname**: the subrequest loops back through the edge into the Worker it came from and hangs until Cloudflare answers 522, on a route that answers in a second and a half from outside. So a deployment that points a management client at itself dispatches through the runtime instead — `env.SELF.fetch(request)` — and `pithy provision` writes the binding into every stanza it generates, named for that environment's own script. One line per Worker and environment, then the command that writes them. It **fails the exit**: the contradiction is between the project's own two files, and the symptom otherwise is a timeout in production that every dashboard between here and the browser attributes to Cloudflare. A project that declares nothing gets no block and no line — nothing is inferred from what a project composes, because composing the control plane is what makes a Worker administrable by anybody. **A binding is its target, not its name**: an entry called `SELF` naming a script the stanza does not deploy as is reported the same way and says both names, because that is the fault a `pithy worker rename` or a hand-edited `env.<name>.name` leaves behind, and it provisions clean while refusing at runtime. An environment with no stanza at all is `Environments:`' finding, not this one; a feature environment is nobody's, since its stanza is generated on every run. **`dev` is not reported**: the top-level stanza carries no binding on purpose, because a Worker reaching its own address locally is an ordinary request that returns — the loop that ends in a 522 needs the edge.

A **`Resource names:`** block appears when a stanza names a resource other than the one `pithy provision` would compose for that Worker. It reads each declared environment's D1 `database_name`, R2 `bucket_name` and queue producer `queue`, and holds each to the name provision composes from the binding's `pithy.manifest.json`: `<project>-<env>-<thing>` for a binding the Worker shares, `<project>-<env>-<worker>---<thing>` for one it lists in `ownBindings` ([`NAMING.md`](../NAMING.md#shared-by-default-owned-when-a-worker-says-so)), and `<project>-global-<thing>` in every environment for one its manifest declares `scope: "global"`, such as email's `EMAIL_SUPPRESSIONS` or support's `SUPPORT_BUCKET`. `<thing>` is the binding's `resource` when its manifest declares one. One line per binding under its Worker, naming both names and the ways out: add the binding to `ownBindings` in that Worker's `pithy.worker.jsonc`, when it does not own it already and it is not global, or run `pithy provision --env <env> --yes --repoint` for provision's name, which for a production environment is a person's decision rather than a command. A global binding is one resource for the whole project, so its line offers only the repoint: `pithy provision` and `pithy worker sync` both refuse a global binding in `ownBindings`. The run rewrites the name either way, so this is where a hand-chosen name is seen first. An `ownBindings` entry naming no D1, KV, R2 or queue binding the Worker composes gets a line too: it owns nothing. **It reports and never fails the exit**, and writes nothing: a name chosen by hand may be the one you meant, until you say which. The top-level stanza is local dev's and is not read; `pithy worker sync` keeps its names. It is in `--json` as `declaredNames`.

A **`Service bindings:`** block appears when an app's `pithy.config.ts` declares a service binding that cannot land. Three faults, each one line under the Worker holding the binding. **A loop**, printed with its whole path — `app-b -> app-a closes a loop: app-a -> app-b -> app-a.` — for a config edited by hand that `pithy worker bind` would have refused. It is the same loop the refusal names, not the same words: bind names the edge it was asked for and the path from its target (`would close`), while doctor starts the path at the alphabetically first Worker and names the edge back into it; a self binding is `Self binding:`'s and never a loop here. **A target that is no Worker**, a `service` naming neither an `apps/` Worker nor a kit Worker, which `pithy provision` would refuse; `pithy worker unbind --from <worker> --binding <NAME>` is its fix. **A kit Worker that is not deployed**, so the binding names a script nobody ships. Either nothing composes the capability, a binding to `email` left behind when the last Worker composing email removed it, or something does and its config needs no Worker, a binding to `leaderboard` when no board sets a limit or materializes its rank. The line says which, and offers both ways out: add the capability back or set what needs the host, or unbind it. Each deployed environment is judged by its own composition, by what it declares and what it needs, because that is what its deploy ships. One that holds in some environments names them: `in staging, so it is not deployed there`. Two environments without it for different reasons are two lines. For a host the config decides, the one judged is the one the binding reaches: a Worker that owns `DB` calls a rank worker of its own, and every other Worker the shared one, so another Worker's own does not answer. An environment whose config will not load, such as one that reads a variable your laptop does not set, is no fault. `dev` is not judged. Each **fails the exit**: the project's own files establish it, and the consequence is a deploy that refuses or a call that cannot land. A project whose bindings all land gets no block.

A **`Kit host bindings:`** block appears when a Worker's Workflow or service binding into a capability host reaches the host that reads another database. A Worker that lists a binding in `ownBindings` that the host binds, such as `DB` for email and audit, gets a host of its own, `<project>-<env>-<worker>---<capability>`, that reads its database. A stanza that still binds the shared host is what a project deployed before that looks like: the Worker's email jobs never send and its audit chain is never checkpointed. Each line names the binding, the host it reaches and the host it belongs on, and each environment gets one remedy: `pithy provision --env <env>` points the binding at the right host, then `pithy deploy --env <env>` ships it. It **fails the exit**. A binding into a script that is no kit host of the capability is left alone. A Worker whose `ownBindings` split storage's or audit's paired bindings is not checked, because `pithy provision` refuses it and names the binding to add.

A **`Rate limiters:`** block appears when a Worker's tracked `wrangler.jsonc` declares a rate-limit `namespace_id` from 1000000000 through 1999999999, at the top level or in any stanza (#643). Every feature of every project in the account binds its limiters in that range, so a declared id there shares counters with a branch. One line per id and where it is declared, then the remedy: a `namespace_id` below 1000000000. The id is read as the integer it spells, so `"01031275746"` is named as `1031275746`. It **fails the exit**: `pithy provision` and `pithy deploy` refuse the same stanza, whether or not the project has features. The kit writes limiters from 10000 through 999999999, so no scaffolded project meets it.

A **`Scheduled lakehouse runs:`** block appears when a Worker composes a lakehouse with `schedules: true` and its `wrangler.jsonc` does not alias `hysnappy`. A scheduled run writes its derived table through icebird, which compiles WebAssembly when it loads, and workerd refuses that, so the run fails in a Workflow nobody watches. One line per Worker, naming `pithy worker sync --worker <dir>`, which writes the alias. It **fails the exit**, and its `failures` entry carries that command as its `fix`.

A **`Biome:`** block appears when the project's `biome.jsonc` or `biome.json` excludes `.worktrees`, `dist` or `.wrangler` in `files.includes` with a pattern that starts with `*`, such as `"!**/.worktrees"` or `"!**/dist"`. Biome matches such a pattern against the directories above the project too, so it excludes every file of a checkout under a directory of that name: every `pithy feature create` worktree lives at `.worktrees/<issue>-<slug>`, and a project kept, or checked out by CI, under a `dist` or `.wrangler` meets the same fault. `biome check .` there then checks no file and exits 1 with `No files were processed in the specified paths`, which reads as a mistyped path or a broken config rather than as an exclusion, and names no pattern. One line per pattern, naming the file and the lines to write instead — `"!.worktrees"`, which skips the worktrees from the main checkout and lets each worktree check its own files, and `"!dist"` with `"!apps/**/dist"` and one `"!<dir>/**/dist"` for every other top-level directory that holds a workspace member, such as `"!packages/**/dist"` (`.wrangler` likewise), which skip the build output at the root, in every Worker and in every other member the project's `workspaces` name. It **fails the exit**: in the main checkout the same config checks every file and passes, so the fault stays hidden there until a worktree's or a CI checkout's lint fails with an error that does not point at it. A project `pithy init` scaffolds today anchors its `.worktrees`, `dist` and `.wrangler` exclusions and never meets it.

An **`AI clients:`** block appears when an AI coding client installed on this machine could be reading the Pithy documentation and is not (#652). `pithy docs connect` writes an MCP entry for `https://pithy.sh/mcp` into whichever of the ten clients it knows about are installed here; this block is what says one of them never got it. One line per such client, naming the tool, every file it read for it, and the command that connects it — `Cursor, nothing in /home/you/app/.cursor/mcp.json or /home/you/.cursor/mcp.json — pithy docs connect --client cursor` — then the remedy beneath them: ``Each line is one command. `pithy docs status` shows where each one would land.`` A client is named only when it is **detected here** and **no configuration of it carries an entry**, so a machine that runs none of the ten says nothing, and neither does one where every client already reads the docs. The files are resolved by the code `pithy docs connect` writes through, so `CLAUDE_CONFIG_DIR` and `CODEX_HOME` move them here too: with `CLAUDE_CONFIG_DIR` pointing at another profile, an entry only in `~/.claude.json` does not count, and the line names `$CLAUDE_CONFIG_DIR/.claude.json` among the files it read.

Files, and only files that are already there: nothing is created, nothing is written, and a config that will not open is simply not counted as connected. A diagnostic that repaired things would be the last thing an operator with a broken environment needs.

It **reports and never fails the exit**, on the same rule the `Alias:` line follows: whether an editor is wired to a documentation server is the operator's own business, and a health check that went red over a declined offer would be telling somebody their machine is misconfigured for saying no. It is not a term in the terse predicate either, so it never drags the rest of the report verbose — it is short, it is actionable, and it prints in both forms. `pithy docs status` (`docs/commands/docs.md`) is the whole picture, per client and per scope; this block is the part of it worth interrupting a health check for. It is in `--json` as `docsMcp`.

A **`Workers tests:`** block appears when the project's `vitest.workers.config.ts` lacks a test binding a composed capability declares. Every capability's manifest declares how a Workers test config provides each binding its composition checks on the first request, and `pithy add` writes them, so a project that added a capability before that, or removed a line by hand, is the one this names. A binding the manifest marks optional counts only where the Worker's config makes the capability require it, as `controlplane({ replayBackend: "kv" })` requires `CONTROL_PLANE`; a config changed after the add is the other case this names. It also names a rate limiter the config states without a `namespace_id`, which Miniflare refuses and the project's typecheck fails on. One line per capability, naming the Workers that compose it, the bindings missing and the limiters incomplete — `secrets (api): SECRETS, SECRETS_ENCRYPTION_KEYS missing from vitest.workers.config.ts.`, `auth (app-a, app-b): AUTH_RATE_LIMITER in vitest.workers.config.ts has no namespace_id.` — then the remedy: run `pithy add <capability>` again, which writes the missing ones and fills the id in, or edit them by hand. A binding no test config can provide on its own, such as a Durable Object or a Workflow, is never named. A project with no `vitest.workers.config.ts` says nothing. It reads files only, prints in both forms and never fails the exit, because a project may test its Workers some other way. It is in `--json` as `testBindings`, each entry carrying `bindings` (missing), `incomplete` (limiters with no `namespace_id`) and the `fix`.

A **`Root imports:`** block appears when the project root cannot resolve a package its `vitest.workers.config.ts` imports. The config loads from the root, and under a package manager that does not hoist, such as Bun's isolated linker or pnpm, the root resolves only what the root's own `package.json` declares, so a package only a Worker declares fails the Workers tests with `ERR_MODULE_NOT_FOUND` after a clean install. `pithy add` declares the package a test binding imports as a root `devDependency`; this names a project where that is missing. Resolution stops at the project root, so a feature worktree cannot pass on the main checkout's `node_modules`. One line per package — `vitest.workers.config.ts imports @pithy-sh/secrets, which the project root does not resolve. Add "@pithy-sh/secrets": "^0.6.8" to devDependencies in the root package.json.` — with the range a workspace member declares, then the remedy: run your package manager's install at the project root. A package the root declares and has not installed says so instead. It reads files only, prints in both forms, never fails the exit, and has no `--fix`. It is in `--json` as `rootImports`.

An **`Expo apps:`** block appears when an Expo app resolves a React or React DOM that is not the version its React Native renderer was built from. React Native ships a prebuilt renderer and starts on that React alone, so a range that resolves past it gives an app that does not launch and an `expo-doctor` that fails. The check reads the version React Native's `Libraries/Renderer/implementations/ReactFabric-prod.js` names and the React and React DOM the app resolves, never what its `package.json` asks for. One line per app — `` apps/app runs React 19.3.1 and React DOM 19.3.1 on React Native's 19.2.3 renderer, which takes React 19.2.3 exactly, so the app will not launch. In apps/app, run `bunx expo install react@19.2.3 react-dom@19.2.3 @types/react@~19.2.4`. `` — then the remedy: pin both to the renderer exactly. An app with no React Native or no React installed has nothing to compare. A native-only app with no React DOM compares React alone, and its command leaves `react-dom` out. A React Native whose renderer is missing, will not open, or names no version gives `could-not-check`, never `ok`. It reads files only, prints in both forms, never fails the exit, and has no `--fix`. It is in `--json` as `expoReact`.

A **`Local lakehouse:`** block appears when a Worker composes a lakehouse and `@duckdb/node-api` or `kysely-duckdb` is not installed. `pithy dev` runs each lakehouse on DuckDB in its supervisor and refuses to start without both. One line — `` @duckdb/node-api and kysely-duckdb are not installed. Run `bun add --dev @duckdb/node-api@^1.5.6-r.2 kysely-duckdb@^0.4.0`. `` — at the ranges the installed `@pithy-sh/basin` declares, in the project's package manager, then the remedy. `pithy add lakehouse` writes both as root `devDependencies`, so this names a project that dropped them or composed lakehouse by hand. A project whose Workers compose no lakehouse needs neither and hears nothing. It reads files and each Worker's config, prints in both forms, never fails the exit, and has no `--fix`. It is in `--json` as `localLakehouse`.

A **`Lakehouse snapshots:`** block appears when a composed lakehouse table keeps every snapshot, declared with `maintenance: { snapshotExpiration: false }`. `pithy lakehouse sync` gives every other table snapshot expiration, seven days with one kept by default, so a row a delete removes leaves R2 after the table's age, once Basin's maintenance runs; a table that keeps its snapshots keeps a deleted row's bytes in R2 under the older ones. One line per table — `analytics.audits keeps every snapshot, so a row deleted from it stays in R2.` — then the remedy, to drop the opt-out and sync. A table that keeps its snapshots is a choice its definition states, so the block reads each Worker's config, prints in both forms, never fails the exit, and has no `--fix`. It is in `--json` as `keptSnapshots`.

A **`Capabilities declared twice:`** block appears when the project root declares a capability in its `dependencies` and a Worker declares it too. A Worker declares the capabilities it composes in its own `package.json`, which is where `pithy add` installs them, and two Workers composing one capability each declare it; the root has no Worker, so its runtime declaration is a second one that drifts from the first. A root `devDependency`, which is how the root resolves a package its `vitest.workers.config.ts` imports, is never counted. One line per capability — `@pithy-sh/secrets is a runtime dependency of the project root and of api.` — then the remedy: take each out of the root `package.json`'s `dependencies`. It reads files only, prints in both forms, never fails the exit, and has no `--fix`. It is in `--json` as `duplicateCapabilities`.

A **`Worker vars:`** block appears when a stanza of a Worker's `wrangler.jsonc` drops a var. `env.<name>.vars` replaces the top-level block rather than merging with it, so a var the top level sets and an environment leaves out deploys without it. The check names each one, written by hand or declared with `defineVars`, with the line to add — `api: env.prod.vars has no FEED, which the top level sets. Add "FEED": "x".` — and a declared var the top level lacks, and a declared var whose value its schema refuses. A declared var a stanza holds at the top level's value, where the declaration gives that environment its own, is named too, because a new `env.<name>` stanza starts with the top level's `vars`: `api: env.prod.vars sets READY_AFTER_MINUTES to 15, the top level's value, where the Worker declares its own for prod. Set "READY_AFTER_MINUTES": 30, or run pithy worker sync --worker api.` A var the CLI writes with each environment's own value is never suggested at the top level's: a missing `ENVIRONMENT` is suggested at the stanza's own name, and `BASE_URL` and `VECTOR_PROVISIONED` are left out, because the top level holds dev's address and dev's provisioning record and the stanza gets its own from `pithy worker sync` or `pithy vector provision`. A stanza with no `vars` block at all is the inheritance block's finding. It reads files and each Worker's `pithy.config.ts`, prints in both forms, and has no `--fix`. A finding about a declared var fails the exit, because the Worker's own config says what the stanza must hold and the deploy silently runs another value: a declared var a stanza lacks or holds at the top level's value has `pithy worker sync --worker <dir>` as its `fix`, since sync writes every such var, and a value its schema refuses has `fix` `null` and names the edit in `detail`, since sync keeps a value you wrote and only reports it. A var the top level sets by hand, which no declaration covers, reports only and never fails the exit: nothing says what its value should be in that environment. It is in `--json` as `varStanzas`.

A **`Worker names:`** block appears when a Worker's three names stop agreeing — its `apps/<dir>`, the deployed script name in its `wrangler.jsonc`, and its `vars.WORKER`. It is the hand-rename check: `git mv apps/api apps/board` and one forgotten edit leaves a Worker deploying under one name and stamping its audit events with another, and nothing else in the toolchain notices. Shown per Worker, one line per stamp that disagrees, and it **fails the exit** — the contradiction is between this repo's own directory and its own config, so it is established from local files alone and no account is consulted. Held to the same evidence bar as `Project name:`: a script name that was never composed from `<project>-<worker>` was brought in from somewhere, not renamed, and passes. `pithy worker rename` (`docs/commands/worker.md`) is what moves all three at once.

The same block carries two findings about the name a Worker deploys under **in each environment** (`env.<name>.name`).

**A stanza naming a capability's own host Worker is a fault, and it fails the exit.** A Worker deploys as `<project>-<env>-<worker>`, and a capability's host Worker deploys as `<project>-<env>-<capability>` — so `apps/email` in a project called `acme` would deploy `acme-staging-email`, byte-identical to what `pithy email provision` created. Cloudflare's script namespace is account-flat: `wrangler deploy --env staging` replaces it, the capability's Workflows stop running, and nothing anywhere says so. The reserved set is read from the host registry at run time — it is every capability that ships a host Worker, not a list written down here — and `pithy init --worker`, `pithy worker add` and `pithy worker rename` all refuse such a name outright. This line is for a project that already has one. **Leaderboard's is a fault only where it would collide.** Its rank worker ships only when the config needs it, so an `apps/leaderboard` is reported in each environment whose composition does, and in no other. **It needs no top-level `name` to run.** A `wrangler.jsonc` where every stanza names itself and the top level names nothing is legal, it is the shape this repo's own dashboard prod stanza takes, and the check used to skip such a config whole — so the one finding that stops an adopter silently replacing a capability's Worker never ran on it. Only the suffix note below ever needed that name.

**A Worker still on wrangler's suffix is reported and nothing more.** With no `env.<name>.name` wrangler appends the environment to the top-level name — `acme-api-staging` rather than `acme-staging-api` — which is what every project scaffolded before this convention carries. The line names where the Worker lands today and where the convention would put it, and says that moving is optional. It is: a Worker's name is the adopter's, and a rename means a new script, a route moved onto it, and a window where the old name is still answering. It **never fails the exit** and it never drags the rest of the report verbose.

**And it is only written where the convention names something you are allowed to create.** For an `apps/email` the convention composes `acme-staging-email` — the email capability's own host Worker, and the exact name the paragraph above fails the exit over. So the note recommended, as a friendly optional suggestion, the collision the other half exists to find, and an adopter who took the advice created it. A Worker there is no legal convention name for gets no note at all: its suffixed name collides with nothing, so there is nothing to say.

A Worker that composes a **scope-gated** capability — `leaderboard`, `rating` or `ledger` — gets a **`scopes`** line too. Those routes are for your own trusted backend, and each one checks an `AuthContext` scope that only `auth()`'s `resolveScopes` can fill. With no resolver, every one of them refuses every caller, and the runtime cannot tell that from a caller who simply is not trusted. So doctor names each gate. For a Worker composing `leaderboard` and `ledger`, that is eight:

```
    scopes       gated routes, no scope resolver. Each refuses every caller.
                 leaderboard: PUT /leaderboard/:board/entries/:userId/hidden needs leaderboard:admin
                 leaderboard: DELETE /leaderboard/:board/entries/:userId needs leaderboard:admin
                 leaderboard: PUT /leaderboard/:board/:instance/entries/:userId/hidden needs leaderboard:admin
                 leaderboard: DELETE /leaderboard/:board/:instance/entries/:userId needs leaderboard:admin
                 leaderboard: POST /leaderboard/:board needs leaderboard:submit
                 leaderboard: POST /leaderboard/:board/:instance needs leaderboard:submit
                 ledger: POST /ledger/:currency/credit needs ledger:admin
                 ledger: POST /ledger/:currency/debit needs ledger:admin
                 Give auth() a resolveScopes in pithy.config.ts. Reported, not failed.
```

**It reports and does not fail the exit.** A project can compose `ledger` for its players' balances and never move one from a backend, and a red over a route nobody calls is a red nobody can clear. It is never collapsed into `healthy ✓` either, because this line is the only place the state is said. Once auth has a resolver the line reads `8 gated routes, resolved by auth's resolveScopes ✓`. A Worker that composes no gate prints no line. In `--json` it rides under `project.health.workers[].scopes`, and every gate carries `fix: null`: which caller to trust is your decision. `@pithy-sh/auth`'s `docs/server-authoritative.md` ranks the three ways to make it.

A Worker that composes a capability processing **under consent** — `email`, which tracks opens and clicks and sends marketing mail — gets a **`consent`** line. With `@pithy-sh/consent` composed, email asks before either, and the line reads `2 purposes, recorded by consent ✓`. Without it, email behaves as it always has, and doctor says so:

```
    consent      processing under consent, with no consent record.
                 email: email.marketing runs with no consent record behind it
                 email: email.tracking runs with no consent record behind it
                 Add consent to record and honor it. Reported, not failed.
```

**It reports and does not fail the exit.** Whether a law requires consent for that processing is your call, and the kit records and gates without deciding which law applies. A Worker that processes nothing under consent prints no line. In `--json` it rides under `project.health.workers[].consent`, and each purpose's `fix` is the `pithy add consent` that records it.

A Worker that composes the **`mcp`** capability gets an **`agents`** line (#724, `docs/AGENT-ACCESS.md` §4). Composing it means choosing a floor — a power, an entitlement, or `"signed-in"` — and an endpoint that lets any signed-in user drive an agent against the application is a decision worth seeing on every run:

```
    agents       MCP endpoint open to every signed-in user.
                 Set mcp({ floor }) to a power or an entitlement to narrow it. Reported, not failed.
```

Behind a power or an entitlement it reads `MCP endpoint open only to callers whose role holds agents:use ✓`. **It reports and never fails the exit**: an open endpoint is a choice, not a fault. A Worker with no endpoint prints no line. In `--json` it rides under `project.health.workers[].agents` as `{ composed, open, floor }`.

## Carrying the data across

**The `shared:` section names this page rather than printing a pair of `wrangler` commands, because the obvious pair does not work and one half of it is destructive.** It used to print `wrangler d1 export each old database, then wrangler d1 execute it against <expected>`. Run exactly as printed, that reports success and copies nothing:

- **`wrangler d1` defaults to local.** With no `--remote` the export reads `.wrangler/state`, prints `Resource location: local` and `Done!`, and exits 0. The next line on screen is the repoint, so the operator runs it believing production was copied, and production is live on an empty database.
- **A whole-database export cannot be imported into a provisioned destination.** The dump carries `pithy_migrations`, `pithy_migrations_lock`, `pithy_migrations_owner`, a `DELETE FROM sqlite_sequence`, and an explicit `id` on every row. The destination already holds all of that, because `pithy email provision` created and migrated it. The execute aborts transactionally on the first `UNIQUE constraint failed` — against a migrated but empty destination it is `pithy_migrations.name` — and the whole file rolls back, so the count afterwards is 0.
- **A table-scoped export still collides on `id`.** Every environment's database allocated `id` from 1, so `--table pithy_email_suppressions --no-schema` imports the first environment and then fails on the second.

So the copy is a narrow, table-scoped export plus a text edit, and a text edit is not a command. What follows is the sequence that works.

**One.** Export one table from the **remote** database. Not the whole database, and never the local one.

**Two.** Edit `staging.sql`. Two changes to every statement in it: name the columns and drop `id`, from the column list and from the values; and append the `ON CONFLICT` clause that decides which row survives when two environments suppressed one address. The clause is the same text on every statement. An illustration rather than literal bytes — check what your own export wrote:

```
before: INSERT INTO pithy_email_suppressions VALUES(1,'a@example.com','hard_bounce',...);
after:  INSERT INTO pithy_email_suppressions
          (email,reason,job_id,environment,detail,created_at,expires_at)
          VALUES('a@example.com','hard_bounce',...)
        ON CONFLICT(email) DO UPDATE SET
          reason=excluded.reason, job_id=excluded.job_id, environment=excluded.environment,
          detail=excluded.detail, created_at=excluded.created_at, expires_at=excluded.expires_at
        WHERE excluded.expires_at IS NULL AND pithy_email_suppressions.expires_at IS NOT NULL
           OR (excluded.expires_at IS NULL)=(pithy_email_suppressions.expires_at IS NULL)
              AND (excluded.expires_at>pithy_email_suppressions.expires_at
                   OR excluded.expires_at IS pithy_email_suppressions.expires_at
                      AND excluded.created_at<pithy_email_suppressions.created_at);
```

**Three.** Apply it to the **remote** project-global database. **Four.** Repeat one through three for each environment, then count what arrived.

```
cd apps/<worker>

wrangler d1 export acme-staging-email-suppressions --remote \
  --table pithy_email_suppressions --no-schema --output staging.sql

wrangler d1 execute acme-global-email-suppressions --remote --file staging.sql

wrangler d1 execute acme-global-email-suppressions --remote \
  --command "select count(*) from pithy_email_suppressions"
```

**Run them from the Worker's own directory.** A Pithy project has no `wrangler.jsonc` at its root — every Worker owns one, under `apps/<name>/` — and `wrangler` reads the config beside it. Run from the project root, where `pithy doctor` printed the link, every command here exits 1 before it reaches Cloudflare. `-c apps/<name>/wrangler.jsonc` on each is the same thing said longer.

`--remote` on every command, every time. `--table` and `--no-schema` keep the migration ledger and the `CREATE TABLE` out of the dump, so the destination's own schema and applied-migration rows survive. Dropping `id` lets SQLite allocate a fresh one per row, which is what makes a second environment's rows land beside the first's instead of colliding with them. The `ON CONFLICT` clause is what makes the whole thing re-runnable, and what handles the one genuine conflict left — the unique `email`.

**Which row wins, when two environments suppressed one address.** `email` is `not null unique`, so those two rows merge into one, and they may disagree about `reason` and about `expires_at`. "Do not email this person again" is not a field to lose a coin toss over, so the clause above decides it, in this order:

1. **A permanent suppression beats a temporary one.** A null `expires_at` replaces any non-null one and is never replaced by one.
2. **Between two temporary ones, the later expiry wins.** The address stays suppressed for as long as any environment asked.
3. **Otherwise the earlier `created_at` wins**, so the merged row dates from the first time anybody said it.

**In practice it is nearly always the third.** Every suppression the kit itself writes is permanent — `send/runSend.ts` on a hard failure, the unsubscribe callback, the bounce handler, none of which pass an `expiresAt` — so two rows you actually find in two environments agree on the first test and the decision falls to the date. The expiry rules exist for the one row that can carry one: a `manual` block written through the control-plane route.

The whole row moves together — `reason`, `environment` and `detail` come from the row that won, never from a mix — so `environment` still names where the surviving suppression originated. The result does not depend on the order you run the environments in, and re-running a file changes nothing: this is what the previous `INSERT OR IGNORE` could not do, since it kept whichever row arrived first and would have let staging's temporary `unsubscribe` outrank prod's earlier permanent `hard_bounce`. The precedence was checked against SQLite 3.45.1 — the engine D1 runs — with each of the three cases applied in both orders and every file applied twice.

### When two databases answer to one name

The sequence above addresses each database by name, which is right for the split the `shared:` section usually reports — the stanzas name *different* databases, and each name resolves. It is wrong for the other shape. Two stanzas carrying the project's one name and two different `database_id`s are two databases answering to one name, and against wrangler 4.130.0 that name resolves to neither:

```
wrangler d1 export acme-global-email-suppressions --remote …
  ✘ Couldn't find a D1 DB with the name or binding 'acme-global-email-suppressions'

wrangler d1 export 8f1c0e2a-… --remote …
  ✘ Couldn't find a D1 DB with the name or binding '8f1c0e2a-…'

wrangler d1 export EMAIL_SUPPRESSIONS -e prod --remote …
  🌀 Executing on remote database EMAIL_SUPPRESSIONS (8f1c0e2a-…)
```

`wrangler d1 export --help` says the positional is "the name of the D1 database to export", and a uuid in its place is refused the same way. The third form is the only one that reaches either database, and it is not a quirk of `export`: `getDatabaseByNameOrBinding` matches the argument against the `database_name` *and* the binding of every entry in the selected environment's stanza, and returns that entry's `database_id` without ever consulting the account. Both `export` and `execute` resolve through it, remote and local alike, so the stanza is the address and the shared name never comes up.

So run the same three steps with the same edit, and address both ends by binding and environment — the losing environment as the source, the surviving one as the destination:

```
cd apps/<worker>

wrangler d1 export EMAIL_SUPPRESSIONS -e staging --remote \
  --table pithy_email_suppressions --no-schema --output staging.sql

wrangler d1 execute EMAIL_SUPPRESSIONS -e prod --remote --file staging.sql

wrangler d1 execute EMAIL_SUPPRESSIONS -e prod --remote \
  --command "select count(*) from pithy_email_suppressions"
```

The Worker's own directory again, and here it is load-bearing rather than merely required: the address *is* the stanza, so the config wrangler reads decides which database `EMAIL_SUPPRESSIONS -e prod` resolves to. **Two Workers that each declare the binding are addressed one at a time**, from each one's own directory — `-e` names an environment, and it cannot tell two Workers' stanzas apart.

Which environment is which is the decision the report leaves you: `pithy provision` resolves the expected *name* on your account and writes whatever that resolves to into every stanza, having never read the ids. Work out which id that is first, make it the destination, and run the repoint only once the rows are in it.

### For R2 there is no equivalent to write down

Syncing a bucket is an S3-protocol job, so it is `rclone`, `aws s3 sync`, or anything else that speaks S3, pointed at R2's S3 endpoint with a key pair from **R2 → Manage API tokens**. A Cloudflare API token cannot do it, which is why `pithy` does not offer to. Object keys are unique per bucket, so there is no merge question. There is still the credential, though, and that one is not optional: it is step 4 of the order under [What it does](#what-it-does) — not a step of either sequence above.

## `--json`

**`--json` mirrors every block above**, because an agent cannot read aligned columns. One line, one object, and the same exit code:

```
$ pithy doctor --json
{"schemaVersion":10,"cli":{"installed":"1.3.0","latest":"1.3.0","installer":"brew","state":"current","upgradeCommand":"brew upgrade pithy"},"shell":"zsh","alias":{"state":"installed","rcPath":"/Users/jo/.zshrc","reason":null},"configDir":"/Users/jo/.config/pithy","stateFile":"/Users/jo/.config/pithy/state.json","notifier":"enabled","offline":false,"project":{"present":true,"capabilities":[{"name":"@pithy-sh/core","installed":"1.2.0","latest":"1.2.0","state":"current","command":null,"declaredAs":null}],"health":{"ok":true,"workers":[{"state":"checked","worker":"api","directory":"api","ok":true,"config":{"ok":true,"drift":[]},"bindings":{"ok":true,"missing":[],"missingExports":[],"declinedBindings":{"state":"read","declines":[]},"generatedValues":{"state":"read","drift":[],"stalePins":[]}},"migrations":{"ok":true,"environments":[{"env":"dev","state":"checked","ledger":{"state":"read","pending":0,"undeclared":[]},"fix":null},{"env":"staging","state":"checked","ledger":{"state":"read","pending":0,"undeclared":[]},"fix":null},{"env":"prod","state":"checked","ledger":{"state":"read","pending":0,"undeclared":[]},"fix":null}]},"entitlements":{"ok":true,"gap":{"state":"read","gates":[]}},"prerequisites":{"ok":true,"missing":[]},"scopes":{"resolver":null,"gates":[],"denying":false},"agents":{"composed":false,"open":null,"floor":null}}],"manifests":{"ok":true,"faults":[]},"bindingScope":{"ok":true,"split":[],"divergent":[],"partial":false},"capabilityReach":{"ok":true,"reachable":[],"unreachable":[],"split":[]}}},"cloudflare":{"state":"ok","missing":[],"tokenStatus":"active","credentialSplit":null,"configPath":"/Users/jo/.config/pithy/cloudflare.leed.json","accountName":"leed","accountMismatch":null,"credentialSource":"file","detail":"token active; checked: API tokens — no other product was reached; from ~/.config/pithy/cloudflare.leed.json"},"projectName":{"state":"ok","project":"acme","misnamed":[],"detail":"acme — every resource name matches"},"workerNames":{"state":"ok","mismatches":[],"reserved":[],"convention":[]},"featureRatelimitIds":{"state":"ok","findings":[]},"biomeIncludes":{"state":"ok","findings":[]},"snappyAliases":{"state":"not-composed","missing":[],"findings":[]},"docsMcp":{"state":"ok","findings":[],"clients":[],"detail":"Every AI client detected here can read the Pithy docs."},"testBindings":{"state":"ok","missing":[],"findings":[]},"rootImports":{"state":"ok","unresolved":[],"findings":[]},"expoReact":{"state":"ok","mismatched":[],"findings":[]},"localLakehouse":{"state":"not-composed","missing":[],"command":null,"findings":[]},"keptSnapshots":{"state":"not-composed","tables":[],"findings":[]},"duplicateCapabilities":{"state":"ok","duplicates":[],"findings":[]},"varStanzas":{"state":"ok","vars":[],"findings":[]},"selfBinding":{"state":"ok","declared":false,"missing":[]},"declaredNames":{"state":"ok","mismatches":[],"unrecognized":[]},"serviceBindings":{"state":"ok","faults":[]},"hostBindings":{"state":"ok","stale":[]},"environments":{"state":"ok","declared":["staging","prod"],"drift":[]},"environmentInheritance":{"state":"ok","unrepeated":[]},"turnstileSitekeys":{"state":"ok","stranded":[],"unrendered":[],"detail":[]},"supportSearchTriggers":{"state":"not-applicable","environments":[],"detail":[]},"secretTables":{"state":"not-applicable","declared":[],"environments":[],"detail":["none declared"]},"secretRotations":{"state":"ok","environments":[{"env":"staging","state":"read","failed":[],"fix":null},{"env":"prod","state":"read","failed":[],"fix":null}],"detail":["staging: no failed rotation.","prod: no failed rotation."]},"paymentsAllowances":{"state":"not-applicable","meters":[],"environments":[],"detail":[]},"auditSinks":{"state":"not-applicable","sinks":[],"secrets":[],"detail":[]},"environmentConfigs":{"unresolved":[],"detail":[]},"origins":{"state":"ok","drift":[]},"workflows":{"state":"ok","drift":[]},"attestation":{"state":"ok","findings":[]},"guestSignIn":{"state":"ok","findings":[]},"extensions":{"extensions":[{"worker":"api","capability":"auth","kind":"better-auth-plugin","id":"organization","tables":["organization","member","invitation"],"detail":"auth: organization (better-auth-plugin), tables organization, member, invitation."}]},"devPreferences":{"state":"absent","path":"/Users/jo/.config/pithy/acme/dev.json","user":null,"detail":"none yet; sign-in stays magic-link only"},"portsRegistry":{"path":"/Users/jo/.config/pithy/dev-ports.json","present":true,"stray":null,"root":"/Users/jo/code/acme","unreadable":null,"entries":[{"root":"/Users/jo/code/acme","branch":"main","block":0,"base":8787,"size":20,"own":true,"onDisk":true,"orphaned":false},{"root":"/Users/jo/code/other-app","branch":"main","block":2,"base":8827,"size":20,"own":false,"onDisk":true,"orphaned":false}],"detail":null},"devSecretsFile":{"state":"checked","path":"/Users/jo/.config/pithy/acme/secrets.jsonc","present":true,"orphans":[]},"devSecrets":null,"secretBindings":null,"settings":{"state":"ok","account":{"state":"checked","reason":null},"checked":[{"worker":"api","capability":"email"}],"findings":[],"unchecked":[],"detail":"account checks ran"},"sharedRuntimes":{"duplicated":[],"copies":{"zod":["/Users/jo/code/acme/node_modules/zod"],"kysely":["/Users/jo/code/acme/node_modules/kysely"],"hono":["/Users/jo/code/acme/node_modules/hono"]},"detail":"One copy each of zod, kysely, hono."},"localDelivery":{"live":true,"capability":"email","detail":"Email: sending for real from hello@acme.dev, as Cloudflare account 0a1b2c3d.","hosts":[{"host":"email","live":true,"detail":"Email: sending for real from hello@acme.dev, as Cloudflare account 0a1b2c3d."}]},"devVarsLocal":null,"devVars":null,"os":"macOS 14.5","runtime":{"name":"Bun","version":"1.4.2","nodeCompat":"26.3.0"},"node":"26.3.0","failures":[]}
```

Three rules hold across the payload. **Paths are absolute here, never tilde-abbreviated** — this output is opened by a script, not recognized by a human. **A check with no project to run against is `null`, not an empty verdict**: `project`, `projectName`, `workerNames`, `selfBinding`, `declaredNames`, `serviceBindings`, `featureRatelimitIds`, `biomeIncludes`, `docsMcp`, `testBindings`, `rootImports`, `expoReact`, `duplicateCapabilities`, `varStanzas`, `environments`, `origins`, `workflows`, `devPreferences`, `devSecretsFile`, `devSecrets`, `secretBindings`, `devVarsLocal` and `devVars` all take that shape, so nothing ever reports a name verdict for a directory that has no config. **And a check that threw is neither of those.** Every probe is guarded, so one that fails costs its own line rather than the report — and it says so on its own value rather than being filed under `null`. `projectName`, `workerNames`, `selfBinding`, `declaredNames`, `serviceBindings`, `featureRatelimitIds`, `biomeIncludes`, `docsMcp`, `testBindings`, `rootImports`, `expoReact`, `duplicateCapabilities`, `varStanzas`, `environments`, `origins`, `workflows` and `secretBindings` report `"state":"could-not-check"`; `devPreferences` does too; `cloudflare` reports `"state":"probe_failed"`, distinct from `not_checked`, which is the caller having said not to look; and `devSecretsFile`, `devSecrets`, `devVarsLocal` and `devVars` carry a `state` of `checked` or `could-not-check` beside their findings, so a bag of empty lists can never be read as an all-clear. None of these states fails the exit: a check that did not run established nothing. And **every finding carries its own `detail` sentence** beside its fields, so an agent fixing one never has to reproduce the report's wording from the parts.

**`failures` is the exit, as a list.** Every check that fails `pithy doctor` is one entry there and nothing else is, so `failures` is empty exactly when the exit is 0 — a script reads one or the other and gets the same answer. Each entry carries `fix`, built from the finding's own fields and never from a printed sentence — a self-administering project whose staging stanza binds no `SELF` reads `{"check":"selfBinding","detail":"api: staging binds no SELF — …","fix":"pithy provision --env staging --yes"}`.

`fix` is a whole `pithy` command an agent runs as written, or `null`, and `null` is the honest answer in three cases — `detail` says which. **The remedy is an edit:** a stanza to add, a name to change, a line in `pithy.config.ts` to delete, and no command writes it. **The remedy is a person's:** provisioning a production environment needs its `--confirm` phrase. **The command exists and running it blind would lose data:** repointing a project-global binding before its rows are carried across leaves it empty, so the walk-through under `shared:` is a person's to follow. The commands that do appear:

| Check | `fix` |
|---|---|
| `selfBinding` | `pithy provision --env <env> --yes` — `null` for a production environment |
| `hostBindings` | `pithy provision --env <env> --yes`, which rewrites the binding to the host that reads the Worker's database; a `pithy deploy --env <env>` ships it — `null` for a production environment |
| `serviceBindings` | `pithy worker unbind --from <worker> --binding <NAME>` for a binding whose target is no Worker; `null` for a loop or a kit Worker that is not deployed, which are choices |
| `origins` | `pithy worker sync --worker <worker> --env <env>`, for an origin a `domains` declaration names and nothing serves |
| `workflows` | `pithy worker sync --worker <worker> --env <env>`, for an unsynced stanza |
| `supportSearchTriggers` | `pithy support provision --worker <worker>` |
| `varStanzas` | `pithy worker sync --worker <worker>` for a var the Worker declares and a stanza lacks or holds at the top level's value; `null` for a declared var whose value its schema refuses, whose `detail` names the edit |
| `settings` | The capability's own command, where its finding names one (`docs/CLI.md` §5.6) |
| `project` | `pithy add <peer> --worker <worker>` for a missing prerequisite, and `pithy add <capability> --worker <worker>` for a capability composed and installed nowhere — each with `--with-prerequisites` when it brings a prerequisite that Worker lacks, and `null` when it has an option with no default that the Worker's config does not already state, which is a person's choice; `pithy worker sync --worker <worker>` for a missing D1, KV, R2 or queue binding, with `--env <env>` naming the first environment that lacks it when `dev` does not; `pithy upgrade --worker <worker>` for a missing option, any other binding, or an entry export; `pithy migrate --env dev` for `dev`'s pending migrations |

Everything else that fails the exit — credentials, the project name, a stamp, an environment declaration, a config that throws, a `dev.json`, a decline, an entitlement gate nothing resolves, an undeclared migration in `dev`, a declared var's value its schema refuses — carries `fix: null`.

**Every finding carries `fix` in its own block too, gated or not.** A finding that reports and never gates — a deployed environment's pending migrations, an unbound secret, an AI client nobody connected — is not a failure, and it is a fault all the same, so each entry of a finding list carries `fix`, on the same rule: a command run as written, or `null`. Where a finding also gates, its block and its `failures` entry carry the same command. The lists, and the commands that appear in them:

| List | `fix` |
|---|---|
| `project.health.workers[].migrations.environments` | `pithy migrate --env <env>` where migrations are pending, production included; `pithy provision --env <env> --yes` for an environment with no database, `null` for a production one; `pithy setup` for `dev` on a checkout with no local store (`not-set-up`); `null` otherwise |
| `project.health.workers[].prerequisites.missing`, `.config.drift`, `.bindings.missing` | As in `failures` above |
| `project.health.capabilityReach.unreachable` | As in `failures` above |
| `project.health.workers[].bindings.declinedBindings.declines`, `.generatedValues.drift`, `.generatedValues.stalePins` | `null` — each is an edit to `pithy.config.ts` or `wrangler.jsonc`, or a decision to pin |
| `project.health.manifests.faults`, `project.health.bindingScope.split`, `.divergent`, `project.health.capabilityReach.split` | `null` |
| `projectName.misnamed` | `null` — a rename orphans what is provisioned, so it is yours to make |
| `secretBindings.missing` | `null` for a value the kit composes — `pithy secrets provision` mints it, and runs against every environment, production included, so it is a person's decision; `pithy secrets create <secret>` for one only you have, with `--env <env>` unless the secret is `global` — then `pithy secrets provision` binds it |
| `docsMcp.clients` | `pithy docs connect --client <id>` |
| `testBindings.missing` | `pithy add <capability> --worker <worker>` for the first Worker composing it; a re-run writes the missing test bindings, fills a missing rate-limiter `namespace_id` in, and wires nothing else |
| `rootImports.unresolved` | `null` — the `line` goes in the root `package.json`'s `devDependencies`, then an install at the root |
| `expoReact.mismatched` | `null` — the `command` is Expo's install, run in the app's directory |
| `localLakehouse.missing` | `null` — the `command` is the project's package manager adding `@duckdb/node-api` and `kysely-duckdb` as dev dependencies, run at the project root |
| `duplicateCapabilities.duplicates` | `null` — the entry comes out of the root `package.json`'s `dependencies` |
| `guestSignIn.findings` | `null` — the remedy is an edit to that Worker's `pithy.config.ts` |
| `varStanzas.vars` | As in `failures` above for a var the Worker declares, whose entry also gates; `null` for an undeclared var, which reports only and whose `line` goes in that stanza's `vars` by hand |
| `devVars.empty` | `pithy seed --env dev` |
| `turnstileSitekeys.unrendered` | `pithy turnstile provision --worker <worker>` for a blank sitekey; `null` for a feature's blank or an environment no sitekey reaches |
| `turnstileSitekeys.stranded` | `pithy turnstile provision --worker <worker>` where that provision removes it; `null` where nothing does |
| `declaredNames.mismatches`, `declaredNames.unrecognized` | `null` — each is a decision: own the binding, or repoint it |
| `selfBinding.missing`, `serviceBindings.faults`, `hostBindings.stale`, `origins.drift`, `workflows.drift`, `supportSearchTriggers.environments`, `settings.findings` | As in `failures` above |
| `secretTables.environments` | `pithy migrate --env <env>` for an environment where a declared table is not migrated; `pithy setup` for `dev` on a checkout with no local store (`not-set-up`); `null` otherwise — a row behind the newest key is moved by the next scheduled at-rest pass, not a command |
| `secretRotations.environments` | `null` — a failed rotation's remedy is in its code: a human at the issuer, the next scheduled tick, or a dependent re-encrypting |
| `workerNames.mismatches`, `workerNames.reserved`, `environments.drift`, `environmentInheritance.unrepeated`, `environmentConfigs.unresolved` | `null` — each is an edit |
| `featureRatelimitIds.findings`, `biomeIncludes.findings` | None — each entry is a sentence, not an object; the `failures` entry for it carries `fix: null` |

`settings.findings[].fix` is never absent: a capability that named no command, or one older than the field, reads `null`. `featureRatelimitIds.findings` and `biomeIncludes.findings` are sentences rather than objects, so they carry no `fix`; a fault in either gates, and its `failures` entry carries `fix: null`. `devSecrets` and `devVarsLocal` are the two exceptions among objects: they sort names and files into classes, and the class is the finding, with its remedy in `detail`, so their entries carry no `fix`. `pithy schema doctor` publishes every other list above with `fix` on its entries.

`project.health.manifests` is the `manifests:` block above, and it is project-wide rather than per Worker for the same reason. `devSecrets.mode` is octal-formatted (`600`), because `384` is not a permission anybody recognizes. **`devSecrets.healthy` is the field to gate on.** It is every fault in that block, decided by the same function the text report draws its lines from, so a script never has to enumerate fault names — and a fault class added later needs no consumer to be updated. `devSecrets.unreadable` is the loader's own sentence for a file that will not parse, or `null`; it was a boolean once, so a gate written as `unreadable === true` stopped firing the day it became a sentence. `devSecrets.malformed` names each stated value that will not read and why, `devSecrets.bootstrapMissing` is the master key, when nothing has minted it yet, and `devSecrets.bootstrapUnmintable` the other `bootstrap` secrets — the ones no command mints, which you write into `secrets.jsonc` yourself. `environmentConfigs.unresolved` is the declared environments whose `pithy.config.ts` throws when it is composed, each with the config's own action line — non-empty gates the exit, and it also means `devSecrets.inapplicable` and `secretBindings` were decided from fewer environments than the project declares. `devSecrets.unresolvable` and `devVars.unresolvable` are the Workers whose `pithy.config.ts` would not import, each naming the Worker, its directory and the reason — a `devSecrets` object carrying one is how a script tells "nothing loaded" from the `null` that means this project composes no secrets. `runtime` is the interpreter that ran, `node` the version it emulates — equal on Node, different under Bun.

| key | type | meaning |
|---|---|---|
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `cli` | object | The installed version, the latest known, the detected installer, the state, and `upgradeCommand`, the command that upgrades it. A CLI that runs from the project's own `node_modules`, is declared there with a registry range, and has a stable, undeprecated newest release carries the project's package command: `pithy upgrade --packages` when the declared range admits the newest release, `pithy upgrade --packages --latest` when it does not, and the lockfile's package manager's `install` (`bun install`, `npm install`, `pnpm install`, `yarn install`) when the declared floor is already the newest release and only the install is behind. Every other CLI, a global one, or a project copy that is undeclared, linked from a checkout, declared with something other than a registry range, or whose newest release is a prerelease or deprecated, carries the installer's command (`brew upgrade pithy`, `npm i -g @pithy-sh/cli`, …). |
| `shell` | string \| null | The detected shell, `null` when none was. |
| `alias` | object | `state` (`installed`, `not-installed`, `unknown`), `rcPath` (absolute, `null` when no shell was detected), and `reason` (the refusal's own sentence, `null` on the two known states). |
| `configDir` | string | The config directory. |
| `stateFile` | string | The notifier state file. |
| `notifier` | string | `enabled` or `disabled`. |
| `offline` | boolean | Whether this run refused ambient credentials and the network. |
| `project` | object \| null | `present`, then either `loadError` or the project's `capabilities` and `health`. `null` outside a project. |
| `cloudflare` | object | `state`, `missing`, `tokenStatus`, `credentialSplit`, `configPath`, `accountName`, `accountMismatch`, `credentialSource`, `session`, `credentialKind`, `accountKeySources`, `detail`. |
| `projectName` | object \| null | `state`, `project`, `misnamed`, `detail`. |
| `workerNames` | object \| null | `state`, one `mismatches` entry per stamp that disagrees, one `reserved` entry per environment stanza naming a capability's own host Worker (`worker`, `env`, `name`, `capability`), and one `convention` entry per Worker still on wrangler's environment suffix (`worker`, and an `environments` list of `{env, current, convention}`). Each entry in all three carries its own `detail`. `reserved` is part of `state: "drifted"` and fails the exit; `convention` never reaches `state` and never does. |
| `selfBinding` | object \| null | `state` (`ok`, `could-not-check`, `unbound`), `declared` — whether the root `pithy.config.ts` says `administersItself` at all, so an empty `missing` can be told from a project that never asked — and one `missing` entry per Worker-and-environment whose stanza binds no `SELF`, each carrying its own `detail`. `unbound` fails the exit. |
| `declaredNames` | object \| null | `state` (`ok`, `drifted`, `could-not-check`); one `mismatches` entry per declared environment's binding whose stanza names another resource than provision would compose — `worker` (the `apps/<dir>`), `env`, `binding`, `kind` (`d1`, `r2`, `queue`), `declared`, `expected`, `owned`, whether the Worker owns the binding, and `global`, whether its manifest declares it `scope: "global"`, so `expected` is `<project>-global-<thing>` and the remedy never offers `ownBindings`; and one `unrecognized` entry per `ownBindings` entry naming nothing the Worker composes, with `worker` and `binding`. Each carries its own `detail` and `fix`, always `null`. Never gates the exit. |
| `serviceBindings` | object \| null | `state` (`ok`, `could-not-check`, `faulty`) and one `faults` entry per service binding that cannot land — `kind` is `loop`, `missing-target`, `uncomposed` (nothing composes the kit Worker's capability) or `unneeded` (its config needs no Worker), with `worker`, `binding` and `target`, or for a loop `path`, the loop closed on itself, and `environments`, the ones without the kit Worker, `null` when it holds in every one, and `host`, `own` when the one missing is the binding Worker's own, `shared` when only other Workers' own are deployed, else `null` — each carrying its own `detail` and `fix`. `could-not-check` also means no fault was found and a config that would not load could be the one that ships a bound kit Worker. `faulty` fails the exit. |
| `hostBindings` | object \| null | `state` (`ok`, `stale`, `could-not-check`) and one `stale` entry per Workflow or service binding a declared environment's stanza points at a kit host that reads another database than its Worker's — `worker` (the `apps/<dir>`), `env`, `binding`, `capability` (whose host it reaches), `boundTo` (the host script the stanza binds) and `expected` (the host script that reads the Worker's database) — each carrying its own `detail` and `fix`. `stale` fails the exit. `null` outside a project. |
| `featureRatelimitIds` | object \| null | `state` (`ok`, `could-not-check`, `reserved`) and one `findings` sentence per declared rate-limit `namespace_id` in the feature range, 1000000000 through 1999999999, naming the Worker, the id as its integer, and the stanza. `reserved` fails the exit. |
| `biomeIncludes` | object \| null | `state` (`ok`, `could-not-check`, `unanchored`) and one `findings` sentence per `files.includes` pattern that excludes `.worktrees`, `dist` or `.wrangler` unanchored, naming the file and the lines to write instead. `unanchored` fails the exit. |
| `docsMcp` | object \| null | `state` (`ok`, `unconnected`, `could-not-check`), one `findings` line per AI client detected on this machine that no configuration connects — each naming the tool, the files read for it and the `pithy docs connect --client <id>` that connects it — the same clients as data in `clients`, each with its `client` id, its `label`, the `paths` the check read for it (one per scope, absolute) and the `fix` that connects it, and a `detail` sentence counting them. A machine running none of the ten clients is `ok`, because nothing is wrong with it. Never gates the exit. |
| `testBindings` | object \| null | `state` (`ok`, `missing`, `could-not-check`), one `missing` entry per composed capability whose test bindings `vitest.workers.config.ts` lacks or states incompletely — its `capability`, the `workers` composing it, the `bindings` missing, the rate limiters stated with no `namespace_id` as `incomplete`, a `detail` sentence and the `fix` — and one `findings` line per entry, or the one line saying the check could not run. `null` outside a project, or when its Workers did not resolve. Never gates the exit. |
| `rootImports` | object \| null | `state` (`ok`, `unresolved`, `could-not-check`), one `unresolved` entry per package `vitest.workers.config.ts` imports that the project root does not resolve — its `file`, the `package`, whether the root already `declared` it, the `line` to add to the root's `devDependencies` (or `null` when no workspace member names a range), a `detail` sentence and a `fix` that is always `null` — and one `findings` line per entry, or the one line saying the check could not run. `null` outside a project. Never gates the exit. |
| `expoReact` | object \| null | `state` (`ok`, `mismatched`, `could-not-check`), one `mismatched` entry per Expo app whose React or React DOM is not its React Native renderer's version — its `app` directory, the `renderer` version, the `react` it resolves and the `reactDom` it resolves (`null` when it has none), the `command` that pins them (`bunx expo install react@<v> react-dom@<v> @types/react@<range>`, with no `react-dom` when it has none), a `detail` sentence and a `fix` that is always `null` — and one `findings` line per entry, or the one line saying the check could not run. `null` outside a project. Never gates the exit. |
| `localLakehouse` | object \| null | `state` (`ok`, `missing`, `not-composed`, `could-not-check`), the `missing` DuckDB packages a composed lakehouse needs and the project has not installed, the `command` that adds them as root dev dependencies (`null` when nothing is missing), and one `findings` line when something is missing or the check could not run. `null` outside a project. Never gates the exit. |
| `keptSnapshots` | object \| null | `state` (`ok`, `keeps`, `not-composed`, `could-not-check`), the `tables` (`lakehouse`, `table`) declared with `maintenance: { snapshotExpiration: false }`, whose deleted rows stay in R2, and one `findings` line per table, or one when the check could not run. `null` outside a project. Never gates the exit. |
| `duplicateCapabilities` | object \| null | `state` (`ok`, `duplicated`, `could-not-check`), one `duplicates` entry per capability the project root declares in `dependencies` beside a Worker that declares it — its `package`, the `members` declaring it (`.` for the root, then each `apps/` Worker), a `detail` sentence and a `fix` that is always `null` — and one `findings` line per entry, or the one line saying the check could not run. A root `devDependency` is never one. `null` outside a project. Never gates the exit. |
| `varStanzas` | object \| null | `state` (`ok`, `faulty`, `could-not-check`), one `vars` entry per finding — its `worker`, `kind` (`missing`, `invalid` or `copied`), `stanza` (`vars` for the top level, `env.<name>`), `name`, and for `missing` whether it is `declared` and the `line` to add, for `invalid` the `value` and the `problem`, for `copied` the `value` the stanza holds and the `line` that sets the environment's own — each with a `detail` sentence and a `fix`, and one `findings` line per entry, or the one line saying the check could not run. `null` outside a project. Every `invalid` and `copied` entry, and every `missing` entry whose `declared` is `true`, fails the exit with a `failures` entry of `check` `varStanzas`; a `missing` entry whose `declared` is `false` never does, and neither does `could-not-check`. |
| `environments` | object \| null | `state`, `declared` (the set the root `pithy.config.ts` names, in declaration order), and one `drift` entry per Worker-and-environment that disagrees — `kind` is `undeclared`, `missing`, or `orphaned`, `resources` names the ids found under an orphan, and each entry carries its own `detail`. |
| `environmentInheritance` | object \| null | `state` (`ok`, `could-not-check`, `unrepeated`), and one `unrepeated` entry per Worker-and-environment-and-`key` whose stanza does not repeat a non-inherited top-level key — `carries` names the bindings or variables that environment goes without, read out of your own top-level value, and each entry carries its own `detail`. Never gates the exit. |
| `turnstileSitekeys` | object \| null | `state` (`ok`, `could-not-check`, `findings`); `unrendered`, one entry per Worker and environment whose build renders no Turnstile widget — `slot` is `true` for a blank sitekey `pithy turnstile provision` fills, `false` for an environment no sitekey can reach; `stranded`, one entry per `TURNSTILE_SITEKEY_*` var nothing reads, with its `worker` (`null` for `dev.json` and the root `.dev.vars`), `environment`, absolute `file`, and `removedBy`, the Worker whose `pithy turnstile provision --worker` clears it or `null` when no command does; and `detail`, the report's lines. Never gates the exit. |
| `supportSearchTriggers` | object \| null | `state` (`ok`, `not-applicable`, `could-not-check`, `findings`); `environments`, one entry per deployed environment per Worker composing support with `search.fts` on, each with its `env`, `worker` and `state` (`ok`, `drift` plus `triggers` of `none` or `some`, `orphaned-triggers` plus `triggers`, `unprovisioned`, `not-provisioned`, `skipped` plus `reason`, `unreadable`, `not-composed`); and `detail`, the report's lines. `findings` gates the exit; a skip does not. |
| `secretTables` | object \| null | `state` (`ok`, `not-applicable`, `could-not-check`, `findings`); `declared`, every declared secret table with its `worker`, `table`, `keys` and `secrets`; `environments`, one entry per environment, `dev` first, each with its `env`, its `state` (`read` plus `newestKeyVersion`, `behind` and `notMigrated`, `not-set-up` for `dev` with no local store, `not-provisioned`, `skipped` plus `reason`, `unreadable`, `not-composed`) and its `fix`; and `detail`, the report's lines. `findings` is a row behind the newest key. `ok` when every environment is `read` or `not-set-up` with no row behind, and `could-not-check` when any other read did not happen. Never gates the exit. |
| `secretRotations` | object \| null | `state` (`ok`, `not-applicable`, `could-not-check`, `findings`); `environments`, one entry per declared environment, each with its `env`, its `state` (`read` plus `failed` — each with `name`, `at` and `reason`, a code or `null` — `not-provisioned`, `skipped` plus `reason`, `unreadable`, `not-composed`) and its `fix`, always `null`; and `detail`, the report's lines. `findings` is a secret whose newest closed rotation attempt failed. Gates the exit only for the field key, on `field-key-overdue` or `field-key-ceiling`. |
| `paymentsAllowances` | object \| null | `state` (`ok`, `not-applicable`, `could-not-check`); `meters`, one entry per kit meter per Worker composing payments, each with its `worker`, `meter` (`emails`, `storageBytes`, `mediaItems`), `enforced` and `quotaDeclared`; `environments`, one entry per deployed environment per Worker composing payments, each with its `env`, `worker` and `state` (`listed` plus `subjects`, every `kind:id` that is unrestricted, `not-provisioned`, `skipped` plus `reason`, `unreadable`, `not-composed`); every entry's `fix` is `null`; and `detail`, the report's lines. Never gates the exit. |
| `auditSinks` | object \| null | `state` (`ok`, `not-applicable`, `findings`, `could-not-check`); `sinks`, one entry per sink a Worker declares, each with its `worker`, `sink`, `profile` (`splunk-hec`, `datadog-logs`, `webhook`), `host`, `actions` (empty for every action), `detail` and `secret`, and `fix` `null`; `secrets`, one entry per deployed environment per distinct token, each with its `env`, `secret` and `state` (`set`, `unset`, `unreadable`, `skipped` plus `reason`), and `fix` — the `pithy secrets create` that sets an `unset` token, `null` otherwise; and `detail`, the report's lines. Never gates the exit. |
| `origins` | object \| null | `state`, and one `drift` entry per Worker-and-environment whose named and served origins disagree — `fault` is `no-origin`, `unserved-origin` or `workers-dev-open`, `origin` is the one the config does name (`null` when it names none), `source` (on `unserved-origin` alone) is where it was named: `declaration`, `route` or `var`. Each entry carries its own `detail`. |
| `workflows` | object \| null | `state`, and one `drift` entry per Worker-and-environment whose declaration and stanza are not the same table — `fault` is `unsynced-stanza` or `unwritable-declaration`, `declared` and `bound` are the two sides of the comparison (`workflows` entries and `crons`), and `reason` (on `unwritable-declaration` alone) is why the declaration could not be reduced to a stanza. Each entry carries its own `detail`. |
| `attestation` | object \| null | `state` (`ok`, `findings`, `could-not-check`), and one `findings` entry per Worker-and-production-environment whose auth sets attestation to `test`: `worker` and `environment`, with its `detail` and `fix: null`. |
| `guestSignIn` | object \| null | `state` (`ok`, `findings`, `could-not-check`), and one `findings` entry per Worker-and-production-environment offering guest sign-in with neither attestation nor Turnstile: `worker` and `environment`, with its `detail` and `fix: null`. `null` outside a project. Never gates the exit. |
| `devPreferences` | object \| null | `state`, `path`, `user`, `detail` — the `dev.json` this project resolves. |
| `devSecretsFile` | object \| null | `path`, `present`, `orphans` — the dev secrets file, reported whether or not it exists. |
| `devSecrets` | object \| null | The dev-secrets findings. `healthy` is the one field to gate on; `mode` is octal-formatted, `malformed` names each stated value that will not read, `unresolvable` the Workers nobody could read. |
| `secretBindings` | object \| null | `state` (`ok`, `could-not-check`, `unbound`), one `missing` entry per Worker-and-environment-and-`binding` that a declared environment does not bind — each naming the `secret` (its registry key, which `pithy secrets create` takes) beside the `binding` it is read through — and a `detail` line per Worker-and-environment. `null` when no Worker composes `secrets`. |
| `settings` | object \| null | `state` (`ok`, `faults`, `could-not-check`), `account` (`state` is `checked` or `skipped`, with the `reason` — `offline`, `no-credentials`, `unreachable`, `not-declared`), `checked` (worker-and-capability pairs whose check ran), one `findings` entry per setting that does not work — each with its `tier`, `setting`, `environment`, `problem`, `action`, its own `detail`, and `fix`, the command the capability named or `null` — `unchecked` (worker-and-capability-and-`tier` nobody could answer for), and a `detail` for the account tier. `null` when no composed capability declares a check — and never that when the probe itself could not run, which reports `"state":"could-not-check"` with both lists empty. |
| `localDelivery` | object \| null | `live` — whether a message sent from this machine leaves it, from every host that sends one — the `capability` that answers for delivery, a `detail` carrying the run's own sentence about why, and `hosts`, one verdict per sending host: `host` (its dev-set name, `email` or `<owner>---email` for a Worker that owns its database), `live` and `detail`. A Worker's own host is decided by that Worker's config, as `pithy dev` decides it. `null` when nothing composed sends anything. Never gates the exit: the simulator is a choice. |
| `sharedRuntimes` | object \| null | `duplicated` names each of `zod`, `kysely` and `hono` this project resolves more than one copy of — empty is healthy — `copies` maps each to every directory something resolved it from, and `detail` carries the sentence. `null` outside a readable project. Never gates the exit. |
| `devVarsLocal` | object \| null | Every `.dev.vars.local` key, root and per Worker, classified, with its `detail`. Each finding is `{ key, file }`. `shadowing`: a registry secret, overridden locally. `shadowingBinding`: a key named like a binding, with `bindings` — each Worker that binds it, the binding's `kind` (`workflows`, `d1_databases`, …) and `in`, its stanza (`null` for the top level, else `env.<name>`, `previews` or `env.<name>.previews`) — and `moveTo`, the files of the Workers that read it as a value. `devOnly`: a key nothing else declares. `unresolvable`: Workers whose config would not import. Never gates the exit. |
| `devVars` | object \| null | The root `.dev.vars` classification — the whole classification, names only, never a value — and one `empty` entry per Worker whose generated `.dev.vars` holds nothing, each with its `worker`, `file` and `fix`. |
| `os` | string | The operating system and its version. |
| `runtime` | object | `name`, `version`, and `nodeCompat` — the interpreter that ran. |
| `node` | string | The Node version it emulates. Equal to `runtime.version` on Node, different under Bun. |
| `failures` | object[] | Every check that fails the exit, in report order: `check` (the block's key above, `project` for project health), `detail` (the sentence, naming the Worker and environment), and `fix` — a `pithy` command that rights it, run as written, or `null` when none does. Empty exactly when the exit is 0. |

## Errors

Nothing here refuses except a flag doctor does not take and a contradiction between two flags: `pithy doctor` is a report, and what it finds is carried in the exit code rather than in a throw. A diagnostic has to work in the environment it diagnoses, so every read failure it meets is discarded into a line — including the write to its own notifier cache.

So doctor exits one of three ways (`docs/CLI.md` §3.8): 0 when every gating check passes, 1 when one fails — the report is the answer, and `failures` names each one with its `fix` — and 2 for a call it refuses. It never exits 3, 4 or 5: a missing precondition or an unreachable account is a finding on its line, not a refusal.

| Condition | Effect |
|---|---|
| A flag doctor does not declare — `--env`, `--bogus-flag` | Refused before anything is read, exit 2: *Unknown flag: --bogus-flag.* then the flags doctor takes. Under `--json`, the one `{ "error": … }` line, `validation/invalid_input` (docs/CLI.md §1.2) |
| `--disable-notifier` and `--enable-notifier` together | Refused before anything is read, exit 2: *Pass either --disable-notifier or --enable-notifier, not both.* |
| A `pithy.config.ts` that will not load | Exit 1. |
| A Worker failing a config, binding, `dev` migration, or entitlement check, or a manifest nothing can read | Exit 1. |
| A checkout with no local D1 store, so `dev` is `not set up` | Exit 0. Reported on the Worker's `migrations` line with `pithy setup` as its fix. A store that exists, even an empty one, is read and gated by the row above. |
| A deployed environment's migrations pending, undeclared, unprovisioned, skipped, or not composed | Exit 0. Reported on the Worker's `migrations` line, never gating (#586). |
| A Worker whose plan could not be built, or a `dev` database whose ledger could not be read | Exit 1. A check that did not run established nothing, and a healthy verdict around a hole is the under-report this block exists to prevent. |
| A Cloudflare credential that is configured and broken, a pinned account the credentials do not match, or a bound profile that is signed out, overridden by the environment, or expired | Exit 1. `not configured` and `not checked` establish nothing, so neither gates. |
| A project name that is `invalid`, `drifted`, or `orphaned` | Exit 1. |
| A Worker whose three names disagree | Exit 1. |
| A declared Worker var that a `wrangler.jsonc` stanza lacks, holds at the top level's value where the declaration gives that environment its own, or sets to a value its schema refuses | Exit 1. The `failures` entry's `fix` is `pithy worker sync --worker <dir>` for a lacking or copied var, and `null` for a refused value, whose `detail` names the edit. A var no declaration covers that a stanza lacks is reported and never gates. |
| A `dev.json` that will not parse, or that names no user | Exit 1. No file at all is the documented default and never gates. |
| A capability setting that does not work — from either tier | Exit 1. The account tier contributes findings only when the account was reached, so a run that skipped it cannot fail here. |
| A settings check that could not be run, or an account that could not be reached | Never fails the exit. Reported as skipped or unchecked, never as a pass. |
| Local delivery running on the simulator | Never fails the exit. It is a choice, and offline it is the only one. |
| Toolchain state — the CLI version, the shell, the alias, the `Dev secrets:` findings | Never fails the exit. |

## Examples

When everything is up to date, the output is correspondingly terser:

```
$ pithy doctor

pithy 1.3.0 (installed via brew)
Up to date.

Shell: zsh
Alias: installed

Secrets: ~/.config/pithy/acme/secrets.jsonc (run `pithy secrets edit`)

Project: pithy.config.ts found
Project capabilities: all up to date

Cloudflare: token active; checked: API tokens — no other product was reached

OS:      macOS 14.5
Runtime: Bun 1.4.2 (Node 26.3.0 compat)
```

The **`Secrets:`** line survives into the terse report, and it is the only one that does. Every other line above reports a fault, and terse is the report saying there is none; this one reports a *location*, and "where is my dev secrets file" is a question, not a complaint — asked most often by the developer whose project is working fine. It stands on its own there, unpadded, because there is no `Config dir:` beside it to align against.

`Runtime:` names the interpreter actually executing. Under Bun, `process.versions.node` is the Node version being emulated, so reporting it alone would name a runtime that is not running — the one thing a diagnostic must not do. On Node it reads `Runtime: Node 22.10.0`, with no compat suffix.

Outside a Pithy project directory, the `Project:` line states the one fact — there is no `pithy.config.ts` here, so run `pithy init` or change to a project directory — and every other project line is omitted, `Project name:` included. With no project there is no name to reconcile, and a second line answering that question is how doctor came to advise adding a key to a file that does not exist. The exit stays 0 and the report stays terse when the toolchain is clean: checking the CLI version, the shell, or the alias from anywhere is legitimate, and someone doing it is asking about their toolchain, not their project.

```
$ cd /tmp && pithy doctor

pithy 1.3.0 (installed via brew)
Up to date.

Shell: zsh
Alias: installed

Project: no pithy.config.ts here — run `pithy init`, or change to a project directory

Cloudflare: token active; checked: API tokens — no other product was reached

OS:      macOS 14.5
Runtime: Bun 1.4.2 (Node 26.3.0 compat)
```

The `Cloudflare:` check still runs there, and it is the one check that never needed a project: the credentials are account-scoped and read from `<config>/cloudflare.json`, so "are my credentials right" has the same answer in every directory on the machine — worth answering before `pithy init` as much as after.
