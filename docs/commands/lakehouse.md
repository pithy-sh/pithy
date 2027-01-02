# pithy lakehouse

_The site renders this for readers: [pithy.sh/docs/cli/commands/lakehouse](https://pithy.sh/docs/cli/commands/lakehouse). This page is the specification it renders, so it stays here._

Build each lakehouse table's stream, sink and pipeline on Cloudflare Basin, write the stream bindings and the lockfile, backfill history into a table's own days, and tear the write paths down again. Run a materialization the lakehouse declares, and purge, expire or erase rows, against the local store in `dev` and against Basin everywhere else.

## Synopsis

```
pithy lakehouse sync [--env <environment>] [--keep-superseded] [--json]
pithy lakehouse backfill <table> --file <rows.ndjson> [--env <environment>] [--lakehouse <name>] [--append] [--dry-run] [--json]
pithy lakehouse teardown [--env <environment>] [--confirm-reset <phrase>] [--json]
pithy lakehouse materialize <name> [--params <json>] [--lakehouse <name>] [--env <environment>] [--json]
pithy lakehouse delete purge --table <table> --tenant <tenant> [delete flags]
pithy lakehouse delete expire --table <table> --before <date> [--tenant <tenant>] [delete flags]
pithy lakehouse delete erase --table <table> --where <json> [--tenant <tenant>] [delete flags]

delete flags: [--lakehouse <name>] [--env <environment>] [--dry-run] [--confirm-delete] [--json]
```

**`dev` is local.** In `dev` a lakehouse runs on DuckDB in the project's local wrangler state, under `.wrangler/state/v3/basin/`, one file per lakehouse beside the local D1. `sync --env dev` syncs those local tables, `backfill`, `materialize` and `delete` run against them, and none of them reaches an account or writes `lakehouse.lock.json`, which holds real environments only. `teardown --env dev` is the exception: it still acts on Basin, removing whatever `dev` write paths the lockfile records there. While `pithy dev` runs it holds the DuckDB files open, so each of these commands goes through its local lakehouse service, found through `.dev-state.json`; with no session running, the command opens the store itself and closes it when done. The DuckDB packages must be installed: `pithy add lakehouse` writes `@duckdb/node-api` and `kysely-duckdb` as root `devDependencies`, and a run without them is refused with the install command.

**Every other environment needs a Cloudflare account.** A lakehouse is a real Basin bucket in your account. A session from `pithy cloudflare connect` made after the project composed lakehouse carries the Basin scopes these calls need; one made before does not, so connect again. CI runs on `ci-system`, which lakehouse extends with Basin SQL Read, Basin Catalog Write, Pipelines Write, Pipelines Send and R2 Write. `backfill`, `materialize` and `delete` run with the CLI's credential, your session or `ci-system` in CI, never the runtime token, which stays R2 Read.

## Flags

| Flag | Applies to | Default | Purpose |
|---|---|---|---|
| `--env <environment>` | all | `dev` | The environment to act on: `dev`, `staging`, `prod`, or a custom one |
| `--keep-superseded` | `sync` | `false` | Keep a superseded version's stream, sink and pipeline while deployed Workers still write to it. Sync again after the deploy to retire them. A stable stream is never retired: this keeps the old sink and pipeline |
| `--file <rows.ndjson>` | `backfill` | — | The rows: one JSON object per line, each timestamp an ISO string |
| `--lakehouse <name>` | `backfill` | — | The lakehouse holding the table. Needed only when two lakehouses declare a table of that name |
| `--append` | `backfill` | `false` | Write into a table with no latest-wins or dedupe key. Not idempotent: a rerun writes every row again |
| `--dry-run` | `backfill` | `false` | Report the rows per day, the version they would go to and the rows older versions would lose, and write nothing |
| `--confirm-reset <phrase>` | `teardown` | — | Unlock a non-`dev` teardown non-interactively. The exact, environment-named phrase: `yes, i really want to reset <env>` |
| `--params <json>` | `materialize` | `{}` | The run's parameters, a JSON object its Zod object takes. A field the object takes as a date is read from an ISO string |
| `--lakehouse <name>` | `backfill`, `materialize`, `delete` | the only one | The lakehouse, as `defineLakehouse` names it. Needed only when the project composes more than one |
| `--table <table>` | `delete` | — | The table, as `defineTable` names it |
| `--tenant <tenant>` | `delete` | — | The tenant, as the table's `tenantField` holds it. Required for `purge`; scopes `expire` and `erase` to one tenant |
| `--before <date>` | `delete expire` | — | An ISO-8601 date. Every row ingested on a UTC day before its day goes |
| `--where <json>` | `delete erase` | — | A JSON object of fields to match, such as `{"userId":"u_123"}` |
| `--dry-run` | `backfill`, `delete` | `false` | For `backfill`, report the rows per day, the version they would go to and the rows older versions would lose, and write nothing. For `delete`, count what it would remove, version by version, and delete nothing |
| `--confirm-delete` | `delete` | `false` | Confirm a real delete without being asked. Required under `--json` |
| `--json` | all | `false` | One line of machine-readable output |

## What `sync` does

For every lakehouse any Worker composes, once, however many Workers compose it:

1. Makes the bucket `<project>-<env>-lakehouse-<name>` when it is missing, and turns its Basin Catalog on.
2. Stores the catalog's maintenance credential, then turns snapshot expiration on for the catalog. Both come before basin's `sync()`, which refuses a table that sets compaction or snapshot expiration until the catalog has them. A catalog already expiring snapshots at another age or count is brought to seven days and one kept, the setting that covers a table until it has its own. Every catalog stores one token, `<project>-<env>-lakehouse-<name>-maintenance`, which compaction and snapshot expiration run with, and records that token's id and its Cloudflare permission groups in the lockfile once the catalog has stored it. A rerun mints nothing unless the catalog holds no credential, the account no longer holds the recorded token, or the kit's writer permissions now resolve to other groups; then it deletes the token and mints it afresh, so a run that minted a token and failed to store it is repaired by the next. See [`docs/TOKENS.md`](../TOKENS.md).
3. Runs `@pithy-sh/basin`'s `sync()` against the lockfile's last manifest. A new table gets one schema-less stream, which it keeps for life. A table whose Zod object is new or changed gets a `basin-catalog` sink and a pipeline behind that stream; the sink creates the Iceberg table `<table>__<hash>` with its first commit. `sync` sends one marker row through the stream for every stable-stream version it mints, so the sink commits and the table exists before any live row lands; reads leave the marker out. A `stream: "fixed"` table gets no marker: its table appears with its first live row. On a new table it does not wait for that commit, whose timing is Cloudflare's. On a change, it retires the superseded version's sink and pipeline only once the marker has landed in both tables. Its table stays, so reads still reach it. A marker that has not landed in ten minutes fails the run, naming the pipeline and its status, with both pipelines kept. A version that adds a required field, makes one required, or changes the type of one that stays required, is refused, naming the field. An unchanged table is left as it is.
4. Mints each new sink a token of its own, `<project>-<env>-lakehouse-<sink>`, with Basin Catalog Write and R2 Write, and hands it to the sink. Basin refuses a token for a few seconds after it is minted, so a new sink is retried with the same token for up to a minute. Retiring a sink deletes its token.
5. Gives every table, `queryRuns` included, snapshot expiration of seven days with one snapshot kept, unless its definition sets its own or opts out with `maintenance: { snapshotExpiration: false }`. Each table's setting reaches every version of it, a superseded one included, once that version's table exists: for a sink's table, the sync after its first rows land. The lockfile records, per table, the expiration sync applied to every version of it, and a table is left out while a version still waits for its table. An environment synced before this picks the default up on its next sync. This is what lets a deleted row's bytes leave R2; [What `delete` does](#what-delete-does) says when.
6. Writes `lakehouse.lock.json` at the project root: every version of every table, per environment and lakehouse. Commit it. The Worker reads it, so a read unions every version with no lookup.
7. Writes each table's stream binding, `LAKEHOUSE_<LAKEHOUSE>_<TABLE>`, into the environment's stanza of every Worker composing the lakehouse, pointed at the table's stream. A stable stream never changes, so a later version leaves `wrangler.jsonc` as it was. Other `pipelines` entries are kept.

**It is idempotent.** A second run against an unchanged project creates nothing, mints nothing, sets nothing, and rewrites the lockfile and every `wrangler.jsonc` byte for byte. A run cut short is finished by the next: resources are found by name before any is created, and the lockfile is written after each lakehouse.

**Sync, then deploy.** A stable-stream table's Workers need no redeploy for a schema change: their binding still names the table's stream. Sync until the cutover is done, then deploy the Workers that write the new shape. A table declared `stream: "fixed"`, or one synced before stable streams on its last change, moves its binding to a new stream: a deployed Worker still writes to the old one until it is redeployed, and by default `sync` has already retired it. Where writers must not drop a row, run `sync --keep-superseded`, deploy, then `sync` again.

A Worker composing two lakehouses gets one bucket, one set of bindings and one `c.var.lakehouse.<name>` per lakehouse. Two Workers naming one lakehouse share it, so they must declare the same tables; a lakehouse declared differently by two Workers is refused before anything is created.

### `sync --env dev`

Syncs each lakehouse's local tables into `.wrangler/state/v3/basin/`, with the same versioning rules as Basin: a changed Zod object mints a version, and the superseded one keeps its table, so local reads union both. It writes no lockfile and no binding: a Worker under `pithy dev` reads its versions from the local service. `pithy dev` syncs on start and runs this after every save to a composing Worker's `src/` or `pithy.config.ts`, so it is rarely typed by hand.

## What `backfill` does

Moves existing history into one table, from a D1, Postgres or warehouse export, so a time-bounded read of a past window finds it. Rows sent through the live path all land in today's ingest day, and a read of a past window prunes that day away; `backfill` writes each row into its own day instead.

1. Reads the NDJSON file and holds every row to the table's Zod object. One that fails refuses the run before anything is written, and so does a row newer than now less the table's `maxLateness`: it belongs on the live path.
2. Groups the rows by the UTC day of the table's time field, and commits each day on its own, oldest first, through Basin Catalog into the environment's newest version in `lakehouse.lock.json`, or in `dev` into the newest local version. Each row's `__ingest_ts` is its own time. A commit asserts the snapshot it was built on, so when the table's sink commits first it is staged again on the new snapshot: no row is lost or doubled, and the pipeline keeps running. A rate limit or a 5xx from Basin is retried the same way, up to five attempts with a doubling wait, and a rate limit waits at least the `Retry-After` Basin sent. The commit rate a backfill shares with the sink and compaction is Cloudflare's. A commit Basin answered with a 5xx, or did not answer, may have landed, so the table is read for it before anything is sent again. When no read can tell, the failure says the day may have landed: on an `--append` table, read that day before you rerun it.
3. On a table with a `latestWins` or `dedupe` key, each day's commit replaces that day's rows carrying a written key, so a rerun leaves one copy. Two rows of the file with one key keep one, even on two days. On a `latestWins` table a row replaces the copies of its key already in its day only when a read would keep it over them; otherwise they stay, and the row is counted as kept out by a newer copy, so a live row is never replaced by an older one. A table with neither is refused unless you pass `--append`, which accepts duplicates on a rerun.
4. After a schema change the table has older versions, and a day backfilled before it is held by one of them. So after each day's commit into the newest version, a commit to each older version removes that day's rows carrying a written key, under the same retry on a moving snapshot. Every read, plain or keyed, then sees one copy of each key, the newest values. On a `latestWins` table a key an older version holds a copy of that a read keeps over the row is not written, and that copy stays. The newest version's commit lands first, so a failure partway leaves a day counted twice, never lost, and the failure names the older version: rerun to settle it. A day no older version holds takes no commit there.

On Basin it runs on the credential the CLI holds: your session on your machine, `ci-system` in CI, which lakehouse extends with Basin Catalog Write and R2 Write. The runtime token stays R2 Read. In `dev` it writes the local store instead, with no credential, and a local read of a past window sees the rows. Run `sync` first: an environment with no lockfile entry, a newest version that predates the Zod object, and, on Basin, a version whose table the sink has not made yet are each refused, at once and before anything is written. That table appears when its sink commits the marker row `sync` sent on minting it: wait for that commit, then backfill. A version minted before `sync` sent markers has none, and a rerun sends none, so it needs a first live row before a backfill. So does every version of a `stream: "fixed"` table, which gets no marker. Locally the service makes the table, so `dev` has no such refusal. A failure partway names the days already committed. `--dry-run` reads and validates the file, prints the rows per day and the version, reads each older version's days to count the rows a run would remove, and commits nothing. It makes the refusals the real run makes before its first commit, missing Cloudflare credentials among them. It asks Basin Catalog whether the newest version's table exists only when it reads an older version's days there anyway, which a keyed table with an older version holding its key does. A dry run of any other table does not ask, an `--append` table or one with a single version among them, so it can pass and the real run still be refused.

```
$ pithy lakehouse backfill conversions --file conversions.ndjson --env prod
analytics.conversions → conversions__c0de2a91: 4 row(s) over 3 day(s).
  2026-11-01  1 row(s).
  2026-11-02  2 row(s).
  2026-11-03  1 row(s).
Done.
```

## What `teardown` does

Deletes every lakehouse's live streams, sinks and pipelines in the environment, each sink's token and the maintenance token, removes the environment's entries from the lockfile, and removes the stream bindings from each Worker's stanza. **The bucket and its tables stay.** R2 refuses to delete a bucket that holds objects, and the rows are yours to delete. Running it again deletes nothing more.

It is gated like `pithy seed --redo` ([`docs/CLI.md`](../CLI.md) §8.5): `dev` is free; any other environment needs the exact phrase, and a headless run without `--confirm-reset` is refused `core/person_required`, exit 5.

## What `materialize` does

Runs one materialization a lakehouse declares on `defineLakehouse({ materializations })`, by name: its query for the window its parameters name, then the rows written into its derived table, replacing what that window held, in one commit. A rerun of a window leaves one result. `--params` is validated by the materialization's Zod object before any store is opened or query sent: refused parameters exit 2 having run no query and written nothing. In `dev` the rows go into the local store; elsewhere the query runs on Basin SQL and the write commits through Basin Catalog, both with the CLI's credential. The derived table is created by `sync`, since it is one of the lakehouse's tables. A scheduler runs the same code by name.

A materialization whose window is `allTenants` reads every tenant in one query when it names a system job, `systemJob` on `defineMaterialization`, that the Worker declares in `lakehouse({ systemJobs })`. Each job names the tables it reads and the tenants it covers. The run is held to every time bound, and its query reads across tenants only in the job's tables: any other tenant-guarded table it reads still takes `tenantId = ?`. A materialization naming a job the Worker does not declare is refused when the config loads, and an `allTenants` window with no job is refused before any query is sent, in `dev` and on Basin alike. Two Workers that compose one lakehouse with different jobs are refused, since the command would run under either.

```sh
$ pithy lakehouse materialize allTenantsPages --params '{"from":"2026-11-01","to":"2026-11-02"}' --env staging
allTenantsPages: 1840 row(s) into analytics.pageViewsDaily, 0 replaced.
Done.
```

## What `delete` does

Runs one of `@pithy-sh/basin`'s deletes on a table, in every version it has, retired ones included:

- **`purge`** deletes every row of one tenant. The table needs a `tenantField`.
- **`expire`** deletes every row ingested on a UTC day before `--before`'s day, as whole files. With `--tenant`, only that tenant's rows in those days. A derived table is refused: clear a window by materializing it, or erase by field.
- **`erase`** deletes every row whose fields equal `--where`, such as one person's id. With `--tenant`, only within that tenant.

`--dry-run` counts what each version would lose, with one read-only query apiece, and deletes nothing. A real run needs `--confirm-delete` or a person's yes at the prompt. Without either it is refused `core/person_required`, exit 5, before anything is read, as `teardown` without its phrase is; under `--json` the flag is required. On Basin a delete commits copy-on-write through Basin Catalog: Basin SQL stops returning the rows at once, and the files holding them stay in R2 until snapshot expiration removes them. In `dev` the rows go at once.

**When the bytes leave R2.** `sync` gives every table snapshot expiration of seven days with one kept, so a deleted row's bytes leave R2 after about a week, plus the wait for Basin's maintenance. That maintenance is Cloudflare's: Pithy cannot make it run sooner or promise when it will. A table sets its own on its definition, `maintenance: { snapshotExpiration: { maxSnapshotAge: "30d", minSnapshotsToKeep: 3 } }`, where an age is a whole number and `d`, `h`, `m` or `s`, and sync applies exactly that: the bytes leave after its age plus the wait for Basin's maintenance, which is scheduled hourly and can start later, and a `minSnapshotsToKeep` above 1 keeps that many old snapshots whatever their age, so a table that commits rarely keeps them longer. A table declared `maintenance: { snapshotExpiration: false }` keeps every snapshot. A delete on it still runs, and the bytes stay in R2. A real delete on Basin ends its output with the sentence that says which, and `--json` carries it as `bytes`, beside the table's `snapshotExpiration`. Both come from what the lockfile records sync applied, not from the definition: until a sync has applied the table's expiration to every version of it, the sentence claims no age and says the bytes may stay in R2. `pithy doctor` names every table that keeps its snapshots. Files no snapshot references, and rows still in flight through a stream when the delete runs, are outside it.

## `--json`

```
$ pithy lakehouse sync --env staging --json
{"command":"lakehouse sync","schemaVersion":2,"env":"staging","lockfile":"lakehouse.lock.json","lakehouses":[{"lakehouse":"analytics","bucket":"shop-staging-lakehouse-analytics","bucketCreated":true,"catalogEnabled":true,"snapshotExpirationEnabled":true,"actions":[{"table":"pageViews","action":"create-stream","name":"shop_staging_analytics_analytics_page_views_stream"},…],"tables":[{"table":"pageViews","binding":"LAKEHOUSE_ANALYTICS_PAGE_VIEWS","stream":"…","tableName":"page_views__3f1c2a9d"}],"workers":["api"]}]}
```

| key | type | meaning |
|---|---|---|
| `command` | `"lakehouse sync"` | The subcommand that produced the line |
| `schemaVersion` | integer | The version of this payload's shape. Bumped only when a key is removed or retyped; `pithy schema` publishes the current one. |
| `env` | `string` | The environment synced |
| `lockfile` | `string \| null` | The lockfile written, relative to the project root. `null` under `--env dev` |
| `lakehouses` | `object[]` | One entry per lakehouse the project composes |
| `lakehouses[].lakehouse` | `string` | The lakehouse's name |
| `lakehouses[].bucket` | `string` | Its bucket |
| `lakehouses[].bucketCreated` | `boolean` | Whether this run created the bucket |
| `lakehouses[].catalogEnabled` | `boolean` | Whether this run turned the bucket's Basin Catalog on |
| `lakehouses[].snapshotExpirationEnabled` | `boolean` | Whether this run set snapshot expiration on the bucket's catalog: turned it on, or brought its age and count to seven days and one kept. `false` when it already was |
| `lakehouses[].actions` | `object[]` | Every action taken: `create-stream`, `create-sink`, `create-pipeline`, `create-table`, `mint-version`, `restore-version`, `retire-pipeline`, `retire-sink`, `retire-stream`, `drop-empty-version`, `set-maintenance`, `maintenance-waits-for-table`, `send-marker`, `cutover`. Empty on a rerun, which is what idempotent looks like, but for `maintenance-waits-for-table`, which repeats until the table's first rows land and changes nothing. The human output does not count it as a change |
| `lakehouses[].tables[]` | `object` | Each table's write path: `table`, the `binding` written, the `stream` it names, and the newest `tableName` |
| `lakehouses[].workers` | `string[]` | The Workers whose `wrangler.jsonc` received the bindings |

Under `--env dev`, `schemaVersion` is 2, `lockfile` is `null`, `lakehouses` is empty, and `local` lists each lakehouse's local tables: `lakehouse`, its local `bucket`, and per table its newest `tableName` and whether this run `minted` it.

`backfill --json` prints one line:

```
$ pithy lakehouse backfill conversions --file conversions.ndjson --env prod --json
{"command":"lakehouse backfill","schemaVersion":1,"env":"prod","lakehouse":"analytics","bucket":"shop-prod-lakehouse-analytics","table":"conversions","version":"conversions__c0de2a91","dryRun":false,"rowsWritten":4,"rowsReplaced":0,"rowsSuperseded":0,"olderRowsReplaced":0,"duplicates":0,"days":[{"day":"2026-11-01","rows":1,"replacedRows":0,"supersededRows":0,"attempts":1,"olderRows":0,"olderVersions":[]},…]}
```

| key | type | meaning |
|---|---|---|
| `command` | `"lakehouse backfill"` | The subcommand that produced the line |
| `env` | `string` | The environment backfilled |
| `lakehouse`, `bucket` | `string` | The lakehouse holding the table, and its bucket |
| `table` | `string` | The table, as `defineTable` names it |
| `version` | `string` | The newest version's physical table, which every row went to, or would go to |
| `dryRun` | `boolean` | Whether this was a dry run, which writes nothing |
| `rowsWritten` | integer | Rows written. `0` on a dry run |
| `rowsReplaced` | integer | Rows of those days a written key replaced |
| `rowsSuperseded` | integer | Rows not written because their day already held a copy of their key a read keeps over them |
| `olderRowsReplaced` | integer | Rows older versions held under a written key, removed so every read sees one copy. On a dry run, the rows a run would remove |
| `duplicates` | integer | Rows dropped because another row of the file, on any day, carried the same key and a read keeps it |
| `days` | `object[]` | Each day, oldest first: `day` (`YYYY-MM-DD`), its `rows`, the `replacedRows` it replaced, the `supersededRows` a newer copy kept out, the commit `attempts` it took, the `olderRows` older versions lost to it, and `olderVersions`, each older version that held such rows as `tableName`, `rows` and `attempts` |
| `plan` | `object` | Only under `--dry-run`: the plan every dry run shares ([`docs/CLI.md`](../CLI.md) §1.2), one `data` entry per day, `store` `lakehouse`, `target` the version and the day, `count` its rows, and one note per older version's day that would lose rows |

`teardown --json` prints `{"command":"lakehouse teardown","schemaVersion":1,"env":…,"lakehouses":[{"lakehouse":…,"bucket":…,"deleted":[…]}]}`, where `deleted` lists the stream, sink and pipeline ids removed and `bucket` is `null` for a lakehouse never synced there.

`materialize --json` prints one line:

```
$ pithy lakehouse materialize dailyPageRollup --params '{"tenantId":"acme","from":"2026-11-01","to":"2026-11-02"}' --env staging --json
{"command":"lakehouse materialize","schemaVersion":1,"env":"staging","lakehouse":"analytics","materialization":"dailyPageRollup","into":"pageViewsDaily","rowsWritten":42,"rowsReplaced":42,"bytesScanned":183204,"durationMs":2140}
```

| key | type | meaning |
|---|---|---|
| `env` | `string` | The environment it ran in |
| `lakehouse`, `materialization`, `into` | `string` | The lakehouse, the materialization and its derived table |
| `rowsWritten` | integer | Rows written into the window |
| `rowsReplaced` | integer | Rows the window held before, now replaced |
| `bytesScanned` | number | What the query scanned, which Basin SQL bills on. 0 locally |
| `durationMs` | number | The query, the write and the commit |

`delete --json` prints one line, whichever delete it ran. A delete missing the flag it needs, `--tenant` for `purge`, `--before` for `expire` or `--where` for `erase`, is refused exit 2 before anything is read.

```
$ pithy lakehouse delete purge --table pageViews --tenant acme --env staging --dry-run --json
{"command":"lakehouse delete","schemaVersion":1,"operation":"purge","env":"staging","lakehouse":"analytics","table":"pageViews","dryRun":true,"deletedRows":1204,"versions":[{"tableName":"page_views__3f1c2a9d","deletedRows":1204,"deletedFiles":0,"rewrittenFiles":0,"attempts":0}],"snapshotExpiration":{"maxSnapshotAge":"7d","minSnapshotsToKeep":1},"bytes":"The bytes leave R2 after about 7 days, the table's snapshot age, once Basin's catalog maintenance expires the snapshots that still hold them. That maintenance runs each table on a 1 hour schedule and can start later.","plan":{"files":[],"resources":[],"deletions":[],"migrations":[],"secrets":[],"data":[],"notes":["…"]}}
```

| key | type | meaning |
|---|---|---|
| `operation` | `"purge" \| "expire" \| "erase"` | The delete run |
| `lakehouse`, `table` | `string` | Where it ran |
| `dryRun` | `boolean` | Whether this was `--dry-run`. Nothing was deleted when it is `true` |
| `deletedRows` | integer | Rows deleted, or under `--dry-run` the rows that would be |
| `versions[]` | `object` | Each version: `tableName`, `deletedRows`, `deletedFiles` and `rewrittenFiles` (0 locally and under `--dry-run`), `attempts`, and `skipped` (`no-table`, `no-column`, `column-type`) when none of its rows can match |
| `snapshotExpiration` | `object \| null`, optional | The snapshot expiration sync applied to every version of the table, as the lockfile records it: `maxSnapshotAge` and `minSnapshotsToKeep`. `null` when the table keeps every snapshot, so the deleted bytes stay in R2. Absent when the lockfile records none, and then `bytes` claims no age, and always absent in `dev` |
| `bytes` | `string` | What happens to the deleted rows' bytes in R2, as one sentence: when they leave, that they stay, or, when the lockfile records no expiration, that they may stay. Under `--dry-run` it says what a real delete would do, since nothing was deleted. In `dev` it says no R2 holds them: the local emulator keeps the lakehouse, and the rows leave it at once |
| `plan` | `object` | Under `--dry-run` only, the shared plan ([`docs/CLI.md`](../CLI.md) §1.2). Its lists are empty; the counts are `deletedRows` and `versions` |

## Errors

| Code | Exit | When |
|---|---|---|
| `core/precondition_failed` | 3 | No Worker composes a lakehouse. Run `pithy add lakehouse` and declare one with `defineLakehouse()` |
| `validation/invalid_input` | 2 | Two Workers declare one lakehouse with different tables or different system jobs, or schedule it with different `lakehouse({ schedules })`. For `backfill`: a file that cannot be read or holds a line that is not JSON, or a table no lakehouse declares, or two do without `--lakehouse` |
| `lakehouse/invalid_config` | 1 | A lockfile that does not parse, a table that moved namespace, a materialization or table the lakehouse does not declare, a system job naming a table its lakehouse does not declare, a materialization naming a job the Worker does not or reading a table its job does not name, an `allTenants` window with no declared job, or a delete the table cannot take, such as a `purge` of a table with no `tenantField`. For `backfill`: a table with no key without `--append`, a newest version that predates the Zod object, or, on Basin, one whose table the sink has not made yet |
| `lakehouse/invalid_row` | 2 | `backfill`: a row the table's Zod object refuses, or one newer than now less `maxLateness`. Nothing was written |
| `lakehouse/not_synced` | 3 | `backfill` into an environment `sync` has not reached |
| `core/upstream_failed` | 4 | Basin refused or failed a call. The `fix` line names the sign-in when the session lacks the Basin scopes |
| `core/person_required` | 5 | `teardown` of a non-`dev` environment without the confirm phrase, or a `delete` without `--confirm-delete` or a yes |
| `core/precondition_failed` | 3 | A `materialize` or `delete` in an environment `sync` has not reached, or a local lakehouse without the DuckDB packages, naming the install command |
| `validation/invalid_input` | 2 | `--params` that is not JSON or that its Zod object refuses, a `--before` that is not a date, a `--where` that is not an object, a `--lakehouse` no Worker composes, or several lakehouses and no `--lakehouse` |
