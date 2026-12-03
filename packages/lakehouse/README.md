# @pithy-sh/lakehouse

Your event and telemetry tables on Cloudflare Basin, typed from one Zod object, behind `c.var.lakehouse`.

Page views, clicks, game events, request spans: append-only, high-volume, read by range and aggregate. D1 is the wrong shape for them. Declare each table once, and `pithy lakehouse sync` builds the Iceberg table, the stream and the sink behind it, in your own account. A Worker writes typed rows through a stream binding and reads typed queries through Basin SQL.

It is the kit capability over [`@pithy-sh/basin`](../basin/README.md), which works without the kit. This package adds the kit's wiring: `c.var`, the runtime token through `@pithy-sh/secrets`, `PithyError`, the CLI and the lockfile.

**Every timing here is Cloudflare's, not Pithy's.** How soon a row is queryable, when Basin Catalog's maintenance runs and how long a run takes are set by Cloudflare's Pipelines, R2 and Basin Catalog. Pithy does not control them and promises none of them. The figures in these docs are what we measured, not a service level, and Cloudflare can change them.

```sh
pithy add lakehouse
```

## Declare

One Zod object is the table. `defineTable` comes from `@pithy-sh/basin`; the table model, the field types and the guards are [its README's](../basin/README.md#the-table-model).

```ts
// apps/api/src/lakehouse.ts
import { defineTable } from "@pithy-sh/basin/src/table/define";
import { defineLakehouse } from "@pithy-sh/lakehouse/src/index";
import { z } from "zod";

export const PageView = z
  .object({
    tenantId: z.string().describe("The site the view belongs to."),
    sessionId: z.string().describe("The visit."),
    page: z.string().describe("The path viewed."),
    referrerHost: z.string().nullable().describe("The referring host, or null for a direct visit."),
    occurredAt: z.date().describe("When the page was viewed."),
  })
  .describe("One page view.");

export const pageViews = defineTable({
  name: "pageViews",
  namespace: "analytics",
  schema: PageView,
  timeField: "occurredAt",
  tenantField: "tenantId",
});

export const analytics = defineLakehouse({ name: "analytics", tables: [pageViews] });
```

Then sync, and hand the capability the lockfile sync wrote:

```sh
pithy lakehouse sync --env staging
```

```ts
// apps/api/pithy.config.ts
import { lakehouse } from "@pithy-sh/lakehouse/src/index";
import lock from "../../lakehouse.lock.json" with { type: "json" };
import { analytics } from "./src/lakehouse";

// capabilities: [secrets(...), lakehouse({ lakehouses: [analytics], lock }), …]
```

Set `"resolveJsonModule": true` in the Worker's `tsconfig.json` for the JSON import. A Worker composing two lakehouses passes both, and gets `c.var.lakehouse.<name>` for each, with a bucket and bindings of its own.

## The write path

```ts
app.post("/views", async (c) => {
  const { committed, late, early } = await c.var.lakehouse.analytics.pageViews.insert([
    { tenantId: "site-1", sessionId: "s1", page: "/pricing", referrerHost: null, occurredAt: new Date() },
  ]);
  return c.json({ committed });
});
```

`insert` validates every row against the table's Zod object first. One refused row refuses the batch with `lakehouse/invalid_row`, 400, and nothing is sent: a row the table's pipeline cannot read is accepted at ingest and later dropped, or stored with the bad value as `NULL`, silently, so this is the only place it can be caught. Valid rows go to the table's newest version through the Worker's stream binding, `LAKEHOUSE_ANALYTICS_PAGE_VIEWS`, which `pithy lakehouse sync` wrote into `wrangler.jsonc`. With no binding, they are posted over HTTP with the runtime token. A table whose Zod object changed after the last sync refuses every write with `lakehouse/not_synced`, and nothing is sent: its newest version still takes the old schema, and Basin would drop or null what does not fit without refusing it. Sync, then deploy.

A batch over HTTP larger than one request carries, 4 MB, goes as several requests in order, and Basin cannot make them atomic, so a failure part-way through leaves the batch partly landed. The error keeps the failed request's own code, `core/upstream_failed` for most and `lakehouse/not_synced` for a 404, and on any of them `partialInsertOf(error)` from `@pithy-sh/lakehouse/src/error/wrap` names three sets of your own rows, in input order: `committed`, stored, so never send them again; `unknown`, the request that got no answer, such as a timeout, a lost reply or any 5xx, which may or may not have landed; and `notSent`, the request Basin refused with a 4xx and every one after it. Insert `notSent` again and each row lands once. Send `unknown` again only into a table with a dedupe or latest-wins key, which reads a second copy as one. A batch that fits one request, and any batch through a stream binding, fails with an error `partialInsertOf` returns `undefined` for.

```ts
import { partialInsertOf } from "@pithy-sh/lakehouse/src/error/wrap";

try {
  await c.var.lakehouse.analytics.pageViews.insert(rows);
} catch (error) {
  const partial = partialInsertOf<PageView>(error);
  if (partial === undefined) throw error;
  await c.var.lakehouse.analytics.pageViews.insert(partial.notSent);
}
```

Accepted is not queryable. A row is visible to queries about two minutes after `insert` returns, measured: that is Cloudflare's timing, not a promise. `late` and `early` name the rows whose time sits far from now: they are stored, and reached only by a query on `ingestTs` or one with no time bound.

History does not go through `insert`: every row would land in today's ingest day, where a read of a past window never looks. `pithy lakehouse backfill <table> --file <rows.ndjson> --env <env>` writes each row into its own day, one Basin Catalog commit per day into the newest version, and a rerun into a table with a latest-wins or dedupe key leaves one copy. After a schema change that holds across versions: each day's keys are also cleared from every older version, so a plain read of the day counts each row once. [`docs/commands/lakehouse.md`](../../docs/commands/lakehouse.md) has the command.

## The read path

```ts
app.get("/top", async (c) => {
  const rows = await c.var.lakehouse.analytics.pageViews
    .query()
    .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
    .where("tenantId", "=", "site-1")
    .where("occurredAt", ">=", new Date("2026-11-01T00:00:00Z"))
    .where("occurredAt", "<", new Date("2026-11-02T00:00:00Z"))
    .groupBy("page")
    .orderBy("views", "desc")
    .limit(10)
    .execute();
  return c.json(rows);
});
```

`query()` is Kysely's `selectFrom` on that table, typed from its Zod object. `c.var.lakehouse.analytics.db` is the whole Kysely instance, for a join or a funnel across tables, `c.var.lakehouse.analytics.execute(query)` returns the rows with the bytes the query scanned, and `compile(query)` returns the statement `execute` would send after every guard. Every query runs through Basin SQL with the application's one runtime token, read through `@pithy-sh/secrets` on the first query of a request and never before.

A synced table that has not received a row yet reads as empty: a read returns no rows, a count returns 0, and a join or an `EXISTS` behaves as against a table with no rows. Basin creates a table's storage with its first rows, so a fresh environment's dashboards load before anything is written, and no sentinel row is needed. A query that reads only such tables is answered without Basin, which refuses a query that names no table, and that answer refuses a shape it cannot evaluate rather than guess, with `lakehouse/query_refused`. A filter or a selected column over no rows is never evaluated, so a plain read is always answered; the refusals fall on a join that keeps a row of its other side, and on the one row an aggregate with no `GROUP BY` returns, where raw SQL other than one aggregate call such as `count(*)`, most scalar functions, and a window function are refused. `@pithy-sh/basin`'s README lists them. A query that also reads a table with rows goes to Basin as usual.

A query Basin would refuse is refused before it is sent, and a table with a `tenantField` refuses any query that does not filter it with `=` and bound its time field on both sides. Every failure is a `PithyError`, and no `BasinError` or `BasinSqlError` leaves the capability:

| Code | Status | When |
|---|---|---|
| `lakehouse/invalid_row` | 400 | A row its Zod object refuses. Nothing was sent |
| `lakehouse/query_refused` | 500 | A query the guard or Basin refuses, one whose result passed the byte guard, or one that reads only tables with no rows yet in a shape answered without Basin cannot evaluate |
| `lakehouse/not_synced` | 503 | An environment or table `pithy lakehouse sync` has not reached, or a write to a table whose Zod object changed after the last sync. Nothing was sent, unless `partialInsertOf(error)` names rows committed by an insert split over several HTTP requests |
| `lakehouse/invalid_config` | 500 | A lockfile that does not parse, two lakehouses with one name, two tables whose stream bindings share one name, a system job naming a table its lakehouse does not declare, or a materialization naming a job the Worker does not declare or reading a table its job does not name. With saved queries on: `queries` names a lakehouse the Worker does not declare or one without `queryRuns`, `organization` is not composed, or its role catalog does not declare `authorPower` |
| `core/upstream_failed` | 502 | Basin failed, or refused the token: rotate `runtime` once lakehouse is composed. On an insert split over several HTTP requests, `partialInsertOf(error)` names the rows committed, unknown and not sent |

## The versioning model

A sink cannot write to a table it did not create, and a pipeline's schema is fixed. So the Zod object's hash names the physical table: `page_views__3f1c2a9d`. Change the object and sync, and the table gets a new version: a new sink, pipeline and Iceberg table. The superseded version's sink and pipeline are retired once the cutover is proven; its table stays.

By default each table keeps one stream for life, so its stream binding never changes. `pithy lakehouse sync` writes the binding into `wrangler.jsonc` once, and a later version leaves the file as it was. A Worker still on the earlier shape keeps writing through the same binding, and its rows keep landing, so a schema change does not wait on a writer redeploy. A version that adds a required field, makes one required, or changes the type of one that stays required, is refused, naming the field: add it `.nullable()`, since rows from Workers on the earlier shape keep arriving. Sync until the cutover is done, then deploy the Workers that write the new shape. `@pithy-sh/basin`'s README has the cutover, the `{ value }` wire format and what the account's limits allow.

Reads union every version, each projected to the current shape. A column an older version lacks reads as `NULL` there, and a predicate is applied inside every version's branch, so each one prunes. Nothing is backfilled, nothing is lost, and there is no downtime. The lockfile records every version per environment, so the Worker knows the union with no lookup: commit it, and redeploy after each sync that changes it.

A table declared with `stream: "fixed"` gets a stream per version instead, and a table synced before stable streams keeps its stream until its schema next changes, which moves it onto a stable one. Either way the binding moves to the new stream, and a Worker writes to the old one until it is redeployed: `pithy lakehouse sync --keep-superseded`, deploy, then `pithy lakehouse sync` again, and no row is sent to a stream already deleted. [`docs/commands/lakehouse.md`](../../docs/commands/lakehouse.md) has the rest of the command.

## Local development

`pithy dev` runs every lakehouse on DuckDB, locally, through `@pithy-sh/basin`'s emulator. It runs in the `pithy dev` supervisor, never in a Worker, and keeps one file per lakehouse under `.wrangler/state/v3/basin/`, beside the local D1, so every Worker in the project reads the same tables. `pithy add lakehouse` writes `@duckdb/node-api` and `kysely-duckdb` as root `devDependencies`, and `pithy dev` refuses without them.

Every Worker is handed one var, `PITHY_LAKEHOUSE_ORIGIN`. When `ENVIRONMENT` is `dev`, `c.var.lakehouse` sends its queries and inserts there over the same HTTP paths it uses on Basin, reads no token and writes through no stream binding. Any other environment ignores the var, so a deployed Worker never sends a row to a loopback origin. `pithy dev` syncs the local tables before any Worker starts and again when a definition changes, and `lakehouse.lock.json` holds real environments only, so a local schema edit changes no committed file.

Saved queries work locally too. Run `pithy migrate` once so the local D1 holds `pithy_lakehouse_saved_queries`, and `pithy dev` syncs the run log with the other tables. Saving holds a query to the same guards Basin's runtime does. A local estimate is an approximation: `EXPLAIN FORMAT JSON` on the local store answers DuckDB's own row estimate for each scan, and bytes as those rows times the average width of the columns it reads. A query DuckDB prunes to an empty result, and a `count(*)` that reads no column, estimate 0 bytes locally, where Basin bills a scan for them. `maxAdHocBytes` and a record's `maxBytesScanned` compare against that estimate under `pithy dev`, never against what Basin would bill.

A feature environment uses the local store too. `pithy feature create --lakehouse` provisions the real thing on Basin, under the feature's own names, and `pithy feature destroy` removes it, bucket and all. [`docs/commands/feature.md`](../../docs/commands/feature.md).

## Materializations

A rollup is declared on the lakehouse: a query from `@pithy-sh/basin`'s `defineMaterialization`, which carries its name, the tables it reads and its parameters' Zod object, and the derived table it writes.

```ts
import { defineMaterialization } from "@pithy-sh/basin/src/materialize/materialize";

export const pageViewsDaily = defineTable({
  name: "pageViewsDaily",
  namespace: "analytics",
  schema: PageViewsDaily,
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

export const dailyPages = defineMaterialization({
  name: "dailyPages",
  tables: [pageViews],
  params: z
    .object({
      tenantId: z.string().describe("The site."),
      from: z.date().describe("The first day."),
      to: z.date().describe("The day after the last."),
    })
    .describe("One site's window."),
  window: ({ tenantId, from, to }) => ({ from, to, tenant: tenantId }),
  query: (db, { tenantId, from, to }) => db.selectFrom("pageViews") /* … */,
});

export const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily],
  materializations: [{ materialization: dailyPages, into: pageViewsDaily }],
});
```

Sync creates the derived table, since it is one of the lakehouse's tables. `pithy lakehouse materialize dailyPages --params '{"tenantId":"acme","from":"2026-11-01","to":"2026-11-02"}' --env staging` validates the parameters against the Zod object and runs the window: on the local store in `dev`, on Basin elsewhere. Refused parameters run no query. A rerun of a window leaves one result.

### Across tenants

A rollup of every tenant reads a tenant-guarded source with no tenant filter, which the guard refuses. A system job lets it: declared in code, on the capability, and named by the materialization.

```ts
export const allPages = defineMaterialization({
  name: "allPages",
  tables: [pageViews],
  params: z.object({ from: z.date().describe("The first day."), to: z.date().describe("The day after the last.") }).describe("A window."),
  window: ({ from, to }) => ({ from, to, allTenants: true }),
  query: (db, { from, to }) => db.selectFrom("pageViews") /* every tenant, grouped by tenantId */,
  systemJob: "daily-rollup",
});
```

```ts
// apps/api/pithy.config.ts
// capabilities: [secrets(...), lakehouse({ lakehouses: [analytics], lock, systemJobs: { "daily-rollup": { tables: ["pageViews"], tenants: "all" } } }), …]
```

- **A job names what it reads.** `tables` are table names in the job's lakehouse, `lakehouse` names it when the Worker composes more than one, and `tenants` is `"all"`, or `"listed"` with a `maxTenants` cap on the `IN (…)` list a query names, 1000 by default. A job naming a table its lakehouse does not declare is `lakehouse/invalid_config` when the config loads.
- **A materialization reads only its job's tables.** One naming a job the Worker does not declare, or reading a table its job does not name, is refused when the config loads. Two Workers composing one lakehouse declare the same jobs, or the CLI refuses them.
- **Every Basin the capability builds declares them**: `c.var.lakehouse`, `pithy dev`'s local store, and the target `pithy lakehouse materialize` and a scheduled run write through. So `pithy lakehouse materialize allPages --params '{"from":"2026-11-01","to":"2026-11-02"}' --env staging` runs the window across tenants from CI, and code in the Worker may name a job with `.$systemJob(name)`.
- **The guard still holds.** A job relaxes the tenant filter in its own tables and nothing else: every time bound is required, and a query under it that reads another tenant-guarded table filters that table with `tenantId = ?` as any query does. A cross-tenant read with no job, or naming one the lakehouse does not declare, is refused before anything is sent, in `dev`, in CI and in a scheduled run alike. A window for one tenant runs without the job.
- **Only code names one.** No route, saved query, ad-hoc query or agent tool takes a system job: a body naming one is refused, and a request can never widen a query beyond its tenant.

## Deletes

`pithy lakehouse delete purge`, `expire` and `erase` run `@pithy-sh/basin`'s deletes on a table, in every version: one tenant's rows, the rows ingested before a day, or the rows whose fields match. `--dry-run` counts what each version would lose and deletes nothing. A real run needs `--confirm-delete` or a person's yes, and exits 5 without one. [`docs/commands/lakehouse.md`](../../docs/commands/lakehouse.md).

A delete removes the rows from reads at once. Their bytes stay in R2 under the snapshots taken before it, until Basin Catalog's maintenance expires those snapshots. `pithy lakehouse sync` turns snapshot expiration on for the lakehouse's catalog and gives every table, `queryRuns` included, the same default: snapshots older than seven days go, keeping the newest one. So a deleted row leaves R2 after about a week, plus the wait for Basin's maintenance, which is scheduled hourly and can start later. When it runs is Cloudflare's to decide, not Pithy's. Each delete's result says when, in its `bytes` sentence, from the expiration the lockfile records sync applied to every version of the table. Until a sync has, the sentence claims no age and says the bytes may stay. An environment synced before this picks the default up on its next sync. `pithy lakehouse delete` reads the lockfile from disk, so its sentence names the age at once. The account purge's attestation reads the lockfile the Worker imports at build, so it names the age once the synced lockfile is committed and the Worker redeployed.

A table sets its own on its definition, and sync applies exactly that:

```ts
// Keep a month of snapshots, and always the newest three.
maintenance: { snapshotExpiration: { maxSnapshotAge: "30d", minSnapshotsToKeep: 3 } },

// Keep every snapshot. A delete still runs, and the bytes stay in R2.
maintenance: { snapshotExpiration: false },
```

An age is a whole number and `d`, `h`, `m` or `s`, as Basin takes it: `7d`, `12h`, `30m`, `90s`. `defineTable` refuses any other unit. The bytes leave R2 after the age plus the wait for Basin's maintenance, which it schedules hourly for each table and which can start later than that. A `minSnapshotsToKeep` above 1 keeps that many old snapshots whatever their age, so a table that commits rarely keeps a deleted row's bytes longer, and the result says so. A table that opts out keeps every snapshot, and every delete on it says the bytes stay. `pithy doctor` names each table that does. A table's setting reaches every version of it, a superseded one included, once that version's table exists, which for a sink's table is the sync after its first rows land; until then the catalog's own expiration covers it, which sync sets to seven days and one kept, bringing a catalog set otherwise to that. Files no snapshot references and rows still in flight through a stream are outside expiration.

The saved-query run log, `queryRuns`, is a table like any other, declared with `stream: "fixed"`: a version that adds a required field syncs with a stream of its own rather than being refused, and its binding moves the way a fixed table's does. `pithy lakehouse delete expire --table queryRuns --before <date>` ages runs out, and `pithy lakehouse delete erase --table queryRuns --where '{"callerId":"u_123"}'` drops one caller's. An erased run no longer counts in a record's stats. The account purge erases a deleted person's runs for you: [The account purge](#the-account-purge).

## Saved queries

Name a query once, and call it again by that name: from your app, your dashboard, or an agent. A record holds the name, what the query is for, who saved it, the power a caller's role must hold to run it, the parameters it takes, and an optional ceiling on what one run may scan. The records live in D1, so saving one needs no deploy, and it is callable the moment it is saved.

Turn it on by adding the run log to the lakehouse the queries read, and naming the power that authors them:

```ts
// apps/api/src/lakehouse.ts
import { queryRuns } from "@pithy-sh/lakehouse/src/queries/runLog";

export const analytics = defineLakehouse({ name: "analytics", tables: [pageViews, queryRuns] });
```

```ts
// apps/api/pithy.config.ts
// capabilities: [secrets(...), organization({ roles }), lakehouse({ lakehouses: [analytics], lock, queries: { lakehouse: "analytics", authorPower: "analytics:author" } }), …]
```

Bind `DB`, run `pithy lakehouse sync` for the run log and `pithy migrate` for `pithy_lakehouse_saved_queries`, `pithy_lakehouse_schedules` and `pithy_lakehouse_schedule_windows`. Saved queries need `organization`: its role catalog must declare `authorPower` and every power a record names.

A query is data, not SQL: one table, the columns and aggregates it returns, filters that compare a column with a declared parameter, and its grouping, order and limit.

```sh
curl -X POST https://api.example.com/lakehouse/queries -H 'content-type: application/json' -d '{
  "name": "top-pages",
  "purpose": "The ten most viewed pages of a site in a window.",
  "power": "analytics:read",
  "parameters": {
    "tenantId": { "type": "string", "description": "The site.", "bind": "organization" },
    "from": { "type": "timestamp", "description": "The window'"'"'s first instant." },
    "to": { "type": "timestamp", "description": "The instant after the window." }
  },
  "query": {
    "from": "pageViews",
    "select": [{ "kind": "column", "column": "page" }, { "kind": "aggregate", "fn": "count", "as": "views" }],
    "where": [
      { "column": "tenantId", "op": "=", "value": { "param": "tenantId" } },
      { "column": "occurredAt", "op": ">=", "value": { "param": "from" } },
      { "column": "occurredAt", "op": "<", "value": { "param": "to" } }
    ],
    "groupBy": ["page"],
    "orderBy": [{ "by": "views", "direction": "desc" }],
    "limit": 10
  }
}'
```

Run it with the arguments in a `POST` body, never a URL:

```sh
curl -X POST https://api.example.com/lakehouse/queries/top-pages/run -H 'content-type: application/json' \
  -d '{ "arguments": { "from": "2026-11-01T00:00:00Z", "to": "2026-11-02T00:00:00Z" } }'
```

- **A record names a power, never a role.** A power the role catalog does not declare is refused at save with `lakehouse/undeclared_power`. Running takes the record's power; saving, changing, deleting and the ad-hoc path take `authorPower`. A caller who could neither run nor author a query gets the 404 a missing one gets.
- **Arguments are validated, then inlined as escaped literals** by kysely-basin's literal encoder. Basin SQL takes no bind parameters, so a value is written into the query, quotes doubled, and never interpolated.
- **A caller-bound parameter is filled from the caller**: `bind: "organization"` with the organization the request acts for, `bind: "caller"` with the signed-in person, even when the request names an agent acting for them. Only an agent principal that acts for no one, from code in the Worker, binds its own id. A body that sets one is refused with `lakehouse/invalid_arguments`. The guard proves a tenant filter exists; the binding proves it is the caller's.
- **A guarded table is guarded here too.** A query on a table with a `tenantField` is refused at save unless it filters the tenant with `=` and bounds the time from both sides, each on a parameter.
- **Every run appends one row to the run log**, `queryRuns`, through the lakehouse's own insert path: a run id of its own, the query, the caller, bytes scanned, duration and outcome. A run writes nothing to D1. A row the log refuses is written to the Worker's log instead, and the run's answer still goes back. `GET /lakehouse/queries/:name/stats` reads a record's run count and bytes from the log, which, like any table, shows a run about two minutes after it.
- **The ad-hoc path estimates before it runs.** `POST /lakehouse/adhoc/run` takes an unsaved query, reads `EXPLAIN FORMAT JSON`'s scan nodes for `bytes` and `rows_estimate`, which scans nothing, and refuses above `maxAdHocBytes` (one GiB by default) with `lakehouse/over_cap`. `POST /lakehouse/adhoc/estimate` returns the estimate alone. A record's `maxBytesScanned` holds its runs to a ceiling the same way.
- **Authoring and running are distinct audit actions**, written when `audit` is composed: `lakehouse/query_saved`, `query_updated` and `query_deleted`, then `lakehouse/query_run` and `lakehouse/adhoc_run`, the ad-hoc row carrying its statement.
- **A creator may be an agent.** A signed-in person's request may name the agent acting for them as `agent: { id }`, recorded as the principal with the person beside it. It is the person's claim: it names who acted and grants nothing the person's role does not. Code in the Worker calls `createSavedQueries` from `@pithy-sh/lakehouse/src/queries/registry` with an agent principal of its own, and is held to the same checks.

| Code | Status | When |
|---|---|---|
| `lakehouse/query_not_found` | 404 | No saved query has the name, or the caller may neither run nor author it |
| `lakehouse/query_name_taken` | 409 | A saved query already has the name |
| `lakehouse/undeclared_power` | 400 | A record names a power the role catalog does not declare |
| `lakehouse/invalid_query` | 400 | A query names a table, column or parameter the lakehouse does not have, the guard refuses it, or input from code in the Worker names a system job (a route refuses the body first, as `validation/invalid_input`) |
| `lakehouse/invalid_arguments` | 400 | Arguments the parameters refuse, or a value for a caller-bound one |
| `lakehouse/over_cap` | 400 | The estimate is above the ad-hoc cap or the record's ceiling. Nothing ran |

A query can return a parameter's value as a column, `{ "kind": "parameter", "param": "from", "as": "day" }`: the same value on every row, which needs no grouping beside an aggregate. A scheduled rollup uses it to stamp each row with its window.

## Schedules

A schedule runs a saved query on a cadence into a derived table, as the person or agent who made it, within the query's ceiling. Dashboards read the rollup instead of the raw events. A schedule is a row in D1, so owners and agents create one at runtime, with no deploy.

Turn it on per lakehouse. It must be the one saved queries read:

```ts
export const pageViewsDaily = defineTable({
  name: "pageViewsDaily",
  namespace: "analytics",
  schema: PageViewsDaily, // tenantId, page, day, views, sessions
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});

export const analytics = defineLakehouse({
  name: "analytics",
  tables: [pageViews, pageViewsDaily, queryRuns],
  schedules: true,
});
```

`schedules: true` widens the application's `runtime` token with Basin Catalog Write and R2 Write, which a run writes the derived table with. The application holds one `runtime` token per environment, bound into every Worker that calls Cloudflare, so once any lakehouse schedules, every Worker holding that token holds R2 Write, and every table it loads, in any lakehouse, comes with credentials that can write R2. A project keeps R2 Read only while none of its lakehouses schedules. Rotate `runtime` after turning it on: `pithy token rotate runtime --env <env>`.

Export the two Workflow classes from the Worker's entry, beside `createEntrypoint`. The bodies are the kit's:

```ts
// apps/api/src/index.ts
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from "cloudflare:workers";
import { NonRetryableError } from "cloudflare:workflows";
import { runLakehouseSchedule, runLakehouseScheduleTick } from "@pithy-sh/lakehouse/src/schedules/workflow";

export class LakehouseScheduleTickWorkflow extends WorkflowEntrypoint<Record<string, unknown>> {
  override run(event: WorkflowEvent<unknown>, step: WorkflowStep) {
    return runLakehouseScheduleTick(this.env, event, step);
  }
}
export class LakehouseScheduleRunWorkflow extends WorkflowEntrypoint<Record<string, unknown>> {
  override run(event: WorkflowEvent<unknown>, step: WorkflowStep) {
    return runLakehouseSchedule(this.env, event, step, NonRetryableError);
  }
}
```

Bind them, with the tick's cron:

```jsonc
// apps/api/wrangler.jsonc, in each environment's stanza
"workflows": [
  { "binding": "LAKEHOUSE_SCHEDULE_TICK", "name": "acme-prod-lakehouse-schedule-tick", "class_name": "LakehouseScheduleTickWorkflow" },
  { "binding": "LAKEHOUSE_SCHEDULE_RUN", "name": "acme-prod-lakehouse-schedule-run", "class_name": "LakehouseScheduleRunWorkflow" }
],
"triggers": { "crons": ["*/15 * * * *"] }
```

`pithy worker sync` leaves these entries and the cron where you wrote them. Until they are bound, schedules wait, and their periods catch up once they are.

`pithy worker sync` writes icebird's `hysnappy` alias into the Worker's `wrangler.jsonc`, which the writer needs in workerd, and takes it out once no lakehouse there schedules. `pithy doctor` and `pithy deploy` refuse a Worker that schedules without it. Neither Workflow class loads anything at Worker startup: each body imports the run's code on its first call.

Create one over REST:

```sh
curl -X POST https://api.example.com/lakehouse/schedules -H 'content-type: application/json' -d '{
  "query": "daily-pages",
  "target": "pageViewsDaily",
  "cadence": { "every": "daily", "at": "02:15" }
}'
```

- **A cadence is named.** `hourly`, `daily` or `weekly`, each with an offset in UTC: `{ "every": "daily", "at": "02:15" }`, `{ "every": "hourly", "at": "00:30" }`, `{ "every": "weekly", "on": "monday", "at": "06:00" }`. A run never starts in the first five minutes after its period ends, so the window's last rows are visible first: Basin shows a row about two minutes after it is inserted, and a window that settled is never run again. An offset under five minutes, `00:00` included, counts as five, so `daily` at `00:00` runs at the 00:15 tick.
- **A window is the whole UTC period before the run.** `daily` covers yesterday, 00:00 to 24:00 UTC. The run binds the window to two timestamp parameters, `from` and `to` by default, which the saved query declares; `window: { "from": "since", "to": "until" }` names others. A new schedule runs the latest complete period on the next tick.
- **A run reads what any time-bounded query reads.** A row ingested more than its table's `maxLateness` after its time sits outside every window bounded on that time, so a source table fed late declares the lateness it takes.
- **One Cron Trigger fires every 15 minutes.** It finds the due schedules and records each due window in `pithy_lakehouse_schedule_windows`, a ledger in D1 with one row per schedule and window. It claims each window there with a compare-and-set before it starts one Workflow instance for it, under an id naming the schedule, the window and the claim. A trigger that fires twice, or two ticks that overlap, start one run per claim.
- **The scheduler settles each window once.** Only the run holding a window's current claim may settle it in the ledger, with its outcome. A window that succeeded, failed or was refused is never claimed again, so the scheduler never materializes it twice; a run of a window settled already, or claimed again since, does nothing and records nothing. A window whose run never settles it, because the instance never started or ended before it reached D1, stays claimed and owed: each tick asks for its instance again, which Cloudflare answers as already there until it forgets the instance id, and then the window runs again.
- **The run log is appended after the ledger settles, and can miss a run.** The append is a step of its own, retried by the platform. Every row of one claim carries the same `runId`, so an append retried after Basin took it is stored twice and counted once: stats read `queryRunsDeduped`. An append that fails through every retry leaves the window settled in the ledger and the run absent from the run log and its stats. Its audit event is lost too, since the audit step comes after the append. The Workflow instance ends in error, where Cloudflare's dashboard shows it.
- **A pause holds windows, it does not lose them.** A run that finds its schedule paused hands its window back, open, and records nothing. The first tick after a resume claims it again, so it runs once, like a window that fell due while paused. A run already past its owner check when the pause lands finishes.
- **Missed periods catch up, up to seven.** They run on the next tick, oldest first. Older ones are recorded in the run log as skipped, in one row, and so is a window handed back while paused that falls more than seven periods behind before the resume, or one whose run starts that late.
- **It runs as its owner.** Creating one takes the saved query's power, and the creator owns it. Every run first checks the owner still holds that power, through the same membership and role catalog a route checks. An owner who lost the power, left the organization, or whose account is deleted or suspended, pauses the schedule with the reason. So does a revoked agent. Restoring the power does not resume it: someone who holds the power resumes it, and becomes its owner. An agent acting for a person is checked as that person, and owns the schedule only while acting for that same person, since an agent's id is self-asserted. An agent acting for no one is checked through `lakehouse({ queries: { agentPowers } })`, your own agent registry, and pauses without it.
- **It writes one organization's rows.** The target must be a derived table the lakehouse declares, with a `tenantField`, and the saved query must bind a parameter to the organization. A run replaces that organization's rows in its window and no other's, and a row of another tenant fails the run before anything is written.
- **A ceiling holds every run.** A run estimates with `EXPLAIN FORMAT JSON` first, and refuses above the saved query's `maxBytesScanned`, or the schedule's own when it is lower. A schedule can lower the ceiling, never raise it. A refused run is recorded, and the schedule keeps running. A plan with no scan the estimate can read fails the run, recorded, rather than passing it as free: Basin plans a window it prunes to nothing as an empty scan, so a schedule with a ceiling over a window with no rows fails that run. So does a schedule with a ceiling over a source table that has had no rows yet: there is no plan to estimate.
- **Parameters come from the schedule.** The window is computed per run, fixed `arguments` are saved with it, and a caller-bound parameter is bound from the schedule: its organization, or its owner. A request that sets one is refused.
- **Retries follow the error.** The Workflow retries what `materialize()` marks retryable, with backoff. A final failure is recorded and not retried, and so is a check, of the owner or the estimate, that fails until the Workflow gives up on it.
- **Each run is one row in the run log**: its `runId`, the saved query, the schedule, the owner, the window, bytes scanned, rows written, duration and outcome. `GET /lakehouse/schedules/:id/stats` reads a schedule's runs, bytes and rows written from it, and a saved query's stats count its scheduled runs too. The run log gained these columns, so `pithy lakehouse sync` mints a new version of it; reads span both. A row from before `runId` reads it as `NULL`, so stats count two such runs once only when one caller started both in the same millisecond.
- **Every act is audited.** `lakehouse/schedule_created`, `schedule_paused`, `schedule_resumed` and `schedule_deleted` record who managed it. `lakehouse/schedule_run` records each run as the schedule, `schedule:<id>`, on its owner's behalf.
- **No request names a system job.** A schedule created over a route always runs for its organization. A body naming a system job is refused.

| Method | Path | Who |
|---|---|---|
| POST | `/lakehouse/schedules` | The saved query's power |
| GET | `/lakehouse/schedules` | Any signed-in person: the schedules they hold the power for, or own |
| GET | `/lakehouse/schedules/:id` | The power, or the owner |
| POST | `/lakehouse/schedules/:id/pause` | The power, or the owner |
| POST | `/lakehouse/schedules/:id/resume` | The power. The resumer becomes the owner |
| DELETE | `/lakehouse/schedules/:id` | The power, or the owner |
| GET | `/lakehouse/schedules/:id/stats` | The power, or the owner |

### Declared in code

A rollup of every tenant runs on a schedule declared in code, never over a route. It runs a materialization of the lakehouse saved queries read, which declares `schedules: true`, and only such a schedule runs under a system job.

```ts
// apps/api/pithy.config.ts
// lakehouse({
//   lakehouses: [analytics],
//   lock,
//   queries: { lakehouse: "analytics", authorPower: "analytics:author" },
//   systemJobs: { "daily-rollup": { tables: ["pageViews"], tenants: "all" } },
//   schedules: { "all-pages-daily": { materialization: "allPages", cadence: { every: "daily", at: "02:15" } } },
// })
```

- **Each tick writes it.** The tick writes every declared schedule as a row owned by the system before it reads which are due, and rewrites one whose declaration changed. A new one runs the latest complete period on that tick. Windows, catch-up and the ledger work as for any schedule.
- **A tick runs only what its Worker declares.** Workers composing saved queries on one lakehouse share its rows, so a tick never deletes a system schedule its Worker does not declare, and never runs one. A schedule removed from every Worker stays as a row nothing runs; declaring it again resumes it from its next window, within the catch-up limit. Every `pithy lakehouse` command, and `pithy deploy`, refuses two such Workers that declare different `schedules`. A system schedule is its lakehouse and its name, so Workers sharing one database that tick different lakehouses keep a row each, even under one schedule name.
- **The window binds two date parameters**, `from` and `to` by default; `window: { from, to }` names others. `arguments` give every other parameter a fixed value, a date as its ISO string. A schedule whose materialization the lakehouse does not declare, whose parameters refuse its arguments, or whose window is not the period a run binds, is refused when the config loads, and so is one without saved queries on a scheduling lakehouse.
- **It runs as the system.** No owner check and no ceiling: the code declared both the query and the job. A run reads every tenant its job covers and replaces every tenant's rows in its window.
- **The system is the actor.** Its run-log row has `callerKind: "system"`, the system job as `callerId` (`system` when its materialization names none), and no saved query or organization. `lakehouse/schedule_run` records it with `actorType: "system"`, no actor id, and the job in `metadata.systemJob`.
- **No request reaches it.** It is never listed, and reading, pausing, resuming, deleting or counting it over a route is the 404 a missing schedule gets. Change it in code.

Run `pithy migrate` after upgrading: `pithy_lakehouse_schedules` gains the `materialization`, `system_job` and `lakehouse` columns a declared schedule fills.

| Code | Status | When |
|---|---|---|
| `lakehouse/schedule_not_found` | 404 | No schedule has the id in the acting organization, or the caller neither owns it nor holds its saved query's power |
| `lakehouse/invalid_schedule` | 400 | Input naming a system job from code in the Worker (a route refuses the body first, as `validation/invalid_input`), a target that is not a declared derived table with a `tenantField`, window parameters the query does not declare as timestamps, no organization-bound parameter, arguments for the window, or a ceiling above the saved query's |

## The account purge

Saved queries, schedules and the run log hold a person's id, and the account purge reaches all three. Each is its own step, so one that fails retries alone:

- **`lakehouse/saved-queries`** replaces the person's id on every query they created, or an agent created for them, with `erased-user`. The queries stay callable.
- **`lakehouse/schedules`** replaces their id as owner the same way, and pauses each schedule. Someone who holds the power resumes it as its new owner.
- **`lakehouse/runs`** erases their runs from the run log, in every version, through `@pithy-sh/basin`'s `erase()`. Reads stop returning them at once. The bytes leave R2 after the run log's snapshot expiration, about a week by default, once Basin's maintenance runs, and the erasure attestation says so once every environment's lockfile entry records that expiration applied to every version of the run log; before that it claims no age and says the bytes may stay. A run log declared with `snapshotExpiration: false` is still erased, and the attestation says plainly that the bytes stay in R2. [Deletes](#deletes) has the default and the override.

The data-subject export lists the queries they created, the schedules they own and the runs they made. An organization's purge deletes its schedules and their window ledger. The ledger names no one, only a schedule id, a window, a claim count and an outcome, so a person's purge and export have nothing to do there.

The purge erases the run log from the Worker, which writes R2, so it needs the lakehouse saved queries record their runs in to declare `schedules: true`: that is what widens the runtime token and has `pithy worker sync` write the `hysnappy` alias the writer loads with. Saved queries alone never widen the token. In a lakehouse that does not schedule, `lakehouse/runs` fails, naming both fixes: declare `schedules: true` and rotate `runtime`, or erase the person's runs from CI with `pithy lakehouse delete erase --table queryRuns --where '{"callerId":"<their id>"}'`.

## Tokens

Lakehouse adds Basin SQL Read, R2 Read and Pipelines Send to the application's one `runtime` token: a table's S3 credentials inherit the R2 level of the token that loads it, so a query token holds R2 Write only where something in the Worker writes. A lakehouse with `schedules: true` adds Basin Catalog Write and R2 Write: a scheduled run writes its derived table, and the account purge erases a person's runs, from the Worker. The application holds one `runtime` token, so that widening reaches every Worker holding it and every table those Workers load, in any lakehouse. A project with no scheduling lakehouse keeps R2 Read. `ci-system` gains Basin SQL Read, Basin Catalog Write, Pipelines Write, Pipelines Send and R2 Write, for sync, backfill, materializations and deletes, which run with it in CI and with your own credential on your machine, never with the runtime token. Each sink writes with a token of its own, which Cloudflare holds and no Worker sees. [`docs/TOKENS.md`](../../docs/TOKENS.md) says why.

`pithy cloudflare connect` asks for the four Basin scopes in a project that composes lakehouse, and only there.

## Seeding

`pithy seed` writes lakehouse rows through the same Zod objects. In `dev` they go to the local store: through a running `pithy dev`, or a store `pithy seed` opens and closes itself. See [`docs/SEED.md`](../../docs/SEED.md).

## License

MIT.
