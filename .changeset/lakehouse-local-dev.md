---
"@pithy-sh/lakehouse": minor
"@pithy-sh/basin": minor
"@pithy-sh/cli": minor
"@pithy-sh/core": minor
"@pithy-sh/cloudflare": minor
"@pithy-sh/vite": minor
---

`pithy dev` runs your lakehouse tables on DuckDB locally, `pithy lakehouse materialize` and `pithy lakehouse delete` run rollups and deletes from the CLI, and `--lakehouse` gives a feature environment the real thing. Saved queries run locally too, held to the same guards, and the local store answers `EXPLAIN FORMAT JSON` with an approximate estimate. A feature bucket aborts incomplete uploads after a day, once R2 runs its rule, and `pithy feature destroy` tears down the rest and names a bucket a sink's leftover upload keeps, rather than reporting it deleted. Running it again then deletes the bucket.
