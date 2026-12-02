# pithy lakehouse

_The site renders this for readers: [pithy.sh/docs/cli/commands/lakehouse](https://pithy.sh/docs/cli/commands/lakehouse). This page is the specification it renders, so it stays here._

Build each lakehouse table's stream, sink and pipeline on Cloudflare Basin, write the stream bindings and the lockfile, and tear the write paths down again.

## Synopsis

```
pithy lakehouse sync [--env <environment>] [--keep-superseded] [--json]
pithy lakehouse teardown [--env <environment>] [--confirm-reset <phrase>] [--json]
```

**Both subcommands need a Cloudflare account, `--env dev` included.** A lakehouse is a real Basin bucket in your account in every environment. A session from `pithy cloudflare connect` made after the project composed lakehouse carries the Basin scopes these calls need; one made before does not, so connect again. CI runs on `ci-system`, which lakehouse extends with Basin Catalog Write, Pipelines Write, Pipelines Send and R2 Write.

## Flags

| Flag | Applies to | Default | Purpose |
|---|---|---|---|
| `--env <environment>` | both | `dev` | The environment to act on: `dev`, `staging`, `prod`, or a custom one |
| `--keep-superseded` | `sync` | `false` | Keep a superseded version's stream, sink and pipeline while deployed Workers still write to it. Sync again after the deploy to retire them |
| `--confirm-reset <phrase>` | `teardown` | — | Unlock a non-`dev` teardown non-interactively. The exact, environment-named phrase: `yes, i really want to reset <env>` |
| `--json` | both | `false` | One line of machine-readable output |

## What `sync` does

For every lakehouse any Worker composes, once, however many Workers compose it:

1. Makes the bucket `<project>-<env>-lakehouse-<name>` when it is missing, and turns its Basin Catalog on.
2. Runs `@pithy-sh/basin`'s `sync()` against the lockfile's last manifest. A table whose Zod object is new or changed gets a stream, a `basin-catalog` sink and a pipeline; the sink creates the Iceberg table `<table>__<hash>` with its first rows. A superseded version's stream, sink and pipeline are retired once the new one is live, and its table stays, so reads still reach it. An unchanged table is left as it is.
3. Mints each new sink a token of its own, `<project>-<env>-lakehouse-<sink>`, with Basin Catalog Write and R2 Write, and hands it to the sink. Basin refuses a token for a few seconds after it is minted, so a new sink is retried with the same token for up to a minute. Retiring a sink deletes its token. A catalog whose tables declare maintenance stores a token for compaction, `<project>-<env>-lakehouse-<name>-maintenance`, and records that token's id and its Cloudflare permission groups in the lockfile once the catalog has stored it. A rerun mints nothing unless the catalog holds no credential, the account no longer holds the recorded token, or the kit's writer permissions now resolve to other groups; then it deletes the token and mints it afresh, so a run that minted a token and failed to store it is repaired by the next. See [`docs/TOKENS.md`](../TOKENS.md).
4. Writes `lakehouse.lock.json` at the project root: every version of every table, per environment and lakehouse. Commit it. The Worker reads it, so a read unions every version with no lookup.
5. Writes each table's stream binding, `LAKEHOUSE_<LAKEHOUSE>_<TABLE>`, into the environment's stanza of every Worker composing the lakehouse, pointed at the newest stream. Other `pipelines` entries are kept.

**It is idempotent.** A second run against an unchanged project creates nothing, mints nothing, and rewrites the lockfile and every `wrangler.jsonc` byte for byte. A run cut short is finished by the next: resources are found by name before any is created, and the lockfile is written after each lakehouse.

**Deploy after a schema change.** The new version's binding is written, but a deployed Worker still writes to the old stream until it is redeployed, and by default `sync` has already retired it. Where writers must not drop a row, run `sync --keep-superseded`, deploy, then `sync` again.

A Worker composing two lakehouses gets one bucket, one set of bindings and one `c.var.lakehouse.<name>` per lakehouse. Two Workers naming one lakehouse share it, so they must declare the same tables; a lakehouse declared differently by two Workers is refused before anything is created.

## What `teardown` does

Deletes every lakehouse's live streams, sinks and pipelines in the environment, each sink's token and the maintenance token, removes the environment's entries from the lockfile, and removes the stream bindings from each Worker's stanza. **The bucket and its tables stay.** R2 refuses to delete a bucket that holds objects, and the rows are yours to delete. Running it again deletes nothing more.

It is gated like `pithy seed --redo` ([`docs/CLI.md`](../CLI.md) §8.5): `dev` is free; any other environment needs the exact phrase, and a headless run without `--confirm-reset` is refused `core/person_required`, exit 5.

## `--json`

```
$ pithy lakehouse sync --env staging --json
{"command":"lakehouse sync","schemaVersion":1,"env":"staging","lockfile":"lakehouse.lock.json","lakehouses":[{"lakehouse":"analytics","bucket":"shop-staging-lakehouse-analytics","bucketCreated":true,"catalogEnabled":true,"actions":[{"table":"pageViews","action":"create-stream","name":"shop_staging_analytics_analytics_page_views__3f1c2a9d_stream"},…],"tables":[{"table":"pageViews","binding":"LAKEHOUSE_ANALYTICS_PAGE_VIEWS","stream":"…","tableName":"page_views__3f1c2a9d"}],"workers":["api"]}]}
```

| key | type | meaning |
|---|---|---|
| `command` | `"lakehouse sync"` | The subcommand that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `env` | `string` | The environment synced |
| `lockfile` | `string` | The lockfile written, relative to the project root |
| `lakehouses` | `object[]` | One entry per lakehouse the project composes |
| `lakehouses[].lakehouse` | `string` | The lakehouse's name |
| `lakehouses[].bucket` | `string` | Its bucket |
| `lakehouses[].bucketCreated` | `boolean` | Whether this run created the bucket |
| `lakehouses[].catalogEnabled` | `boolean` | Whether this run turned the bucket's Basin Catalog on |
| `lakehouses[].actions` | `object[]` | Every action taken: `create-stream`, `create-sink`, `create-pipeline`, `create-table`, `mint-version`, `restore-version`, `retire-pipeline`, `retire-sink`, `retire-stream`, `drop-empty-version`, `set-maintenance`, `maintenance-waits-for-table`. Empty on a rerun, which is what idempotent looks like |
| `lakehouses[].tables[]` | `object` | Each table's write path: `table`, the `binding` written, the `stream` it names, and the newest `tableName` |
| `lakehouses[].workers` | `string[]` | The Workers whose `wrangler.jsonc` received the bindings |

`teardown --json` prints `{"command":"lakehouse teardown","schemaVersion":1,"env":…,"lakehouses":[{"lakehouse":…,"bucket":…,"deleted":[…]}]}`, where `deleted` lists the stream, sink and pipeline ids removed and `bucket` is `null` for a lakehouse never synced there.

## Errors

| Code | Exit | When |
|---|---|---|
| `core/precondition_failed` | 3 | No Worker composes a lakehouse. Run `pithy add lakehouse` and declare one with `defineLakehouse()` |
| `validation/invalid_input` | 2 | Two Workers declare one lakehouse with different tables |
| `lakehouse/invalid_config` | 1 | A lockfile that does not parse, or a table that moved namespace |
| `core/upstream_failed` | 4 | Basin refused or failed a call. The `fix` line names the sign-in when the session lacks the Basin scopes |
| `core/person_required` | 5 | `teardown` of a non-`dev` environment without the confirm phrase |
