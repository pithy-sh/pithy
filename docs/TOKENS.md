# Scoped Cloudflare API tokens

_The reader's version of this page is [pithy.sh/docs/core-concepts/cloudflare-tokens](https://pithy.sh/docs/core-concepts/cloudflare-tokens). This copy stays in the kit because `packages/cli/src/doctor/cloudflare.ts` sends an adopter to it by name._

`pithy token` mints the scoped, least-privilege, account-owned Cloudflare API tokens your project needs, so you never hand-craft a token in the dashboard. There are two, and only two: the one **`ci-system`** credential your CI pipeline runs under, and the one **`runtime`** credential your deployed application runs under.

**A deployed application holds one Cloudflare API token, and no more.** Every Worker of an environment that calls Cloudflare reads the same `runtime` token, through one binding. No capability can add a second.

## The bootstrap token

Everything starts from one credential. You no longer have to make it by hand.

**Sign in: `pithy cloudflare connect`.** It opens Cloudflare's consent screen in your browser and keeps a session for the directory you ran it in. The session asks for what this project's tokens carry — `ci-system` and `runtime`, in every environment — and a small base: who you are, your account and its zones, renewal without a browser, and Account API Tokens Write, so it can mint them. Nothing a capability the project does not compose would need. Cloudflare lists that one under "Sensitive scopes", switched off: turn it on before you approve. Every audit row the CLI writes under a session names the person who signed in. Registering a dashboard connection takes one: `pithy dashboard connect` records that person as who authorized it, and refuses an account token ([`commands/dashboard.md`](commands/dashboard.md)). [`commands/cloudflare.md`](commands/cloudflare.md) has the flow.

**Or set an account token:** `CLOUDFLARE_API_TOKEN` (plus `CLOUDFLARE_ACCOUNT_ID`) in `<config>/cloudflare.json` — account-scoped, outside every checkout, written by `pithy init` — or the same env vars, which overlay it per key and are how CI supplies them. CI has no browser, so CI always runs this way, under the `ci-system` token `pithy token mint` made for it. Audit rows written under an account token name the token, not a person.

A profile bound to a directory wins over the file and the environment there, and an exported credential that differs from its session is refused rather than preferred. `pithy` mints every other token from whichever credential resolves.

**Least privileges the bootstrap token needs.** At minimum **API Tokens → Edit** (account scope), so `pithy` can create, roll, and delete account-owned tokens.

**The delegation rule.** Cloudflare only lets a token create another token whose permissions it already holds. So the bootstrap token must itself hold **every permission it delegates into a minted token** — the union of your `ci-system` permissions (see below) plus API Tokens Edit. Names are resolved against your account at mint time; an unknown or missing one fails loudly, never silently mis-scoped.

**A session is held to the same rule**, against the scopes it was granted. Compose a capability, or bind a resource, that needs a permission the session was not granted, and `pithy token mint` and `pithy token rotate` refuse before Cloudflare does, naming the missing permissions. `pithy cloudflare connect` asks for them, and you approve them.

## Token names are project-scoped

A minted token is named `<project>-<env>-<profile>` — `acme-prod-ci-system`, `acme-staging-runtime`. Cloudflare's token list is account-wide and flat, so the project segment is what keeps two Pithy projects in one account from listing, rotating, and revoking each other's credentials. `pithy token list` filters its `tokens` on the `<project>-<env>-` prefix and shows no other token there. Its `superseded` list is the one exception: it also names this project's old secrets manager token, `<project>-global-secrets-manager`, by its exact name, so an upgraded project can find it and revoke it.

The store entry a token's value is written to is scoped the same way. The **variable name is not** — `CF_TOKEN_CI_SYSTEM` and `RUNTIME_CF_API_TOKEN` stay as they are, because each is a variable key or a binding name, not a name in a shared namespace.

`<project>` is `name` in the root `pithy.config.ts`. See [`NAMING.md`](NAMING.md) for the rule and its length budget.

## `ci-system` — the one CI credential

CI runs migrate and deploy in one process under one credential, so there is one CI token: `ci-system`. Its permissions are the **base** — deploy Workers, migrate remote D1, read/write the Secrets Store — **plus whatever the composed capabilities need CI to do**. You never hand-list them.

```bash
pithy token mint ci-system --env prod
```

**How you use it in CI.** CI has no Pithy config directory, and neither secret store is readable from outside a Worker — so the flow is: mint the token, read its value out, and set it as your CI system's `CLOUDFLARE_API_TOKEN` secret. This is exactly why the `dev-vars` and `ephemeral` stores exist.

