# @pithy-sh/lakehouse

Your event and telemetry tables on Cloudflare Basin, typed from one Zod object, behind `c.var.lakehouse`.

Page views, clicks, game events, request spans: append-only, high-volume, read by range and aggregate. D1 is the wrong shape for them. Declare each table once, and `pithy lakehouse sync` builds the Iceberg table, the stream and the sink behind it, in your own account. A Worker writes typed rows through a stream binding and reads typed queries through Basin SQL.

It is the kit capability over [`@pithy-sh/basin`](../basin/README.md), which works without the kit. This package adds the kit's wiring: `c.var`, the runtime token through `@pithy-sh/secrets`, `PithyError`, the CLI and the lockfile.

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

Accepted is not queryable. A row is visible to queries about two minutes after `insert` returns. `late` and `early` name the rows whose time sits far from now: they are stored, and reached only by a query on `ingestTs` or one with no time bound.

History does not go through `insert`: every row would land in today's ingest day, where a read of a past window never looks. `pithy lakehouse backfill <table> --file <rows.ndjson> --env <env>` writes each row into its own day, one Basin Catalog commit per day, and a rerun into a table with a latest-wins or dedupe key leaves one copy. [`docs/commands/lakehouse.md`](../../docs/commands/lakehouse.md) has the command.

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
| `lakehouse/not_synced` | 503 | An environment or table `pithy lakehouse sync` has not reached, or a write to a table whose Zod object changed after the last sync. Nothing was sent |
| `lakehouse/invalid_config` | 500 | A lockfile that does not parse, two lakehouses with one name, or two tables whose stream bindings share one name. With saved queries on: `queries` names a lakehouse the Worker does not declare or one without `queryRuns`, `organization` is not composed, or its role catalog does not declare `authorPower` |
| `core/upstream_failed` | 502 | Basin failed, or refused the token: rotate `runtime` once lakehouse is composed |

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

## Deletes

`pithy lakehouse delete purge`, `expire` and `erase` run `@pithy-sh/basin`'s deletes on a table, in every version: one tenant's rows, the rows ingested before a day, or the rows whose fields match. `--dry-run` counts what each version would lose and deletes nothing. A real run needs `--confirm-delete` or a person's yes, and exits 5 without one. [`docs/commands/lakehouse.md`](../../docs/commands/lakehouse.md).

The saved-query run log, `queryRuns`, is a table like any other. `pithy lakehouse delete expire --table queryRuns --before <date>` ages runs out, and `pithy lakehouse delete erase --table queryRuns --where '{"callerId":"u_123"}'` drops one caller's. An erased run no longer counts in a record's stats.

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

Bind `DB`, run `pithy lakehouse sync` for the run log and `pithy migrate` for `pithy_lakehouse_saved_queries`. Saved queries need `organization`: its role catalog must declare `authorPower` and every power a record names.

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
- **Every run appends one row to the run log**, `queryRuns`, through the lakehouse's own insert path: the query, the caller, bytes scanned, duration and outcome. A run writes nothing to D1. A row the log refuses is written to the Worker's log instead, and the run's answer still goes back. `GET /lakehouse/queries/:name/stats` reads a record's run count and bytes from the log, which, like any table, shows a run about two minutes after it.
- **The ad-hoc path estimates before it runs.** `POST /lakehouse/adhoc/run` takes an unsaved query, reads `EXPLAIN FORMAT JSON`'s scan nodes for `bytes` and `rows_estimate`, which scans nothing, and refuses above `maxAdHocBytes` (one GiB by default) with `lakehouse/over_cap`. `POST /lakehouse/adhoc/estimate` returns the estimate alone. A record's `maxBytesScanned` holds its runs to a ceiling the same way.
- **Authoring and running are distinct audit actions**, written when `audit` is composed: `lakehouse/query_saved`, `query_updated` and `query_deleted`, then `lakehouse/query_run` and `lakehouse/adhoc_run`, the ad-hoc row carrying its statement.
- **A creator may be an agent.** A signed-in person's request may name the agent acting for them as `agent: { id }`, recorded as the principal with the person beside it. It is the person's claim: it names who acted and grants nothing the person's role does not. Code in the Worker calls `createSavedQueries` from `@pithy-sh/lakehouse/src/queries/registry` with an agent principal of its own, and is held to the same checks.

| Code | Status | When |
|---|---|---|
| `lakehouse/query_not_found` | 404 | No saved query has the name, or the caller may neither run nor author it |
| `lakehouse/query_name_taken` | 409 | A saved query already has the name |
| `lakehouse/undeclared_power` | 400 | A record names a power the role catalog does not declare |
| `lakehouse/invalid_query` | 400 | A query names a table, column or parameter the lakehouse does not have, or the guard refuses it |
| `lakehouse/invalid_arguments` | 400 | Arguments the parameters refuse, or a value for a caller-bound one |
| `lakehouse/over_cap` | 400 | The estimate is above the ad-hoc cap or the record's ceiling. Nothing ran |

## Tokens

Lakehouse adds Basin SQL Read, R2 Read and Pipelines Send to the application's one `runtime` token, and nothing else: a table's S3 credentials inherit the R2 level of the token that loads it, so the query token never holds R2 Write. `ci-system` gains Basin SQL Read, Basin Catalog Write, Pipelines Write, Pipelines Send and R2 Write, for sync, backfill, materializations and deletes, which run with it in CI and with your own credential on your machine, never with the runtime token. Each sink writes with a token of its own, which Cloudflare holds and no Worker sees. [`docs/TOKENS.md`](../../docs/TOKENS.md) says why.

`pithy cloudflare connect` asks for the four Basin scopes in a project that composes lakehouse, and only there.

## Seeding

`pithy seed` writes lakehouse rows through the same Zod objects. In `dev` they go to the local store: through a running `pithy dev`, or a store `pithy seed` opens and closes itself. See [`docs/SEED.md`](../../docs/SEED.md).

## License

MIT.
