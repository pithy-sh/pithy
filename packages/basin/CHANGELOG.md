# @pithy-sh/basin

## 0.2.1

### Patch Changes

- [#1127](https://github.com/pithy-sh/pithy/pull/1127) [`e4a5d03`](https://github.com/pithy-sh/pithy/commit/e4a5d03c58dc9a6b84fe2e16c7de5b8edb732664) Thanks [@kingmesal](https://github.com/kingmesal)! - Three notes 0.2.0 left out. A custom `TableWriter` must now implement `clearDay`, which a backfill calls to clear a day's keys from an older version; the catalog and local writers have it. `sync()` here applies the snapshot expiration a table declares and sets no default; only `pithy lakehouse sync` gives every table seven days with one kept. `insert()` never retries an ingest request itself, since one that got no answer may have landed.

## 0.2.0

### Minor Changes

- [#1121](https://github.com/pithy-sh/pithy/pull/1121) [`80223dd`](https://github.com/pithy-sh/pithy/commit/80223dd21c3797c323e5d7e06643286be2791246) Thanks [@kingmesal](https://github.com/kingmesal)! - A system job can name its tables. A query under it reads only those across tenants, and every other tenant-guarded table still takes `tenantField = ?`.

- [#1120](https://github.com/pithy-sh/pithy/pull/1120) [`deebf8d`](https://github.com/pithy-sh/pithy/commit/deebf8df7231886f5c19035c6b57f0a725e62442) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy lakehouse sync` now turns on snapshot expiration, so a row you erase leaves R2 after about a week, once Basin's maintenance runs. When it runs is Cloudflare's schedule, not Pithy's. A table can keep its snapshots longer, or opt out. Run it once in each environment after you upgrade, then commit the lockfile and redeploy: until the sync an erase says the bytes may stay, and until the redeploy the account purge's attestation does too.

### Patch Changes

- [#1124](https://github.com/pithy-sh/pithy/pull/1124) [`0455db5`](https://github.com/pithy-sh/pithy/commit/0455db5a9a1989417c49ae69afaa285e07492d9d) Thanks [@kingmesal](https://github.com/kingmesal)! - A backfill rerun after a schema change now replaces the day in every version, so a plain read counts each row once.

- [#1126](https://github.com/pithy-sh/pithy/pull/1126) [`39c2786`](https://github.com/pithy-sh/pithy/commit/39c27864d6cba80c57a67375ca3a2ccf3d3f6203) Thanks [@kingmesal](https://github.com/kingmesal)! - The README and `basin sync`'s help name each token permission as Cloudflare does, and say a query token needs Workers R2 Storage Read beside Workers R2 SQL Read.

- [#1123](https://github.com/pithy-sh/pithy/pull/1123) [`68afbee`](https://github.com/pithy-sh/pithy/commit/68afbee5bc35e5ac2a406be509825fe6f956e725) Thanks [@kingmesal](https://github.com/kingmesal)! - Over tables with no rows, a bare EXISTS answers false, and onQuery reports every query.

- [#1122](https://github.com/pithy-sh/pithy/pull/1122) [`2fe4016`](https://github.com/pithy-sh/pithy/commit/2fe4016191b0f534298d41f0af0c6750ac002c1e) Thanks [@kingmesal](https://github.com/kingmesal)! - A local stream binding now follows a schema change, so rows written after the cutover keep their new fields.

- [#1116](https://github.com/pithy-sh/pithy/pull/1116) [`553dec7`](https://github.com/pithy-sh/pithy/commit/553dec7f2355163b344951ba76f0e4557c913a10) Thanks [@kingmesal](https://github.com/kingmesal)! - A large insert that fails part-way over HTTP now says which rows landed and which to send again, so a retry writes each row once.
- Updated dependencies [[`80223dd`](https://github.com/pithy-sh/pithy/commit/80223dd21c3797c323e5d7e06643286be2791246)]:
  - kysely-basin@0.3.0

## 0.1.0

### Minor Changes

- [#1110](https://github.com/pithy-sh/pithy/pull/1110) [`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87) Thanks [@kingmesal](https://github.com/kingmesal)! - Backfill moves existing history into a Basin table day by day, so a time-bounded read of a past window finds it.

- [#1099](https://github.com/pithy-sh/pithy/pull/1099) [`23dcde4`](https://github.com/pithy-sh/pithy/commit/23dcde41b75342f0892569b6342e49f117b6d6c1) Thanks [@kingmesal](https://github.com/kingmesal)! - `@pithy-sh/basin` can purge a tenant and expire data past a retention cutoff, and says plainly what Basin can and cannot delete.

- [#1097](https://github.com/pithy-sh/pithy/pull/1097) [`671d33f`](https://github.com/pithy-sh/pithy/commit/671d33fd5cb12aec9991cd6b86edf6d5967a239a) Thanks [@kingmesal](https://github.com/kingmesal)! - A Basin table can declare a key so reads keep the latest row, or a dedupe key so a retried write counts once.

- [#1096](https://github.com/pithy-sh/pithy/pull/1096) [`cb4fe92`](https://github.com/pithy-sh/pithy/commit/cb4fe9220848016c13e54da8f846797b18fb9597) Thanks [@kingmesal](https://github.com/kingmesal)! - `@pithy-sh/basin` ships a local Basin on DuckDB that a vitest run can start, so Basin code is tested without the real service.

- [#1100](https://github.com/pithy-sh/pithy/pull/1100) [`7e3c2b2`](https://github.com/pithy-sh/pithy/commit/7e3c2b21701fd944b5fab583ee3a09d7631bb098) Thanks [@kingmesal](https://github.com/kingmesal)! - `materialize()` runs a Basin query for a window and writes its rows into another Basin table, safe to rerun, so any scheduler can build rollups.

- [#1095](https://github.com/pithy-sh/pithy/pull/1095) [`0239d84`](https://github.com/pithy-sh/pithy/commit/0239d8489f9dd84b7a9b03d838a4adeb3ff3aade) Thanks [@kingmesal](https://github.com/kingmesal)! - `@pithy-sh/basin` gives any Worker or Node app typed Basin tables from one Zod object: provisioned streams and sinks, validated inserts, and typed queries that read across every schema version.

- [#1111](https://github.com/pithy-sh/pithy/pull/1111) [`0c433dd`](https://github.com/pithy-sh/pithy/commit/0c433ddccbee5f95cd640c1f109d4f0381023c1a) Thanks [@kingmesal](https://github.com/kingmesal)! - A Basin table now keeps one stream for life, so a Worker's stream binding never changes and a schema change no longer needs a redeploy.

- [#1104](https://github.com/pithy-sh/pithy/pull/1104) [`5b2482d`](https://github.com/pithy-sh/pithy/commit/5b2482d97f8436da674ddaeb5328e47e9497947e) Thanks [@kingmesal](https://github.com/kingmesal)! - A declared system job can read every tenant in one time-bounded Basin query, so a cross-tenant job scans its window once instead of once per tenant.

- [#1108](https://github.com/pithy-sh/pithy/pull/1108) [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` runs your lakehouse tables on DuckDB locally, `pithy lakehouse materialize` and `pithy lakehouse delete` run rollups and deletes from the CLI, and `--lakehouse` gives a feature environment the real thing. Saved queries run locally too, held to the same guards, and the local store answers `EXPLAIN FORMAT JSON` with an approximate estimate. A feature bucket aborts incomplete uploads after a day, once R2 runs its rule, and `pithy feature destroy` tears down the rest and names a bucket a sink's leftover upload keeps, rather than reporting it deleted. Running it again then deletes the bucket.

### Patch Changes

- [#1109](https://github.com/pithy-sh/pithy/pull/1109) [`54135f3`](https://github.com/pithy-sh/pithy/commit/54135f3e0b9e3c6670b55963a903ac64c783df21) Thanks [@kingmesal](https://github.com/kingmesal)! - A Basin table that has never received a row now reads as empty, so a fresh environment's dashboards load instead of failing.
- Updated dependencies [[`5b2482d`](https://github.com/pithy-sh/pithy/commit/5b2482d97f8436da674ddaeb5328e47e9497947e)]:
  - kysely-basin@0.2.0
