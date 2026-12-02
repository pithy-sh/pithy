# Releasing

How a Pithy release is cut, what has to exist on npm before the first one, and how a release becomes data the dashboard can answer questions from.

Two audiences. **Setup** is done once, by the person who owns the npm organization. **Cutting a release** is the loop after that, and it is two commands.

## The shape of it

A release is started by hand. There is no push trigger — `.github/workflows/release.yml` runs on `workflow_dispatch` only, the same deliberateness `ci.yml` applies to `main`.

```
snapshot -> changeset version -> build -> restamp kit contract -> build records -> commit -> publish & tag -> push -> move release -> report
```

The order matters and is not rearrangeable. `changeset version` **consumes and deletes** the changeset files, and the release notes live nowhere else until it has written the CHANGELOGs; the new versions do not exist until it has run. So the release records are collected around it — never reconstructed afterwards.

**The version commit comes before the publish, and is pushed after it.** `changeset publish` tags `HEAD`, so committing first is what puts every `<package>@<version>` tag on the commit that carries that version. Through 0.14.0 the commit came after, and every tag named the commit before the bump. The commit stays on the runner until the publish has succeeded, so `main` never claims a release that did not happen.

## Setup, once

### 1. The npm organization

Create the `pithy-sh` organization at [npmjs.com/org/create](https://www.npmjs.com/org/create). The scope has to match the package names exactly — every package but one is `@pithy-sh/<name>`, so the org is `pithy-sh`. The one is `kysely-basin`, unscoped to follow the `kysely-<target>` naming of Kysely dialects, so it sits outside the org and its npm settings are its own.

**Turn on two-factor authentication for your own account first.** `npm trust` in step 5 refuses to run without it, and org-level publishing settings are unavailable without it.

The `Free` plan publishes unlimited public packages. Nothing here needs a paid plan.

### 2. Know what will ship

Before anything is published, see what a release would produce. This needs no npm account and changes nothing:

```bash
GITHUB_TOKEN=$(gh auth token) bun run release:local -- --dry-run
```

It versions the packages, builds them, packs every tarball and holds it to what an adopter must receive, prints one line each, and restores the tree. The build and the packing are why it takes a minute or two rather than seconds — and they are the point: a dry run that skipped them would tell you the plan and nothing about the artifact.

Read that list carefully — **a version, once published, is permanent.** npm allows unpublishing only within 72 hours, and a name-plus-version can never be reused afterwards.

### 3. The first publish, which cannot use CI

This is the one awkward step, and it is npm's constraint rather than ours.

Trusted publishing is configured **per package, on a package that already exists**. A package that has never been published has no settings page to attach a trusted publisher to, and `npm trust` refuses for the same reason. So the very first version of every package has to be published some other way, and after that CI takes over permanently.

`bun run release:local` is that step. It runs the identical sequence the workflow runs, against `npm login`'s two-hour session rather than a stored token — nothing outlives the afternoon, and there is no credential to rotate or leak.

```bash
npm login                                                       # a 2-hour session, not a stored token
GITHUB_TOKEN=$(gh auth token) bun run release:local -- --dry-run # see it; changes nothing
GITHUB_TOKEN=$(gh auth token) bun run release:local              # publish it
```

The dry run versions the packages, builds them, packs each one through the same gate CI runs, prints one line per package, and then **puts the tree back exactly as it was** — manifests, changesets, generated changelogs and all. (`dist/` is gitignored, so the build it just made stays; that is what the real run publishes.) The real run prints the same plan and stops for a typed `yes` before it publishes anything.

**The build is after the version bump, and that order is load-bearing.** Both halves of the bump are build inputs — Changesets rewrites every `package.json`, and the root `version` script chains `stampVersions.ts`, which rewrites each capability's `src/version.generated.ts`. Built before them, `dist/version.generated.js` reports the version this release *replaces* to every customer reading `GET /control-plane/manifest`. `verify-published` refuses a tarball whose stamp disagrees with the version being published, which is how the order is held rather than remembered — see `#575`.

The same stamp sets every Claude Code plugin's `plugin.json` version to `@pithy-sh/cli`'s, and the kit's contract documents, `docs/openapi.generated.json` and `docs/asyncapi.generated.json`, are regenerated straight after the build with `bun run kit-contract`. Their `info.version` is the CLI's, and they are composed from every package's `dist`, so the command runs after the build and lands in the version commit. Every pull request already keeps the routes and frames in them current; at release it only ever moves the version.

It refuses to start on a checkout that is not ready, and reports every reason at once: not on `main`, anything uncommitted, behind `origin/main`, nobody logged in to npm, no `GITHUB_TOKEN`, no changesets. A dry run is held to less, because it publishes nothing — it needs only a clean tree, a token, and something to release.

**That first release publishes without provenance.** Provenance is generated from a CI build's OIDC identity, so a laptop cannot produce one. `0.1.0` will carry no attestation and every release after it will. That is the whole cost of the bootstrap.

**The repository must be public before a release with provenance.** npm refuses to verify a sigstore bundle from a private source repository — `E422 … Unsupported GitHub Actions source repository visibility: "private"` — and the workflow sets `NPM_CONFIG_PROVENANCE=true`, so the publish fails outright rather than quietly skipping the attestation. It fails cleanly: nothing publishes, nothing is pushed, and the version bump is never committed.

The claim is captured when the **run is created**, not when the publish step executes, so flipping the repository to public mid-run does not rescue that run. Flip first, then trigger.

`GITHUB_TOKEN` is needed for `changeset version`, not for publishing: `@changesets/changelog-github` calls the GitHub API to attribute each changeset, and the command exits 1 without it.

### 4. Protect the release environment

**Do this before step 5, and do not skip it.** An npm trusted publisher matches on repository and workflow **filename**. It has no branch field — and `workflow_dispatch` runs the workflow definition from whichever ref the dispatcher names. Without an environment, anyone able to push a branch could run a rewritten `release.yml` from it and publish every `@pithy-sh/*` package, with genuine provenance attestations that make the result look *more* trustworthy.

The GitHub environment is what pins the ref, because GitHub evaluates its deployment-branch rule against the ref actually executing.

1. Repository **Settings → Environments → New environment**, named exactly `npm-publish`.
2. Under **Deployment branches and tags**, choose *Selected branches and tags* and add a rule for `main`.
3. Optionally add yourself under **Required reviewers**, which makes every release wait for one click.

The workflow already declares `environment: npm-publish` on its `release` job.

### 5. Attach trusted publishers

Now that the packages exist, point each one at this workflow. Requires npm **11.15.0 or later** and 2FA on your account.

```bash
npm install -g npm@latest

for pkg in artifacts audit auth cli cloudflare consent core email i18n leaderboard \
           ledger matchmaking media multiplayer organization payments rating \
           secrets storage support testers turnstile ui-core ui-react \
           ui-react-native vector vite; do
  npm trust github "@pithy-sh/$pkg" \
    --repo pithy-sh/pithy \
    --file release.yml \
    --env npm-publish \
    --allow-publish \
    --yes
  sleep 2   # npm rate-limits this endpoint
done

npm trust list @pithy-sh/core   # confirm one landed
```

`--file` is the workflow **filename only**, not a path. It must stay `release.yml`: renaming the workflow breaks publishing for every package until every trust is re-pointed.

**A package added later needs its own trust, and until it has one CI cannot cut a release at all** — `changeset publish` publishes the set or fails. `@pithy-sh/organization` was the first to arrive after setup, which is why its first version was cut from a laptop: there was no package for a publisher to attach to. `@pithy-sh/artifacts` was the second. `@pithy-sh/consent`, `@pithy-sh/ui-core`, `@pithy-sh/ui-react-native`, `kysely-basin`, `@pithy-sh/basin` and `@pithy-sh/lakehouse` take the same two steps before the first release that carries them. Once a package exists, run the one-package form and the loop above is whole again:

```bash
npm trust github "@pithy-sh/organization" \
  --repo pithy-sh/pithy --file release.yml --env npm-publish --allow-publish --yes
npm trust list @pithy-sh/organization
```

It needs 2FA, so it is a person's step and not a script's. Set the new package's publishing access to **"Require two-factor authentication and disallow tokens"** on npm as well, or it is the one package in the scope still publishable with a token.

`--env npm-publish` is what makes step 4 load-bearing — it tells npm to verify the environment claim, so a run from any other ref is refused even though the repository and filename match.

Then, on npm, set each package's publishing access to **"Require two-factor authentication and disallow tokens."** That closes token-based publishing entirely while leaving trusted publishing working — after this, the only thing that can publish `@pithy-sh/*` and `kysely-basin` is this repository's release workflow, from `main`.

### 6. GitHub

**No npm secret of any kind.** No `NPM_TOKEN`. The workflow declares:

```yaml
permissions:
  contents: read    # the job pushes as the deploy key, never as GITHUB_TOKEN
  id-token: write   # npm trusted publishing (OIDC) and provenance
```

`id-token: write` lets the job mint a short-lived OIDC token that npm exchanges for publish rights. It grants no access to anything else. `GITHUB_TOKEN`, which GitHub provides to every run, only reads.

**The push needs a deploy key.** `main`'s ruleset (`.github/rulesets/main.json`) requires a pull request, and lets only repository admins and deploy keys past it. `GITHUB_TOKEN` is neither, and GitHub will not take GitHub Actions as a bypass actor. So the release job pushes the version commit, its tags and `release` over SSH as a deploy key. The key is read only in the two steps that push, and deleted when each exits: unlike the job's OIDC tokens it does not expire, so it is never on disk while `bun install`, the build, the publish or the commit hooks run third-party code. Setting one up, once:

1. The `pithy-sh` organization must allow deploy keys. An org owner, with a token carrying `admin:org` (`gh auth refresh -s admin:org`): `gh api -X PATCH orgs/pithy-sh -F deploy_keys_enabled_for_repositories=true`.
2. Make the key, add it, store it, and delete the local copy:
   ```bash
   ssh-keygen -t ed25519 -N '' -C 'pithy-sh/pithy release workflow' -f ~/release_key
   gh repo deploy-key add ~/release_key.pub -R pithy-sh/pithy --allow-write --title 'release workflow'
   gh secret set RELEASE_DEPLOY_KEY -R pithy-sh/pithy --env npm-publish < ~/release_key
   rm ~/release_key ~/release_key.pub
   ```

The secret lives in `npm-publish`, which admits only `main`, so a run from any other branch cannot read it. **Keep it the only write-enabled deploy key on the repository.** The ruleset's `DeployKey` bypass admits every one of them, not this one by name. A lost or leaked key is replaced the same way: delete it (`gh repo deploy-key delete <id>`), then run step 2 again. Nothing else names it.

## Cutting a release, after setup

```bash
gh workflow run release.yml -f dry_run=true    # see what would ship
gh workflow run release.yml                    # ship it
```

That is the whole loop. The job runs the full gates (Biome, license headers, docs catalog, CLI pack, typecheck, tests, build), versions, publishes, tags, pushes the version commit to `main`, moves `release` to it, and reports the release.

Anything already on the registry is skipped, so a re-run publishes only what is missing — in principle. In practice a plain re-run cannot reach that step: `changeset version` runs first and exits 1 with no changesets to apply, which is exactly what a completed release leaves behind. Nothing has needed the recovery yet; when something does, the workflow will need a way to skip versioning and publish alone.

**A publish is accepted and readable at different moments, and the gap is longer than it looks.** On 2026-09-10 twenty packages were readable within a minute of `changeset publish` reporting them and `@pithy-sh/core` took six. For those six minutes its packument showed the *previous* `latest`, the *previous* `modified` — three days old, beside siblings minutes old — and no `time` entry for the new version. **None of that is evidence the publish failed.** A write that has not committed leaves the old record entirely in place; it never appears partially or at an intermediate timestamp, and the `time` key arrives with the commit rather than before it. npm also keeps a `time` entry after an unpublish, so an absent key is not proof a version was never accepted either.

That combination is convincing and wrong, and it has now produced four separate conclusions that a publish failed when it had not. The job's own report is the more reliable signal. If the registry disagrees with it, wait several minutes and ask again before concluding anything — and before re-publishing anything, which is the one action that cannot be taken back.

A release with no changesets **fails** rather than passing quietly — `@changesets/cli` 3.0.0 exits 1 with nothing to apply. A release that released nothing should say so.

## The `release` branch, and the plugin

The `pithy` Claude Code plugin installs from `pithy-sh/pithy#release`, never from `main`. `main` runs ahead of npm between releases, so a plugin read from it would name commands the installed `pithy` does not have yet. So `release` moves in one step of the workflow, on a real release only, after the publish and the push to `main`: a plugin anyone can install is always one whose CLI is already on npm. It is a plain push, never forced. `release` only ever follows `main` forward, so a push that is not a fast-forward fails rather than overwriting. The plugin's version is the CLI's, stamped by the `version` script, and Claude Code keeps a user's cached copy until that string moves, so the plugin updates once per release and never between.

Three consequences. **The branch does not exist until the first workflow release creates it**, and until then `/plugin marketplace add pithy-sh/pithy#release` has nothing to read. **`bun run release:local` never moves it**: the workflow is the one thing that does. **A failure at that step comes after the publish and the push**: the packages are on npm and `main` is current, and only the plugin is a release behind.

**Moving it also updates Anthropic's plugin directory.** A push webhook on this repository, to `api.anthropic.com/directory-webhooks/…`, tells the directory when `release` moves, and it picks up the new version within minutes rather than at its own check, about every six hours. The webhook receives every push, `main`'s included. Only a move of `release` changes what the directory lists.

**One thing is open.** Nothing yet stops anyone with write access from pushing `release` by hand. The workflow pushes as the deploy key (§6), which a ruleset can admit, so a ruleset on `release` that only the key bypasses would close it. That is a separate change.

## The version path to 1.0.0

Three releases, deliberately, so each half of the pipeline is proved before it matters.

| | Version | Cut from | Proves |
|---|---|---|---|
| 1 | `0.1.0` | `bun run release:local` | The packages exist on npm, so trusted publishers can be attached. |
| 2 | `0.1.1` | `gh workflow run release.yml` | CI can publish over OIDC, with provenance, unattended. |
| 3 | `1.0.0` | `gh workflow run release.yml` | Nothing. It is the release that means something, cut on a pipeline that already works. |

**Release 2 needs a changeset of its own.** The first release consumes all of them, and `changeset version` exits 1 with nothing to apply — so `0.1.1` does not happen by itself. Write one naming the packages it should move:

```markdown
---
"@pithy-sh/core": patch
---

The release pipeline publishes from CI.
```

A changeset names packages, so only those move. To take every package to `0.1.1`, name every one — or accept that only some advance, which is what a real release looks like anyway and is the more honest test.

**`1.0.0` is a `major` changeset.** On a `0.x` package Changesets reads `major` as `1.0.0`, so a changeset declaring `major` for each package is how release 3 is cut. Nothing special-cases it.

Until then everything stays on `0.x`, where the minor slot carries breaking changes — which is why `.changeset/412-a-subject-not-a-user.md` declares `minor` for `@pithy-sh/payments` despite describing a genuine break. Left at `major` it would have shipped `payments` at `1.0.0` alone, claiming API stability ahead of `core`.

## Marking a release security-relevant

A changeset carries a semver bump and a summary, and neither says whether a release *matters*. A patch closing a token-reuse hole and a patch fixing a log typo are both `patch`.

So a security-relevant change says so, in its changeset body, at the moment it is written:

```markdown
---
"@pithy-sh/auth": patch
---

Refresh-token reuse now revokes the whole family.

Security: a revoked refresh token stayed valid until its natural expiry.
```

**The first paragraph is the release note — what changed. The `Security:` line is the exposure — what was wrong before.** They are different sentences, and the second is the one a customer decides on.

**In the body, never the frontmatter.** `@changesets/parse` treats every frontmatter key as a package name, so a `security: true` key there declares a package called `security` and breaks `changeset version` outright.

The line flows into `CHANGELOG.md` on purpose. That is what makes git the durable record once the changeset files are consumed, and what lets `replay` below rebuild a record months later.

Marking it while writing it takes a word. Reconstructing the judgment across two years of releases, under pressure, when a customer asks whether they are exposed, is miserable and unreliable.

## Release records, and the dashboard

Every release emits one record per package — the version already split into `major` / `minor` / `patch`, the bump, the note, and the security flag with its exposure sentence.

They are always written to `.release/records.json` and uploaded as the `release-records` artifact on every run, published or not.

### Two destinations, two variables, no secret

Staging and production both receive records — staging's release pane is otherwise empty of anything a real pipeline produced. Each is turned on by its own variable, and each is attempted independently, so a staging outage cannot cost the production record.

| Where | Name | What it is |
|---|---|---|
| `npm-publish` environment **variable** | `RELEASE_RECORDS_URL_STAGING` | Staging's ingest endpoint. Must be `https`. |
| `npm-publish` environment **variable** | `RELEASE_RECORDS_URL_PROD` | Production's ingest endpoint. Must be `https`. |

```bash
gh variable set RELEASE_RECORDS_URL_STAGING --env npm-publish --body "https://staging.app.pithy.sh/api/releases"
gh variable set RELEASE_RECORDS_URL_PROD --env npm-publish --body "https://app.pithy.sh/api/releases"
```

**On the environment, not the repository.** The release job declares `environment: npm-publish`, so `vars.` resolves an environment variable as readily as a repository one, and the narrower scope is the one that matches the trust boundary already in play: the `sub` the dashboard allowlists names that same environment. Nothing outside it has any use for the endpoint.

There is **no secret to set**, on either side. The release job holds `id-token: write` for npm trusted publishing, and the same permission mints the credential the dashboard takes: a short-lived GitHub-signed OIDC token. The dashboard fetches GitHub's published keys, verifies the signature, and then checks the claims — issuer, audience, and `sub`, which for this job is `repo:pithy-sh/pithy:environment:npm-publish`. The allowlisted `sub` is configuration on the receiver, so revoking is a config edit rather than a rotation held on two sides.

**The audience is per destination — the endpoint's own origin.** One token is minted for each, so a token minted for staging is not replayable against production. That costs one extra request against a runner-local endpoint and buys a credential that is narrow as well as short-lived.

With neither variable set the step prints `Dashboard reporting is off: no endpoint configured.` and succeeds. Off is the absence of configuration, not a second switch that can disagree with it.

**Never a Cloudflare API token.** Cloudflare tokens are not table-scoped: one able to insert release rows could read and write everything in that database, including the dashboard's users, subscriptions, and the control-plane private keys it holds for every customer. The token above grants one operation instead of a database.

### Proving it before it matters

A dry run posts a **zero-record delivery to staging**: a real token against the real verifier, and no rows written.

```bash
gh workflow run release.yml -f dry_run=true
```

Reporting used to be skipped entirely on a dry run, which meant the first exercise of the path would have been a real release.

### A failed write never fails a release, and is never silent either

An unreachable dashboard cannot block publishing an open-source package. Publishing is step 5 and is long over by the time anything is reported, so nothing here rolls a release back.

It is still visible, and how loudly depends on **what kind** of failure it was. Every failure gets an annotation on the run and a line in the run summary naming the destination and the reason; only the verdict differs.

| What happened | Exit | How it shows |
| --- | --- | --- |
| Nothing answered — no DNS, refused connection, no reply inside the timeout | `0` | `::warning`, green step |
| Something answered and refused — a status, a rejected body | `1` | `::error`, failed step under a green job |
| No token could be minted, so the request was never made | `1` | `::error`, failed step under a green job |
| The records do not satisfy the contract, so nothing was sent | `1` | `::error`, failed step under a green job |

The split exists because a host nobody has deployed to yet is not a fact about the release. Both dashboard origins were unresolvable for the whole of this pipeline's first life, so treating every failure as red spent each release printing a red step that the reader was meant to ignore — which is how somebody learns to ignore the next one. A receiver that is up and disagreeing with us is different: that is a token, an audience or a payload, and each of those is somebody's to fix.

The classification is by **where** the delivery stopped, never by reading an error message — a transport error's text is a runtime's wording and would need rewriting the first time two runtimes disagreed about how to spell *connection refused*.

Partial outcomes stay legible either way: *Posted 12 records to prod. Failed to staging: ECONNREFUSED.* is a different sentence from *failed*. One blocking failure among several decides the verdict for all of them, so a real refusal cannot hide behind an origin that is merely not up.

The remaining cost is a dashboard missing a release. That is recoverable, because the `Security:` marker is visible prose committed to the CHANGELOG:

```bash
bun scripts/releaseRecords.ts replay                          # every package
bun scripts/releaseRecords.ts replay --package @pithy-sh/auth # one
bun scripts/releaseRecords.ts post
```

`replay` rebuilds the records from the CHANGELOGs in git and the `<package>@<version>` tags. It is idempotent and keyed on package and version, so re-running it costs nothing.

A release whose tag cannot date it is **skipped and named**, never dated by guess — the store is keyed on package and version, so a wrong date written once could not be corrected by running this again.

### Releases before the convention

They carry no flag, because nobody made that judgment at the time. That is *unknown*, not *safe*, and the dashboard has to say so rather than implying the release was clean.

Nothing is backfilled. Retroactively deciding whether a two-year-old patch was security-relevant produces a dataset where a wrong "no" reads as an assurance.

## Troubleshooting

**`changeset version` exits 1 with a token error.** `@changesets/changelog-github` needs `GITHUB_TOKEN` to attribute changesets. In CI it is provided; locally use `GITHUB_TOKEN=$(gh auth token)`.

**The push to `main` is refused** (`GH013: Repository rule violations`). The job pushed as something the ruleset does not admit. Check that the deploy key is still on the repository (`gh repo deploy-key list`), that `RELEASE_DEPLOY_KEY` is set in `npm-publish` (`gh secret list --env npm-publish`), and that the live ruleset still lists the `DeployKey` bypass (`gh api repos/pithy-sh/pithy/rulesets/<id>`). The packages are already on npm by then, and the version commit and its tags were made on the runner and went with it. Fix the key, then re-run the release: `main` still holds the changesets, so it versions to the same numbers, and the publish skips every package already on the registry. It tags none of them, though — `changeset publish` tags only what it publishes — so tag them from a checkout of the new version commit: `bunx changeset tag` writes every missing `<package>@<version>` tag in the form the publish would have, and `git push --follow-tags origin main` sends them. Then run `replay` and `post` (above) for the dashboard write the failed run never made.

**`changeset version` exits 1 with no changesets.** There is nothing to release. Expected under `@changesets/cli` 3.0.0.

**`Lockfile matches the manifests` fails.** `bun.lock` does not match the `package.json` files, so one more `bun install --lockfile-only` would change it. Changesets rewrites every manifest and never the lockfile, and in a checkout that is already installed bun takes two lockfile passes to catch up: the first records the new versions, the second the new peer ranges. So the root `version` script ends with `scripts/lockfile.ts`, which repeats the pass until one changes nothing, and this step checks that it did. It runs before the build, so nothing has published. Read the diff it leaves in the job's log, fix whatever kept the lockfile moving, and dry-run again. The same check runs on every pull request; there, run `bun run lockfile` and commit `bun.lock`.

**`npm error 404 Not Found - PUT https://registry.npmjs.org/@pithy-sh%2f<name>`** on an OIDC publish. The trusted publisher is missing or points at the wrong workflow. Check `npm trust list @pithy-sh/<name>` — the repository must be `pithy-sh/pithy` and the file `release.yml`.

**`npm trust` refuses.** It needs npm 11.15.0+, 2FA on your account, write access to the package, and the package to already exist.

**No provenance on a published package.** Provenance needs the `repository` field in `package.json` (every published package declares it, held by `tooling/release/src/manifests.test.ts`), a public repository, and a CI build. A local publish never produces one.

## What a package publishes

Every published package declares `files`, and two gates hold it:

- `tooling/release/src/manifests.test.ts` — the declaration. Each package names `src`, negates `!src/**/*.test.ts`, ships its `pithy.manifest.json` and any companion manifest beside it (`pithy.mcp.manifest.json`) where it has them, ships its `docs/`, and names nothing that is not there.
- `bun run verify-published` — the artifact. It packs every published package and fails on a test file, a build leftover, or a capability manifest at the package root that the tarball left out. It runs in CI beside the CLI's own `pack:verify`, and again in the release workflow on the exact thing about to be published.

Both exist because **`files` does not fail on a missing path.** A field naming `pithy.manifest.json` passes every static check whether the file is there or not, and only the tarball knows the difference — which matters, because the CLI resolves every capability manifest from the adopter's `node_modules/@pithy-sh/*`. A package that ships without one is a capability `pithy add` cannot see, and it exits 0.

The one deliberate exception is `templates/`: the CLI vendors a starter an adopter scaffolds, tests included, and `packages/cli/scripts/verifyPack.ts` pins those files to the git index.
