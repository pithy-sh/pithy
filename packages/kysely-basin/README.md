# kysely-basin

A [Kysely](https://kysely.dev) dialect for Cloudflare Basin SQL. It refuses SQL that Basin does not run, and queries that skip a required tenant or time filter, before the query is sent.

It depends on `kysely` and nothing else. It makes no HTTP call: you hand it a function that runs one SQL string, so it works with whatever client and token you already have.

```sh
npm install kysely kysely-basin
```

`kysely` is a peer dependency, `^0.29.0`. CI runs the suite at 0.29.0 and at the newest 0.29 release.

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
          body: JSON.stringify({ warehouse: `${accountId}_${bucket}`, query: sql }),
          signal,
        },
      );
      const body = await response.json();
      if (!response.ok || !body.success) throw { status: response.status, body };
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

Basin takes a `POST` with `{ "warehouse": "<account>_<bucket>", "query": "…" }`. Success is `{ "success": true, "result": { "request_id", "schema", "rows", "metrics" } }`, with `rows` an array of objects keyed by column name. Failure is `{ "success": false, "result": null, "errors": [{ "code", "message" }], "messages": ["[code] …"] }`. There is no row cap and no pagination field: `LIMIT` and `OFFSET` are the only paging. Whatever `execute` throws becomes a `BasinSqlError`, with Basin's code read from `errors[0].code`.

Values are written into the SQL as escaped literals, because Basin's API takes one string and no parameters. A `params` or `parameters` field is ignored, and a `$1` in the SQL is refused. `compile().sql` is exactly what `execute` receives.

Each literal form the dialect writes runs on Basin: a string with its quotes doubled (`'it''s'`), a backslash taken literally (`'back\slash'`), a `Date` as `TIMESTAMP '2026-12-01T00:00:00.000Z'` with millisecond precision, `TRUE` and `FALSE`, a negative number in parentheses (`(-5)`, so `n - (-5)` never becomes a comment), `NULL`, floats and exponents, and integers past 2^53 from a `bigint`.

Table names are `namespace.table`. Kysely drops a third part, and Basin reads one in raw SQL as a missing table.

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

The compiler never emits SQL Basin refuses. `explain()` compiles to `EXPLAIN …` and `explain("json")` to Basin's `EXPLAIN FORMAT JSON …`: Basin answers the parenthesized `EXPLAIN (FORMAT JSON)` with a 500. Any other format, and an `analyze` or `verbose` option, throws a `BasinSqlError`. So do `fetch()` and `top()`, pointing to `limit()`. `EXPLAIN` reads metadata only and scans nothing.

## The syntax guard

`UnsupportedSyntaxPlugin` refuses, before anything is sent, each construct in the table below. It does not check that SQL parses or that a table, column or function exists: Basin answers those itself, with 40004 or 40010. It reads raw fragments as well as built queries, and it works on any Kysely instance, so a local stand-in for Basin refuses the same queries. The refusal's `construct` names what it refused.

### Refused

