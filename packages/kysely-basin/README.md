# kysely-basin

A [Kysely](https://kysely.dev) dialect for Cloudflare Basin SQL. It refuses SQL that Basin does not run, and queries that skip a required tenant or time filter, before the query is sent.

It depends on `kysely` and nothing else. It makes no HTTP call: you hand it a function that runs one SQL string, so it works with whatever client and token you already have.

```sh
npm install kysely kysely-basin
```

## Use it

```ts
import { Kysely } from "kysely";
import { BasinDialect } from "kysely-basin";
import { RequiredPredicatePlugin } from "kysely-basin/src/guard/requiredPredicate";
import { UnsupportedSyntaxPlugin } from "kysely-basin/src/guard/unsupportedSyntax";

interface Database {
  "analytics.page_views": {
    tenant_id: string;
    session_id: string;
    page: string;
    is_bot: boolean;
    occurred_at: Date;
  };
}

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const bucket = "my-bucket";

const db = new Kysely<Database>({
  dialect: new BasinDialect({
    async execute(sql, { signal } = {}) {
      const response = await fetch(
        `https://api.sql.cloudflarestorage.com/api/v1/accounts/${accountId}/basin-sql/query/${bucket}`,
        {
          method: "POST",
          headers: { authorization: `Bearer ${process.env.BASIN_SQL_TOKEN}`, "content-type": "application/json" },
          body: JSON.stringify({ query: sql }),
          signal,
        },
      );
      const body = await response.json();
      if (!response.ok) throw { status: response.status, body };
      return { rows: body.result.rows };
    },
  }),
  plugins: [
    new UnsupportedSyntaxPlugin({ nonNullableColumns: ["tenant_id", "occurred_at"] }),
    new RequiredPredicatePlugin({
      tables: { "analytics.page_views": { tenantColumn: "tenant_id", timeColumn: "occurred_at" } },
    }),
  ],
});

const top = await db
  .selectFrom("analytics.page_views")
  .select(["page", (eb) => eb.fn.count<number>("session_id").distinct().as("sessions")])
  .where("tenant_id", "=", "acme")
  .where("occurred_at", ">=", new Date("2026-11-01T00:00:00Z"))
  .where("occurred_at", "<", new Date("2026-11-08T00:00:00Z"))
  .groupBy("page")
  .orderBy("sessions", "desc")
  .limit(10)
  .execute();
```

The `execute` above is a sketch: Basin does not document its response body, so read `rows` from wherever your client finds them. Whatever `execute` throws becomes a `BasinSqlError`.

Values are written into the SQL as escaped literals, because Basin's API takes one string and no parameters. `compile().sql` is exactly what `execute` receives.

## What it compiles

Basin SQL is read-only. It runs joins, CTEs, subqueries, `GROUPING SETS`, `ROLLUP` and `CUBE`, inline window functions, `QUALIFY`, set operations, `DISTINCT ON`, and `OFFSET` with `LIMIT`. Kysely builds all of them. `GROUPING SETS`, `ROLLUP`, `CUBE` and `QUALIFY` take a raw fragment, since Kysely has no builder for them.

```ts
import { sql } from "kysely";
import { qualify } from "kysely-basin/src/qualify";

// GROUPING SETS
db.selectFrom("analytics.page_views")
  .select(["page", (eb) => eb.fn.countAll().as("views")])
  .groupBy(sql`grouping sets ((${sql.ref("page")}), ())`);

// QUALIFY: the latest page view per session. The compiler places it before ORDER BY and LIMIT.
db.selectFrom("analytics.page_views")
  .select(["session_id", "page"])
  .modifyEnd(qualify(sql`row_number() over (partition by session_id order by occurred_at desc) = 1`));