- **`--store dev-vars`** (the default) writes the value to `<config>/<project>/tokens.json`, under that environment, as `CF_TOKEN_CI_SYSTEM`. **Nothing is written into the checkout, for any environment** — it used to be `.dev.vars.<env>`, which put a live production credential in a directory `npm pack` can reach. Your CI's `pithy migrate` / `pithy deploy` then run under least privilege.

  The mint prints the path. What is waiting for you there:

  ```jsonc
  // ~/.config/pithy/acme/tokens.json — mode 0600
  {
    "prod":    { "CF_TOKEN_CI_SYSTEM": "<the value>" },
    "staging": { "CF_TOKEN_CI_SYSTEM": "<the value>" }
  }
  ```

  Open it, copy the value for the environment you minted, and set it as `CLOUDFLARE_API_TOKEN` in your CI provider's secrets. That copy is the whole point of this store: **you are the reader.** No Pithy command consumes this file — it is a handoff to a person, because CI cannot read either secret store and a credential has to cross that gap somehow.

  Once CI has it, the local copy has no reader left. `pithy token forget ci-system --env prod` drops it and leaves the token live. It refuses while Cloudflare says nothing has ever used the token, because then this file may be its only copy. `pithy token revoke` drops the local copy too, since a deleted token's value has no reason to stay.
- **`--store ephemeral`** writes nothing — for a single CI job that mints and uses the token in the same step.

The value is never printed to stdout or `--json`; `dev-vars` is how you get it out to configure CI.

### Extending what CI can do

`ci-system` is not a fixed list — every composed capability contributes what it needs. A capability declares it next to its code:

```ts
// a module that seeds KV during install:
ciPermissions: ["kv:write"]
// a capability that routes inbound mail, granted on the zones holding these addresses:
inboundRouting: { addresses: ["support@help.example.com"] }
```

`ciPermissions` takes account-level keys only. A zone-level one (`routes:write`, `email:routing`, `zone:read`, `zone-settings:read`) is refused there, because on the account resource it grants nothing; it reaches `ci-system` as a zone policy instead, below.