| Construct | Basin answers | `construct` |
|---|---|---|
| `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `CREATE`, `DROP`, `ALTER`, `TRUNCATE`, at the start of a statement or a parenthesized query, or after `DESCRIBE` or `SHOW` | 40003 `DDL and DML statements are disabled` | the statement |
| `GRANT`, `REVOKE`, `COPY`, `PREPARE`, `EXECUTE`, `DEALLOCATE`, in the same places | 40003 `only read-only queries are allowed` (`EXECUTE` and `DEALLOCATE` not probed) | the statement |
| `SELECT … INTO` | 40003 `only read-only queries are allowed` | `SELECT INTO` |
| A named `WINDOW` clause, `OVER name` | 40003 `WINDOW clause is not supported` | `WINDOW` |
| `UNNEST` | 40003 `UNNEST is not supported` | `UNNEST` |
| `PIVOT`, `UNPIVOT` | 40003 `PIVOT is not supported` | `PIVOT`, `UNPIVOT` |
| `*` or `t.*` (after `DISTINCT ON (…)` too) followed by `EXCLUDE`, `EXCEPT`, `REPLACE`, `RENAME` or `ILIKE` | 40003 `<X> modifier on wildcard is not supported` | `* EXCLUDE` and so on |
| A nested or parenthesized join | 40003 `nested JOINs are not supported` | `nested join` |
| `LATERAL`, `LATERAL VIEW`, `CROSS APPLY`, `OUTER APPLY` | 40003 `LATERAL derived tables are not supported` | `LATERAL` |
| `NOT IN (subquery)` against a column not in `nonNullableColumns` | 40003 `NOT IN subqueries are not supported when the join column may contain NULLs` | `NOT IN` |
| A window function (`OVER`) inside a subquery in a condition: `IN`, `NOT IN`, `EXISTS`, or a scalar subquery in `WHERE`, `HAVING` or `JOIN … ON`, a `WITH` nested in one included. Move it to a top-level CTE | 40003 `window functions (OVER clause) are not supported` | `window in a predicate subquery` |
| `IN (subquery)` inside a `CASE` in the select list. Left join the subquery's distinct keys and test the joined column | `Physical plan does not support logical expression InSubquery` | `IN (subquery) in a select-list CASE` |
| A query naming no table (`SELECT 1`, `selectNoFrom()`) | 40003 `query must reference at least one table` | `no table` |
| A second statement after `;` | 40003 `expected a single SQL statement, got 2 instead` | `second statement` |
| `WITH RECURSIVE` (`withRecursive()`) | 40003 `recursive CTEs (WITH RECURSIVE) are not supported` | `WITH RECURSIVE` |
| `VALUES`, anywhere | 40003 `VALUES clause is not supported` | `VALUES` |
| `EXPLAIN ANALYZE`, `EXPLAIN (ANALYZE)` | 40003 `EXPLAIN ANALYZE requires lift_query_restrictions` | `EXPLAIN ANALYZE` |
| `EXPLAIN VERBOSE` | 40003 `EXPLAIN VERBOSE is not supported` | `EXPLAIN VERBOSE` |
| `EXPLAIN (FORMAT JSON)` and any other parenthesized `EXPLAIN` | 70200, HTTP 500 | `EXPLAIN (...)` |
| `EXPLAIN FORMAT` with anything but `JSON` (`TEXT`, `TREE`, `INDENT`, `XML`, `GRAPHVIZ`) | 40003 `EXPLAIN FORMAT <X> is not supported, only JSON is supported` | `EXPLAIN FORMAT <X>` |
| `SET` of anything but `stats.enabled` | 40003 `unsupported setting "<name>"` | `SET` |
| An `IN` or `NOT IN` list whose first value is a subquery followed by more values (`IN ((SELECT …), 5)`) | 40004 `sql parser error` | `IN list with a leading subquery` |
| A `MATERIALIZED` or `NOT MATERIALIZED` CTE | 40004 `sql parser error` | `MATERIALIZED CTE` |
| `PERCENTILE_DISC` | 40004 `Invalid function 'percentile_disc'` | `PERCENTILE_DISC` |
| `FETCH FIRST` or `FETCH NEXT … ROWS ONLY` | 40004 `FETCH clause is not supported yet` | `FETCH` |
| `TOP n`, `top(n)` | 40004 `TOP` | `TOP` |
| A `$n` placeholder, in `LIMIT` too | 40004 `Placeholder '$1' was not provided a value…` | `placeholder` |
| `FOR SYSTEM_TIME AS OF` | 40004 `sql parser error` | `FOR SYSTEM_TIME AS OF` |
| A function call where a table goes (`FROM generate_series(…)`) | 40010 `iceberg table not found` | `table function` |
| `information_schema` | 40010 `iceberg table not found` | `information_schema` |
| A three-part name (`catalog.namespace.table`) | 40010 `iceberg table not found` | `three-part name` |
| `SHOW TABLES` without `IN <namespace>` | 40014 `iceberg namespace not found` | `SHOW TABLES without IN` |
| `TABLESAMPLE` | 200, every row returned | `TABLESAMPLE` |

`TABLESAMPLE` is the one Basin accepts. It returns the whole table, so a sample that silently reads everything is refused to keep the scan bill honest.

Kysely runs the guard on a subquery as it is embedded, so a `selectNoFrom()` subquery is refused as `no table` even inside a query that names one, which Basin runs. Write it as raw SQL (`` sql`(select 1)` ``), which the guard reads as part of the whole query.

### Accepted

The guard refuses none of these. Each ran on Basin.

- `SELECT`, `WHERE`, `GROUP BY`, `HAVING`, `ORDER BY`, `LIMIT`, column aliases.
- `OFFSET` with `LIMIT`, and `OFFSET` without `LIMIT`.
- Inner, left, right, `FULL OUTER`, cross and comma joins; `NATURAL JOIN`; `JOIN … USING (…)`; self-joins.
- CTEs (`WITH … AS`), derived tables, scalar subqueries (correlated too), `IN (subquery)`, `NOT IN (subquery)` against a non-null column, `EXISTS` and `NOT EXISTS` (correlated too).
- `NOT IN` against a literal list, on any column. A `NULL` row is not returned, as standard SQL says.
- `UNION`, `UNION ALL`, `INTERSECT`, `EXCEPT` as set operations.
- `DISTINCT`, `DISTINCT ON (…)`, `func(DISTINCT …)`.
- `GROUPING SETS`, `ROLLUP`, `CUBE`, `GROUP BY ALL`, `GROUP BY 1` and `ORDER BY 2` ordinals, `HAVING` without `GROUP BY`.
- Inline window functions with frames (`ROWS BETWEEN 1 PRECEDING AND CURRENT ROW`), and `QUALIFY`.
- A window or `QUALIFY` at the top level, in a `FROM` or `JOIN` derived table, in a select-list scalar subquery, over a `UNION ALL`, and in a top-level CTE read from inside `IN`, `EXISTS` or a scalar subquery in `WHERE`.
- A latest-wins or dedupe written without a window inside `IN`: `first_value(… ORDER BY …)` with `GROUP BY`, or a plain `GROUP BY`.
- `FILTER (WHERE …)` on aggregates, `PERCENTILE_CONT … WITHIN GROUP`, `STRING_AGG(… ORDER BY …)`, `ARRAY_AGG`, `median`, `CASE` inside aggregates.
- `::` casts, `CAST`, `TRY_CAST`, `INTERVAL '1 day'`, `now()`.
- `LIKE … ESCAPE`, `ILIKE`, `SIMILAR TO`, `~`.
- `NULLS FIRST`.
- Multiplication, including `n * replace(…)`: a wildcard modifier is refused only after a wildcard `*`.
- Quoted identifiers (`"probe"."events"`), and `--` and `/* */` comments.
- A column named or aliased like a statement word (`id AS copy` ran on Basin; the guard also passes `(delete) = 1` and `substring(copy FROM 2)`, which were not probed). A statement word is refused only when a statement's shape follows it, such as `DELETE FROM`, `UPDATE t SET` or `COPY t TO`.
- An `IN` or `NOT IN` list with a subquery after its first value (`IN (5, (SELECT …))`).
- A trailing `;`, `;;`, `; ` or `; -- comment`.
- `EXPLAIN` and `EXPLAIN FORMAT JSON` (`FORMAT "JSON"` too), `DESCRIBE <table>`, `SHOW TABLES IN <namespace>`, `SET stats.enabled = true` or `false`.

### Not guarded

Two refusals depend on the plan or the table, not the SQL, so the guard cannot see them.

- **A correlated `EXISTS` whose subquery has both `GROUP BY`/`HAVING` and a non-equality correlated predicate** fails with 40004 `Physical plan does not support logical expression Exists(...)`. Either half alone runs. Drop one: move the non-equality predicate out of the subquery, or replace the `GROUP BY … HAVING` with a join to a grouped derived table.
- **A table whose manifests span two partition specs** fails every query with 40004 `Query spans multiple partition specifications`. It happens when a table's partition spec changes after it holds data. Do not change the partition spec of a table Basin reads. If one has changed, rewrite its data files under the current spec, or recreate the table, before querying it.

## The required-predicate guard

`RequiredPredicatePlugin` refuses any query that reads or changes a guarded table unless every reference to it filters the tenant column with `= ?` and bounds the time column from below and above. It covers every statement kind: `SELECT`, `DELETE` (its table, `USING` and joins), `UPDATE` (its target, `FROM` and joins) and `MERGE` (its `INTO` target and its `USING` source), `RETURNING` or not, so a purge that forgets its tenant filter is refused rather than deleting every tenant's rows. Every reference counts: each union branch, each CTE, each subquery, a correlated `EXISTS` included. It protects tenant isolation and the scan bill.

A reference is filtered by top-level `AND` terms in its own statement's `WHERE`, or its own inner or left `JOIN … ON`. A right or full join returns every row of the table it joins whatever its `ON` says, so that table is filtered in `WHERE`. A `MERGE` has no `WHERE`, so both its tables are filtered in its `ON`; a `WHEN NOT MATCHED BY SOURCE` acts on target rows the `ON` did not match, and a `WHEN NOT MATCHED` reads source rows it did not match, so each such clause filters that table again in its own `AND` condition. An `INSERT … VALUES` reads no table and is not checked; an `INSERT … SELECT` is checked through its `SELECT`. A term under `OR` does not count, and neither does a comparison against another column or against raw SQL holding a name (a word, or a `sql.id`, `sql.table` or `sql.ref`), since that name may be a column. Qualify columns by the table's alias when a statement names more than one table. Raw SQL that names a guarded table is refused, `sql.id` and `sql.ref` included, because its filters cannot be seen. A column reference inside raw SQL, such as `dateTrunc("day", eb.ref("page_views.occurred_at"))` or a `sql.ref` in a `qualify()` condition, does not count as naming its table, because that table is a FROM or JOIN item and is checked there.

The refusal's `table` names the table and `missing` lists what it lacked: `tenant`, `lower time bound`, `upper time bound`.

A query the caller trusts can read or change several tenants. `relaxation` is asked once per query, with the id Kysely gave it, and returns a `TenantRelaxation` or `undefined`. `{ tenants: "any", name }` takes no tenant filter. `{ tenants: "list", maxValues, name }` takes `tenant IN (…)`, a JS array or `inList()`, with 1 to `maxValues` values, or `tenant = ?`, and refuses an empty list, a longer one, a subquery and a missing filter. Either covers every reference in that query, its CTEs, subqueries and union branches included, and nothing else. `tables`, when given, narrows it to the guarded tables it names, keyed as `tables` keys them: every other guarded table in the query still takes `tenant = ?`, and its refusal names the relaxation that did not cover it. Time bounds and the refusal of raw SQL naming a guarded table hold under both, and a refusal names the relaxation by `name`. `tenantHint` adds a sentence to the refusal for a missing tenant filter in a query that runs under none, to say how this setup opts in. The guard decides nothing about who may relax a query: whatever builds the plugin owns that. `@pithy-sh/basin` relaxes a query that names a declared system job.

```ts
new RequiredPredicatePlugin({
  tables: { "analytics.page_views": { tenantColumn: "tenant_id", timeColumn: "occurred_at" } },
  relaxation: (queryId) => (trusted.has(queryId) ? { tenants: "any", name: "the nightly rollup" } : undefined),
  tenantHint: "Run cross-tenant reads through the nightly rollup.",
});
```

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

Every failure is a `BasinSqlError` (`kysely-basin/src/error`). A refusal carries `construct`, or `table` and `missing`. A failure Basin reported carries Basin's `code`, read from `errors[0].code`, and the `sql` that failed. `BASIN_SQL_ERROR_CODES` names each code by what it means live:

| Code | HTTP | Name | Means |
|---|---|---|---|
| `40003` | 400 | `featureGuard` | Basin's feature guard refused the query. The message starts `invalid SQL:`. |
| `40004` | 400 | `parserOrPlanner` | The parser or planner refused it: a syntax error, an unknown column or function, a placeholder, an unsupported plan. The message starts `invalid query:`. |
| `40010` | 404 | `tableNotFound` | `iceberg table not found`. |
| `40014` | 404 | `namespaceNotFound` | `iceberg namespace not found`. |
| `80001` | | `edge` | Edge failure. Retry. From Cloudflare's docs; not seen live. |

Cloudflare's docs give `40003` and `40004` the other way round. The names above follow what Basin sends. Only `80001` is worth retrying.

Basin runs no transactions, offers no introspection and runs no migrations, so each of those is refused with a `BasinSqlError` too.

## License

MIT.
