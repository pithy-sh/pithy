# @pithy-sh/basin

Typed Cloudflare Basin tables from one Zod object. It provisions the stream, the sink and the pipeline, validates every insert, and gives you a typed Kysely surface that reads across every schema version.

It runs in any Worker or Node app and needs no other Pithy package. It depends on `kysely-basin`, the Kysely dialect for Basin SQL, and on `kysely` and `zod` as peers.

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

Sync it from your deploy, with a token holding Basin Pipelines Edit and Basin Catalog Edit, on a bucket with Basin Catalog enabled:

```sh
CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… \
  basin sync --tables ./tables.ts --versions ./basin.versions.json --bucket analytics --prefix shop_prod
```

Set `BASIN_CATALOG_TOKEN` as well when the sinks should write the catalog with a token other than `CLOUDFLARE_API_TOKEN`.

`basin sync` is a small bin over `sync()`. It writes `basin.versions.json`, the version manifest. Commit it, or store it wherever suits: the runtime reads it, so it knows every table it reads with no lookup. Point the Worker's stream binding at the newest version's `streamId` in that file:

```jsonc
// wrangler.jsonc
{ "pipelines": [{ "binding": "PAGE_VIEWS", "stream": "<streamId from basin.versions.json>" }] }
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

Outside a Worker, pass `ingest: { token }` with a Basin Pipelines Send token instead, and `insert()` posts to the stream's HTTP endpoint.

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

## Versions

A stream's schema cannot change and a sink cannot write to an existing table, so the schema's hash names the physical table: `page_views__a3f19c2d`. `sync()`:

- creates what is missing, finding streams, sinks and pipelines by name first, and counts a delete of one already gone as done, so a run cut short is finished by the next;
- mints a new stream, `basin-catalog` sink, pipeline and hashed table when the schema changes, and appends it to the manifest;
- retires the superseded version's stream, sink and pipeline once the new one is live, keeping its table, which reads still reach. An account holds 20 of each. Pass `retire: false` (`--keep-superseded`) while writers still send to the old stream, and sync again once they have moved: rows sent to a deleted stream are lost;
- drops a superseded version whose table never received a row;
- applies each table's maintenance. A change to maintenance alone updates settings and mints no version. Table snapshot expiration needs it on for the whole catalog first;
- does nothing against an unchanged schema.

A `basin-catalog` sink always partitions `day(__ingest_ts)` and accepts no partition spec or sort order: custom partitioning is Private Preview. Never change a sink-created table's partition spec. The pipeline fails, and Basin SQL then refuses every query on the table with 40004 `Query spans multiple partition specifications`. The catalog client refuses such a commit, and `sync()` refuses a table that has one.

## Reads

`createBasin()` gives a Kysely surface over `kysely-basin`. A table with one version is read in place. A table with more is a `UNION ALL` of one branch per version, each projected to the current shape: a column a version lacks is `NULL` cast to its type, or a bare `NULL` for a `list` or a `struct`, and a column whose type changed is cast to its current one. Every predicate that reads only that table is emitted inside each branch, never as an outer `WHERE` around the union, so every branch prunes, and it reads each version's columns the same way: a filter on a column an older version lacks compares `NULL` there. A table on the side of a join that can come back `NULL`, or one a right or full join keeps whole, takes only its discriminator and its ingest bound inside. Its other `WHERE` terms stay outside, where they still drop the rows they should. A version `sync()` just minted has no table until its first rows land, and reads leave it out until then.

Rows come back in the shape the Zod object holds: a `timestamp` is a `Date`, inside a list or a struct too, a struct's keys are camelCase, and a `json` value Basin returns as a string is parsed, its keys as written.

Values are inlined as escaped literals: Basin SQL refuses bind parameters. Every query runs through `kysely-basin`'s syntax guard, and a table with a `tenantField` refuses any query that does not filter it with `=` and bound its time field on both sides.

### Pruning by ingest day

A sink partitions only on `__ingest_ts`, so a bound on a table's own time field prunes nothing by itself. Each table declares `maxLateness` (default one hour) and `clockSkew` (default five minutes). A query bounded on the time field from `from` to `to` also reads `__ingest_ts >= from - clockSkew` and `__ingest_ts < to + maxLateness`, in every version branch. A one-day query then scans that day's files, and the next day's only when `to + maxLateness` crosses midnight.

`insert()` sends a row whose time trails now by more than `maxLateness`, and returns it in `late`. One that leads now by more than `clockSkew` is returned in `early`. Both are stored, and reached only by a query on `ingestTs` or one with no time bound.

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

### F. Schema evolution

Add a nullable `mode` to a table and sync. The second version gets its own stream, sink and table, and the first keeps its table:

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

Rows from the first version read `mode` as `null`. Nothing is backfilled, and nothing is lost.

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

## The clients

Each is plain `fetch`, injectable for tests, with every response parsed by Zod. Every failure is a `BasinError`, except a request you abort through its `signal`, which rethrows the abort.

- `createSqlClient()` (`src/sql/client`): Basin SQL. It sends `{ warehouse, query }` and nothing else. Every result carries `bytesScanned` and `durationMs`, which `createBasin({ onQuery })` reports per query. Error `80001`, a 5xx and a request with no answer are retried with doubling backoff. `concurrency` (default 8) holds a dashboard's parallel queries to a set number. `cache`, when given, is consulted with the compiled SQL, values inlined, so a window wholly in the past can be served from it. Basin has no response cap and no cursor, so every query is bounded by the byte guard, `maxResponseBytes` (default 16 MB): add a `LIMIT` to stay under it.
- `createCatalogClient()` (`src/catalog/client`): Basin Catalog's settings and maintenance, and its Iceberg REST namespaces and tables.
- `createPipelinesClient()` (`src/pipelines/client`): streams, `basin-catalog` sinks and pipelines.

A query result is `{ request_id, schema, rows, metrics }` and nothing more. A column is described by an object, or by the bare string `"Utf8"` `EXPLAIN` returns. Both parse.

### Errors

`BasinError.kind` is classified on Basin's message prefix and the HTTP status, never on the code alone: Basin's documented code meanings are wrong for parser errors (40004) and guard refusals (40003).

| Kind | When |
|---|---|
| `guard` | The message starts `invalid SQL:`, Basin's feature guard. |
| `query` | The message starts `invalid query:`, the parser or planner. |
| `not_found` | HTTP 404: a table, namespace or resource that is not there. |
| `auth` | HTTP 401 or 403. |
| `edge` | Error `80001` or a 5xx. The SQL client retries it, and `BasinError.retryable` is true for it alone. |
| `rejected` | Any other 4xx. |
| `invalid_response` | A body that failed validation. |
| `too_large` | A result past the byte guard. |
| `invalid_row` | A row its Zod object refuses, before anything is sent, or one too large for an ingest request. |
| `invalid_table` | A table this package cannot map. |
| `refused` | Something this package will not do. |
| `network` | No answer. The SQL client retries it too. |

A query `kysely-basin` refuses before sending throws its `BasinSqlError`.

## Tests against a real account

`bun run test:integration` runs the live suite when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set, and skips it otherwise. The token needs R2 Storage Edit, Basin Catalog Edit, Basin SQL Read, and Basin Pipelines Edit and Send. The suite makes a bucket, syncs, inserts, reads across two versions and retires the old write path, then deletes everything it made.

The pruning check needs one more variable: `BASIN_LIVE_PYTHON`, the path to a Python with `pyiceberg` and `pyarrow`. It writes a table holding three ingest days, each file spanning all three days of `occurred_at`, and checks that a one-day query reads one file where the same window without the ingest bound reads three. Without it, that check is skipped.

## License

MIT.
