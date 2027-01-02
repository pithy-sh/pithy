# Resource naming

_The site renders this for readers: [pithy.sh/docs/reference/naming-and-limits](https://pithy.sh/docs/reference/naming-and-limits). This page is the specification it renders — `packages/cli/src/project/namingDocs.test.ts` holds the code to it — so it stays here._

Every Cloudflare resource Pithy provisions is named by one rule.

```
<project>-<env>-<thing>
```

Kebab-case, project first, environment second. No namespace is exempt.

## Why there is a rule at all

Every Cloudflare namespace Pithy writes into is flat and account-wide: D1 databases, KV namespaces, R2 buckets, queues, Vectorize indexes, Artifacts namespaces, Worker scripts, Workflows, the Secrets Store, the API-token list. None of them can be partitioned. So the name is the partition, and the project segment is the only thing keeping two Pithy projects in one account from adopting or overwriting each other's resources.

Provisioning finds a resource by name and reuses it. Without a project segment, "find then create" means a second project silently inherits the first's database.

## The namespaces

| Namespace | Name | Example |
|---|---|---|
| D1 (`database_name`) | `<project>-<env>-<binding>` | `acme-prod-db` |
| KV (namespace title) | `<project>-<env>-<binding>` | `acme-prod-sessions` |
| R2 (`bucket_name`) | `<project>-<env>-<capability>` | `acme-prod-storage` |
| Queue (`queue`) | `<project>-<env>-<binding>` | `acme-prod-jobs` |
| Artifacts namespace | `<project>-<env>` | `acme-prod` |
| Vectorize (`index_name`) | `<project>-<env>-<capability>-<index>` | `acme-prod-vector-docs`, `acme-prod-support-messages` |
| Worker script (capability host) | `<project>-<env>-<capability>`, or `<project>-<env>-<worker>---<capability>` for [a Worker's own host](#a-workers-own-kit-hosts) | `acme-prod-email`, `acme-prod-billing---email` |
| Worker script (your own, per environment) | `<project>-<env>-<worker>` | `acme-prod-api` |
| Workflow | `<project>-<env>-<capability>-<job>`, or `<project>-<env>-<worker>---<capability>-<job>` on a Worker's own host | `acme-prod-email-send`, `acme-prod-billing---email-send` |
| Secrets Store entry | `<project>-<env>-<secret>` | `acme-prod-secrets-encryption-keys` |
| CF API token | `<project>-<env>-<profile>` | `acme-prod-ci-system` |
| Email Routing rule | `<project>-<env>-<capability>-<purpose>`, or `global` for one the project shares | `acme-prod-support-inbound`, `acme-global-email-bounce` |
| Turnstile widget | `<project>-prod-turnstile-<mode>` | `acme-prod-turnstile-visible` |

The `<thing>` segment is the **binding name** for a resource `pithy add` and `pithy upgrade` propose into your `wrangler.jsonc`, and the **capability** (plus a discriminator where it owns more than one) for a resource a capability's own `provision` command creates. Both compose through the same rule.

## Shared by default, owned when a Worker says so

**Every binding is shared by name.** Two Workers that both declare `DB` are backed by one D1, and adding a Worker costs a directory under `apps/`, not a new database.

**A Worker that lists a binding in `ownBindings` gets its own resource instead.** The list lives in that Worker's `pithy.worker.jsonc`:

```jsonc
// apps/billing/pithy.worker.jsonc
{
  "ownBindings": ["DB", "SESSIONS"]
}
```

The owned resource puts the Worker in the thing segment, joined by three hyphens:

```
<project>-<env>-<worker>---<thing>
```

`<worker>` is the `apps/<worker>` directory, never the deploy name. So `apps/billing` owning `DB` in `acme` is `acme-prod-billing---db`, beside the shared `acme-prod-db` every other Worker binds. It applies to every kind provision creates per binding: D1, KV, R2 and queues, and to the kit hosts that read them ([below](#a-workers-own-kit-hosts)). Worker code does not change; `env.DB` is still `env.DB`.

**Three hyphens keep it apart from two things.** From every shared name, because a kebab never holds a run of hyphens: `billing---db` is the Worker owning `DB`, and `billing-db` is a shared `BILLING_DB`. And from every feature, because `--` is a feature's ([below](#feature-environments)): the first `--` in an owned name is followed by a third hyphen, and a feature name's thing never starts with one, so no declared environment's name parses as a feature's.

**Only the thing is fitted, and the separator survives.** When `<worker>---<thing>` does not fit, each side keeps a head and a hash of the whole follows: `<w>---<t>-<hash>`. The project and environment stay verbatim, as everywhere else, so the [project-name cap](#the-project-name-cap) does not move.

**A `scope: "global"` binding cannot be owned.** It is one resource for the project by definition. `pithy provision`, `pithy add` and `pithy worker sync` refuse the entry, naming the binding and the capability. An entry naming no D1, KV, R2 or queue binding the Worker composes owns nothing, and `pithy provision` and `pithy doctor` say so.

### A Worker's own kit hosts

**A Worker that owns a binding a capability's host binds gets that host to itself.** Its email jobs, audit rows and every other host's work sit in its own resources, so a host shared with the other Workers would read the wrong ones. The host takes the owner in its thing segment the way an owned resource does: `apps/billing` owning `DB` and composing email has `acme-prod-billing---email`, with Workflows `acme-prod-billing---email-send` and `acme-prod-billing---email-schedule`, beside the shared `acme-prod-email` every other Worker reaches. A Worker that owns `SECRETS` has its own secrets manager the same way, `acme-prod-billing---secrets`, writing through `acme-prod-billing---secrets-write`. The shared manager binds that vault as `VAULT_BILLING` to re-seal it, and binds a Worker's own database holding an encrypted column as `<BINDING>_OF_<WORKER>`, so `DB_OF_BILLING`. A host that binds nothing the Worker owns stays shared.

On a feature branch the host is named for the feature and the owner: `<project>-f<issue>-<slug>--<worker>---<capability>`, so `acme-f12-x--billing---email`. Locally, `pithy dev` runs it as `billing---email` on a pinned port of its own.

A Worker or Workflow name is never fitted. One that does not fit is refused, naming the directory: `Shorten the apps/<worker> Worker's directory name, or take the binding out of its ownBindings.`

**A host that keys a bucket to its database's rows takes both or neither.** Storage's sweep deletes every derived object with no row in the database it reads, and audit's checkpoint keys name a tenant and a count, never the database. So a Worker that owns storage's `DB` and shares `STORAGE_BUCKET`, or owns audit's database and shares `AUDIT_CHECKPOINTS`, is refused by `pithy provision`, `pithy deploy` and `pithy dev`: `<worker> owns DB but shares STORAGE_BUCKET.`, with `Add STORAGE_BUCKET to apps/<worker>/pithy.worker.jsonc ownBindings, or take DB out.` Audit's pair is refused the other way too: a Worker that owns `AUDIT_CHECKPOINTS` and shares audit's database would put a second checkpoint and prune host on the shared chain, each keeping its tombstones in a bucket the other never reads, so it is refused with `<worker> owns AUDIT_CHECKPOINTS but shares DB.` and `Add DB to apps/<worker>/pithy.worker.jsonc ownBindings, or take AUDIT_CHECKPOINTS out.` Owning storage's bucket alone is no split, and media's bucket holds nothing keyed to a row, so media is not refused.

**A Worker's own host fills Vectorize indexes of its own.** A vector or support index holds vectors keyed to the rows of the database its host reads, so a Worker's own host binds `<project>-<env>-<worker>---vector-<index>` and `<project>-<env>-<worker>---support-messages`, created by `pithy vector provision --worker <worker>` and `pithy support provision --worker <worker>`, and a feature's are `<project>-f<issue>-<slug>--<worker>---<thing>`.

**Moving a binding between shared and owned is a repoint, and nothing moves the rows.** A stanza still pointing at the other resource is refused by `pithy provision --env` unless the run passes `--repoint`, and the old resource keeps its data ([`commands/provision.md`](commands/provision.md)). Locally, an owned D1 entry carries a top-level `database_id` of its own, so `pithy dev`, `migrate` and `seed` keep it apart from the shared one. `pithy doctor`'s `Resource names:` block reports a stanza naming anything other than what provision would compose for that Worker.

Three things are deliberately **not** on this list, because they are not Cloudflare resource names.

**Worker binding names** (`DB`, `SESSIONS`, `MEDIA_BUCKET`) never carry the project. A binding is a variable name inside your own Worker, and two projects cannot collide on it. Renaming one is a breaking change to your code for no benefit.

**Secret registry keys** (`defineSecretRegistry({ … })`) never carry the project either. For a `cf-secrets-store` secret the registry key *is* the Worker binding name and the `.dev.vars` variable name; only the store entry it resolves to is scoped.

**Table names** stay `pithy_<capability>_<table>`. They live inside one database, which is already project-scoped by the database's own name.

## Your own Worker, and the eight names it may not take

The Worker you deploy is named by **wrangler**, not by the kit: `wrangler deploy --env staging` appends the environment to the top-level `name` unless the stanza declares one. So this is the one name here the kit reads rather than composes — and `pithy init` and `pithy worker add` write it out, `<project>-<env>-<worker>`, so the read finds the kit's shape. Everything belonging to one environment then sorts together in an account listing, which is how an account is actually read and how blast radius is actually reasoned about. You compare an environment's whole set; you do not compare one app's two environments.

**A project that never declared a name keeps the one it has.** The fallback is still wrangler's `<name>-<env>`, unchanged and deliberately so: recomputing it would rename the deployed Worker of every existing adopter, and a Worker script is a name you cannot change without leaving the old one live, serving, and billing. New projects get the convention; existing ones keep theirs, and `pithy doctor` says so once, as a convention rather than a fault. `pithy provision` reads a declared name and writes one only where there is none, for the same reason.

**And that is why a worker may not be called `email`.** Under this shape `apps/email` deploys as `<project>-<env>-email` — byte-identical to the host Worker the email capability's own `provision` creates. Cloudflare's script namespace is account-flat, so a deploy replaces it silently and the capability's Workflows stop running. Every capability that ships a host Worker owns its name: `pithy init --worker`, `pithy worker add` and `pithy worker rename` refuse it, and `pithy doctor` reports an existing project that declares one. The set is read from the host registry at run time rather than written down, so a capability that ships a host later is covered the day it is registered. `email-api` is fine; the collision is with the exact name, not with a prefix.

## Two stores a name cannot reach

Cloudflare Images and Cloudflare Stream are the exception, and they need a different mechanism.

An asset in either store is keyed by an id Cloudflare mints on upload, not by a name you choose. There is nothing to put a project segment into. So ownership is carried in **metadata** instead: every asset Pithy creates is stamped `pithyProject` and `pithyEnv`, the same two keys in both stores, so one query answers "what does this project own" across them.

The stamp is applied where the asset is created — direct-upload mints and `pithy seed` alike — and it is merged last, so a caller's own metadata bag cannot displace it. A Worker reads its own project from the `PROJECT` var, stamped beside `ENVIRONMENT` in every generated `wrangler.jsonc` and in every prebuilt capability host. A Worker that cannot name its project refuses to mint rather than writing an asset nobody can attribute.

This is weaker than a name, and deliberately so: nothing stops two projects' assets sitting side by side in one account, because ids are unique and neither can adopt or overwrite the other's. What the stamp buys is attribution — knowing which app owns an asset, and being able to sweep one app's assets without touching another's.

## Why project first

The project is the ownership boundary, and every operation that has to answer "is this mine?" keys on the leading segment.

Teardown **recomputes** a name rather than scanning for it, so the project segment is what makes the recomputed name land on the resource that exists. `pithy token list` filters the account's token list on `<project>-<env>-`, so a project only ever enumerates its own credentials. The integration-test reaper deletes nothing whose name does not begin with its reserved prefix.

A hashed or truncated project segment would break all three, which is why the project is never truncated — see [every limit, per namespace](#every-limit-per-namespace).

## Why environment second

These names land in listings nobody can filter — `wrangler d1 list`, the account dashboard, the Secrets Store, the token list. All any of them offer is sort order.

Sorting by name should group a project's resources, and then that project's environments, so everything belonging to production sits together in one block. Putting the environment last scatters production through the listing, interleaved with staging and dev. That is exactly the moment someone acts on the wrong one.

## The three environments

`dev`, `staging`, `prod`. Local, test users, paid users.

**It is `prod`, not `production`.** The environment sits in the middle of every name a project composes, and it is never truncated — so every character of environment costs a character of project name, one for one. `production` is six characters longer than `prod`. That is six characters off the project-name cap for every adopter, spent on a word that says nothing `prod` does not.

**An environment stops at 7 characters** — the length of `staging`, the longest of the three. This is not a preference, it is a derivation input. Every project-name budget on this page is computed against a 7-character environment, so a longer one would retroactively shrink a cap that projects have already been accepted under, and a provisioned project cannot be renamed. `--env` is validated at the flag, before any config is loaded or any Cloudflare call is made.

An environment is lowercase, digits, and single inner hyphens, starting with a letter. It is read **verbatim, never kebab-cased** — unlike the project name. A project name is prose typed once into a config file, so `Acme Corp` is politely composed into `acme-corp`. An environment is an identifier repeated in `--env`, in `.dev.vars.<environment>`, and in a wrangler environment key; normalizing `Prod` into `prod` would make one environment answer to two spellings in some places and to one in others.

A custom environment is allowed, and held to the same two rules. `live` is fine. `eu-prod` is fine. `preprod-eu` is 10 characters and is refused. `global` is refused for a different reason: it occupies the same slot for a different purpose, and a project cannot have one set of names covering two scopes.

**An environment cannot start the way a feature does.** A feature takes the same slot with `f<issue>`, and its Worker is `<project>-f<issue>-<slug>--<worker>` with no kind suffix. Before the double hyphen (#643), an environment called `f1-demo` stamped `<project>-f1-demo-api` into its stanza, which was feature 1-demo's Worker character for character, and `pithy feature destroy` on `feature/1-demo` deleted it. `f1` met it too, through a Worker called `demo-api`. An environment whose first segment is `f` and digits is refused — `f1`, `f12-ab`, `f01` — and nothing else: `fr-1`, `f1a` and `fix` are fine, because no name composed under them can be a feature's. For the same reason `pithy provision --env` refuses a Worker name that a stanza declares, or that wrangler composes from a deploy name, inside `<project>-f<issue>-`.

**A project declares which of them it has.** `environments` in the root `pithy.config.ts`, defaulting to `["staging", "prod"]`, asked at `pithy init` with that default. It is the one answer to "what environments does this project have", and everything that iterates environments reads it: each Worker's `env.<name>` stanzas are generated from it, `pithy secrets provision` gives every declared environment a master key and a manager, and `--env` refuses one the project does not declare, naming the ones it does. `dev` is never listed — it is local, it is the top-level wrangler stanza rather than an `env.dev`, and it always exists.

The list is **ordered, least-production first**. That is the order provisioning walks, so a mistake is made in staging before it is made in prod, and the last entry is the one a `global` account-level secret is written through.

**And it is as permanent as the project name, for the same reason.** `<project>-<env>-<thing>` is recomputed on every command and stored nowhere, so changing an environment name does not rename a database — it orphans it. `pithy doctor` reports a declaration that changed after resources were provisioned under the old names, and stops there: only the adopter can say whether to restore the name or delete what it created.

## `global` in the environment slot

Some things are shared across all of a project's environments on purpose. They put the literal `global` in the environment slot rather than omitting it, so the scheme has no exception to remember.

- `<project>-global-email-suppressions` — the suppression list. "Do not email this person again" is not an environment-local fact; an address that hard-bounced in production must not be retried from staging, or the sending domain's reputation pays for the distinction.
- `<project>-global-support` — the bucket the support inbox's attachments and raw messages live in. A thread does not belong to an environment; the environments are separated by which bucket an operator binds.
- `<project>-global-email-bounce` — the bounce handler's Email Routing rule, and `<project>-global-support-inbound`, the one rule `pithy support provision`'s routing flags create. There is one such rule per zone; environments are separated by which Worker it points at, not by the rule. Without the flags, each environment's support address gets its own rule, `<project>-<env>-support-inbound`, to its own Worker.

**Two of those are Worker bindings, and they say so in code rather than in this list.** `EMAIL_SUPPRESSIONS` and `SUPPORT_BUCKET` carry `scope: "global"` in their capability's `pithy.manifest.json`, and every writer reads it: `pithy add` proposes the name, `pithy provision` creates the resource under it, `pithy worker sync` refuses to own it, `pithy doctor`'s `Resource names:` block holds each stanza to it, and the capability's own provisioner composes it through the same expression. Before that the manifest had no way to say it, so `pithy add email` wrote a *per-environment* suppression database into every stanza while `pithy email provision` created the one global one — two names for a resource defined as one, and an unsubscribe recorded through either was invisible to the other. `pithy doctor`'s `shared:` section reports a project still in that state. The other entries above are not bindings — an Email Routing rule and a Secrets Store entry are named by their own writers — so this list stays the statement of record for them.

`global` is a scope decision, not a shortcut. Anything not on a list like this one is per-environment.

## Feature environments

An ephemeral feature environment is an environment, so it occupies the environment slot:

```
<project>-f<issue>-<slug>--<binding>-<kind>
```

`pithy feature create` computes these, `provision` creates them, and `destroy` recomputes the identical strings to delete them. The worktree's manifest records them too, but it is repository content rather than a trusted record: an entry is honored only when it recomputes, which is why every segment has to be derivable from `(project, issue, slug, binding, kind)` alone. And it is trusted for its name and nothing else. The id `destroy` deletes is the one the account answers for that name, never the id the entry states, so an entry that pairs the feature's own name with production's id reaches nothing.

There is **no Worker segment**, except for a binding a Worker owns: `<project>-f<issue>-<slug>--<worker>---<binding>-<kind>`, so `apps/billing` owning `DB` on `feature/12-x` is `acme-f12-x--billing---db-d1`. Every other binding is shared by name, as it is in a declared environment ([shared by default](#shared-by-default-owned-when-a-worker-says-so)). The record names the owner, and `destroy` recomputes the owned name like any other.

A feature also deploys Workers, under `<project>-f<issue>-<slug>--<worker>`. This is the tightest shape Pithy composes, and it has its own budget — see [the feature-branch budget](#the-feature-branch-budget).

### Nothing is shared with a feature

A feature shares nothing with any other feature, with staging or production, in its own project or in another project in the same account (#643), except its rate-limit namespaces, which every feature shares and no declared environment can (below). The account and its one Secrets Store are the only containers that cannot be split; every name inside them is the feature's own. Two rules make that true of the names rather than likely:

- **Two hyphens end the slug.** `<project>-f<issue>-<slug>--<thing>`. Every other segment Pithy composes is kebab-cased, and a kebab never holds two hyphens in a row. The one run a declared environment's name can hold is an owned binding's three, and a feature's thing never starts with a hyphen, so no declared environment of any project can compose a feature's name. And the slug ends where the first double hyphen starts, so `feature/12-x` binding `PROD_DB` and `feature/12-x-prod` binding `DB` no longer name one database.
- **A project with features has no `f<digits>` segment in its name.** A feature name is read from the first `f<digits>` segment, which is the issue. `acme-f12-x`'s feature 3 on `y` and `acme`'s feature 12 on `x-f3-y` would be one string. `pithy init` refuses such a name, `pithy provision --feature` refuses to create features for an existing one, and `pithy doctor` names the segment. Its staging and production are unaffected, and nothing is renamed: a rename orphans everything already provisioned.

Together they make every feature name parse back to exactly one project, issue and slug, which is how the isolation gates check ownership: by parsing, never by prefix. The issue is read without leading zeros, so `feature/0643-foo` is `feature/643-foo`. `packages/cli/src/feature/naming.property.test.ts` holds the property over generated projects, environments and branches.

**No feature name is truncated.** A slug that does not fit every name its feature composes is refused, by `pithy feature create` before a branch exists and by `pithy provision --feature` before anything is created, and the refusal names the longest slug the project takes at that issue: `Slug "add-search-import" is 17 characters. Feature slugs in <project> stop at 5 characters at issue 123456.` A truncated slug was a short hash, and a hash is a slug some sibling can have whole: `feature/12-login` used to own `feature/12-c`'s names, and two long slugs of one issue composed one database. So ownership is an exact parse of project, issue and slug, with nothing fitted to accept. The maximum is the least room any name leaves: every resource, Worker, kit host, Workflow, store entry and index the composed capabilities name. See [the feature-branch budget](#the-feature-branch-budget).

**A rate limiter's `namespace_id` is derived from the project's name, the environment, the Worker's `apps/` directory and the binding.** Cloudflare keys a limiter's counters by that id across the whole account, so two apps, two Workers or two environments holding one id would count together. The kit hashes the four into an integer from 10000 through 999999999, and the same four always give the same one. Two different limiters landing on one id is very unlikely, not impossible. An id already in `wrangler.jsonc` is kept, and `pithy doctor` names one that differs. The one command that changes an id is `pithy worker rename`, and only an id derived for the old name.

A new `env.<name>` stanza starts as a copy of the top level's limiters. A copied id that is exactly the one derived for the top level becomes the new environment's own. Any other id is copied as it is, so the two environments count together until you change one, and `pithy doctor` names it where the kit wrote the limiter.

**Rate-limit namespaces are the one thing features share, and only with each other.** A feature binds an integer from 1000000000 through 1999999999, a range **no project running this kit may declare**, in any Worker or stanza: `pithy provision` for every environment and `pithy deploy` refuse one, and `pithy doctor` reports it, whether or not the project ever provisions a feature. The id is read as the integer it spells, so `"01031275746"` is `1031275746` and is refused too. So a feature never shares a limiter with staging or production.

Each limiter's feature namespace is fixed: its declared `namespace_id` plus 1000000000, so `48210377` is `1048210377` in every feature. An offset cannot collide, so two limiters with different ids never merge, and two Workers bound to one namespace in production share one in every feature. A limiter whose namespace cannot be offset into the range is refused by `pithy provision --feature` before anything is created: one with no `namespace_id`, one not spelled in decimal digits, or one outside 1 through 999999999. Such an id is valid in staging and production; a feature needs one below 1000000000. Nothing is allocated, recorded or released, and nothing account-wide is created for rate limiting.

## Where `<project>` comes from

The `name` field in the **root** `pithy.config.ts`. Nothing else.

It is resolved by `requireProjectName`, which throws when it is missing. It is never guessed. The guessing resolver exists for display purposes and falls back to the alphabetically-first Worker and then the directory basename — good enough to print, catastrophic to provision under, because teardown would later compute names matching nothing, delete nothing, and exit 0.

The value is kebab-cased before it is used, so `Acme Backend` and `acme-backend` are the same project.

**A project name starts with a letter and holds only lowercase letters, digits, and single hyphens** — the shape a Cloudflare Worker script name requires, checked against the kebab-cased form. `Acme Corp` is fine. `2026-launch` is not, and neither is a directory named `2026-launch` that `pithy init` would otherwise take its default from.

**It also stops at 26 characters.** Charset and length are one rule with one home, because they fail the same way; the number is derived in [the project-name cap](#the-project-name-cap).

The rule is enforced where the name is minted and again every time it is read, so a name that cannot become a Worker script name is refused before anything is provisioned rather than at the first host deploy — which would leave the project half-built under names it can never finish using.

## It is effectively immutable

Once anything is provisioned, the project name is a contract.

Change it and every subsequent command computes names that do not exist. Provisioning quietly builds a parallel set beside the running one. Teardown finds nothing and reports success. The original D1, KV, buckets, and Worker scripts keep running and keep billing, and nothing in the toolchain refers to them any more.

Two guards exist, and neither of them is an undo.

`pithy doctor` reports a `Project name:` line. It compares the configured name against the resource names this project's own `apps/*/wrangler.jsonc` declare — and it never treats a name's *shape* as evidence. `<app>-<env>-<resource>` is the ordinary Cloudflare convention, so a database you named that way years before you found Pithy looks exactly like one Pithy would have made. Reporting it as an orphan, on the adoption path, and suggesting you delete it, is not a diagnostic. Two things establish a fault, and nothing else does:

- **Drift** — the wiring contradicts the config *wholesale*: every name it declares leads with one and the same other project, and the configured name appears nowhere. The project name is one string, so a rename moves every derived name at once; that signature is checkable from your files alone. It says the two sources of truth in your repo disagree, not that anything is orphaned. Fix it by renaming the project to match the resources, or the resources to match the project.
- **Orphaned** — proven, by Pithy's own `pithy_migrations_owner` stamp on the database: `pithy migrate` recorded a *different* project on a database your wiring still binds. Pithy made it, under that name. The remedy is to rename the project back or move the data onto resources this project owns. Doctor never tells you to delete anything — it can prove one database's provenance, not a list's.

Both fail the exit code, so CI gates on them. A lone foreign name, a mix of names, or two unrelated foreign projects do not: none of those is something a rename can produce, and none of them is proven.

Its evidence is your wiring plus that stamp, never a scan of the account — deliberately, because a resource carrying a *neighboring* project's segment is the neighbor, not an orphan. The costs: it sees only what `wrangler.jsonc` names (D1 databases and R2 buckets), so an orphaned KV namespace (wrangler records no title), Worker script, Secrets Store entry, or API token is invisible to it; and the stamp covers only databases Pithy has migrated, which is why the wholesale check remains beside it.

`pithy migrate` stamps the project into a `pithy_migrations_owner` row beside the migration ledger, and refuses to write to a database another project owns. Every database in the run is claimed before any of them is written to, so a foreign database aborts the run rather than being found halfway through. Nothing clears the stamp; handing a database to another project means dropping that table by hand.

The stamp is not `migrate`'s alone. Every command that writes to a database claims it the same way — `pithy add`, `pithy remove --drop`, `pithy upgrade --migrate`, `pithy seed --redo`, and the `pithy feature` steps — because they all run through one claim, and that claim refuses a run with no project name. Which is also why those commands need `name` set: a database nobody stamped is a database any project can later adopt.

If you must rename, treat it as a migration you perform: move the data, delete the old resources, then change the name.

## Every limit, per namespace

Cloudflare's limits differ by namespace, and they differ a lot. Pithy holds each one separately.

| Namespace | Cap | Cloudflare's rule | Room for `<thing>` at a 12-character project in `staging` | Too long | Whose cap |
|---|---|---|---|---|---|
| Workflow | 64 | 64 characters. `^[a-zA-Z0-9_][a-zA-Z0-9-_]*$` | 43 — though a `<capability>-<job>` stops at 22 for a separate reason, below | Refused | Cloudflare |
| Worker script | 63 | 255 in general, **63 once workers.dev is on**. Alphanumeric and dashes, no leading or trailing dash | 42 | Refused | Cloudflare |
| R2 bucket | 63 | 3 to 63 characters. Lowercase, digits, hyphens; must start **and** end alphanumeric | 42 | Truncated | Cloudflare |
| Vectorize index | 64 | 64 bytes. `^([a-z]+[a-z0-9_-]*[a-z0-9]+)$` — must start with a letter | 43 | Refused | Cloudflare |
| Queue | 63 | 1 to 63 characters. Lowercase letters, digits and dashes; must start **and** end with a letter or number | 42 | Truncated | Cloudflare |
| KV namespace title | 512 | 512 characters, and no pattern at all. Spaces and mixed case are accepted | 491 | Truncated | Cloudflare |
| D1 database | 128 | **No documented length cap.** Charset only: `^[a-zA-Z0-9][a-zA-Z0-9_-]*$` | 107 | Truncated | Pithy |
| Secrets Store entry | 128 | **No documented length cap.** "Cannot contain spaces"; wrangler enforces `[A-z0-9-_]+` | 107 | Truncated | Pithy |
| Cloudflare API token | 128 | **No documented cap.** A free-text label | 107 | Truncated | Pithy |
| Artifacts namespace | 63 | 2 to 63 characters. Starts with a letter or digit; then letters, digits, `.`, `_` and `-` | None. It is `<project>-<env>` and has no `<thing>`; a feature's is `<project>-f<issue>-<slug>--artifacts` | Truncated, and never long enough to be | Cloudflare |
| Artifacts repo | 63 | **No documented length cap.** Charset only, the namespace's: starts with a letter or digit; then letters, digits, `.`, `_` and `-` | None. Pithy does not compose it: a repo is a UUID, or a name the adopter supplies | Refused | Pithy, mirroring the namespace's 63 |

Sources, all verified 2026-07-31: the [Workflows limits page](https://developers.cloudflare.com/workflows/reference/limits/), Cloudflare's OpenAPI schema (`maxLength: 64`) and wrangler's `MAX_WORKFLOW_NAME_LENGTH`; [workers.dev subdomains](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/); [creating R2 buckets](https://developers.cloudflare.com/r2/buckets/create-buckets/); [Vectorize limits](https://developers.cloudflare.com/vectorize/platform/limits/); the OpenAPI schema's `workers-kv_namespace_title.maxLength` and `d1_database-name.pattern`; [managing Secrets Store secrets](https://developers.cloudflare.com/secrets-store/manage-secrets/). The queue row was verified 2026-10-18 against [Queues · Get started](https://developers.cloudflare.com/queues/get-started/), and both Artifacts rows the same day against [Artifacts · Limits](https://developers.cloudflare.com/artifacts/platform/limits/).

**Read the last column.** Four of these caps are ours, not Cloudflare's. D1 database names, Secrets Store entry names, API token labels and Artifacts repo names have no published length limit, and no published limit is not the same as no limit — a name is read by humans in listings that cannot be filtered, echoed in CLI output, and pasted into wrangler configs, so it needs an end. Pithy stops the first three at **128 characters**: twice the longest cap Cloudflare does publish, and roughly twice the longest name Pithy can compose today. An Artifacts repo stops at **63**, mirroring the namespace's cap rather than inventing a second number. If Cloudflare ever documents a real number for one of these, that number replaces ours.

Pithy used to hold **63** against all eight, justified as "R2's cap". That is true of R2 and of nothing else. It cut a KV title at an eighth of its allowance, and it truncated D1 databases, secret entries, and token labels against limits that do not exist. On a 30-character project — legal then, when the cap was looser — the master key's entry came out as `secrets-encryp-91c2e9`, hashed for nothing.

### Refused, or truncated

Which one a namespace gets is not a style choice. It follows from whether the name is a durable address.

**Refused** where renaming orphans something. A Workflow name is the address of every instance running under it. A Worker script name is the address of the deployment and of every `service` binding pointing at it. A Vectorize index name is the address of vectors that cannot be re-embedded for free. In all three, a build error naming the limit is strictly better than a silent rename. An Artifacts repo name is refused for a fourth reason: it is the name somebody chose, it is in every clone URL, and a name somebody chose is never silently shortened.

**Truncated** where Pithy recomputes the name from the same inputs on every command — D1, KV, R2, queues, Artifacts namespaces, secret entries, tokens. Truncation is deterministic and hash-disambiguated, so `provision` and `destroy` still agree on the string, and a long binding name does not fail a CI run.

**Except in a feature's names, where nothing is truncated (#643).** A feature name is refused whole when it does not fit, in every namespace. A fitted slug is a short hash, and one branch's hash can be another branch's whole slug.

**Only `<thing>` is ever shortened.** When it does not fit, it becomes a truncated head plus a short stable hash — `media-bucket` at a budget of 8 becomes `m-f4aeb8`. The hash is derived from the segment alone, so two commands computing the same name agree without storing it anywhere.

**`<project>` and `<env>` are always verbatim.** A hashed project segment would let two long project names share a prefix, and `pithy token list` filters the account's tokens on exactly that prefix — a collision there means one project enumerating and revoking another's credentials. If the project and environment alone overflow a budget, the name is refused with the limit named, never quietly hashed into something ambiguous.

## The project-name cap

**A project name stops at 26 characters.** Lowercase letters, digits, and single inner hyphens, starting with a letter, checked against the kebab-cased form.

The number is derived, not chosen, and it comes from the smaller of two shapes. A project name is the head of every name the project will ever compose, so it has to survive the worst of them.

The first shape is a Workflow, the longest per-environment name.

```
   64   a Workflow name
 -  1   the hyphen before the environment
 -  7   the longest environment, `staging`
 -  1   the hyphen before the tail
 - 22   the longest <capability>-<job>, `media-audio-transcribe`
 ----
 = 33
```

The second is a feature resource, the tightest shape of all.

```
   63   an R2 bucket name
 -  2   `-f`
 -  6   the issue number, at 6 digits — `f999999`
 - 12   `-` plus a slug still legible at 11 characters
 - 14   `--` plus a binding kept whole at 12 characters
 -  3   `-` plus the kind, `d1` | `kv` | `r2` | `q`
 ----
 = 26
```

The double hyphen after the slug (#643) took its character from the slug's legible minimum, which was 12, so every project name already accepted still is.

The cap is the minimum: **26**. The feature shape is the binding one, and it used to be invisible — the cap was derived from the Workflow alone, so a project comfortably inside 33 could still compose a feature bucket whose slug had been hashed down to nothing.

The 22-character `<capability>-<job>` in the first derivation is the longest any Pithy capability declares today (`media-audio-transcribe`). A capability that would exceed it fails at its own name rather than shortening every existing adopter's project name, which is a change that cannot be made after the fact.

**Why the cap lives on the project name rather than on each composed name.** Without it, the refusal lands at the first `pithy <capability> provision` — by which point `pithy add` has created real buckets and databases under a name that happened to fit *their* budget. The project is half-provisioned, and the only remedy is a rename, which orphans everything already made. Capped here, `pithy init` refuses it before anything is written.

Practically: aim for 8 to 16 characters. That leaves a comfortable slug on every feature branch and never comes near a Workflow limit.

## The feature-branch budget

This is the tightest shape Pithy composes, so it is worth the arithmetic.

```
<project>-f<issue>-<slug>--<binding>-<kind>
```

Held to R2's 63 — the strictest of the kinds a feature provisions, and a queue's cap too — so one shape is legal for the bucket, the database, the KV namespace and the queue alike. Six literal characters (`-`, `f`, and four more hyphens) plus a kind of at most two characters is 8, which leaves 55 to divide. A queue's kind is `q`, not `queue`: three more characters there would come out of every project name.

```
project + issue + slug + binding = 55
```

The issue number is reserved **6 digits** — `f999999`, just under a million open issues in one repository, which nothing this toolkit serves is going to exhaust. Every digit reserved here costs one character of every project name, so it is six rather than seven. At the worst case the slug gets `49 - project - binding`.

Here is what that leaves the slug, the longest a feature is allowed, at a 6-digit issue.

| Project name | `DB` (2) | `SESSIONS` (8) | `MEDIA_BUCKET` (12) | `EMAIL_SUPPRESSIONS` (18) |
|---|---|---|---|---|
| 4 | 43 | 37 | 33 | 27 |
| 8 | 39 | 33 | 29 | 23 |
| 12 | 35 | 29 | 25 | 19 |
| 16 | 31 | 25 | 21 | 15 |
| 20 | 27 | 21 | 17 | 11 |
| 26 | 21 | 15 | 11 | 5 |

Read the last row against the derivation above: at the maximum project name, a 12-character binding leaves exactly 11 characters of slug. That is where the cap comes from.

A real issue number is rarely six digits, and every digit you do not use comes straight back to the slug. Issue 95 on a 12-character project with a `DB` binding gets 39 slug characters, not 35.

```
acme-f95-project-scope-resources--db-r2
```

**A slug over budget is refused, not shortened (#643).** `acme-backend-platform` at issue 999999 has 10 characters for a slug beside `EMAIL_SUPPRESSIONS`, so `feature/999999-project-scope-resources` is refused at `pithy feature create`, naming the 10. It used to become `pro-c37741`, and a hash is a slug another branch can have whole. The table is the resource shape only: the budget is the least room any name the feature composes leaves, and a Workflow such as `media-audio-transcribe`, in a Workflow's 64, is usually as tight as `EMAIL_SUPPRESSIONS`.

**An owned binding is a longer shape, and only a project that owns one pays for it.** `<worker>---` sits before the binding, so the slug budget of a project that declares `ownBindings` counts every owned name too. A project that owns nothing keeps the table above.

**The guidance that falls out of it.** Keep the branch slug to roughly 20 characters — `feature/95-project-scope` rather than `feature/95-project-scope-resources-and-limits`. Only the part after the issue number becomes the slug. The refusal says the maximum, so a slug that fits is one rename away.

A feature's **Worker scripts** share the head and drop the kind: `<project>-f<issue>-<slug>--<worker>`, held to the Worker script rule of 63. A Worker directory whose name leaves no room for the slug is refused too, naming the directory.

`<worker>` is the `apps/<worker>` directory, not the deploy name. `pithy init replay --worker board` deploys `apps/board` as `replay-board`, and its feature Worker is `replay-f69-demo--board` — the project once. Until #587 it was composed from the deploy name, `replay-f69-demo-replay-board`, spending the project twice out of the 63.

`pithy feature destroy` looks for both shapes (#592), so a feature deployed before that change — and redeployed since, under both names — has both removed. Both are exact names, recomputed from the Worker's directory and its deploy name. A third name some features deployed under before #592, wrangler's `<script>-feature`, carries no feature identity and is shared by every branch that deployed it, so no teardown looks for it; [`feature.md`](commands/feature.md) says how to remove it.

## The `pithy-int-` reservation

`pithy-int-` is reserved for Pithy's own live integration tests, on any account.

Everything a live test creates begins with it. The test-debris reaper deletes nothing that does not. `pithy init` refuses a project name that would land inside the reservation, so the two sets can never overlap — which is what makes automatic reaping safe in both directions.

It is deliberately narrower than the product's own `pithy` prefix. A project may legitimately be called `pithy-app`, and its resources are real. `pithy-int-…` is debris by definition.

## One project, or two?

**Do these apps share users or data? Then it is one project with more Workers, not two projects.**

Two apps often should share. Two projects never can.

A project carries one migration registry and one upgrade cadence. Two projects therefore carry two of each, and `pithy migrate` in one applies schema the other has never heard of. There is no supported way to point them at the same database — the ownership stamp exists specifically to stop it — and no way to share a session KV, a user table, or a signing key across the boundary.

Within a project, **a binding is shared by name unless a Worker owns it.** Two Workers that both declare `DB` are backed by one D1, and a Worker that lists `DB` in `ownBindings` gets its own ([shared by default](#shared-by-default-owned-when-a-worker-says-so)). Adding a Worker costs you a directory under `apps/`.

So the split is about data, not about deployment. A marketing site and an API that both authenticate the same users are one project. Two products that happen to belong to the same company, sharing nothing, are two projects — and this naming scheme is what lets them sit in one Cloudflare account without touching each other.

## Inbound email is the one open question

Inbound mail — bounce and complaint handling in `@pithy-sh/email`, the support inbox in `@pithy-sh/support` — arrives through Cloudflare Email Routing, and **enabling Email Routing for a domain takes over that domain's MX.** So it is never enabled on an apex that carries real mail. Every inbound address sits on a subdomain (`bounce.example.com`, `help.example.com`), and a subdomain is usually not a zone of its own: its Email Routing is set up on the parent zone (`example.com`, under Email Routing's Subdomains settings), and that zone is where its rules live. `pithy support provision` finds it as the account's zone whose name is the longest suffix of the address's domain; `docs/commands/support.md` has the detail.

The per-project topology follows from that: **one inbound subdomain per project**, with that project's own routing rules (`<project>-global-email-bounce`, and `<project>-<env>-support-inbound` per environment) pointing at that project's own Workers. The alternative — one inbound Worker serving several projects — would need a D1 binding into every one of their databases, which is precisely the cross-project coupling this whole scheme exists to prevent, aimed at the most sensitive capability.

**This topology is unverified.** It rests on an assumption nobody has exercised against a live account: that two sibling subdomains on one parent zone, both with Email Routing enabled, each with rules pointing at a different Worker, operate independently. Issue [#47](https://github.com/pithy-sh/pithy/issues/47) carries that check and is open. If sibling subdomains do not work that way, multi-project inbound mail is unsupported and this section needs a carve-out rather than an adopter discovering it.

Single-project inbound is not affected. The open question is only what happens when a second project wants its own inbox in the same account.
