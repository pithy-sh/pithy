# @pithy-sh/basin

Typed Cloudflare Basin tables from one Zod object. It provisions the stream, the sink and the pipeline, validates every insert, and gives you a typed Kysely surface that reads across every schema version. It also deletes, through Basin Catalog: one tenant, the days past a retention cutoff, or one person's rows.

It runs in any Worker or Node app and needs no other Pithy package. It depends on `kysely-basin`, the Kysely dialect for Basin SQL, on icebird for the Iceberg writes a delete makes, and on `kysely` and `zod` as peers.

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

`createBasin()` gives a Kysely surface over `kysely-basin`. A table with one version is read in place. A table with more is a `UNION ALL` of one branch per version, each projected to the current shape: a column a version lacks is `NULL` cast to its type, or a bare `NULL` for a `list` or a `struct`, and a column whose type changed is cast to its current one. Every predicate that reads only that table is emitted inside each branch, never as an outer `WHERE` around the union, so every branch prunes, and it reads each version's columns the same way: a filter on a column an older version lacks compares `NULL` there. A table on the side of a join that can come back `NULL`, or one a right or full join keeps whole, takes only its discriminator and its ingest bound inside. Its other `WHERE` terms stay outside, where they still drop the rows they should. A version `sync()` just minted has no table until its first rows land, and reads leave it out until then. A latest-wins or deduped read pushes less, as [Latest wins and dedupe keys](#latest-wins-and-dedupe-keys) says.

Rows come back in the shape the Zod object holds: a `timestamp` is a `Date`, inside a list or a struct too, a struct's keys are camelCase, and a `json` value Basin returns as a string is parsed, its keys as written.

Values are inlined as escaped literals: Basin SQL refuses bind parameters. Every query runs through `kysely-basin`'s syntax guard, and a table with a `tenantField` refuses any query that does not filter it with `=` and bound its time field on both sides.

### Pruning by ingest day

A sink partitions only on `__ingest_ts`, so a bound on a table's own time field prunes nothing by itself. Each table declares `maxLateness` (default one hour) and `clockSkew` (default five minutes). A query bounded on the time field from `from` to `to` also reads `__ingest_ts >= from - clockSkew` and `__ingest_ts < to + maxLateness`, in every version branch. A one-day query then scans that day's files, and the next day's only when `to + maxLateness` crosses midnight.

`insert()` sends a row whose time trails now by more than `maxLateness`, and returns it in `late`. One that leads now by more than `clockSkew` is returned in `early`. Both are stored, and reached only by a query on `ingestTs` or one with no time bound.

### Latest wins and dedupe keys

Iceberg has no primary key, and a pipeline only appends. Two declarations make a table read as if it had one.

- **`latestWins`** names a key, one field or a tuple, and an `orderBy` field. Every read of the table keeps the newest row per key: the highest `orderBy`, then the latest `__ingest_ts`. A row that changes, such as a session re-closed by a late event, is written again in full, and an aggregate counts each key once.
- **`dedupe`** names a deterministic event id, or a tuple, on an append table. `<table>Deduped`, and `<variant><Table>Deduped` for each variant, read the same rows with one kept per key, the latest ingested. The table itself still reads every copy. Compaction keeps duplicates, so the read is where they go.

A table takes one or the other. Key and `orderBy` fields are non-nullable scalars. On a table with a `tenantField`, the tenant is part of every key, leading it when the key does not name it, so a key is one per tenant: another tenant's row never wins yours and then drops out at your tenant filter.

Both compile to `QUALIFY row_number() OVER (PARTITION BY <key> ORDER BY … DESC) = 1`, emitted once, over the `UNION ALL` of every version. A key can have an older copy in one version and a newer one in the next, and a `QUALIFY` inside each branch would keep both.

So a branch takes only what cannot drop a key's newest copy. `fixedPerKey` names a non-nullable `z.date()` field every copy of a key holds the same value in, such as a session's start. A bound on it that reads no other column goes into each branch widened by `maxLateness` on both sides, with the `__ingest_ts` bound the widened bound implies. Every other filter, the variant's discriminator included, stays outside the `QUALIFY`, so it filters the newest rows. A filter that matches only a key's older copy returns nothing for that key. A table that declares no `fixedPerKey` pushes no bound into any branch, and its reads scan every version.

Latest-wins and dedupe reads are window reads. Basin SQL may refuse a window function under its query budget with HTTP 400, so bound them on `fixedPerKey`.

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

The token needs Basin Catalog Edit and R2 Storage Edit: the catalog vends S3 credentials carrying the token's own R2 permissions, and the delete reads and writes the table's files with them.

#### How a delete runs

Copy-on-write. A data file whose every row matches is dropped whole. A file holding some matching rows is read and written again without them. The commit is a `delete` snapshot, or an `overwrite` when a file was rewritten, with each removed file recorded as deleted, so snapshot expiration finds it. No merge-on-read delete file is written: Basin has not been seen to read one.

The commit asserts the snapshot it was built on. When a sink's own commit lands first, Basin refuses it with 409, the files that attempt wrote are removed, and the delete is built again on the new snapshot, which also catches rows the sink just added. After five refusals (`attempts`) it throws a `conflict` `BasinError`.

`erase` and `purgeTenant` read every data file of every version, so they cost a full scan. `expire` without a tenant reads none.

#### What Basin can and cannot delete

