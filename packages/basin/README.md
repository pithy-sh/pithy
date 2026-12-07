# @pithy-sh/basin

Typed Cloudflare Basin tables from one Zod object. It provisions the stream, the sink and the pipeline, validates every insert, and gives you a typed Kysely surface that reads across every schema version. It also writes and deletes through Basin Catalog: a rollup a query computes, history moved in from another store, one tenant, the days past a retention cutoff, or one person's rows.

It runs in any Worker or Node app and needs no other Pithy package. It depends on `kysely-basin`, the Kysely dialect for Basin SQL, on icebird for the Iceberg writes a rollup, a backfill or a delete makes, and on `kysely` and `zod` as peers.

**Every timing here is Cloudflare's, not Pithy's.** How soon a row is queryable, when Basin Catalog's maintenance runs and how long a run takes are set by Cloudflare's Pipelines, R2 and Basin Catalog. Pithy does not control them and promises none of them. The figures in these docs are what we measured, not a service level, and Cloudflare can change them.

```sh
npm install @pithy-sh/basin kysely zod
```

| Peer | Range | Proven at |
|---|---|---|
| `zod` | `^4.0.16` | 4.0.16 and the newest 4.x, in CI's `Peer ranges` job |
| `kysely` | `^0.29.0` | 0.29.0 and the newest 0.29.x, in the same job |

Both are peers, never dependencies: your Zod objects are the table models, so a second copy of `zod` would break `instanceof`, `.describe()` and the inferred types.

## A Worker that defines, syncs, writes and queries a table

Define the table once and share it between the Worker and the script that syncs it.

```ts
// tables.ts
import { z } from "zod";
import { defineTable } from "@pithy-sh/basin/src/table/define";

export const PageView = z
  .object({
    tenantId: z.string().describe("The site the view belongs to."),
    sessionId: z.string().describe("The visit."),
    page: z.string().describe("The path viewed."),
    pageType: z.string().describe("The kind of page."),
    referrerHost: z.string().nullable().describe("The referring host, or null for a direct visit."),
    utmSource: z.string().nullable().describe("utm_source, when the link carried one."),
    occurredAt: z.date().describe("When the page was viewed."),
  })
  .describe("One page view.");

export const pageViews = defineTable({
  name: "pageViews",
  namespace: "analytics",
  schema: PageView,
  timeField: "occurredAt",
  tenantField: "tenantId",
  maintenance: { compaction: { targetSizeMb: 128 } },
});
```

Sync it from your deploy, with a token holding Pipelines Write and Pipelines Send, Workers R2 Data Catalog Write, Workers R2 SQL Read and Workers R2 Storage Read, on a bucket with Basin Catalog enabled. A new stable-stream version sends a marker row through the stream, and a schema change reads it back, which is what Send and SQL Read are for:

```sh
CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… \
  basin sync --tables ./tables.ts --versions ./basin.versions.json --bucket analytics --prefix shop_prod
```

Set `BASIN_CATALOG_TOKEN` as well when the sinks should write the catalog with a token other than `CLOUDFLARE_API_TOKEN`.

The token is an API token, made in the Cloudflare dashboard. Wrangler's OAuth login carries no Basin SQL scope, so a query run on it is refused, the read-back of a schema change's marker row among them. Every query needs an API token with Workers R2 SQL Read and Workers R2 Storage Read, `BASIN_SQL_TOKEN` in the Worker below included.