```

## The syntax guard

`UnsupportedSyntaxPlugin` refuses what Basin SQL does not run:

- DDL and DML: `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `CREATE`, `DROP`, `ALTER`, `TRUNCATE`, `GRANT`, `REVOKE`
- named `WINDOW` clauses, and `OVER name`
- `UNNEST`, `PIVOT` and `UNPIVOT`
- wildcard modifiers on `*`: `EXCLUDE`, `EXCEPT`, `REPLACE`, `RENAME`, `ILIKE`
- nested or parenthesized joins
- `LATERAL`, and `CROSS APPLY` or `OUTER APPLY`
- `PERCENTILE_DISC`
- `NOT IN` against a column not listed in `nonNullableColumns`, `NOT (x IN (…))` included

It reads raw fragments as well as built queries, and it works on any Kysely instance, so a local stand-in for Basin refuses the same queries. The refusal's `construct` names what it refused.

## The required-predicate guard

`RequiredPredicatePlugin` refuses any query that reads or changes a guarded table unless every reference to it filters the tenant column with `= ?` and bounds the time column from below and above. It covers every statement kind: `SELECT`, `DELETE` (its table, `USING` and joins), `UPDATE` (its target, `FROM` and joins) and `MERGE` (its `INTO` target and its `USING` source), `RETURNING` or not, so a purge that forgets its tenant filter is refused rather than deleting every tenant's rows. Every reference counts: each union branch, each CTE, each subquery, a correlated `EXISTS` included. It protects tenant isolation and the scan bill.

A reference is filtered by top-level `AND` terms in its own statement's `WHERE`, or its own inner or left `JOIN … ON`. A right or full join returns every row of the table it joins whatever its `ON` says, so that table is filtered in `WHERE`. A `MERGE` has no `WHERE`, so both its tables are filtered in its `ON`; a `WHEN NOT MATCHED BY SOURCE` acts on target rows the `ON` did not match, and a `WHEN NOT MATCHED` reads source rows it did not match, so each such clause filters that table again in its own `AND` condition. An `INSERT … VALUES` reads no table and is not checked; an `INSERT … SELECT` is checked through its `SELECT`. A term under `OR` does not count, and neither does a comparison against another column or against raw SQL holding a name (a word, or a `sql.id`, `sql.table` or `sql.ref`), since that name may be a column. Qualify columns by the table's alias when a statement names more than one table. Raw SQL that names a guarded table is refused, `sql.id` and `sql.ref` included, because its filters cannot be seen. A column reference inside raw SQL, such as `dateTrunc("day", eb.ref("page_views.occurred_at"))` or a `sql.ref` in a `qualify()` condition, does not count as naming its table, because that table is a FROM or JOIN item and is checked there.

The refusal's `table` names the table and `missing` lists what it lacked: `tenant`, `lower time bound`, `upper time bound`.

Kysely runs plugins on a subquery as it is embedded in another query, so a refusal can come while a query is being built, not only when it runs.

Both guards match names as the query spells them when the plugin runs. Install them after any plugin that renames identifiers, such as `CamelCasePlugin`, and configure them with the renamed names.

## Portability helpers

```ts
import { bool, dateTrunc, inList } from "kysely-basin/src/portability";

db.selectFrom("analytics.page_views")
  .select((eb) => [dateTrunc("day", eb.ref("occurred_at")).as("day"), eb.fn.countAll().as("views")])
  .where("page", "in", inList(["/", "/pricing"]))
  .where("is_bot", "=", bool(false))
  .groupBy(sql.ref("day"));
```

- `inList(values)` binds a JS array as a list for `IN (...)`. An empty array is refused: `IN ()` does not parse.
- `dateTrunc(unit, timestamp)` buckets with `date_trunc`, for `second` through `year`.
- `bool(value)` is a real `TRUE` or `FALSE`, never `1` or `0`.

## Errors

Every failure is a `BasinSqlError` (`kysely-basin/src/error`). A refusal carries `construct`, or `table` and `missing`. A failure Basin reported carries Basin's `code` when there is one, and the `sql` that failed:

| Code | Means |
|---|---|
| `40003` | The SQL did not parse. |
| `40004` | Unsupported construct, unknown column or type mismatch. |
| `80001` | Edge failure. Retry. |

Basin runs no transactions, offers no introspection and runs no migrations, so each of those is refused with a `BasinSqlError` too.

## License

MIT.
