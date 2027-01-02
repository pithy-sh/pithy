# @pithy-sh/lakehouse

## 0.2.2

### Patch Changes

- Updated dependencies [[`86230c2`](https://github.com/pithy-sh/pithy/commit/86230c27294dc312849fd45935327ffb97e186db), [`f9f6d68`](https://github.com/pithy-sh/pithy/commit/f9f6d6834948e161af952ff34fbda2dfa4ad2caf)]:
  - @pithy-sh/core@0.30.0
  - @pithy-sh/cloudflare@0.13.1
  - @pithy-sh/secrets@0.7.2

## 0.2.1

### Patch Changes

- [#1141](https://github.com/pithy-sh/pithy/pull/1141) [`a35b4b1`](https://github.com/pithy-sh/pithy/commit/a35b4b1a9c73fd530d35109946fe69dab88c1c09) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy seed` says to wait for the marker row `pithy lakehouse sync` sends, not for a recent row, when a table has no storage yet.
- Updated dependencies [[`3bbe5bf`](https://github.com/pithy-sh/pithy/commit/3bbe5bf7fef0f1bd42a9f1ad45e19a1956e4906f), [`aaa1df3`](https://github.com/pithy-sh/pithy/commit/aaa1df34c2d373bfe45a4c9ac9853f4fb895e2a7), [`fead530`](https://github.com/pithy-sh/pithy/commit/fead53050b36071ae45d678b90333bf4a9c09a58), [`a786147`](https://github.com/pithy-sh/pithy/commit/a7861471c435a301a2ee38ffbe8ee5dbf353e5cd), [`be132fe`](https://github.com/pithy-sh/pithy/commit/be132fe323bb36920b9127a87c904924b3e9351b), [`2314586`](https://github.com/pithy-sh/pithy/commit/2314586379d1ce97517895778207d278e43d1558), [`6489d04`](https://github.com/pithy-sh/pithy/commit/6489d046da0577ed9e3ed4b52cac9e5fe0bf4a2b), [`facbab0`](https://github.com/pithy-sh/pithy/commit/facbab0cd89c13e50c32eecc9712675a596689a8), [`6d55f73`](https://github.com/pithy-sh/pithy/commit/6d55f731f408beaf2608deb58a44799bb39a26ce), [`6d55f73`](https://github.com/pithy-sh/pithy/commit/6d55f731f408beaf2608deb58a44799bb39a26ce)]:
  - @pithy-sh/basin@0.3.0
  - kysely-basin@0.3.1

## 0.2.0

### Minor Changes

- [#1120](https://github.com/pithy-sh/pithy/pull/1120) [`deebf8d`](https://github.com/pithy-sh/pithy/commit/deebf8df7231886f5c19035c6b57f0a725e62442) Thanks [@kingmesal](https://github.com/kingmesal)! - `pithy lakehouse sync` now turns on snapshot expiration, so a row you erase leaves R2 after about a week, once Basin's maintenance runs. When it runs is Cloudflare's schedule, not Pithy's. A table can keep its snapshots longer, or opt out. Run it once in each environment after you upgrade, then commit the lockfile and redeploy: until the sync an erase says the bytes may stay, and until the redeploy the account purge's attestation does too.

- [#1121](https://github.com/pithy-sh/pithy/pull/1121) [`80223dd`](https://github.com/pithy-sh/pithy/commit/80223dd21c3797c323e5d7e06643286be2791246) Thanks [@kingmesal](https://github.com/kingmesal)! - A lakehouse can declare a system job in config, so a rollup or schedule can read every tenant in one guarded query, from code and never from a request.

### Patch Changes

- [#1124](https://github.com/pithy-sh/pithy/pull/1124) [`0455db5`](https://github.com/pithy-sh/pithy/commit/0455db5a9a1989417c49ae69afaa285e07492d9d) Thanks [@kingmesal](https://github.com/kingmesal)! - A backfill rerun after a schema change now replaces the day in every version, so a plain read counts each row once.

- [#1116](https://github.com/pithy-sh/pithy/pull/1116) [`553dec7`](https://github.com/pithy-sh/pithy/commit/553dec7f2355163b344951ba76f0e4557c913a10) Thanks [@kingmesal](https://github.com/kingmesal)! - A large insert that fails part-way over HTTP now says which rows landed and which to send again, so a retry writes each row once.
- Updated dependencies [[`0455db5`](https://github.com/pithy-sh/pithy/commit/0455db5a9a1989417c49ae69afaa285e07492d9d), [`80223dd`](https://github.com/pithy-sh/pithy/commit/80223dd21c3797c323e5d7e06643286be2791246), [`39c2786`](https://github.com/pithy-sh/pithy/commit/39c27864d6cba80c57a67375ca3a2ccf3d3f6203), [`68afbee`](https://github.com/pithy-sh/pithy/commit/68afbee5bc35e5ac2a406be509825fe6f956e725), [`2fe4016`](https://github.com/pithy-sh/pithy/commit/2fe4016191b0f534298d41f0af0c6750ac002c1e), [`553dec7`](https://github.com/pithy-sh/pithy/commit/553dec7f2355163b344951ba76f0e4557c913a10), [`deebf8d`](https://github.com/pithy-sh/pithy/commit/deebf8df7231886f5c19035c6b57f0a725e62442)]:
  - @pithy-sh/basin@0.2.0
  - kysely-basin@0.3.0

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