**The sink token is permanent.** A sink keeps the token it was created with for life, and Cloudflare never lets it change. A token that expires or is revoked stops the sink committing, with no error anywhere: the table just stops growing. So the sink token, `BASIN_CATALOG_TOKEN` or else `CLOUDFLARE_API_TOKEN`, must be an API token that never expires. Never a short-lived one, and never an OAuth login such as `wrangler login`. Before it creates a sink, `sync()` asks Cloudflare whether the token is active, through `GET /accounts/{account_id}/tokens/verify` and then `GET /user/tokens/verify`, and refuses one that neither reports active or that carries an expiry date. A sync that creates no sink does not ask. A sync given its own `pipelines` client skips the check, since that client may hand each sink a token of its own; `verifySinkToken: true` turns it back on, and `false` turns it off. `verifySinkToken()` in `src/sync/sinkToken` is the same check on its own. A sink already created with the wrong token can be [repaired](#repairing-a-sink) while its table does not exist yet. [`basin health`](#watching-a-sink) shows a table whose sink has gone quiet.

A table that sets `maintenance.compaction`, or `maintenance.snapshotExpiration` other than `false`, needs the catalog set up for it first, and `sync()` does not do that. Compaction and snapshot expiration both run with the catalog's maintenance credential: without one stored, neither ever runs, even while the catalog and the table both report it enabled. Store it with `storeCredential()` on the catalog client (`POST /accounts/{account}/r2-catalog/{bucket}/credential`). It has a sink token's lifetime rule: the catalog keeps the token it stores, so it must be an API token that does not expire. A table's snapshot expiration also needs it on for the whole catalog: turn it on with `setCatalogMaintenance()` (`POST /accounts/{account}/r2-catalog/{bucket}/maintenance-configs`). Before it creates anything, `sync()` reads the catalog once and refuses when either is missing, naming each table and both calls. A sync with no table setting either reads nothing for it. `@pithy-sh/lakehouse`'s `pithy lakehouse sync` stores the credential and turns catalog maintenance on itself.

`basin sync` is a small bin over `sync()`. It writes `basin.versions.json`, the version manifest. Commit it, or store it wherever suits: the runtime reads it, so it knows every table it reads with no lookup. Point the Worker's stream binding at the table's `streamId` in that file. A table keeps [one stream for life](#one-stream-for-life), so you set it once:

```jsonc
// wrangler.jsonc
{ "pipelines": [{ "binding": "PAGE_VIEWS", "stream": "<the table's streamId from basin.versions.json>" }] }
```

Then write and query:

```ts
import { createBasin } from "@pithy-sh/basin/src/basin";
import type { StreamBinding } from "@pithy-sh/basin/src/write/insert";
import { parseManifest } from "@pithy-sh/basin/src/versions/manifest";
import versions from "./basin.versions.json";
import { pageViews } from "./tables";

interface Env {
  PAGE_VIEWS: StreamBinding;
  CLOUDFLARE_ACCOUNT_ID: string;
  BASIN_SQL_TOKEN: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const basin = createBasin({
      tables: [pageViews],
      versions: parseManifest(versions),
      sql: { accountId: env.CLOUDFLARE_ACCOUNT_ID, bucket: "analytics", token: env.BASIN_SQL_TOKEN },
      ingest: { bindings: { pageViews: env.PAGE_VIEWS } },
    });

    if (request.method === "POST") {
      const { committed, late, early } = await basin.insert("pageViews", [
        { tenantId: "acme", sessionId: "s1", page: "/pricing", pageType: "pricing", referrerHost: null, utmSource: null, occurredAt: new Date() },
      ]);
      return Response.json({ committed, late: late.length, early: early.length });
    }

    const { rows, bytesScanned, durationMs } = await basin.execute(
      basin.db
        .selectFrom("pageViews")
        .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
        .where("tenantId", "=", "acme")
        .where("occurredAt", ">=", new Date("2026-11-01T00:00:00Z"))
        .where("occurredAt", "<", new Date("2026-11-02T00:00:00Z"))
        .groupBy("page")
        .orderBy("views", "desc")
        .limit(10),
    );
    return Response.json({ rows, bytesScanned, durationMs });
  },
};
```

Outside a Worker, pass `ingest: { token }` with a Pipelines Send token instead, and `insert()` posts to the stream's HTTP endpoint.

### A batch over one request

A binding sends a batch in one call. Over HTTP, a batch larger than one request carries, `MAX_INGEST_BYTES` (4 MB, under Basin's 5 MB limit), goes as several requests in order, and Basin cannot make them atomic: a failure part-way through leaves the batch partly landed. The `BasinError` then carries `partial`, three sets of your own rows in input order, which together are the whole batch:

- `committed`: in the requests Basin accepted. Stored: never send them again.
- `unknown`: in the request that got no answer, such as a timeout, a lost reply, any 5xx or gateway page, or a reply that could not be read. They may or may not have landed, since a gateway can answer for a request that landed behind it.
- `notSent`: in the request Basin refused with a 4xx, and in every one after it. Nothing of them was stored.

Insert `notSent` again and each row lands once. Send `unknown` again only into a table with a `dedupe` or `latestWins` key, which reads a second copy as one, as in [example E](#e-a-retried-insert-counted-once). `retryable` is false on such an error, since sending the whole batch again writes the committed rows twice. A batch that fits one request throws that request's own error, with no `partial`. `insert()` never retries an ingest request itself, unlike the SQL client, which retries a 5xx: a request that got no answer may have landed, so sending it again is yours to decide, by the rules above.

```ts
import { BasinError } from "@pithy-sh/basin/src/error";

try {
  await basin.insert("pageViews", rows);
} catch (error) {
  if (!(error instanceof BasinError) || error.partial === undefined) throw error;
  await basin.insert("pageViews", error.partial.notSent as typeof rows);
}
```

## The table model

One Zod object is the table: the stream schema, the Iceberg table the sink creates, the insert validation and the Kysely types all come from it. Fields are camelCase and columns snake_case, with no flag. `ingestTs` is reserved: it reads the hidden `__ingest_ts` column every sink-created table carries.

| Zod | Stream type |
|---|---|
| `z.string()`, `z.enum()`, a string `z.literal()` | `string` |
| `z.int32()` | `int32` |
| `z.int()`, `z.number().int()` | `int64` |
| `z.float32()` | `float32` |
| `z.number()`, `z.float64()` | `float64` |
| `z.boolean()` | `bool` |
| `z.date()` | `timestamp` |
| `z.json()`, `z.record()` | `json` |
| `z.array(x)` | `list` of x |
| `z.object({…})` | `struct` |

On a [stable stream](#one-stream-for-life), the default, a `list` holds numbers or booleans. A list of strings, timestamps, `json`, lists or structs comes through the generated pipeline with each element still JSON-encoded, and `binary` has no JSON form, so `defineTable` refuses either, naming the field, its type and the `stream: "fixed"` opt-out, inside a struct too. Structs may nest, holding anything else in the table above.

Every field is present on every row. `.nullable()` is the only nullable form: `.optional()` and `.nullish()` are refused, naming the field, because a stream field is `required` or not and has no third state. A `z.date()` is a `timestamp`, never an epoch number, so it compares and orders as a timestamp in Basin SQL.

A `z.discriminatedUnion` is one physical table holding every variant's fields, each nullable outside its own variant. Queries see the base table for cross-variant reads, and one virtual table per variant, named `<variant><Table>`, which adds the discriminator predicate itself and types only that variant's columns. `insert()` validates each row against its own variant.

```ts
const Interaction = z.discriminatedUnion("eventType", [
  z.object({ ...common, eventType: z.literal("pageView"), page: z.string(), pageType: z.string() }),
  z.object({ ...common, eventType: z.literal("click"), element: z.string(), page: z.string() }),
  z.object({ ...common, eventType: z.literal("fileDownload"), file: z.string(), bytes: z.int() }),
]);

export const interactions = defineTable({ name: "interactions", namespace: "analytics", schema: Interaction, timeField: "occurredAt", tenantField: "tenantId" });
// db.selectFrom("interactions"), db.selectFrom("pageViewInteractions"), db.selectFrom("clickInteractions"), db.selectFrom("fileDownloadInteractions")
```

### Derived tables

`derived: true` makes a table only [`materialize()`](#i-a-daily-rollup-from-a-cron-trigger) writes. It has no stream, pipeline or sink. `sync()` creates its table at once through Basin Catalog, partitioned `day(<timeField>)`, since no sink constrains it, and versions and hashes it like any other table. `insert()` refuses it.

```ts
export const pageViewsDaily = defineTable({
  name: "pageViewsDaily",
  namespace: "analytics",
  schema: PageViewsDaily, // tenantId, page, day, views, sessions
  timeField: "day",
  tenantField: "tenantId",
  derived: true,
});
```

A bound on its time field prunes its files by itself, so its reads take no `__ingest_ts` bound, and its `__ingest_ts` is when the run that wrote a row ran. A rerun replaces its window rather than appending, so it never holds a stale or a repeated copy: it takes no `latestWins`, no `dedupe`, and no `maxLateness` or `clockSkew`. `purgeTenant` and `erase` reach it. `expire` refuses it, since it has no ingest days: clear a window by materializing it empty.

## Versions

A sink cannot write to an existing table and a pipeline's SQL cannot change, so the schema's hash names the physical table: `page_views__a3f19c2d`. `sync()`:

- creates what is missing, finding streams, sinks and pipelines by name first, and counts a delete of one already gone as done, so a run cut short is finished by the next;
- mints a new `basin-catalog` sink, pipeline and hashed table when the schema changes, behind the table's one stream, and appends it to the manifest. A `stream: "fixed"` table gets a new stream too;
- retires the superseded version's sink and pipeline once [the cutover](#the-cutover) is proven, keeping its table, which reads still reach. A `stream: "fixed"` table retires its stream too, once the new one is live: pass `retire: false` (`--keep-superseded`) while writers still send to the old stream, and sync again once they have moved, since rows sent to a deleted stream are lost. On a stable stream, `retire: false` keeps the old sink and pipeline running after the cutover;
- drops a superseded version whose table never received a row;
- moves a version to newest when the schema changes back to it, so the manifest lists each table once. A `stream: "fixed"` table's version takes back its write path when it was kept with `retire: false`, and is refused when it was retired with rows, since no sink can write its table again: change the schema to mint a new version. A stable-stream table refuses any schema changed back, since reads split its versions on each cutover;
- applies each table's maintenance to every version it holds, a superseded one included, once that version's table exists. A change to maintenance alone updates settings and mints no version. A table that sets compaction or snapshot expiration is refused before anything is created while the catalog holds no maintenance credential, and one that sets expiration while the catalog's is off, as [the first section](#a-worker-that-defines-syncs-writes-and-queries-a-table) says. `snapshotExpiration: false` turns it off for the table, which then keeps every snapshot, with the catalog's on or off;
- does nothing against an unchanged schema;
- creates a [derived table](#derived-tables) through Basin Catalog, with no stream, sink or pipeline, and creates it again when a run was cut short before the catalog had it.

A `basin-catalog` sink always partitions `day(__ingest_ts)` and accepts no partition spec or sort order: custom partitioning is Private Preview. Never change a sink-created table's partition spec. The pipeline fails, and Basin SQL then refuses every query on the table with 40004 `Query spans multiple partition specifications`. The catalog client refuses such a commit, and `sync()` refuses a table that has one.

### Repairing a sink

`sync()` trusts the manifest: once a version records its sink and pipeline, it never asks Cloudflare again, and a sink's token never changes. So a sink created with the wrong token is replaced on request, while its table does not exist yet:

```sh
basin sync --tables ./tables.ts --versions ./basin.versions.json --bucket analytics --prefix shop_prod --repair gameEvents
```

`sync({ repair: ["gameEvents"] })` is the same. For the newest version of each named table, `sync()` deletes the pipeline, then the sink, and creates both again with the current sink token, `catalogToken ?? token`, through the path a new version takes. The stream stays, and a stable-stream table keeps its shared stream. The manifest entry keeps its name, schema hash, stream and `createdAt`, and records the new sink and pipeline ids. On a stable stream it sends a marker row, as a new version does, so the new sink creates the table. The result lists `delete-pipeline`, `delete-sink`, the creates and `repair-version`. Pass `--repair` once per table.

It refuses, with a `refused` `BasinError`, and before it deletes anything for any table:

- a version whose table exists, unless a repair cut short built its write path, as below. A sink cannot write to an existing table, so a schema change mints a new version instead;
- a name that matches no table in `tables`, a derived table, which has no sink or pipeline, and a table with no version yet;
- a table whose schema changed since its newest version. Sync without `repair`, which mints a new one;
- any table in `tables`, repaired or not, that moved namespace.

Then it runs [the sink token check](#a-worker-that-defines-syncs-writes-and-queries-a-table) before it deletes anything, so a dead token is never replaced with another one. It runs even when `sync()` is given its own `pipelines` client; only `verifySinkToken: false` skips it. Each table's pipeline and sink are deleted in its turn among `tables`, just before they are created again, so a table is without them only between the two. A refusal on a table ahead of it deletes nothing for it. A refusal on a table after it leaves its new sink and pipeline running, while no manifest is returned, and the manifest you hold still records the deleted ids. The same call meets the same refusal again, so fix the refusing table, or leave it out of `tables`, then repair again. While the version's table does not exist, a sink or pipeline it finds under the version's name is deleted and made again. Once the new sink has committed and created the table, which the marker row on a stable stream or the first live row on a fixed one brings about, nothing is deleted or made: when neither recorded id is live and a sink and a pipeline stand under the version's names, the repair records their ids and lists only `repair-version`. A sync without `repair` trusts the manifest and never finds them.

### Watching a sink

A sink that stops committing raises no error anywhere: its table just stops growing. `basin health` reports when each table's sink last committed, and flags a table that has gone quiet for longer than it declares it may:

```sh
CLOUDFLARE_ACCOUNT_ID=… BASIN_CATALOG_TOKEN=… \
  basin health --tables ./tables.ts --versions ./basin.versions.json --bucket analytics
```

```
Table        Last sink commit          Age     Stale after  State
pageViews    2026-12-02T11:58:41.000Z  1m 19s  2h           fresh
gameEvents   2026-12-02T08:12:09.000Z  3h 47m  2h           stale
conversions  -                         -       -            no sink commit yet
Stale: gameEvents.
```

It exits 1 when a table with a `staleAfter` is stale, and 0 otherwise, so a cron or CI job can alert on it. When nothing is stale, the last line reads `Nothing stale.` `--json` prints one line, `{ ok, stale, tables }`, and exits the same way. A failure to read exits 1, with `ok: false` under `--json`. A missing flag or environment variable exits 2, and a missing manifest is refused: run `basin sync` first.

- **The signal is the table.** Each Iceberg snapshot carries its `timestamp-ms` and an `operation`. It reads them from the table's load through Basin Catalog, with `BASIN_CATALOG_TOKEN`, or else `CLOUDFLARE_API_TOKEN`: Workers R2 Data Catalog Read is enough, so the sink token is too. The manifest is read, never written.
- **The table read is the one the sink writes:** the newest version's, on a stable stream or a fixed one. A derived table has no sink and is left out.
- **Only the sink's appends count.** Compaction commits `replace` snapshots, so the newest snapshot of any kind would show a stopped sink as alive after each compaction. [A backfill](#k-backfilling-history) marks each of its commits with the summary property `basin.backfill: "true"`, and the report skips those too, along with every `overwrite` and `delete`.
- **`staleAfter` is a duration on the table:** a whole number above 0 and `d`, `h`, `m` or `s`, such as `"2h"`. `defineTable` refuses anything else, and refuses it on a derived table. A table without one reports its age and is never stale, so a table that gets few rows is not flagged.
- **A table with nothing to measure says so.** `no table yet` means the sink has made no table, and `no sink commit yet` means the table exists with no snapshot at all. Neither is stale.
- **Snapshot expiration can remove every sink commit.** Basin keeps the current snapshot, so once a compaction `replace`, a delete or a backfill lands after the sink's last append, snapshot expiration (`maintenance.snapshotExpiration`) can drop every append and keep only that. The sink's last append was then no later than the oldest snapshot left, and the report shows `before` that time with its age as a lower bound, such as `1d+`. Past `staleAfter` the table is stale. Within it, or without one, it reads `no sink commit left`. On Basin, this is the usual way a table loses every sink append.

A sink commits only when rows arrive, so a quiet hour with no traffic looks the same as a stopped sink. Set `staleAfter` above the longest gap your traffic leaves, and above the sink's roll interval: at the 60-second roll `sync()` sets by default, rows took 95 to 130 seconds to become queryable when measured, which is Cloudflare's timing and not a promise.

`basin.health()` returns the same report per table: `name`, `namespace`, `tableName`, `state` (`fresh`, `stale`, `no-table` or `no-append`), `lastAppendAt`, `lastAppendBefore` (set when no sink append is left: the oldest snapshot's time), `ageMs` (a lower bound when only `lastAppendBefore` is known), `staleAfterMs` and `stale`. Give `createBasin` a snapshot reader, and its `now` measures each age:

```ts
import { createBasin } from "@pithy-sh/basin/src/basin";
import { createSnapshotReader } from "@pithy-sh/basin/src/health/catalog";

const basin = createBasin({
  tables: [pageViews, gameEvents],
  versions,
  sql: { accountId, bucket: "analytics", token: sqlToken },
  snapshots: createSnapshotReader({ accountId, bucket: "analytics", token: catalogToken }),
});
const stale = (await basin.health()).filter((table) => table.stale);
```

`tableHealth()` in `src/health/health` is the same report without a Basin. Locally, pass `snapshots: emulator.snapshots`.

## Reads

`createBasin()` gives a Kysely surface over `kysely-basin`. A table with one version is read in place, unless a stable stream writes it: that version is read through a branch of its own, so its marker rows are left out and `select *` never sees the marker column. A table with more is a `UNION ALL` of one branch per version, each projected to the current shape: a column a version lacks is `NULL` cast to its type, or a bare `NULL` for a `list` or a `struct`, and a column whose type changed is cast to its current one. Every predicate that reads only that table is emitted inside each branch, never as an outer `WHERE` around the union, so every branch prunes, and it reads each version's columns the same way: a filter on a column an older version lacks compares `NULL` there. A table on the side of a join that can come back `NULL`, or one a right or full join keeps whole, takes only its discriminator and its ingest bound inside. Its other `WHERE` terms stay outside, where they still drop the rows they should. A version `sync()` just minted has no table until its sink's first commit, and reads leave it out until then. A table none of whose versions has a table yet reads as an empty one, with every current column at its type: a read returns no rows, a count returns 0, a join behaves as against a table with no rows and an `EXISTS` on it is false, and `NOT EXISTS` true, wherever it stands: in a `WHERE`, a selected column, a `HAVING`, or a bare `selectNoFrom((eb) => eb.exists(…).as("found"))`. Basin is asked for each version, answers that it is not there, and is not asked again for a minute; queries already in flight when it answers are run again without it. A query that reads nothing else is answered with no request, its `requestId` empty, since Basin refuses a query that names no table. `onQuery` still reports it, once, with `bytesScanned: 0` and `answeredLocally: true`, so a count of queries through it counts this one too; a query Basin runs carries no `answeredLocally`. The guards refuse on it what they refuse on a table with rows. A filter, a grouping or a selected column over no rows is never evaluated, so any expression is answered there. The local answer evaluates values only where a row exists: the one row an aggregate with no `GROUP BY` returns, its `HAVING`, a select with no `FROM`, a `LIMIT` or `OFFSET`, and a row a common table expression makes. There it evaluates `AND`, `OR`, `NOT`, comparisons of two numbers or two strings, `=` and `<>` between two booleans, arithmetic, a negation, `IS` and `IS NOT` against `NULL`, `TRUE` or `FALSE`, `EXISTS` and `NOT EXISTS`, and `IN` and `NOT IN` over a subquery with no rows, `NULL` propagating as Basin's does: such an `IN` is false and its `NOT IN` true whatever value stands on the left, `NULL` included, and the left is still evaluated, so it refuses there what it refuses anywhere else. There it refuses, as a `query` error naming the shape, what it cannot evaluate, such as `CASE`, `LIKE` or `BETWEEN`, raw SQL other than one aggregate call such as `count(*)` or a literal, a function other than an aggregate, `coalesce`, `ifnull`, `nvl`, `nullif`, `abs`, `ceil`, `floor` and `round`, a window function, an ordering of two booleans, a `NOT` of a number, an `IN` over a list or a subquery with rows, and a division with a remainder or by zero. It also refuses a join that keeps a row of its other side, such as a left join from a common table expression, and a filter, a grouping, an aggregate or a computed column over such a row. A query that also reads a table with rows goes to Basin, which answers all of these. A manifest that lists one table twice still reads it once. A latest-wins or deduped read pushes less, as [Latest wins and dedupe keys](#latest-wins-and-dedupe-keys) says.

Rows come back in the shape the Zod object holds: a `timestamp` is a `Date`, inside a list or a struct too, a struct's keys are camelCase, and a `json` value Basin returns as a string is parsed, its keys as written.

Values are inlined as escaped literals: Basin SQL refuses bind parameters. Every query runs through `kysely-basin`'s syntax guard, and a table with a `tenantField` refuses any query that does not filter it with `=` and bound its time field on both sides. A declared system job may read several tenants in one query, still bounded in time: [example J](#j-a-cross-tenant-system-job).

### Pruning by ingest day

A sink partitions only on `__ingest_ts`, so a bound on a table's own time field prunes nothing by itself. Each table declares `maxLateness` (default one hour) and `clockSkew` (default five minutes). A query bounded on the time field from `from` to `to` also reads `__ingest_ts >= from - clockSkew` and `__ingest_ts < to + maxLateness`, in every version branch. A one-day query then scans that day's files, and the next day's only when `to + maxLateness` crosses midnight.

`insert()` sends a row whose time trails now by more than `maxLateness`, and returns it in `late`. One that leads now by more than `clockSkew` is returned in `early`. Both are stored, and reached only by a query on `ingestTs` or one with no time bound. History goes in through [`backfill()`](#k-backfilling-history) instead, which writes each row into its own day.

### Latest wins and dedupe keys

Iceberg has no primary key, and a pipeline only appends. Two declarations make a table read as if it had one.

- **`latestWins`** names a key, one field or a tuple, and an `orderBy` field. Every read of the table keeps the newest row per key: the highest `orderBy`, then the latest `__ingest_ts`. A row that changes, such as a session re-closed by a late event, is written again in full, and an aggregate counts each key once.
- **`dedupe`** names a deterministic event id, or a tuple, on an append table. `<table>Deduped`, and `<variant><Table>Deduped` for each variant, read the same rows with one kept per key, the latest ingested. The table itself still reads every copy. Compaction keeps duplicates, so the read is where they go.

A table takes one or the other. Key and `orderBy` fields are non-nullable scalars. On a table with a `tenantField`, the tenant is part of every key, leading it when the key does not name it, so a key is one per tenant: another tenant's row never wins yours and then drops out at your tenant filter.

Both compile to `QUALIFY row_number() OVER (PARTITION BY <key> ORDER BY … DESC) = 1`, emitted once, over the `UNION ALL` of every version. A key can have an older copy in one version and a newer one in the next, and a `QUALIFY` inside each branch would keep both.

So a branch takes only what cannot drop a key's newest copy. `fixedPerKey` names a non-nullable `z.date()` field every copy of a key holds the same value in, such as a session's start. A bound on it that reads no other column goes into each branch widened by `maxLateness` on both sides, with the `__ingest_ts` bound the widened bound implies. Every other filter, the variant's discriminator included, stays outside the `QUALIFY`, so it filters the newest rows. A filter that matches only a key's older copy returns nothing for that key. A table that declares no `fixedPerKey` pushes no bound into any branch, and its reads scan every version.

Latest-wins and dedupe reads are window reads, and Basin SQL limits where a window may sit. It refuses one inside a subquery in a condition: `IN`, `NOT IN`, `EXISTS`, or a scalar subquery in `WHERE`, `HAVING` or `JOIN … ON`, a `WITH` nested in one included. It accepts one at the top level, in a `FROM` or `JOIN` derived table, in the select list, and in a top-level CTE, which any of those subqueries may read. So a latest-wins or deduped read inside such a subquery moves to a generated top-level CTE, `__basin_w<n>`, placed before your own CTEs, and is read in its place under its own alias. A windowed read that reads a table of the query around it cannot move, and is refused with a `BasinError`. The `__basin_w` prefix is reserved for those CTEs: a top-level CTE or an unqualified table named with it is refused with a `BasinError`. A CTE named `__basin_w<n>` in a subquery's own `WITH` is taken for a generated one and moved to the top level with it. A window you write yourself inside one is not moved: the guard refuses it, and the fix is a top-level CTE with `with()`. The guard also refuses `IN (subquery)` inside a `CASE` in the select list, which Basin fails to plan.

`NOT IN (subquery)` runs only against a column some table declares non-nullable. Against a nullable one Basin refuses it, a subquery that reads a CTE included, and so does the guard: write `NOT EXISTS`.

## One stream for life

A stream table gets one schema-less stream, `<prefix>_<namespace>_<table>_stream`, created once. Each version gets its own pipeline and `basin-catalog` sink behind it. A schema change adds a pipeline and sink and retires only the old pair once the cutover is done. The stream, and every Worker's binding to it, never changes. `stream: "fixed"` on `defineTable` keeps a stream per version instead.

### A new table

A sink creates its table with its first commit, and no sink writes a table something else created, so a table cannot be made ahead of its rows. When `sync()` mints a stable-stream version, the first one included, it sends one marker row through the stream, carrying the reserved hidden field `__basin_marker`, and records `send-marker` in its actions. The sink commits it, and that commit creates the version's table, so a quiet table exists without a live row and a [backfill](#k-backfilling-history) into it needs none. `sync()` does not wait for that commit: how long a sink takes to commit is Cloudflare's, set by its rolling policy, and is not a Pithy promise. A marker that ingest refuses fails the sync with the ingest status. A [repair](#repairing-a-sink) sends one too. A sync that mints or repairs nothing sends no marker, so a version minted before `sync()` sent markers, or one whose write path a rerun finishes, gets none: its table appears with its first live row. Reads leave the marker row out, as they do a cutover's.

A `stream: "fixed"` table sends no marker, since its typed stream has no reserved field. Its table appears with its first live row, so a backfill into one needs that row first.

### The wire format

A schema-less stream has one column, `value json required`. Every row is sent as `{ "value": row }`: `insert()` wraps each one, over a binding and over HTTP. A bare row is accepted, `200 committed`, and then dropped without a word, so send through `insert()`, or wrap rows yourself.

```jsonc
// POST https://<streamId>.ingest.cloudflare.com
[{ "value": { "tenant_id": "acme", "page": "/pricing", "occurred_at": "2026-12-02T10:00:00.000Z" } }]
```

`insert()`'s Zod check is the real gate. Each version's pipeline SQL is generated from its fields and is the backstop: a string is read with `value->>'f'`, every other scalar with `TRY_CAST(value->>'f' AS <type>)`, a `json` with `value->'f'`, a list with `TRY_CAST(extract_json(…) AS <type>[])` and a struct with `named_struct`. Every column of the table is nullable. A value that does not fit its type becomes `NULL` instead of failing the pipeline, which a plain `CAST` would do for every row after it. Each required field is guarded `IS NOT NULL`, so a row missing one is dropped. In a union, a variant's required field is guarded only for its own variant, and the discriminator always:

```sql
WHERE value->>'__basin_marker' IS NOT NULL
   OR (value->>'event_type' IS NOT NULL AND (value->>'event_type' <> 'click' OR value->>'element' IS NOT NULL) AND …)
```

A `json` value that is `null` or missing is stored as the text `null`, which reads back as `null`.

### The cutover

Once the new pipeline and sink exist, `sync()` records T, the new pipeline's creation time, and sends one marker row through the stream, carrying the reserved hidden field `__basin_marker`. Both pipelines get every row, so the marker lands in both tables. The old pipeline and sink are retired only once it has. A quiet table completes the cutover on the marker alone, and a pipeline that fails without a word cannot slip through. A marker that has not landed in ten minutes, `cutoverTimeoutMs`, fails the sync, naming the pipeline and its status, and keeps both pipelines running: fix the pipeline and sync again.

The manifest records the stream id and each version's cutover T. A read takes the old version for `__ingest_ts < T` and the new one for `__ingest_ts >= T`, so the overlap, when both tables hold the same rows, reads each row once. A version whose table Basin reports missing splits nothing: the version before it reads past its T, so a row a version holds is never hidden by a split it cannot see, and a table with no version left reads as empty. The ingest-day pruning bound stays inside every version branch. Every read leaves marker rows out.

A [backfill](#k-backfilling-history) is the one exception to the split. It writes its rows into the newest version alone, each at its own time, which is usually before that version's T. Each stable version's table carries a second hidden column, `__basin_backfill`, which the pipeline always writes `NULL` and a backfill writes `true`, and each side of the split also passes a row that carries it: the newest version reads `(__ingest_ts >= T OR __basin_backfill = TRUE)`. A backfilled row is in one version only, so it is still read once. Neither hidden column is ever projected, so `select *` returns neither.

### The shape rules, and the deploy order

Writers on the old shape keep sending through the overlap and while the new writer deploy rolls out, and the new pipeline drops a row missing a required field. So on a stable stream, `sync()` refuses a version that adds a required field, makes an existing one required, or changes the type of one that stays required, naming the field: add it `.nullable()`. Removing a field, or relaxing one, is allowed. In a union, the same rules hold within each variant that already existed, so `sync()` refuses making a field required in one, naming the field and the variant. Relaxing a field in a variant, or adding a variant with required fields of its own, mints a new version, since each variant's guard is part of the pipeline.

1. Change the Zod object and sync, until the cutover is done.
2. Then deploy the writers on the new shape. Their binding has not changed.

### Tables made before

A table whose newest version has a typed stream of its own keeps it until its schema next changes. That change moves it onto a stable stream: the new version's pipeline waits for its marker, and the old version's stream, sink and pipeline retire as a `fixed` table's do. Its binding moves once, to the stable stream, so deploy its writers after that sync, or sync with `retire: false` first. `stream: "fixed"` keeps today's stream per version for good.

### What an account holds

An account holds 20 streams, 20 sinks and 20 pipelines. A stable stream ends stream churn, but sinks and pipelines still scale with tables times environments, and a cutover holds two of each for its table until it is done. Five tables in three environments take 15 streams, 15 sinks and 15 pipelines, and leave room for five cutovers at once. A feature environment with a lakehouse takes one of each per table more. Past that, the limit is yours to ask Cloudflare to raise.

## Examples

### A. Multi-tenant page views, pruned by ingest day

The `pageViews` table above, with the tenant guard on. One tenant, one day, the top pages:

```ts
const top = await basin.db
  .selectFrom("pageViews")
  .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
  .where("tenantId", "=", "acme")
  .where("occurredAt", ">=", from)
  .where("occurredAt", "<", to)
  .groupBy("page")
  .orderBy("views", "desc")
  .limit(10)
  .execute();
```

The compiled SQL carries `__ingest_ts >= from - 5 minutes` and `__ingest_ts < to + 1 hour`. Leave out the tenant filter and the query is refused before it is sent.

### B. A funnel across variants

Sessions that viewed a pricing page and clicked the signup button, through a correlated `EXISTS` on two variants of one table, each side guarded:

```ts
const [funnel] = await basin.db
  .selectFrom("pageViewInteractions as view")
  .select((eb) => eb.fn.count<number>("view.sessionId").distinct().as("sessions"))
  .where("view.tenantId", "=", tenant)
  .where("view.occurredAt", ">=", from)
  .where("view.occurredAt", "<", to)
  .where("view.pageType", "=", "pricing")
  .where((eb) =>
    eb.exists(
      eb
        .selectFrom("clickInteractions as click")
        .select("click.sessionId")
        .whereRef("click.sessionId", "=", "view.sessionId")
        .where("click.tenantId", "=", tenant)
        .where("click.occurredAt", ">=", from)
        .where("click.occurredAt", "<", to)
        .where("click.element", "=", "#signup"),
    ),
  )
  .execute();
```

Keep `GROUP BY` and `HAVING` out of the subquery. Basin cannot plan a correlated `EXISTS` whose subquery has both a `GROUP BY`/`HAVING` and a non-equality correlation; either half alone runs.

### C. Sessions where the latest row wins

A session's aggregate is written when the visit closes, and written again when a late event re-closes it. Its start never changes, so it is the fixed-per-key field, and `maxLateness` covers how long after the start the last copy can land.

```ts
export const sessions = defineTable({
  name: "sessions",
  namespace: "analytics",
  schema: Session, // tenantId, sessionId, startedAt, closedAt, pageViews, exitPage
  timeField: "startedAt",
  tenantField: "tenantId",
  maxLateness: 2 * HOUR,
  latestWins: { key: ["tenantId", "sessionId"], orderBy: "closedAt", fixedPerKey: "startedAt" },
});

const [day] = await basin.db
  .selectFrom("sessions")
  .select([(eb) => eb.fn.countAll<number>().as("visits"), (eb) => eb.fn.sum<number>("pageViews").as("views")])
  .where("tenantId", "=", "acme")
  .where("startedAt", ">=", from)
  .where("startedAt", "<", to)
  .execute();
```

Each visit counts once, at its newest copy.

```sql
select count(*) as "visits", sum("page_views") as "views" from (
  select "sessions"."closed_at", … from (
    select … from "analytics"."sessions__5e55…" as "sessions" where "sessions"."started_at" >= from - 2 hours and "sessions"."started_at" <= to + 2 hours and "sessions"."__ingest_ts" >= … and "sessions"."__ingest_ts" < …
    union all
    select … from "analytics"."sessions__7a01…" as "sessions" where …
  ) as "sessions"
  qualify row_number() over (partition by "sessions"."tenant_id", "sessions"."session_id" order by "sessions"."closed_at" desc, "sessions"."__ingest_ts" desc) = 1
) as "sessions"
where "tenant_id" = 'acme' and "started_at" >= … and "started_at" < …
```

### D. Tenant purge, retention expiry and erasure

Basin SQL runs no `DELETE`, and a pipeline only appends. A delete is a commit to the table through Basin Catalog instead, and `createDeletes()` makes three kinds:

```ts
import { createCatalogDeleter } from "@pithy-sh/basin/src/delete/catalog";
import { createDeletes } from "@pithy-sh/basin/src/delete/deletes";
import { DAY } from "@pithy-sh/basin/src/table/define";

const deletes = createDeletes({
  tables: [pageViews],
  versions: parseManifest(versions),
  deleter: createCatalogDeleter({ accountId, bucket: "analytics", token }),
});

await deletes.purgeTenant("pageViews", "acme");
await deletes.expire("pageViews", { before: new Date(Date.now() - 90 * DAY) });
await deletes.expire("pageViews", { before: new Date(Date.now() - 30 * DAY), tenant: "trial-site" });
const { deletedRows, versions: perVersion } = await deletes.erase("pageViews", { where: { sessionId: "s1" }, tenant: "acme" });
```

- `purgeTenant` removes every row of one tenant. The table needs a `tenantField`.
- `expire` removes every ingest day wholly before `before`'s UTC day: whole data files, nothing read. With `tenant`, only that tenant's rows in those days. Days are `__ingest_ts` days, the partitions a sink writes, not days of the table's own time field.
- `erase` removes the rows whose fields equal `where`, such as the id that names one person, within `tenant` when it is given. A field a later version dropped still reaches the versions that hold it. Name the tenant once, as `tenant`: naming it in `where` too is refused.

A value no version's column type can hold, such as a number for a column that is a string in every version, is refused before anything is sent, since it could never match. Each delete reaches every version of the table, retired ones too. A version that lacks a column the delete matches on is passed over, since every row there reads it as `NULL`. So is one where that column's type cannot hold the value, after a type change minted a new version, and one whose table a sink has not made yet. The report says what went from each version.

The token needs Workers R2 Data Catalog Write and Workers R2 Storage Write: the catalog vends S3 credentials carrying the token's own R2 permissions, and the delete reads and writes the table's files with them.

#### How a delete runs

Copy-on-write. A data file whose every row matches is dropped whole. A file holding some matching rows is read and written again without them. The commit is a `delete` snapshot, or an `overwrite` when a file was rewritten, with each removed file recorded as deleted, so snapshot expiration finds it. No merge-on-read delete file is written: Basin has not been seen to read one.

The commit asserts the snapshot it was built on. When a sink's own commit lands first, Basin refuses it with 409, the files that attempt wrote are removed, and the delete is built again on the new snapshot, which also catches rows the sink just added. A rate limit is a refusal too: its files are removed and the delete is built again, after at least the `Retry-After` Basin sent. A 5xx is retried, but that commit may have landed, so its files are kept and each load after it looks for its snapshot. When the snapshot is there, the delete is done and nothing is sent again. Up to five attempts (`attempts`) are made, as for a [backfill](#k-backfilling-history)'s commit. When the last is refused with 409 it throws a `conflict` `BasinError`. When the last fails with a 429 or a 5xx the error keeps its kind, `rate_limited` or `edge`, and a 5xx leaves its files in place. That error sets `mayHaveLanded` when a 5xx commit is still unaccounted for and no load of the table after it could say whether it landed: read the table before you delete again.

`erase` and `purgeTenant` read every data file of every version, so they cost a full scan. `expire` without a tenant reads none.

#### What Basin can and cannot delete

- **Queries stop seeing a row at once.** Basin SQL reads the current snapshot, and the commit replaces it.
- **The bytes stay until snapshot expiration removes them.** For `max_snapshot_age` after the delete, plus the wait for Basin's maintenance, a deleted row is still in R2, in a file an older snapshot references. Basin schedules each table's maintenance hourly, the `interval` its maintenance config reports, and a new table is first eligible an hour after it is made. A run can start well after that: measured, one came about 15 minutes after a snapshot became eligible, and another had not come 20 minutes after. `POST /r2-catalog/{bucket}/namespaces/{namespace}/tables/{table}/maintenance-configs/snapshot_expiration/queue` asks for a run sooner; measured, one queued so ran about 34 minutes later, ahead of the table's schedule. These are Cloudflare's timings, measured, not a service level. Turn snapshot expiration on for the catalog first, which `sync()` does not do: store the token maintenance runs with (`storeCredential()` on the catalog client) and enable it with `setCatalogMaintenance()`. Then turn it on for the table, with `maintenance: { snapshotExpiration: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } }` on its definition, which `sync()` applies. An age is a whole number and `d`, `h`, `m` or `s`, as Basin's maintenance API takes it, and `defineTable` refuses any other unit. Without it, nothing deleted is ever physically gone, and `snapshotExpiration: false` says so on purpose: the table keeps every snapshot. `@pithy-sh/lakehouse`'s `pithy lakehouse sync` does all of this for you, at seven days and one kept. A `minSnapshotsToKeep` above 1 keeps that many old snapshots whatever their age, and their files with them.
- **Orphan files are never removed.** A file no snapshot ever referenced, such as one written by an attempt whose commit got no answer, stays in R2. A delete only ever writes rows it keeps, so an orphan it leaves holds no deleted row.
- **Rows still on their way are not deleted.** A row the stream has accepted lands when its sink next rolls a file, a minute or two later on the default rolling policy, and that can be after the delete. Erase again once the writer has stopped sending it.
- **Storage the catalog cannot reach is out of reach.** A copy you exported, cached or materialized elsewhere is yours to delete.

#### In a Worker

icebird, which the delete is built on, reads Parquet through `hyparquet-compressors`, and that compiles WebAssembly the moment it loads. workerd refuses that. Alias `hysnappy` to the stand-in this package ships, and hyparquet decodes Snappy in JavaScript instead:

```jsonc
// wrangler.jsonc
{ "alias": { "hysnappy": "@pithy-sh/basin/src/iceberg/snappyWorker" } }
```

Node needs nothing. A Worker that only queries and inserts never loads icebird.

#### Locally

The local Basin deletes too: pass `deleter: emulator.deleter`. It removes the same rows, at once. It has no files, so there is nothing to expire.

### E. A retried insert, counted once

The client gives each conversion an id and sends it again on a retry. Both copies are stored. The deduped read counts it once, per tenant: the window partitions by `tenantId`, then `eventId`.

```ts
export const conversions = defineTable({
  name: "conversions",
  namespace: "analytics",
  schema: Conversion, // eventId, tenantId, sessionId, goal, revenue, occurredAt
  timeField: "occurredAt",
  tenantField: "tenantId",
  dedupe: { key: "eventId", fixedPerKey: "occurredAt" },
});

await basin.insert("conversions", [signup]);
await basin.insert("conversions", [signup]); // the retry

const [{ signups }] = await basin.db
  .selectFrom("conversionsDeduped")
  .select((eb) => eb.fn.countAll<number>().as("signups"))
  .where("tenantId", "=", "acme")
  .where("occurredAt", ">=", from)
  .where("occurredAt", "<", to)
  .where("goal", "=", "signup")
  .execute(); // 1
```

### F. Schema evolution

Add a nullable `mode` to a table and sync. The second version gets its own sink, pipeline and table behind the same stream, and the first keeps its table:

```ts
const GameEvent = z.object({
  playerId: z.string().describe("The player."),
  score: z.int().nullable().describe("The score, when the event has one."),
  mode: z.string().nullable().describe("The game mode. Added in the second version."),
  occurredAt: z.date().describe("When it happened."),
});

await basin.db
  .selectFrom("gameEvents")
  .select(["playerId", "score", "mode"])
  .where("playerId", "=", "p1")
  .where("occurredAt", ">=", from)
  .where("occurredAt", "<", to)
  .execute();
```

```sql
select "player_id", "score", "mode" from (
  select cast(null as string) as "mode", … from "analytics"."game_events__a3f1…" as "game_events"
    where "game_events"."__ingest_ts" >= … and "game_events"."__ingest_ts" < … and "player_id" = 'p1' and "occurred_at" >= … and "occurred_at" < …
  union all
  select "game_events"."mode", … from "analytics"."game_events__9c2d…" as "game_events"
    where "game_events"."__ingest_ts" >= … and "game_events"."__ingest_ts" < … and "player_id" = 'p1' and "occurred_at" >= … and "occurred_at" < …
) as "game_events"
```

Rows from the first version read `mode` as `null`. Nothing is backfilled, and nothing is lost. On a stable stream each branch also carries its side of the cutover, `__ingest_ts < T` in the first and `__ingest_ts >= T` in the second, and `__basin_marker is NULL`. Each side of the cutover also passes `__basin_backfill = TRUE`, the rows a [backfill](#k-backfilling-history) wrote.

### G. Aggregate, then hydrate

Basin cannot join a table that lives elsewhere. Aggregate in Basin, then read the details from the store that holds them:

```ts
const top = await basin.db
  .selectFrom("pageViews")
  .select(["page", (eb) => eb.fn.count<number>("sessionId").distinct().as("sessions")])
  .where("tenantId", "=", "acme")
  .where("occurredAt", ">=", from)
  .where("occurredAt", "<", to)
  .groupBy("page")
  .orderBy("sessions", "desc")
  .limit(10)
  .execute();

const titles = await loadTitles(top.map((row) => row.page)); // D1, KV, your CMS
const report = top.map((row) => ({ ...row, title: titles.get(row.page) ?? row.page }));
```

### H. The emulator under vitest workers

Insert, then query, from inside workerd, against a local Basin the run starts. The whole setup is below, under [A local Basin](#a-local-basin). The test:

```ts
// src/pageViews.workers.test.ts
import { describe, expect, inject, it } from "vitest";
import { createBasin } from "@pithy-sh/basin/src/basin";
import { pageViews } from "./tables";

describe("page views", () => {
  it("counts views per page", async () => {
    const { sql, versions } = inject("basin");
    const basin = createBasin({ tables: [pageViews], versions, sql, ingest: { token: sql.token } });
    const now = new Date();
    const row = { tenantId: "acme", sessionId: "s1", pageType: "docs", referrerHost: null, utmSource: null, occurredAt: now };

    await basin.insert("pageViews", [{ ...row, page: "/pricing" }, { ...row, page: "/pricing" }, { ...row, page: "/docs" }]);

    const rows = await basin.db
      .selectFrom("pageViews")
      .select(["page", (eb) => eb.fn.countAll<number>().as("views")])
      .where("tenantId", "=", "acme")
      .where("occurredAt", ">=", new Date(now.getTime() - 60_000))
      .where("occurredAt", "<", new Date(now.getTime() + 60_000))
      .groupBy("page")
      .orderBy("views", "desc")
      .execute();
    expect(rows).toEqual([{ page: "/pricing", views: 2 }, { page: "/docs", views: 1 }]);
  });
});
```

### I. A daily rollup, from a Cron Trigger

A dashboard over raw events scans them on every view, and Basin bills on bytes scanned. Roll them up once per tenant, page and day, and read the rollup instead. Basin SQL runs no `INSERT` and a pipeline only appends, so `materialize()` runs the query for one window, writes its rows as Parquet and commits one `overwrite` snapshot through Basin Catalog that replaces what that window held. A rerun leaves one result.

Define the rollup beside the tables. The window is a parameter: a Zod object every run is validated against. Basin SQL takes no bind parameters, so each value goes in through Kysely, which writes it as an escaped literal, and the tenant guard sees the bound tenant and time range.

```ts
// tables.ts
import { dateTrunc } from "kysely-basin/src/portability";
import { defineMaterialization } from "@pithy-sh/basin/src/materialize/materialize";

export const dailyPageRollup = defineMaterialization({
  name: "dailyPageRollup",
  tables: [pageViews],
  params: z
    .object({
      tenantId: z.string().min(1).describe("The site to roll up."),
      from: z.date().describe("The first day, at midnight UTC."),
      to: z.date().describe("The day after the last, at midnight UTC."),
    })
    .describe("One tenant's window of days."),
  window: ({ tenantId, from, to }) => ({ from, to, tenant: tenantId }),
  query: (db, { tenantId, from, to }) =>
    db
      .selectFrom("pageViews")
      .select((eb) => [
        "tenantId",
        "page",
        dateTrunc("day", eb.ref("occurredAt")).as("day"),
        eb.fn.countAll<number>().as("views"),
        eb.fn.count<number>("sessionId").distinct().as("sessions"),
      ])
      .where("tenantId", "=", tenantId)
      .where("occurredAt", ">=", from)
      .where("occurredAt", "<", to)
      .groupBy((eb) => ["tenantId", "page", dateTrunc("day", eb.ref("occurredAt"))]),
});
```

Then run it on a schedule. This Worker needs no Pithy package beyond `@pithy-sh/basin`. Each hour it rolls up yesterday and today so far for every tenant, so a run that fails is redone by the next, and a late row is counted once it lands.

```jsonc
// wrangler.jsonc
{
  "triggers": { "crons": ["15 * * * *"] },
  "alias": { "hysnappy": "@pithy-sh/basin/src/iceberg/snappyWorker" }
}
```

```ts
// rollup.ts
import { createBasin } from "@pithy-sh/basin/src/basin";
import { BasinError } from "@pithy-sh/basin/src/error";
import { createCatalogWriter } from "@pithy-sh/basin/src/materialize/catalog";
import { DAY } from "@pithy-sh/basin/src/table/define";
import { parseManifest } from "@pithy-sh/basin/src/versions/manifest";
import versions from "./basin.versions.json";
import { dailyPageRollup, pageViews, pageViewsDaily } from "./tables";

interface Env {
  CLOUDFLARE_ACCOUNT_ID: string;
  BASIN_SQL_TOKEN: string;
  BASIN_WRITE_TOKEN: string;
}

export default {
  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const basin = createBasin({
      tables: [pageViews, pageViewsDaily],
      versions: parseManifest(versions),
      sql: { accountId: env.CLOUDFLARE_ACCOUNT_ID, bucket: "analytics", token: env.BASIN_SQL_TOKEN },
      writer: createCatalogWriter({ accountId: env.CLOUDFLARE_ACCOUNT_ID, bucket: "analytics", token: env.BASIN_WRITE_TOKEN }),
    });
    const today = new Date(Math.floor(controller.scheduledTime / DAY) * DAY);
    const from = new Date(today.getTime() - DAY);
    const to = new Date(today.getTime() + DAY);
    for (const tenantId of await tenants(env)) {
      try {
        const { rowsWritten, bytesScanned, durationMs } = await basin.materialize(dailyPageRollup, {
          into: pageViewsDaily,
          params: { tenantId, from, to },
        });
        console.log({ tenantId, rowsWritten, bytesScanned, durationMs });
      } catch (error) {
        if (error instanceof BasinError && error.retryable) console.warn(error.message); // the next run redoes it
        else throw error;
      }
    }
  },
};

async function tenants(env: Env): Promise<string[]> {
  return ["acme"]; // D1, KV, your own list
}
```

Any scheduler works the same way: a Workflow, a queue consumer, or a job outside Cloudflare. Scheduling is yours.

- **A rerun is harmless.** The commit replaces the target's rows in `[from, to)` for that tenant, every page and day of it, in one snapshot. Run one window twice and reads see one row per tenant, page and day. A window the query now finds empty is cleared. After the target's schema changes, a run also empties the window in its older versions, since reads union every version. That takes a commit per version after the newest one's, so it is not one snapshot: a failure partway leaves the window counted twice, never empty, and the failure says so. Run the window again to settle it.
- **The window names its tenant.** A target with a `tenantField` refuses a window without `tenant`, since that run would replace every tenant's rows in `[from, to)` and write back only the ones its query returned. A run that reads every tenant returns `allTenants: true` from `window()` instead, and a query that reads a guarded table across tenants names a declared system job with `systemJob` on the materialization, as [example J](#j-a-cross-tenant-system-job) says.
- **Rows are validated first.** Each row is held to the target's Zod object and to the window before anything is written. One that fails, or one outside `[from, to)` or the tenant, which a rerun could never replace, fails the run with nothing written.
- **It never writes through a pipeline.** A sink cannot target an existing table and ingest only appends, a minute or two later. The Parquet goes to R2 with the credentials the catalog vends, and the commit asserts the snapshot it was built on, staging again on a fresh one when another run lands first.
- **The result** is `{ rowsWritten, rowsReplaced, bytesScanned, durationMs }`. `bytesScanned` is what the query cost.
- **A failure says whether to retry.** `BasinError.retryable` is true, and the message says `retryable`, for Basin's `80001` or a 5xx after the SQL client's own retries, for a rate limit, for no answer, and for a commit refused or failed on every attempt. A query Basin or the guard refused, a row the target refuses and bad parameters are `final`: running the window again fails the same way.

The write token needs Workers R2 Data Catalog Write and Workers R2 Storage Write; the query token, Workers R2 SQL Read and Workers R2 Storage Read. In a Worker, the hysnappy alias above is what lets icebird load, as for a [delete](#in-a-worker). A Worker that only queries and inserts never loads icebird: `createBasin` does not import it, and only `createCatalogWriter` does.

Locally, pass `writer: emulator.writer` instead: [the local Basin](#a-local-basin) creates derived tables at `sync()` and replaces a window in one transaction.

### J. A cross-tenant system job

A job that runs every five minutes closes the sessions that went quiet, for every tenant. The tenant guard holds every query to one tenant, so the job would send one query per tenant per run, and a sink partitions only by ingest day, so each of those scans the whole window. The bill grows with tenants times runs times the window. Declare the job once on the Basin and name it on its query, and one query per run scans the window once.

```ts
// sessionClosure.ts
import { createBasin } from "@pithy-sh/basin/src/basin";
import { HOUR, MINUTE } from "@pithy-sh/basin/src/table/define";
import { parseManifest } from "@pithy-sh/basin/src/versions/manifest";
import versions from "./basin.versions.json";
import { pageViews, sessions } from "./tables";

interface Env {
  CLOUDFLARE_ACCOUNT_ID: string;
  BASIN_SQL_TOKEN: string;
  SESSIONS_STREAM: { send(records: readonly Record<string, unknown>[]): Promise<void> };
}

export default {
  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    const basin = createBasin({
      tables: [pageViews, sessions],
      versions: parseManifest(versions),
      sql: { accountId: env.CLOUDFLARE_ACCOUNT_ID, bucket: "analytics", token: env.BASIN_SQL_TOKEN },
      ingest: { bindings: { sessions: env.SESSIONS_STREAM } },
      systemJobs: { "session-closure": { tenants: "all" } },
      onQuery: ({ systemJob, bytesScanned }) => console.log({ systemJob, bytesScanned }),
    });
    const now = controller.scheduledTime;
    const quiet = await basin.db
      .selectFrom("pageViews")
      .select((eb) => [
        "tenantId",
        "sessionId",
        eb.fn.min<Date>("occurredAt").as("startedAt"),
        eb.fn.max<Date>("occurredAt").as("closedAt"),
        eb.fn.countAll<number>().as("pageViews"),
      ])
      .where("occurredAt", ">=", new Date(now - 2 * HOUR))
      .where("occurredAt", "<", new Date(now))
      .groupBy(["tenantId", "sessionId"])
      .having((eb) => eb.fn.max("occurredAt"), "<", new Date(now - 30 * MINUTE))
      .$systemJob("session-closure")
      .execute();
    await basin.insert("sessions", quiet.map((session) => ({ ...session, exitPage: null })));
  },
};
```

`sessions` is [example C](#c-sessions-where-the-latest-row-wins)'s latest-wins table, so a session a later run closes again, after a late view, replaces its earlier row in reads.

The same query without `.$systemJob("session-closure")` is refused before it is sent, and the refusal names the opt-in. So is the opt-in query with no time bound: a system job relaxes the tenant filter and nothing else.

```ts
await basin.db.selectFrom("pageViews").select("sessionId").where("occurredAt", ">=", from).where("occurredAt", "<", to).execute();
// BasinSqlError: Refused a query on page_views: a reference to it is missing a tenant_id = ? filter. … names a system job declared on createBasin({ systemJobs }) with .$systemJob(name).

await basin.db.selectFrom("pageViews").select("sessionId").$systemJob("session-closure").execute();
// BasinSqlError: Refused a query on page_views under system job session-closure: a reference to it is missing a lower bound on occurred_at and an upper bound on occurred_at. …
```

- **Declared once, named per query.** `systemJobs` maps each kebab-case name to its mode. A query unlocks with `.$systemJob(name)`, and a name the Basin does not declare is refused. A Basin with no `systemJobs` never reads across tenants. Grep either end to find every cross-tenant read.
- **The mode is part of the declaration.** `{ tenants: "all" }` takes no tenant filter. `{ tenants: "listed", maxTenants }` takes `tenantField IN (…)`, a JS array or `inList()`, with 1 to `maxTenants` values (default 1000), or `tenantField = ?`. A `listed` job refuses an empty list, a list over its cap, a subquery, and a query with no tenant filter.
- **A job can name its tables.** `{ tenants: "all", tables: ["pageViews"] }` relaxes `pageViews` alone: a query under it that reads any other tenant-guarded table still filters that table with `tenantField = ?`. A job naming a table the Basin does not hold is refused when `createBasin` runs. A job that names none covers every guarded table.
- **Time bounds stay.** Every reference to a guarded table is still bounded on its time field from below and above, so the derived `__ingest_ts` bound is still emitted in every version branch, and raw SQL that names a guarded table is still refused.
- **One query, and all of it.** Name the job on the outermost query: it covers that query's CTEs, subqueries and union branches. Kysely checks a subquery built on `basin.db` as it is embedded, so name the job on that subquery too, or build it on the expression builder (`(eb) => eb.selectFrom(…)`). A job named on a subquery alone is refused, as is a query naming two jobs.
- **Reported.** `onQuery` carries `systemJob` for every query a job runs.
- **Latest wins per tenant.** A latest-wins or deduped key leads with the tenant, so a cross-tenant read keeps the newest row per tenant and key.
- **Rollups too.** A materialization names a job with `systemJob`, and a run whose window is `allTenants` then reads its guarded source across tenants under it. A run for one tenant does not. Without a job, an `allTenants` rollup over a guarded table is refused.

### K. Backfilling history

Moving months of events in from D1, Postgres or a warehouse export through `insert()` puts every row in today's ingest day, and a read of a past window prunes that day away. `backfill()` writes each row into its own day instead. It commits Parquet straight through Basin Catalog, never through a pipeline, with each row's `__ingest_ts` set to its own time field, so a read bounded on that field finds it.

```ts
// backfill.ts, run once from a script or a job
import { createBasin } from "@pithy-sh/basin/src/basin";
import { createCatalogWriter } from "@pithy-sh/basin/src/materialize/catalog";
import { parseManifest } from "@pithy-sh/basin/src/versions/manifest";
import versions from "./basin.versions.json";
import { conversions } from "./tables";

const basin = createBasin({
  tables: [conversions],
  versions: parseManifest(versions),
  sql: { accountId, bucket: "analytics", token: sqlToken },
  writer: createCatalogWriter({ accountId, bucket: "analytics", token: writeToken }),
});

const history = await exportedConversions(); // three past days, from the store you are leaving
const { days } = await basin.backfill("conversions", history);
// [{ day: "2026-11-01", rows: 1, … }, { day: "2026-11-02", rows: 2, … }, { day: "2026-11-03", rows: 1, … }]

await basin.backfill("conversions", history); // a rerun leaves one copy of each

const day = await basin.db
  .selectFrom("conversions")
  .select("eventId")
  .where("tenantId", "=", "acme")
  .where("occurredAt", ">=", new Date("2026-11-02T00:00:00Z"))
  .where("occurredAt", "<", new Date("2026-11-03T00:00:00Z"))
  .execute(); // exactly November 2's rows
```

`conversions` is [example E](#e-a-retried-insert-counted-once)'s table, deduped on `eventId`.

- **Every row is validated first.** Each is held to the table's Zod object before anything is written, and one that fails refuses the backfill with nothing committed. So is a row newer than `now - maxLateness`: it belongs on the live path, through `insert()`.
- **One commit per day, by default.** Rows are grouped by the UTC day of their time field, oldest first, and each day is one copy-on-write commit into the newest version that asserts the snapshot it was built on. A live sink committing to the same table makes the commit refuse with 409, and the day is staged again on the new snapshot, as a [delete](#how-a-delete-runs) is, so no row is lost or doubled.
- **A rate limit is retried.** A table commit competes with the sink's commits and with compaction for the table's commit rate, which is Cloudflare's, so on a live table Basin can answer 429. The commit retries it as it does a 409: up to five attempts (`attempts`), a doubling wait, at least the `Retry-After` Basin sent, and each attempt staged again on the current snapshot. A 5xx while staging or committing is retried the same way. A commit answered with a 5xx may have landed, so the next attempt looks for its snapshot first, and when it is there sends nothing again. After the last attempt the table is loaded once more to look for it. So a retry doubles no row, on an append either, as long as some load after that 5xx answers. After the last attempt the failure keeps its kind, `rate_limited` or `edge`, and names the attempts. A commit with no answer at all, or a success whose body could not be read, may have landed too: it is not sent again, and the table is loaded to look for it. When it is there the day counts as committed; when it is not, the failure is thrown as it is. Any other failure is thrown at once. A network failure while staging, before the commit is sent, is one of those. Only that day's files are read, and a backfill day is a partition the sink also writes into when it holds live rows, as it does during a cutover with dual writes.
- **Several days in one commit.** `{ daysPerCommit: 7 }` puts up to 7 consecutive days with rows in one commit, oldest first, and a day with no rows ends the group. Each commit is a Basin Catalog round trip, which is Cloudflare's and has measured several seconds, so a long history spends most of its time committing, and groups of 7 take as few as a seventh of the commits. The keyed replace, the latest-wins check and the older-version clear then cover the group's range, its first day to the end of its last, and the result still reports each day on its own, with its group's commit count as its `attempts`. The trade-off: each commit reads every file of its days and writes all their rows, and a 409 stages and sends the whole group again, so on a table a live sink is writing a larger group retries more work. Anything but a positive whole number is refused before anything is read or written. The default is 1. A `writer` of your own must answer each day's counts, `days`, for a commit of several days. One that answers only totals is refused once that commit and its older-version clears have landed, since the result could not say what each day took; a rerun with the default of 1 takes it.
- **A rerun leaves one copy, in every version.** On a table with a `latestWins` or `dedupe` key, a day's commit replaces that day's rows carrying a written key, so plain reads see one copy as well as keyed ones. That holds across a schema change too, as **It replaces the day in older versions** below says. Two rows of one batch with the same key keep one, as a read would, even when they fall on two days: the highest `orderBy`, or the last given. A table with neither key is refused unless you pass `append: true`, which accepts every row again on a rerun.
- **A newer copy wins.** On a `latestWins` table, a backfilled row replaces the copies of its key already in its day only when a read would keep it over each of them: a higher `orderBy`, or an equal one and a later `__ingest_ts`. Otherwise those copies stay, the row is not written, and it counts in `rowsSuperseded` and that day's `supersededRows`. A live row is never replaced by an older one.
- **It writes the newest version.** Rows are shaped by the table's current Zod object and go to its newest version, so the read union serves them like any other. On a stable-stream table that version reads only rows ingested from its [cutover](#the-cutover) on, so each backfilled row carries `__basin_backfill = true` and is read whatever its day, and the cutover's marker row is never replaced. A manifest whose newest version predates the Zod object is refused: sync first. A newest version whose table the sink has not made yet is refused at once, before any row is read or written, since a sink cannot write a table something else created. On a stable stream that table appears after its sink commits [the marker row `sync()` sends when it mints the version](#a-new-table): wait for that commit, then backfill. A stable-stream version minted before `sync()` sent markers has none, and a rerun of `sync()` sends none, so it needs a first live row, as a `stream: "fixed"` table does: insert one, wait for it to land, then backfill. A dry run checks the table only when it reads an older version, which it does through the writer anyway. A dry run of a table with one version sends no request, so it does not check, and the real run can still refuse.
- **It replaces the day in older versions.** Reads union every version, and a day backfilled before a schema change is held by the version that was newest then. So after each commit into the newest version, a commit to each older version removes its days' rows carrying a written key, copy-on-write and staged again on a moving snapshot like the first, adding no row there. A plain read of the day then returns one copy of each key, the newest values, and an aggregate over it counts each row once. On a `latestWins` table a key an older version holds a copy of that a read keeps over the given row is not written, its copies stay, and the row counts in `rowsSuperseded`. A version lacking a key column holds no copy of a key, a version whose table the sink never made holds none, and a day no older version holds takes no commit there. Each day reports `olderRows` and, in `olderVersions`, each older version that lost rows; `olderRowsReplaced` is the total. The newest version's commit lands first, so a failure partway leaves that day counted twice, never lost, and names the older version: rerun to settle it. Each version reads only the days being committed, so no other day is touched. A row from earlier today is that day too: an older version's copy of its key that its sink landed before the cutover goes like any backfilled one, and every live row of another key stays.
- **A dry run writes nothing.** `{ dryRun: true }` reports the rows per day, the version they would go to, and in `olderRows` and `olderVersions` the rows each older version would lose, reading those days and committing nothing. A table at one version, or an append, needs no writer for it; one with an older version does.
- **A failure says what landed.** Commits land one at a time, so a failure partway names the days of the commit that failed and the days already committed, and a failed older-version commit or read names that version. A dry run that fails says nothing landed. On a keyed table rerun the whole batch; on an append, rerun only the days that did not land. `BasinError.retryable` is true, and the message says `retryable`, for an edge failure, a rate limit, no answer, and a table that moved under every attempt. `BasinError.mayHaveLanded` is set when a commit Basin answered with a 5xx, or did not answer at all, may have landed and no load of the table after it could say whether it did. Then the message says the day may have landed in place of `No day was committed`: on an append, read the day before you rerun it. It is false on every other failure.
- **It marks its commits.** Each commit, into the newest version or clearing an older one, carries the snapshot summary property `basin.backfill: "true"`, so [`basin health`](#watching-a-sink) never counts it as the sink's.
- **JSON in.** `rowFromJson(table, value)` from `src/backfill/backfill` turns the ISO timestamps of a row read from JSON, such as a line of an NDJSON export, into the `Date`s the Zod object takes.

The write token needs Workers R2 Data Catalog Write and Workers R2 Storage Write, as for a [rollup](#i-a-daily-rollup-from-a-cron-trigger); the runtime's query token keeps Workers R2 Storage Read. `createBasin` never imports icebird; only `createCatalogWriter` does, and in a Worker it needs the hysnappy alias a [delete](#in-a-worker) needs.

Locally, pass `writer: emulator.writer`: [the local Basin](#a-local-basin) stores each row's `__ingest_ts` as its own time, so a local read of a past window sees backfilled rows as Basin's does, and clears each day's written keys from older versions as Basin does. Like Basin, it refuses a version whose table no row has reached yet. Start it with `backfillMakesTables: true` and that backfill makes the table instead, which a local store seeded with history before any live row needs.

## A local Basin

`@pithy-sh/basin` ships a local Basin on DuckDB, so Basin code is tested without the real service: no account, no bill, no two-minute wait for a row to land. It speaks Basin SQL's REST contract, and an ingest route stands in for a stream's HTTP endpoint. The client is the same one production runs, pointed at it.

DuckDB is a native module and workerd loads none, so the emulator runs in Node, beside the Worker, never inside it. No module a Worker imports reaches DuckDB. It needs Node 22.12 or later and two more packages, both optional peers, so a Worker that never runs it never downloads the engine:

```sh
npm install -D @duckdb/node-api@1.5.6-r.2 kysely-duckdb @cloudflare/vitest-plugin
```

### Under vitest workers

Start it in a `globalSetup`, which runs in Node, and hand the Worker tests its address. No Pithy package beyond `@pithy-sh/basin` is needed.

```ts
// test/basinSetup.ts
import type { TestProject } from "vitest/node";
import { type EmulatorSqlOptions, startBasinEmulator } from "@pithy-sh/basin/src/emulator/emulator";
import type { VersionManifest } from "@pithy-sh/basin/src/versions/manifest";
import { pageViews } from "../src/tables";

declare module "vitest" {
  export interface ProvidedContext {
    basin: { sql: EmulatorSqlOptions; versions: VersionManifest };
  }
}

export default async function setup(project: TestProject) {
  const emulator = await startBasinEmulator({ ephemeral: true });
  const versions = await emulator.sync([pageViews]);
  project.provide("basin", { sql: emulator.sql, versions });
  return () => emulator.close();
}
```

```ts
// vitest.config.ts
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [cloudflareTest({ miniflare: { compatibilityDate: "2026-06-01", compatibilityFlags: ["nodejs_compat"] } })],
  test: { globalSetup: ["./test/basinSetup.ts"] },
});
```

The test is [example H](#h-the-emulator-under-vitest-workers). `sql` is `{ accountId, bucket, token, endpoint }`, which `createBasin({ sql })` takes as it is, and `token` is also the ingest token. `insert()` posts to the newest version's endpoint in `versions`, which is the emulator.

### Where it keeps its state

| Given | Files go in |
|---|---|
| nothing | `<projectRoot>/.wrangler/state/v3/basin/`, beside wrangler's `v3/d1` |
| `persistTo` | `<persistTo>/v3/basin/`: pass the directory you pass wrangler's `--persist-to` |
| `path` | that directory, over both |
| `ephemeral: true` | a fresh temporary directory, removed by `close()` |

`projectRoot` defaults to the working directory, and a relative `persistTo` or `path` is read from it. A project's local Basin then sits with its local D1, ignored, cleared and kept by the same rules. Each bucket is one DuckDB file, `<bucket>.duckdb`, with its version manifest beside it in `<bucket>.versions.json`, so versions and rows survive a restart. Nothing is written anywhere else.

### What it does

- `sync(tables)` versions tables as `sync()` does on Basin: the schema hash names the table, a change mints a version and the old one keeps its table, an old version that never received a row is dropped, and a `stream: "fixed"` table's schema changed back moves its version to newest. Reads union every version. It restores a `stream: "fixed"` version that was retired with rows, where `sync()` on Basin refuses one, since no sink can write its table again.
- `sync(tables)` creates each table's namespace. A version's table appears with its first rows, as a sink creates it, with the hidden `__ingest_ts` column. It sends no [marker row](#a-new-table) on a new version, so a stable-stream table appears with its first rows here too. Until then a query on it answers Basin's 404 `iceberg table not found`, and the client leaves that version out, or reads a table with no version left as empty, as it does on Basin.
- Rows are queryable the moment they are committed. On Basin, at the 60-second roll `sync()` sets by default, that took 95 to 130 seconds when measured, which is Cloudflare's timing and not a promise.
- A row a `stream: "fixed"` table's stream schema refuses is accepted and dropped, as Basin drops it. `insert()` validates first, so this reaches only raw ingest.
- Tables carry the same `namespace.table_name` as on Basin.
- The SQL route runs `kysely-basin`'s syntax guard on every query and runs one read-only statement, refusing the rest with Basin's status, code and `invalid SQL:` or `invalid query:` prefix. `TABLESAMPLE`, which Basin accepts and ignores, is refused here as the guard refuses it. `NOT IN (subquery)` runs against a column some synced table requires, as `createBasin` declares those columns non-nullable.
- It reads its own tables and nothing else: a file path in `FROM`, quoted either way, is refused, as Basin reads tables only.
- Every request must carry the emulator's bearer token, and it listens on `127.0.0.1` only.
- `stream(table)` is a stand-in for a Worker's stream binding, for tests that run in Node: pass it as `ingest: { bindings: { pageViews: emulator.stream("pageViews") } }`. On a stable stream a local binding follows the cutover, as a Worker's binding to the one stream does: a binding taken before a schema-change sync writes the new version after it, its new fields kept. A `stream: "fixed"` binding stays on the version it was taken for, so take a new one after the sync, as a Worker moves its binding to the new stream. A binding whose stream a sync retires, as moving a stable table to `stream: "fixed"` does, stays on the last version that stream fed.
- A stable-stream table keeps one stream id for life here too. Its ingest route and binding take `{ "value": row }` and read it as the generated pipeline does: a bare row dropped, a bad value `NULL`, a row missing a required field dropped, a variant's required fields guarded for that variant, and a marker row kept, which reads leave out. The shape rules hold, and a schema changed back is refused, as on Basin. The cutover is instant, the old version stopping as the new one starts, so no row lands in both and no cutover time is recorded.
- `deleter` makes each deletion example D makes on Basin: pass it as `createDeletes({ deleter: emulator.deleter })`. Rows go at once.
- `sync(tables)` creates a derived table at once, with no stream, as Basin Catalog does, and `writer` replaces a window of it in one transaction: pass it as `createBasin({ writer: emulator.writer })` and `materialize()` runs as example I runs on Basin.
- `backfill()` through the same `writer` stores each row's `__ingest_ts` as its own time and replaces a keyed day in one transaction, keeping a latest-wins copy a read prefers, then clears that day's written keys from each older version in one more, as example K runs on Basin. Like Basin, it refuses a version whose table no row has created yet.
- `snapshots` logs each table's commits as Basin's snapshots list them: every landing of rows, through the ingest route or a `stream()` binding, is an `append` at its ingest time, and each commit `writer` or `deleter` makes is logged beside it, a backfill's marked `basin.backfill: "true"`. Pass it as `createBasin({ snapshots: emulator.snapshots })`, and [`health()`](#watching-a-sink) reports locally as it does on Basin. It never compacts, so there is no `replace`.
- `kysely<DB>()` is the local leg: a Kysely instance over the same DuckDB, compiled by `kysely-duckdb`, with `kysely-basin`'s guards installed, so it refuses what the Basin dialect refuses. Pass it `systemJobs` as `createBasin` takes them, and a query naming one with `.$systemJob(name)` is relaxed by the same rule. `kysely-basin`'s `inList`, `dateTrunc` and `bool` return the same rows on both legs. A query DuckDB refuses is thrown as a `BasinError` of the kind the SQL route's answer would be.

It is not Iceberg. There are no data files and no partitions, and its snapshots are a log of commits with nothing behind them, so a delete removes rows at once and leaves nothing to expire. `bytes_scanned` is always 0, and DuckDB's own planner answers what Basin's would. A query DuckDB runs and Basin refuses for a reason the guard does not know is caught only against the real service.

## The clients

Each is plain `fetch`, injectable for tests, with every response parsed by Zod. Every failure is a `BasinError`, except a request you abort through its `signal`, which rethrows the abort.

- `createSqlClient()` (`src/sql/client`): Basin SQL. It sends `{ warehouse, query }` and nothing else. Every result carries `bytesScanned` and `durationMs`, which `createBasin({ onQuery })` reports per query, a query answered with no request among them. Error `80001`, a 5xx and a request with no answer are retried with doubling backoff. `concurrency` (default 8) holds a dashboard's parallel queries to a set number. `cache`, when given, is consulted with the compiled SQL, values inlined, so a window wholly in the past can be served from it. Basin has no response cap and no cursor, so every query is bounded by the byte guard, `maxResponseBytes` (default 16 MB): add a `LIMIT` to stay under it.
- `createCatalogClient()` (`src/catalog/client`): Basin Catalog's settings and maintenance, and its Iceberg REST namespaces and tables. The REST base is `https://catalog.cloudflarestorage.com/{accountId}/{bucket}/v1`, and the client reads the REST prefix from `GET {base}/config?warehouse={accountId}_{bucket}`. Build no REST URL from the catalog's `id`: the prefix is whatever `/config` names. A table loaded to write and a commit keep a 64-bit snapshot id exact.
- `createPipelinesClient()` (`src/pipelines/client`): streams, typed or schema-less, `basin-catalog` sinks and pipelines. `stablePipelineSql()` (`src/pipelines/stableSql`) generates a stable-stream version's pipeline SQL.
- `createCutoverProbe()` (`src/sync/cutover`): what `sync()` sends each marker row through, over HTTP ingest, and what a cutover looks for its marker with, over Basin SQL. Pass your own as `cutover`.
- `createCatalogWriter()` (`src/materialize/catalog`): the writer `materialize()` and `backfill()` commit through.
- `createSnapshotReader()` (`src/health/catalog`): each table's snapshots, from its load, for [`health()`](#watching-a-sink).

The Iceberg write path is `src/iceberg/`, on icebird, pinned to an exact version since its writes are marked experimental. `commitWithRetry()` (`src/iceberg/commit`) loads a table, has a `stage` function write its Parquet and manifests against the current snapshot, and commits through Basin Catalog asserting that snapshot, staging again on the fresh one when the table moved. `createR2Storage()` (`src/iceberg/storage`) reads and writes the table's files with the vended credentials. `stageRowDelete()` (`src/iceberg/rowDelete`) is the stage a delete runs, `stageOverwrite()` (`src/iceberg/overwrite`) the one `materialize()` runs and `stageBackfill()` (`src/iceberg/backfill`) the one each commit of a backfill runs, with `stageDayClear()` beside it clearing those days from an older version, all copy-on-write over one snapshot builder (`src/iceberg/stage`).

A query result is `{ request_id, schema, rows, metrics }` and nothing more. A column is described by an object, or by the bare string `"Utf8"` `EXPLAIN` returns. Both parse.

### Errors

`BasinError.kind` is classified on Basin's message prefix and the HTTP status, never on the code alone: Basin's documented code meanings are wrong for parser errors (40004) and guard refusals (40003).

| Kind | When |
|---|---|
| `guard` | The message starts `invalid SQL:`, Basin's feature guard. |
| `query` | The message starts `invalid query:`, the parser or planner, or a query that reads only tables with no rows yet in a shape the answer given without Basin cannot evaluate, as [Reads](#reads) says. |
| `not_found` | HTTP 404: a table, namespace or resource that is not there. |
| `auth` | HTTP 401 or 403. |
| `rate_limited` | HTTP 429: a request over a rate Basin sets, such as a table's commit rate. A table commit retries it, waiting at least the `Retry-After` Basin sent, which `BasinError.retryAfterMs` carries. The SQL client does not retry it: it throws it, with `retryAfterMs` when Basin sent `Retry-After`, for the caller to wait out. `BasinError.retryable` is true for it. |
| `edge` | Error `80001` or a 5xx. The SQL client and a table commit retry it, a table commit waiting at least any `Retry-After` Basin sent, and `BasinError.retryable` is true for it, and for a failed `materialize()` run or `backfill()` day that a rate limit, no answer or a moving table stopped. |
| `rejected` | Any other 4xx. |
| `invalid_response` | A body that failed validation. |
| `too_large` | A result past the byte guard. |
| `invalid_row` | A row its Zod object refuses, before anything is sent, or one too large for an ingest request. |
| `invalid_table` | A table this package cannot map. |
| `refused` | Something this package will not do. |
| `conflict` | A table commit refused on every attempt, because the table kept moving. |
| `network` | No answer. The SQL client retries it too. |

A query `kysely-basin` refuses before sending throws its `BasinSqlError`.

## Tests against a real account

`bun run test:integration` runs the live suite when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set, and skips it otherwise. The token needs Workers R2 Storage Write, Workers R2 Data Catalog Write, Workers R2 SQL Read, and Pipelines Write and Send. The suite makes a bucket, syncs, inserts, reads across two versions, reads a key with a copy in each version through a latest-wins and a deduped read, reads a synced table with no rows yet as empty, retires the old write path, runs a row delete and a partition drop on the sink-fed table and checks the pipeline still writes after them, then deletes everything it made.

`src/stable.integration.test.ts` needs the same token plus Workers Scripts Edit, since it deploys a throwaway Worker. It syncs a union table holding every field type a stable stream carries, inserts rows and reads them back typed, sends a bad value, a row missing a required field, a click without its variant's field and a bare row, and checks the pipeline keeps writing. It deploys a Worker with a stream binding to a stable table's stream and writes through it with `insert()`: the wrapped row lands and a bare row is dropped. Then it cuts a second table over to a new version while a writer keeps sending, checks the stream id held, and reads every row exactly once, with no marker row. It deletes the Worker with everything else it made.

`src/materialize/materialize.integration.test.ts` needs only Workers R2 Storage Write, Workers R2 Data Catalog Write and Workers R2 SQL Read. It syncs two derived tables, writes three days of rows into one through Basin Catalog, materializes their daily rollup into the other, runs one window twice and reads one row per grain, checks Basin SQL reads the catalog-created table and that a one-day query reads one day's file of three, then deletes the bucket.

`src/backfill/backfill.integration.test.ts` needs the same token as the live suite. It syncs a table, lets its sink make the table, backfills three past days while the pipeline keeps writing, reads one past day bounded on its time field and gets exactly its rows, reruns the backfill and reads one copy, checks rows sent after it still land and the pipeline has not failed, then syncs a schema change, lets the new version's sink make its table, cuts over and backfills the same day again with new values: a dry run reports the rows the first version would lose, and a plain read of the day returns one copy per key, the newest values. Then it deletes everything it made, aborting any incomplete multipart upload a sink left.

The pruning check needs one more variable: `BASIN_LIVE_PYTHON`, the path to a Python with `pyiceberg` and `pyarrow`. It writes a table holding three ingest days, each file spanning all three days of `occurred_at`, and checks that a one-day query reads one file where the same window without the ingest bound reads three. Without it, that check is skipped.

## License

MIT.