`ci-system`'s scope is `base ∪ (every capability's ciPermissions) ∪ (what every composed binding needs)`, so adding a capability grows what the CI token *should* carry with no hand-editing of scopes. The binding half is read off the binding, not declared, so your own app's bindings count: an `r2` bucket brings R2 Write, `kv` brings KV Write, `vectorize` brings Vectorize Write (each write covers its read), a `queue` brings Queues Write, and `artifacts` brings Artifacts Write. `pithy provision` creates the bucket, namespace or queue behind each of those, a capability's provisioner creates its Vectorize index, and `pithy feature destroy` deletes every repo in a feature's Artifacts namespace and then the namespace, all under this token or your signed-in session, whose scopes come from it. `pithy feature destroy` lists the account's R2 buckets, to find a `--lakehouse` feature's bucket an earlier run had to keep, only for a project whose capabilities give a token R2 permission; a refused list reads as no buckets. A Worker reaches every one of them through its binding and needs no API token, so `runtime` gains nothing. **Applying that to a token that already exists is `pithy token rotate`** — see below: a mint rolls the value and leaves the policies where they are. A session signed in before the project bound one was not granted that permission, and `pithy cloudflare connect` asks for it, as above. Adopters override the whole set in `pithy.config.ts` (`tokens.overrides["ci-system"]`) or per run with `--permission`.

### Your declared domains, and the route CI attaches

A Worker that declares `domains` answers on a custom domain, and deploying one is **two calls**, addressed to two different scopes — and only one of them needs a grant the account policy lacks:

| Call | Endpoint scope | Grant |
|---|---|---|
| `GET`/`POST /zones/<zone>/workers/routes` — wrangler reconciles the zone's route list | zone | **Workers Routes Write**, on that zone |
| `PUT /accounts/<id>/workers/domains` — the custom domain itself | account | none beyond the account policy — Workers Scripts Write, already in `ci-system`'s base |

**This is measured, and it disagrees with Cloudflare's own page.** [Workers roles and permissions](https://developers.cloudflare.com/workers/authorization/workers/) says *"API tokens need Zone > Workers Routes > Write, scoped to each affected zone"* for routes and custom domains alike. The live suite (`accountTokensManager.integration.test.ts`, #709) watched a token carrying only the account policy attach a custom domain, and watched the same token refused on the zone's route list — so the route call is the one the zone grant is for, and it is the call every deploy of a declared domain makes.

So one zone-scoped grant unblocks the deploy. A minted token's resources are account-scoped, and the account policy every other permission rides on grants a zone-level group nothing at all — which is why every deploy of a declared domain failed.

So `ci-system` carries a second policy: Workers Routes Write, on exactly the zones your declared domains sit in, and not a group that can alter a zone. **Only that route policy is zone-limited.** The base grant is not: Workers Scripts Write attaches a custom domain on any zone in the account, which creates a proxied DNS record and a certificate for that hostname there — measured, in the table above. So `ci-system` can put a Worker on a hostname in any zone the account holds, declared or not. Keep it where you would keep a credential that can: in your CI's secret store, readable only by the jobs that deploy. If the account holds zones this project has no business touching, give the project an account of its own: no token scope draws that line.

You declare nothing extra. The zones come from `domains` in each Worker's `pithy.config.ts`, composed for the environment you are minting for, and resolved by name against your account at mint time. Two consequences worth knowing:

- **A zone that cannot be scoped fails the mint**, naming what is wrong with it. Three ways: your account does not hold it, your account holds *two* of that name, or Cloudflare is not serving it yet (`pending`, `initializing`, `moved`). That is deliberate: a token minted over any of them passes every check here and fails in CI, hours later, with an error that names a zone id and nothing else.
- **The bootstrap token needs this grant too**, by the delegation rule above: Workers Routes → Edit on those zones, alongside its account permissions. Cloudflare only lets a token create a token whose permissions it already holds, so without it the mint answers 403 — and the refusal says so by name.

A project that declares no domain mints exactly what it minted before. No new permission for a project that needs none.

**An explicit `--permission` (or a `tokens.overrides["ci-system"].permissions` in `pithy.config.ts`) means exactly what it says.** The route policy rides with the profile's *default* permission set, not with every mint — so a run that narrows the credential by hand gets the narrow credential, with no zone grant added behind your back.

**A standing `tokens.overrides[...].permissions` keeps stripping the grant**, on purpose. `pithy token list` reports that state as its own thing and tells you to change the override rather than to run a command that would honor it and produce the same token again.

**A CI token minted before this** carries no zone, and the next deploy of a custom domain fails on the route. `pithy token list --env <env>` says so and names the remedy. It reads the token's own policies for the route grant **and** the zone, so a zone-scoped permission that is not a route grant does not count as coverage; a `disabled` or `expired` token is reported as dead rather than as scoped; and when the zones or the group cannot be read it says nothing rather than guessing, and never takes the listing down with it.

### Inbound mail, and the rules CI makes

A capability that routes inbound mail through Cloudflare Email Routing declares it as `inboundRouting`, with the addresses its composition claims. `pithy support provision` routes each address on the zone that holds its domain, and every call it makes there is zone-level:

| Call | Grant |
|---|---|
| `GET /zones` — find the zone holding the address's domain | **Zone Read** (`zone:read`) |
| `GET /zones/<zone>/email/routing` and `GET /zones/<zone>/email/routing/dns` — check Email Routing is enabled for the domain | **Zone Settings Read** (`zone-settings:read`) |
| `GET`/`POST`/`PUT`/`DELETE /zones/<zone>/email/routing/rules` — read, create, update and remove the rule | **Email Routing Rules Write** (`email:routing`) |

So `ci-system` carries a third policy: those three, on exactly the zones holding the composition's inbound addresses, found by the longest active zone name each address's domain sits under, so a subdomain's address grants its parent zone. An address no zone on the account holds grants nothing and does not fail the mint: provisioning refuses to route it and says why. A project that receives no mail gets no Email Routing grant. A signed-in session asks for the same three scopes whenever a composed capability declares `inboundRouting`, with addresses or without, because a session is not scoped by zone. `pithy email` declares it with none, since its routing flags name the address, so its bounce rule is made from a session or a token you scoped yourself.

None of the three can change a zone, its DNS or its MX. Enabling Email Routing for a domain stays your act, in the Cloudflare dashboard.

### Mint rolls the value. Rotate replaces the token.

The remedy is a **rotate**, not a mint, and the difference is the whole of it:

| | What it does to the token |
|---|---|
| `pithy token mint <profile> --env <env>` | Same token, same id, **same policies**. A new secret, and nothing else changes. |
| `pithy token rotate <profile> --env <env>` | A **new** token with the profile's current policies, stored, then the old one deleted. |

So a token that predates a permission — the zone route grant, or a capability you have since composed — is re-scoped by rotate. A mint will hand you a fresh secret with the old scope and change nothing about what it may do.

```bash
pithy token rotate ci-system --env prod
```

`--keep-previous` leaves the old token alive as a grace window while a consumer picks up the new value.

**A mint over a token that is `disabled` or `expired` says so.** The value it writes is real and the token is dead, so the command names the status and points at rotate rather than printing `Done.` over a credential that fails on its first call. `--json` carries the status too.

**Mint deliberately does not re-scope.** It briefly did, and Cloudflare's token update is a full representation — so doing it meant every mint had to resend the whole token correctly, and a bug there silently cleared a hand-set expiry or IP allowlist, or re-enabled a token you had disabled. Rotate was always the operation that replaces a token; mint is the one you can rely on to change exactly one thing.

## `runtime` — the one token a deployed application holds

CI runs under one token. So does the application. `runtime` is the credential every deployed Worker of an environment reads when it calls Cloudflare — the secrets manager rotating its key, media minting an upload or reading what it served — and it is the only one.

**Its permissions are composed, never listed.** A capability declares what its Workers call Cloudflare with as `runtimePermissions`, next to its code, the way it declares `ciPermissions`:

```ts
// the secrets capability:
runtimePermissions: ["secrets:read", "secrets:write"]
// media, built from its resolved config:
runtimePermissions: ["images:write", "stream:write", "analytics:read"]
// turnstile:
runtimePermissions: ["analytics:read"]
// lakehouse, built from its lakehouses:
runtimePermissions: ["basin-sql:read", "r2:read", "pipelines:send"]
// ...and with `schedules: true` on one of them:
runtimePermissions: ["basin-sql:read", "r2:read", "pipelines:send", "basin-catalog:write", "r2:write"]
```

`runtime`'s scope is the union of every composed capability's `runtimePermissions`, each key once. A capability declares no token of its own: there is no field for one. A project composing nothing that declares runtime permissions resolves `ci-system` alone and mints no runtime token.

| Capability | `runtimePermissions` | What the Worker does with them |
|---|---|---|
| `@pithy-sh/secrets` | `secrets:read`, `secrets:write` | The manager's at-rest rotation writes the new key set back to the Secrets Store. |
| `@pithy-sh/media` | `images:write` while images are in Cloudflare Images, `stream:write` while video is in Stream, `analytics:read` while either is | Mints direct uploads, changes signing, deletes, and reads what was served. Both in R2: nothing. |
| `@pithy-sh/turnstile` | `analytics:read` | Reads a real widget's challenge outcomes, filtered by its sitekey. A test-key environment makes no call. |
| `@pithy-sh/lakehouse` | `basin-sql:read`, `r2:read`, `pipelines:send`, and `basin-catalog:write`, `r2:write` once any lakehouse declares `schedules: true` | Queries its tables through Basin SQL, and posts rows over HTTP where no stream binding reaches. A scheduled run writes its derived table, and the account purge erases a person's runs from the run log. |

**One token per environment.** `runtime` is minted into the Secrets Store at `<project>-<env>-runtime-cf-api-token` and bound into every Worker of that environment that calls Cloudflare as `RUNTIME_CF_API_TOKEN` — the secrets manager, the media host, and your app Worker. Revoking staging's leaves production reading. `pithy secrets provision` mints it for each environment, and `pithy token mint runtime --env <env>` writes the same entry under the same token name, so the two cannot leave an environment holding two.

**One token is fewer credentials, not less privilege per Worker.** `runtime` is the union, and every Worker it is bound into holds all of it. Compose secrets and media, and the manager holds Images, Stream and analytics grants it never calls, while the media host and your app Worker hold Secrets Store Write. That store is flat and account-wide: every environment's entries live in it, production's master key included. Before `runtime`, only the manager held that write. A compromised app Worker can now rewrite any entry in the account's Secrets Store, so treat app Worker code as holding the manager's authority. What the rule buys is one credential per environment to mint, rotate and revoke, and none built by hand. A feature's Workers bind no runtime token at all: nothing mints one for a feature, so branch code never holds it.

```bash
pithy token mint runtime --env prod
```

**It reads the whole account's analytics, not one environment's.** `analytics:read` is Account Analytics Read, and that is Cloudflare's grain: a staging token and a production token read the same numbers. A capability narrows what it returns itself. Media joins Stream minutes and Images requests to this environment's own assets, which live in this environment's own database, so an account-wide dataset answers for this environment and nothing else. Turnstile filters Turnstile events by the sitekey in force for this environment, so it answers for that widget and no other.

Two things to know before you mint it:

- **The minter must hold every runtime permission too.** Cloudflare refuses to delegate a permission the caller does not hold, so the bootstrap token needs the groups, or the signed-in session needs their scopes. `pithy cloudflare connect` asks for every scope the composition needs, so a session made after you add media can mint it. A session made before cannot: connect again.
- **A token that already exists needs a rotate, not a mint.** Compose media after `runtime` was minted for secrets alone, and the token lacks Images Write, Stream Write and Account Analytics Read. Compose turnstile after it, and the token lacks Account Analytics Read. A mint hands back a fresh value with the old policies. `pithy token list` reports it as missing a grant and names the rotate. Until it is rotated, an analytics read on it answers `media/analytics_forbidden` or `turnstile/analytics_forbidden`, 409, naming Account Analytics Read and the rotate that adds it.

**Lakehouse holds its query token at R2 Read unless a lakehouse opts into writing.** A Basin table's S3 credentials carry the id of the token that loads it and inherit its R2 storage level, so a query token holding R2 Write would hand R2 Write to anything that loads a table with it. Nothing in the read path writes R2. A lakehouse that declares `schedules: true` is the one opt-in: a scheduled run writes its derived table from the Worker, and the account purge erases a person's runs from the run log there, so `runtime` gains Basin Catalog Write and R2 Write. `runtime` is one token per environment, the union of every capability's needs, bound into every Worker that calls Cloudflare, so the widening is the project's, not the lakehouse's: every Worker holding the token can write R2, and every table it loads, in any lakehouse, comes with credentials that inherit R2 Write. A project keeps R2 Read only while no lakehouse in it schedules. Saved queries alone never widen it, so a run log in a lakehouse that does not schedule is erased from CI, not by the purge in the Worker, whose step completes once no run of the person's is left and fails naming the fix while any is. `ci-system` carries the write half lakehouse needs: Basin Catalog Write, Pipelines Write, Pipelines Send and R2 Write, through `ciPermissions`, and Basin SQL Read for the query `pithy lakehouse materialize` runs and the count `pithy lakehouse delete --dry-run` takes. `pithy lakehouse backfill`, and `pithy seed` for rows older than a table's `maxLateness`, write history with Basin Catalog Write and R2 Write from that same token, so the runtime token stays at R2 Read unless a lakehouse schedules.

**A sink holds a token of its own, and Cloudflare holds it, never a Worker.** A Basin sink writes its table with the token it was created with, and a signed-in session expires. So `pithy lakehouse sync` mints one account token per sink, `<project>-<env>-lakehouse-<sink>`, carrying Basin Catalog Write and R2 Write, hands it to the sink and keeps no copy. Retiring a table version deletes its sink and that token with it. Every catalog stores one more, `<project>-<env>-lakehouse-<name>-maintenance`, which compaction and snapshot expiration run with, minted once and recorded in the lockfile by id and by the Cloudflare permission groups it was minted with. It is replaced, deleted and minted afresh, only when the catalog holds no credential, the account no longer holds the recorded token, or the writer permissions now resolve to other groups. None of them is bound into a Worker, so the application still holds one token.

### Upgrading to one token

Before `runtime`, an application held up to three: the secrets manager's own token (`<project>-global-secrets-manager`, minted by `pithy secrets provision`, or `<project>-<env>-secrets`, by `pithy token mint secrets`), and the Images and Stream token `pithy media provision` stored in `media-storage-credentials`. That was the token you passed as `--api-token`, and your bootstrap `CLOUDFLARE_API_TOKEN` when you passed none. Both are superseded. Move without a gap, in this order:

1. **Mint `runtime`.** `pithy secrets provision` mints it for every environment, and redeploys each manager to read it.
2. **Deploy your app Workers on this kit.** `pithy provision --env <env>` binds `runtime` into them; then `pithy deploy`. This kit reads a bundle that still holds a token, and a Worker on the old kit cannot read one without it, so the app moves before any bundle is rewritten.
3. **Rewrite the bundles.** `pithy media provision` redeploys the media host and rewrites `media-storage-credentials` with the account id and nothing else, and `media-r2-credentials` without a token. `pithy storage provision` rewrites `storage-r2-credentials` the same way.
4. **Revoke the manager's tokens.** Nothing is revoked for you. `pithy token revoke secrets --env <env>` removes a per-environment manager token. The global one is revoked where it was made: the Cloudflare dashboard, under Manage Account → Account API Tokens. Revoke the media token there too, but only if you made it for media. If you passed no `--api-token`, it is your bootstrap token, which you keep.

`pithy token list --env <env>` names each superseded token still present, beside the tokens it lists. `pithy doctor` names each one still present once `runtime` is minted.

### R2's key pair is outside the rule

The rule is about Cloudflare API tokens a Worker calls the Cloudflare API with. R2's S3 access-key pair is not one: Cloudflare offers no API to mint it, it addresses one bucket over the S3 protocol, and a Worker reaches its bucket through a binding wherever it can. `pithy storage provision` and `pithy media provision` still take it. The bundle that stores it holds the account id, the pair and the bucket, and no Cloudflare API token: the object store signs every call with the pair. A bundle written before #728 also holds a token: the bootstrap one unless you passed another, and the one you passed was the R2 token the key pair derives from. Once your app Workers run this kit, re-run the provision to rewrite the bundle without it. Keep the token. Revoking the pair's parent breaks the pair the bundle still signs with. `pithy doctor` names each bundle still holding one once `runtime` is minted.

## Where a token is written — the store

A minted value never prints. It is written to one of:

- **`secrets-store`** — the CF Secrets Store; a Worker reads it via its binding. The destination for `runtime`. If a profile doesn't name a store, the destination comes from the token's **declared secret** in your secret registry (`defineSecretRegistry`) — the registry, not a flag, decides where a store-backed token lives (CLAUDE.md §secrets). A token can't live in the encrypted D1 store (Worker-only); declare it `cf-secrets-store`.
- **`dev-vars`** — `<config>/<project>/tokens.json`, keyed by environment, mode `0600` and outside every checkout. **A handoff to you, not to a later command.** Nothing in the CLI resolves a credential from this file: you open it, copy the value, and paste it into CI. It is the `ci-system` default for exactly that reason, and `runtime` does not belong here — that one goes to `secrets-store`, where the Worker reads it through its binding without a human in the loop. The flag name is kept because it is public.
- **`ephemeral`** — nothing is written; the value is used in-process.

Override any mint with `--store`. A flag wins over the profile default, which wins over the registry backend.

## Commands

Every command takes `--json` and `--env`, never prints a token value, and runs without a person. `forget` is the one that can ask: at a terminal, when it cannot read whether the token has been used, it confirms before dropping the local copy. A run that cannot ask drops it.

```bash
# Mint (or reuse a still-valid one) and write it to the token's store.
pithy token mint ci-system --env prod

