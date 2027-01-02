# pithy feature

_The site renders this for readers: [pithy.sh/docs/cli/commands/feature](https://pithy.sh/docs/cli/commands/feature). This page is the specification it renders — `packages/cli/src/commands/doctorDocs.test.ts` holds the code to it — so it stays here._

Stand up an isolated environment for one issue — worktree, ports, local backend, and its own ephemeral Cloudflare resources — and tear the lot back down.

## Synopsis

```
pithy feature create <slug> --issue <n> [--skip-install] [--lakehouse] [--json]
pithy feature sync [--skip-data] [--json]
pithy feature destroy [--branch <name>] [--env <environment>] [--local-only] [--json]
pithy feature prune [--dry-run] [--json]
```

`create` runs from the main checkout. `sync` and `destroy` run from inside the worktree, and take no name: the branch says which feature it is. `destroy` also takes `--branch`, for the one caller that cannot be inside the worktree — a merged pull request's runner, which has neither the worktree nor the branch. `prune` runs from any checkout of the repository.

**The feature's live Cloudflare environment is [`pithy provision --feature`](provision.md).** Provisioning is one job whichever environment it is for, so it is one command and one page. What lives here is the rest of a branch's lifecycle, which is a branch's alone.

**`destroy` needs a Cloudflare account.** It acts on real Worker scripts, D1, KV, and R2. `create` and `sync` are entirely local, `create --lakehouse` aside — a git worktree, a port reservation, and a Miniflare-backed `dev` backend. `destroy --local-only` is the deliberate way to tear down the local half without credentials. It resolves no account at all, so a shell exporting credentials for an account other than the one `pithy.config.ts` pins does not refuse it. Without `--local-only`, that mismatch refuses before anything is deleted.

## Flags

| Argument / flag | Applies to | Default | Purpose |
|---|---|---|---|
| `<slug>` | `create` | required | Short kebab-case name for the feature, e.g. `media-cli` |
| `--issue <n>` | `create` | required | The issue number this feature tracks. Digits only, at most six of them |
| `--skip-install` | `create` | `false` | Skip installing dependencies in the new worktree |
| `--lakehouse` | `create` | `false` | Give the feature a real lakehouse on Basin instead of the local store. Needs a Cloudflare account, and is refused before anything is created when the account would pass 20 streams. See below |
| `--skip-data` | `sync` | `false` | Reconcile ports only, leaving the backend alone |
| `--branch <name>` | `destroy` | the checkout's own branch | The feature to tear down, named rather than inferred — `feature/<issue>-<slug>`. Only the issue and the slug come from it: the project is this checkout's, so it names a feature of this project and reaches no other's. The issue is canonical, so `feature/012-x` and `feature/12-x` are the same feature; a feature created under a padded issue is still found, because the local half tries the canonical spelling first and the one it was given second. Anything else is refused before anything is deleted |
| `--env <environment>` | `destroy` | `feature` | The environment whose teardown is recorded on the audit trail. It never changes what is deleted: teardown deletes by recorded and recomputed feature name regardless |
| `--local-only` | `destroy` | `false` | Tear down only the worktree and its ports, leaving the Cloudflare resources in place |
| `--dry-run` | `prune` | `false` | Show the plan and write nothing. Lists the blocks it would free |
| `--json` | all four | `false` | One line of machine-readable output |

## What it does

**The branch is cut from local `main`.** Not from `origin/main`: a repository holding unpushed work would otherwise start every feature *before* that work, and where the older tree still loads there is no symptom at all — just a branch rooted in the past, found at merge. When local `main` is behind its remote the run says so and carries on, because cutting from a `main` a few commits behind is usually fine and sometimes deliberate; being told is what stops it becoming a surprise. A repository with no local `main` cuts from `HEAD`.

**`create`** validates the issue number and the slug at the boundary — before a branch or a worktree exists, so a refusal leaves nothing behind — including that the slug fits every name the feature will compose. Feature names are never truncated, so a slug too long for any of them is refused with the project's maximum at that issue (see [`NAMING.md`](../NAMING.md#nothing-is-shared-with-a-feature)). Then it cuts the worktree and its `feature/<issue>-<slug>` branch, installs dependencies (named as it starts, `▸ Running bun install...`), reserves a port block, pins one port per Worker, and migrates and seeds the local `dev` backend. Before `Done.` it prints how to verify a dependency change outside the checkout. The worktree sits under the main checkout, so Node resolves any package the worktree's own `node_modules` lacks from `<root>/node_modules`: a removed dependency still resolves, and the change passes in the worktree and fails on a clean install. The check copies the worktree to a temporary directory, which has no checkout above it, runs a frozen install there (`bun install --frozen-lockfile`, or `npm ci`, in the project's package manager), and then your typecheck, lint and tests. `--json` prints none of it. Port allocation is [`dev.md` §Per-feature ports](dev.md#per-feature-ports-run-many-worktrees-at-once) in full: a lock over the machine's `<config>/dev-ports.json`, the lowest free non-overlapping block across every checkout on the machine, and a per-worktree `.dev.config.json` that fixes each Worker's port for the life of the feature. Assignment is sticky and never probed at startup, which is what lets several worktrees run at once.

**A feature's lakehouse is local unless `--lakehouse` asks for the real thing.** A real lakehouse is a bucket plus a stream, pipeline and sink per table, against an account limit of 20 streams, so by default a feature runs its lakehouses on the local store `pithy dev` keeps in the worktree ([`dev.md`](dev.md)). `create --lakehouse` provisions each lakehouse its Workers compose on Basin instead: a bucket with its catalog, and each table's stream, pipeline and sink, every one named through the feature facade (the bucket `<project>-f<issue>-<slug>--lakehouse-<name>-r2`, and the streams, sinks and pipelines prefixed with that name in snake case), recorded under the worktree's `lakehouse.lock.json` as its `feature` entry. Each bucket gets an R2 lifecycle rule that aborts an incomplete multipart upload a day after it starts, once R2 runs the rule. A `feature` entry another feature left in the committed lockfile is dropped, never built on. Before it creates anything, the worktree included, it refuses a slug too long for a bucket, stream, sink or token name the lakehouse would compose, then counts the account's streams and refuses `core/precondition_failed`, naming the count and the limit, when the feature would pass 20. `--json` adds `lakehouses`: each one's `lakehouse`, `bucket`, and `tables` with their newest `tableName`.

**`destroy` removes a `--lakehouse` feature's lakehouse first**, while the worktree still holds its lockfile: every pipeline, sink and stream, each sink's token and the maintenance token, then the catalog, every object in the bucket and the bucket itself, since a feature's rows are disposable, then its lockfile entry. A pipeline, sink or stream named with the feature's prefix that the lockfile does not name goes too, so a runner with no worktree still removes them. A `feature` entry another feature made is never torn down, and a bucket the account does not hold is not reported deleted. A deleted sink can leave an incomplete upload that only the S3 API lists, and R2 refuses to delete a bucket that holds one. `destroy` then leaves that bucket in place, sets its abort rule again, and tears down everything else as usual, the lockfile entry, Workers, D1, KV, ports and the worktree included. It prints `Kept <bucket>.` among what it deleted, prints no `Done.`, and exits 3 with `core/precondition_failed` naming the bucket; `--json` lists it under `keptResources`, never under `deletedResources`. R2 aborts the upload after a day, once it runs the rule. Then run `destroy` again with `--branch <branch>`. A checkout that composes the lakehouse deletes the bucket through it. Any other checkout whose capabilities give its tokens an R2 permission lists the account's buckets and deletes one only when it is named as this feature's lakehouse bucket and carries the abort rule lakehouse provisioning sets, so the feature's other buckets are never touched. A project with no R2 permission lists nothing, and a list Cloudflare refuses for want of permission reads as no buckets. A third run does nothing. A lakehouse's stream, sink or pipeline prints as `Deleted <id> in <bucket>.`

**`sync`** makes the worktree's local environment ready, whatever state it is in, and covers the two everyday cases with one command: you added a Worker, or a colleague pushed the branch and you pulled it. None of that state is in git — the `.dev.config.json` and the port reservation are both machine-local — so a sync creates them on *your* machine, with your own free block. It reconciles ports through the same code `create` uses, then runs every step of [`pithy setup`](setup.md) but the install — the worktree was installed when it was created: the project check, the local secrets, the `dev` migration, each Worker's `.dev.vars`, and a seed into an empty database. One implementation of ready, so a worktree and a clone cannot come to two answers about it. `create` and `sync` both name each database, migration and seeded store as they start, in `pithy migrate`'s and `pithy seed`'s words; `--json` prints none of it. Every step is idempotent, so running it when nothing is missing reports that nothing moved.

**`--skip-data` reconciles ports only.** It leaves the backend entirely alone: no secrets, no migrate, no seed, and no `.dev.vars`. Without the flag each Worker's `.dev.vars` is generated exactly as `pithy dev` generates it, from sources already on your machine — never repaired or merged.

**Provisioning** is [`pithy provision --feature`](provision.md), run from inside the worktree. It resolves the feature identity from the branch and the project name from the root `pithy.config.ts`, then does what provisioning does for any environment. Nothing is stored to make this work: every name is derived from the branch, and an already-provisioned resource is recovered by looking its name up in Cloudflare, which is what makes it idempotent and resumable. [`dev.md` §Naming and wiring a feature's live environment](dev.md#naming-and-wiring-a-features-live-environment) has the naming rule and the character budget it implies.

**The config it writes is a build artifact, and it is not written where source lives.** The ids go into `apps/<worker>/.wrangler/pithy/wrangler.feature.jsonc`, generated from the Worker's tracked `wrangler.jsonc` on every run — so the tracked file is never dirty, `git add -A` cannot reach the ids, and a feature abandoned without `destroy` strands nothing. `.wrangler/` has been in the scaffolded `.gitignore` since the first release and is ignored at any depth, so no existing project has anything to adopt. `migrate`, `seed` and `deploy` resolve the same path; `deploy` passes it to wrangler as `--config`. The consequence worth stating: `pithy env` reports what a Worker's tracked config declares, so a feature environment does not appear there.

**It gives the feature its own secrets infrastructure, the way a declared environment gets one (#643).** A feature has its own `SECRETS` database, so it gets its own secrets manager too: its own master key and its own manager Worker, created through the provisioner `pithy secrets provision` uses and deployed with the feature's other kit Workers. **It holds no Cloudflare API token**: its manager hosts no rotation Workflow and runs no cron, so branch code never holds write access to the account's one Secrets Store, where production's master key lives. That manager then creates every secret the registry says may be generated — `auth-session-secret` among them — exactly as a declared environment's manager does: probed first, written with `create`, never over a value that is there. The feature's stores are the only copy, nothing depends on which run created the key, and a run that fails partway is finished by the next one. `destroy` deletes the key and the manager with the rest of the feature — `pithy secrets deprovision` preserves a key unless asked, because losing it orphans every secret, and for an ephemeral environment that reasoning inverts. A secret somebody else issues, like an OAuth client secret, is one the report names as unbound under the feature's own entry name.

**It stands up every kit Worker the feature composes.** A magic link runs in email's send Workflow, an upload's sweep in storage's, a reconcile in payments' — each in a host Worker the capability owns. So a feature gets its own of every one it composes, the way a declared environment does: `<project>-f<issue>-<slug>--<capability>`, with Workflows named the same way, bound to the feature's own databases, buckets, indexes and keys, and its app Worker bound to each — but only once that host has deployed. A Worker that owns a binding a host binds gets its own feature host, `<project>-f<issue>-<slug>--<worker>---<capability>`, over the feature's own copy of that binding, and its Workflow bindings reach that host. A run mints declared secrets into the feature's shared vault only, so every `featureSecrets` entry describes that vault; nothing is minted into the feature copy of a vault a Worker owns. They are deployed by `provision --feature`, redeployed by `pithy deploy --env feature` when they change, and deleted by `destroy`. A leaderboard gets a rank worker only while the branch's config needs one, and either command deletes it once it does not ([`deploy`](./deploy.md#the-kits-workers)). The set is never listed: it is every host the kit's registry knows that the branch composes and its config needs, so a capability that gains a host joins a feature with nothing else changed.

**It shares nothing with any other environment.** The account and its one Secrets Store are the only things a feature cannot have its own of; everything inside them is split — a `global` secret's entry included. Its rate limiters' namespaces are the one exception: every feature shares them, and no staging or production config can. See [`provision.md`](provision.md).

**It answers on its own `workers.dev` address and nothing else.** Its stanza states `routes: []`, because wrangler would otherwise hand it the top level's routes — a branch deploy taking the project's custom domain — and the run names the routes it gave up.

**`destroy`** deletes the feature's Worker scripts, then its Cloudflare resources — each first from the worktree's manifest, then by recomputing every name the branch could have produced and deleting what still exists, with the capabilities composed for `feature`, the environment `provision --feature` composed them for — then frees the port block, prunes the worktree and removes its directory, and deletes the branch if it has been merged. The directory is kept while a `pithy dev` session may still be running in it. That second pass is what catches a partly-failed `provision`.

Every kit host the feature could have stood up is one of the scripts: `destroy` recomputes each name from the branch — for every host the registry knows, whatever the branch composes now, since a host deployed before its capability left the branch is still the feature's — and for each Worker that lists `ownBindings`, that Worker's own host of each. An owned host or index name too long to compose is skipped rather than failing the teardown: no `provision` could have created it. **Their Workflows go first, explicitly**, found on the account by the exact name of the script that hosts them: Cloudflare documents that deleting a Workflow leaves its script alone, and says nothing of the reverse, so teardown does not rely on a script taking its Workflows with it. Then the feature's own Vectorize indexes, a Worker's own vector and support indexes among them, every repo in the feature's own Artifacts namespace where anything binds `artifacts` — `<project>-f<issue>-<slug>--artifacts`, so no sibling's and no environment's; every store entry the feature named — a `global` secret's included. **The namespace itself goes last**, which Cloudflare made on the first repo and nothing else deletes. A repo delete finishes after Cloudflare answers it, so the namespace can still be busy after 30 seconds of retries. Then `destroy` fails with every other remote resource already gone, and stops there: the local half does not run, so the port block stays reserved, the worktree and its manifest stay, and the branch is not deleted. A second run takes the namespace and then does the rest. Skip it and the namespace and the local state both stay behind. Its rate-limit namespaces are fixed per limiter and shared by every feature, so there is nothing of them to remove. There is no token to revoke. A feature provisioned by a release before the double hyphen in its names is destroyed with that release's CLI: its old names are exactly the ones another project could hold, so this one does not delete them.

**Scripts go first, and only once the account confirms they are there.** Provisioning names each Worker's script in the config `pithy deploy` reads and records the name in the manifest, but it is the deploy that uploads it — so a Worker provisioned and never deployed has nothing to delete, and says nothing. Deleting the scripts before their resources means no reachable Worker is ever left bound to a database that is gone. **Each delete is forced.** Cloudflare refuses to delete a Worker another Worker still binds, and a feature's Workers bind each other — `apps/web` calling `apps/api` puts the callee first, and an unforced teardown failed on it every run. Every script it deletes is the feature's own and goes in the same pass. Forcing also removes the Durable Objects a script hosts, which are the feature's too; a Worker outside the feature that binds one of its Workers breaks, and the kit never writes such a binding. An account nothing vouches for is refused rather than asked: an empty script listing from it is not an absence, and a script found on it is somebody else's.

**A feature provisioned before scripts were recorded is torn down by its own names.** Its manifest names no scripts, so `destroy` recomputes them from the Workers under `apps/`, in the two shapes that carry the feature's identity: `<project>-f<issue>-<slug>-<app>`, and the `<project>-f<issue>-<slug>-<project>-<app>` it carried before the project segment stopped doubling. A feature deployed across that change runs under both, and both go.

**One name it deployed under is not among them.** Before scripts were recorded, a feature with a Secrets Store had its generated config rewritten without the script name, and wrangler deployed it as `<script>-feature` — `acme-api-feature`. That name carries no issue and no slug, and every such branch of the project deployed over the same one, so no single feature's teardown can claim it: deleting it would take down whichever open branch deployed last. `destroy` leaves it and does not report it. Once no feature branch from before that fix is still deployed, delete it by hand with `wrangler delete --name <script>-feature`. Names are matched exactly, never by prefix, so a sibling feature whose slug extends this one's is left alone. A Worker removed from the branch after it deployed is found through the manifest instead, which keeps every script name a provision ever wrote.

**`destroy` does not count retained rows.** A feature has its own copy of every `d1` binding, `SECRETS` and `EMAIL_SUPPRESSIONS` included, and `destroy` deletes them with the rest, rows and all. `pithy migrate --rollback --group <value>`, `pithy secrets deprovision` and `pithy email deprovision --suppression` refuse over the same tables unless `--destroy-retained <n>` matches the count. `destroy` takes no such flag: the database is the branch's own, and the teardown runs headlessly when a branch merges, where nobody can type a count. Every name it deletes is recomputed from the feature's identity, so it never reaches a declared environment's database.

**`destroy --branch` is how a merged pull request tears its own environment down.** Every other subcommand here infers the feature from the checkout, which is right for a developer and impossible for a runner: on `pull_request: closed` the branch is already deleted and `refs/pull/<n>/head` checks out detached, so there is no branch to read. The pipeline holds the name anyway — `github.event.pull_request.head.ref` is a snapshot in the event payload and outlives the branch it names — and this is how it says it. The name goes through the same parser the inferred path uses, so the two cannot disagree about what a feature is called, and the **project** still comes from this checkout's `pithy.config.ts`, which is what keeps the flag inside this project. With no `--branch`, nothing changes: the checkout's branch decides, exactly as before. `provision` and `create` take no such flag; teardown is the only half with a caller standing outside the worktree.

**Where `--branch` reads the feature's record, and what it says when it cannot.** A feature's record is two things, and both live in *its* worktree, not in the checkout the command runs from: `.pithy-feature.json`, which lists what `provision --feature` actually created, by id; and the branch's own `apps/<name>/pithy.config.ts`, whose bindings every recomputed name comes from. `destroy --branch` reads both from `<root>/.worktrees/<issue>-<slug>` when that directory is on the machine. A successful teardown removes that directory, so the ordinary case after one is that it is gone; a directory is still there when a `pithy dev` session was running at teardown, or when one was made by hand, and it still counts.

When it is **not** on the machine, which is every CI runner, the two differ:

- **The manifest is gone, and the run says so.** `manifestRead` is `false` in `--json`, and stdout carries `No feature manifest at <path>.` followed by `Deleted by recomputed name alone; anything only it recorded is still there.` Everything named from the branch and the checkout's config still goes; a resource provisioned for a binding the config no longer declares does not. That is a real narrowing and it is stated rather than left to be inferred from a shorter list. The field answers **whether a manifest was read**, not whether a directory exists — a `.worktrees/<issue>-<slug>` an earlier teardown left behind holds no record, and a run that found none says so.
- **The config comes from the checkout, so check out the feature's own ref.** A workflow on `pull_request: closed` must check out `refs/pull/<n>/head` — the merge commit's parent carries the feature's `apps/<name>/pithy.config.ts`, and that is what makes the reconcile the feature's own. A runner left on the trunk reconciles against the trunk's bindings, which is the same narrowing the manifest line reports, one level worse. The event payload gives you both: `github.event.pull_request.head.ref` for `--branch`, `github.event.pull_request.head.sha` for the checkout.

**A runner has no worktree, no port block and no branch, and the report says so rather than claiming otherwise.** All three are machine-local — the port registry is `<config>/dev-ports.json` on the machine that ran `feature create` — so on a fresh container there is nothing local to tear down. That is a successful run, not a failure: the remote half is reported, and the local half reports `portsFreed: false`, `worktreePruned: false`, `branchDeleted: false`, with `No port block and no worktree here. Nothing local to tear down.` on stdout. That sentence reads all three fields, so it is never printed over a run that deleted a branch; a run that did prints `Branch feature/<issue>-<slug> deleted.` instead. `portsFreed` answers from the registry write, so it is `false` wherever nothing was there to free — including a re-run of a teardown that already freed it.

**`destroy` does not need a Worker config to load.** Its local half — free the port block, prune the worktree — is derived from the branch and the root `pithy.config.ts`, and that is deliberate: the state it is most needed in is a `create` that failed partway, which leaves a worktree whose Worker config throws. A teardown that loaded it first was unavailable in exactly that state, and the port block leaked to a branch that no longer existed. The remote half genuinely cannot run without those configs, so an unloadable one is refused unless `--local-only` says the remote half is not wanted.

Missing credentials are a hard failure on `destroy` rather than a silent skip, and the reason is worth stating: skipping the remote half would leak every Worker script, D1, KV, R2 and queue while reporting success, and the teardown then deletes the branch the resource names are derived from — so a later attempt could no longer work out what to delete. A CI job whose credentials did not propagate must fail loudly. `--local-only` is the deliberate opt-out.

**`prune`** frees the port blocks of features whose worktree and branch are both gone. `destroy` frees a feature's block, but it has to run from inside the worktree to know which — so a worktree removed any other way, by `git worktree prune`, a teardown script of your own, or a directory deleted by hand, leaves nothing to run it from. The branch outlives the worktree, the block outlives both, and the sweep that frees a deleted checkout's blocks never reaches it, because the checkout it is filed under is still there. `prune` is how you get those ports back.

**A block is freed only when its worktree's directory is gone from disk and its branch no longer exists locally.** Either one surviving keeps it, and so does anything `prune` cannot decide.

- **The branch exists.** Checked out in some worktree or in none — a branch whose worktree you removed is a feature you may come back to, and it keeps its ports until you delete the branch.
- **A directory on disk holds it.** A worktree still there with the branch checked out, a `.dev.config.json` there pinning it, or `.worktrees/<issue>-<slug>`, where `create` puts it. A directory counts whether or not git still registers it — `git worktree list` marks a deleted directory `prunable`, and that is not the test; the directory is. Teardown removes the directory now, so `prune`'s remaining work is a worktree removed some other way, or one a live dev session kept.
- **A `local:<path>` key**, which `pithy dev` files a checkout in detached HEAD under, has no branch, so it is freed once `<path>` is gone.

`pithy dev` runs where the project is, so a repository whose project sits in a subdirectory pins `<worktree>/app/.dev.config.json` rather than one at the worktree's root. **Run `prune` from the project directory, as you run `pithy dev`**: it reads each worktree's pin at the worktree's root and at the same place the directory you run it from has in its own checkout. A branch a same-named tag shadows is filed under `heads/<branch>`, the way git spells it, and is read that way too. **The checkout `prune` runs from is never freed** — it is on disk. Only this checkout's blocks are judged: another project's are its own business, and a repository speaks only for its own branches.

It frees under the registry lock, in one read-modify-write, and asks git inside the lock, so it cannot race a `pithy dev` or `pithy feature create` allocating at the same moment. `--dry-run` reads without the lock and writes nothing — not even the lock file — and the registry is byte-identical afterward. Outside a git repository it refuses: with no branches to ask about, every block would look unused. It refuses in a bare repository's worktree and in a submodule too, and when a `.dev.config.json` on disk will not parse — see [Errors](#errors).

**The same rule rebuilds a lost registry.** `pithy dev` without a `.dev.config.json`, `create` and `sync` put back the blocks the `.dev.config.json` files under `.worktrees/` still pin, and they keep exactly the ones `prune` would keep. A block `prune` frees never comes back that way, and a block it keeps is never handed to somebody else. [`pithy doctor`](doctor.md) marks the same blocks with `← no worktree; pithy feature prune`, decided by the same function, so the two cannot disagree.

**It is not run for you.** Every allocation already sweeps checkouts that are gone from disk, for the price of one `stat` each. This question costs several `git` spawns and a walk of every worktree, inside a lock held on a file every project on the machine shares, some of which are not repositories. A command you chose to run is the right price for that.

Both provisioning and `destroy` are audited. The trail lands in the project's own top-level `dev` database rather than the feature's, because the feature's does not exist yet when provisioning starts and is deleted by teardown; each event names the environment it acted on.

## `--json`

One line, one object, one shape per subcommand. The `command` field is the subcommand's dotted name, matching `worker.add` and `ui.add` rather than the space-separated form the resource commands use.

```
$ pithy feature create media-cli --issue 69 --json
{"command":"feature.create","schemaVersion":1,"branch":"feature/69-media-cli","worktree":"/repo/.worktrees/69-media-cli","worktreeCreated":true,"dev":{"version":1,"branch":"feature/69-media-cli","ports":{"index":1,"base":8807,"size":20},"workers":{"api":{"port":8807,"origin":"http://localhost:8807"}}}}
```

| key | type | meaning |
|---|---|---|
| `command` | `"feature.create"` | The subcommand that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `branch` | `string` | The feature branch created or attached |
| `worktree` | `string` | The absolute worktree path |
| `worktreeCreated` | `boolean` | Whether a new worktree was created. False on an idempotent re-run over an existing one |
| `base` | `string \| null` | The ref the branch was cut from — the trunk's name, or `"HEAD"`. `null` when nothing was cut: an already-registered worktree, or a branch that already existed and was attached to |
| `behindRemote` | `number \| null` | How many commits local `main` is behind `origin/main`, or null when it is level, has no remote, or the repository has no local `main`. The branch is cut from **local** `main` either way — this reports it rather than refusing |
| `dev` | `object` | The feature's dev config — the document written to the worktree's `.dev.config.json` |
| `dev.version` | `1` | Dev-config schema version |
| `dev.branch` | `string` | The branch this config belongs to |
| `dev.ports` | `object` | The feature's reserved port block |
| `dev.ports.index` | `number` | The block's index in the machine's `<config>/dev-ports.json` registry |
| `dev.ports.base` | `number` | The first port in the block |
| `dev.ports.size` | `number` | How many ports the block spans — its Worker capacity |
| `dev.workers` | `object` | Each Worker's fixed endpoint, keyed by Worker name |
| `dev.workers.<name>.port` | `number` | The port that Worker binds locally, for the life of the feature |
| `dev.workers.<name>.origin` | `string` | The origin sibling Workers reach it at |

```
$ pithy feature sync --json
{"command":"feature.sync","schemaVersion":1,"branch":"feature/69-media-cli","block":{"block":1,"base":8807,"size":20},"dev":{…},"addedWorkers":["web"],"removedWorkers":[],"data":true}
```

| key | type | meaning |
|---|---|---|
| `command` | `"feature.sync"` | The subcommand that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `branch` | `string` | The feature branch |
| `block` | `object` | The feature's reserved port block, as the central registry holds it |
| `block.block` | `number` | The block index, 0-based |
| `block.base` | `number` | The first port in the block |
| `block.size` | `number` | How many ports the block spans |
| `dev` | `object` | The reconciled dev config, in the shape `feature.create` reports above |
| `addedWorkers` | `string[]` | Workers that gained a port on this run |
| `removedWorkers` | `string[]` | Workers that went away and released their port |
| `data` | `boolean` | Whether the backend steps ran — everything [`pithy setup`](setup.md) does but the install, together. `false` under `--skip-data`, and never anything else: one flag governs them all, so they cannot disagree |

`block` and `dev.ports` describe the same reservation from two sides — `block` is the registry's record, `dev.ports` is the worktree's copy — and they spell the index differently (`block` versus `index`) because each keeps the name its own file uses.

The payload for a feature's Cloudflare environment is [`provision.md`](provision.md)'s.

```
$ pithy feature destroy --json
{"command":"feature.destroy","schemaVersion":4,"deletedResources":[{"kind":"worker","name":"acme-f69-media-cli--api","id":"acme-f69-media-cli--api"},{"kind":"d1","name":"acme-f69-media-cli--db-d1","id":"…"}],"remote":true,"portsFreed":true,"branch":"feature/69-media-cli","worktreePruned":true,"branchDeleted":false,"manifestRead":true,"manifestPath":"/repo/.worktrees/69-media-cli/.pithy-feature.json"}
```

| key | type | meaning |
|---|---|---|
| `command` | `"feature.destroy"` | The subcommand that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `deletedResources` | `object[]` | Every Worker script and Cloudflare resource deleted, from the manifest and from the name reconcile, scripts first. Empty when nothing remained, or when the remote half was skipped |
| `deletedResources[].kind` | `"worker" \| "d1" \| "kv" \| "r2" \| "queue" \| "workflow" \| "vectorize" \| "artifacts" \| "artifacts-namespace" \| "lakehouse"` | The resource kind. `worker` is a Worker script, `workflow` a Workflow definition, `artifacts` one repo, named `<namespace>/<repo>`, `artifacts-namespace` the feature's Artifacts namespace, deleted after its repos, and `lakehouse` a stream, sink or pipeline of a `--lakehouse` feature, named by its bucket, which follows them as an `r2` |
| `deletedResources[].name` | `string` | The resource name |
| `deletedResources[].id` | `string` | The id that was deleted. A Worker script's is its name, which is all Cloudflare addresses one by |
| `remote` | `boolean` | Whether the remote teardown ran. `false` under `--local-only` |
| `portsFreed` | `boolean` | Whether the feature's port block was returned to the registry — whether there was one. `false` when the registry held no block for this branch, which is every CI runner, and a re-run of a teardown that already freed it |
| `branch` | `string` | The feature branch this run was about, canonically spelled. `--branch feature/012-x` reports `feature/12-x`: a caller that logs what it asked for and a report that says what was torn down should not be two strings |
| `manifestRead` | `boolean` | Whether the feature's own `.pithy-feature.json` was read. `false` when its worktree is not on this machine, when the directory is there and the file is not, and whenever the remote half did not run — each of which narrows the teardown to recomputed names |
| `manifestPath` | `string` | Where that manifest is — read, or merely named when `manifestRead` is `false` |
| `worktreePruned` | `boolean` | Whether a registered worktree was pruned |
| `branchDeleted` | `boolean` | Whether the feature branch was deleted. Only when it has been merged |
| `keptResources` | `object[]` | Present only when a resource could not be deleted yet: a `--lakehouse` feature's bucket, `{ kind: "r2", name, id, reason: "incomplete-upload" }`, that R2 refused because a sink left an incomplete multipart upload in it. Everything else is torn down, the `{"error":{…}}` line on stderr is `core/precondition_failed`, exit 3, and a rerun with `--branch`, from a checkout that composes the lakehouse or holds R2 permission, deletes it once R2 has aborted the upload, after a day |
| `interrupted` | `boolean` | Present and `true` only on a teardown that failed partway (#380). It says `deletedResources` is a record of what went before the failure rather than of the whole teardown, and that `portsFreed`, `worktreePruned` and `branchDeleted` are all `false` because the local half deliberately did not run — the worktree is where the re-run happens from, and the manifest naming what is left lives in it. The failure itself is the `{"error":{…}}` line on stderr, and the exit is non-zero by the failure's kind (`docs/CLI.md` §3.8) |

```
$ pithy feature prune --json
{"command":"feature.prune","schemaVersion":2,"root":"/repo","dryRun":false,"freedBlocks":[{"branch":"feature/70-old-idea","block":2,"base":8827,"size":20}]}
```

| key | type | meaning |
|---|---|---|
| `command` | `"feature.prune"` | The subcommand that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `root` | `string` | The main checkout root whose blocks were judged — the registry key they are filed under |
| `dryRun` | `boolean` | Whether this was `--dry-run`. Nothing was written when it is `true` |
| `freedBlocks` | `object[]` | The blocks freed, in port order — or under `--dry-run`, the blocks that would be. Empty when every block is held |
| `freedBlocks[].branch` | `string` | The registry key the block was filed under: a branch, or `local:<path>` for a checkout in detached HEAD |
| `freedBlocks[].block` | `number` | The block index, 0-based |
| `freedBlocks[].base` | `number` | The first port in the block |
| `freedBlocks[].size` | `number` | How many ports the block spans |
| `plan` | `object` | Present only under `--dry-run`, in the shape every `--dry-run` shares (`docs/CLI.md` §1.2): one `edit` of the machine's port registry — its absolute path, since it lives outside every project — with a change per block it would free. Empty when every block is held |

A teardown deletes real infrastructure one resource at a time, with no transaction across them. So a failure on the fourth delete still fails the command, and stdout still names the three that went: an operator finishing the teardown by hand needs the record more on that run than on the one that worked.

## Errors

Each one is a `PithyError` — the problem, then the action. Under `--json` they arrive on stderr as `{"error":{…}}`, with `exit`, `retryable` and, where the cause is known, `fix`, and the process exits by its kind — 2 for a call to fix, 3 for something to set up first, 4 to retry, 5 for a person (`docs/CLI.md` §3.8).

**A bad issue number.** Checked before the branch or worktree exists, so nothing is left behind.

```
Issue must be a number of at most 6 digits (got "sixty-nine").
Pass --issue <number>.
```

**A bad slug.**

```
Slug must be kebab-case (got "Media CLI").
Use lowercase words joined by hyphens, e.g. media-cli.
```

**A slug too long for this project.** The maximum is the least room any name the feature composes leaves, here media's `media-audio-transcribe` Workflow, at this issue. Nothing is truncated, so nothing is created.

```
Slug "project-scope-resources-and-limits" is 34 characters. Feature slugs in acme stop at 31 characters at issue 95.
Name the branch feature/95-<slug of 31 or fewer>. Feature names are never truncated.
```

**Credentials missing on `destroy`.** Refused rather than silently skipped, because the alternative leaks every resource while reporting success.

```
Cloudflare credentials are missing, so the feature's resources cannot be deleted.
Run pithy cloudflare connect, or set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN, to tear down the remote environment, or pass --local-only to remove just the worktree and its ports.
```

**The project has no name.** `pithy.config.ts`'s `name` is the first segment of every feature resource name and the only key teardown has to find them by, so it is required with no guessed fallback: a wrong guess means `destroy` computes names that match nothing, deletes nothing, and exits 0. It is `core/precondition_failed`, exit 3: the call is right and the project is missing what it depends on.

**The branch is not a feature branch.** `sync` and `destroy` derive the issue and slug from the checked-out branch, so they must be run from inside the worktree — as does `pithy provision --feature`.

```
Not on a feature branch (HEAD).
Run this from inside a feature worktree, or create one with pithy feature create.
```

**A `--branch` that is not a feature branch.** The same parser, and refused before the project config is even opened, so nothing is deleted. An issue longer than six digits is one of these: feature names reserve six, so a branch carrying more is not one this command owns.

```
Not a feature branch (not-a-feature).
Pass --branch feature/<issue>-<slug>, e.g. --branch feature/69-media-cli.
```

**A manifest belonging to another feature.** The per-entry name check is the real control; a mismatched header means the file was written for something else, and a teardown that ignored it would look like a success that removed nothing. The refusal names the feature the file belongs to, and never advises deleting it: that file is the only record of what *that* feature provisioned.

```
The feature manifest in /repo/.worktrees/69-media-cli belongs to acme-f70-other, not to acme-f69-media-cli.
Tear that feature down from its own worktree, or pass --branch feature/70-other to tear it down from here. The file is the only record of what it provisioned, so keep it until it has been.
```

**`prune` outside a git repository.** It judges blocks by the repository's branches and worktrees, and without them every block would look unused, so it refuses rather than freeing them.

```
Could not resolve the repo's git directory.
Run this from inside a git repository.
```

**`prune` in a bare repository's worktree or a submodule.** The registry files a checkout under the directory that holds its git directory. For a bare repository that is the directory the repository sits in, beside any other; for a submodule it is the superproject's `.git/modules`, the same for every submodule it has. Another repository's blocks may be filed under the same key, and their branches are not this repository's, so every one would look deleted. It refuses and names the key.

```
This checkout is in a bare repository or a submodule, whose registry key other repositories can share.
Free these blocks from each feature's worktree, where tearing the feature down releases them. `pithy feature destroy` deletes the feature's worktree, its branch and every resource it provisioned. That is a person's decision, not a fix. Prune cannot judge blocks other repositories may hold.
```

**A `.dev.config.json` that will not parse.** It sits in a directory on disk holding some block, and nobody can say which, so `prune` refuses rather than guess. Fix or delete the file.

**An illegal `--env` on `destroy`.** Validated at the flag, before any Cloudflare client is built. It is `destroy`'s flag alone: nothing else here takes one.

## Examples

Cut a feature environment from the main checkout.

```
$ pithy feature create media-cli --issue 69
Worktree /repo/.worktrees/69-media-cli.
Branch feature/69-media-cli.
api: http://localhost:8807
Local backend migrated and seeded.
A package this worktree's node_modules lacks resolves from /repo/node_modules, so a dependency change can pass here and fail on a clean install. Verify one outside the checkout:
  dir="$(mktemp -d)" && cp -R /repo/.worktrees/69-media-cli "$dir" && cd "$dir/69-media-cli"
  bun install --frozen-lockfile
  Then run your typecheck, lint and tests there.
Done.
```

Pick up a colleague's branch on your own machine, from inside the worktree.

```
$ pithy feature sync
api: http://localhost:8807 (new).
Migrated dev: 5 applied.
Generated .dev.vars for apps/api.
Seeded dev.
Done.
```

Reconcile ports after adding a Worker, and leave the backend alone.

```
$ pithy feature sync --skip-data
```

Stand up the live environment in CI, and tear it down on merge.

```
$ pithy provision --feature --json
$ pithy feature destroy --json
```

Neither leaves anything to commit: a feature's ids are written to a git-ignored file, and the provision line says so.

Tear a feature down from inside its worktree, Workers first.

```
$ pithy feature destroy
Deleted acme-f69-media-cli--api.
Deleted acme-f69-media-cli--db-d1.
Worktree pruned.
Done.
```

Remove the worktree and free its ports on a laptop with no credentials.

```
$ pithy feature destroy --local-only
Remote teardown skipped. Cloudflare resources were left in place.
Worktree pruned.
Done.
```

Free the blocks of features whose worktree and branch are both gone, from the project directory of any checkout. Look first.

```
$ pithy feature prune --dry-run
Would free 8827–8846, feature/70-old-idea.
Dry run. Nothing written.
$ pithy feature prune
Freed 8827–8846, feature/70-old-idea.
Done.
```
