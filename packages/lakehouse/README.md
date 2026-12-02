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

`insert` validates every row against the table's Zod object first. One refused row refuses the batch with `lakehouse/invalid_row`, 400, and nothing is sent: a row the stream schema refuses is accepted at ingest and dropped later, silently, so this is the only place it can be caught. Valid rows go to the table's newest version through the Worker's stream binding, `LAKEHOUSE_ANALYTICS_PAGE_VIEWS`, which `pithy lakehouse sync` wrote into `wrangler.jsonc`. With no binding, they are posted over HTTP with the runtime token. A table whose Zod object changed after the last sync refuses every write with `lakehouse/not_synced`, and nothing is sent: its newest stream still takes the old schema, and Basin would drop the rows without refusing them. Sync, then deploy.

Accepted is not queryable. A row is visible to queries about two minutes after `insert` returns. `late` and `early` name the rows whose time sits far from now: they are stored, and reached only by a query on `ingestTs` or one with no time bound.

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

`query()` is Kysely's `selectFrom` on that table, typed from its Zod object. `c.var.lakehouse.analytics.db` is the whole Kysely instance, for a join or a funnel across tables, and `c.var.lakehouse.analytics.execute(query)` returns the rows with the bytes the query scanned. Every query runs through Basin SQL with the application's one runtime token, read through `@pithy-sh/secrets` on the first query of a request and never before.

A query Basin would refuse is refused before it is sent, and a table with a `tenantField` refuses any query that does not filter it with `=` and bound its time field on both sides. Every failure is a `PithyError`, and no `BasinError` or `BasinSqlError` leaves the capability:

| Code | Status | When |
|---|---|---|
| `lakehouse/invalid_row` | 400 | A row its Zod object refuses. Nothing was sent |
| `lakehouse/query_refused` | 500 | A query the guard or Basin refuses, or one whose result passed the byte guard |
| `lakehouse/not_synced` | 503 | An environment or table `pithy lakehouse sync` has not reached, or a write to a table whose Zod object changed after the last sync. Nothing was sent |
| `lakehouse/invalid_config` | 500 | A lockfile that does not parse, two lakehouses with one name, or two tables whose stream bindings share one name |
| `core/upstream_failed` | 502 | Basin failed, or refused the token: rotate `runtime` once lakehouse is composed |

## The versioning model

A Basin stream's schema cannot change, and a sink cannot write to a table it did not create. So the Zod object's hash names the physical table: `page_views__3f1c2a9d`. Change the object and sync, and the table gets a new version: a new stream, sink, pipeline and Iceberg table. The superseded version's write path is retired; its table stays.

Reads union every version, each projected to the current shape. A column an older version lacks reads as `NULL` there, and a predicate is applied inside every version's branch, so each one prunes. Nothing is backfilled, nothing is lost, and there is no downtime. The lockfile records every version per environment, so the Worker knows the union with no lookup: commit it, and redeploy after each sync that changes it.

A Worker writes to the stream its binding names until it is redeployed. After a schema change, `pithy lakehouse sync --keep-superseded`, deploy, then `pithy lakehouse sync` again, and no row is sent to a stream already deleted. [`docs/commands/lakehouse.md`](../../docs/commands/lakehouse.md) has the rest of the command.

## Tokens

Lakehouse adds Basin SQL Read, R2 Read and Pipelines Send to the application's one `runtime` token, and nothing else: a table's S3 credentials inherit the R2 level of the token that loads it, so the query token never holds R2 Write. `ci-system` gains Basin Catalog Write, Pipelines Write, Pipelines Send and R2 Write for sync. Each sink writes with a token of its own, which Cloudflare holds and no Worker sees. [`docs/TOKENS.md`](../../docs/TOKENS.md) says why.

`pithy cloudflare connect` asks for the four Basin scopes in a project that composes lakehouse, and only there.

## Seeding

`pithy seed` writes lakehouse rows through the same Zod objects. See [`docs/SEED.md`](../../docs/SEED.md).

## License

MIT.