# Redirect the store for this mint. Every mint rolls the value, so there is no --refresh.
pithy token mint ci-system --env prod --store ephemeral

# List minted tokens for an environment — ids and profiles, never values.
pithy token list --env prod

# Rotate: mint a new token, store it, delete the old one. --keep-previous holds the old one
# as a grace window while a Worker consumer picks up the new value (redeploy first).
pithy token rotate runtime --env prod --keep-previous

# Revoke: delete the profile's token for an environment, and its local copy with it.
pithy token revoke ci-system --env prod

# Forget: drop the local copy once CI has it. The token stays live.
pithy token forget ci-system --env prod
```

Minting rolls in place: the token name is a stable `(profile, env)` identity, so re-minting never orphans a token. A first mint creates the token with the profile's **current** permissions. A later one rolls the value and keeps the policies, so a permission added since — a capability's `ciPermissions` or `runtimePermissions`, or a resource the project now binds — takes effect on the next **rotate** (see above).

`pithy token list` reads each token's own policies against its profile. A token missing a group its profile names reports `grants: "missing"` and the listing names the rotate that fixes it. A `disabled` or `expired` token reports `inactive`. When the policies or the account's group ids cannot be read it reports `unknown`, and never takes the listing down with it. Every mint, rotate, and revoke, and every forget that drops a value or is refused, emits an audit event (`cloudflare/token_minted`, `…_rotated`, `…_revoked`, `…_forgotten`) through the core audit seam **when the project composes `@pithy-sh/audit`**; it is a no-op when it does not (audit stays optional — the CLI never hard-depends on it). A `forget` with nothing to drop emits nothing: no action was taken. A `forget` without credentials has no client to write its event with, so that one goes unrecorded too, and when the project composes audit it says so on stderr rather than in silence.

## Environments

Tokens are per-environment. A staging token is stored under and used only for staging; it never reaches production. Mint one per environment you deploy.
