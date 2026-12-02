---
"kysely-basin": minor
---

`kysely-basin` now refuses, before the query is sent, every construct Cloudflare Basin SQL is known to refuse, never emits SQL Basin rejects, and reports Basin's error codes by what they mean.
