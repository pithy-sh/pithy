---
"kysely-basin": minor
---

`kysely-basin` is a Kysely dialect for Cloudflare Basin SQL. It refuses SQL that Basin does not run, and queries that skip a required tenant or time filter, before the query is sent.
