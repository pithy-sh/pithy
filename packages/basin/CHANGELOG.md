# @pithy-sh/basin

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
