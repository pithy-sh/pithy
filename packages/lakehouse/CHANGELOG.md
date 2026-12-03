# @pithy-sh/lakehouse

## 0.1.0

### Minor Changes

- [#1110](https://github.com/pithy-sh/pithy/pull/1110) [`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87) Thanks [@kingmesal](https://github.com/kingmesal)! - Backfill moves existing history into a Basin table day by day, so a time-bounded read of a past window finds it.

- [#1111](https://github.com/pithy-sh/pithy/pull/1111) [`0c433dd`](https://github.com/pithy-sh/pithy/commit/0c433ddccbee5f95cd640c1f109d4f0381023c1a) Thanks [@kingmesal](https://github.com/kingmesal)! - A Basin table now keeps one stream for life, so a Worker's stream binding never changes and a schema change no longer needs a redeploy.

- [#1098](https://github.com/pithy-sh/pithy/pull/1098) [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463) Thanks [@kingmesal](https://github.com/kingmesal)! - Declare a Zod object, and `pithy lakehouse sync` builds the Iceberg table, the stream and the sink behind it. `c.var.lakehouse` gives typed writes and typed queries.

- [#1108](https://github.com/pithy-sh/pithy/pull/1108) [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy dev` runs your lakehouse tables on DuckDB locally, `pithy lakehouse materialize` and `pithy lakehouse delete` run rollups and deletes from the CLI, and `--lakehouse` gives a feature environment the real thing. Saved queries run locally too, held to the same guards, and the local store answers `EXPLAIN FORMAT JSON` with an approximate estimate. A feature bucket aborts incomplete uploads after a day, once R2 runs its rule, and `pithy feature destroy` tears down the rest and names a bucket a sink's leftover upload keeps, rather than reporting it deleted. Running it again then deletes the bucket.

- [#1112](https://github.com/pithy-sh/pithy/pull/1112) [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1) Thanks [@kingmesal](https://github.com/kingmesal)! - The account purge and the data-subject export now cover lakehouse saved queries and their run log.
  
  Security: Closes a privacy gap: person identifiers in kit-owned lakehouse stores were neither erased nor exported.

- [#1101](https://github.com/pithy-sh/pithy/pull/1101) [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b) Thanks [@kingmesal](https://github.com/kingmesal)! - Name a query once and call it forever — from your app, your dashboard or your agent — with what it costs and how often it runs recorded against it.

- [#1112](https://github.com/pithy-sh/pithy/pull/1112) [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1) Thanks [@kingmesal](https://github.com/kingmesal)! - A saved query can run on a schedule as its owner, writing its result into another Basin table within its cost ceiling, so dashboards read rollups instead of raw events.
  
  Security: `schedules: true` widens the application's runtime token with Basin Catalog Write and R2 Write, so every Worker holding that token can write R2 data, including the tables of lakehouses that do not schedule. It is opt-in: a project with no scheduling lakehouse keeps R2 Read, and saved queries alone never widen it. A run executes only while its owner holds the saved query's power, checked at the start of every run. Caller-bound parameters come only from the schedule, so a request cannot widen a run's tenant.

### Patch Changes

- [#1109](https://github.com/pithy-sh/pithy/pull/1109) [`54135f3`](https://github.com/pithy-sh/pithy/commit/54135f3e0b9e3c6670b55963a903ac64c783df21) Thanks [@kingmesal](https://github.com/kingmesal)! - A Basin table that has never received a row now reads as empty, so a fresh environment's dashboards load instead of failing.
- Updated dependencies [[`35a2f5d`](https://github.com/pithy-sh/pithy/commit/35a2f5dabe6a1280ac6a17577155bafe6983fc87), [`54135f3`](https://github.com/pithy-sh/pithy/commit/54135f3e0b9e3c6670b55963a903ac64c783df21), [`23dcde4`](https://github.com/pithy-sh/pithy/commit/23dcde41b75342f0892569b6342e49f117b6d6c1), [`671d33f`](https://github.com/pithy-sh/pithy/commit/671d33fd5cb12aec9991cd6b86edf6d5967a239a), [`cb4fe92`](https://github.com/pithy-sh/pithy/commit/cb4fe9220848016c13e54da8f846797b18fb9597), [`7e3c2b2`](https://github.com/pithy-sh/pithy/commit/7e3c2b21701fd944b5fab583ee3a09d7631bb098), [`0239d84`](https://github.com/pithy-sh/pithy/commit/0239d8489f9dd84b7a9b03d838a4adeb3ff3aade), [`0c433dd`](https://github.com/pithy-sh/pithy/commit/0c433ddccbee5f95cd640c1f109d4f0381023c1a), [`5b2482d`](https://github.com/pithy-sh/pithy/commit/5b2482d97f8436da674ddaeb5328e47e9497947e), [`58b2a2e`](https://github.com/pithy-sh/pithy/commit/58b2a2e8d4fa0cf0211fcd5fff9f67e67e637463), [`6129ec7`](https://github.com/pithy-sh/pithy/commit/6129ec7ab4bb4d3c85eda1e0b8c7fdc7f1205664), [`57c5d31`](https://github.com/pithy-sh/pithy/commit/57c5d3164f9b64ae67968ee67ceed2f1cdfbcd5b), [`2ab1d46`](https://github.com/pithy-sh/pithy/commit/2ab1d46c415c5ef10c2b0406424de5dc56b38fe1)]:
  - @pithy-sh/basin@0.1.0
  - @pithy-sh/core@0.29.0
  - kysely-basin@0.2.0
  - @pithy-sh/cloudflare@0.13.0
  - @pithy-sh/secrets@0.7.1