- **Queries stop seeing a row at once.** Basin SQL reads the current snapshot, and the commit replaces it.
- **The bytes stay until snapshot expiration removes them.** Up to the maintenance cadence plus `max_snapshot_age` after the delete, a deleted row is still in R2, in a file an older snapshot references. Measured, Basin's run came about 15 minutes after a snapshot became eligible, on an hourly cadence. Turn snapshot expiration on for the catalog first, which `sync()` does not do: store the token maintenance runs with (`storeCredential()` on the catalog client) and enable it with `setCatalogMaintenance()`. Then turn it on for the table, with `maintenance: { snapshotExpiration: { maxSnapshotAge: "1d", minSnapshotsToKeep: 1 } }` on its definition, which `sync()` applies. Without it, nothing deleted is ever physically gone. A `minSnapshotsToKeep` above 1 keeps that many old snapshots whatever their age, and their files with them.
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

- `sync(tables)` versions tables as `sync()` does on Basin: the schema hash names the table, a change mints a version and the old one keeps its table, and an old version that never received a row is dropped. Reads union every version.
- `sync(tables)` creates each table's namespace. A version's table appears with its first rows, as a sink creates it, with the hidden `__ingest_ts` column. Until then a query on it answers Basin's 404 `iceberg table not found`, and the client leaves that version out, as it does on Basin.
- Rows are queryable the moment they are committed. On Basin, at the 60-second roll `sync()` sets by default, that took 95 to 130 seconds when measured.
- A row the stream schema refuses is accepted and dropped, as Basin drops it. `insert()` validates first, so this reaches only raw ingest.
- Tables carry the same `namespace.table_name` as on Basin.
- The SQL route runs `kysely-basin`'s syntax guard on every query and runs one read-only statement, refusing the rest with Basin's status, code and `invalid SQL:` or `invalid query:` prefix. `TABLESAMPLE`, which Basin accepts and ignores, is refused here as the guard refuses it. `NOT IN (subquery)` runs against a column some synced table requires, as `createBasin` declares those columns non-nullable.
- It reads its own tables and nothing else: a file path in `FROM`, quoted either way, is refused, as Basin reads tables only.
- Every request must carry the emulator's bearer token, and it listens on `127.0.0.1` only.
- `stream(table)` is a stand-in for a Worker's stream binding, for tests that run in Node: pass it as `ingest: { bindings: { pageViews: emulator.stream("pageViews") } }`.
- `deleter` makes each deletion example D makes on Basin: pass it as `createDeletes({ deleter: emulator.deleter })`. Rows go at once.
- `kysely<DB>()` is the local leg: a Kysely instance over the same DuckDB, compiled by `kysely-duckdb`, with `kysely-basin`'s guards installed, so it refuses what the Basin dialect refuses. `kysely-basin`'s `inList`, `dateTrunc` and `bool` return the same rows on both legs. A query DuckDB refuses is thrown as a `BasinError` of the kind the SQL route's answer would be.

It is not Iceberg. There are no data files, no snapshots and no partitions, so a delete removes rows at once and leaves nothing to expire. `bytes_scanned` is always 0, and DuckDB's own planner answers what Basin's would. A query DuckDB runs and Basin refuses for a reason the guard does not know is caught only against the real service.

## The clients

Each is plain `fetch`, injectable for tests, with every response parsed by Zod. Every failure is a `BasinError`, except a request you abort through its `signal`, which rethrows the abort.

- `createSqlClient()` (`src/sql/client`): Basin SQL. It sends `{ warehouse, query }` and nothing else. Every result carries `bytesScanned` and `durationMs`, which `createBasin({ onQuery })` reports per query. Error `80001`, a 5xx and a request with no answer are retried with doubling backoff. `concurrency` (default 8) holds a dashboard's parallel queries to a set number. `cache`, when given, is consulted with the compiled SQL, values inlined, so a window wholly in the past can be served from it. Basin has no response cap and no cursor, so every query is bounded by the byte guard, `maxResponseBytes` (default 16 MB): add a `LIMIT` to stay under it.
- `createCatalogClient()` (`src/catalog/client`): Basin Catalog's settings and maintenance, and its Iceberg REST namespaces and tables. A table loaded to write and a commit keep a 64-bit snapshot id exact.
- `createPipelinesClient()` (`src/pipelines/client`): streams, `basin-catalog` sinks and pipelines.

The Iceberg write path is `src/iceberg/`, on icebird, pinned to an exact version since its writes are marked experimental. `commitWithRetry()` (`src/iceberg/commit`) loads a table, has a `stage` function write its Parquet and manifests against the current snapshot, and commits through Basin Catalog asserting that snapshot, staging again on the fresh one when the table moved. `createR2Storage()` (`src/iceberg/storage`) reads and writes the table's files with the vended credentials, and `stageRowDelete()` (`src/iceberg/rowDelete`) is the stage a delete runs.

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
| `conflict` | A table commit refused on every attempt, because the table kept moving. |
| `network` | No answer. The SQL client retries it too. |

A query `kysely-basin` refuses before sending throws its `BasinSqlError`.

## Tests against a real account

`bun run test:integration` runs the live suite when `BASIN_LIVE_ACCOUNT_ID` and `BASIN_LIVE_TOKEN` are set, and skips it otherwise. The token needs R2 Storage Edit, Basin Catalog Edit, Basin SQL Read, and Basin Pipelines Edit and Send. The suite makes a bucket, syncs, inserts, reads across two versions, reads a key with a copy in each version through a latest-wins and a deduped read, retires the old write path, runs a row delete and a partition drop on the sink-fed table and checks the pipeline still writes after them, then deletes everything it made.

The pruning check needs one more variable: `BASIN_LIVE_PYTHON`, the path to a Python with `pyiceberg` and `pyarrow`. It writes a table holding three ingest days, each file spanning all three days of `occurred_at`, and checks that a one-day query reads one file where the same window without the ingest bound reads three. Without it, that check is skipped.

## License

MIT.
